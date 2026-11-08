package payment

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"kodadev.in/koda/internal/billing"
)

var (
	ErrPaymentAlreadySucceeded = errors.New("payment order has already succeeded")
	ErrProviderMismatch        = errors.New("provider mismatch for payment order")
)

// PaymentEngine orchestrates provider-independent payment lifecycles and wallet crediting.
type PaymentEngine struct {
	repo            billing.Repository
	walletService   *billing.WalletService
	allowSimulation bool
	providers       map[string]PaymentProvider
	mu              sync.RWMutex
}

// NewPaymentEngine constructs a new PaymentEngine instance.
func NewPaymentEngine(repo billing.Repository, walletService *billing.WalletService, allowSimulation bool) *PaymentEngine {
	pe := &PaymentEngine{
		repo:            repo,
		walletService:   walletService,
		allowSimulation: allowSimulation,
		providers:       make(map[string]PaymentProvider),
	}

	// Register simulated payment provider
	pe.RegisterProvider(NewSimulatedProvider(allowSimulation))

	return pe
}

// RegisterProvider registers a payment provider with the engine.
func (pe *PaymentEngine) RegisterProvider(p PaymentProvider) {
	pe.mu.Lock()
	defer pe.mu.Unlock()
	pe.providers[strings.ToLower(p.Name())] = p
}

// GetProvider retrieves a registered provider by name.
func (pe *PaymentEngine) GetProvider(name string) (PaymentProvider, error) {
	pe.mu.RLock()
	defer pe.mu.RUnlock()
	p, ok := pe.providers[strings.ToLower(name)]
	if !ok {
		return nil, ErrProviderNotFound
	}
	return p, nil
}

// CreatePaymentOrder initiates a new payment order and coordinates with the selected provider.
func (pe *PaymentEngine) CreatePaymentOrder(ctx context.Context, userID, packageID string, customAmountMinor int64, currency, providerName string) (*billing.Payment, *ProviderOrderResponse, error) {
	if strings.TrimSpace(userID) == "" {
		return nil, nil, errors.New("userID is strictly required to create a payment order")
	}

	var amountMinor int64
	var curr string
	var credits int64

	if packageID != "" {
		pkg, found := billing.GetPackageByID(packageID)
		if !found {
			return nil, nil, ErrInvalidPackage
		}
		amountMinor = pkg.PriceMinor
		curr = pkg.Currency
		credits = pkg.Credits + pkg.BonusCredits
	} else {
		if customAmountMinor <= 0 {
			return nil, nil, ErrInvalidPaymentAmount
		}
		amountMinor = customAmountMinor
		curr = strings.ToUpper(strings.TrimSpace(currency))
		if curr == "" {
			curr = "INR"
		}
		if curr != "INR" {
			return nil, nil, ErrInvalidCurrency
		}
		// 10 credits per rupee (1 credit per 10 paise)
		credits = customAmountMinor / 10
	}

	if providerName == "" {
		providerName = "simulated"
	}

	provider, err := pe.GetProvider(providerName)
	if err != nil {
		return nil, nil, err
	}
	if !provider.IsAvailable() {
		if provider.Name() == "simulated" && !pe.allowSimulation {
			return nil, nil, ErrSimulatedProviderDisabled
		}
		return nil, nil, ErrGatewayUnconfigured
	}

	internalID := generateID("pay")
	orderReq := ProviderOrderRequest{
		InternalOrderID: internalID,
		UserID:          userID,
		AmountMinor:     amountMinor,
		Currency:        curr,
		Description:     fmt.Sprintf("Koda credit purchase for %s", userID),
		Metadata: map[string]any{
			"packageId": packageID,
		},
	}

	provResp, err := provider.CreateOrder(ctx, orderReq)
	if err != nil {
		return nil, nil, err
	}

	if err := billing.ValidateProviderOrderID(provResp.ProviderOrderID); err != nil {
		return nil, nil, err
	}

	payment := billing.Payment{
		ID:                internalID,
		UserID:            userID,
		Gateway:           provider.Name(),
		ProviderOrderID:   provResp.ProviderOrderID,
		ProviderPaymentID: "",
		AmountMinor:       provResp.AmountMinor,
		Currency:          provResp.Currency,
		CreditsGranted:    credits,
		Status:            billing.PaymentStatusCreated,
		Metadata: map[string]any{
			"packageId": packageID,
			"provider":  provider.Name(),
		},
		CreatedAt: time.Now().UTC(),
		UpdatedAt: time.Now().UTC(),
	}

	savedPayment, err := pe.repo.CreatePayment(ctx, payment)
	if err != nil {
		return nil, nil, err
	}

	return savedPayment, provResp, nil
}

// GetPaymentOrder retrieves an order and enforces ownership.
func (pe *PaymentEngine) GetPaymentOrder(ctx context.Context, userID, orderID string) (*billing.Payment, error) {
	if strings.TrimSpace(userID) == "" {
		return nil, billing.ErrPaymentForbidden
	}

	order, err := pe.repo.GetPaymentByOrderID(ctx, orderID)
	if err != nil {
		return nil, err
	}

	if order.UserID != userID {
		return nil, billing.ErrPaymentForbidden
	}

	return order, nil
}

// ProcessVerifiedPayment verifies and transitions a payment order to SUCCEEDED and credits the user wallet.
// Concurrency guarantees:
// 1. Single-winner claim via ClaimPaymentOrderForSettlement (transitions CREATED/PENDING -> PROCESSING).
// 2. Order-level wallet reference ID: "provider:order:orderID" prevents duplicate credit grants across conflicting payment IDs.
// 3. Safe dual-write recovery: retry with the winning payment ID can resume an interrupted PROCESSING order.
func (pe *PaymentEngine) ProcessVerifiedPayment(ctx context.Context, providerName, orderID, paymentID string, amountMinor int64, currency string, metadata map[string]any) (*billing.Payment, *billing.WalletTransaction, error) {
	// Step 1: Pre-validation of order parameters
	order, err := pe.repo.GetPaymentByOrderID(ctx, orderID)
	if err != nil {
		return nil, nil, err
	}

	if strings.ToLower(order.Gateway) != strings.ToLower(providerName) {
		return nil, nil, fmt.Errorf("%w: expected %s, got %s", ErrProviderMismatch, order.Gateway, providerName)
	}

	if order.AmountMinor != amountMinor {
		return nil, nil, fmt.Errorf("%w: order expects %d, received %d", ErrAmountMismatch, order.AmountMinor, amountMinor)
	}

	if strings.ToUpper(order.Currency) != strings.ToUpper(currency) {
		return nil, nil, fmt.Errorf("%w: order expects %s, received %s", ErrCurrencyMismatch, order.Currency, currency)
	}

	normStatus := billing.NormalizePaymentStatus(order.Status)
	if normStatus == billing.PaymentStatusFailed || normStatus == billing.PaymentStatusExpired || normStatus == billing.PaymentStatusRefunded {
		return nil, nil, billing.ErrInvalidPaymentTransition
	}

	// Step 2: Atomic single-winner claim
	claimedOrder, err := pe.repo.ClaimPaymentOrderForSettlement(ctx, order.ProviderOrderID, paymentID)
	if err != nil {
		return nil, nil, err
	}

	// If the order has already reached SUCCEEDED:
	if billing.NormalizePaymentStatus(claimedOrder.Status) == billing.PaymentStatusSucceeded {
		if claimedOrder.ProviderPaymentID == paymentID {
			// Idempotent duplicate delivery: return existing order without double-crediting
			return claimedOrder, nil, nil
		}
		return nil, nil, billing.ErrDuplicatePayment
	}

	// Step 3: Order-level wallet reference ID
	// Reference is strictly bound to the payment order ID, not merely the payment event ID.
	refID := fmt.Sprintf("%s:order:%s", providerName, claimedOrder.ID)
	desc := fmt.Sprintf("Payment top-up: order %s", claimedOrder.ID)

	// Step 4: Top up wallet (or recover existing transaction on retry)
	topUpTx, err := pe.walletService.TopUp(ctx, claimedOrder.UserID, claimedOrder.CreditsGranted, refID, desc, metadata)
	if err != nil {
		return nil, nil, err
	}

	// Ensure the wallet transaction corresponds strictly to this user and credit amount
	if topUpTx.UserID != claimedOrder.UserID || topUpTx.Amount != claimedOrder.CreditsGranted {
		return nil, nil, fmt.Errorf("%w: wallet transaction mismatch", billing.ErrDuplicateReferenceConflict)
	}

	// Step 5: Finalize order status to SUCCEEDED
	updatedOrder, err := pe.repo.UpdatePaymentStatus(ctx, claimedOrder.ProviderOrderID, paymentID, billing.PaymentStatusSucceeded, "")
	if err != nil {
		return nil, nil, fmt.Errorf("failed to finalize payment order status to SUCCEEDED: %w", err)
	}

	return updatedOrder, topUpTx, nil
}

// ProcessFailedPayment records a failed payment attempt. Zero credits are granted.
func (pe *PaymentEngine) ProcessFailedPayment(ctx context.Context, providerName, orderID, paymentID, reason string) (*billing.Payment, error) {
	order, err := pe.repo.GetPaymentByOrderID(ctx, orderID)
	if err != nil {
		return nil, err
	}

	if strings.ToLower(order.Gateway) != strings.ToLower(providerName) {
		return nil, fmt.Errorf("%w: expected %s, got %s", ErrProviderMismatch, order.Gateway, providerName)
	}

	normStatus := billing.NormalizePaymentStatus(order.Status)
	if normStatus == billing.PaymentStatusSucceeded {
		return nil, billing.ErrInvalidPaymentTransition
	}
	if normStatus == billing.PaymentStatusFailed {
		return order, nil
	}

	if !billing.IsValidPaymentTransition(order.Status, billing.PaymentStatusFailed) {
		return nil, billing.ErrInvalidPaymentTransition
	}

	updatedOrder, err := pe.repo.UpdatePaymentStatus(ctx, order.ProviderOrderID, paymentID, billing.PaymentStatusFailed, "")
	if err != nil {
		return nil, err
	}

	return updatedOrder, nil
}

// SimulatePaymentCompletion completes a simulated payment order in development or testing.
// Strictly rejected unless simulation is explicitly enabled and non-production.
func (pe *PaymentEngine) SimulatePaymentCompletion(ctx context.Context, userID, orderID string, success bool) (*billing.Payment, *billing.WalletTransaction, error) {
	if !pe.allowSimulation {
		return nil, nil, ErrSimulatedProviderDisabled
	}

	order, err := pe.GetPaymentOrder(ctx, userID, orderID)
	if err != nil {
		return nil, nil, err
	}

	if order.Gateway != "simulated" {
		return nil, nil, fmt.Errorf("order %s was created with gateway %s, cannot simulate", orderID, order.Gateway)
	}

	if success {
		// Deterministic simulated payment ID derived from order
		simPayID := fmt.Sprintf("simulated:pay_%s", order.ID)
		return pe.ProcessVerifiedPayment(ctx, "simulated", order.ProviderOrderID, simPayID, order.AmountMinor, order.Currency, map[string]any{
			"simulated": true,
			"orderId":   order.ID,
		})
	}

	failedOrder, err := pe.ProcessFailedPayment(ctx, "simulated", order.ProviderOrderID, "", "simulated_decline")
	if err != nil {
		return nil, nil, err
	}
	return failedOrder, nil, nil
}

func generateID(prefix string) string {
	b := make([]byte, 8)
	_, _ = rand.Read(b)
	return fmt.Sprintf("%s_%s", prefix, hex.EncodeToString(b))
}

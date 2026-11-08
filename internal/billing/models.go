package billing

import (
	"errors"
	"strings"
	"time"
)

var (
	ErrWalletNotFound                 = errors.New("wallet not found")
	ErrInsufficientBalance            = errors.New("insufficient available credit balance")
	ErrInvalidAmount                  = errors.New("amount must be strictly positive")
	ErrInvalidReservation             = errors.New("reservation not found or already settled/released")
	ErrReservationAlreadySettled      = errors.New("reservation is already settled")
	ErrReservationAlreadyReleased     = errors.New("reservation is already released")
	ErrSettlementAmountMismatch       = errors.New("settlement retry amount does not match previous settlement")
	ErrDuplicatePayment               = errors.New("payment has already been processed")
	ErrPaymentNotFound                = errors.New("payment order not found")
	ErrPaymentForbidden               = errors.New("access to payment order is forbidden")
	ErrInvalidPaymentTransition       = errors.New("invalid payment order status transition")
	ErrInvalidPaymentStatusTransition = ErrInvalidPaymentTransition
	ErrOrderAlreadyClaimed            = errors.New("payment order has already been claimed for settlement by another payment event")
	ErrInvalidSignature               = errors.New("invalid webhook signature")
	ErrBalanceOverflow                = errors.New("transaction exceeds maximum permitted balance (arithmetic overflow)")
	ErrDuplicateReferenceConflict     = errors.New("transaction reference already exists with conflicting details")
	ErrInvalidPaymentOrder            = errors.New("invalid payment order: provider_order_id must be non-empty printable ASCII and at most 128 characters")
	ErrAmbiguousPaymentOrder          = errors.New("ambiguous payment order: reference matches multiple distinct payment orders")
)

const MaxProviderOrderIDLength = 128

// ValidateProviderOrderID ensures provider_order_id is non-empty, between 1 and 128 characters,
// and consists strictly of printable ASCII characters (0x21 '!' through 0x7E '~').
// Whitespace, control characters, and non-ASCII Unicode characters are strictly rejected.
func ValidateProviderOrderID(id string) error {
	if len(id) == 0 || len(id) > MaxProviderOrderIDLength {
		return ErrInvalidPaymentOrder
	}
	for i := 0; i < len(id); i++ {
		b := id[i]
		if b < 0x21 || b > 0x7E {
			return ErrInvalidPaymentOrder
		}
	}
	return nil
}

type TransactionType string

const (
	TxTopUp      TransactionType = "TOPUP"
	TxReserve    TransactionType = "RESERVE"
	TxCapture    TransactionType = "CAPTURE"
	TxRelease    TransactionType = "RELEASE"
	TxRefund     TransactionType = "REFUND"
	TxAdjustment TransactionType = "ADJUSTMENT"
)

type PaymentStatus string

const (
	PaymentStatusCreated    PaymentStatus = "CREATED"
	PaymentStatusPending    PaymentStatus = "PENDING"
	PaymentStatusProcessing PaymentStatus = "PROCESSING"
	PaymentStatusSucceeded  PaymentStatus = "SUCCEEDED"
	PaymentStatusFailed     PaymentStatus = "FAILED"
	PaymentStatusExpired    PaymentStatus = "EXPIRED"
	PaymentStatusRefunded   PaymentStatus = "REFUNDED"
	PaymentStatusDisputed   PaymentStatus = "DISPUTED"

	// Legacy aliases kept for backward-compatibility
	PaymentStatusLegacyCreated  PaymentStatus = "created"
	PaymentStatusCaptured       PaymentStatus = "captured"
	PaymentStatusLegacyFailed   PaymentStatus = "failed"
	PaymentStatusLegacyRefunded PaymentStatus = "refunded"
)

// NormalizePaymentStatus standardizes status casing and legacy aliases.
func NormalizePaymentStatus(s PaymentStatus) PaymentStatus {
	switch strings.ToUpper(string(s)) {
	case "CREATED":
		return PaymentStatusCreated
	case "PENDING":
		return PaymentStatusPending
	case "PROCESSING":
		return PaymentStatusProcessing
	case "SUCCEEDED", "CAPTURED":
		return PaymentStatusSucceeded
	case "FAILED":
		return PaymentStatusFailed
	case "EXPIRED":
		return PaymentStatusExpired
	case "REFUNDED":
		return PaymentStatusRefunded
	case "DISPUTED":
		return PaymentStatusDisputed
	default:
		return s
	}
}

// IsValidPaymentTransition validates whether a payment order status transition is permitted.
func IsValidPaymentTransition(from, to PaymentStatus) bool {
	f := NormalizePaymentStatus(from)
	t := NormalizePaymentStatus(to)
	if f == t {
		return true // Idempotent same-state transition
	}
	switch f {
	case PaymentStatusCreated:
		return t == PaymentStatusPending || t == PaymentStatusProcessing || t == PaymentStatusSucceeded || t == PaymentStatusFailed || t == PaymentStatusExpired
	case PaymentStatusPending:
		return t == PaymentStatusProcessing || t == PaymentStatusSucceeded || t == PaymentStatusFailed || t == PaymentStatusExpired
	case PaymentStatusProcessing:
		return t == PaymentStatusSucceeded
	case PaymentStatusSucceeded:
		return t == PaymentStatusRefunded || t == PaymentStatusDisputed
	case PaymentStatusDisputed:
		return t == PaymentStatusRefunded || t == PaymentStatusSucceeded
	case PaymentStatusFailed, PaymentStatusExpired, PaymentStatusRefunded:
		return false // Terminal states
	default:
		return false
	}
}

// Wallet represents an authenticated user's credit balance and reservation ledger.
// Balance and ReservedBalance are integer credits. Floating-point arithmetic is strictly forbidden.
type Wallet struct {
	ID              string    `json:"id"`
	UserID          string    `json:"userId"`
	Balance         int64     `json:"balance"`         // Total credits owned
	ReservedBalance int64     `json:"reservedBalance"` // Credits locked in active flight
	Currency        string    `json:"currency"`        // Default: "CREDITS"
	CreatedAt       time.Time `json:"createdAt"`
	UpdatedAt       time.Time `json:"updatedAt"`
}

// AvailableBalance computes spendable balance: balance - reserved_balance.
func (w *Wallet) AvailableBalance() int64 {
	avail := w.Balance - w.ReservedBalance
	if avail < 0 {
		return 0
	}
	return avail
}

// WalletSummary provides an aggregate overview for user dashboards.
type WalletSummary struct {
	Wallet         Wallet              `json:"wallet"`
	Available      int64               `json:"availableBalance"`
	TotalPurchased int64               `json:"totalPurchased"`
	TotalConsumed  int64               `json:"totalConsumed"`
	RecentLedger   []WalletTransaction `json:"recentTransactions"`
	RecentAIUsage  []AIUsage           `json:"recentUsage"`
}

// WalletTransaction records an immutable ledger entry.
type WalletTransaction struct {
	ID              string          `json:"id"`
	UserID          string          `json:"userId"`
	WalletID        string          `json:"walletId"`
	TransactionType TransactionType `json:"transactionType"`
	Amount          int64           `json:"amount"` // Positive for credit increase, negative for credit reduction
	BalanceAfter    int64           `json:"balanceAfter"`
	ReservedAfter   int64           `json:"reservedAfter"`
	ReferenceID     string          `json:"referenceId"` // Request ID, Payment ID, Order ID
	Description     string          `json:"description"`
	Metadata        map[string]any  `json:"metadata,omitempty"`
	CreatedAt       time.Time       `json:"createdAt"`
}

// Payment records a checkout order and its gateway verification lifecycle.
type Payment struct {
	ID                string         `json:"id"`
	UserID            string         `json:"userId"`
	Gateway           string         `json:"gateway"` // "razorpay"
	ProviderOrderID   string         `json:"providerOrderId"`
	ProviderPaymentID string         `json:"providerPaymentId,omitempty"`
	AmountMinor       int64          `json:"amountMinor"` // in paise (e.g. 49900 = ₹499.00)
	Currency          string         `json:"currency"`    // "INR", "USD"
	CreditsGranted    int64          `json:"creditsGranted"`
	Status            PaymentStatus  `json:"status"`
	Signature         string         `json:"signature,omitempty"`
	Metadata          map[string]any `json:"metadata,omitempty"`
	CreatedAt         time.Time      `json:"createdAt"`
	UpdatedAt         time.Time      `json:"updatedAt"`
}

// AIUsage reconciles billable token consumption from an LLM request turn.
type AIUsage struct {
	ID             string    `json:"id"`
	UserID         string    `json:"userId"`
	Provider       string    `json:"provider"`
	Model          string    `json:"model"`
	RequestID      string    `json:"requestId"`
	InputTokens    int64     `json:"inputTokens"`
	OutputTokens   int64     `json:"outputTokens"`
	TotalTokens    int64     `json:"totalTokens"`
	CreditsCharged int64     `json:"creditsCharged"`
	PricingVersion string    `json:"pricingVersion"`
	CreatedAt      time.Time `json:"createdAt"`
}

// CreditPackage defines a predefined top-up tier.
type CreditPackage struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	Description  string `json:"description"`
	PriceMinor   int64  `json:"priceMinor"` // in paise / cents
	Currency     string `json:"currency"`
	Credits      int64  `json:"credits"`
	BonusCredits int64  `json:"bonusCredits"`
	Popular      bool   `json:"popular"`
}

// PredefinedPackages returns Koda's official credit packages.
func PredefinedPackages() []CreditPackage {
	return []CreditPackage{
		{
			ID:           "pkg_starter",
			Name:         "Starter Boost",
			Description:  "Ideal for quick experiments and small coding tasks.",
			PriceMinor:   9900, // ₹99.00
			Currency:     "INR",
			Credits:      1000,
			BonusCredits: 0,
			Popular:      false,
		},
		{
			ID:           "pkg_builder",
			Name:         "Builder Pack",
			Description:  "Most popular for active builders. Includes 20% bonus credits.",
			PriceMinor:   49900, // ₹499.00
			Currency:     "INR",
			Credits:      6000,
			BonusCredits: 1000,
			Popular:      true,
		},
		{
			ID:           "pkg_pro",
			Name:         "Pro Studio",
			Description:  "High-volume coding & multi-model consensus debate. 50% bonus credits.",
			PriceMinor:   99900, // ₹999.00
			Currency:     "INR",
			Credits:      15000,
			BonusCredits: 5000,
			Popular:      false,
		},
		{
			ID:           "pkg_enterprise",
			Name:         "Autonomous Enterprise",
			Description:  "Heavy batch analysis and deep research workloads. 100% bonus credits.",
			PriceMinor:   499900, // ₹4,999.00
			Currency:     "INR",
			Credits:      100000,
			BonusCredits: 50000,
			Popular:      false,
		},
	}
}

// GetPackageByID looks up a credit package by ID.
func GetPackageByID(id string) (CreditPackage, bool) {
	for _, p := range PredefinedPackages() {
		if p.ID == id {
			return p, true
		}
	}
	return CreditPackage{}, false
}

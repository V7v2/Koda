package billing

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"math"
	"sort"
	"strings"
	"sync"
	"time"
)

func generateID(prefix string) string {
	b := make([]byte, 12)
	_, _ = rand.Read(b)
	return fmt.Sprintf("%s_%s", prefix, hex.EncodeToString(b))
}

type resResolution struct {
	txID         string
	operation    TransactionType // TxCapture or TxRelease
	actualCharge int64           // Actual requested customer charge (A)
	collected    int64           // Amount actually collected from wallet balance
	deficit      int64           // Uncollected overage
	released     int64           // Reserved amount released
	userID       string
}

// MemoryRepository provides a concurrency-safe, in-memory implementation of billing.Repository.
// It enforces all invariants (non-negative balance, reservation atomicity, idempotency).
type MemoryRepository struct {
	mu                sync.RWMutex
	wallets           map[string]*Wallet            // userID -> Wallet
	transactions      map[string]*WalletTransaction // txID -> WalletTransaction
	userTxMap         map[string][]string           // userID -> []txID
	payments          map[string]*Payment           // paymentID / orderID -> Payment
	paymentsByID      map[string]*Payment           // payment.ID -> Payment
	paymentsByOrderID map[string]*Payment           // providerOrderID -> Payment
	providerPays      map[string]*Payment           // providerPaymentID -> Payment
	aiUsage           map[string][]AIUsage          // userID -> []AIUsage
	settledRes        map[string]bool               // reserveTxID -> settled/released
	resolutions       map[string]resResolution      // reserveTxID -> resResolution
	topupRefs         map[string]string             // referenceID -> txID (scoped to TxTopUp)
	reserveRefs       map[string]string             // referenceID -> txID (scoped to TxReserve)
	attempts          map[string]*ProviderAttempt   // attemptID -> ProviderAttempt
	attemptsByRes     map[string]string             // reservationID -> attemptID
	userAttempts      map[string][]string           // userID -> []attemptID
}

// NewMemoryRepository initializes an empty in-memory billing repository.
func NewMemoryRepository() *MemoryRepository {
	return &MemoryRepository{
		wallets:           make(map[string]*Wallet),
		transactions:      make(map[string]*WalletTransaction),
		userTxMap:         make(map[string][]string),
		payments:          make(map[string]*Payment),
		paymentsByID:      make(map[string]*Payment),
		paymentsByOrderID: make(map[string]*Payment),
		providerPays:      make(map[string]*Payment),
		aiUsage:           make(map[string][]AIUsage),
		settledRes:        make(map[string]bool),
		resolutions:       make(map[string]resResolution),
		topupRefs:         make(map[string]string),
		reserveRefs:       make(map[string]string),
		attempts:          make(map[string]*ProviderAttempt),
		attemptsByRes:     make(map[string]string),
		userAttempts:      make(map[string][]string),
	}
}

func (m *MemoryRepository) GetOrCreateWallet(ctx context.Context, userID string) (*Wallet, error) {
	if strings.TrimSpace(userID) == "" {
		return nil, ErrWalletNotFound
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	w, ok := m.wallets[userID]
	if !ok {
		now := time.Now().UTC()
		w = &Wallet{
			ID:              generateID("wal"),
			UserID:          userID,
			Balance:         0,
			ReservedBalance: 0,
			Currency:        "CREDITS",
			CreatedAt:       now,
			UpdatedAt:       now,
		}
		m.wallets[userID] = w
	}
	// Return a copy to prevent external mutation outside of repository locks
	wCopy := *w
	return &wCopy, nil
}

func (m *MemoryRepository) GetWallet(ctx context.Context, userID string) (*Wallet, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	w, ok := m.wallets[userID]
	if !ok {
		return nil, ErrWalletNotFound
	}
	wCopy := *w
	return &wCopy, nil
}

func (m *MemoryRepository) ReserveCredits(ctx context.Context, userID string, amount int64, refID, desc string) (*WalletTransaction, error) {
	if amount <= 0 {
		return nil, ErrInvalidAmount
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	// 1. Idempotency Check on reference_id
	cleanedRef := strings.TrimSpace(refID)
	if cleanedRef != "" {
		if prevTxID, exists := m.reserveRefs[cleanedRef]; exists {
			if prevTx, found := m.transactions[prevTxID]; found {
				if prevTx.UserID != userID {
					return nil, fmt.Errorf("%w: reference %q already exists for another user", ErrDuplicateReferenceConflict, cleanedRef)
				}
				if res, resolved := m.resolutions[prevTxID]; resolved {
					return nil, fmt.Errorf("%w: reference %q has already been resolved (%s)", ErrDuplicateReferenceConflict, cleanedRef, res.operation)
				}
				if prevTx.Amount != amount {
					return nil, fmt.Errorf("%w: reference %q already reserved with amount %d, requested %d", ErrDuplicateReferenceConflict, cleanedRef, prevTx.Amount, amount)
				}
				// Exact match idempotent replay
				txCopy := *prevTx
				return &txCopy, nil
			}
		}
	}

	w, ok := m.wallets[userID]
	if !ok {
		now := time.Now().UTC()
		w = &Wallet{
			ID:              generateID("wal"),
			UserID:          userID,
			Balance:         0,
			ReservedBalance: 0,
			Currency:        "CREDITS",
			CreatedAt:       now,
			UpdatedAt:       now,
		}
		m.wallets[userID] = w
	}

	avail := w.Balance - w.ReservedBalance
	if avail < amount {
		return nil, ErrInsufficientBalance
	}

	if w.ReservedBalance > math.MaxInt64-amount {
		return nil, ErrBalanceOverflow
	}

	w.ReservedBalance += amount
	now := time.Now().UTC()
	w.UpdatedAt = now

	tx := &WalletTransaction{
		ID:              generateID("tx_res"),
		UserID:          userID,
		WalletID:        w.ID,
		TransactionType: TxReserve,
		Amount:          amount,
		BalanceAfter:    w.Balance,
		ReservedAfter:   w.ReservedBalance,
		ReferenceID:     refID,
		Description:     desc,
		Metadata: map[string]any{
			"reservedAmount": amount,
		},
		CreatedAt: now,
	}

	m.transactions[tx.ID] = tx
	m.userTxMap[userID] = append(m.userTxMap[userID], tx.ID)
	if cleanedRef != "" {
		m.reserveRefs[cleanedRef] = tx.ID
	}

	txCopy := *tx
	return &txCopy, nil
}

func (m *MemoryRepository) SettleReservation(ctx context.Context, userID string, reserveTxID string, actualAmount int64, refID, desc string) (*WalletTransaction, error) {
	if actualAmount < 0 {
		return nil, ErrInvalidAmount
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	// 1. Check existing resolution for idempotency and conflict prevention
	if res, already := m.resolutions[reserveTxID]; already {
		if res.operation == TxRelease {
			return nil, ErrReservationAlreadyReleased
		}
		if res.operation == TxCapture {
			if res.userID != userID {
				return nil, ErrInvalidReservation
			}
			if res.actualCharge != actualAmount {
				return nil, fmt.Errorf("%w: requested %d but previously settled for %d", ErrSettlementAmountMismatch, actualAmount, res.actualCharge)
			}
			// Idempotent retry: return previously generated capture transaction
			if prevTx, ok := m.transactions[res.txID]; ok {
				txCopy := *prevTx
				return &txCopy, nil
			}
		}
		return nil, ErrInvalidReservation
	}

	reserveTx, ok := m.transactions[reserveTxID]
	if !ok || reserveTx.TransactionType != TxReserve || reserveTx.UserID != userID {
		return nil, ErrInvalidReservation
	}

	w, ok := m.wallets[userID]
	if !ok {
		return nil, ErrWalletNotFound
	}

	reservedAmt := reserveTx.Amount
	var collected int64
	var released int64
	var deficit int64

	if actualAmount <= reservedAmt {
		collected = actualAmount
		released = reservedAmt - actualAmount
		deficit = 0
	} else {
		overage := actualAmount - reservedAmt
		var unreserved int64
		if w.Balance > w.ReservedBalance {
			unreserved = w.Balance - w.ReservedBalance
		}
		additional := overage
		if additional > unreserved {
			additional = unreserved
		}
		collected = reservedAmt + additional
		released = 0
		deficit = actualAmount - collected
	}

	// Release reserved portion and deduct collected amount
	w.ReservedBalance -= reservedAmt
	if w.ReservedBalance < 0 {
		w.ReservedBalance = 0
	}

	w.Balance -= collected
	if w.Balance < 0 {
		w.Balance = 0
	}

	if w.ReservedBalance > w.Balance {
		return nil, fmt.Errorf("invariant violation: reserved_balance (%d) exceeds balance (%d)", w.ReservedBalance, w.Balance)
	}

	now := time.Now().UTC()
	w.UpdatedAt = now
	m.settledRes[reserveTxID] = true

	tx := &WalletTransaction{
		ID:              generateID("tx_cap"),
		UserID:          userID,
		WalletID:        w.ID,
		TransactionType: TxCapture,
		Amount:          -collected,
		BalanceAfter:    w.Balance,
		ReservedAfter:   w.ReservedBalance,
		ReferenceID:     refID,
		Description:     desc,
		Metadata: map[string]any{
			"reserveTxId":         reserveTxID,
			"reservedAmount":      reservedAmt,
			"actualChargeCredits": actualAmount,
			"collectedCredits":    collected,
			"deficitCredits":      deficit,
			"releasedCredits":     released,
			"settledAmount":       collected,
		},
		CreatedAt: now,
	}

	m.transactions[tx.ID] = tx
	m.userTxMap[userID] = append(m.userTxMap[userID], tx.ID)
	m.resolutions[reserveTxID] = resResolution{
		txID:         tx.ID,
		operation:    TxCapture,
		actualCharge: actualAmount,
		collected:    collected,
		deficit:      deficit,
		released:     released,
		userID:       userID,
	}

	txCopy := *tx
	return &txCopy, nil
}

func (m *MemoryRepository) ReleaseReservation(ctx context.Context, userID string, reserveTxID string, refID, desc string) (*WalletTransaction, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	// 1. Check existing resolution for idempotency and conflict prevention
	if res, already := m.resolutions[reserveTxID]; already {
		if res.operation == TxCapture {
			return nil, ErrReservationAlreadySettled
		}
		if res.operation == TxRelease {
			if res.userID != userID {
				return nil, ErrInvalidReservation
			}
			// Idempotent retry: return previously generated release transaction
			if prevTx, ok := m.transactions[res.txID]; ok {
				txCopy := *prevTx
				return &txCopy, nil
			}
		}
		return nil, ErrInvalidReservation
	}

	reserveTx, ok := m.transactions[reserveTxID]
	if !ok || reserveTx.TransactionType != TxReserve || reserveTx.UserID != userID {
		return nil, ErrInvalidReservation
	}

	w, ok := m.wallets[userID]
	if !ok {
		return nil, ErrWalletNotFound
	}

	reservedAmt := reserveTx.Amount
	w.ReservedBalance -= reservedAmt
	if w.ReservedBalance < 0 {
		w.ReservedBalance = 0
	}

	now := time.Now().UTC()
	w.UpdatedAt = now
	m.settledRes[reserveTxID] = true

	tx := &WalletTransaction{
		ID:              generateID("tx_rel"),
		UserID:          userID,
		WalletID:        w.ID,
		TransactionType: TxRelease,
		Amount:          0,
		BalanceAfter:    w.Balance,
		ReservedAfter:   w.ReservedBalance,
		ReferenceID:     refID,
		Description:     desc,
		Metadata: map[string]any{
			"reserveTxId":    reserveTxID,
			"releasedAmount": reservedAmt,
		},
		CreatedAt: now,
	}

	m.transactions[tx.ID] = tx
	m.userTxMap[userID] = append(m.userTxMap[userID], tx.ID)
	m.resolutions[reserveTxID] = resResolution{
		txID:         tx.ID,
		operation:    TxRelease,
		actualCharge: 0,
		collected:    0,
		deficit:      0,
		released:     reservedAmt,
		userID:       userID,
	}

	txCopy := *tx
	return &txCopy, nil
}

// ListUnsettledReservations returns all reservations that have not yet been settled or released and were created before the cutoff.
func (m *MemoryRepository) ListUnsettledReservations(ctx context.Context, olderThan time.Duration) ([]WalletTransaction, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	var result []WalletTransaction
	cutoff := time.Now().UTC().Add(-olderThan)
	for _, tx := range m.transactions {
		if tx.TransactionType == TxReserve {
			if _, resolved := m.resolutions[tx.ID]; !resolved {
				if tx.CreatedAt.Before(cutoff) || tx.CreatedAt.Equal(cutoff) {
					result = append(result, *tx)
				}
			}
		}
	}
	return result, nil
}

func (m *MemoryRepository) TopUpWallet(ctx context.Context, userID string, amount int64, refID, desc string, metadata map[string]any) (*WalletTransaction, error) {
	if amount <= 0 {
		return nil, ErrInvalidAmount
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	// 1. Idempotency Check on reference_id
	cleanedRef := strings.TrimSpace(refID)
	if cleanedRef != "" {
		if prevTxID, exists := m.topupRefs[cleanedRef]; exists {
			if prevTx, found := m.transactions[prevTxID]; found {
				if prevTx.UserID == userID && prevTx.Amount == amount {
					// Exact match idempotent replay
					txCopy := *prevTx
					return &txCopy, nil
				}
				// Conflict: same reference already used with different user or amount
				return nil, fmt.Errorf("%w: reference %q already processed for user %q with amount %d",
					ErrDuplicateReferenceConflict, cleanedRef, prevTx.UserID, prevTx.Amount)
			}
		}
	}

	w, ok := m.wallets[userID]
	now := time.Now().UTC()
	if !ok {
		w = &Wallet{
			ID:              generateID("wal"),
			UserID:          userID,
			Balance:         0,
			ReservedBalance: 0,
			Currency:        "CREDITS",
			CreatedAt:       now,
			UpdatedAt:       now,
		}
		m.wallets[userID] = w
	}

	// 2. Safe Arithmetic: overflow check
	if w.Balance > math.MaxInt64-amount {
		return nil, ErrBalanceOverflow
	}

	w.Balance += amount
	w.UpdatedAt = now

	tx := &WalletTransaction{
		ID:              generateID("tx_top"),
		UserID:          userID,
		WalletID:        w.ID,
		TransactionType: TxTopUp,
		Amount:          amount,
		BalanceAfter:    w.Balance,
		ReservedAfter:   w.ReservedBalance,
		ReferenceID:     refID,
		Description:     desc,
		Metadata:        metadata,
		CreatedAt:       now,
	}

	m.transactions[tx.ID] = tx
	m.userTxMap[userID] = append(m.userTxMap[userID], tx.ID)
	if cleanedRef != "" {
		m.topupRefs[cleanedRef] = tx.ID
	}

	txCopy := *tx
	return &txCopy, nil
}

func (m *MemoryRepository) RefundWallet(ctx context.Context, userID string, amount int64, refID, desc string) (*WalletTransaction, error) {
	if amount <= 0 {
		return nil, ErrInvalidAmount
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	w, ok := m.wallets[userID]
	if !ok {
		return nil, ErrWalletNotFound
	}

	// Safe Arithmetic: overflow check
	if w.Balance > math.MaxInt64-amount {
		return nil, ErrBalanceOverflow
	}

	now := time.Now().UTC()
	w.Balance += amount
	w.UpdatedAt = now

	tx := &WalletTransaction{
		ID:              generateID("tx_ref"),
		UserID:          userID,
		WalletID:        w.ID,
		TransactionType: TxRefund,
		Amount:          amount,
		BalanceAfter:    w.Balance,
		ReservedAfter:   w.ReservedBalance,
		ReferenceID:     refID,
		Description:     desc,
		CreatedAt:       now,
	}

	m.transactions[tx.ID] = tx
	m.userTxMap[userID] = append(m.userTxMap[userID], tx.ID)

	txCopy := *tx
	return &txCopy, nil
}

func (m *MemoryRepository) AdjustWallet(ctx context.Context, userID string, amount int64, refID, desc string) (*WalletTransaction, error) {
	if amount == 0 {
		return nil, ErrInvalidAmount
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	w, ok := m.wallets[userID]
	if !ok {
		return nil, ErrWalletNotFound
	}

	if amount > 0 {
		if w.Balance > math.MaxInt64-amount {
			return nil, ErrBalanceOverflow
		}
	} else {
		if amount == math.MinInt64 {
			return nil, ErrInvalidAmount
		}
		deduct := -amount
		if w.AvailableBalance() < deduct {
			return nil, ErrInsufficientBalance
		}
	}

	now := time.Now().UTC()
	w.Balance += amount
	if w.Balance < 0 {
		w.Balance = 0
	}
	w.UpdatedAt = now

	tx := &WalletTransaction{
		ID:              generateID("tx_adj"),
		UserID:          userID,
		WalletID:        w.ID,
		TransactionType: TxAdjustment,
		Amount:          amount,
		BalanceAfter:    w.Balance,
		ReservedAfter:   w.ReservedBalance,
		ReferenceID:     refID,
		Description:     desc,
		CreatedAt:       now,
	}

	m.transactions[tx.ID] = tx
	m.userTxMap[userID] = append(m.userTxMap[userID], tx.ID)

	txCopy := *tx
	return &txCopy, nil
}

func (m *MemoryRepository) ListTransactions(ctx context.Context, userID string, limit int) ([]WalletTransaction, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	txIDs := m.userTxMap[userID]
	if len(txIDs) == 0 {
		return []WalletTransaction{}, nil
	}

	var results []WalletTransaction
	for _, id := range txIDs {
		if tx, ok := m.transactions[id]; ok {
			results = append(results, *tx)
		}
	}

	// Sort descending by CreatedAt
	sort.Slice(results, func(i, j int) bool {
		return results[i].CreatedAt.After(results[j].CreatedAt)
	})

	if limit > 0 && len(results) > limit {
		results = results[:limit]
	}
	return results, nil
}

func (m *MemoryRepository) GetTransaction(ctx context.Context, txID string) (*WalletTransaction, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	tx, ok := m.transactions[txID]
	if !ok {
		return nil, ErrWalletNotFound
	}
	txCopy := *tx
	return &txCopy, nil
}

func (m *MemoryRepository) resolvePaymentLocked(ref string) (*Payment, error) {
	pByID := m.paymentsByID[ref]
	pByOrder := m.paymentsByOrderID[ref]

	if pByID != nil && pByOrder != nil {
		if pByID.ID != pByOrder.ID {
			return nil, ErrAmbiguousPaymentOrder
		}
		return pByID, nil
	}
	if pByID != nil {
		return pByID, nil
	}
	if pByOrder != nil {
		return pByOrder, nil
	}
	return nil, ErrPaymentNotFound
}

func (m *MemoryRepository) CreatePayment(ctx context.Context, payment Payment) (*Payment, error) {
	if payment.ID == "" {
		payment.ID = generateID("pay")
	}
	if err := ValidateInternalPaymentID(payment.ID); err != nil {
		return nil, err
	}
	if err := ValidateProviderOrderID(payment.ProviderOrderID); err != nil {
		return nil, err
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	// Same-column uniqueness
	if _, exists := m.paymentsByOrderID[payment.ProviderOrderID]; exists {
		return nil, ErrDuplicatePayment
	}
	if _, exists := m.paymentsByID[payment.ID]; exists {
		return nil, ErrDuplicatePayment
	}

	// Cross-column collision prevention (defense-in-depth)
	if _, exists := m.paymentsByID[payment.ProviderOrderID]; exists {
		return nil, ErrDuplicatePayment
	}
	if _, exists := m.paymentsByOrderID[payment.ID]; exists {
		return nil, ErrDuplicatePayment
	}

	now := time.Now().UTC()
	payment.CreatedAt = now
	payment.UpdatedAt = now

	pCopy := payment
	if m.paymentsByID == nil {
		m.paymentsByID = make(map[string]*Payment)
	}
	if m.paymentsByOrderID == nil {
		m.paymentsByOrderID = make(map[string]*Payment)
	}
	m.paymentsByID[payment.ID] = &pCopy
	m.paymentsByOrderID[payment.ProviderOrderID] = &pCopy
	return &pCopy, nil
}

func (m *MemoryRepository) GetPaymentByProviderPaymentID(ctx context.Context, paymentID string) (*Payment, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	p, ok := m.providerPays[paymentID]
	if !ok {
		return nil, ErrPaymentNotFound
	}
	pCopy := *p
	return &pCopy, nil
}

func (m *MemoryRepository) GetPaymentByOrderID(ctx context.Context, orderID string) (*Payment, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	p, err := m.resolvePaymentLocked(orderID)
	if err != nil {
		return nil, err
	}
	pCopy := *p
	return &pCopy, nil
}

func (m *MemoryRepository) ClaimPaymentOrderForSettlement(ctx context.Context, orderID, paymentID string) (*Payment, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	p, err := m.resolvePaymentLocked(orderID)
	if err != nil {
		return nil, err
	}

	normStatus := NormalizePaymentStatus(p.Status)

	// Terminal orders cannot be claimed for settlement
	if normStatus == PaymentStatusFailed || normStatus == PaymentStatusExpired || normStatus == PaymentStatusRefunded {
		return nil, ErrInvalidPaymentTransition
	}

	// If already succeeded, only identical paymentID is accepted as idempotent replay
	if normStatus == PaymentStatusSucceeded {
		if p.ProviderPaymentID == paymentID {
			pCopy := *p
			return &pCopy, nil
		}
		return nil, ErrDuplicatePayment
	}

	// If already claimed in processing, only identical paymentID may resume/retry
	if normStatus == PaymentStatusProcessing {
		if p.ProviderPaymentID == paymentID {
			pCopy := *p
			return &pCopy, nil
		}
		return nil, ErrDuplicatePayment
	}

	// Atomically claim the order from CREATED or PENDING
	if normStatus == PaymentStatusCreated || normStatus == PaymentStatusPending {
		p.Status = PaymentStatusProcessing
		p.ProviderPaymentID = paymentID
		p.UpdatedAt = time.Now().UTC()
		if paymentID != "" {
			m.providerPays[paymentID] = p
		}
		pCopy := *p
		return &pCopy, nil
	}

	return nil, ErrInvalidPaymentTransition
}

func (m *MemoryRepository) UpdatePaymentStatus(ctx context.Context, orderID, paymentID string, status PaymentStatus, signature string) (*Payment, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	p, err := m.resolvePaymentLocked(orderID)
	if err != nil {
		return nil, err
	}

	normCurrent := NormalizePaymentStatus(p.Status)
	normTarget := NormalizePaymentStatus(status)

	if normCurrent == normTarget {
		if paymentID != "" {
			p.ProviderPaymentID = paymentID
			m.providerPays[paymentID] = p
		}
		if signature != "" {
			p.Signature = signature
		}
		p.UpdatedAt = time.Now().UTC()
		pCopy := *p
		return &pCopy, nil
	}

	if !IsValidPaymentTransition(normCurrent, normTarget) {
		return nil, ErrInvalidPaymentTransition
	}

	p.Status = normTarget
	if paymentID != "" {
		p.ProviderPaymentID = paymentID
		m.providerPays[paymentID] = p
	}
	if signature != "" {
		p.Signature = signature
	}
	p.UpdatedAt = time.Now().UTC()

	pCopy := *p
	return &pCopy, nil
}

func (m *MemoryRepository) RecordAIUsage(ctx context.Context, usage AIUsage) error {
	m.mu.Lock()
	defer m.mu.Unlock()

	if m.aiUsage == nil {
		m.aiUsage = make(map[string][]AIUsage)
	}

	if usage.ID == "" {
		usage.ID = generateID("use")
	}
	if usage.CreatedAt.IsZero() {
		usage.CreatedAt = time.Now().UTC()
	}

	for _, existing := range m.aiUsage[usage.UserID] {
		if existing.ID == usage.ID {
			return nil // Idempotent: already recorded
		}
	}

	m.aiUsage[usage.UserID] = append(m.aiUsage[usage.UserID], usage)
	return nil
}

func (m *MemoryRepository) ListAIUsage(ctx context.Context, userID string, limit int) ([]AIUsage, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	items := m.aiUsage[userID]
	if len(items) == 0 {
		return []AIUsage{}, nil
	}

	results := make([]AIUsage, len(items))
	copy(results, items)

	// Sort descending
	sort.Slice(results, func(i, j int) bool {
		return results[i].CreatedAt.After(results[j].CreatedAt)
	})

	if limit > 0 && len(results) > limit {
		results = results[:limit]
	}
	return results, nil
}

func (m *MemoryRepository) GetWalletSummary(ctx context.Context, userID string) (*WalletSummary, error) {
	w, err := m.GetOrCreateWallet(ctx, userID)
	if err != nil {
		return nil, err
	}

	m.mu.RLock()
	defer m.mu.RUnlock()

	var totalPurchased int64
	var totalConsumed int64

	txIDs := m.userTxMap[userID]
	for _, id := range txIDs {
		if tx, ok := m.transactions[id]; ok {
			switch tx.TransactionType {
			case TxTopUp:
				totalPurchased += tx.Amount
			case TxCapture:
				totalConsumed += -tx.Amount
			}
		}
	}

	txs, _ := m.ListTransactions(ctx, userID, 20)
	usages, _ := m.ListAIUsage(ctx, userID, 20)

	return &WalletSummary{
		Wallet:         *w,
		Available:      w.AvailableBalance(),
		TotalPurchased: totalPurchased,
		TotalConsumed:  totalConsumed,
		RecentLedger:   txs,
		RecentAIUsage:  usages,
	}, nil
}


func cloneProviderAttempt(a *ProviderAttempt) *ProviderAttempt {
	if a == nil {
		return nil
	}
	cp := *a
	if a.Metadata != nil {
		cp.Metadata = make(map[string]any, len(a.Metadata))
		for k, v := range a.Metadata {
		cp.Metadata[k] = v
		}
	}
	return &cp
}

func (m *MemoryRepository) CreateAttempt(ctx context.Context, attempt ProviderAttempt) (*ProviderAttempt, error) {
	if strings.TrimSpace(attempt.UserID) == "" {
		return nil, fmt.Errorf("user_id cannot be empty")
	}
	if strings.TrimSpace(attempt.TaskID) == "" {
		return nil, fmt.Errorf("task_id cannot be empty")
	}
	if attempt.ID == "" {
		attempt.ID = generateID("att")
	}

	attempt.Status = NormalizeAttemptStatus(attempt.Status)
	if attempt.Status == "" {
		attempt.Status = AttemptStatusRequestCreated
	}
	if !IsKnownAttemptStatus(attempt.Status) {
		return nil, fmt.Errorf("%w: unknown status %s", ErrInvalidAttemptTransition, attempt.Status)
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	if _, exists := m.attempts[attempt.ID]; exists {
		return nil, ErrDuplicateAttempt
	}

	resID := strings.TrimSpace(attempt.ReservationID)
	if resID != "" {
		if existingAttID, exists := m.attemptsByRes[resID]; exists {
			if existingAttID != attempt.ID {
				return nil, ErrDuplicateReservationAssociation
			}
		}
	}

	now := time.Now().UTC()
	if attempt.CreatedAt.IsZero() {
		attempt.CreatedAt = now
	}
	attempt.UpdatedAt = now

	cp := cloneProviderAttempt(&attempt)
	m.attempts[attempt.ID] = cp
	if resID != "" {
		m.attemptsByRes[resID] = attempt.ID
	}
	m.userAttempts[attempt.UserID] = append(m.userAttempts[attempt.UserID], attempt.ID)

	return cloneProviderAttempt(cp), nil
}

func (m *MemoryRepository) GetAttempt(ctx context.Context, attemptID string) (*ProviderAttempt, error) {
	if strings.TrimSpace(attemptID) == "" {
		return nil, ErrAttemptNotFound
	}

	m.mu.RLock()
	defer m.mu.RUnlock()

	att, ok := m.attempts[attemptID]
	if !ok {
		return nil, ErrAttemptNotFound
	}
	return cloneProviderAttempt(att), nil
}

func (m *MemoryRepository) GetAttemptByReservationID(ctx context.Context, reservationID string) (*ProviderAttempt, error) {
	resID := strings.TrimSpace(reservationID)
	if resID == "" {
		return nil, ErrAttemptNotFound
	}

	m.mu.RLock()
	defer m.mu.RUnlock()

	attID, ok := m.attemptsByRes[resID]
	if !ok {
		return nil, ErrAttemptNotFound
	}
	att, ok := m.attempts[attID]
	if !ok {
		return nil, ErrAttemptNotFound
	}
	return cloneProviderAttempt(att), nil
}

func (m *MemoryRepository) UpdateAttemptStatus(ctx context.Context, attemptID string, fromStatus, toStatus AttemptStatus, update AttemptUpdate) (*ProviderAttempt, error) {
	if strings.TrimSpace(attemptID) == "" {
		return nil, ErrAttemptNotFound
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	att, ok := m.attempts[attemptID]
	if !ok {
		return nil, ErrAttemptNotFound
	}

	if fromStatus != "" {
		normFrom := NormalizeAttemptStatus(fromStatus)
		if att.Status != normFrom {
			return nil, fmt.Errorf("%w: expected status %s, current is %s", ErrInvalidAttemptTransition, normFrom, att.Status)
		}
	}

	targetStatus := NormalizeAttemptStatus(toStatus)
	if targetStatus == "" {
		targetStatus = att.Status
	}
	if !IsValidAttemptTransition(att.Status, targetStatus) {
		return nil, fmt.Errorf("%w: cannot transition from %s to %s", ErrInvalidAttemptTransition, att.Status, targetStatus)
	}

	if update.ReservationID != nil {
		newRes := strings.TrimSpace(*update.ReservationID)
		if newRes != "" {
			if existingAttID, exists := m.attemptsByRes[newRes]; exists && existingAttID != att.ID {
				return nil, ErrDuplicateReservationAssociation
			}
			m.attemptsByRes[newRes] = att.ID
		}
		att.ReservationID = newRes
	}
	if update.ProviderAttemptID != nil {
		att.ProviderAttemptID = *update.ProviderAttemptID
	}
	if update.EstimatedCredits != nil {
		att.EstimatedCredits = *update.EstimatedCredits
	}
	if update.ActualCredits != nil {
		att.ActualCredits = *update.ActualCredits
	}
	if update.SettlementTxID != nil {
		att.SettlementTxID = *update.SettlementTxID
	}
	if update.InputTokens != nil {
		att.InputTokens = *update.InputTokens
	}
	if update.OutputTokens != nil {
		att.OutputTokens = *update.OutputTokens
	}
	if update.TotalTokens != nil {
		att.TotalTokens = *update.TotalTokens
	}
	if update.CachedTokens != nil {
		att.CachedTokens = *update.CachedTokens
	}
	if update.UsageReconciled != nil {
		att.UsageReconciled = *update.UsageReconciled
	}
	if update.ErrorNote != nil {
		att.ErrorNote = *update.ErrorNote
	}
	if update.ReconciliationStatus != nil {
		att.ReconciliationStatus = *update.ReconciliationStatus
	}
	if update.ReconciliationNote != nil {
		att.ReconciliationNote = *update.ReconciliationNote
	}
	if update.SubmittedAt != nil {
		att.SubmittedAt = update.SubmittedAt
	}
	if update.CompletedAt != nil {
		att.CompletedAt = update.CompletedAt
	}
	if update.SettledAt != nil {
		att.SettledAt = update.SettledAt
	}
	if update.Metadata != nil {
		if att.Metadata == nil {
			att.Metadata = make(map[string]any)
		}
		for k, v := range update.Metadata {
			att.Metadata[k] = v
		}
	}

	att.Status = targetStatus
	att.UpdatedAt = time.Now().UTC()

	return cloneProviderAttempt(att), nil
}

func (m *MemoryRepository) ListUnsettledAttempts(ctx context.Context, olderThan time.Duration) ([]ProviderAttempt, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	now := time.Now().UTC()
	var result []ProviderAttempt
	for _, att := range m.attempts {
		if att.Status == AttemptStatusSettled || att.Status == AttemptStatusReleased {
			continue
		}
		if olderThan > 0 && now.Sub(att.CreatedAt) < olderThan {
			continue
		}
		result = append(result, *cloneProviderAttempt(att))
	}
	return result, nil
}

func (m *MemoryRepository) ListAttempts(ctx context.Context, userID string, limit int) ([]ProviderAttempt, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	if limit <= 0 {
		limit = 50
	}

	var matched []*ProviderAttempt
	if userID != "" {
		ids := m.userAttempts[userID]
		for _, id := range ids {
			if att, ok := m.attempts[id]; ok {
				matched = append(matched, att)
			}
		}
	} else {
		for _, att := range m.attempts {
			matched = append(matched, att)
		}
	}

	// Sort descending by CreatedAt
	for i := 0; i < len(matched)-1; i++ {
		for j := i + 1; j < len(matched); j++ {
			if matched[i].CreatedAt.Before(matched[j].CreatedAt) {
				matched[i], matched[j] = matched[j], matched[i]
			}
		}
	}

	if len(matched) > limit {
		matched = matched[:limit]
	}

	result := make([]ProviderAttempt, len(matched))
	for i, att := range matched {
		result[i] = *cloneProviderAttempt(att)
	}
	return result, nil
}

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
	txID      string
	operation TransactionType // TxCapture or TxRelease
	amount    int64
	userID    string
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
			if res.amount != actualAmount {
				return nil, fmt.Errorf("%w: requested %d but previously settled for %d", ErrSettlementAmountMismatch, actualAmount, res.amount)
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
	if actualAmount > reservedAmt {
		// Prevent settlement exceeding reservation buffer
		actualAmount = reservedAmt
	}

	// Release reserved portion and deduct actual amount
	w.ReservedBalance -= reservedAmt
	if w.ReservedBalance < 0 {
		w.ReservedBalance = 0
	}

	w.Balance -= actualAmount
	if w.Balance < 0 {
		w.Balance = 0
	}

	now := time.Now().UTC()
	w.UpdatedAt = now
	m.settledRes[reserveTxID] = true

	tx := &WalletTransaction{
		ID:              generateID("tx_cap"),
		UserID:          userID,
		WalletID:        w.ID,
		TransactionType: TxCapture,
		Amount:          -actualAmount,
		BalanceAfter:    w.Balance,
		ReservedAfter:   w.ReservedBalance,
		ReferenceID:     refID,
		Description:     desc,
		Metadata: map[string]any{
			"reserveTxId":    reserveTxID,
			"reservedAmount": reservedAmt,
			"settledAmount":  actualAmount,
			"releasedAmount": reservedAmt - actualAmount,
		},
		CreatedAt: now,
	}

	m.transactions[tx.ID] = tx
	m.userTxMap[userID] = append(m.userTxMap[userID], tx.ID)
	m.resolutions[reserveTxID] = resResolution{
		txID:      tx.ID,
		operation: TxCapture,
		amount:    actualAmount,
		userID:    userID,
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
		txID:      tx.ID,
		operation: TxRelease,
		amount:    0,
		userID:    userID,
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
	if err := ValidateProviderOrderID(payment.ProviderOrderID); err != nil {
		return nil, err
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	if _, exists := m.paymentsByOrderID[payment.ProviderOrderID]; exists {
		return nil, ErrDuplicatePayment
	}
	if payment.ID != "" {
		if _, exists := m.paymentsByID[payment.ID]; exists {
			return nil, ErrDuplicatePayment
		}
	}

	now := time.Now().UTC()
	if payment.ID == "" {
		payment.ID = generateID("pay")
	}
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

	if usage.ID == "" {
		usage.ID = generateID("use")
	}
	if usage.CreatedAt.IsZero() {
		usage.CreatedAt = time.Now().UTC()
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

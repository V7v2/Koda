package billing

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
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

// MemoryRepository provides a concurrency-safe, in-memory implementation of billing.Repository.
// It enforces all invariants (non-negative balance, reservation atomicity, idempotency).
type MemoryRepository struct {
	mu           sync.RWMutex
	wallets      map[string]*Wallet            // userID -> Wallet
	transactions map[string]*WalletTransaction // txID -> WalletTransaction
	userTxMap    map[string][]string           // userID -> []txID
	payments     map[string]*Payment           // paymentID / orderID -> Payment
	providerPays map[string]*Payment           // providerPaymentID -> Payment
	aiUsage      map[string][]AIUsage          // userID -> []AIUsage
	settledRes   map[string]bool               // reserveTxID -> settled/released
}

// NewMemoryRepository initializes an empty in-memory billing repository.
func NewMemoryRepository() *MemoryRepository {
	return &MemoryRepository{
		wallets:      make(map[string]*Wallet),
		transactions: make(map[string]*WalletTransaction),
		userTxMap:    make(map[string][]string),
		payments:     make(map[string]*Payment),
		providerPays: make(map[string]*Payment),
		aiUsage:      make(map[string][]AIUsage),
		settledRes:   make(map[string]bool),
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

	if m.settledRes[reserveTxID] {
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

	txCopy := *tx
	return &txCopy, nil
}

func (m *MemoryRepository) ReleaseReservation(ctx context.Context, userID string, reserveTxID string, refID, desc string) (*WalletTransaction, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	if m.settledRes[reserveTxID] {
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

	txCopy := *tx
	return &txCopy, nil
}

func (m *MemoryRepository) TopUpWallet(ctx context.Context, userID string, amount int64, refID, desc string, metadata map[string]any) (*WalletTransaction, error) {
	if amount <= 0 {
		return nil, ErrInvalidAmount
	}

	m.mu.Lock()
	defer m.mu.Unlock()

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
	m.mu.Lock()
	defer m.mu.Unlock()

	w, ok := m.wallets[userID]
	if !ok {
		return nil, ErrWalletNotFound
	}

	if amount < 0 && w.AvailableBalance() < -amount {
		return nil, ErrInsufficientBalance
	}

	now := time.Now().UTC()
	w.Balance += amount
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

func (m *MemoryRepository) CreatePayment(ctx context.Context, payment Payment) (*Payment, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	if payment.ProviderOrderID != "" {
		if _, exists := m.payments[payment.ProviderOrderID]; exists {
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
	m.payments[payment.ID] = &pCopy
	if payment.ProviderOrderID != "" {
		m.payments[payment.ProviderOrderID] = &pCopy
	}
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

	p, ok := m.payments[orderID]
	if !ok {
		return nil, ErrPaymentNotFound
	}
	pCopy := *p
	return &pCopy, nil
}

func (m *MemoryRepository) UpdatePaymentStatus(ctx context.Context, orderID, paymentID string, status PaymentStatus, signature string) (*Payment, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	p, ok := m.payments[orderID]
	if !ok {
		return nil, ErrPaymentNotFound
	}

	p.Status = status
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

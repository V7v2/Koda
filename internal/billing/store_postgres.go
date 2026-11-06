package billing

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

var (
	ErrPostgresUnconfigured = errors.New("postgresql database is not configured (set DATABASE_URL or POSTGRES_URL)")
)

// PostgresRepository provides an ACID, row-level locking implementation of billing.Repository
// for multi-instance production environments using PostgreSQL.
type PostgresRepository struct {
	db *sql.DB
}

// NewPostgresRepository initializes the repository from an existing *sql.DB pool.
func NewPostgresRepository(db *sql.DB) *PostgresRepository {
	return &PostgresRepository{db: db}
}

// DB returns the underlying sql.DB instance.
func (p *PostgresRepository) DB() *sql.DB {
	return p.db
}

func (p *PostgresRepository) GetOrCreateWallet(ctx context.Context, userID string) (*Wallet, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}
	if strings.TrimSpace(userID) == "" {
		return nil, ErrWalletNotFound
	}

	tx, err := p.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	var w Wallet
	err = tx.QueryRowContext(ctx, `
		SELECT id, user_id, balance, reserved_balance, currency, created_at, updated_at
		FROM wallets WHERE user_id = $1 FOR UPDATE
	`, userID).Scan(&w.ID, &w.UserID, &w.Balance, &w.ReservedBalance, &w.Currency, &w.CreatedAt, &w.UpdatedAt)

	if errors.Is(err, sql.ErrNoRows) {
		w = Wallet{
			ID:              generateID("wal"),
			UserID:          userID,
			Balance:         0,
			ReservedBalance: 0,
			Currency:        "CREDITS",
			CreatedAt:       time.Now().UTC(),
			UpdatedAt:       time.Now().UTC(),
		}
		_, err = tx.ExecContext(ctx, `
			INSERT INTO wallets (id, user_id, balance, reserved_balance, currency, created_at, updated_at)
			VALUES ($1, $2, $3, $4, $5, $6, $7)
		`, w.ID, w.UserID, w.Balance, w.ReservedBalance, w.Currency, w.CreatedAt, w.UpdatedAt)
		if err != nil {
			return nil, fmt.Errorf("insert wallet: %w", err)
		}
	} else if err != nil {
		return nil, fmt.Errorf("query wallet: %w", err)
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return &w, nil
}

func (p *PostgresRepository) GetWallet(ctx context.Context, userID string) (*Wallet, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}

	var w Wallet
	err := p.db.QueryRowContext(ctx, `
		SELECT id, user_id, balance, reserved_balance, currency, created_at, updated_at
		FROM wallets WHERE user_id = $1
	`, userID).Scan(&w.ID, &w.UserID, &w.Balance, &w.ReservedBalance, &w.Currency, &w.CreatedAt, &w.UpdatedAt)

	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrWalletNotFound
	}
	if err != nil {
		return nil, err
	}
	return &w, nil
}

func (p *PostgresRepository) ReserveCredits(ctx context.Context, userID string, amount int64, refID, desc string) (*WalletTransaction, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}
	if amount <= 0 {
		return nil, ErrInvalidAmount
	}

	tx, err := p.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	var w Wallet
	err = tx.QueryRowContext(ctx, `
		SELECT id, user_id, balance, reserved_balance, currency, created_at, updated_at
		FROM wallets WHERE user_id = $1 FOR UPDATE
	`, userID).Scan(&w.ID, &w.UserID, &w.Balance, &w.ReservedBalance, &w.Currency, &w.CreatedAt, &w.UpdatedAt)

	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrInsufficientBalance
	}
	if err != nil {
		return nil, err
	}

	if (w.Balance - w.ReservedBalance) < amount {
		return nil, ErrInsufficientBalance
	}

	w.ReservedBalance += amount
	now := time.Now().UTC()

	_, err = tx.ExecContext(ctx, `
		UPDATE wallets SET reserved_balance = $1, updated_at = $2 WHERE id = $3
	`, w.ReservedBalance, now, w.ID)
	if err != nil {
		return nil, fmt.Errorf("update reserved balance: %w", err)
	}

	metaJSON, _ := json.Marshal(map[string]any{"reservedAmount": amount})
	txRecord := WalletTransaction{
		ID:              generateID("tx_res"),
		UserID:          userID,
		WalletID:        w.ID,
		TransactionType: TxReserve,
		Amount:          amount,
		BalanceAfter:    w.Balance,
		ReservedAfter:   w.ReservedBalance,
		ReferenceID:     refID,
		Description:     desc,
		CreatedAt:       now,
	}

	_, err = tx.ExecContext(ctx, `
		INSERT INTO wallet_transactions (id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, metadata, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
	`, txRecord.ID, txRecord.UserID, txRecord.WalletID, string(txRecord.TransactionType), txRecord.Amount, txRecord.BalanceAfter, txRecord.ReservedAfter, txRecord.ReferenceID, txRecord.Description, metaJSON, txRecord.CreatedAt)
	if err != nil {
		return nil, fmt.Errorf("insert reserve transaction: %w", err)
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return &txRecord, nil
}

func (p *PostgresRepository) SettleReservation(ctx context.Context, userID string, reserveTxID string, actualAmount int64, refID, desc string) (*WalletTransaction, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}
	if actualAmount < 0 {
		return nil, ErrInvalidAmount
	}

	tx, err := p.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	// Verify reserve transaction
	var resTx WalletTransaction
	var metaJSON []byte
	err = tx.QueryRowContext(ctx, `
		SELECT id, user_id, wallet_id, transaction_type, amount, metadata
		FROM wallet_transactions WHERE id = $1 FOR UPDATE
	`, reserveTxID).Scan(&resTx.ID, &resTx.UserID, &resTx.WalletID, &resTx.TransactionType, &resTx.Amount, &metaJSON)

	if errors.Is(err, sql.ErrNoRows) || resTx.TransactionType != TxReserve || resTx.UserID != userID {
		return nil, ErrInvalidReservation
	}
	if err != nil {
		return nil, err
	}

	var meta map[string]any
	if len(metaJSON) > 0 {
		_ = json.Unmarshal(metaJSON, &meta)
	}
	if meta != nil && (meta["settled"] == true || meta["released"] == true) {
		return nil, ErrInvalidReservation
	}

	var w Wallet
	err = tx.QueryRowContext(ctx, `
		SELECT id, balance, reserved_balance FROM wallets WHERE id = $1 FOR UPDATE
	`, resTx.WalletID).Scan(&w.ID, &w.Balance, &w.ReservedBalance)
	if err != nil {
		return nil, err
	}

	reservedAmt := resTx.Amount
	if actualAmount > reservedAmt {
		actualAmount = reservedAmt
	}

	w.ReservedBalance -= reservedAmt
	if w.ReservedBalance < 0 {
		w.ReservedBalance = 0
	}
	w.Balance -= actualAmount
	if w.Balance < 0 {
		w.Balance = 0
	}

	now := time.Now().UTC()
	_, err = tx.ExecContext(ctx, `
		UPDATE wallets SET balance = $1, reserved_balance = $2, updated_at = $3 WHERE id = $4
	`, w.Balance, w.ReservedBalance, now, w.ID)
	if err != nil {
		return nil, err
	}

	// Mark reserve transaction settled in metadata
	if meta == nil {
		meta = make(map[string]any)
	}
	meta["settled"] = true
	meta["settledAmount"] = actualAmount
	updatedMeta, _ := json.Marshal(meta)
	_, _ = tx.ExecContext(ctx, `UPDATE wallet_transactions SET metadata = $1 WHERE id = $2`, updatedMeta, reserveTxID)

	capMeta, _ := json.Marshal(map[string]any{
		"reserveTxId":    reserveTxID,
		"reservedAmount": reservedAmt,
		"settledAmount":  actualAmount,
		"releasedAmount": reservedAmt - actualAmount,
	})

	capTx := WalletTransaction{
		ID:              generateID("tx_cap"),
		UserID:          userID,
		WalletID:        w.ID,
		TransactionType: TxCapture,
		Amount:          -actualAmount,
		BalanceAfter:    w.Balance,
		ReservedAfter:   w.ReservedBalance,
		ReferenceID:     refID,
		Description:     desc,
		CreatedAt:       now,
	}

	_, err = tx.ExecContext(ctx, `
		INSERT INTO wallet_transactions (id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, metadata, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
	`, capTx.ID, capTx.UserID, capTx.WalletID, string(capTx.TransactionType), capTx.Amount, capTx.BalanceAfter, capTx.ReservedAfter, capTx.ReferenceID, capTx.Description, capMeta, capTx.CreatedAt)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return &capTx, nil
}

func (p *PostgresRepository) ReleaseReservation(ctx context.Context, userID string, reserveTxID string, refID, desc string) (*WalletTransaction, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}

	tx, err := p.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	var resTx WalletTransaction
	var metaJSON []byte
	err = tx.QueryRowContext(ctx, `
		SELECT id, user_id, wallet_id, transaction_type, amount, metadata
		FROM wallet_transactions WHERE id = $1 FOR UPDATE
	`, reserveTxID).Scan(&resTx.ID, &resTx.UserID, &resTx.WalletID, &resTx.TransactionType, &resTx.Amount, &metaJSON)

	if errors.Is(err, sql.ErrNoRows) || resTx.TransactionType != TxReserve || resTx.UserID != userID {
		return nil, ErrInvalidReservation
	}
	if err != nil {
		return nil, err
	}

	var meta map[string]any
	if len(metaJSON) > 0 {
		_ = json.Unmarshal(metaJSON, &meta)
	}
	if meta != nil && (meta["settled"] == true || meta["released"] == true) {
		return nil, ErrInvalidReservation
	}

	var w Wallet
	err = tx.QueryRowContext(ctx, `SELECT id, balance, reserved_balance FROM wallets WHERE id = $1 FOR UPDATE`, resTx.WalletID).Scan(&w.ID, &w.Balance, &w.ReservedBalance)
	if err != nil {
		return nil, err
	}

	reservedAmt := resTx.Amount
	w.ReservedBalance -= reservedAmt
	if w.ReservedBalance < 0 {
		w.ReservedBalance = 0
	}

	now := time.Now().UTC()
	_, err = tx.ExecContext(ctx, `UPDATE wallets SET reserved_balance = $1, updated_at = $2 WHERE id = $3`, w.ReservedBalance, now, w.ID)
	if err != nil {
		return nil, err
	}

	if meta == nil {
		meta = make(map[string]any)
	}
	meta["released"] = true
	updatedMeta, _ := json.Marshal(meta)
	_, _ = tx.ExecContext(ctx, `UPDATE wallet_transactions SET metadata = $1 WHERE id = $2`, updatedMeta, reserveTxID)

	relMeta, _ := json.Marshal(map[string]any{"reserveTxId": reserveTxID, "releasedAmount": reservedAmt})
	relTx := WalletTransaction{
		ID:              generateID("tx_rel"),
		UserID:          userID,
		WalletID:        w.ID,
		TransactionType: TxRelease,
		Amount:          0,
		BalanceAfter:    w.Balance,
		ReservedAfter:   w.ReservedBalance,
		ReferenceID:     refID,
		Description:     desc,
		CreatedAt:       now,
	}

	_, err = tx.ExecContext(ctx, `
		INSERT INTO wallet_transactions (id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, metadata, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
	`, relTx.ID, relTx.UserID, relTx.WalletID, string(relTx.TransactionType), relTx.Amount, relTx.BalanceAfter, relTx.ReservedAfter, relTx.ReferenceID, relTx.Description, relMeta, relTx.CreatedAt)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return &relTx, nil
}

func (p *PostgresRepository) TopUpWallet(ctx context.Context, userID string, amount int64, refID, desc string, metadata map[string]any) (*WalletTransaction, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}
	if amount <= 0 {
		return nil, ErrInvalidAmount
	}

	tx, err := p.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	var w Wallet
	err = tx.QueryRowContext(ctx, `
		SELECT id, balance, reserved_balance FROM wallets WHERE user_id = $1 FOR UPDATE
	`, userID).Scan(&w.ID, &w.Balance, &w.ReservedBalance)

	now := time.Now().UTC()
	if errors.Is(err, sql.ErrNoRows) {
		w = Wallet{
			ID:              generateID("wal"),
			UserID:          userID,
			Balance:         0,
			ReservedBalance: 0,
			Currency:        "CREDITS",
			CreatedAt:       now,
			UpdatedAt:       now,
		}
		_, err = tx.ExecContext(ctx, `
			INSERT INTO wallets (id, user_id, balance, reserved_balance, currency, created_at, updated_at)
			VALUES ($1, $2, $3, $4, $5, $6, $7)
		`, w.ID, w.UserID, w.Balance, w.ReservedBalance, w.Currency, w.CreatedAt, w.UpdatedAt)
		if err != nil {
			return nil, err
		}
	} else if err != nil {
		return nil, err
	}

	w.Balance += amount
	_, err = tx.ExecContext(ctx, `
		UPDATE wallets SET balance = $1, updated_at = $2 WHERE id = $3
	`, w.Balance, now, w.ID)
	if err != nil {
		return nil, err
	}

	metaJSON, _ := json.Marshal(metadata)
	topTx := WalletTransaction{
		ID:              generateID("tx_top"),
		UserID:          userID,
		WalletID:        w.ID,
		TransactionType: TxTopUp,
		Amount:          amount,
		BalanceAfter:    w.Balance,
		ReservedAfter:   w.ReservedBalance,
		ReferenceID:     refID,
		Description:     desc,
		CreatedAt:       now,
	}

	_, err = tx.ExecContext(ctx, `
		INSERT INTO wallet_transactions (id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, metadata, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
	`, topTx.ID, topTx.UserID, topTx.WalletID, string(topTx.TransactionType), topTx.Amount, topTx.BalanceAfter, topTx.ReservedAfter, topTx.ReferenceID, topTx.Description, metaJSON, topTx.CreatedAt)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return &topTx, nil
}

func (p *PostgresRepository) RefundWallet(ctx context.Context, userID string, amount int64, refID, desc string) (*WalletTransaction, error) {
	return p.TopUpWallet(ctx, userID, amount, refID, desc, map[string]any{"refund": true})
}

func (p *PostgresRepository) AdjustWallet(ctx context.Context, userID string, amount int64, refID, desc string) (*WalletTransaction, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}

	tx, err := p.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	var w Wallet
	err = tx.QueryRowContext(ctx, `SELECT id, balance, reserved_balance FROM wallets WHERE user_id = $1 FOR UPDATE`, userID).Scan(&w.ID, &w.Balance, &w.ReservedBalance)
	if err != nil {
		return nil, err
	}

	if amount < 0 && (w.Balance-w.ReservedBalance) < -amount {
		return nil, ErrInsufficientBalance
	}

	now := time.Now().UTC()
	w.Balance += amount
	_, err = tx.ExecContext(ctx, `UPDATE wallets SET balance = $1, updated_at = $2 WHERE id = $3`, w.Balance, now, w.ID)
	if err != nil {
		return nil, err
	}

	adjTx := WalletTransaction{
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

	_, err = tx.ExecContext(ctx, `
		INSERT INTO wallet_transactions (id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
	`, adjTx.ID, adjTx.UserID, adjTx.WalletID, string(adjTx.TransactionType), adjTx.Amount, adjTx.BalanceAfter, adjTx.ReservedAfter, adjTx.ReferenceID, adjTx.Description, adjTx.CreatedAt)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return &adjTx, nil
}

func (p *PostgresRepository) ListTransactions(ctx context.Context, userID string, limit int) ([]WalletTransaction, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}
	if limit <= 0 || limit > 100 {
		limit = 50
	}

	rows, err := p.db.QueryContext(ctx, `
		SELECT id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, created_at
		FROM wallet_transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2
	`, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var txs []WalletTransaction
	for rows.Next() {
		var t WalletTransaction
		var tType string
		if err := rows.Scan(&t.ID, &t.UserID, &t.WalletID, &tType, &t.Amount, &t.BalanceAfter, &t.ReservedAfter, &t.ReferenceID, &t.Description, &t.CreatedAt); err != nil {
			return nil, err
		}
		t.TransactionType = TransactionType(tType)
		txs = append(txs, t)
	}
	return txs, rows.Err()
}

func (p *PostgresRepository) GetTransaction(ctx context.Context, txID string) (*WalletTransaction, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}

	var t WalletTransaction
	var tType string
	err := p.db.QueryRowContext(ctx, `
		SELECT id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, created_at
		FROM wallet_transactions WHERE id = $1
	`, txID).Scan(&t.ID, &t.UserID, &t.WalletID, &tType, &t.Amount, &t.BalanceAfter, &t.ReservedAfter, &t.ReferenceID, &t.Description, &t.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrWalletNotFound
	}
	if err != nil {
		return nil, err
	}
	t.TransactionType = TransactionType(tType)
	return &t, nil
}

func (p *PostgresRepository) CreatePayment(ctx context.Context, payment Payment) (*Payment, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}

	now := time.Now().UTC()
	if payment.ID == "" {
		payment.ID = generateID("pay")
	}
	payment.CreatedAt = now
	payment.UpdatedAt = now

	metaJSON, _ := json.Marshal(payment.Metadata)
	_, err := p.db.ExecContext(ctx, `
		INSERT INTO payments (id, user_id, gateway, provider_order_id, provider_payment_id, amount_minor, currency, credits_granted, status, signature, metadata, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
	`, payment.ID, payment.UserID, payment.Gateway, payment.ProviderOrderID, payment.ProviderPaymentID, payment.AmountMinor, payment.Currency, payment.CreditsGranted, string(payment.Status), payment.Signature, metaJSON, payment.CreatedAt, payment.UpdatedAt)
	if err != nil {
		return nil, fmt.Errorf("insert payment: %w", err)
	}
	return &payment, nil
}

func (p *PostgresRepository) GetPaymentByProviderPaymentID(ctx context.Context, paymentID string) (*Payment, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}

	var pay Payment
	var status string
	err := p.db.QueryRowContext(ctx, `
		SELECT id, user_id, gateway, provider_order_id, provider_payment_id, amount_minor, currency, credits_granted, status, created_at, updated_at
		FROM payments WHERE provider_payment_id = $1
	`, paymentID).Scan(&pay.ID, &pay.UserID, &pay.Gateway, &pay.ProviderOrderID, &pay.ProviderPaymentID, &pay.AmountMinor, &pay.Currency, &pay.CreditsGranted, &status, &pay.CreatedAt, &pay.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrPaymentNotFound
	}
	if err != nil {
		return nil, err
	}
	pay.Status = PaymentStatus(status)
	return &pay, nil
}

func (p *PostgresRepository) GetPaymentByOrderID(ctx context.Context, orderID string) (*Payment, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}

	var pay Payment
	var status string
	err := p.db.QueryRowContext(ctx, `
		SELECT id, user_id, gateway, provider_order_id, provider_payment_id, amount_minor, currency, credits_granted, status, created_at, updated_at
		FROM payments WHERE provider_order_id = $1
	`, orderID).Scan(&pay.ID, &pay.UserID, &pay.Gateway, &pay.ProviderOrderID, &pay.ProviderPaymentID, &pay.AmountMinor, &pay.Currency, &pay.CreditsGranted, &status, &pay.CreatedAt, &pay.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrPaymentNotFound
	}
	if err != nil {
		return nil, err
	}
	pay.Status = PaymentStatus(status)
	return &pay, nil
}

func (p *PostgresRepository) UpdatePaymentStatus(ctx context.Context, orderID, paymentID string, status PaymentStatus, signature string) (*Payment, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}

	now := time.Now().UTC()
	var pay Payment
	var st string
	err := p.db.QueryRowContext(ctx, `
		UPDATE payments
		SET status = $1, provider_payment_id = COALESCE(NULLIF($2, ''), provider_payment_id), signature = COALESCE(NULLIF($3, ''), signature), updated_at = $4
		WHERE provider_order_id = $5
		RETURNING id, user_id, gateway, provider_order_id, provider_payment_id, amount_minor, currency, credits_granted, status, created_at, updated_at
	`, string(status), paymentID, signature, now, orderID).Scan(&pay.ID, &pay.UserID, &pay.Gateway, &pay.ProviderOrderID, &pay.ProviderPaymentID, &pay.AmountMinor, &pay.Currency, &pay.CreditsGranted, &st, &pay.CreatedAt, &pay.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrPaymentNotFound
	}
	if err != nil {
		return nil, err
	}
	pay.Status = PaymentStatus(st)
	return &pay, nil
}

func (p *PostgresRepository) RecordAIUsage(ctx context.Context, usage AIUsage) error {
	if p.db == nil {
		return ErrPostgresUnconfigured
	}

	if usage.ID == "" {
		usage.ID = generateID("use")
	}
	if usage.CreatedAt.IsZero() {
		usage.CreatedAt = time.Now().UTC()
	}

	_, err := p.db.ExecContext(ctx, `
		INSERT INTO ai_usage (id, user_id, provider, model, request_id, input_tokens, output_tokens, total_tokens, credits_charged, pricing_version, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
	`, usage.ID, usage.UserID, usage.Provider, usage.Model, usage.RequestID, usage.InputTokens, usage.OutputTokens, usage.TotalTokens, usage.CreditsCharged, usage.PricingVersion, usage.CreatedAt)
	return err
}

func (p *PostgresRepository) ListAIUsage(ctx context.Context, userID string, limit int) ([]AIUsage, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}
	if limit <= 0 || limit > 100 {
		limit = 50
	}

	rows, err := p.db.QueryContext(ctx, `
		SELECT id, user_id, provider, model, request_id, input_tokens, output_tokens, total_tokens, credits_charged, pricing_version, created_at
		FROM ai_usage WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2
	`, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var items []AIUsage
	for rows.Next() {
		var u AIUsage
		if err := rows.Scan(&u.ID, &u.UserID, &u.Provider, &u.Model, &u.RequestID, &u.InputTokens, &u.OutputTokens, &u.TotalTokens, &u.CreditsCharged, &u.PricingVersion, &u.CreatedAt); err != nil {
			return nil, err
		}
		items = append(items, u)
	}
	return items, rows.Err()
}

func (p *PostgresRepository) GetWalletSummary(ctx context.Context, userID string) (*WalletSummary, error) {
	w, err := p.GetOrCreateWallet(ctx, userID)
	if err != nil {
		return nil, err
	}

	var totalPurchased int64
	var totalConsumed int64

	_ = p.db.QueryRowContext(ctx, `
		SELECT COALESCE(SUM(amount), 0) FROM wallet_transactions WHERE user_id = $1 AND transaction_type = 'TOPUP'
	`, userID).Scan(&totalPurchased)

	_ = p.db.QueryRowContext(ctx, `
		SELECT COALESCE(SUM(ABS(amount)), 0) FROM wallet_transactions WHERE user_id = $1 AND transaction_type = 'CAPTURE'
	`, userID).Scan(&totalConsumed)

	txs, _ := p.ListTransactions(ctx, userID, 20)
	usages, _ := p.ListAIUsage(ctx, userID, 20)

	return &WalletSummary{
		Wallet:         *w,
		Available:      w.AvailableBalance(),
		TotalPurchased: totalPurchased,
		TotalConsumed:  totalConsumed,
		RecentLedger:   txs,
		RecentAIUsage:  usages,
	}, nil
}

package billing

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"math"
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

	// 1. Lock the wallet row FIRST (per lock order invariant)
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

	// 2. Check reference idempotency if refID is provided
	cleanedRef := strings.TrimSpace(refID)
	if cleanedRef != "" {
		var existingTx WalletTransaction
		var existingMetaJSON []byte
		err = tx.QueryRowContext(ctx, `
			SELECT id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, metadata, created_at
			FROM wallet_transactions
			WHERE reference_id = $1 AND transaction_type = $2
			FOR UPDATE
		`, cleanedRef, string(TxReserve)).Scan(
			&existingTx.ID, &existingTx.UserID, &existingTx.WalletID, &existingTx.TransactionType,
			&existingTx.Amount, &existingTx.BalanceAfter, &existingTx.ReservedAfter,
			&existingTx.ReferenceID, &existingTx.Description, &existingMetaJSON, &existingTx.CreatedAt,
		)
		if err == nil {
			if existingTx.UserID != userID {
				return nil, fmt.Errorf("%w: reference %q already exists for another user", ErrDuplicateReferenceConflict, cleanedRef)
			}
			var existingMeta map[string]any
			if len(existingMetaJSON) > 0 {
				_ = json.Unmarshal(existingMetaJSON, &existingMeta)
			}
			if existingMeta != nil && (existingMeta["settled"] == true || existingMeta["released"] == true) {
				return nil, fmt.Errorf("%w: reference %q has already been resolved", ErrDuplicateReferenceConflict, cleanedRef)
			}
			if existingTx.Amount != amount {
				return nil, fmt.Errorf("%w: reference %q already reserved with amount %d, requested %d", ErrDuplicateReferenceConflict, cleanedRef, existingTx.Amount, amount)
			}
			existingTx.Metadata = existingMeta
			_ = tx.Commit()
			return &existingTx, nil
		} else if !errors.Is(err, sql.ErrNoRows) {
			return nil, err
		}
	}

	if (w.Balance - w.ReservedBalance) < amount {
		return nil, ErrInsufficientBalance
	}

	if w.ReservedBalance > math.MaxInt64-amount {
		return nil, ErrBalanceOverflow
	}

	w.ReservedBalance += amount
	now := time.Now().UTC()

	_, err = tx.ExecContext(ctx, `
		UPDATE wallets SET reserved_balance = $1, updated_at = $2 WHERE id = $3
	`, w.ReservedBalance, now, w.ID)
	if err != nil {
		return nil, fmt.Errorf("update reserved balance: %w", err)
	}

	metaMap := map[string]any{"reservedAmount": amount}
	metaJSON, err := json.Marshal(metaMap)
	if err != nil {
		return nil, fmt.Errorf("marshal reserve metadata: %w", err)
	}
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
		Metadata:        metaMap,
		CreatedAt:       now,
	}

	_, err = tx.ExecContext(ctx, `
		INSERT INTO wallet_transactions (id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, metadata, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
	`, txRecord.ID, txRecord.UserID, txRecord.WalletID, string(txRecord.TransactionType), txRecord.Amount, txRecord.BalanceAfter, txRecord.ReservedAfter, txRecord.ReferenceID, txRecord.Description, metaJSON, txRecord.CreatedAt)
	if err != nil {
		if cleanedRef != "" && isReservationUniqueViolation(err) {
			// A concurrent request won the missing-row race and inserted the same reservation reference.
			// Abort the losing transaction immediately to revert uncommitted balance mutation.
			_ = tx.Rollback()

			// Query the winning committed transaction outside the aborted transaction
			var prevTx WalletTransaction
			var prevMetaJSON []byte
			qErr := p.db.QueryRowContext(ctx, `
				SELECT id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, metadata, created_at
				FROM wallet_transactions
				WHERE reference_id = $1 AND transaction_type = $2
			`, cleanedRef, string(TxReserve)).Scan(
				&prevTx.ID, &prevTx.UserID, &prevTx.WalletID, &prevTx.TransactionType,
				&prevTx.Amount, &prevTx.BalanceAfter, &prevTx.ReservedAfter,
				&prevTx.ReferenceID, &prevTx.Description, &prevMetaJSON, &prevTx.CreatedAt,
			)
			if qErr == nil {
				if prevTx.UserID != userID {
					return nil, fmt.Errorf("%w: reference %q already exists for another user", ErrDuplicateReferenceConflict, cleanedRef)
				}
				var prevMeta map[string]any
				if len(prevMetaJSON) > 0 {
					_ = json.Unmarshal(prevMetaJSON, &prevMeta)
				}
				if prevMeta != nil && (prevMeta["settled"] == true || prevMeta["released"] == true) {
					return nil, fmt.Errorf("%w: reference %q has already been resolved", ErrDuplicateReferenceConflict, cleanedRef)
				}
				if prevTx.Amount != amount {
					return nil, fmt.Errorf("%w: reference %q already reserved with amount %d, requested %d", ErrDuplicateReferenceConflict, cleanedRef, prevTx.Amount, amount)
				}
				prevTx.Metadata = prevMeta
				return &prevTx, nil
			}
			return nil, fmt.Errorf("%w: reference %q already exists", ErrDuplicateReferenceConflict, cleanedRef)
		}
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

	// 1. Lock the wallet row FIRST (per lock order invariant)
	var w Wallet
	err = tx.QueryRowContext(ctx, `
		SELECT id, user_id, balance, reserved_balance, currency, created_at, updated_at
		FROM wallets WHERE user_id = $1 FOR UPDATE
	`, userID).Scan(&w.ID, &w.UserID, &w.Balance, &w.ReservedBalance, &w.Currency, &w.CreatedAt, &w.UpdatedAt)

	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrWalletNotFound
	}
	if err != nil {
		return nil, err
	}

	// 2. Lock the reservation transaction SECOND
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
	if meta != nil {
		if meta["released"] == true {
			return nil, ErrReservationAlreadyReleased
		}
		if meta["settled"] == true {
			var prevActualCharge int64
			if v, ok := meta["actualChargeCredits"].(float64); ok {
				prevActualCharge = int64(v)
			} else if v, ok := meta["actualChargeCredits"].(int64); ok {
				prevActualCharge = v
			} else if v, ok := meta["settledAmount"].(float64); ok {
				prevActualCharge = int64(v)
			}
			if prevActualCharge != actualAmount {
				return nil, fmt.Errorf("%w: requested %d but previously settled for %d", ErrSettlementAmountMismatch, actualAmount, prevActualCharge)
			}
			resTxIDStr, _ := meta["resolutionTxId"].(string)
			if resTxIDStr != "" {
				var prevTx WalletTransaction
				var prevMetaJSON []byte
				err = tx.QueryRowContext(ctx, `
					SELECT id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, metadata, created_at
					FROM wallet_transactions WHERE id = $1
				`, resTxIDStr).Scan(&prevTx.ID, &prevTx.UserID, &prevTx.WalletID, &prevTx.TransactionType, &prevTx.Amount, &prevTx.BalanceAfter, &prevTx.ReservedAfter, &prevTx.ReferenceID, &prevTx.Description, &prevMetaJSON, &prevTx.CreatedAt)
				if err == nil {
					if len(prevMetaJSON) > 0 {
						_ = json.Unmarshal(prevMetaJSON, &prevTx.Metadata)
					}
					return &prevTx, nil
				}
			}
			return nil, ErrReservationAlreadySettled
		}
	}

	// 3. Compute 4-way settlement numbers
	reservedAmt := resTx.Amount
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
	_, err = tx.ExecContext(ctx, `
		UPDATE wallets SET balance = $1, reserved_balance = $2, updated_at = $3 WHERE id = $4
	`, w.Balance, w.ReservedBalance, now, w.ID)
	if err != nil {
		return nil, err
	}

	capMetaMap := map[string]any{
		"reserveTxId":         reserveTxID,
		"reservedAmount":      reservedAmt,
		"actualChargeCredits": actualAmount,
		"collectedCredits":    collected,
		"deficitCredits":      deficit,
		"releasedCredits":     released,
		"settledAmount":       collected,
	}
	capMetaJSON, err := json.Marshal(capMetaMap)
	if err != nil {
		return nil, fmt.Errorf("marshal capture metadata: %w", err)
	}

	capTx := WalletTransaction{
		ID:              generateID("tx_cap"),
		UserID:          userID,
		WalletID:        w.ID,
		TransactionType: TxCapture,
		Amount:          -collected,
		BalanceAfter:    w.Balance,
		ReservedAfter:   w.ReservedBalance,
		ReferenceID:     refID,
		Description:     desc,
		Metadata:        capMetaMap,
		CreatedAt:       now,
	}

	_, err = tx.ExecContext(ctx, `
		INSERT INTO wallet_transactions (id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, metadata, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
	`, capTx.ID, capTx.UserID, capTx.WalletID, string(capTx.TransactionType), capTx.Amount, capTx.BalanceAfter, capTx.ReservedAfter, capTx.ReferenceID, capTx.Description, capMetaJSON, capTx.CreatedAt)
	if err != nil {
		return nil, fmt.Errorf("insert capture transaction: %w", err)
	}

	if meta == nil {
		meta = make(map[string]any)
	}
	meta["settled"] = true
	meta["actualChargeCredits"] = actualAmount
	meta["collectedCredits"] = collected
	meta["deficitCredits"] = deficit
	meta["releasedCredits"] = released
	meta["settledAmount"] = collected
	meta["resolutionTxId"] = capTx.ID
	updatedMeta, err := json.Marshal(meta)
	if err != nil {
		return nil, fmt.Errorf("marshal updated reserve metadata: %w", err)
	}
	updateRes, err := tx.ExecContext(ctx, `UPDATE wallet_transactions SET metadata = $1 WHERE id = $2`, updatedMeta, reserveTxID)
	if err != nil {
		return nil, fmt.Errorf("update reserve transaction metadata: %w", err)
	}
	rows, err := updateRes.RowsAffected()
	if err != nil {
		return nil, fmt.Errorf("update reserve metadata rows affected: %w", err)
	}
	if rows != 1 {
		return nil, fmt.Errorf("expected 1 reservation row updated, affected %d", rows)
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

	// 1. Lock the wallet row FIRST (per lock order invariant)
	var w Wallet
	err = tx.QueryRowContext(ctx, `
		SELECT id, user_id, balance, reserved_balance, currency, created_at, updated_at
		FROM wallets WHERE user_id = $1 FOR UPDATE
	`, userID).Scan(&w.ID, &w.UserID, &w.Balance, &w.ReservedBalance, &w.Currency, &w.CreatedAt, &w.UpdatedAt)

	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrWalletNotFound
	}
	if err != nil {
		return nil, err
	}

	// 2. Lock the reservation transaction SECOND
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
	if meta != nil {
		if meta["settled"] == true {
			return nil, ErrReservationAlreadySettled
		}
		if meta["released"] == true {
			resTxIDStr, _ := meta["resolutionTxId"].(string)
			if resTxIDStr != "" {
				var prevTx WalletTransaction
				var prevMetaJSON []byte
				err = tx.QueryRowContext(ctx, `
					SELECT id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, metadata, created_at
					FROM wallet_transactions WHERE id = $1
				`, resTxIDStr).Scan(&prevTx.ID, &prevTx.UserID, &prevTx.WalletID, &prevTx.TransactionType, &prevTx.Amount, &prevTx.BalanceAfter, &prevTx.ReservedAfter, &prevTx.ReferenceID, &prevTx.Description, &prevMetaJSON, &prevTx.CreatedAt)
				if err == nil {
					if len(prevMetaJSON) > 0 {
						_ = json.Unmarshal(prevMetaJSON, &prevTx.Metadata)
					}
					return &prevTx, nil
				}
			}
			return nil, ErrReservationAlreadyReleased
		}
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

	relMetaMap := map[string]any{
		"reserveTxId":    reserveTxID,
		"releasedAmount": reservedAmt,
	}
	relMetaJSON, err := json.Marshal(relMetaMap)
	if err != nil {
		return nil, fmt.Errorf("marshal release metadata: %w", err)
	}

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
		Metadata:        relMetaMap,
		CreatedAt:       now,
	}

	_, err = tx.ExecContext(ctx, `
		INSERT INTO wallet_transactions (id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, metadata, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
	`, relTx.ID, relTx.UserID, relTx.WalletID, string(relTx.TransactionType), relTx.Amount, relTx.BalanceAfter, relTx.ReservedAfter, relTx.ReferenceID, relTx.Description, relMetaJSON, relTx.CreatedAt)
	if err != nil {
		return nil, fmt.Errorf("insert release transaction: %w", err)
	}

	if meta == nil {
		meta = make(map[string]any)
	}
	meta["released"] = true
	meta["releasedAmount"] = reservedAmt
	meta["resolutionTxId"] = relTx.ID
	updatedMeta, err := json.Marshal(meta)
	if err != nil {
		return nil, fmt.Errorf("marshal updated reserve metadata: %w", err)
	}
	updateRes, err := tx.ExecContext(ctx, `UPDATE wallet_transactions SET metadata = $1 WHERE id = $2`, updatedMeta, reserveTxID)
	if err != nil {
		return nil, fmt.Errorf("update reserve transaction metadata: %w", err)
	}
	rows, err := updateRes.RowsAffected()
	if err != nil {
		return nil, fmt.Errorf("update reserve metadata rows affected: %w", err)
	}
	if rows != 1 {
		return nil, fmt.Errorf("expected 1 reservation row updated, affected %d", rows)
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return &relTx, nil
}

// ListUnsettledReservations queries PostgreSQL for all reserve transactions created before cutoff that have not been settled or released.
func (p *PostgresRepository) ListUnsettledReservations(ctx context.Context, olderThan time.Duration) ([]WalletTransaction, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}

	cutoff := time.Now().UTC().Add(-olderThan)
	rows, err := p.db.QueryContext(ctx, `
		SELECT id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, metadata, created_at
		FROM wallet_transactions
		WHERE transaction_type = $1
		  AND created_at <= $2
		  AND (metadata->>'settled' IS NULL OR metadata->>'settled' != 'true')
		  AND (metadata->>'released' IS NULL OR metadata->>'released' != 'true')
		ORDER BY created_at ASC
	`, string(TxReserve), cutoff)
	if err != nil {
		return nil, fmt.Errorf("query unsettled reservations: %w", err)
	}
	defer rows.Close()

	var result []WalletTransaction
	for rows.Next() {
		var tx WalletTransaction
		var metaJSON []byte
		if err := rows.Scan(&tx.ID, &tx.UserID, &tx.WalletID, &tx.TransactionType, &tx.Amount, &tx.BalanceAfter, &tx.ReservedAfter, &tx.ReferenceID, &tx.Description, &metaJSON, &tx.CreatedAt); err != nil {
			return nil, fmt.Errorf("scan unsettled reservation: %w", err)
		}
		if len(metaJSON) > 0 {
			var meta map[string]any
			if err := json.Unmarshal(metaJSON, &meta); err == nil {
				tx.Metadata = meta
			}
		}
		result = append(result, tx)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return result, nil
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

	cleanedRef := strings.TrimSpace(refID)
	if cleanedRef != "" {
		var prevTx WalletTransaction
		var prevMetaJSON []byte
		err := tx.QueryRowContext(ctx, `
			SELECT id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, metadata, created_at
			FROM wallet_transactions
			WHERE reference_id = $1 AND transaction_type = 'TOPUP'
			FOR UPDATE
		`, cleanedRef).Scan(&prevTx.ID, &prevTx.UserID, &prevTx.WalletID, &prevTx.TransactionType, &prevTx.Amount, &prevTx.BalanceAfter, &prevTx.ReservedAfter, &prevTx.ReferenceID, &prevTx.Description, &prevMetaJSON, &prevTx.CreatedAt)

		if err == nil {
			if prevTx.UserID == userID && prevTx.Amount == amount {
				// Legitimate idempotent retry: return original transaction
				if len(prevMetaJSON) > 0 {
					_ = json.Unmarshal(prevMetaJSON, &prevTx.Metadata)
				}
				_ = tx.Rollback()
				return &prevTx, nil
			}
			return nil, fmt.Errorf("%w: reference %q already processed for user %q with amount %d",
				ErrDuplicateReferenceConflict, cleanedRef, prevTx.UserID, prevTx.Amount)
		} else if !errors.Is(err, sql.ErrNoRows) {
			return nil, err
		}
	}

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

	if w.Balance > math.MaxInt64-amount {
		return nil, ErrBalanceOverflow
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
		Metadata:        metadata,
		CreatedAt:       now,
	}

	_, err = tx.ExecContext(ctx, `
		INSERT INTO wallet_transactions (id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, metadata, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
	`, topTx.ID, topTx.UserID, topTx.WalletID, string(topTx.TransactionType), topTx.Amount, topTx.BalanceAfter, topTx.ReservedAfter, topTx.ReferenceID, topTx.Description, metaJSON, topTx.CreatedAt)
	if err != nil {
		if cleanedRef != "" && isUniqueViolation(err) {
			// A concurrent request won the missing-row race and inserted the same top-up reference.
			// Abort the losing transaction immediately to revert uncommitted balance mutation.
			_ = tx.Rollback()

			// Query the winning committed transaction
			var prevTx WalletTransaction
			var prevMetaJSON []byte
			qErr := p.db.QueryRowContext(ctx, `
				SELECT id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, metadata, created_at
				FROM wallet_transactions
				WHERE reference_id = $1 AND transaction_type = 'TOPUP'
			`, cleanedRef).Scan(&prevTx.ID, &prevTx.UserID, &prevTx.WalletID, &prevTx.TransactionType, &prevTx.Amount, &prevTx.BalanceAfter, &prevTx.ReservedAfter, &prevTx.ReferenceID, &prevTx.Description, &prevMetaJSON, &prevTx.CreatedAt)
			if qErr == nil {
				if prevTx.UserID == userID && prevTx.Amount == amount {
					if len(prevMetaJSON) > 0 {
						_ = json.Unmarshal(prevMetaJSON, &prevTx.Metadata)
					}
					return &prevTx, nil
				}
				return nil, fmt.Errorf("%w: reference %q already processed for user %q with amount %d",
					ErrDuplicateReferenceConflict, cleanedRef, prevTx.UserID, prevTx.Amount)
			}
		}
		return nil, err
	}

	if err := tx.Commit(); err != nil {
		if cleanedRef != "" && isUniqueViolation(err) {
			var prevTx WalletTransaction
			var prevMetaJSON []byte
			qErr := p.db.QueryRowContext(ctx, `
				SELECT id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, metadata, created_at
				FROM wallet_transactions
				WHERE reference_id = $1 AND transaction_type = 'TOPUP'
			`, cleanedRef).Scan(&prevTx.ID, &prevTx.UserID, &prevTx.WalletID, &prevTx.TransactionType, &prevTx.Amount, &prevTx.BalanceAfter, &prevTx.ReservedAfter, &prevTx.ReferenceID, &prevTx.Description, &prevMetaJSON, &prevTx.CreatedAt)
			if qErr == nil {
				if prevTx.UserID == userID && prevTx.Amount == amount {
					if len(prevMetaJSON) > 0 {
						_ = json.Unmarshal(prevMetaJSON, &prevTx.Metadata)
					}
					return &prevTx, nil
				}
				return nil, fmt.Errorf("%w: reference %q already processed for user %q with amount %d",
					ErrDuplicateReferenceConflict, cleanedRef, prevTx.UserID, prevTx.Amount)
			}
		}
		return nil, err
	}
	return &topTx, nil
}

func isUniqueViolation(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "unique constraint") ||
		strings.Contains(msg, "duplicate key") ||
		strings.Contains(msg, "23505") ||
		strings.Contains(msg, "uq_wallet_transactions_topup_ref")
}

func isReservationUniqueViolation(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	isUnique := strings.Contains(msg, "unique constraint") ||
		strings.Contains(msg, "duplicate key") ||
		strings.Contains(msg, "23505")
	if !isUnique {
		return false
	}
	if strings.Contains(msg, "uq_wallet_transactions_topup_ref") {
		return false
	}
	return strings.Contains(msg, "uq_wallet_transactions_reserve_ref")
}

func isProviderOrderUniqueViolation(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	isUnique := strings.Contains(msg, "unique constraint") ||
		strings.Contains(msg, "duplicate key") ||
		strings.Contains(msg, "23505")
	if !isUnique {
		return false
	}
	return strings.Contains(msg, "uq_payments_provider_order_id") ||
		strings.Contains(msg, "provider_order_id")
}

func isNamespaceConstraintViolation(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "chk_payments_id_internal_prefix") ||
		strings.Contains(msg, "chk_payments_provider_order_id_no_internal_prefix")
}

func isAttemptReservationUniqueViolation(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	isUnique := strings.Contains(msg, "unique constraint") ||
		strings.Contains(msg, "duplicate key") ||
		strings.Contains(msg, "23505")
	if !isUnique {
		return false
	}
	return strings.Contains(msg, "uq_provider_attempts_reservation_id")
}

func isAttemptUniqueViolation(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	isUnique := strings.Contains(msg, "unique constraint") ||
		strings.Contains(msg, "duplicate key") ||
		strings.Contains(msg, "23505")
	if !isUnique {
		return false
	}
	return strings.Contains(msg, "provider_attempts_pkey") ||
		strings.Contains(msg, "provider_attempts")
}

func (p *PostgresRepository) RefundWallet(ctx context.Context, userID string, amount int64, refID, desc string) (*WalletTransaction, error) {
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

	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrWalletNotFound
	}
	if err != nil {
		return nil, err
	}

	if w.Balance > math.MaxInt64-amount {
		return nil, ErrBalanceOverflow
	}

	now := time.Now().UTC()
	w.Balance += amount
	_, err = tx.ExecContext(ctx, `
		UPDATE wallets SET balance = $1, updated_at = $2 WHERE id = $3
	`, w.Balance, now, w.ID)
	if err != nil {
		return nil, err
	}

	refTx := WalletTransaction{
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

	_, err = tx.ExecContext(ctx, `
		INSERT INTO wallet_transactions (id, user_id, wallet_id, transaction_type, amount, balance_after, reserved_after, reference_id, description, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
	`, refTx.ID, refTx.UserID, refTx.WalletID, string(refTx.TransactionType), refTx.Amount, refTx.BalanceAfter, refTx.ReservedAfter, refTx.ReferenceID, refTx.Description, refTx.CreatedAt)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return &refTx, nil
}

func (p *PostgresRepository) AdjustWallet(ctx context.Context, userID string, amount int64, refID, desc string) (*WalletTransaction, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}
	if amount == 0 {
		return nil, ErrInvalidAmount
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

	if amount > 0 {
		if w.Balance > math.MaxInt64-amount {
			return nil, ErrBalanceOverflow
		}
	} else {
		if amount == math.MinInt64 {
			return nil, ErrInvalidAmount
		}
		deduct := -amount
		if (w.Balance - w.ReservedBalance) < deduct {
			return nil, ErrInsufficientBalance
		}
	}

	now := time.Now().UTC()
	w.Balance += amount
	if w.Balance < 0 {
		w.Balance = 0
	}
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
	if payment.ID == "" {
		payment.ID = generateID("pay")
	}
	if err := ValidateInternalPaymentID(payment.ID); err != nil {
		return nil, err
	}
	if err := ValidateProviderOrderID(payment.ProviderOrderID); err != nil {
		return nil, err
	}

	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}

	now := time.Now().UTC()
	payment.CreatedAt = now
	payment.UpdatedAt = now

	metaJSON, _ := json.Marshal(payment.Metadata)
	_, err := p.db.ExecContext(ctx, `
		INSERT INTO payments (id, user_id, gateway, provider_order_id, provider_payment_id, amount_minor, currency, credits_granted, status, signature, metadata, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
	`, payment.ID, payment.UserID, payment.Gateway, payment.ProviderOrderID, payment.ProviderPaymentID, payment.AmountMinor, payment.Currency, payment.CreditsGranted, string(payment.Status), payment.Signature, metaJSON, payment.CreatedAt, payment.UpdatedAt)
	if err != nil {
		if isProviderOrderUniqueViolation(err) {
			return nil, ErrDuplicatePayment
		}
		if isNamespaceConstraintViolation(err) {
			return nil, ErrInvalidPaymentOrder
		}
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

	rows, err := p.db.QueryContext(ctx, `
		SELECT id, user_id, gateway, provider_order_id, provider_payment_id, amount_minor, currency, credits_granted, status, created_at, updated_at
		FROM payments
		WHERE id = $1 OR provider_order_id = $1
		LIMIT 2
	`, orderID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var matches []Payment
	for rows.Next() {
		var pay Payment
		var status string
		if err := rows.Scan(&pay.ID, &pay.UserID, &pay.Gateway, &pay.ProviderOrderID, &pay.ProviderPaymentID, &pay.AmountMinor, &pay.Currency, &pay.CreditsGranted, &status, &pay.CreatedAt, &pay.UpdatedAt); err != nil {
			return nil, err
		}
		pay.Status = PaymentStatus(status)
		matches = append(matches, pay)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	if len(matches) == 0 {
		return nil, ErrPaymentNotFound
	}
	if len(matches) > 1 {
		return nil, ErrAmbiguousPaymentOrder
	}
	return &matches[0], nil
}

func (p *PostgresRepository) ClaimPaymentOrderForSettlement(ctx context.Context, orderID, paymentID string) (*Payment, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}

	tx, err := p.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	rows, err := tx.QueryContext(ctx, `
		SELECT id, user_id, gateway, provider_order_id, provider_payment_id, amount_minor, currency, credits_granted, status, created_at, updated_at
		FROM payments
		WHERE id = $1 OR provider_order_id = $1
		FOR UPDATE
	`, orderID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var matches []Payment
	for rows.Next() {
		var pay Payment
		var st string
		if err := rows.Scan(&pay.ID, &pay.UserID, &pay.Gateway, &pay.ProviderOrderID, &pay.ProviderPaymentID, &pay.AmountMinor, &pay.Currency, &pay.CreditsGranted, &st, &pay.CreatedAt, &pay.UpdatedAt); err != nil {
			return nil, err
		}
		pay.Status = PaymentStatus(st)
		matches = append(matches, pay)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	if len(matches) == 0 {
		return nil, ErrPaymentNotFound
	}
	if len(matches) > 1 {
		// Ambiguity detected: reference matches multiple distinct records.
		// Abort immediately with zero mutations on either record.
		return nil, ErrAmbiguousPaymentOrder
	}

	target := matches[0]
	normStatus := NormalizePaymentStatus(target.Status)

	if normStatus == PaymentStatusFailed || normStatus == PaymentStatusExpired || normStatus == PaymentStatusRefunded {
		return nil, ErrInvalidPaymentTransition
	}

	if normStatus == PaymentStatusSucceeded {
		if target.ProviderPaymentID == paymentID {
			return &target, nil
		}
		return nil, ErrDuplicatePayment
	}

	if normStatus == PaymentStatusProcessing {
		if target.ProviderPaymentID == paymentID {
			return &target, nil
		}
		return nil, ErrDuplicatePayment
	}

	if normStatus == PaymentStatusCreated || normStatus == PaymentStatusPending {
		now := time.Now().UTC()
		_, err = tx.ExecContext(ctx, `
			UPDATE payments
			SET status = 'PROCESSING', provider_payment_id = $1, updated_at = $2
			WHERE id = $3
		`, paymentID, now, target.ID)
		if err != nil {
			return nil, err
		}
		if err := tx.Commit(); err != nil {
			return nil, err
		}
		target.Status = PaymentStatusProcessing
		target.ProviderPaymentID = paymentID
		target.UpdatedAt = now
		return &target, nil
	}

	return nil, ErrInvalidPaymentTransition
}

func (p *PostgresRepository) UpdatePaymentStatus(ctx context.Context, orderID, paymentID string, status PaymentStatus, signature string) (*Payment, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}

	tx, err := p.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	rows, err := tx.QueryContext(ctx, `
		SELECT id, user_id, gateway, provider_order_id, provider_payment_id, amount_minor, currency, credits_granted, status, created_at, updated_at
		FROM payments
		WHERE id = $1 OR provider_order_id = $1
		FOR UPDATE
	`, orderID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var matches []Payment
	for rows.Next() {
		var pay Payment
		var st string
		if err := rows.Scan(&pay.ID, &pay.UserID, &pay.Gateway, &pay.ProviderOrderID, &pay.ProviderPaymentID, &pay.AmountMinor, &pay.Currency, &pay.CreditsGranted, &st, &pay.CreatedAt, &pay.UpdatedAt); err != nil {
			return nil, err
		}
		pay.Status = PaymentStatus(st)
		matches = append(matches, pay)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	if len(matches) == 0 {
		return nil, ErrPaymentNotFound
	}
	if len(matches) > 1 {
		// Ambiguity detected: abort immediately with zero mutations.
		return nil, ErrAmbiguousPaymentOrder
	}

	target := matches[0]
	normTarget := NormalizePaymentStatus(status)
	normCurr := NormalizePaymentStatus(target.Status)

	if normCurr == normTarget {
		return &target, nil
	}

	if !IsValidPaymentTransition(normCurr, normTarget) {
		return nil, ErrInvalidPaymentTransition
	}

	now := time.Now().UTC()
	_, err = tx.ExecContext(ctx, `
		UPDATE payments
		SET status = $1, provider_payment_id = COALESCE(NULLIF($2, ''), provider_payment_id), signature = COALESCE(NULLIF($3, ''), signature), updated_at = $4
		WHERE id = $5
	`, string(normTarget), paymentID, signature, now, target.ID)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}

	target.Status = normTarget
	if paymentID != "" {
		target.ProviderPaymentID = paymentID
	}
	if signature != "" {
		target.Signature = signature
	}
	target.UpdatedAt = now
	return &target, nil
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
		ON CONFLICT (id) DO NOTHING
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


func scanProviderAttemptRow(scanner interface { Scan(dest ...any) error }) (*ProviderAttempt, error) {
	var att ProviderAttempt
	var statusStr string
	var resID, provAttemptID, settTxID, errNote, recStatus, recNote sql.NullString
	var subAt, compAt, settAt sql.NullTime
	var metaJSON []byte

	err := scanner.Scan(
		&att.ID, &att.UserID, &att.TaskID, &att.Provider, &att.Model, &statusStr,
		&resID, &provAttemptID, &att.EstimatedCredits, &att.ActualCredits,
		&settTxID, &att.InputTokens, &att.OutputTokens, &att.TotalTokens,
		&att.CachedTokens, &att.UsageReconciled, &errNote, &recStatus,
		&recNote, &metaJSON, &subAt, &compAt, &settAt, &att.CreatedAt, &att.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}

	att.Status = NormalizeAttemptStatus(AttemptStatus(statusStr))
	if resID.Valid {
		att.ReservationID = resID.String
	}
	if provAttemptID.Valid {
		att.ProviderAttemptID = provAttemptID.String
	}
	if settTxID.Valid {
		att.SettlementTxID = settTxID.String
	}
	if errNote.Valid {
		att.ErrorNote = errNote.String
	}
	if recStatus.Valid {
		att.ReconciliationStatus = recStatus.String
	}
	if recNote.Valid {
		att.ReconciliationNote = recNote.String
	}
	if subAt.Valid {
		t := subAt.Time
		att.SubmittedAt = &t
	}
	if compAt.Valid {
		t := compAt.Time
		att.CompletedAt = &t
	}
	if settAt.Valid {
		t := settAt.Time
		att.SettledAt = &t
	}
	if len(metaJSON) > 0 {
		_ = json.Unmarshal(metaJSON, &att.Metadata)
	}
	return &att, nil
}

func (p *PostgresRepository) CreateAttempt(ctx context.Context, attempt ProviderAttempt) (*ProviderAttempt, error) {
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

	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}

	now := time.Now().UTC()
	if attempt.CreatedAt.IsZero() {
		attempt.CreatedAt = now
	}
	attempt.UpdatedAt = now

	metaJSON, err := json.Marshal(attempt.Metadata)
	if err != nil {
		return nil, fmt.Errorf("marshal attempt metadata: %w", err)
	}

	var resID sql.NullString
	if strings.TrimSpace(attempt.ReservationID) != "" {
		resID = sql.NullString{String: strings.TrimSpace(attempt.ReservationID), Valid: true}
	}
	var provAttemptID sql.NullString
	if strings.TrimSpace(attempt.ProviderAttemptID) != "" {
		provAttemptID = sql.NullString{String: strings.TrimSpace(attempt.ProviderAttemptID), Valid: true}
	}
	var settTxID sql.NullString
	if strings.TrimSpace(attempt.SettlementTxID) != "" {
		settTxID = sql.NullString{String: strings.TrimSpace(attempt.SettlementTxID), Valid: true}
	}
	var errNote sql.NullString
	if strings.TrimSpace(attempt.ErrorNote) != "" {
		errNote = sql.NullString{String: strings.TrimSpace(attempt.ErrorNote), Valid: true}
	}
	var recStatus sql.NullString
	if strings.TrimSpace(attempt.ReconciliationStatus) != "" {
		recStatus = sql.NullString{String: strings.TrimSpace(attempt.ReconciliationStatus), Valid: true}
	}
	var recNote sql.NullString
	if strings.TrimSpace(attempt.ReconciliationNote) != "" {
		recNote = sql.NullString{String: strings.TrimSpace(attempt.ReconciliationNote), Valid: true}
	}

	_, err = p.db.ExecContext(ctx, `
		INSERT INTO provider_attempts (
			id, user_id, task_id, provider, model, status, reservation_id, provider_attempt_id,
			estimated_credits, actual_credits, settlement_tx_id, input_tokens, output_tokens,
			total_tokens, cached_tokens, usage_reconciled, error_note, reconciliation_status,
			reconciliation_note, metadata, submitted_at, completed_at, settled_at, created_at, updated_at
		) VALUES (
			$1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25
		)
	`, attempt.ID, attempt.UserID, attempt.TaskID, attempt.Provider, attempt.Model, string(attempt.Status),
		resID, provAttemptID, attempt.EstimatedCredits, attempt.ActualCredits, settTxID,
		attempt.InputTokens, attempt.OutputTokens, attempt.TotalTokens, attempt.CachedTokens,
		attempt.UsageReconciled, errNote, recStatus, recNote, metaJSON,
		attempt.SubmittedAt, attempt.CompletedAt, attempt.SettledAt, attempt.CreatedAt, attempt.UpdatedAt)
	if err != nil {
		if isAttemptReservationUniqueViolation(err) {
			return nil, ErrDuplicateReservationAssociation
		}
		if isAttemptUniqueViolation(err) {
			return nil, ErrDuplicateAttempt
		}
		return nil, fmt.Errorf("insert provider attempt: %w", err)
	}

	return &attempt, nil
}

func (p *PostgresRepository) GetAttempt(ctx context.Context, attemptID string) (*ProviderAttempt, error) {
	if strings.TrimSpace(attemptID) == "" {
		return nil, ErrAttemptNotFound
	}
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}

	row := p.db.QueryRowContext(ctx, `
		SELECT id, user_id, task_id, provider, model, status, reservation_id, provider_attempt_id,
		       estimated_credits, actual_credits, settlement_tx_id, input_tokens, output_tokens,
		       total_tokens, cached_tokens, usage_reconciled, error_note, reconciliation_status,
		       reconciliation_note, metadata, submitted_at, completed_at, settled_at, created_at, updated_at
		FROM provider_attempts
		WHERE id = $1
	`, attemptID)

	att, err := scanProviderAttemptRow(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrAttemptNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("query provider attempt: %w", err)
	}
	return att, nil
}

func (p *PostgresRepository) GetAttemptByReservationID(ctx context.Context, reservationID string) (*ProviderAttempt, error) {
	resID := strings.TrimSpace(reservationID)
	if resID == "" {
		return nil, ErrAttemptNotFound
	}
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}

	row := p.db.QueryRowContext(ctx, `
		SELECT id, user_id, task_id, provider, model, status, reservation_id, provider_attempt_id,
		       estimated_credits, actual_credits, settlement_tx_id, input_tokens, output_tokens,
		       total_tokens, cached_tokens, usage_reconciled, error_note, reconciliation_status,
		       reconciliation_note, metadata, submitted_at, completed_at, settled_at, created_at, updated_at
		FROM provider_attempts
		WHERE reservation_id = $1
	`, resID)

	att, err := scanProviderAttemptRow(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrAttemptNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("query attempt by reservation id: %w", err)
	}
	return att, nil
}

func (p *PostgresRepository) UpdateAttemptStatus(ctx context.Context, attemptID string, fromStatus, toStatus AttemptStatus, update AttemptUpdate) (*ProviderAttempt, error) {
	if strings.TrimSpace(attemptID) == "" {
		return nil, ErrAttemptNotFound
	}
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}

	tx, err := p.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	row := tx.QueryRowContext(ctx, `
		SELECT id, user_id, task_id, provider, model, status, reservation_id, provider_attempt_id,
		       estimated_credits, actual_credits, settlement_tx_id, input_tokens, output_tokens,
		       total_tokens, cached_tokens, usage_reconciled, error_note, reconciliation_status,
		       reconciliation_note, metadata, submitted_at, completed_at, settled_at, created_at, updated_at
		FROM provider_attempts
		WHERE id = $1
		FOR UPDATE
	`, attemptID)

	att, err := scanProviderAttemptRow(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrAttemptNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("lock provider attempt: %w", err)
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
		att.ReservationID = strings.TrimSpace(*update.ReservationID)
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

	metaJSON, err := json.Marshal(att.Metadata)
	if err != nil {
		return nil, fmt.Errorf("marshal attempt metadata: %w", err)
	}

	var resID, provAttemptID, settTxID, errNote, recStatus, recNote sql.NullString
	if strings.TrimSpace(att.ReservationID) != "" {
		resID = sql.NullString{String: strings.TrimSpace(att.ReservationID), Valid: true}
	}
	if strings.TrimSpace(att.ProviderAttemptID) != "" {
		provAttemptID = sql.NullString{String: strings.TrimSpace(att.ProviderAttemptID), Valid: true}
	}
	if strings.TrimSpace(att.SettlementTxID) != "" {
		settTxID = sql.NullString{String: strings.TrimSpace(att.SettlementTxID), Valid: true}
	}
	if strings.TrimSpace(att.ErrorNote) != "" {
		errNote = sql.NullString{String: strings.TrimSpace(att.ErrorNote), Valid: true}
	}
	if strings.TrimSpace(att.ReconciliationStatus) != "" {
		recStatus = sql.NullString{String: strings.TrimSpace(att.ReconciliationStatus), Valid: true}
	}
	if strings.TrimSpace(att.ReconciliationNote) != "" {
		recNote = sql.NullString{String: strings.TrimSpace(att.ReconciliationNote), Valid: true}
	}

	_, err = tx.ExecContext(ctx, `
		UPDATE provider_attempts SET
			status = $1, reservation_id = $2, provider_attempt_id = $3,
			estimated_credits = $4, actual_credits = $5, settlement_tx_id = $6,
			input_tokens = $7, output_tokens = $8, total_tokens = $9, cached_tokens = $10,
			usage_reconciled = $11, error_note = $12, reconciliation_status = $13,
			reconciliation_note = $14, metadata = $15, submitted_at = $16, completed_at = $17,
			settled_at = $18, updated_at = $19
		WHERE id = $20
	`, string(att.Status), resID, provAttemptID, att.EstimatedCredits, att.ActualCredits, settTxID,
		att.InputTokens, att.OutputTokens, att.TotalTokens, att.CachedTokens,
		att.UsageReconciled, errNote, recStatus, recNote, metaJSON,
		att.SubmittedAt, att.CompletedAt, att.SettledAt, att.UpdatedAt, att.ID)
	if err != nil {
		if isAttemptReservationUniqueViolation(err) {
			return nil, ErrDuplicateReservationAssociation
		}
		return nil, fmt.Errorf("update provider attempt: %w", err)
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return att, nil
}

func (p *PostgresRepository) ListUnsettledAttempts(ctx context.Context, olderThan time.Duration) ([]ProviderAttempt, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}

	cutoff := time.Now().UTC()
	if olderThan > 0 {
		cutoff = cutoff.Add(-olderThan)
	}

	rows, err := p.db.QueryContext(ctx, `
		SELECT id, user_id, task_id, provider, model, status, reservation_id, provider_attempt_id,
		       estimated_credits, actual_credits, settlement_tx_id, input_tokens, output_tokens,
		       total_tokens, cached_tokens, usage_reconciled, error_note, reconciliation_status,
		       reconciliation_note, metadata, submitted_at, completed_at, settled_at, created_at, updated_at
		FROM provider_attempts
		WHERE status NOT IN ('SETTLED', 'RELEASED')
		  AND created_at <= $1
		ORDER BY created_at ASC
	`, cutoff)
	if err != nil {
		return nil, fmt.Errorf("list unsettled provider attempts: %w", err)
	}
	defer rows.Close()

	var items []ProviderAttempt
	for rows.Next() {
		att, err := scanProviderAttemptRow(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, *att)
	}
	return items, rows.Err()
}

func (p *PostgresRepository) ListAttempts(ctx context.Context, userID string, limit int) ([]ProviderAttempt, error) {
	if p.db == nil {
		return nil, ErrPostgresUnconfigured
	}
	if limit <= 0 {
		limit = 50
	}

	rows, err := p.db.QueryContext(ctx, `
		SELECT id, user_id, task_id, provider, model, status, reservation_id, provider_attempt_id,
		       estimated_credits, actual_credits, settlement_tx_id, input_tokens, output_tokens,
		       total_tokens, cached_tokens, usage_reconciled, error_note, reconciliation_status,
		       reconciliation_note, metadata, submitted_at, completed_at, settled_at, created_at, updated_at
		FROM provider_attempts
		WHERE ($1 = '' OR user_id = $1)
		ORDER BY created_at DESC
		LIMIT $2
	`, userID, limit)
	if err != nil {
		return nil, fmt.Errorf("list provider attempts: %w", err)
	}
	defer rows.Close()

	var items []ProviderAttempt
	for rows.Next() {
		att, err := scanProviderAttemptRow(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, *att)
	}
	return items, rows.Err()
}

package billing

import (
	"context"
	"time"
)

// Repository specifies the exact storage contract required for the wallet and billing engine.
// Both in-memory thread-safe storage (for local dev/standalone mode) and PostgreSQL storage
// implement this interface.
type Repository interface {
	// Wallet Operations
	GetOrCreateWallet(ctx context.Context, userID string) (*Wallet, error)
	GetWallet(ctx context.Context, userID string) (*Wallet, error)
	ReserveCredits(ctx context.Context, userID string, amount int64, refID, desc string) (*WalletTransaction, error)
	SettleReservation(ctx context.Context, userID string, reserveTxID string, actualAmount int64, refID, desc string) (*WalletTransaction, error)
	ReleaseReservation(ctx context.Context, userID string, reserveTxID string, refID, desc string) (*WalletTransaction, error)
	ListUnsettledReservations(ctx context.Context, olderThan time.Duration) ([]WalletTransaction, error)
	TopUpWallet(ctx context.Context, userID string, amount int64, refID, desc string, metadata map[string]any) (*WalletTransaction, error)
	RefundWallet(ctx context.Context, userID string, amount int64, refID, desc string) (*WalletTransaction, error)
	AdjustWallet(ctx context.Context, userID string, amount int64, refID, desc string) (*WalletTransaction, error)

	// Ledger & History
	ListTransactions(ctx context.Context, userID string, limit int) ([]WalletTransaction, error)
	GetTransaction(ctx context.Context, txID string) (*WalletTransaction, error)
	GetWalletSummary(ctx context.Context, userID string) (*WalletSummary, error)

	// Payment Gateway Orders & Webhooks
	CreatePayment(ctx context.Context, payment Payment) (*Payment, error)
	GetPaymentByProviderPaymentID(ctx context.Context, paymentID string) (*Payment, error)
	GetPaymentByOrderID(ctx context.Context, orderID string) (*Payment, error)
	ClaimPaymentOrderForSettlement(ctx context.Context, orderID, paymentID string) (*Payment, error)
	UpdatePaymentStatus(ctx context.Context, orderID, paymentID string, status PaymentStatus, signature string) (*Payment, error)

	// AI Usage Tracking
	RecordAIUsage(ctx context.Context, usage AIUsage) error
	ListAIUsage(ctx context.Context, userID string, limit int) ([]AIUsage, error)

	// Durable Provider Attempts
	CreateAttempt(ctx context.Context, attempt ProviderAttempt) (*ProviderAttempt, error)
	GetAttempt(ctx context.Context, attemptID string) (*ProviderAttempt, error)
	GetAttemptByReservationID(ctx context.Context, reservationID string) (*ProviderAttempt, error)
	UpdateAttemptStatus(ctx context.Context, attemptID string, fromStatus, toStatus AttemptStatus, update AttemptUpdate) (*ProviderAttempt, error)
	ListUnsettledAttempts(ctx context.Context, olderThan time.Duration) ([]ProviderAttempt, error)
	ListAttempts(ctx context.Context, userID string, limit int) ([]ProviderAttempt, error)
}

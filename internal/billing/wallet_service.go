package billing

import (
	"context"
	"fmt"
	"time"
)

// WalletService coordinates wallet operations, payment lifecycle, and AI billing enforcement.
type WalletService struct {
	repo    Repository
	pricing *PricingEngine
}

// NewWalletService constructs a WalletService with an underlying repository and pricing engine.
func NewWalletService(repo Repository, pricing *PricingEngine) *WalletService {
	if pricing == nil {
		pricing = NewPricingEngine()
	}
	return &WalletService{
		repo:    repo,
		pricing: pricing,
	}
}

// Repo returns the underlying repository.
func (s *WalletService) Repo() Repository {
	return s.repo
}

// Pricing returns the active pricing engine.
func (s *WalletService) Pricing() *PricingEngine {
	return s.pricing
}

// GetOrCreateWallet ensures every authenticated user has an active wallet.
func (s *WalletService) GetOrCreateWallet(ctx context.Context, userID string) (*Wallet, error) {
	return s.repo.GetOrCreateWallet(ctx, userID)
}

// GetWallet retrieves an existing wallet.
func (s *WalletService) GetWallet(ctx context.Context, userID string) (*Wallet, error) {
	return s.repo.GetWallet(ctx, userID)
}

// GetWalletSummary returns the complete overview: balance, spendable amount, ledger and usage.
func (s *WalletService) GetWalletSummary(ctx context.Context, userID string) (*WalletSummary, error) {
	return s.repo.GetWalletSummary(ctx, userID)
}

// Reserve locks the estimated worst-case credit cost for an in-flight LLM completion.
func (s *WalletService) Reserve(ctx context.Context, userID string, amount int64, refID, desc string) (*WalletTransaction, error) {
	return s.repo.ReserveCredits(ctx, userID, amount, refID, desc)
}

// Settle finalizes the reservation: deducts actual consumption and releases the unspent remainder.
func (s *WalletService) Settle(ctx context.Context, userID string, reserveTxID string, actualAmount int64, refID, desc string) (*WalletTransaction, error) {
	return s.repo.SettleReservation(ctx, userID, reserveTxID, actualAmount, refID, desc)
}

// Release completely cancels an active reservation (e.g. if request was rejected or failed before completion).
func (s *WalletService) Release(ctx context.Context, userID string, reserveTxID string, refID, desc string) (*WalletTransaction, error) {
	return s.repo.ReleaseReservation(ctx, userID, reserveTxID, refID, desc)
}

// ListUnsettledReservations queries the repository for active reservations created before the given cutoff.
func (s *WalletService) ListUnsettledReservations(ctx context.Context, olderThan time.Duration) ([]WalletTransaction, error) {
	return s.repo.ListUnsettledReservations(ctx, olderThan)
}

// TopUp adds credits from a verified payment or administrative grant.
func (s *WalletService) TopUp(ctx context.Context, userID string, amount int64, refID, desc string, metadata map[string]any) (*WalletTransaction, error) {
	return s.repo.TopUpWallet(ctx, userID, amount, refID, desc, metadata)
}

// Refund refunds credits to the user's wallet.
func (s *WalletService) Refund(ctx context.Context, userID string, amount int64, refID, desc string) (*WalletTransaction, error) {
	return s.repo.RefundWallet(ctx, userID, amount, refID, desc)
}

// Adjust applies an administrative audit-logged credit adjustment (positive or negative).
func (s *WalletService) Adjust(ctx context.Context, userID string, amount int64, refID, desc string) (*WalletTransaction, error) {
	return s.repo.AdjustWallet(ctx, userID, amount, refID, desc)
}

// RecordUsage stores an auditable record of actual AI tokens consumed.
func (s *WalletService) RecordUsage(ctx context.Context, usage AIUsage) error {
	return s.repo.RecordAIUsage(ctx, usage)
}

// ListTransactions returns the transaction ledger for a user.
func (s *WalletService) ListTransactions(ctx context.Context, userID string, limit int) ([]WalletTransaction, error) {
	return s.repo.ListTransactions(ctx, userID, limit)
}

// ListAIUsage returns the AI usage history for a user.
func (s *WalletService) ListAIUsage(ctx context.Context, userID string, limit int) ([]AIUsage, error) {
	return s.repo.ListAIUsage(ctx, userID, limit)
}

// EstimateAndReserve performs the full pre-flight cost calculation and credit reservation for a model completion turn.
// Returns (reserveTxID, reservedAmount, error).
func (s *WalletService) EstimateAndReserve(ctx context.Context, userID, provider, model, requestID string, estimatedPromptTokens int64) (string, int64, error) {
	maxReservation := s.pricing.CalculateMaxReservation(provider, model, estimatedPromptTokens)
	if maxReservation <= 0 {
		// Free tier / Diagnostic Sandbox
		return "", 0, nil
	}

	desc := fmt.Sprintf("Credit reservation for %s/%s (%d estimated prompt tokens)", provider, model, estimatedPromptTokens)
	tx, err := s.Reserve(ctx, userID, maxReservation, requestID, desc)
	if err != nil {
		return "", 0, err
	}
	return tx.ID, maxReservation, nil
}

// SettleAndRecord finalizes consumption after an LLM completion turn finishes and writes the usage ledger row.
func (s *WalletService) SettleAndRecord(ctx context.Context, userID, provider, model, requestID, reserveTxID string, inputTokens, outputTokens, cachedTokens int64) (int64, error) {
	actualCredits, pricingVer := s.pricing.CalculateActualCharge(provider, model, inputTokens, outputTokens, cachedTokens)

	if reserveTxID != "" {
		desc := fmt.Sprintf("Charge for %s/%s (in:%d, out:%d, cached:%d)", provider, model, inputTokens, outputTokens, cachedTokens)
		_, err := s.Settle(ctx, userID, reserveTxID, actualCredits, requestID, desc)
		if err != nil {
			return 0, err
		}
	}

	totalTokens := inputTokens + outputTokens
	_ = s.RecordUsage(ctx, AIUsage{
		UserID:         userID,
		Provider:       provider,
		Model:          model,
		RequestID:      requestID,
		InputTokens:    inputTokens,
		OutputTokens:   outputTokens,
		TotalTokens:    totalTokens,
		CreditsCharged: actualCredits,
		PricingVersion: pricingVer,
	})

	return actualCredits, nil
}

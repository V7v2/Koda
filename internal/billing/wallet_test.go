package billing

import (
	"context"
	"errors"
	"fmt"
	"math"
	"sync"
	"testing"
)

func TestWalletCreationAndDefaults(t *testing.T) {
	repo := NewMemoryRepository()
	ctx := context.Background()

	w, err := repo.GetOrCreateWallet(ctx, "user_101")
	if err != nil {
		t.Fatalf("unexpected error creating wallet: %v", err)
	}

	if w.UserID != "user_101" {
		t.Errorf("expected userId user_101, got %s", w.UserID)
	}
	if w.Balance != 0 {
		t.Errorf("expected initial balance 0, got %d", w.Balance)
	}
	if w.ReservedBalance != 0 {
		t.Errorf("expected initial reserved balance 0, got %d", w.ReservedBalance)
	}
	if w.AvailableBalance() != 0 {
		t.Errorf("expected available balance 0, got %d", w.AvailableBalance())
	}
}

func TestWalletTopUpAndDeduction(t *testing.T) {
	repo := NewMemoryRepository()
	svc := NewWalletService(repo, nil)
	ctx := context.Background()

	// 1. Top Up
	tx, err := svc.TopUp(ctx, "user_101", 5000, "ord_1", "Purchased 5000 credits", nil)
	if err != nil {
		t.Fatalf("top up failed: %v", err)
	}
	if tx.Amount != 5000 {
		t.Errorf("expected amount 5000, got %d", tx.Amount)
	}
	if tx.BalanceAfter != 5000 {
		t.Errorf("expected balance after 5000, got %d", tx.BalanceAfter)
	}

	w, _ := svc.GetWallet(ctx, "user_101")
	if w.Balance != 5000 || w.AvailableBalance() != 5000 {
		t.Fatalf("expected balance 5000, got %d", w.Balance)
	}

	// 2. Reject negative top-up
	if _, err := svc.TopUp(ctx, "user_101", -500, "ord_bad", "Invalid", nil); err != ErrInvalidAmount {
		t.Errorf("expected ErrInvalidAmount on negative top-up, got %v", err)
	}
}

func TestReservationLifecycle(t *testing.T) {
	repo := NewMemoryRepository()
	svc := NewWalletService(repo, nil)
	ctx := context.Background()

	_, _ = svc.TopUp(ctx, "user_101", 100, "ord_1", "Seed 100 credits", nil)

	// 1. Reserve 60 credits
	resTx, err := svc.Reserve(ctx, "user_101", 60, "req_1", "Reserve for GPT-4o")
	if err != nil {
		t.Fatalf("reserve failed: %v", err)
	}
	if resTx.ReservedAfter != 60 {
		t.Errorf("expected reserved 60, got %d", resTx.ReservedAfter)
	}

	w, _ := svc.GetWallet(ctx, "user_101")
	if w.Balance != 100 {
		t.Errorf("expected total balance 100, got %d", w.Balance)
	}
	if w.AvailableBalance() != 40 {
		t.Errorf("expected available balance 40, got %d", w.AvailableBalance())
	}

	// 2. Second reservation attempting 50 credits must fail (only 40 available)
	_, err = svc.Reserve(ctx, "user_101", 50, "req_2", "Second reservation")
	if err != ErrInsufficientBalance {
		t.Fatalf("expected ErrInsufficientBalance, got %v", err)
	}

	// 3. Settle reservation: actual consumption was only 25 credits
	capTx, err := svc.Settle(ctx, "user_101", resTx.ID, 25, "req_1", "Settled 25 credits")
	if err != nil {
		t.Fatalf("settle failed: %v", err)
	}
	if capTx.Amount != -25 {
		t.Errorf("expected capture amount -25, got %d", capTx.Amount)
	}
	if capTx.BalanceAfter != 75 {
		t.Errorf("expected balance after 75, got %d", capTx.BalanceAfter)
	}
	if capTx.ReservedAfter != 0 {
		t.Errorf("expected reserved after 0, got %d", capTx.ReservedAfter)
	}

	w, _ = svc.GetWallet(ctx, "user_101")
	if w.Balance != 75 || w.AvailableBalance() != 75 {
		t.Errorf("expected final available 75, got %d", w.AvailableBalance())
	}

	// 4. Double settlement with different amount must fail
	_, err = svc.Settle(ctx, "user_101", resTx.ID, 10, "req_1", "Duplicate settle")
	if !errors.Is(err, ErrSettlementAmountMismatch) && !errors.Is(err, ErrInvalidReservation) {
		t.Errorf("expected ErrSettlementAmountMismatch or ErrInvalidReservation on double settle with different amount, got %v", err)
	}
}

func TestReservationRelease(t *testing.T) {
	repo := NewMemoryRepository()
	svc := NewWalletService(repo, nil)
	ctx := context.Background()

	_, _ = svc.TopUp(ctx, "user_101", 200, "ord_1", "Seed", nil)

	// Reserve 80
	resTx, err := svc.Reserve(ctx, "user_101", 80, "req_stream", "Reserve for stream")
	if err != nil {
		t.Fatalf("reserve failed: %v", err)
	}

	w, _ := svc.GetWallet(ctx, "user_101")
	if w.AvailableBalance() != 120 {
		t.Errorf("expected available 120, got %d", w.AvailableBalance())
	}

	// Request cancelled / provider error -> Release reservation
	relTx, err := svc.Release(ctx, "user_101", resTx.ID, "req_stream", "Stream interrupted: released")
	if err != nil {
		t.Fatalf("release failed: %v", err)
	}
	if relTx.TransactionType != TxRelease {
		t.Errorf("expected TxRelease, got %v", relTx.TransactionType)
	}

	w, _ = svc.GetWallet(ctx, "user_101")
	if w.Balance != 200 || w.AvailableBalance() != 200 {
		t.Errorf("expected available 200 after release, got %d", w.AvailableBalance())
	}
}

func TestRefundAndAdjustment(t *testing.T) {
	repo := NewMemoryRepository()
	svc := NewWalletService(repo, nil)
	ctx := context.Background()

	_, _ = svc.TopUp(ctx, "user_101", 100, "ord_1", "Seed", nil)

	// Refund 50
	refTx, err := svc.Refund(ctx, "user_101", 50, "ref_1", "Promotional refund")
	if err != nil {
		t.Fatalf("refund failed: %v", err)
	}
	if refTx.BalanceAfter != 150 {
		t.Errorf("expected balance 150, got %d", refTx.BalanceAfter)
	}

	// Negative Adjustment
	adjTx, err := svc.Adjust(ctx, "user_101", -30, "adj_1", "Correction")
	if err != nil {
		t.Fatalf("adjust failed: %v", err)
	}
	if adjTx.BalanceAfter != 120 {
		t.Errorf("expected balance 120, got %d", adjTx.BalanceAfter)
	}

	// Excessive Negative Adjustment must fail
	_, err = svc.Adjust(ctx, "user_101", -200, "adj_bad", "Excessive")
	if err != ErrInsufficientBalance {
		t.Errorf("expected ErrInsufficientBalance, got %v", err)
	}
}

func TestConcurrentReservationsSafety(t *testing.T) {
	repo := NewMemoryRepository()
	svc := NewWalletService(repo, nil)
	ctx := context.Background()

	// User has 100 credits
	_, _ = svc.TopUp(ctx, "user_concurrent", 100, "ord_seed", "Seed", nil)

	var wg sync.WaitGroup
	successCount := 0
	failCount := 0
	var mu sync.Mutex

	// Launch two concurrent requests, each attempting to reserve 60 credits
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			_, err := svc.Reserve(ctx, "user_concurrent", 60, "req_conc", "Concurrent request")
			mu.Lock()
			if err == nil {
				successCount++
			} else if err == ErrInsufficientBalance {
				failCount++
			}
			mu.Unlock()
		}(i)
	}
	wg.Wait()

	if successCount != 1 || failCount != 1 {
		t.Fatalf("expected exactly 1 success and 1 insufficient balance error, got %d successes and %d failures", successCount, failCount)
	}

	w, _ := svc.GetWallet(ctx, "user_concurrent")
	if w.ReservedBalance != 60 || w.AvailableBalance() != 40 {
		t.Errorf("expected reserved 60, available 40; got reserved=%d, avail=%d", w.ReservedBalance, w.AvailableBalance())
	}
}

func TestPricingEngineCalculations(t *testing.T) {
	pe := NewPricingEngine()

	// 1. Diagnostic Sandbox: Always 0
	sbMax := pe.CalculateMaxReservation("koda-sandbox", "koda-diagnostic-v1", 1000)
	if sbMax != 0 {
		t.Errorf("expected sandbox max reservation 0, got %d", sbMax)
	}
	sbActual, _ := pe.CalculateActualCharge("koda-sandbox", "koda-diagnostic-v1", 1000, 500, 0)
	if sbActual != 0 {
		t.Errorf("expected sandbox actual charge 0, got %d", sbActual)
	}

	// 2. Gemini 2.0 Flash: input=100 credits/M, output=400 credits/M, markup=20%
	// 500 input tokens, 200 output tokens:
	// input cost: (500 * 100)/1M = 0.05
	// output cost: (200 * 400)/1M = 0.08
	// subtotal = 0.13 * 1.20 = 0.156 -> Ceil to 1 credit minimum
	gCharge, ver := pe.CalculateActualCharge("gemini", "gemini-2.0-flash", 500, 200, 0)
	if gCharge != 1 {
		t.Errorf("expected 1 credit minimum charge, got %d", gCharge)
	}
	if ver != CurrentPricingVersion {
		t.Errorf("expected pricing version %s, got %s", CurrentPricingVersion, ver)
	}

	// 3. High volume turn: GPT-4o input=2500, output=10000, markup=20%
	// 10,000 input tokens, 2,000 output tokens:
	// input: (10,000 * 2500)/1M = 25 credits
	// output: (2,000 * 10000)/1M = 20 credits
	// total = (25 + 20) * 1.20 = 54 credits
	gptCharge, _ := pe.CalculateActualCharge("openai", "gpt-4o", 10000, 2000, 0)
	if gptCharge != 54 {
		t.Errorf("expected 54 credits charge for 10k/2k GPT-4o turn, got %d", gptCharge)
	}
}

func TestRefundSemanticsAndConsistency(t *testing.T) {
	ctx := context.Background()

	// 1. In-memory repository refund semantics
	memRepo := NewMemoryRepository()
	_, err := memRepo.RefundWallet(ctx, "user_nonexistent", 100, "ref_1", "Refund non-existent")
	if !errors.Is(err, ErrWalletNotFound) {
		t.Fatalf("expected ErrWalletNotFound for non-existent wallet refund, got: %v", err)
	}

	_, _ = memRepo.GetOrCreateWallet(ctx, "user_refund_test")
	_, err = memRepo.RefundWallet(ctx, "user_refund_test", 0, "ref_0", "Zero amount")
	if !errors.Is(err, ErrInvalidAmount) {
		t.Fatalf("expected ErrInvalidAmount for 0 refund, got: %v", err)
	}
	_, err = memRepo.RefundWallet(ctx, "user_refund_test", -50, "ref_neg", "Negative amount")
	if !errors.Is(err, ErrInvalidAmount) {
		t.Fatalf("expected ErrInvalidAmount for negative refund, got: %v", err)
	}

	tx, err := memRepo.RefundWallet(ctx, "user_refund_test", 500, "ref_valid", "Valid refund")
	if err != nil {
		t.Fatalf("unexpected error on valid refund: %v", err)
	}
	if tx.TransactionType != TxRefund {
		t.Fatalf("expected TransactionType %s, got: %s", TxRefund, tx.TransactionType)
	}
	if tx.Amount != 500 {
		t.Fatalf("expected refund amount 500, got: %d", tx.Amount)
	}

	// 2. PostgreSQL unconfigured safety check
	pgRepo := NewPostgresRepository(nil)
	_, err = pgRepo.RefundWallet(ctx, "user_refund_test", 500, "ref_pg", "PG refund without db")
	if !errors.Is(err, ErrPostgresUnconfigured) {
		t.Fatalf("expected ErrPostgresUnconfigured on nil db, got: %v", err)
	}
}

func TestTopUpIdempotencyAndConflict(t *testing.T) {
	ctx := context.Background()
	repo := NewMemoryRepository()

	// 1. Initial TopUp
	tx1, err := repo.TopUpWallet(ctx, "user_idemp", 1000, "ref_pay_abc", "First grant", nil)
	if err != nil {
		t.Fatalf("unexpected error on first topup: %v", err)
	}
	if tx1.Amount != 1000 {
		t.Fatalf("expected amount 1000, got %d", tx1.Amount)
	}

	w, _ := repo.GetOrCreateWallet(ctx, "user_idemp")
	if w.Balance != 1000 {
		t.Fatalf("expected balance 1000, got %d", w.Balance)
	}

	// 2. Exact match retry (idempotent replay)
	tx2, err := repo.TopUpWallet(ctx, "user_idemp", 1000, "ref_pay_abc", "First grant retry", nil)
	if err != nil {
		t.Fatalf("unexpected error on idempotent topup replay: %v", err)
	}
	if tx2.ID != tx1.ID {
		t.Fatalf("expected replayed transaction ID %s, got %s", tx1.ID, tx2.ID)
	}

	w, _ = repo.GetOrCreateWallet(ctx, "user_idemp")
	if w.Balance != 1000 {
		t.Fatalf("expected balance to remain 1000 after idempotent retry, got %d", w.Balance)
	}

	// 3. Conflict: same reference with different amount
	_, err = repo.TopUpWallet(ctx, "user_idemp", 2000, "ref_pay_abc", "Conflicting amount", nil)
	if !errors.Is(err, ErrDuplicateReferenceConflict) {
		t.Fatalf("expected ErrDuplicateReferenceConflict on amount mismatch, got: %v", err)
	}

	// 4. Conflict: same reference with different user
	_, err = repo.TopUpWallet(ctx, "user_other", 1000, "ref_pay_abc", "Conflicting user", nil)
	if !errors.Is(err, ErrDuplicateReferenceConflict) {
		t.Fatalf("expected ErrDuplicateReferenceConflict on user mismatch, got: %v", err)
	}

	// 5. Unreferenced top-ups (empty or whitespace ref) do not conflict and are discrete
	tx3, err := repo.TopUpWallet(ctx, "user_idemp", 500, "", "No ref 1", nil)
	if err != nil {
		t.Fatalf("unexpected error on unreferenced topup: %v", err)
	}
	tx4, err := repo.TopUpWallet(ctx, "user_idemp", 500, "   ", "No ref 2", nil)
	if err != nil {
		t.Fatalf("unexpected error on whitespace ref topup: %v", err)
	}
	if tx3.ID == tx4.ID {
		t.Fatalf("unreferenced topups should generate distinct transactions")
	}

	w, _ = repo.GetOrCreateWallet(ctx, "user_idemp")
	if w.Balance != 2000 {
		t.Fatalf("expected balance 2000, got %d", w.Balance)
	}
}

func TestSafeArithmeticAndBoundaries(t *testing.T) {
	ctx := context.Background()
	repo := NewMemoryRepository()

	// 1. TopUp overflow
	_, err := repo.TopUpWallet(ctx, "user_overflow", math.MaxInt64-100, "ref_big", "Big seed", nil)
	if err != nil {
		t.Fatalf("unexpected error on big seed: %v", err)
	}

	_, err = repo.TopUpWallet(ctx, "user_overflow", 200, "ref_over", "Overflowing topup", nil)
	if !errors.Is(err, ErrBalanceOverflow) {
		t.Fatalf("expected ErrBalanceOverflow on TopUp, got: %v", err)
	}

	// 2. Reserve with excessive balance
	_, err = repo.ReserveCredits(ctx, "user_overflow", math.MaxInt64, "res_over", "Excessive reserve")
	if !errors.Is(err, ErrInsufficientBalance) {
		t.Fatalf("expected ErrInsufficientBalance on excessive Reserve, got: %v", err)
	}

	// 3. Refund overflow
	_, err = repo.RefundWallet(ctx, "user_overflow", 200, "ref_over", "Overflowing refund")
	if !errors.Is(err, ErrBalanceOverflow) {
		t.Fatalf("expected ErrBalanceOverflow on Refund, got: %v", err)
	}

	// 4. Adjust positive overflow
	_, err = repo.AdjustWallet(ctx, "user_overflow", 200, "adj_over", "Overflowing adjust")
	if !errors.Is(err, ErrBalanceOverflow) {
		t.Fatalf("expected ErrBalanceOverflow on positive Adjust, got: %v", err)
	}

	// 5. Adjust MinInt64 underflow boundary
	_, err = repo.AdjustWallet(ctx, "user_overflow", math.MinInt64, "adj_min", "MinInt64 adjust")
	if !errors.Is(err, ErrInvalidAmount) {
		t.Fatalf("expected ErrInvalidAmount on MinInt64 Adjust, got: %v", err)
	}

	// 6. Non-positive amount validations across methods
	if _, err := repo.TopUpWallet(ctx, "user_overflow", 0, "ref_0", "Zero", nil); !errors.Is(err, ErrInvalidAmount) {
		t.Fatalf("expected ErrInvalidAmount on 0 TopUp, got: %v", err)
	}
	if _, err := repo.TopUpWallet(ctx, "user_overflow", -10, "ref_neg", "Neg", nil); !errors.Is(err, ErrInvalidAmount) {
		t.Fatalf("expected ErrInvalidAmount on negative TopUp, got: %v", err)
	}
	if _, err := repo.ReserveCredits(ctx, "user_overflow", 0, "res_0", "Zero"); !errors.Is(err, ErrInvalidAmount) {
		t.Fatalf("expected ErrInvalidAmount on 0 Reserve, got: %v", err)
	}
	if _, err := repo.ReserveCredits(ctx, "user_overflow", -10, "res_neg", "Neg"); !errors.Is(err, ErrInvalidAmount) {
		t.Fatalf("expected ErrInvalidAmount on negative Reserve, got: %v", err)
	}
	if _, err := repo.AdjustWallet(ctx, "user_overflow", 0, "adj_0", "Zero"); !errors.Is(err, ErrInvalidAmount) {
		t.Fatalf("expected ErrInvalidAmount on 0 Adjust, got: %v", err)
	}
}

// Case A — identical concurrent requests (at least 20 goroutines with synchronization barrier)
func TestConcurrentTopUpIdempotency_CaseA_20IdenticalWorkers(t *testing.T) {
	ctx := context.Background()
	repo := NewMemoryRepository()

	const workers = 20
	startGate := make(chan struct{})
	var wg sync.WaitGroup
	results := make([]*WalletTransaction, workers)
	errs := make([]error, workers)

	const targetUser = "user_20_identical"
	const targetAmount = int64(750)
	const sharedRef = "ref_shared_20_identical"

	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			<-startGate // Synchronized release barrier
			results[idx], errs[idx] = repo.TopUpWallet(ctx, targetUser, targetAmount, sharedRef, "Identical topup", nil)
		}(i)
	}

	// Release all 20 goroutines simultaneously
	close(startGate)
	wg.Wait()

	var winnerTxID string
	for i := 0; i < workers; i++ {
		if errs[i] != nil {
			t.Fatalf("worker %d failed unexpectedly: %v", i, errs[i])
		}
		if results[i] == nil {
			t.Fatalf("worker %d returned nil transaction", i)
		}
		if winnerTxID == "" {
			winnerTxID = results[i].ID
		} else if results[i].ID != winnerTxID {
			t.Fatalf("worker %d got divergent transaction ID: expected %s, got %s", i, winnerTxID, results[i].ID)
		}
		if results[i].Amount != targetAmount {
			t.Fatalf("worker %d got divergent amount: expected %d, got %d", i, targetAmount, results[i].Amount)
		}
	}

	w, err := repo.GetOrCreateWallet(ctx, targetUser)
	if err != nil {
		t.Fatalf("failed to get wallet: %v", err)
	}
	if w.Balance != targetAmount {
		t.Fatalf("expected balance to be credited exactly once (%d), but got %d", targetAmount, w.Balance)
	}

	txs, err := repo.ListTransactions(ctx, targetUser, 100)
	if err != nil {
		t.Fatalf("failed to list transactions: %v", err)
	}
	if len(txs) != 1 {
		t.Fatalf("expected exactly 1 transaction in ledger, got %d", len(txs))
	}
	if txs[0].ID != winnerTxID {
		t.Fatalf("ledger transaction ID %s does not match winner %s", txs[0].ID, winnerTxID)
	}
}

// Case B — conflicting concurrent requests (at least 20 goroutines with synchronization barrier)
func TestConcurrentTopUpIdempotency_CaseB_20ConflictingWorkers(t *testing.T) {
	ctx := context.Background()
	repo := NewMemoryRepository()

	const workers = 20
	startGate := make(chan struct{})
	var wg sync.WaitGroup
	results := make([]*WalletTransaction, workers)
	errs := make([]error, workers)

	const sharedRef = "ref_shared_20_conflicting"

	// Workers attempt different amounts (100, 200, 300, ...) or different users
	for i := 0; i < workers; i++ {
		wg.Add(1)
		user := fmt.Sprintf("user_conflict_%d", i%2)
		amt := int64(100 * (i + 1))
		go func(idx int, u string, a int64) {
			defer wg.Done()
			<-startGate // Synchronized release barrier
			results[idx], errs[idx] = repo.TopUpWallet(ctx, u, a, sharedRef, fmt.Sprintf("Conflict %d", idx), nil)
		}(i, user, amt)
	}

	close(startGate)
	wg.Wait()

	var winnerIdx = -1
	var conflictCount = 0
	for i := 0; i < workers; i++ {
		if errs[i] == nil {
			if winnerIdx == -1 {
				winnerIdx = i
			} else {
				t.Fatalf("multiple conflicting workers succeeded: worker %d and worker %d", winnerIdx, i)
			}
		} else {
			if !errors.Is(errs[i], ErrDuplicateReferenceConflict) {
				t.Fatalf("worker %d failed with unexpected error (expected ErrDuplicateReferenceConflict): %v", i, errs[i])
			}
			conflictCount++
		}
	}

	if winnerIdx == -1 {
		t.Fatal("expected exactly 1 winning transaction among conflicting workers, got 0")
	}
	if conflictCount != workers-1 {
		t.Fatalf("expected %d conflict rejections, got %d", workers-1, conflictCount)
	}

	winnerTx := results[winnerIdx]
	w, err := repo.GetOrCreateWallet(ctx, winnerTx.UserID)
	if err != nil {
		t.Fatalf("failed to get winning wallet: %v", err)
	}
	if w.Balance != winnerTx.Amount {
		t.Fatalf("winning wallet balance (%d) does not match winning transaction amount (%d)", w.Balance, winnerTx.Amount)
	}
}

// Case C — retry after completion
func TestTopUpRetryAfterCompletion(t *testing.T) {
	ctx := context.Background()
	repo := NewMemoryRepository()

	const user = "user_retry_test"
	const amount = int64(1500)
	const ref = "ref_completed_retry"

	// 1. Initial successful top-up
	initialTx, err := repo.TopUpWallet(ctx, user, amount, ref, "Initial topup", nil)
	if err != nil {
		t.Fatalf("initial topup failed: %v", err)
	}

	w, _ := repo.GetOrCreateWallet(ctx, user)
	if w.Balance != amount {
		t.Fatalf("expected balance %d, got %d", amount, w.Balance)
	}

	// 2. Retry with exact same parameters
	retryTx, err := repo.TopUpWallet(ctx, user, amount, ref, "Retry identical", nil)
	if err != nil {
		t.Fatalf("retry identical failed: %v", err)
	}
	if retryTx.ID != initialTx.ID {
		t.Fatalf("expected identical transaction ID %s, got %s", initialTx.ID, retryTx.ID)
	}

	// Verify no additional credit occurred
	w, _ = repo.GetOrCreateWallet(ctx, user)
	if w.Balance != amount {
		t.Fatalf("expected balance to remain %d, but got %d", amount, w.Balance)
	}

	// 3. Retry with conflicting amount
	_, err = repo.TopUpWallet(ctx, user, amount+500, ref, "Retry conflicting amount", nil)
	if !errors.Is(err, ErrDuplicateReferenceConflict) {
		t.Fatalf("expected ErrDuplicateReferenceConflict on amount mismatch, got: %v", err)
	}

	// 4. Retry with conflicting user
	_, err = repo.TopUpWallet(ctx, "user_other", amount, ref, "Retry conflicting user", nil)
	if !errors.Is(err, ErrDuplicateReferenceConflict) {
		t.Fatalf("expected ErrDuplicateReferenceConflict on user mismatch, got: %v", err)
	}

	// Verify balance still unchanged
	w, _ = repo.GetOrCreateWallet(ctx, user)
	if w.Balance != amount {
		t.Fatalf("expected balance to remain %d, but got %d", amount, w.Balance)
	}
}

package billing

import (
	"context"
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

	// 4. Double settlement must fail
	_, err = svc.Settle(ctx, "user_101", resTx.ID, 10, "req_1", "Duplicate settle")
	if err != ErrInvalidReservation {
		t.Errorf("expected ErrInvalidReservation on double settle, got %v", err)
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

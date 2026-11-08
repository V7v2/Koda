package engine

import (
	"context"
	"sync"
	"testing"
	"time"

	"kodadev.in/koda/internal/billing"
)

func TestReservationReconcilerLifecycleAndConcurrency(t *testing.T) {
	memRepo := billing.NewMemoryRepository()
	ws := billing.NewWalletService(memRepo, nil)
	taskRepo := NewMemoryTaskRepository()

	reconciler := NewReservationReconciler(memRepo, ws, taskRepo, 100*time.Millisecond)

	ctx := context.Background()
	userID := "user_reconcile_test"
	_, _ = ws.TopUp(ctx, userID, 1000, "top_1", "Seed", nil)

	// Create a reservation that becomes stale
	resTx, err := ws.Reserve(ctx, userID, 200, "task_term_1", "Test reservation")
	if err != nil {
		t.Fatalf("failed to create reservation: %v", err)
	}

	// Create completed task matching this reference
	completedTask := &TaskRecord{
		ID:        "task_term_1",
		UserID:    userID,
		Status:    StatusCompleted,
		CreatedAt: time.Now().UTC().Add(-1 * time.Hour),
		UpdatedAt: time.Now().UTC().Add(-50 * time.Minute),
	}
	_ = taskRepo.SaveTask(ctx, completedTask)

	// Wait past stale threshold
	time.Sleep(120 * time.Millisecond)

	// Test concurrent execution safety: run multiple reconciliation passes simultaneously
	var wg sync.WaitGroup
	var counts []int
	var mu sync.Mutex

	for i := 0; i < 5; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			c, rErr := reconciler.ReconcileOrphanedReservations(context.Background())
			if rErr == nil {
				mu.Lock()
				counts = append(counts, c)
				mu.Unlock()
			}
		}()
	}
	wg.Wait()

	// Exactly 1 reservation should have been reconciled across all concurrent executions
	totalReconciled := 0
	for _, c := range counts {
		totalReconciled += c
	}
	if totalReconciled != 1 {
		t.Fatalf("expected exactly 1 total reconciled reservation, got: %d across %v", totalReconciled, counts)
	}

	// Verify wallet reserved balance is 0 and available is 1000
	w, _ := ws.GetWallet(ctx, userID)
	if w.ReservedBalance != 0 || w.AvailableBalance() != 1000 {
		t.Errorf("expected 0 reserved and 1000 available after reconciliation, got: reserved=%d, avail=%d", w.ReservedBalance, w.AvailableBalance())
	}

	// Re-running reconciliation repeatedly is safe and produces 0
	c, err := reconciler.ReconcileOrphanedReservations(context.Background())
	if err != nil {
		t.Fatalf("unexpected error on repeated reconciliation: %v", err)
	}
	if c != 0 {
		t.Errorf("expected 0 reconciled on clean state, got: %d", c)
	}
	_ = resTx
}

func TestReservationReconcilerCancellation(t *testing.T) {
	memRepo := billing.NewMemoryRepository()
	ws := billing.NewWalletService(memRepo, nil)
	taskRepo := NewMemoryTaskRepository()

	reconciler := NewReservationReconciler(memRepo, ws, taskRepo, 10*time.Millisecond)

	cancelCtx, cancel := context.WithCancel(context.Background())

	done := make(chan struct{})
	go func() {
		reconciler.RunPeriodic(cancelCtx, 20*time.Millisecond)
		close(done)
	}()

	// Allow one tick
	time.Sleep(50 * time.Millisecond)
	// Cancel
	cancel()

	select {
	case <-done:
		// Clean exit verified
	case <-time.After(500 * time.Millisecond):
		t.Fatal("RunPeriodic did not stop within 500ms after context cancellation")
	}
}

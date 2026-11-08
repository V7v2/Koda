package engine

import (
	"context"
	"errors"
	"fmt"
	"log"
	"sync"
	"time"

	"kodadev.in/koda/internal/billing"
)

// ReservationReconciler inspects unsettled credit reservations and safely cleans up orphaned locks.
type ReservationReconciler struct {
	billingRepo   billing.Repository
	walletService *billing.WalletService
	taskRepo      TaskRepository
	staleAge      time.Duration
	mu            sync.Mutex
}

// NewReservationReconciler constructs a new reconciler.
func NewReservationReconciler(repo billing.Repository, ws *billing.WalletService, tasks TaskRepository, staleAge time.Duration) *ReservationReconciler {
	if staleAge <= 0 {
		staleAge = 15 * time.Minute
	}
	return &ReservationReconciler{
		billingRepo:   repo,
		walletService: ws,
		taskRepo:      tasks,
		staleAge:      staleAge,
	}
}

// ReconcileOrphanedReservations audits and releases stuck reservations for demonstrably terminal or missing tasks.
func (r *ReservationReconciler) ReconcileOrphanedReservations(ctx context.Context) (int, error) {
	if r.billingRepo == nil || r.walletService == nil {
		return 0, nil
	}

	r.mu.Lock()
	defer r.mu.Unlock()

	unsettled, err := r.billingRepo.ListUnsettledReservations(ctx, r.staleAge)
	if err != nil {
		return 0, fmt.Errorf("list unsettled reservations: %w", err)
	}

	reconciled := 0
	for _, tx := range unsettled {
		if ctx.Err() != nil {
			return reconciled, ctx.Err()
		}

		taskID := tx.ReferenceID
		shouldRelease := false
		reason := ""

		if r.taskRepo != nil && taskID != "" {
			task, err := r.taskRepo.GetTask(ctx, taskID)
			if err == nil && task != nil {
				// Safety invariant: NEVER release reservations for actively running or approval-blocked tasks
				if task.Status == StatusExecuting || task.Status == StatusWaitingForApproval || task.Status == StatusPaused {
					continue
				}
				// Terminal tasks: task is finished, so any remaining unsettled reservation is an orphan
				if task.Status == StatusCompleted || task.Status == StatusFailed || task.Status == StatusCancelled {
					shouldRelease = true
					reason = fmt.Sprintf("Auto-reconciled: task %s is terminal (%s)", taskID, task.Status)
				}
			} else {
				// Task not found in persistence and reservation is older than stale threshold
				shouldRelease = true
				reason = fmt.Sprintf("Auto-reconciled: task %s not found and reservation exceeded %v stale age", taskID, r.staleAge)
			}
		} else {
			// No task repository or empty taskID
			shouldRelease = true
			reason = fmt.Sprintf("Auto-reconciled: reservation exceeded %v stale age", r.staleAge)
		}

		if shouldRelease {
			_, relErr := r.walletService.Release(ctx, tx.UserID, tx.ID, taskID, reason)
			if relErr != nil {
				log.Printf("[BillingReconciler] Failed to release orphaned reservation %s: %v", tx.ID, relErr)
			} else {
				reconciled++
			}
		}
	}

	return reconciled, nil
}

// RunPeriodic runs an audit loop on the given interval until ctx is cancelled.
// It stops the ticker cleanly and guarantees zero leaked goroutines.
func (r *ReservationReconciler) RunPeriodic(ctx context.Context, interval time.Duration) {
	if interval <= 0 {
		interval = 5 * time.Minute
	}
	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if _, err := r.ReconcileOrphanedReservations(ctx); err != nil && !errors.Is(err, context.Canceled) {
				log.Printf("[BillingReconciler] Periodic reservation audit error: %v", err)
			}
		}
	}
}

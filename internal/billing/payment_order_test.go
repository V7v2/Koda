package billing

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
)

func TestProviderOrderIDValidation(t *testing.T) {
	tests := []struct {
		name    string
		id      string
		wantErr bool
	}{
		// 1. Whitespace-only cases
		{"Empty string", "", true},
		{"Ordinary space only", "    ", true},
		{"Tab only", "\t\t", true},
		{"Newline only", "\n\n", true},
		{"Carriage return only", "\r\r", true},
		{"Form feed only", "\f\f", true},
		{"Vertical tab only", "\v\v", true},
		{"Mixed whitespace only", " \t\n\r\f\v ", true},

		// 2. Embedded and boundary whitespace
		{"Leading space", " order_123", true},
		{"Trailing space", "order_123 ", true},
		{"Leading tab", "\torder_123", true},
		{"Trailing newline", "order_123\n", true},
		{"Embedded space", "order 123", true},
		{"Embedded tab", "order\t123", true},
		{"Embedded newline", "order\n123", true},

		// 3. Control characters
		{"Null byte (0x00)", "order_\x00_test", true},
		{"Bell (0x07)", "order_\x07_test", true},
		{"Backspace (0x08)", "order_\x08_test", true},
		{"Escape (0x1B)", "order_\x1B_test", true},
		{"DEL (0x7F)", "order_\x7F_test", true},

		// 4. Unicode outside printable ASCII
		{"Accented latin (café)", "order_café", true},
		{"Devanagari script", "ऑर्डर_123", true},
		{"Emoji", "order_🔥_123", true},
		{"Zero-width space", "order_\u200B_123", true},

		// 5. Length boundaries
		{"Overlong string (129 chars)", strings.Repeat("a", 129), true},
		{"Exact max length (128 chars)", strings.Repeat("a", 128), false},
		{"Single character (min length 1)", "a", false},

		// 6. Printable ASCII boundary cases (0x21 '!' through 0x7E '~')
		{"Lowest printable ASCII 0x21 (!)", "!", false},
		{"Highest printable ASCII 0x7E (~)", "~", false},
		{"Printable ASCII range span", "!#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~", false},

		// 7. Legitimate provider formats
		{"Normal provider order ID", "order_sim_987654321", false},
		{"Razorpay format order ID", "order_EKfMRdaZnozcu4", false},
		{"Stripe checkout session format", "cs_test_a1b2c3d4e5f6g7h8i9j0", false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := ValidateProviderOrderID(tt.id)
			if (err != nil) != tt.wantErr {
				t.Fatalf("ValidateProviderOrderID(%q) error = %v, wantErr = %v", tt.id, err, tt.wantErr)
			}
			if tt.wantErr && !errors.Is(err, ErrInvalidPaymentOrder) {
				t.Fatalf("expected ErrInvalidPaymentOrder, got %v", err)
			}
		})
	}
}

func TestRepository_ProviderOrderIDValidation_MemoryAndPostgres(t *testing.T) {
	ctx := context.Background()
	memRepo := NewMemoryRepository()
	pgRepo := NewPostgresRepository(nil) // Unconfigured db, but validation occurs before db call

	invalidIDs := []string{"", "   ", " order_abc", strings.Repeat("x", 129)}

	for _, badID := range invalidIDs {
		payment := Payment{
			UserID:          "user_test",
			ProviderOrderID: badID,
			AmountMinor:     1000,
			Currency:        "INR",
			CreditsGranted:  100,
			Status:          PaymentStatusCreated,
		}

		// In-Memory validation
		_, memErr := memRepo.CreatePayment(ctx, payment)
		if !errors.Is(memErr, ErrInvalidPaymentOrder) {
			t.Fatalf("MemoryRepository: expected ErrInvalidPaymentOrder for id %q, got %v", badID, memErr)
		}

		// Postgres validation (must fail validation before checking DB connection)
		_, pgErr := pgRepo.CreatePayment(ctx, payment)
		if !errors.Is(pgErr, ErrInvalidPaymentOrder) {
			t.Fatalf("PostgresRepository: expected ErrInvalidPaymentOrder for id %q, got %v", badID, pgErr)
		}
	}
}

func TestRepository_PaymentUniqueness(t *testing.T) {
	ctx := context.Background()
	repo := NewMemoryRepository()

	p1 := Payment{
		ID:              "pay_1",
		UserID:          "user_1",
		ProviderOrderID: "order_dup_test_123",
		AmountMinor:     5000,
		Currency:        "INR",
		CreditsGranted:  500,
		Status:          PaymentStatusCreated,
	}

	created, err := repo.CreatePayment(ctx, p1)
	if err != nil {
		t.Fatalf("failed to create initial payment: %v", err)
	}
	if created.ProviderOrderID != "order_dup_test_123" {
		t.Fatalf("unexpected provider order ID: %s", created.ProviderOrderID)
	}

	// Attempt duplicate insertion
	p2 := Payment{
		ID:              "pay_2",
		UserID:          "user_2",
		ProviderOrderID: "order_dup_test_123",
		AmountMinor:     7000,
		Currency:        "INR",
		CreditsGranted:  700,
		Status:          PaymentStatusCreated,
	}

	_, err = repo.CreatePayment(ctx, p2)
	if !errors.Is(err, ErrDuplicatePayment) {
		t.Fatalf("expected ErrDuplicatePayment on duplicate provider_order_id, got %v", err)
	}

	// Distinct ID succeeds
	p3 := Payment{
		ID:              "pay_3",
		UserID:          "user_2",
		ProviderOrderID: "order_distinct_test_456",
		AmountMinor:     7000,
		Currency:        "INR",
		CreditsGranted:  700,
		Status:          PaymentStatusCreated,
	}
	_, err = repo.CreatePayment(ctx, p3)
	if err != nil {
		t.Fatalf("expected distinct provider order ID to succeed, got %v", err)
	}
}

func TestRepository_PostgresUniqueViolationErrorMapping(t *testing.T) {
	tests := []struct {
		name     string
		err      error
		expected bool
	}{
		{
			name:     "Target unique constraint name uq_payments_provider_order_id",
			err:      errors.New("ERROR: duplicate key value violates unique constraint \"uq_payments_provider_order_id\" (SQLSTATE 23505)"),
			expected: true,
		},
		{
			name:     "Target column name provider_order_id in unique violation",
			err:      errors.New("pq: duplicate key value violates unique constraint on column \"provider_order_id\""),
			expected: true,
		},
		{
			name:     "Unrelated unique constraint provider_payment_id",
			err:      errors.New("ERROR: duplicate key value violates unique constraint \"payments_provider_payment_id_key\" (SQLSTATE 23505)"),
			expected: false,
		},
		{
			name:     "Unrelated unique constraint wallets_user_id",
			err:      errors.New("pq: duplicate key value violates unique constraint \"wallets_user_id_key\""),
			expected: false,
		},
		{
			name:     "Unrelated topup reference unique constraint",
			err:      errors.New("ERROR: duplicate key value violates unique constraint \"uq_wallet_transactions_topup_ref\""),
			expected: false,
		},
		{
			name:     "Generic error",
			err:      errors.New("connection reset by peer"),
			expected: false,
		},
		{
			name:     "Nil error",
			err:      nil,
			expected: false,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := isProviderOrderUniqueViolation(tt.err)
			if got != tt.expected {
				t.Fatalf("isProviderOrderUniqueViolation(%v) = %v, want %v", tt.err, got, tt.expected)
			}
		})
	}
}

func TestRepository_AmbiguousReference_DetectionAndZeroMutations(t *testing.T) {
	ctx := context.Background()
	repo := NewMemoryRepository()

	// Payment A has ID: "shared_identifier", ProviderOrderID: "prov_order_A"
	payA := Payment{
		ID:              "shared_identifier",
		UserID:          "user_A",
		ProviderOrderID: "prov_order_A",
		AmountMinor:     1000,
		Currency:        "INR",
		CreditsGranted:  100,
		Status:          PaymentStatusCreated,
	}
	_, err := repo.CreatePayment(ctx, payA)
	if err != nil {
		t.Fatalf("failed to create payment A: %v", err)
	}

	// Payment B has ID: "pay_B", ProviderOrderID: "shared_identifier"
	payB := Payment{
		ID:              "pay_B",
		UserID:          "user_B",
		ProviderOrderID: "shared_identifier",
		AmountMinor:     2000,
		Currency:        "INR",
		CreditsGranted:  200,
		Status:          PaymentStatusCreated,
	}
	_, err = repo.CreatePayment(ctx, payB)
	if err != nil {
		t.Fatalf("failed to create payment B: %v", err)
	}

	// 1. Ambiguous lookup MUST fail with ErrAmbiguousPaymentOrder
	_, err = repo.GetPaymentByOrderID(ctx, "shared_identifier")
	if !errors.Is(err, ErrAmbiguousPaymentOrder) {
		t.Fatalf("expected ErrAmbiguousPaymentOrder from GetPaymentByOrderID, got %v", err)
	}

	// 2. Ambiguous claim MUST fail with ErrAmbiguousPaymentOrder and mutate NOTHING
	_, err = repo.ClaimPaymentOrderForSettlement(ctx, "shared_identifier", "pay_token_attempt")
	if !errors.Is(err, ErrAmbiguousPaymentOrder) {
		t.Fatalf("expected ErrAmbiguousPaymentOrder from ClaimPaymentOrderForSettlement, got %v", err)
	}

	// 3. Ambiguous update MUST fail with ErrAmbiguousPaymentOrder and mutate NOTHING
	_, err = repo.UpdatePaymentStatus(ctx, "shared_identifier", "pay_token_attempt", PaymentStatusSucceeded, "")
	if !errors.Is(err, ErrAmbiguousPaymentOrder) {
		t.Fatalf("expected ErrAmbiguousPaymentOrder from UpdatePaymentStatus, got %v", err)
	}

	// 4. Verify ZERO MUTATIONS on both records
	refreshedA, err := repo.GetPaymentByOrderID(ctx, "prov_order_A")
	if err != nil {
		t.Fatalf("failed to get Payment A by unique provider order ID: %v", err)
	}
	if refreshedA.Status != PaymentStatusCreated || refreshedA.ProviderPaymentID != "" {
		t.Fatalf("Payment A was mutated! Status: %s, ProviderPaymentID: %s", refreshedA.Status, refreshedA.ProviderPaymentID)
	}

	refreshedB, err := repo.GetPaymentByOrderID(ctx, "pay_B")
	if err != nil {
		t.Fatalf("failed to get Payment B by unique internal ID: %v", err)
	}
	if refreshedB.Status != PaymentStatusCreated || refreshedB.ProviderPaymentID != "" {
		t.Fatalf("Payment B was mutated! Status: %s, ProviderPaymentID: %s", refreshedB.Status, refreshedB.ProviderPaymentID)
	}

	// 5. Normal non-ambiguous internal-ID lookup succeeds
	lookupByID, err := repo.GetPaymentByOrderID(ctx, "pay_B")
	if err != nil {
		t.Fatalf("normal internal ID lookup failed: %v", err)
	}
	if lookupByID.ID != "pay_B" {
		t.Fatalf("expected ID pay_B, got %s", lookupByID.ID)
	}

	// 6. Normal non-ambiguous provider-order-ID lookup succeeds
	lookupByProvID, err := repo.GetPaymentByOrderID(ctx, "prov_order_A")
	if err != nil {
		t.Fatalf("normal provider order ID lookup failed: %v", err)
	}
	if lookupByProvID.ProviderOrderID != "prov_order_A" {
		t.Fatalf("expected provider order ID prov_order_A, got %s", lookupByProvID.ProviderOrderID)
	}
}

func TestRepository_ConcurrentClaims_SingleWinner(t *testing.T) {
	ctx := context.Background()
	repo := NewMemoryRepository()

	const orderID = "order_concurrent_claim_test"
	p := Payment{
		ID:              "pay_concurrent_claim",
		UserID:          "user_concurrent",
		ProviderOrderID: orderID,
		AmountMinor:     5000,
		Currency:        "INR",
		CreditsGranted:  500,
		Status:          PaymentStatusCreated,
	}
	if _, err := repo.CreatePayment(ctx, p); err != nil {
		t.Fatalf("failed to create payment: %v", err)
	}

	const workers = 20
	var startBarrier sync.WaitGroup
	startBarrier.Add(1)

	var doneBarrier sync.WaitGroup
	doneBarrier.Add(workers)

	var winCount int32
	var conflictCount int32

	for i := 0; i < workers; i++ {
		workerPaymentID := fmt.Sprintf("pay_token_worker_%d", i)
		go func() {
			defer doneBarrier.Done()
			startBarrier.Wait()

			claimed, err := repo.ClaimPaymentOrderForSettlement(ctx, orderID, workerPaymentID)
			if err == nil {
				if claimed.Status == PaymentStatusProcessing {
					atomic.AddInt32(&winCount, 1)
				}
			} else if errors.Is(err, ErrDuplicatePayment) {
				atomic.AddInt32(&conflictCount, 1)
			}
		}()
	}

	startBarrier.Done()
	doneBarrier.Wait()

	if winCount != 1 {
		t.Fatalf("expected exactly 1 winner claiming order, got %d", winCount)
	}
	if conflictCount != workers-1 {
		t.Fatalf("expected %d conflict rejections, got %d", workers-1, conflictCount)
	}

	// Check final state
	finalOrder, err := repo.GetPaymentByOrderID(ctx, orderID)
	if err != nil {
		t.Fatalf("failed to get order: %v", err)
	}
	if finalOrder.Status != PaymentStatusProcessing {
		t.Fatalf("expected order to be in PROCESSING status, got %s", finalOrder.Status)
	}
}

func TestRepository_ConcurrentClaims_IdenticalPaymentID_Idempotent(t *testing.T) {
	ctx := context.Background()
	repo := NewMemoryRepository()

	const orderID = "order_concurrent_replay_test"
	const paymentID = "pay_token_identical"
	p := Payment{
		ID:              "pay_concurrent_replay",
		UserID:          "user_replay",
		ProviderOrderID: orderID,
		AmountMinor:     5000,
		Currency:        "INR",
		CreditsGranted:  500,
		Status:          PaymentStatusCreated,
	}
	if _, err := repo.CreatePayment(ctx, p); err != nil {
		t.Fatalf("failed to create payment: %v", err)
	}

	const workers = 20
	var startBarrier sync.WaitGroup
	startBarrier.Add(1)

	var doneBarrier sync.WaitGroup
	doneBarrier.Add(workers)

	var successCount int32

	for i := 0; i < workers; i++ {
		go func() {
			defer doneBarrier.Done()
			startBarrier.Wait()

			claimed, err := repo.ClaimPaymentOrderForSettlement(ctx, orderID, paymentID)
			if err == nil && claimed.Status == PaymentStatusProcessing && claimed.ProviderPaymentID == paymentID {
				atomic.AddInt32(&successCount, 1)
			}
		}()
	}

	startBarrier.Done()
	doneBarrier.Wait()

	if successCount != workers {
		t.Fatalf("expected all %d workers to succeed idempotently, got %d", workers, successCount)
	}
}

func TestRepository_ClaimTerminalOrders_Rejected(t *testing.T) {
	ctx := context.Background()
	repo := NewMemoryRepository()

	terminalStatuses := []PaymentStatus{PaymentStatusFailed, PaymentStatusExpired, PaymentStatusRefunded}

	for _, st := range terminalStatuses {
		orderID := fmt.Sprintf("order_term_%s", strings.ToLower(string(st)))
		p := Payment{
			UserID:          "user_term",
			ProviderOrderID: orderID,
			AmountMinor:     1000,
			Currency:        "INR",
			CreditsGranted:  100,
			Status:          st,
		}
		if _, err := repo.CreatePayment(ctx, p); err != nil {
			t.Fatalf("failed to create terminal payment for %s: %v", st, err)
		}

		_, err := repo.ClaimPaymentOrderForSettlement(ctx, orderID, "pay_terminal_attempt")
		if !errors.Is(err, ErrInvalidPaymentTransition) {
			t.Fatalf("expected ErrInvalidPaymentTransition claiming %s order, got %v", st, err)
		}
	}
}

func TestRepository_ClaimSucceededOrder_IdempotentAndConflicting(t *testing.T) {
	ctx := context.Background()
	repo := NewMemoryRepository()

	const orderID = "order_succeeded_claim_test"
	const originalPayID = "pay_settled_123"

	p := Payment{
		UserID:            "user_succ",
		ProviderOrderID:   orderID,
		ProviderPaymentID: originalPayID,
		AmountMinor:       1000,
		Currency:          "INR",
		CreditsGranted:    100,
		Status:            PaymentStatusSucceeded,
	}
	if _, err := repo.CreatePayment(ctx, p); err != nil {
		t.Fatalf("failed to create succeeded payment: %v", err)
	}

	// Identical replay succeeds
	replayed, err := repo.ClaimPaymentOrderForSettlement(ctx, orderID, originalPayID)
	if err != nil {
		t.Fatalf("identical replay failed: %v", err)
	}
	if replayed.ProviderPaymentID != originalPayID {
		t.Fatalf("expected replayed payment ID %s, got %s", originalPayID, replayed.ProviderPaymentID)
	}

	// Conflicting payment ID rejected
	_, err = repo.ClaimPaymentOrderForSettlement(ctx, orderID, "pay_conflicting_456")
	if !errors.Is(err, ErrDuplicatePayment) {
		t.Fatalf("expected ErrDuplicatePayment on conflicting claim for settled order, got %v", err)
	}
}

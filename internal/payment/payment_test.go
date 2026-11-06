package payment

import (
	"context"
	"encoding/json"
	"testing"

	"kodadev.in/koda/internal/billing"
)

func TestRazorpaySandboxOrderCreation(t *testing.T) {
	// Unconfigured -> Sandbox
	gw := NewRazorpayGateway("", "", "", nil)
	if !gw.IsSandbox() {
		t.Errorf("expected IsSandbox true when credentials unconfigured")
	}

	pkg, _ := billing.GetPackageByID("pkg_builder")
	resp, err := gw.CreateOrder(context.Background(), OrderRequest{
		UserID:  "user_test_1",
		Package: pkg,
		Receipt: "rcpt_100",
	})
	if err != nil {
		t.Fatalf("unexpected error creating sandbox order: %v", err)
	}

	if resp.AmountMinor != 49900 {
		t.Errorf("expected 49900, got %d", resp.AmountMinor)
	}
	if resp.CreditsGranted != 7000 {
		t.Errorf("expected 7000 credits (6000 + 1000 bonus), got %d", resp.CreditsGranted)
	}
	if !resp.IsSandbox {
		t.Errorf("expected IsSandbox flag true")
	}
}

func TestRazorpayWebhookSignatureVerification(t *testing.T) {
	secret := "test_webhook_secret_xyz123"
	gw := NewRazorpayGateway("rzp_test_key", "rzp_test_sec", secret, nil)

	payload := map[string]any{
		"event": "payment.captured",
		"payload": map[string]any{
			"payment": map[string]any{
				"entity": map[string]any{
					"id":       "pay_H1234567890",
					"order_id": "order_H0987654321",
					"amount":   49900,
					"currency": "INR",
					"status":   "captured",
				},
			},
		},
	}
	rawBytes, _ := json.Marshal(payload)

	// 1. Valid Signature
	validSig := ComputeWebhookSignature(rawBytes, secret)
	ev, err := gw.VerifyWebhook(rawBytes, validSig)
	if err != nil {
		t.Fatalf("expected valid signature to pass: %v", err)
	}
	if ev.ProviderPaymentID != "pay_H1234567890" {
		t.Errorf("expected payment ID pay_H1234567890, got %s", ev.ProviderPaymentID)
	}
	if ev.ProviderOrderID != "order_H0987654321" {
		t.Errorf("expected order ID order_H0987654321, got %s", ev.ProviderOrderID)
	}
	if ev.AmountMinor != 49900 {
		t.Errorf("expected amount 49900, got %d", ev.AmountMinor)
	}
	if ev.Status != billing.PaymentStatusCaptured {
		t.Errorf("expected captured status, got %v", ev.Status)
	}

	// 2. Tampered / Invalid Signature
	invalidSig := "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
	_, err = gw.VerifyWebhook(rawBytes, invalidSig)
	if err != ErrInvalidSignature {
		t.Errorf("expected ErrInvalidSignature on tampered signature, got %v", err)
	}

	// 3. Empty Signature
	_, err = gw.VerifyWebhook(rawBytes, "")
	if err != ErrInvalidSignature {
		t.Errorf("expected ErrInvalidSignature on empty signature, got %v", err)
	}
}

func TestRazorpayCheckoutCallbackSignature(t *testing.T) {
	keySecret := "sec_checkout_key_456"
	gw := NewRazorpayGateway("rzp_test_key", keySecret, "", nil)

	orderID := "order_test_abc"
	paymentID := "pay_test_xyz"

	// Correct signature: HMAC_SHA256(order_id + "|" + payment_id, keySecret)
	validSig := ComputeWebhookSignature([]byte(orderID+"|"+paymentID), keySecret)
	if !gw.VerifyPaymentSignature(orderID, paymentID, validSig) {
		t.Errorf("expected VerifyPaymentSignature to return true for valid signature")
	}

	// Tampered paymentID
	if gw.VerifyPaymentSignature(orderID, "pay_tampered", validSig) {
		t.Errorf("expected VerifyPaymentSignature to return false for tampered payment ID")
	}

	// Tampered signature
	if gw.VerifyPaymentSignature(orderID, paymentID, "invalid_sig") {
		t.Errorf("expected VerifyPaymentSignature to return false for invalid signature")
	}
}

func TestWebhookFailedPaymentEvent(t *testing.T) {
	secret := "secret_failure_test"
	gw := NewRazorpayGateway("rzp_key", "rzp_sec", secret, nil)

	payload := map[string]any{
		"event": "payment.failed",
		"payload": map[string]any{
			"payment": map[string]any{
				"entity": map[string]any{
					"id":       "pay_fail_001",
					"order_id": "order_fail_001",
					"amount":   9900,
					"currency": "INR",
					"status":   "failed",
				},
			},
		},
	}
	rawBytes, _ := json.Marshal(payload)
	validSig := ComputeWebhookSignature(rawBytes, secret)

	ev, err := gw.VerifyWebhook(rawBytes, validSig)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if ev.Status != billing.PaymentStatusFailed {
		t.Errorf("expected status failed, got %v", ev.Status)
	}
}

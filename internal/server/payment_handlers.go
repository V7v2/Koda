package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"

	"kodadev.in/koda/internal/billing"
	"kodadev.in/koda/internal/payment"
)

type CreatePaymentOrderRequest struct {
	PackageID   string `json:"packageId,omitempty"`
	AmountMinor int64  `json:"amountMinor,omitempty"`
	Currency    string `json:"currency,omitempty"`
	Provider    string `json:"provider,omitempty"`
}

type SimulatePaymentRequest struct {
	OrderID string `json:"orderId"`
	Status  string `json:"status"` // "success" or "failed"
}

func (s *Server) handleCreatePaymentOrder(w http.ResponseWriter, r *http.Request) {
	if s.paymentEngine == nil {
		writeError(w, http.StatusServiceUnavailable, "PAYMENTS_UNAVAILABLE", "Payment engine is not initialized")
		return
	}

	userID, err := s.resolveUserID(r)
	if err != nil || userID == "" {
		writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Valid session authentication is required to create payment orders")
		return
	}

	var req CreatePaymentOrderRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_REQUEST", "Malformed JSON request body")
		return
	}

	order, provResp, err := s.paymentEngine.CreatePaymentOrder(r.Context(), userID, req.PackageID, req.AmountMinor, req.Currency, req.Provider)
	if err != nil {
		if errors.Is(err, payment.ErrInvalidPackage) || errors.Is(err, payment.ErrInvalidPaymentAmount) || errors.Is(err, payment.ErrInvalidCurrency) {
			writeError(w, http.StatusBadRequest, "INVALID_PARAMETERS", err.Error())
			return
		}
		if errors.Is(err, payment.ErrSimulatedProviderDisabled) {
			writeError(w, http.StatusForbidden, "SIMULATION_DISABLED", err.Error())
			return
		}
		if errors.Is(err, payment.ErrProviderNotFound) || errors.Is(err, payment.ErrGatewayUnconfigured) {
			writeError(w, http.StatusBadGateway, "PROVIDER_UNAVAILABLE", err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, "PAYMENT_ORDER_ERROR", fmt.Sprintf("Failed to create payment order: %v", err))
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{
		"order":    order,
		"checkout": provResp,
	})
}

func (s *Server) handleGetPaymentOrder(w http.ResponseWriter, r *http.Request) {
	if s.paymentEngine == nil {
		writeError(w, http.StatusServiceUnavailable, "PAYMENTS_UNAVAILABLE", "Payment engine is not initialized")
		return
	}

	userID, err := s.resolveUserID(r)
	if err != nil || userID == "" {
		writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Valid session authentication is required to view payment orders")
		return
	}

	// Extract orderID from path: /api/v1/payments/orders/{id}
	p := strings.TrimPrefix(r.URL.Path, "/api/v1/payments/orders/")
	orderID := strings.TrimSpace(p)
	if orderID == "" {
		writeError(w, http.StatusBadRequest, "MISSING_ORDER_ID", "Payment order ID is required")
		return
	}

	order, err := s.paymentEngine.GetPaymentOrder(r.Context(), userID, orderID)
	if err != nil {
		if errors.Is(err, billing.ErrPaymentNotFound) {
			writeError(w, http.StatusNotFound, "ORDER_NOT_FOUND", "Payment order not found")
			return
		}
		if errors.Is(err, billing.ErrAmbiguousPaymentOrder) {
			writeError(w, http.StatusConflict, "AMBIGUOUS_ORDER", err.Error())
			return
		}
		if errors.Is(err, billing.ErrPaymentForbidden) {
			writeError(w, http.StatusForbidden, "FORBIDDEN", "You do not have access to this payment order")
			return
		}
		writeError(w, http.StatusInternalServerError, "PAYMENT_QUERY_ERROR", fmt.Sprintf("Failed to retrieve order: %v", err))
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"order": order,
	})
}

func (s *Server) handleSimulatePaymentComplete(w http.ResponseWriter, r *http.Request) {
	if s.paymentEngine == nil {
		writeError(w, http.StatusServiceUnavailable, "PAYMENTS_UNAVAILABLE", "Payment engine is not initialized")
		return
	}

	if !s.cfg.AllowSimulatedPayments() {
		writeError(w, http.StatusForbidden, "SIMULATION_DISABLED", "Simulated payments are disabled (requires explicit opt-in and non-production environment)")
		return
	}

	userID, err := s.resolveUserID(r)
	if err != nil || userID == "" {
		writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Valid session authentication is required to complete payments")
		return
	}

	var req SimulatePaymentRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_REQUEST", "Malformed JSON request body")
		return
	}

	if strings.TrimSpace(req.OrderID) == "" {
		writeError(w, http.StatusBadRequest, "MISSING_ORDER_ID", "orderId is required")
		return
	}

	isSuccess := strings.ToLower(strings.TrimSpace(req.Status)) != "failed"

	order, tx, err := s.paymentEngine.SimulatePaymentCompletion(r.Context(), userID, req.OrderID, isSuccess)
	if err != nil {
		if errors.Is(err, billing.ErrPaymentNotFound) {
			writeError(w, http.StatusNotFound, "ORDER_NOT_FOUND", "Payment order not found")
			return
		}
		if errors.Is(err, billing.ErrAmbiguousPaymentOrder) {
			writeError(w, http.StatusConflict, "AMBIGUOUS_ORDER", err.Error())
			return
		}
		if errors.Is(err, billing.ErrPaymentForbidden) {
			writeError(w, http.StatusForbidden, "FORBIDDEN", "You do not have access to this payment order")
			return
		}
		if errors.Is(err, billing.ErrDuplicatePayment) {
			writeError(w, http.StatusConflict, "DUPLICATE_PAYMENT", "Payment order was already processed with conflicting details")
			return
		}
		if errors.Is(err, billing.ErrInvalidPaymentTransition) {
			writeError(w, http.StatusConflict, "INVALID_STATE", "Payment order cannot transition to the requested state")
			return
		}
		writeError(w, http.StatusInternalServerError, "SIMULATION_ERROR", fmt.Sprintf("Simulation failed: %v", err))
		return
	}

	// Fetch current user wallet balance for response convenience
	var walletBal int64
	if s.walletService != nil {
		wObj, err := s.walletService.GetWallet(r.Context(), userID)
		if err == nil && wObj != nil {
			walletBal = wObj.AvailableBalance()
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"order":            order,
		"transaction":      tx,
		"availableBalance": walletBal,
	})
}

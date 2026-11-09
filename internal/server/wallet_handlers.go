package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"kodadev.in/koda/internal/billing"
	"kodadev.in/koda/internal/security"
)

type TopUpRequest struct {
	UserID           string         `json:"userId,omitempty"`
	Amount           int64          `json:"amount"`
	Currency         string         `json:"currency"`
	PaymentReference string         `json:"paymentReference"`
	Description      string         `json:"description"`
	Metadata         map[string]any `json:"metadata,omitempty"`
}

// isOperatorAuth returns true if the request contains valid operator-level authorization.
// Ordinary session tokens, standard user logins, and ambient cookies are strictly rejected.
func (s *Server) isOperatorAuth(r *http.Request) bool {
	if s.operatorToken == "" {
		return false
	}

	// 1. Check dedicated operator token header
	if candidate := strings.TrimSpace(r.Header.Get("X-Koda-Operator-Token")); candidate != "" {
		return security.ValidateSessionToken(s.operatorToken, candidate)
	}

	// 2. Check standard auth headers (strictly avoiding ambient cookies or query parameters)
	sessionHeader := strings.TrimSpace(r.Header.Get("X-Koda-Session-Token"))
	authHeader := strings.TrimSpace(r.Header.Get("Authorization"))

	var bearerToken string
	if authHeader != "" {
		if strings.HasPrefix(strings.ToLower(authHeader), "bearer ") {
			bearerToken = strings.TrimSpace(authHeader[7:])
		} else {
			return false
		}
	}

	// Reject if conflicting credentials are supplied
	if sessionHeader != "" && bearerToken != "" && sessionHeader != bearerToken {
		return false
	}

	if bearerToken != "" && security.ValidateSessionToken(s.operatorToken, bearerToken) {
		return true
	}

	if sessionHeader != "" && security.ValidateSessionToken(s.operatorToken, sessionHeader) {
		return true
	}

	return false
}

func (s *Server) handleGetWalletSummary(w http.ResponseWriter, r *http.Request) {
	if s.walletService == nil {
		writeError(w, http.StatusServiceUnavailable, "WALLET_UNAVAILABLE", "Wallet service is not initialized")
		return
	}

	userID, err := s.resolveUserID(r)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Valid session authentication is required to access wallet data")
		return
	}

	summary, err := s.walletService.GetWalletSummary(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "WALLET_ERROR", fmt.Sprintf("Failed to retrieve wallet: %v", err))
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"wallet": map[string]any{
			"id":               summary.Wallet.ID,
			"userId":           summary.Wallet.UserID,
			"balance":          summary.Wallet.Balance,
			"reservedBalance":  summary.Wallet.ReservedBalance,
			"availableBalance": summary.Wallet.AvailableBalance(),
			"currency":         summary.Wallet.Currency,
			"updatedAt":        summary.Wallet.UpdatedAt,
		},
		"recentTransactions": summary.RecentLedger,
		"recentUsage":        summary.RecentAIUsage,
	})
}

func (s *Server) handleTopUpWallet(w http.ResponseWriter, r *http.Request) {
	if s.walletService == nil {
		writeError(w, http.StatusServiceUnavailable, "WALLET_UNAVAILABLE", "Wallet service is not initialized")
		return
	}

	// 1. If caller attempts operator authorization on an unconfigured server, return 503
	if s.operatorToken == "" && strings.TrimSpace(r.Header.Get("X-Koda-Operator-Token")) != "" {
		writeError(w, http.StatusServiceUnavailable, "OPERATOR_AUTH_UNCONFIGURED", "Operator administration is not configured on this server instance (set KODA_OPERATOR_TOKEN or --operator-token)")
		return
	}

	userID, err := s.resolveUserID(r)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Valid session authentication is required to top up wallet")
		return
	}

	// 2. If operator token is unconfigured on this instance, direct topup cannot proceed
	if s.operatorToken == "" {
		writeError(w, http.StatusForbidden, "DIRECT_TOPUP_RESTRICTED", "Direct wallet credit top-up via API is restricted to authorized operators")
		return
	}

	// 3. Direct wallet top-up via public API is forbidden; restricted to authorized operators
	if !s.isOperatorAuth(r) {
		if s.store != nil {
			s.store.RecordAudit("security_guard", "wallet.topup_forbidden", r.URL.Path,
				fmt.Sprintf("Direct credit top-up rejected for non-operator user %s", userID))
		}
		writeError(w, http.StatusForbidden, "DIRECT_TOPUP_RESTRICTED", "Direct wallet credit top-up via API is restricted to authorized operators")
		return
	}

	var req TopUpRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_REQUEST", "Failed to parse top-up request body")
		return
	}

	if req.Amount <= 0 {
		writeError(w, http.StatusBadRequest, "INVALID_AMOUNT", "Credit amount must be strictly greater than zero")
		return
	}

	refID := req.PaymentReference
	if refID == "" {
		refID = fmt.Sprintf("admin_grant_%d", time.Now().UnixNano())
	}
	desc := req.Description
	if desc == "" {
		desc = fmt.Sprintf("Operator credit grant (%d credits)", req.Amount)
	}

	meta := req.Metadata
	if meta == nil {
		meta = make(map[string]any)
	}
	if req.Currency != "" {
		meta["currency"] = req.Currency
	} else {
		meta["currency"] = "CREDITS"
	}
	meta["grantedBy"] = "operator_admin"

	targetUserID := strings.TrimSpace(req.UserID)
	if targetUserID == "" {
		targetUserID = userID
	}

	tx, err := s.walletService.TopUp(r.Context(), targetUserID, req.Amount, refID, desc, meta)
	if err != nil {
		if errors.Is(err, billing.ErrDuplicateReferenceConflict) {
			writeError(w, http.StatusConflict, "DUPLICATE_REFERENCE_CONFLICT", err.Error())
			return
		}
		if errors.Is(err, billing.ErrBalanceOverflow) {
			writeError(w, http.StatusBadRequest, "BALANCE_OVERFLOW", err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, "TOPUP_FAILED", fmt.Sprintf("Failed to top-up wallet: %v", err))
		return
	}

	if s.store != nil {
		s.store.RecordAudit("operator", "wallet.credit_granted", refID,
			fmt.Sprintf("Operator granted %d credits to %s (ref: %s)", req.Amount, targetUserID, refID))
	}

	wallet, _ := s.walletService.GetWallet(r.Context(), targetUserID)
	writeJSON(w, http.StatusOK, map[string]any{
		"success":     true,
		"transaction": tx,
		"wallet": map[string]any{
			"id":               wallet.ID,
			"userId":           wallet.UserID,
			"balance":          wallet.Balance,
			"reservedBalance":  wallet.ReservedBalance,
			"availableBalance": wallet.AvailableBalance(),
			"currency":         wallet.Currency,
		},
	})
}

func (s *Server) handleListWalletTransactions(w http.ResponseWriter, r *http.Request) {
	if s.walletService == nil {
		writeError(w, http.StatusServiceUnavailable, "WALLET_UNAVAILABLE", "Wallet service is not initialized")
		return
	}

	userID, err := s.resolveUserID(r)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Valid session authentication is required to view wallet transactions")
		return
	}

	txs, err := s.walletService.ListTransactions(r.Context(), userID, 100)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "TRANSACTION_LIST_FAILED", fmt.Sprintf("Failed to list transactions: %v", err))
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"userId":       userID,
		"transactions": txs,
	})
}

func (s *Server) handleGetWalletUsage(w http.ResponseWriter, r *http.Request) {
	if s.walletService == nil {
		writeError(w, http.StatusServiceUnavailable, "WALLET_UNAVAILABLE", "Wallet service is not initialized")
		return
	}

	userID, err := s.resolveUserID(r)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Valid session authentication is required to view usage")
		return
	}

	usages, err := s.walletService.ListAIUsage(r.Context(), userID, 500)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "USAGE_LIST_FAILED", fmt.Sprintf("Failed to list usage: %v", err))
		return
	}

	type providerAgg struct {
		provider     string
		displayName  string
		creditsUsed  int64
		requestCount int
		inputTokens  int64
		outputTokens int64
		totalTokens  int64
	}

	type modelAgg struct {
		model        string
		provider     string
		creditsUsed  int64
		requestCount int
		totalTokens  int64
	}

	provMap := make(map[string]*providerAgg)
	modMap := make(map[string]*modelAgg)
	var totalCredits int64

	getDisplayName := func(p string) string {
		switch strings.ToLower(p) {
		case "openai", "chatgpt":
			return "OpenAI"
		case "anthropic", "claude":
			return "Anthropic"
		case "gemini", "google":
			return "Google"
		case "perplexity":
			return "Perplexity AI"
		case "deepseek":
			return "DeepSeek"
		case "sandbox", "koda-sandbox":
			return "Koda Sandbox"
		default:
			if len(p) > 0 {
				return strings.ToUpper(p[:1]) + p[1:]
			}
			return p
		}
	}

	canonicalProv := func(p string) string {
		lp := strings.ToLower(p)
		if lp == "chatgpt" {
			return "openai"
		}
		if lp == "claude" {
			return "anthropic"
		}
		return lp
	}

	for _, u := range usages {
		totalCredits += u.CreditsCharged
		cProv := canonicalProv(u.Provider)
		pAgg, exists := provMap[cProv]
		if !exists {
			pAgg = &providerAgg{
				provider:    cProv,
				displayName: getDisplayName(cProv),
			}
			provMap[cProv] = pAgg
		}
		pAgg.creditsUsed += u.CreditsCharged
		pAgg.requestCount++
		pAgg.inputTokens += u.InputTokens
		pAgg.outputTokens += u.OutputTokens
		pAgg.totalTokens += u.TotalTokens

		modKey := fmt.Sprintf("%s/%s", u.Provider, u.Model)
		mAgg, mExists := modMap[modKey]
		if !mExists {
			mAgg = &modelAgg{
				model:    u.Model,
				provider: u.Provider,
			}
			modMap[modKey] = mAgg
		}
		mAgg.creditsUsed += u.CreditsCharged
		mAgg.requestCount++
		mAgg.totalTokens += u.TotalTokens
	}

	standardProviders := []string{"openai", "anthropic", "gemini", "perplexity", "deepseek"}
	var byProvider []map[string]any
	seenProv := make(map[string]bool)

	for _, sp := range standardProviders {
		agg, ok := provMap[sp]
		if ok {
			byProvider = append(byProvider, map[string]any{
				"provider":     agg.provider,
				"displayName":  agg.displayName,
				"creditsUsed":  agg.creditsUsed,
				"requestCount": agg.requestCount,
				"inputTokens":  agg.inputTokens,
				"outputTokens": agg.outputTokens,
				"totalTokens":  agg.totalTokens,
			})
		} else {
			byProvider = append(byProvider, map[string]any{
				"provider":     sp,
				"displayName":  getDisplayName(sp),
				"creditsUsed":  int64(0),
				"requestCount": 0,
				"inputTokens":  int64(0),
				"outputTokens": int64(0),
				"totalTokens":  int64(0),
			})
		}
		seenProv[sp] = true
	}

	for k, agg := range provMap {
		if !seenProv[k] {
			byProvider = append(byProvider, map[string]any{
				"provider":     agg.provider,
				"displayName":  agg.displayName,
				"creditsUsed":  agg.creditsUsed,
				"requestCount": agg.requestCount,
				"inputTokens":  agg.inputTokens,
				"outputTokens": agg.outputTokens,
				"totalTokens":  agg.totalTokens,
			})
		}
	}

	var byModel []map[string]any
	for _, m := range modMap {
		byModel = append(byModel, map[string]any{
			"model":        m.model,
			"provider":     m.provider,
			"creditsUsed":  m.creditsUsed,
			"requestCount": m.requestCount,
			"totalTokens":  m.totalTokens,
		})
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"userId":               userID,
		"totalCreditsConsumed": totalCredits,
		"totalRequests":        len(usages),
		"byProvider":           byProvider,
		"byModel":              byModel,
		"recentRequests":       usages,
	})
}

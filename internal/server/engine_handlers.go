package server

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"kodadev.in/koda/internal/billing"
	"kodadev.in/koda/internal/domain"
	"kodadev.in/koda/internal/engine"
)

// handleCreateEngineTask handles POST /api/engine/tasks
func (s *Server) handleCreateEngineTask(w http.ResponseWriter, r *http.Request) {
	userID, err := s.resolveUserID(r)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
		return
	}

	var body struct {
		Goal     string               `json:"goal"`
		Mode     engine.OperatingMode `json:"mode"`
		Provider string               `json:"provider"`
		Model    string               `json:"model"`
	}

	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_REQUEST", "Invalid JSON payload")
		return
	}

	if strings.TrimSpace(body.Goal) == "" {
		writeError(w, http.StatusBadRequest, "EMPTY_GOAL", "Goal cannot be empty")
		return
	}

	task, err := s.engine.CreateTask(r.Context(), userID, body.Goal, body.Mode, body.Provider, body.Model)
	if err != nil {
		if errors.Is(err, engine.ErrManualProviderUnavailable) || errors.Is(err, engine.ErrManualModelNotFound) || errors.Is(err, engine.ErrManualSelectionRequired) {
			writeError(w, http.StatusServiceUnavailable, "MANUAL_PROVIDER_UNAVAILABLE", err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, "TASK_PLANNING_FAILED", err.Error())
		return
	}

	// Kick off execution in background
	go func() {
		bgCtx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
		defer cancel()
		_ = s.engine.LaunchTask(bgCtx, task.ID, nil)
	}()

	writeJSON(w, http.StatusCreated, map[string]any{
		"task":    task,
		"message": "Autonomous task created and execution launched.",
	})
}

// handleListEngineTasks handles GET /api/engine/tasks
func (s *Server) handleListEngineTasks(w http.ResponseWriter, r *http.Request) {
	userID, err := s.resolveUserID(r)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
		return
	}

	tasks := s.engine.ListTasks(userID)
	writeJSON(w, http.StatusOK, map[string]any{
		"tasks": tasks,
		"count": len(tasks),
	})
}

// handleGetEngineTask handles GET /api/engine/tasks/{id}
func (s *Server) handleGetEngineTask(w http.ResponseWriter, r *http.Request) {
	userID, err := s.resolveUserID(r)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
		return
	}

	taskID := r.PathValue("id")
	task, err := s.engine.GetTask(taskID)
	if err != nil || (task.UserID != "" && task.UserID != userID) {
		writeError(w, http.StatusNotFound, "TASK_NOT_FOUND", "Task not found")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"task": task,
	})
}

// handleCancelEngineTask handles POST /api/engine/tasks/{id}/cancel
func (s *Server) handleCancelEngineTask(w http.ResponseWriter, r *http.Request) {
	userID, err := s.resolveUserID(r)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
		return
	}

	taskID := r.PathValue("id")
	task, err := s.engine.GetTask(taskID)
	if err != nil || (task.UserID != "" && task.UserID != userID) {
		writeError(w, http.StatusNotFound, "TASK_NOT_FOUND", "Task not found")
		return
	}

	if err := s.engine.CancelTask(taskID); err != nil {
		writeError(w, http.StatusBadRequest, "CANCEL_FAILED", err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"status":  "cancelled",
		"message": "Task cancelled successfully",
	})
}

// handleApproveEngineTask handles POST /api/engine/tasks/{id}/approve
func (s *Server) handleApproveEngineTask(w http.ResponseWriter, r *http.Request) {
	userID, err := s.resolveUserID(r)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
		return
	}

	taskID := r.PathValue("id")
	task, err := s.engine.GetTask(taskID)
	if err != nil || (task.UserID != "" && task.UserID != userID) {
		writeError(w, http.StatusNotFound, "TASK_NOT_FOUND", "Task not found")
		return
	}

	var body struct {
		ApprovalID string `json:"approvalId"`
		Approved   bool   `json:"approved"`
	}

	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_REQUEST", "Invalid approval payload")
		return
	}

	if err := s.engine.ApproveAction(r.Context(), taskID, body.ApprovalID, userID, body.Approved); err != nil {
		if errors.Is(err, engine.ErrApprovalUnauthorized) {
			writeError(w, http.StatusForbidden, "UNAUTHORIZED_APPROVAL", err.Error())
			return
		}
		if errors.Is(err, engine.ErrApprovalExpired) || errors.Is(err, engine.ErrApprovalNotFound) {
			writeError(w, http.StatusBadRequest, "APPROVAL_INVALID", err.Error())
			return
		}
		writeError(w, http.StatusBadRequest, "APPROVAL_FAILED", err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"status":   "resolved",
		"approved": body.Approved,
	})
}

// handleStreamEngineTaskEvents handles GET /api/engine/tasks/{id}/events
func (s *Server) handleStreamEngineTaskEvents(w http.ResponseWriter, r *http.Request) {
	userID, err := s.resolveUserID(r)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
		return
	}

	taskID := r.PathValue("id")
	task, err := s.engine.GetTask(taskID)
	if err != nil || (task.UserID != "" && task.UserID != userID) {
		writeError(w, http.StatusNotFound, "TASK_NOT_FOUND", "Task not found")
		return
	}

	flusher, ok := w.(http.Flusher)
	if !ok {
		writeError(w, http.StatusInternalServerError, "STREAMING_UNSUPPORTED", "HTTP response flusher required")
		return
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.WriteHeader(http.StatusOK)
	flusher.Flush()

	// Initial snapshot event
	initData, _ := json.Marshal(map[string]any{
		"type":    "task.snapshot",
		"task":    task,
		"message": fmt.Sprintf("Current status: %s", task.Status),
	})
	fmt.Fprintf(w, "event: task.snapshot\ndata: %s\n\n", initData)
	flusher.Flush()

	// Subscribe to live events
	eventCh, cleanup := s.engine.SubscribeTaskEvents(taskID)
	defer cleanup()

	ctx := r.Context()
	for {
		select {
		case <-ctx.Done():
			return
		case evt, ok := <-eventCh:
			if !ok {
				return
			}
			data, err := json.Marshal(evt)
			if err != nil {
				continue
			}
			fmt.Fprintf(w, "event: %s\ndata: %s\n\n", evt.Type, data)
			flusher.Flush()

			if evt.Type == "task.completed" || evt.Type == "task.failed" || evt.Type == "task.cancelled" {
				return
			}
		}
	}
}

// handleGetEngineModels handles GET /api/engine/models
func (s *Server) handleGetEngineModels(w http.ResponseWriter, r *http.Request) {
	models := s.engine.Capabilities().ListModels()
	writeJSON(w, http.StatusOK, map[string]any{
		"models": models,
		"count":  len(models),
	})
}

// handleGetEngineCapabilities handles GET /api/engine/capabilities
func (s *Server) handleGetEngineCapabilities(w http.ResponseWriter, r *http.Request) {
	caps := s.engine.Capabilities()
	writeJSON(w, http.StatusOK, map[string]any{
		"models": caps.ListModels(),
		"tools":  s.engine.Tools().ListTools(),
	})
}

// handleGetEngineSettings handles GET /api/engine/settings
func (s *Server) handleGetEngineSettings(w http.ResponseWriter, r *http.Request) {
	settings := s.engine.GetSettings()
	writeJSON(w, http.StatusOK, map[string]any{
		"settings": settings,
	})
}

// handleUpdateEngineSettings handles PUT /api/engine/settings
func (s *Server) handleUpdateEngineSettings(w http.ResponseWriter, r *http.Request) {
	var body engine.EngineSettings
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_SETTINGS", "Invalid settings JSON")
		return
	}
	s.engine.UpdateSettings(body)
	writeJSON(w, http.StatusOK, map[string]any{
		"settings": s.engine.GetSettings(),
		"status":   "updated",
	})
}

// handlePairCompanion handles POST /api/engine/companion/pair
func (s *Server) handlePairCompanion(w http.ResponseWriter, r *http.Request) {
	var body struct {
		DeviceName      string `json:"deviceName"`
		AuthorizedPorts []int  `json:"authorizedPorts"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.DeviceName == "" {
		writeError(w, http.StatusBadRequest, "INVALID_REQUEST", "Missing deviceName")
		return
	}
	if len(body.AuthorizedPorts) == 0 {
		body.AuthorizedPorts = []int{3000, 5173, 8080}
	}

	token, err := s.engine.Browser().GeneratePairingToken(body.DeviceName, body.AuthorizedPorts)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "PAIRING_FAILED", err.Error())
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{
		"pairingToken":    token,
		"deviceName":      body.DeviceName,
		"authorizedPorts": body.AuthorizedPorts,
		"expiresIn":       "15m",
	})
}

// handleConnectCompanion handles POST /api/engine/companion/connect
func (s *Server) handleConnectCompanion(w http.ResponseWriter, r *http.Request) {
	var body struct {
		PairingToken string `json:"pairingToken"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.PairingToken == "" {
		writeError(w, http.StatusBadRequest, "INVALID_TOKEN", "Missing pairing token")
		return
	}

	session, err := s.engine.Browser().CompletePairing(body.PairingToken)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "PAIRING_REJECTED", err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"session": session,
		"status":  "connected",
	})
}

func generateServerID(prefix string) string {
	b := make([]byte, 8)
	_, _ = rand.Read(b)
	return fmt.Sprintf("%s_%s", prefix, hex.EncodeToString(b))
}

// handleUnifiedChat handles POST /api/chat with end-to-end authenticated wallet billing,
// conversation ownership validation, request idempotency, and crash-safe attempt settlement.
func (s *Server) handleUnifiedChat(w http.ResponseWriter, r *http.Request) {
	// 1. Authenticate the incoming request & resolve user identity
	userID, err := s.resolveUserID(r)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
		return
	}

	var body struct {
		Prompt         string               `json:"prompt"`
		ConversationID string               `json:"conversationId"`
		Mode           engine.OperatingMode `json:"mode"`
		Provider       string               `json:"provider"`
		Model          string               `json:"model"`
		RequestID      string               `json:"requestId"`
		IdempotencyKey string               `json:"idempotencyKey"`
	}

	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid JSON request")
		return
	}

	if strings.TrimSpace(body.Prompt) == "" {
		writeError(w, http.StatusBadRequest, "EMPTY_PROMPT", "Prompt cannot be empty")
		return
	}

	// 2. Validate the conversation ID
	convID := strings.TrimSpace(body.ConversationID)
	if convID == "" {
		writeError(w, http.StatusBadRequest, "INVALID_CONVERSATION_ID", "conversationId is required")
		return
	}

	// 3. Verify conversation existence and ownership
	conv, err := s.store.GetConversation(convID)
	if err != nil {
		writeError(w, http.StatusNotFound, "CONVERSATION_NOT_FOUND", "conversation not found")
		return
	}

	// 4. Reject unauthorized access and ownerless legacy conversations by default
	if conv.UserID == "" {
		writeError(w, http.StatusForbidden, "CONVERSATION_ACCESS_DENIED", "conversation has no assigned owner: ownerless legacy conversation access is forbidden")
		return
	}
	if conv.UserID != userID {
		writeError(w, http.StatusForbidden, "CONVERSATION_ACCESS_DENIED", "unauthorized access to conversation")
		return
	}

	// 5. Validate request idempotency
	requestID := strings.TrimSpace(body.RequestID)
	if requestID == "" {
		requestID = strings.TrimSpace(body.IdempotencyKey)
	}
	if requestID == "" {
		requestID = strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	}
	if requestID == "" {
		requestID = strings.TrimSpace(r.Header.Get("X-Request-ID"))
	}
	if requestID == "" {
		requestID = generateServerID("req")
	}

	attemptID := fmt.Sprintf("att_%s", requestID)

	reqHash := sha256.Sum256([]byte(fmt.Sprintf("%s|%s|%s|%s", convID, body.Prompt, body.Provider, body.Model)))
	if val, ok := s.idempotencyRequests.Load(attemptID); ok {
		prevHash := val.([32]byte)
		if prevHash != reqHash {
			writeError(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT", "idempotency key reused with conflicting request parameters")
			return
		}
	} else {
		s.idempotencyRequests.Store(attemptID, reqHash)
	}

	// Check if attempt already exists for this deterministic requestID
	if s.attemptTracker != nil {
		existingAtt, getErr := s.attemptTracker.GetAttempt(r.Context(), attemptID)
		if getErr == nil && existingAtt != nil {
			if existingAtt.UserID != userID {
				writeError(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT", "request ID belongs to a different user")
				return
			}
			if existingAtt.Status == billing.AttemptStatusSettled {
				// Idempotent replay: already successfully settled without double charging
				writeJSON(w, http.StatusOK, map[string]any{
					"status":    "IDEMPOTENT_REPLAY",
					"attemptId": existingAtt.ID,
					"provider":  existingAtt.Provider,
					"model":     existingAtt.Model,
					"credits":   existingAtt.ActualCredits,
				})
				return
			}
			if existingAtt.Status == billing.AttemptStatusAttemptSubmitted || existingAtt.Status == billing.AttemptStatusSettlement {
				writeError(w, http.StatusConflict, "REQUEST_IN_FLIGHT", "request with this ID is currently in flight")
				return
			}
			if existingAtt.Status == billing.AttemptStatusReconciliationRequired || existingAtt.Status == billing.AttemptStatusOutcomeUnknown {
				writeError(w, http.StatusConflict, "RECONCILIATION_PENDING", "previous attempt with this ID requires reconciliation")
				return
			}
		}
	}

	// 6. Model selection
	providerReq := strings.TrimSpace(body.Provider)
	modelReq := strings.TrimSpace(body.Model)
	if providerReq == "" && conv.ProviderID != "" {
		providerReq = conv.ProviderID
		modelReq = conv.ModelID
	}

	mode := body.Mode
	if mode == "" {
		if providerReq != "" && modelReq != "" {
			mode = engine.ModeManual
		} else {
			mode = s.engine.GetSettings().DefaultMode
		}
	}
	intent, comp := s.engine.Router().AnalyzeIntent(body.Prompt, len(conv.Messages))
	decision, err := s.engine.Router().SelectModel(r.Context(), intent, comp, mode, providerReq, modelReq)
	if err != nil {
		if errors.Is(err, engine.ErrManualProviderUnavailable) || errors.Is(err, engine.ErrManualModelNotFound) || errors.Is(err, engine.ErrManualSelectionRequired) {
			writeError(w, http.StatusServiceUnavailable, "MANUAL_PROVIDER_UNAVAILABLE", err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, "MODEL_SELECTION_FAILED", err.Error())
		return
	}

	targetProvider := decision.SelectedProvider
	targetModel := decision.SelectedModel

	// 7. Calculate maximum required reservation using existing pricing model
	promptTokens := int64(domain.EstimateTokens(body.Prompt))
	for _, m := range conv.Messages {
		promptTokens += int64(domain.EstimateTokens(m.Content))
	}

	var maxReservation int64
	if s.walletService != nil && s.walletService.Pricing() != nil {
		maxReservation = s.walletService.Pricing().CalculateMaxReservation(targetProvider, targetModel, promptTokens)
	}

	// 7b. Pre-dispatch affordability validation: ensure user wallet can safely cover reservation
	if s.walletService != nil && maxReservation > 0 {
		if wObj, wErr := s.walletService.GetWallet(r.Context(), userID); wErr == nil && wObj != nil {
			avail := wObj.AvailableBalance()
			if avail < maxReservation {
				// In Auto mode, try to find an alternative healthy model that is affordable within available balance
				if mode != engine.ModeManual && s.engine != nil {
					for _, altCandidate := range s.engine.Capabilities().ListModels() {
						if altCandidate.Available && s.engine.Capabilities().IsProviderHealthy(altCandidate.ProviderID) {
							altCost := s.walletService.Pricing().CalculateMaxReservation(altCandidate.ProviderID, altCandidate.ModelID, promptTokens)
							if altCost <= avail && altCost > 0 {
								targetProvider = altCandidate.ProviderID
								targetModel = altCandidate.ModelID
								maxReservation = altCost
								decision.SelectedProvider = targetProvider
								decision.SelectedModel = targetModel
								decision.Reason = "Auto-fallback to cost-effective model supported by available credit balance."
								break
							}
						}
					}
				}
				// If still exceeds available balance, reject before attempting any provider dispatch
				if avail < maxReservation {
					writeError(w, http.StatusPaymentRequired, "INSUFFICIENT_BALANCE", "You're running low on Koda credits. Your current balance isn't sufficient for this request. Add credits to continue.")
					return
				}
			}
		}
	}

	// 8. Reserve credits before provider dispatch & create durable provider attempt
	var att *billing.ProviderAttempt
	if s.attemptTracker != nil {
		var resErr error
		att, resErr = s.attemptTracker.CreateAndReserveWithID(r.Context(), attemptID, userID, requestID, targetProvider, targetModel, promptTokens, maxReservation)
		if resErr != nil {
			if errors.Is(resErr, billing.ErrInsufficientBalance) {
				writeError(w, http.StatusPaymentRequired, "INSUFFICIENT_BALANCE", fmt.Sprintf("insufficient credits: required reservation of %d credits exceeds available balance", maxReservation))
				return
			}
			if errors.Is(resErr, billing.ErrDuplicateReferenceConflict) || errors.Is(resErr, billing.ErrDuplicateAttempt) {
				writeError(w, http.StatusConflict, "IDEMPOTENCY_CONFLICT", resErr.Error())
				return
			}
			writeError(w, http.StatusInternalServerError, "RESERVATION_FAILED", fmt.Sprintf("failed to reserve credits: %v", resErr))
			return
		}

		// 9. Mark the attempt as submitted at the dispatch boundary
		if _, subErr := s.attemptTracker.MarkSubmitted(r.Context(), att.ID, ""); subErr != nil {
			_ = s.attemptTracker.RecordKnownNonDispatch(r.Context(), att.ID, "Failed to transition to ATTEMPT_SUBMITTED before dispatch")
			writeError(w, http.StatusInternalServerError, "DISPATCH_FAILED", subErr.Error())
			return
		}
	}

	isSSE := strings.Contains(r.Header.Get("Accept"), "text/event-stream")
	var flusher http.Flusher
	if isSSE {
		var ok bool
		flusher, ok = w.(http.Flusher)
		if !ok {
			if att != nil && s.attemptTracker != nil {
				_ = s.attemptTracker.RecordKnownNonDispatch(r.Context(), att.ID, "Flusher unavailable for requested SSE stream")
			}
			writeError(w, http.StatusInternalServerError, "STREAMING_UNSUPPORTED", "Flusher required for SSE")
			return
		}

		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("Connection", "keep-alive")
		w.WriteHeader(http.StatusOK)
		flusher.Flush()
	}

	var onDelta func(chunk string) error
	if isSSE {
		onDelta = func(chunk string) error {
			data, _ := json.Marshal(map[string]string{"delta": chunk})
			_, writeErr := fmt.Fprintf(w, "data: %s\n\n", data)
			if writeErr != nil {
				return writeErr
			}
			flusher.Flush()
			return nil
		}
	}

	// 10. Execute provider request
	execDecision, resp, execErr := s.engine.ExecuteChatTurn(r.Context(), body.Prompt, conv.Messages, engine.ModeManual, targetProvider, targetModel, onDelta)
	if execErr != nil {
		if att != nil && s.attemptTracker != nil {
			// Invariant: once submitted, never release reservation as non-dispatch!
			// Mark outcome unknown; funds remain safely held.
			_, _ = s.attemptTracker.RecordOutcomeUnknown(context.Background(), att.ID, fmt.Sprintf("Turn execution failed post-dispatch: %v", execErr))
		}
		if isSSE {
			errData, _ := json.Marshal(map[string]string{"error": execErr.Error()})
			fmt.Fprintf(w, "event: error\ndata: %s\n\n", errData)
			flusher.Flush()
		} else {
			writeError(w, http.StatusInternalServerError, "CHAT_TURN_FAILED", execErr.Error())
		}
		return
	}

	// 11. Handle usage authority, sandbox fallback, and settlement
	if att != nil && s.attemptTracker != nil {
		ctxBg := context.Background() // Detached context guarantees settlement completion even on client disconnect
		if targetProvider != "koda-sandbox" && targetProvider != "sandbox" && resp.Simulated {
			// Real provider failed and fell back to Sandbox!
			// Invariant: preserve real provider's financial uncertainty; do not turn into free request!
			_, _ = s.attemptTracker.RecordOutcomeUnknown(ctxBg, att.ID, "Fallback to sandbox occurred after real provider dispatch failure: financial uncertainty preserved")
		} else if resp.Simulated && (targetProvider == "koda-sandbox" || targetProvider == "sandbox") {
			// True sandbox execution: 0 credits
			_, _ = s.attemptTracker.RecordCompletion(ctxBg, att.ID, 0, 0, 0, 0, resp.Content)
			_, _ = s.attemptTracker.SettleAttempt(ctxBg, att.ID, 0, fmt.Sprintf("settle_%s", att.ID), "Sandbox chat execution")
		} else {
			// Real provider execution
			if resp.Usage.Reconciled {
				// Estimated usage: must NOT automatically settle customer charge!
				_, _ = s.attemptTracker.RecordCompletion(ctxBg, att.ID, resp.Usage.InputTokens, resp.Usage.OutputTokens, resp.Usage.TotalTokens, resp.Usage.CachedTokens, resp.Content)
				recStatus := "ESTIMATED_USAGE_PENDING_AUDIT"
				recNote := "Turn completed with estimated tokens: pending reconciliation audit"
				_, _ = s.billingRepo.UpdateAttemptStatus(ctxBg, att.ID, billing.AttemptStatusCompleted, billing.AttemptStatusReconciliationRequired, billing.AttemptUpdate{
					ReconciliationStatus: &recStatus,
					ReconciliationNote:   &recNote,
				})
			} else if resp.Usage.TotalTokens <= 0 {
				// Missing usage: must never become zero-cost!
				_, _ = s.attemptTracker.RecordCompletion(ctxBg, att.ID, 0, 0, 0, 0, "")
				recStatus := "RECONCILIATION_REQUIRED"
				recNote := "Missing provider token usage: pending reconciliation"
				_, _ = s.billingRepo.UpdateAttemptStatus(ctxBg, att.ID, billing.AttemptStatusCompleted, billing.AttemptStatusReconciliationRequired, billing.AttemptUpdate{
					ReconciliationStatus: &recStatus,
					ReconciliationNote:   &recNote,
				})
			} else {
				// Verified provider-reported usage: authoritative settlement
				_, _ = s.attemptTracker.RecordCompletion(ctxBg, att.ID, resp.Usage.InputTokens, resp.Usage.OutputTokens, resp.Usage.TotalTokens, resp.Usage.CachedTokens, resp.Content)
				actualCharge, _ := s.walletService.Pricing().CalculateActualCharge(targetProvider, targetModel, resp.Usage.InputTokens, resp.Usage.OutputTokens, resp.Usage.CachedTokens)
				_, _ = s.attemptTracker.SettleAttempt(ctxBg, att.ID, actualCharge, fmt.Sprintf("settle_%s", att.ID), fmt.Sprintf("Chat turn in %s", convID))
			}
		}
	}

	// 12. Persist turn in conversation history
	now := time.Now().UTC()
	userMsg := domain.Message{
		ID:             generateServerID("msg"),
		ConversationID: convID,
		Role:           domain.RoleUser,
		Content:        body.Prompt,
		CreatedAt:      now,
	}
	asstMsg := domain.Message{
		ID:             generateServerID("msg"),
		ConversationID: convID,
		Role:           domain.RoleAssistant,
		Content:        resp.Content,
		ProviderID:     resp.ProviderID,
		ModelID:        resp.ModelID,
		Simulated:      resp.Simulated,
		LatencyMs:      resp.DurationMs,
		CreatedAt:      resp.CompletedAt,
	}
	_, _ = s.store.AppendMessage(convID, userMsg)
	_, _ = s.store.AppendMessage(convID, asstMsg)

	// Auto-title conversation on first user prompt if using default title
	var newTitle string
	if len(conv.Messages) <= 1 && (conv.Title == "" || conv.Title == "New Workspace Session" || conv.Title == "Workspace Session" || conv.Title == "New Workspace Thread" || conv.Title == "New Thread" || strings.HasPrefix(conv.Title, "Untitled")) {
		newTitle = generateConversationTitle(body.Prompt)
		if newTitle != "" {
			_, _ = s.store.UpdateConversation(conv.ID, newTitle, "", "")
		}
	}

	// 13. Return response
	if isSSE {
		metaData, _ := json.Marshal(map[string]any{
			"decision":  execDecision,
			"usage":     resp.Usage,
			"model":     resp.ModelID,
			"provider":  resp.ProviderID,
			"attemptId": attemptID,
			"conversationTitle": newTitle,
		})
		fmt.Fprintf(w, "event: done\ndata: %s\n\n", metaData)
		flusher.Flush()
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"decision":  execDecision,
		"response":  resp.Content,
		"provider":  resp.ProviderID,
		"model":     resp.ModelID,
		"usage":     resp.Usage,
		"attemptId": attemptID,
		"conversationTitle": newTitle,
	})
}

func generateConversationTitle(prompt string) string {
	clean := strings.TrimSpace(prompt)
	if clean == "" {
		return "Workspace Session"
	}
	low := strings.ToLower(clean)
	prefixes := []string{
		"can you please help me with ",
		"can you help me with ",
		"can you please help me ",
		"can you help me ",
		"help me design a ",
		"help me design ",
		"help me build a ",
		"help me build ",
		"help me write a ",
		"help me write ",
		"help me with ",
		"please help me with ",
		"please help me ",
		"please write a ",
		"please design a ",
		"please build a ",
		"how do i design a ",
		"how do i build a ",
		"how do i implement a ",
		"how do i implement ",
		"how do i use ",
		"how do i ",
		"how to design a ",
		"how to build a ",
		"how to implement a ",
		"how to implement ",
		"how to ",
		"what is the best way to ",
		"what is the difference between ",
		"what is ",
		"tell me about ",
		"write a ",
		"write an ",
		"create a ",
		"create an ",
		"design a ",
		"design an ",
		"build a ",
		"build an ",
		"implement a ",
		"implement an ",
		"explain how to ",
		"explain ",
	}
	for _, p := range prefixes {
		if strings.HasPrefix(low, p) {
			clean = strings.TrimSpace(clean[len(p):])
			low = strings.ToLower(clean)
			break
		}
	}

	clean = strings.TrimRight(clean, "?!.:;,")
	words := strings.Fields(clean)
	if len(words) == 0 {
		return "Workspace Session"
	}
	if len(words) > 6 {
		words = words[:6]
	}

	smallWords := map[string]bool{
		"a": true, "an": true, "and": true, "as": true, "at": true, "but": true,
		"by": true, "for": true, "in": true, "nor": true, "of": true, "on": true,
		"or": true, "so": true, "the": true, "to": true, "up": true, "yet": true,
		"with": true,
	}

	for i, w := range words {
		lw := strings.ToLower(w)
		if i > 0 && smallWords[lw] {
			words[i] = lw
		} else if len(w) > 0 {
			words[i] = strings.ToUpper(w[:1]) + w[1:]
		}
	}

	res := strings.Join(words, " ")
	if len(res) > 42 {
		res = res[:40] + "..."
	}
	return res
}

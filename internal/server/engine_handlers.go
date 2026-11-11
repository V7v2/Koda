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
	"sort"
	"strings"
	"time"

	"kodadev.in/koda/internal/billing"
	"kodadev.in/koda/internal/domain"
	"kodadev.in/koda/internal/engine"
	"kodadev.in/koda/internal/provider"
	"kodadev.in/koda/internal/security"
)

// handleCreateEngineTask handles POST /api/engine/tasks
func (s *Server) handleCreateEngineTask(w http.ResponseWriter, r *http.Request) {
	userID, err := s.resolveUserID(r)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
		return
	}

	if !s.checkRateLimit("chat:"+userID, 120, time.Minute) {
		writeError(w, http.StatusTooManyRequests, "RATE_LIMITED", "Too many chat requests in a short window; please slow down.")
		return
	}

	var body struct {
		Goal     string               `json:"goal"`
		Mode     engine.OperatingMode `json:"mode"`
		Provider string               `json:"provider"`
		Model    string               `json:"model"`
	}

	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 256*1024)).Decode(&body); err != nil {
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

	// Kick off execution in background tied to server shutdown lifecycle
	parentCtx := s.shutdownCtx
	if parentCtx == nil {
		parentCtx = context.Background()
	}
	s.bgWG.Add(1)
	go func() {
		defer s.bgWG.Done()
		bgCtx, cancel := context.WithTimeout(parentCtx, 5*time.Minute)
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

func canonicalProviderID(id string) string {
	switch strings.ToLower(strings.TrimSpace(id)) {
	case "chatgpt":
		return "openai"
	case "claude":
		return "anthropic"
	case "google":
		return "gemini"
	case "groq", "llama":
		return "meta"
	default:
		return strings.ToLower(strings.TrimSpace(id))
	}
}

func capabilityProviderID(id string) string {
	switch strings.ToLower(strings.TrimSpace(id)) {
	case "openai":
		return "chatgpt"
	case "anthropic":
		return "claude"
	case "google":
		return "gemini"
	case "groq", "llama":
		return "meta"
	default:
		return strings.ToLower(strings.TrimSpace(id))
	}
}

func modelPrefKey(providerID, modelID string) string {
	return fmt.Sprintf("%s/%s", canonicalProviderID(providerID), strings.TrimSpace(modelID))
}

func (s *Server) isProviderConfigured(providerID string) bool {
	if s.providers == nil {
		return false
	}
	canon := canonicalProviderID(providerID)
	if canon == "" || canon == "sandbox" || canon == "koda-sandbox" {
		return false
	}
	ad, err := s.providers.GetAdapter(canon)
	if err != nil || ad == nil {
		return false
	}
	return ad.Info().AuthConfigured
}

func (s *Server) hasAnyConfiguredCloudProvider() bool {
	if s.providers == nil {
		return false
	}
	for _, info := range s.providers.ListProviders() {
		canon := canonicalProviderID(info.ID)
		if canon != "" && canon != "sandbox" && canon != "koda-sandbox" && info.AuthConfigured {
			return true
		}
	}
	return false
}

func (s *Server) firstConfiguredProvider() string {
	preferredOrder := []string{"openai", "anthropic", "gemini", "meta", "deepseek", "perplexity", "grok", "mistral"}
	for _, id := range preferredOrder {
		if s.isProviderConfigured(id) {
			return id
		}
	}
	if s.providers != nil {
		var others []string
		for _, info := range s.providers.ListProviders() {
			canon := canonicalProviderID(info.ID)
			if canon != "" && canon != "sandbox" && canon != "koda-sandbox" && info.AuthConfigured {
				others = append(others, canon)
			}
		}
		sort.Strings(others)
		if len(others) > 0 {
			return others[0]
		}
	}
	return ""
}

func (s *Server) getExecutableModels() []map[string]any {
	if s.engine == nil || s.engine.Capabilities() == nil {
		return nil
	}
	caps := s.engine.Capabilities().ListModels()
	sort.Slice(caps, func(i, j int) bool {
		ci, cj := canonicalProviderID(caps[i].ProviderID), canonicalProviderID(caps[j].ProviderID)
		if ci != cj {
			return ci < cj
		}
		return caps[i].ModelID < caps[j].ModelID
	})

	out := make([]map[string]any, 0, len(caps))
	for _, m := range caps {
		canon := canonicalProviderID(m.ProviderID)
		if canon == "sandbox" || canon == "koda-sandbox" {
			continue
		}
		configured := s.isProviderConfigured(canon)
		out = append(out, map[string]any{
			"key":              modelPrefKey(canon, m.ModelID),
			"providerId":       canon,
			"capabilityProvId": m.ProviderID,
			"modelId":          m.ModelID,
			"displayName":      m.DisplayName,
			"configured":       configured,
			"executable":       configured && m.Available,
			"available":        m.Available,
			"codingScore":      m.CodingScore,
			"reasoningScore":   m.ReasoningScore,
			"researchScore":    m.ResearchScore,
			"designScore":      m.DesignScore,
			"inputCostPerM":    m.InputCostPerM,
			"outputCostPerM":   m.OutputCostPerM,
			"supportsTools":    m.ToolCallSupport,
			"supportsStreaming": m.StreamingSupport,
			"contextWindow":    m.ContextLimit,
			"maxOutput":        m.MaxOutput,
		})
	}
	return out
}

func (s *Server) defaultEnabledModels() []string {
	if s.engine == nil || s.engine.Capabilities() == nil {
		return nil
	}
	caps := s.engine.Capabilities().ListModels()
	sort.Slice(caps, func(i, j int) bool {
		ci, cj := canonicalProviderID(caps[i].ProviderID), canonicalProviderID(caps[j].ProviderID)
		if ci != cj {
			return ci < cj
		}
		return caps[i].ModelID < caps[j].ModelID
	})
	var enabled []string
	for _, m := range caps {
		if s.isProviderConfigured(m.ProviderID) && m.Available {
			enabled = append(enabled, modelPrefKey(m.ProviderID, m.ModelID))
		}
	}
	return enabled
}

// handleGetEngineModels handles GET /api/engine/models
func (s *Server) handleGetEngineModels(w http.ResponseWriter, r *http.Request) {
	models := s.engine.Capabilities().ListModels()
	resp := map[string]any{
		"models":                 models,
		"count":                  len(models),
		"executableModels":       s.getExecutableModels(),
		"hasConfiguredProviders": s.hasAnyConfiguredCloudProvider(),
	}
	if uid, err := s.resolveUserID(r); err == nil && uid != "" {
		resp["preferences"] = s.store.GetUserModelPreferences(uid, s.defaultEnabledModels())
	}
	writeJSON(w, http.StatusOK, resp)
}

// handleGetUserModelPreferences handles GET /api/v1/user/preferences
func (s *Server) handleGetUserModelPreferences(w http.ResponseWriter, r *http.Request) {
	userID, err := s.resolveUserID(r)
	if err != nil || userID == "" {
		writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Valid session authentication is required")
		return
	}
	prefs := s.store.GetUserModelPreferences(userID, s.defaultEnabledModels())
	writeJSON(w, http.StatusOK, map[string]any{
		"preferences":            prefs,
		"routingMode":            prefs.RoutingMode,
		"executableModels":       s.getExecutableModels(),
		"hasConfiguredProviders": s.hasAnyConfiguredCloudProvider(),
	})
}

// handleUpdateUserModelPreferences handles PUT /api/v1/user/preferences
func (s *Server) handleUpdateUserModelPreferences(w http.ResponseWriter, r *http.Request) {
	userID, err := s.resolveUserID(r)
	if err != nil || userID == "" {
		writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Valid session authentication is required")
		return
	}

	var body struct {
		RoutingMode          string   `json:"routingMode"`
		PreferredManualModel string   `json:"preferredManualModel"`
		EnabledModels        []string `json:"enabledModels"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid request body")
		return
	}

	existing := s.store.GetUserModelPreferences(userID, s.defaultEnabledModels())
	next := existing

	if strings.TrimSpace(body.RoutingMode) != "" {
		rm := strings.ToLower(strings.TrimSpace(body.RoutingMode))
		switch rm {
		case "auto", "autonomous":
			next.RoutingMode = "auto"
		case "manual":
			next.RoutingMode = "manual"
		default:
			writeError(w, http.StatusBadRequest, "INVALID_ROUTING_MODE", "routingMode must be 'auto' or 'manual'")
			return
		}
	}

	if body.EnabledModels != nil {
		validCaps := make(map[string]bool)
		if s.engine != nil && s.engine.Capabilities() != nil {
			for _, m := range s.engine.Capabilities().ListModels() {
				validCaps[modelPrefKey(m.ProviderID, m.ModelID)] = true
			}
		}
		seen := make(map[string]bool)
		cleaned := make([]string, 0, len(body.EnabledModels))
		for _, k := range body.EnabledModels {
			parts := strings.SplitN(strings.TrimSpace(k), "/", 2)
			if len(parts) != 2 || strings.TrimSpace(parts[0]) == "" || strings.TrimSpace(parts[1]) == "" {
				continue
			}
			norm := modelPrefKey(parts[0], parts[1])
			if len(validCaps) > 0 && !validCaps[norm] {
				continue
			}
			if !seen[norm] {
				seen[norm] = true
				cleaned = append(cleaned, norm)
			}
		}
		next.EnabledModels = cleaned
	}

	if body.PreferredManualModel != "" {
		parts := strings.SplitN(strings.TrimSpace(body.PreferredManualModel), "/", 2)
		if len(parts) != 2 {
			writeError(w, http.StatusBadRequest, "INVALID_MODEL_KEY", "preferredManualModel must be formatted as 'provider/model'")
			return
		}
		next.PreferredManualModel = modelPrefKey(parts[0], parts[1])
	}

	saved, err := s.store.UpdateUserModelPreferences(userID, next)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "PREFERENCES_SAVE_FAILED", err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"preferences":            saved,
		"routingMode":            saved.RoutingMode,
		"executableModels":       s.getExecutableModels(),
		"hasConfiguredProviders": s.hasAnyConfiguredCloudProvider(),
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

	// 6. Routing mode & model selection (User-isolated preferences + strict backend configurability)
	userPrefs := s.store.GetUserModelPreferences(userID, s.defaultEnabledModels())
	enabledSet := make(map[string]bool, len(userPrefs.EnabledModels))
	for _, ek := range userPrefs.EnabledModels {
		enabledSet[ek] = true
	}

	reqModeRaw := strings.ToLower(strings.TrimSpace(string(body.Mode)))
	providerReq := canonicalProviderID(body.Provider)
	modelReq := strings.TrimSpace(body.Model)

	var mode engine.OperatingMode
	switch {
	case reqModeRaw == "auto" || reqModeRaw == "autonomous":
		mode = engine.ModeAutonomous
		providerReq = ""
		modelReq = ""
	case reqModeRaw == "manual" || (providerReq != "" && modelReq != ""):
		mode = engine.ModeManual
		if providerReq == "" && userPrefs.PreferredManualModel != "" {
			if parts := strings.SplitN(userPrefs.PreferredManualModel, "/", 2); len(parts) == 2 {
				providerReq = parts[0]
				modelReq = parts[1]
			}
		}
		if providerReq == "" && conv.ProviderID != "" {
			providerReq = canonicalProviderID(conv.ProviderID)
			modelReq = conv.ModelID
		}
	default:
		if userPrefs.RoutingMode == "manual" {
			mode = engine.ModeManual
			if parts := strings.SplitN(userPrefs.PreferredManualModel, "/", 2); len(parts) == 2 {
				providerReq = parts[0]
				modelReq = parts[1]
			}
			if providerReq == "" && conv.ProviderID != "" {
				providerReq = canonicalProviderID(conv.ProviderID)
				modelReq = conv.ModelID
			}
		} else if conv.ProviderID != "" && conv.ModelID != "" && strings.ToLower(strings.TrimSpace(conv.ProviderID)) != "auto" {
			mode = engine.ModeManual
			providerReq = canonicalProviderID(conv.ProviderID)
			modelReq = conv.ModelID
		} else {
			mode = engine.ModeAutonomous
			providerReq = ""
			modelReq = ""
		}
	}

	intent, comp := s.engine.Router().AnalyzeIntent(body.Prompt, len(conv.Messages))
	hasConfigured := s.hasAnyConfiguredCloudProvider()

	var decision engine.RoutingDecision
	if mode == engine.ModeManual {
		if providerReq == "" || modelReq == "" {
			writeError(w, http.StatusBadRequest, "MANUAL_MODEL_REQUIRED", "Select an enabled model before sending in Manual mode.")
			return
		}
		if !s.isProviderConfigured(providerReq) {
			writeError(w, http.StatusServiceUnavailable, "MANUAL_PROVIDER_UNAVAILABLE", fmt.Sprintf("Model '%s/%s' is unavailable because the %s backend provider is not configured on this server.", providerReq, modelReq, providerReq))
			return
		}
		decision, err = s.engine.Router().SelectModel(r.Context(), intent, comp, engine.ModeManual, capabilityProviderID(providerReq), modelReq)
		if err != nil {
			if errors.Is(err, engine.ErrManualProviderUnavailable) || errors.Is(err, engine.ErrManualModelNotFound) || errors.Is(err, engine.ErrManualSelectionRequired) {
				writeError(w, http.StatusServiceUnavailable, "MANUAL_PROVIDER_UNAVAILABLE", err.Error())
				return
			}
			writeError(w, http.StatusInternalServerError, "MODEL_SELECTION_FAILED", err.Error())
			return
		}
		if !enabledSet[modelPrefKey(providerReq, modelReq)] {
			writeError(w, http.StatusBadRequest, "MODEL_DISABLED", fmt.Sprintf("Model '%s/%s' is disabled in your Settings. Enable it in Settings > Models or switch to Auto mode.", providerReq, modelReq))
			return
		}
	} else if !hasConfigured && reqModeRaw == "autonomous" {
		// Explicit autonomous diagnostic test without configured cloud providers
		decision = engine.RoutingDecision{
			SelectedProvider: "sandbox",
			SelectedModel:    "koda-sandbox-v1",
			Reason:           "Diagnostic autonomous sandbox execution (no cloud providers configured).",
			Complexity:       comp,
			TaskIntent:       intent,
		}
	} else {
		if !hasConfigured {
			writeError(w, http.StatusServiceUnavailable, "PROVIDER_UNAVAILABLE", "No managed cloud AI providers are currently configured on this Koda server.")
			return
		}
		if len(enabledSet) == 0 {
			writeError(w, http.StatusServiceUnavailable, "NO_ENABLED_MODELS", "No models are enabled in your Settings. Enable at least one configured model in Settings > Models.")
			return
		}
		decision, err = s.engine.Router().SelectModelWithFilter(r.Context(), intent, comp, engine.ModeAutonomous, "", "", func(provID, modID string) bool {
			return s.isProviderConfigured(provID) && enabledSet[modelPrefKey(provID, modID)]
		})
		if err != nil {
			writeError(w, http.StatusServiceUnavailable, "PROVIDER_UNAVAILABLE", fmt.Sprintf("No configured & enabled AI model could be selected: %v", err))
			return
		}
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
		var fxErr error
		maxReservation, fxErr = s.walletService.Pricing().CalculateMaxReservationStrict(targetProvider, targetModel, promptTokens, nil)
		if fxErr != nil {
			writeError(w, http.StatusServiceUnavailable, "FX_SNAPSHOT_REQUIRED", "USD-to-INR FX snapshot is not configured for billable cloud execution")
			return
		}
	}

	// 7b. Pre-dispatch affordability validation: ensure user wallet can safely cover reservation
	if s.walletService != nil && maxReservation > 0 {
		if wObj, wErr := s.walletService.GetWallet(r.Context(), userID); wErr == nil && wObj != nil {
			avail := wObj.AvailableBalance()
			if avail < maxReservation {
				// In Auto mode ONLY, attempt deterministic fallback to the best affordable, configured, enabled model
				if mode != engine.ModeManual && s.engine != nil {
					candidates := s.engine.Capabilities().ListModels()
					type affordableOpt struct {
						cap  engine.ModelCapability
						cost int64
					}
					var opts []affordableOpt
					for _, altCandidate := range candidates {
						if !altCandidate.Available || !s.engine.Capabilities().IsProviderHealthy(altCandidate.ProviderID) {
							continue
						}
						if !s.isProviderConfigured(altCandidate.ProviderID) || !enabledSet[modelPrefKey(altCandidate.ProviderID, altCandidate.ModelID)] {
							continue
						}
						altCost := s.walletService.Pricing().CalculateMaxReservation(altCandidate.ProviderID, altCandidate.ModelID, promptTokens)
						if altCost > 0 && altCost <= avail {
							opts = append(opts, affordableOpt{cap: altCandidate, cost: altCost})
						}
					}
					sort.Slice(opts, func(i, j int) bool {
						if opts[i].cap.ReasoningScore != opts[j].cap.ReasoningScore {
							return opts[i].cap.ReasoningScore > opts[j].cap.ReasoningScore
						}
						if opts[i].cost != opts[j].cost {
							return opts[i].cost < opts[j].cost
						}
						return opts[i].cap.ModelID < opts[j].cap.ModelID
					})
					if len(opts) > 0 {
						chosen := opts[0]
						targetProvider = chosen.cap.ProviderID
						targetModel = chosen.cap.ModelID
						maxReservation = chosen.cost
						decision.SelectedProvider = targetProvider
						decision.SelectedModel = targetModel
						decision.Reason = "Auto-routed to an affordable enabled model matching your remaining credit balance."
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

	// 10. Execute provider request (strict mode: never silently replace real provider failure with sandbox)
	noSandboxFallback := targetProvider != "sandbox" && targetProvider != "koda-sandbox"
	execDecision, resp, execErr := s.engine.ExecuteChatTurnStrict(r.Context(), body.Prompt, conv.Messages, engine.ModeManual, targetProvider, targetModel, noSandboxFallback, onDelta)
	if execErr != nil {
		if att != nil && s.attemptTracker != nil {
			// Invariant: once submitted, never release reservation as non-dispatch!
			// Mark outcome unknown; funds remain safely held.
			_, _ = s.attemptTracker.RecordOutcomeUnknown(context.Background(), att.ID, fmt.Sprintf("Turn execution failed post-dispatch: %v", execErr))
		}
		friendlyErr := formatProviderError(targetProvider, execErr)
		if isSSE {
			errData, _ := json.Marshal(map[string]any{
				"error":    friendlyErr,
				"code":     "PROVIDER_EXECUTION_FAILED",
				"provider": targetProvider,
				"model":    targetModel,
			})
			fmt.Fprintf(w, "event: error\ndata: %s\n\n", errData)
			flusher.Flush()
		} else {
			writeError(w, http.StatusBadGateway, "PROVIDER_EXECUTION_FAILED", friendlyErr)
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
				// Verified provider-reported usage: authoritative zero-markup pass-through settlement
				_, _ = s.attemptTracker.RecordCompletion(ctxBg, att.ID, resp.Usage.InputTokens, resp.Usage.OutputTokens, resp.Usage.TotalTokens, resp.Usage.CachedTokens, resp.Content)
				pe := s.walletService.Pricing()
				actualCharge, _, _, chargeErr := pe.CalculateUsageChargeWithFX(targetProvider, targetModel, resp.Usage.InputTokens, resp.Usage.OutputTokens, resp.Usage.CachedTokens, pe.FXSnapshot())
				if chargeErr != nil {
					recStatus := "FX_RECONCILIATION_REQUIRED"
					recNote := fmt.Sprintf("Failed to convert verified usage to INR: %v", chargeErr)
					_, _ = s.billingRepo.UpdateAttemptStatus(ctxBg, att.ID, billing.AttemptStatusCompleted, billing.AttemptStatusReconciliationRequired, billing.AttemptUpdate{
						ReconciliationStatus: &recStatus,
						ReconciliationNote:   &recNote,
					})
				} else {
					_, _ = s.attemptTracker.SettleAttempt(ctxBg, att.ID, actualCharge, fmt.Sprintf("settle_%s", att.ID), fmt.Sprintf("Chat turn in %s", convID))
				}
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

	// Auto-title conversation on first user prompt unless user explicitly customized it
	var newTitle string
	if !conv.TitleCustomized && isDefaultConversationTitle(conv.Title) {
		candidate := generateConversationTitle(body.Prompt)
		if candidate != "" && candidate != "Workspace Session" {
			newTitle = s.ensureUniqueConversationTitle(userID, conv.ID, candidate)
			_, _ = s.store.UpdateConversationWithFlags(conv.ID, newTitle, "", "", false)
			if s.hasAnyConfiguredCloudProvider() && (strings.HasSuffix(newTitle, "...") || len(strings.Fields(body.Prompt)) >= 12) {
				s.launchAsyncAITitle(userID, conv.ID, newTitle, body.Prompt)
			}
		}
	}

	// 13. Return response
	if isSSE {
		routingModeStr := "auto"
		if mode == engine.ModeManual {
			routingModeStr = "manual"
		}
		metaData, _ := json.Marshal(map[string]any{
			"decision":          execDecision,
			"usage":             resp.Usage,
			"model":             resp.ModelID,
			"provider":          resp.ProviderID,
			"routingMode":       routingModeStr,
			"attemptId":         attemptID,
			"conversationTitle": newTitle,
		})
		fmt.Fprintf(w, "event: done\ndata: %s\n\n", metaData)
		flusher.Flush()
		return
	}

	routingModeStr := "auto"
	if mode == engine.ModeManual {
		routingModeStr = "manual"
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"decision":          execDecision,
		"response":          resp.Content,
		"provider":          resp.ProviderID,
		"model":             resp.ModelID,
		"routingMode":       routingModeStr,
		"usage":             resp.Usage,
		"attemptId":         attemptID,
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

func formatProviderError(providerID string, err error) string {
	if err == nil {
		return ""
	}
	msg, _ := security.RedactSecrets(err.Error())
	low := strings.ToLower(msg)
	if errors.Is(err, provider.ErrCredentialsMissing) || strings.Contains(low, "not configured") || strings.Contains(low, "api key") {
		return fmt.Sprintf("Provider '%s' is not configured on the backend server. Select another enabled model or switch to Auto mode.", providerID)
	}
	if strings.Contains(low, "rate limit") || strings.Contains(low, "429") || strings.Contains(low, "quota") {
		return fmt.Sprintf("The %s provider is currently rate-limited. Please retry in a moment or switch to Auto mode.", providerID)
	}
	if strings.Contains(low, "timeout") || strings.Contains(low, "deadline exceeded") {
		return fmt.Sprintf("The request to %s timed out before completion. Please try again.", providerID)
	}
	return fmt.Sprintf("Provider '%s' failed to complete this turn: %s", providerID, msg)
}

func isDefaultConversationTitle(title string) bool {
	t := strings.TrimSpace(title)
	return t == "" ||
		t == "New Workspace Session" ||
		t == "Workspace Session" ||
		t == "New Workspace Thread" ||
		t == "New Thread" ||
		t == "New Chat" ||
		strings.HasPrefix(t, "Untitled")
}

func (s *Server) ensureUniqueConversationTitle(userID, excludeConvID, candidate string) string {
	convs := s.store.ListConversationsForUser(userID, "")
	used := make(map[string]bool, len(convs))
	for _, c := range convs {
		if c.ID != excludeConvID {
			used[strings.ToLower(strings.TrimSpace(c.Title))] = true
		}
	}
	base := strings.TrimSpace(candidate)
	if base == "" {
		base = "Workspace Session"
	}
	if !used[strings.ToLower(base)] {
		return base
	}
	for i := 2; i < 50; i++ {
		next := fmt.Sprintf("%s (%d)", base, i)
		if !used[strings.ToLower(next)] {
			return next
		}
	}
	return base
}

func (s *Server) launchAsyncAITitle(userID, convID, expectedCurrentTitle, prompt string) {
	if _, loaded := s.titleInFlight.LoadOrStore(convID, struct{}{}); loaded {
		return
	}
	go func() {
		defer s.titleInFlight.Delete(convID)
		ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
		defer cancel()

		var titleProv, titleModel string
		if s.engine != nil && s.engine.Capabilities() != nil {
			for _, m := range s.engine.Capabilities().ListModels() {
				if m.Available && s.isProviderConfigured(m.ProviderID) {
					if titleProv == "" || (m.InputCostPerM > 0 && m.InputCostPerM <= 500) {
						titleProv = m.ProviderID
						titleModel = m.ModelID
					}
				}
			}
		}
		if titleProv == "" || titleModel == "" || s.engine == nil {
			return
		}

		sysPrompt := fmt.Sprintf("Generate a concise 3 to 5 word title for a chat that starts with the following user request. Return ONLY the plain title text with no quotes, no markdown, and no punctuation at the end:\n\n%s", strings.TrimSpace(prompt))
		_, resp, err := s.engine.ExecuteChatTurnStrict(ctx, sysPrompt, nil, engine.ModeManual, titleProv, titleModel, true, nil)
		if err != nil || resp == nil || resp.Simulated {
			return
		}
		cleaned := strings.TrimSpace(resp.Content)
		cleaned = strings.Trim(cleaned, "\"'`.*#:-")
		if idx := strings.IndexByte(cleaned, '\n'); idx >= 0 {
			cleaned = strings.TrimSpace(cleaned[:idx])
		}
		words := strings.Fields(cleaned)
		if len(words) == 0 || len(words) > 9 {
			return
		}
		aiTitle := strings.Join(words, " ")
		if len(aiTitle) > 48 {
			aiTitle = strings.TrimSpace(aiTitle[:45]) + "..."
		}
		curr, getErr := s.store.GetConversation(convID)
		if getErr != nil || curr.TitleCustomized || curr.Title != expectedCurrentTitle {
			return
		}
		unique := s.ensureUniqueConversationTitle(userID, convID, aiTitle)
		_, _ = s.store.UpdateConversationWithFlags(convID, unique, "", "", false)
	}()
}

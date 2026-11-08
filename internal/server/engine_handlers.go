package server

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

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

// handleUnifiedChat handles POST /api/chat
func (s *Server) handleUnifiedChat(w http.ResponseWriter, r *http.Request) {
	_, err := s.resolveUserID(r)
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
	}

	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid JSON request")
		return
	}

	if strings.TrimSpace(body.Prompt) == "" {
		writeError(w, http.StatusBadRequest, "EMPTY_PROMPT", "Prompt cannot be empty")
		return
	}

	// Fetch existing conversation messages if ID provided
	var history []domain.Message
	if body.ConversationID != "" {
		if conv, err := s.store.GetConversation(body.ConversationID); err == nil {
			history = conv.Messages
		}
	}

	// Check if caller requests streaming SSE
	if strings.Contains(r.Header.Get("Accept"), "text/event-stream") {
		flusher, ok := w.(http.Flusher)
		if !ok {
			writeError(w, http.StatusInternalServerError, "STREAMING_UNSUPPORTED", "Flusher required for SSE")
			return
		}

		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("Connection", "keep-alive")
		w.WriteHeader(http.StatusOK)
		flusher.Flush()

		onDelta := func(chunk string) error {
			data, _ := json.Marshal(map[string]string{"delta": chunk})
			fmt.Fprintf(w, "data: %s\n\n", data)
			flusher.Flush()
			return nil
		}

		decision, resp, err := s.engine.ExecuteChatTurn(r.Context(), body.Prompt, history, body.Mode, body.Provider, body.Model, onDelta)
		if err != nil {
			errData, _ := json.Marshal(map[string]string{"error": err.Error()})
			fmt.Fprintf(w, "event: error\ndata: %s\n\n", errData)
			flusher.Flush()
			return
		}

		metaData, _ := json.Marshal(map[string]any{
			"decision": decision,
			"usage":    resp.Usage,
			"model":    resp.ModelID,
			"provider": resp.ProviderID,
		})
		fmt.Fprintf(w, "event: done\ndata: %s\n\n", metaData)
		flusher.Flush()
		return
	}

	// Non-streaming JSON response
	decision, resp, err := s.engine.ExecuteChatTurn(r.Context(), body.Prompt, history, body.Mode, body.Provider, body.Model, nil)
	if err != nil {
		if errors.Is(err, engine.ErrManualProviderUnavailable) || errors.Is(err, engine.ErrManualModelNotFound) || errors.Is(err, engine.ErrManualSelectionRequired) {
			writeError(w, http.StatusServiceUnavailable, "MANUAL_PROVIDER_UNAVAILABLE", err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, "CHAT_TURN_FAILED", err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"decision": decision,
		"response": resp.Content,
		"provider": resp.ProviderID,
		"model":    resp.ModelID,
		"usage":    resp.Usage,
	})
}

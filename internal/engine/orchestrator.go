package engine

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"kodadev.in/koda/internal/domain"
)

var (
	ErrTaskNotFound    = errors.New("autonomous task was not found")
	ErrTaskAlreadyDone = errors.New("task is already in a terminal state (completed, failed, or cancelled)")
	ErrTaskPaused      = errors.New("task is currently paused")
)

// Orchestrator executes multi-stage task plans while coordinating models, tools, billing, and safety gates.
type Orchestrator struct {
	mu           sync.RWMutex
	tasks        map[string]*TaskRecord
	cancels      map[string]context.CancelFunc
	subscribers  map[string][]chan EngineEvent // key: taskID
	policy       *PolicyEngine
	tools        *ToolRegistry
	browser      *BrowserManager
	capabilities *CapabilityRegistry
	providerAPI  *UnifiedProviderAPI
	billing      BillingAuthorizer
	evaluator    CompletionEvaluator
	repo         TaskRepository
}

// NewOrchestrator creates a new execution orchestrator.
func NewOrchestrator(
	policy *PolicyEngine,
	tools *ToolRegistry,
	browser *BrowserManager,
	caps *CapabilityRegistry,
	provAPI *UnifiedProviderAPI,
	bill BillingAuthorizer,
	eval CompletionEvaluator,
	repo TaskRepository,
) *Orchestrator {
	if bill == nil {
		bill = NewMockBillingAuthorizer(100000)
	}
	if eval == nil {
		eval = NewDeterministicEvaluator(20)
	}
	if repo == nil {
		repo = NewMemoryTaskRepository()
	}

	orc := &Orchestrator{
		tasks:        make(map[string]*TaskRecord),
		cancels:      make(map[string]context.CancelFunc),
		subscribers:  make(map[string][]chan EngineEvent),
		policy:       policy,
		tools:        tools,
		browser:      browser,
		capabilities: caps,
		providerAPI:  provAPI,
		billing:      bill,
		evaluator:    eval,
		repo:         repo,
	}

	// Rehydrate any persisted tasks from repository on startup
	if existing, err := repo.ListTasks(context.Background(), ""); err == nil {
		for _, t := range existing {
			orc.tasks[t.ID] = cloneTask(t)
		}
	}

	return orc
}

func cloneTask(t *TaskRecord) *TaskRecord {
	if t == nil {
		return nil
	}
	cp := *t
	if len(t.Stages) > 0 {
		cp.Stages = make([]TaskStage, len(t.Stages))
		copy(cp.Stages, t.Stages)
		for j := range cp.Stages {
			if len(t.Stages[j].Tools) > 0 {
				cp.Stages[j].Tools = make([]string, len(t.Stages[j].Tools))
				copy(cp.Stages[j].Tools, t.Stages[j].Tools)
			}
			if len(t.Stages[j].Artifacts) > 0 {
				cp.Stages[j].Artifacts = make([]string, len(t.Stages[j].Artifacts))
				copy(cp.Stages[j].Artifacts, t.Stages[j].Artifacts)
			}
		}
	}
	if t.Decision != nil {
		dec := *t.Decision
		cp.Decision = &dec
	}
	if t.PendingAction != nil {
		pa := *t.PendingAction
		cp.PendingAction = &pa
	}
	if t.Metadata != nil {
		cp.Metadata = make(map[string]string, len(t.Metadata))
		for k, v := range t.Metadata {
			cp.Metadata[k] = v
		}
	}
	return &cp
}

// RegisterTask stores a planned task in the orchestrator state manager and persistent repository.
func (o *Orchestrator) RegisterTask(task *TaskRecord) {
	o.mu.Lock()
	defer o.mu.Unlock()
	o.tasks[task.ID] = cloneTask(task)
	_ = o.repo.SaveTask(context.Background(), task)
}

// GetTask retrieves a deep copy of a task record by ID.
func (o *Orchestrator) GetTask(taskID string) (*TaskRecord, error) {
	o.mu.RLock()
	defer o.mu.RUnlock()

	task, ok := o.tasks[taskID]
	if !ok {
		return nil, ErrTaskNotFound
	}
	return cloneTask(task), nil
}

// ListTasks returns safe copies of all tracked tasks for a specific user (or all if userID is empty).
func (o *Orchestrator) ListTasks(userID string) []*TaskRecord {
	o.mu.RLock()
	defer o.mu.RUnlock()

	out := make([]*TaskRecord, 0, len(o.tasks))
	for _, t := range o.tasks {
		if userID == "" || t.UserID == userID {
			out = append(out, cloneTask(t))
		}
	}
	return out
}

// Subscribe returns a channel receiving real-time SSE progress events for a task.
func (o *Orchestrator) Subscribe(taskID string) (chan EngineEvent, func()) {
	o.mu.Lock()
	defer o.mu.Unlock()

	ch := make(chan EngineEvent, 64)
	o.subscribers[taskID] = append(o.subscribers[taskID], ch)

	cleanup := func() {
		o.mu.Lock()
		defer o.mu.Unlock()
		subs := o.subscribers[taskID]
		for i, c := range subs {
			if c == ch {
				o.subscribers[taskID] = append(subs[:i], subs[i+1:]...)
				close(ch)
				break
			}
		}
	}

	return ch, cleanup
}

func (o *Orchestrator) emitEvent(event EngineEvent) {
	o.mu.RLock()
	defer o.mu.RUnlock()

	subs := o.subscribers[event.TaskID]
	for _, ch := range subs {
		select {
		case ch <- event:
		default:
			// Non-blocking drop if subscriber channel full
		}
	}
}

// CancelTask cancels an active or paused task and immediately triggers context cancellation.
func (o *Orchestrator) CancelTask(taskID string) error {
	o.mu.Lock()
	t, ok := o.tasks[taskID]
	if !ok {
		o.mu.Unlock()
		return ErrTaskNotFound
	}

	if t.Status == StatusCompleted || t.Status == StatusFailed || t.Status == StatusCancelled {
		o.mu.Unlock()
		return ErrTaskAlreadyDone
	}

	t.Status = StatusCancelled
	t.UpdatedAt = time.Now().UTC()
	if cancel, hasCancel := o.cancels[taskID]; hasCancel {
		cancel()
	}
	_ = o.repo.SaveTask(context.Background(), t)
	o.mu.Unlock()

	o.emitEvent(EngineEvent{
		EventID:   generateToken("evt"),
		Type:      "task.cancelled",
		TaskID:    t.ID,
		Message:   "Task was cancelled by operator.",
		Timestamp: time.Now().UTC(),
	})

	return nil
}

// PauseTask pauses execution of a running task.
func (o *Orchestrator) PauseTask(taskID string) error {
	o.mu.Lock()
	t, ok := o.tasks[taskID]
	if !ok {
		o.mu.Unlock()
		return ErrTaskNotFound
	}
	if t.Status != StatusExecuting && t.Status != StatusWaitingForApproval {
		o.mu.Unlock()
		return fmt.Errorf("task cannot be paused in status %s", t.Status)
	}

	t.Status = StatusPaused
	t.UpdatedAt = time.Now().UTC()
	_ = o.repo.SaveTask(context.Background(), t)
	o.mu.Unlock()

	o.emitEvent(EngineEvent{
		EventID:   generateToken("evt"),
		Type:      "task.paused",
		TaskID:    t.ID,
		Message:   "Task paused by operator.",
		Timestamp: time.Now().UTC(),
	})
	return nil
}

// ResumeTask resumes execution of a paused task.
func (o *Orchestrator) ResumeTask(taskID string) error {
	o.mu.Lock()
	t, ok := o.tasks[taskID]
	if !ok {
		o.mu.Unlock()
		return ErrTaskNotFound
	}
	if t.Status != StatusPaused {
		o.mu.Unlock()
		return fmt.Errorf("task is not paused (current status: %s)", t.Status)
	}

	t.Status = StatusExecuting
	t.UpdatedAt = time.Now().UTC()
	_ = o.repo.SaveTask(context.Background(), t)
	o.mu.Unlock()

	o.emitEvent(EngineEvent{
		EventID:   generateToken("evt"),
		Type:      "task.resumed",
		TaskID:    t.ID,
		Message:   "Task resumed by operator.",
		Timestamp: time.Now().UTC(),
	})
	return nil
}

// ApprovePendingAction resolves a Tier-2 approval and resumes stage execution.
// Enforces user authorization, expiration, and replay prevention.
func (o *Orchestrator) ApprovePendingAction(ctx context.Context, taskID, approvalID, userID string, approved bool) error {
	o.mu.Lock()
	task, ok := o.tasks[taskID]
	if !ok {
		o.mu.Unlock()
		return ErrTaskNotFound
	}
	if task.PendingAction == nil || task.PendingAction.ApprovalID != approvalID {
		o.mu.Unlock()
		return ErrApprovalNotFound
	}
	// Verify user ownership
	if task.UserID != "" && userID != "" && task.UserID != userID {
		o.mu.Unlock()
		return ErrApprovalUnauthorized
	}

	task.PendingAction = nil
	if approved {
		task.Status = StatusExecuting
	} else {
		task.Status = StatusCancelled
	}
	task.UpdatedAt = time.Now().UTC()
	_ = o.repo.SaveTask(ctx, task)
	o.mu.Unlock()

	res, err := o.tools.ResolveApproval(ctx, approvalID, userID, approved)
	if err != nil {
		return err
	}

	o.emitEvent(EngineEvent{
		EventID:   generateToken("evt"),
		Type:      "approval.resolved",
		TaskID:    taskID,
		Message:   fmt.Sprintf("Approval %s resolved (approved: %v): %s", approvalID, approved, res),
		Timestamp: time.Now().UTC(),
	})

	return nil
}

// ExecuteTask runs the task through its planned stages to completion with context chaining and real LLM turns.
func (o *Orchestrator) ExecuteTask(ctx context.Context, taskID string, onDelta func(chunk string) error) error {
	o.mu.Lock()
	task, ok := o.tasks[taskID]
	if !ok {
		o.mu.Unlock()
		return ErrTaskNotFound
	}

	taskCtx, taskCancel := context.WithCancel(ctx)
	defer taskCancel()
	o.cancels[taskID] = taskCancel

	task.Status = StatusExecuting
	task.UpdatedAt = time.Now().UTC()
	_ = o.repo.SaveTask(taskCtx, task)
	stageCount := len(task.Stages)
	taskIDVal := task.ID
	taskGoal := task.Goal
	taskUserID := task.UserID
	o.mu.Unlock()

	defer func() {
		o.mu.Lock()
		delete(o.cancels, taskID)
		o.mu.Unlock()
	}()

	o.emitEvent(EngineEvent{
		EventID:   generateToken("evt"),
		Type:      "task.started",
		TaskID:    taskIDVal,
		Message:   fmt.Sprintf("Autonomous execution started for goal: %q", taskGoal),
		Timestamp: time.Now().UTC(),
	})

	defer o.policy.ClearTaskHistory(taskIDVal)

	var cumulativeOutput strings.Builder
	stepCount := int64(0)
	handoffCount := int64(0)

	for i := 0; i < stageCount; i++ {
		// Context cancellation check
		if err := taskCtx.Err(); err != nil {
			o.mu.Lock()
			task.Status = StatusCancelled
			task.UpdatedAt = time.Now().UTC()
			_ = o.repo.SaveTask(context.Background(), task)
			o.mu.Unlock()
			return err
		}

		stageNow := time.Now().UTC()
		o.mu.Lock()
		if task.Status == StatusCancelled {
			o.mu.Unlock()
			return errors.New("task execution cancelled")
		}
		stage := &task.Stages[i]
		task.CurrentStage = i + 1
		stage.StartedAt = &stageNow
		stage.Status = StatusExecuting
		_ = o.repo.SaveTask(taskCtx, task)
		stageSnap := *stage
		totalCreditsSnap := task.TotalCredits
		o.mu.Unlock()

		if i > 0 {
			handoffCount++
		}

		// Policy validation
		if err := o.policy.ValidateTaskProgress(totalCreditsSnap, stepCount, handoffCount); err != nil {
			o.mu.Lock()
			stage.Status = StatusFailed
			stage.ErrorNote = err.Error()
			task.Status = StatusFailed
			task.UpdatedAt = time.Now().UTC()
			_ = o.repo.SaveTask(context.Background(), task)
			o.mu.Unlock()

			o.emitEvent(EngineEvent{
				EventID:   generateToken("evt"),
				Type:      "task.failed",
				TaskID:    taskIDVal,
				StageID:   stageSnap.ID,
				Message:   fmt.Sprintf("Safety policy stopped execution: %v", err),
				Timestamp: time.Now().UTC(),
			})
			return err
		}

		o.emitEvent(EngineEvent{
			EventID:   generateToken("evt"),
			Type:      "stage.started",
			TaskID:    taskIDVal,
			StageID:   stageSnap.ID,
			Message:   fmt.Sprintf("Stage %d/%d: %s (Assigned to %s)", stageSnap.StageNumber, stageCount, stageSnap.Title, stageSnap.AssignedModel),
			Payload:   stageSnap,
			Timestamp: time.Now().UTC(),
		})

		// Tool execution within stage if requested
		var toolOutputs strings.Builder
		for _, toolID := range stageSnap.Tools {
			stepCount++
			if err := o.policy.RecordActionAndCheckLoop(taskIDVal, toolID, stageSnap.Description); err != nil {
				o.mu.Lock()
				stage.Status = StatusFailed
				stage.ErrorNote = err.Error()
				task.Status = StatusFailed
				_ = o.repo.SaveTask(context.Background(), task)
				o.mu.Unlock()
				return err
			}

			args := map[string]any{"query": taskGoal, "description": stageSnap.Description}
			toolOut, pending, err := o.tools.ExecuteTool(taskCtx, taskIDVal, stageSnap.ID, taskUserID, toolID, args)

			if errors.Is(err, ErrApprovalRequired) && pending != nil {
				o.mu.Lock()
				task.Status = StatusWaitingForApproval
				task.PendingAction = pending
				task.UpdatedAt = time.Now().UTC()
				_ = o.repo.SaveTask(taskCtx, task)
				o.mu.Unlock()

				o.emitEvent(EngineEvent{
					EventID:   generateToken("evt"),
					Type:      "approval.required",
					TaskID:    taskIDVal,
					StageID:   stageSnap.ID,
					Message:   fmt.Sprintf("Approval required for action: %s", pending.ActionTitle),
					Payload:   pending,
					Timestamp: time.Now().UTC(),
				})
				return ErrApprovalRequired
			}

			if err != nil {
				o.mu.Lock()
				stage.ErrorNote = fmt.Sprintf("Tool %s error: %v", toolID, err)
				o.mu.Unlock()
			} else {
				toolOutputs.WriteString(fmt.Sprintf("[%s output: %s]\n", toolID, toolOut))
			}
		}

		// ── PHASE D: Billing Authorization Boundary ──
		estTokens := int64(1500)
		resID, reservedCredits, reserveErr := o.billing.AuthorizeAndReserve(taskCtx, taskUserID, stageSnap.AssignedProvider, stageSnap.AssignedModel, taskIDVal, estTokens)
		_ = reservedCredits
		if reserveErr != nil {
			o.mu.Lock()
			stage.Status = StatusFailed
			stage.ErrorNote = fmt.Sprintf("Billing authorization failed: %v", reserveErr)
			task.Status = StatusFailed
			task.UpdatedAt = time.Now().UTC()
			_ = o.repo.SaveTask(context.Background(), task)
			o.mu.Unlock()

			o.emitEvent(EngineEvent{
				EventID:   generateToken("evt"),
				Type:      "task.failed",
				TaskID:    taskIDVal,
				StageID:   stageSnap.ID,
				Message:   fmt.Sprintf("Execution blocked: %v", reserveErr),
				Timestamp: time.Now().UTC(),
			})
			return reserveErr
		}

		// ── PHASE C: Context Chaining & Real Provider Execution ──
		o.mu.Lock()
		var contextBuf strings.Builder
		contextBuf.WriteString(fmt.Sprintf("Goal: %s\n", task.Goal))
		if i > 0 {
			contextBuf.WriteString("\n--- PREVIOUS STAGE DELIVERABLES ---\n")
			for prev := 0; prev < i; prev++ {
				contextBuf.WriteString(fmt.Sprintf("### Stage %d: %s\n%s\n\n", task.Stages[prev].StageNumber, task.Stages[prev].Title, task.Stages[prev].OutputSummary))
			}
		}
		if toolOutputs.Len() > 0 {
			contextBuf.WriteString("\n--- TOOL OUTPUTS ---\n")
			contextBuf.WriteString(toolOutputs.String())
		}
		stage.InputContext = contextBuf.String()
		stageCopy := *stage
		o.mu.Unlock()

		provReq := ProviderRequest{
			ProviderID:   stageCopy.AssignedProvider,
			ModelID:      stageCopy.AssignedModel,
			SystemPrompt: fmt.Sprintf("You are an autonomous AI executing Stage %d of %d (%s) for the user's objective.", stageCopy.StageNumber, stageCount, stageCopy.Title),
			Messages: []domain.Message{
				{
					Role:      domain.RoleUser,
					Content:   fmt.Sprintf("%s\n\nCurrent Stage Objective: %s\nPlease execute this stage thoroughly and produce a structured deliverable.", stageCopy.InputContext, stageCopy.Description),
					CreatedAt: time.Now().UTC(),
				},
			},
			Stream: true,
			OnDelta: func(chunk string) error {
				if onDelta != nil {
					return onDelta(chunk)
				}
				return nil
			},
		}

		resp, err := o.providerAPI.ExecuteTurn(taskCtx, provReq)
		if err != nil {
			relCtx, relCancel := context.WithTimeout(context.Background(), 5*time.Second)
			_ = o.billing.ReleaseReservation(relCtx, taskUserID, resID, taskIDVal, "Stage execution failed")
			relCancel()
			o.mu.Lock()
			stage.Status = StatusFailed
			stage.ErrorNote = fmt.Sprintf("Provider turn failed: %v", err)
			task.Status = StatusFailed
			task.UpdatedAt = time.Now().UTC()
			_ = o.repo.SaveTask(context.Background(), task)
			o.mu.Unlock()
			return err
		}

		// Calculate actual stage tokens and official pricing settlement
		stageTokens := resp.Usage.TotalTokens
		if stageTokens <= 0 {
			stageTokens = resp.Usage.InputTokens + resp.Usage.OutputTokens
		}
		if stageTokens <= 0 {
			stageTokens = int64(len(resp.Content) / 4)
		}

		var actualCredits int64
		if resp.Simulated || stageCopy.AssignedProvider == "sandbox" || stageCopy.AssignedProvider == "koda-sandbox" {
			actualCredits = 0
		} else {
			actualCredits, _ = o.billing.CalculateActualCharge(stageCopy.AssignedProvider, stageCopy.AssignedModel, resp.Usage.InputTokens, resp.Usage.OutputTokens, 0)
		}

		// Settle or release reservation based on actual cost
		if resID != "" {
			if actualCredits == 0 {
				relCtx, relCancel := context.WithTimeout(context.Background(), 5*time.Second)
				_ = o.billing.ReleaseReservation(relCtx, taskUserID, resID, taskIDVal, fmt.Sprintf("Zero-charge release for stage %d", stageCopy.StageNumber))
				relCancel()
			} else {
				settleErr := o.billing.SettleReservation(taskCtx, taskUserID, resID, actualCredits, taskIDVal, fmt.Sprintf("Stage %d execution", stageCopy.StageNumber))
				if settleErr != nil {
					o.mu.Lock()
					stage.Status = StatusFailed
					stage.ErrorNote = fmt.Sprintf("Financial settlement failed: %v", settleErr)
					task.Status = StatusFailed
					task.UpdatedAt = time.Now().UTC()
					_ = o.repo.SaveTask(context.Background(), task)
					o.mu.Unlock()

					o.emitEvent(EngineEvent{
						EventID:   generateToken("evt"),
						Type:      "task.failed",
						TaskID:    taskIDVal,
						Message:   fmt.Sprintf("Stage %d settlement failed: %v", stageCopy.StageNumber, settleErr),
						Timestamp: time.Now().UTC(),
					})
					return fmt.Errorf("financial settlement failed: %w", settleErr)
				}
			}
		}

		_ = o.billing.RecordUsage(taskCtx, taskUserID, stageCopy.AssignedProvider, stageCopy.AssignedModel, taskIDVal, resp.Usage.InputTokens, resp.Usage.OutputTokens, actualCredits)

		compNow := time.Now().UTC()
		o.mu.Lock()
		stage.OutputSummary = resp.Content
		stage.CompletedAt = &compNow
		stage.Status = StatusCompleted
		stage.TokensUsed = stageTokens
		stage.CreditsCharged = actualCredits

		task.TotalTokens += stageTokens
		task.TotalCredits += actualCredits
		task.UpdatedAt = compNow
		_ = o.repo.SaveTask(taskCtx, task)
		completedStageCopy := *stage
		o.mu.Unlock()

		cumulativeOutput.WriteString(fmt.Sprintf("### Stage %d: %s\n%s\n\n", completedStageCopy.StageNumber, completedStageCopy.Title, resp.Content))

		o.emitEvent(EngineEvent{
			EventID:   generateToken("evt"),
			Type:      "stage.completed",
			TaskID:    taskIDVal,
			StageID:   completedStageCopy.ID,
			Message:   fmt.Sprintf("Completed stage %d: %s", completedStageCopy.StageNumber, completedStageCopy.Title),
			Payload:   completedStageCopy,
			Timestamp: time.Now().UTC(),
		})
	}

	finalDeliverable := cumulativeOutput.String()

	o.mu.RLock()
	taskCopyForEval := cloneTask(task)
	o.mu.RUnlock()

	// ── PHASE C Requirement 7 & 8: Completion Evaluator Gate ──
	passed, critique, evalErr := o.evaluator.EvaluateCompletion(taskCtx, taskCopyForEval.Goal, taskCopyForEval.Stages, finalDeliverable)
	taskDoneNow := time.Now().UTC()

	o.mu.Lock()
	task.FinalOutput = finalDeliverable
	task.UpdatedAt = taskDoneNow

	if evalErr != nil || !passed {
		task.Status = StatusFailed
		if task.Metadata == nil {
			task.Metadata = make(map[string]string)
		}
		task.Metadata["evaluation_critique"] = critique
		_ = o.repo.SaveTask(context.Background(), task)
		o.mu.Unlock()

		o.emitEvent(EngineEvent{
			EventID:   generateToken("evt"),
			Type:      "task.failed",
			TaskID:    taskIDVal,
			Message:   fmt.Sprintf("Task deliverable did not meet completion criteria: %s", critique),
			Timestamp: time.Now().UTC(),
		})
		return fmt.Errorf("%w: %s", ErrEvaluationFailed, critique)
	}

	task.Status = StatusCompleted
	task.CompletedAt = &taskDoneNow
	totalCreditsDone := task.TotalCredits
	_ = o.repo.SaveTask(context.Background(), task)
	o.mu.Unlock()

	o.emitEvent(EngineEvent{
		EventID:   generateToken("evt"),
		Type:      "task.completed",
		TaskID:    taskIDVal,
		Message:   "Autonomous workflow successfully completed and verified all stages.",
		Payload:   map[string]any{"finalOutput": finalDeliverable, "totalCredits": totalCreditsDone},
		Timestamp: time.Now().UTC(),
	})

	return nil
}

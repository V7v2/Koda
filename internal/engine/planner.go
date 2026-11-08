package engine

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"
)

var (
	ErrEmptyTaskGoal = errors.New("task goal cannot be empty")
)

// TaskPlanner decomposes high-level user goals into structured, executable stages.
type TaskPlanner struct {
	router *AutonomousRouter
}

// NewTaskPlanner creates a new task planner.
func NewTaskPlanner(router *AutonomousRouter) *TaskPlanner {
	return &TaskPlanner{
		router: router,
	}
}

func generateStageID(stageNum int) string {
	b := make([]byte, 4)
	_, _ = rand.Read(b)
	return fmt.Sprintf("stg_%d_%s", stageNum, hex.EncodeToString(b))
}

// PlanGoal deconstructs a user goal into an ordered multi-stage execution plan.
func (tp *TaskPlanner) PlanGoal(ctx context.Context, userID, goal string, mode OperatingMode, manualProvider, manualModel string) (*TaskRecord, error) {
	trimmed := strings.TrimSpace(goal)
	if trimmed == "" {
		return nil, ErrEmptyTaskGoal
	}

	intent, complexity := tp.router.AnalyzeIntent(trimmed, 0)
	decision, err := tp.router.SelectModel(ctx, intent, complexity, mode, manualProvider, manualModel)
	if err != nil {
		return nil, err
	}

	taskID := fmt.Sprintf("task_%d", time.Now().UnixNano())
	now := time.Now().UTC()

	stages := make([]TaskStage, 0)

	// If intent is complex multi-stage project, build a multi-stage workflow
	if intent == IntentComplexProject {
		stages = append(stages, TaskStage{
			ID:               generateStageID(1),
			StageNumber:      1,
			Title:            "Ecosystem & Requirements Research",
			Description:      "Gather live context, analyze reference material, and establish technical constraints.",
			Intent:           IntentResearch,
			AssignedProvider: "perplexity",
			AssignedModel:    "sonar-pro",
			RequiredTier:     Tier0ReadOnly,
			Tools:            []string{"workspace.search_context"},
			Status:           StatusCreated,
		})

		stages = append(stages, TaskStage{
			ID:               generateStageID(2),
			StageNumber:      2,
			Title:            "Browser & Architecture Inspection",
			Description:      "Inspect target web references or layout assets using Cloud Browser.",
			Intent:           IntentDesign,
			AssignedProvider: "gemini",
			AssignedModel:    "gemini-2.0-flash",
			RequiredTier:     Tier0ReadOnly,
			Tools:            []string{"browser.inspect_page"},
			Status:           StatusCreated,
		})

		stages = append(stages, TaskStage{
			ID:               generateStageID(3),
			StageNumber:      3,
			Title:            "Engineering & Code Implementation",
			Description:      "Implement production-grade functions, components, and module architecture.",
			Intent:           IntentCoding,
			AssignedProvider: "claude",
			AssignedModel:    "claude-3-7-sonnet-latest",
			RequiredTier:     Tier1Reversible,
			Tools:            []string{"workspace.create_file_draft"},
			Status:           StatusCreated,
		})

		stages = append(stages, TaskStage{
			ID:               generateStageID(4),
			StageNumber:      4,
			Title:            "Algorithmic Verification & Review",
			Description:      "Verify constraints, deterministic math, and produce final delivery summary.",
			Intent:           IntentAnalysis,
			AssignedProvider: decision.SelectedProvider,
			AssignedModel:    decision.SelectedModel,
			RequiredTier:     Tier0ReadOnly,
			Tools:            []string{"workspace.calculate_math", "workspace.pin_memory_note"},
			Status:           StatusCreated,
		})
	} else if intent == IntentCoding && complexity == ComplexityHigh {
		// 2-stage coding task
		stages = append(stages, TaskStage{
			ID:               generateStageID(1),
			StageNumber:      1,
			Title:            "Technical Specification & Plan",
			Description:      "Analyze invariants, interfaces, and architecture.",
			Intent:           IntentAnalysis,
			AssignedProvider: decision.SelectedProvider,
			AssignedModel:    decision.SelectedModel,
			RequiredTier:     Tier0ReadOnly,
			Tools:            []string{"workspace.search_context"},
			Status:           StatusCreated,
		})
		stages = append(stages, TaskStage{
			ID:               generateStageID(2),
			StageNumber:      2,
			Title:            "Code Synthesis & Verification",
			Description:      "Generate verified code implementation.",
			Intent:           IntentCoding,
			AssignedProvider: decision.SelectedProvider,
			AssignedModel:    decision.SelectedModel,
			RequiredTier:     Tier1Reversible,
			Tools:            []string{"workspace.create_file_draft"},
			Status:           StatusCreated,
		})
	} else {
		// Single-stage targeted task
		stages = append(stages, TaskStage{
			ID:               generateStageID(1),
			StageNumber:      1,
			Title:            "Objective Execution",
			Description:      fmt.Sprintf("Execute %s task with %s", intent, decision.SelectedModel),
			Intent:           intent,
			AssignedProvider: decision.SelectedProvider,
			AssignedModel:    decision.SelectedModel,
			RequiredTier:     Tier0ReadOnly,
			Status:           StatusCreated,
		})
	}

	task := &TaskRecord{
		ID:            taskID,
		UserID:        userID,
		Goal:          trimmed,
		Mode:          mode,
		Status:        StatusCreated,
		Intent:        intent,
		Complexity:    complexity,
		Stages:        stages,
		CurrentStage:  0,
		Decision:      &decision,
		EstimatedCost: decision.EstimatedCost * int64(len(stages)),
		CreatedAt:     now,
		UpdatedAt:     now,
		Metadata:      make(map[string]string),
	}

	return task, nil
}

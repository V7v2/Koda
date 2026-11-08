package engine

import (
	"context"
	"errors"
	"fmt"
	"strings"
)

var (
	ErrEvaluationFailed = errors.New("autonomous task deliverable failed completion criteria")
)

// CompletionEvaluator evaluates task deliverables to decide whether the goal was genuinely met.
type CompletionEvaluator interface {
	EvaluateCompletion(ctx context.Context, goal string, stages []TaskStage, finalOutput string) (passed bool, critique string, err error)
}

// DeterministicEvaluator performs rule-based completion evaluation without external LLM latency.
type DeterministicEvaluator struct {
	MinOutputChars int
}

// NewDeterministicEvaluator creates a completion evaluator requiring minimum deliverable length.
func NewDeterministicEvaluator(minChars int) *DeterministicEvaluator {
	if minChars <= 0 {
		minChars = 30
	}
	return &DeterministicEvaluator{MinOutputChars: minChars}
}

func (de *DeterministicEvaluator) EvaluateCompletion(ctx context.Context, goal string, stages []TaskStage, finalOutput string) (bool, string, error) {
	if len(stages) == 0 {
		return false, "Task plan has no executable stages.", nil
	}

	for _, st := range stages {
		if st.Status != StatusCompleted {
			return false, fmt.Sprintf("Stage %d (%s) did not complete (status: %s, error: %s)", st.StageNumber, st.Title, st.Status, st.ErrorNote), nil
		}
		if strings.TrimSpace(st.OutputSummary) == "" {
			return false, fmt.Sprintf("Stage %d (%s) produced no output summary.", st.StageNumber, st.Title), nil
		}
	}

	trimmedOut := strings.TrimSpace(finalOutput)
	if len(trimmedOut) < de.MinOutputChars {
		return false, fmt.Sprintf("Final output deliverable too brief (%d chars; minimum required %d).", len(trimmedOut), de.MinOutputChars), nil
	}

	return true, "All planned execution stages completed cleanly and deliverables meet quality thresholds.", nil
}

// MockEvaluator allows tests to simulate evaluator approval or rejection.
type MockEvaluator struct {
	ShouldPass bool
	Critique   string
}

func (me *MockEvaluator) EvaluateCompletion(ctx context.Context, goal string, stages []TaskStage, finalOutput string) (bool, string, error) {
	if !me.ShouldPass {
		msg := me.Critique
		if msg == "" {
			msg = "Mock evaluator rejected deliverable."
		}
		return false, msg, nil
	}
	return true, "Approved by mock evaluator.", nil
}

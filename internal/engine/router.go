package engine

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"
)

var (
	ErrManualProviderUnavailable = errors.New("requested manual provider is unavailable or unhealthy")
	ErrManualModelNotFound       = errors.New("requested manual model was not found in capability registry")
	ErrManualSelectionRequired   = errors.New("manual mode requires explicit provider and model specification")
)

// CapabilityRegistry holds all registered models, their capabilities, and live health metrics.
type CapabilityRegistry struct {
	mu     sync.RWMutex
	models map[string]ModelCapability // key: "provider/model"
	health map[string]bool            // key: providerID
}

// NewCapabilityRegistry creates a registry populated with current production models.
func NewCapabilityRegistry() *CapabilityRegistry {
	cr := &CapabilityRegistry{
		models: make(map[string]ModelCapability),
		health: make(map[string]bool),
	}
	cr.registerDefaults()
	return cr
}

func (cr *CapabilityRegistry) registerDefaults() {
	defaultModels := []ModelCapability{
		// 1. Anthropic Claude (Premier Coding & Design)
		{
			ProviderID:       "claude",
			ModelID:          "claude-3-7-sonnet-latest",
			DisplayName:      "Claude 3.7 Sonnet",
			CodingScore:      98,
			ResearchScore:    88,
			ReasoningScore:   95,
			DesignScore:      96,
			VisionSupport:    true,
			ToolCallSupport:  true,
			StreamingSupport: true,
			ContextLimit:     200000,
			MaxOutput:        8192,
			InputCostPerM:    3000,
			OutputCostPerM:   15000,
			Available:        true,
			ReliabilityScore: 0.99,
			Tags:             []string{"coding", "design", "reasoning", "full_stack"},
		},
		{
			ProviderID:       "claude",
			ModelID:          "claude-3-5-sonnet-20241022",
			DisplayName:      "Claude 3.5 Sonnet",
			CodingScore:      95,
			ResearchScore:    85,
			ReasoningScore:   92,
			DesignScore:      94,
			VisionSupport:    true,
			ToolCallSupport:  true,
			StreamingSupport: true,
			ContextLimit:     200000,
			MaxOutput:        8192,
			InputCostPerM:    3000,
			OutputCostPerM:   15000,
			Available:        true,
			ReliabilityScore: 0.99,
			Tags:             []string{"coding", "design"},
		},

		// 2. Google Gemini (Extreme Context & Fast Low-Cost Intelligence)
		{
			ProviderID:       "gemini",
			ModelID:          "gemini-2.0-flash",
			DisplayName:      "Gemini 2.0 Flash",
			CodingScore:      86,
			ResearchScore:    90,
			ReasoningScore:   87,
			DesignScore:      84,
			VisionSupport:    true,
			ToolCallSupport:  true,
			StreamingSupport: true,
			ContextLimit:     1048576, // 1M tokens
			MaxOutput:        8192,
			InputCostPerM:    100,
			OutputCostPerM:   400,
			Available:        true,
			ReliabilityScore: 0.99,
			Tags:             []string{"fast", "multimodal", "huge_context", "cost_effective"},
		},
		{
			ProviderID:       "gemini",
			ModelID:          "gemini-2.5-pro",
			DisplayName:      "Gemini 2.5 Pro",
			CodingScore:      94,
			ResearchScore:    94,
			ReasoningScore:   96,
			DesignScore:      90,
			VisionSupport:    true,
			ToolCallSupport:  true,
			StreamingSupport: true,
			ContextLimit:     2097152, // 2M tokens
			MaxOutput:        8192,
			InputCostPerM:    1250,
			OutputCostPerM:   5000,
			Available:        true,
			ReliabilityScore: 0.98,
			Tags:             []string{"reasoning", "deep_context", "complex_analysis"},
		},

		// 3. OpenAI (General Purpose & Logic)
		{
			ProviderID:       "chatgpt",
			ModelID:          "gpt-4o",
			DisplayName:      "GPT-4o",
			CodingScore:      92,
			ResearchScore:    88,
			ReasoningScore:   91,
			DesignScore:      88,
			VisionSupport:    true,
			ToolCallSupport:  true,
			StreamingSupport: true,
			ContextLimit:     128000,
			MaxOutput:        4096,
			InputCostPerM:    2500,
			OutputCostPerM:   10000,
			Available:        true,
			ReliabilityScore: 0.98,
			Tags:             []string{"versatile", "general", "structured_output"},
		},
		{
			ProviderID:       "chatgpt",
			ModelID:          "gpt-4o-mini",
			DisplayName:      "GPT-4o mini",
			CodingScore:      82,
			ResearchScore:    80,
			ReasoningScore:   82,
			DesignScore:      78,
			VisionSupport:    true,
			ToolCallSupport:  true,
			StreamingSupport: true,
			ContextLimit:     128000,
			MaxOutput:        4096,
			InputCostPerM:    150,
			OutputCostPerM:   600,
			Available:        true,
			ReliabilityScore: 0.99,
			Tags:             []string{"fast", "lightweight", "cost_effective"},
		},

		// 4. Perplexity (Live Web Synthesis & Source Grounding)
		{
			ProviderID:       "perplexity",
			ModelID:          "sonar-pro",
			DisplayName:      "Perplexity Sonar Pro",
			CodingScore:      75,
			ResearchScore:    98,
			ReasoningScore:   89,
			DesignScore:      72,
			VisionSupport:    false,
			ToolCallSupport:  true,
			StreamingSupport: true,
			ContextLimit:     200000,
			MaxOutput:        8192,
			InputCostPerM:    3000,
			OutputCostPerM:   15000,
			Available:        true,
			ReliabilityScore: 0.97,
			Tags:             []string{"live_web", "citations", "grounded_research"},
		},
		{
			ProviderID:       "perplexity",
			ModelID:          "sonar",
			DisplayName:      "Perplexity Sonar",
			CodingScore:      70,
			ResearchScore:    94,
			ReasoningScore:   82,
			DesignScore:      70,
			VisionSupport:    false,
			ToolCallSupport:  true,
			StreamingSupport: true,
			ContextLimit:     128000,
			MaxOutput:        4096,
			InputCostPerM:    1000,
			OutputCostPerM:   1000,
			Available:        true,
			ReliabilityScore: 0.97,
			Tags:             []string{"web_search", "quick_research"},
		},

		// 5. DeepSeek (Deep Reasoning & Logic)
		{
			ProviderID:       "deepseek",
			ModelID:          "deepseek-reasoner",
			DisplayName:      "DeepSeek R1",
			CodingScore:      96,
			ResearchScore:    84,
			ReasoningScore:   98,
			DesignScore:      75,
			VisionSupport:    false,
			ToolCallSupport:  false,
			StreamingSupport: true,
			ContextLimit:     64000,
			MaxOutput:        8192,
			InputCostPerM:    550,
			OutputCostPerM:   2190,
			Available:        true,
			ReliabilityScore: 0.95,
			Tags:             []string{"deep_reasoning", "math", "algorithms"},
		},
		{
			ProviderID:       "deepseek",
			ModelID:          "deepseek-chat",
			DisplayName:      "DeepSeek V3",
			CodingScore:      94,
			ResearchScore:    86,
			ReasoningScore:   90,
			DesignScore:      80,
			VisionSupport:    false,
			ToolCallSupport:  true,
			StreamingSupport: true,
			ContextLimit:     64000,
			MaxOutput:        8192,
			InputCostPerM:    140,
			OutputCostPerM:   280,
			Available:        true,
			ReliabilityScore: 0.96,
			Tags:             []string{"coding", "cost_effective"},
		},

		// 5b. Meta Llama via Groq (Ultra-fast, reliable open-weights inference)
		{
			ProviderID:       "meta",
			ModelID:          "llama-3.3-70b-versatile",
			DisplayName:      "Meta Llama 3.3 70B",
			CodingScore:      91,
			ResearchScore:    88,
			ReasoningScore:   92,
			DesignScore:      84,
			VisionSupport:    false,
			ToolCallSupport:  true,
			StreamingSupport: true,
			ContextLimit:     128000,
			MaxOutput:        8192,
			InputCostPerM:    590,
			OutputCostPerM:   790,
			Available:        true,
			ReliabilityScore: 0.98,
			Tags:             []string{"versatile", "coding", "reasoning", "fast"},
		},
		{
			ProviderID:       "meta",
			ModelID:          "llama-3.1-8b-instant",
			DisplayName:      "Meta Llama 3.1 8B",
			CodingScore:      78,
			ResearchScore:    76,
			ReasoningScore:   79,
			DesignScore:      72,
			VisionSupport:    false,
			ToolCallSupport:  true,
			StreamingSupport: true,
			ContextLimit:     128000,
			MaxOutput:        8192,
			InputCostPerM:    50,
			OutputCostPerM:   80,
			Available:        true,
			ReliabilityScore: 0.99,
			Tags:             []string{"instant", "lightweight", "cost_effective"},
		},

		// 6. Diagnostic Sandbox (Zero-Cost Local Baseline)
		{
			ProviderID:       "sandbox",
			ModelID:          "koda-sandbox-v1",
			DisplayName:      "Koda Diagnostic Sandbox",
			CodingScore:      70,
			ResearchScore:    70,
			ReasoningScore:   70,
			DesignScore:      70,
			VisionSupport:    false,
			ToolCallSupport:  true,
			StreamingSupport: true,
			ContextLimit:     32000,
			MaxOutput:        4096,
			InputCostPerM:    0,
			OutputCostPerM:   0,
			Available:        true,
			ReliabilityScore: 1.0,
			Tags:             []string{"offline", "local", "zero_cost"},
		},
	}

	for _, m := range defaultModels {
		key := fmt.Sprintf("%s/%s", m.ProviderID, m.ModelID)
		cr.models[key] = m
		cr.health[m.ProviderID] = true
	}
}

// ListModels returns all registered models.
func (cr *CapabilityRegistry) ListModels() []ModelCapability {
	cr.mu.RLock()
	defer cr.mu.RUnlock()

	out := make([]ModelCapability, 0, len(cr.models))
	for _, m := range cr.models {
		out = append(out, m)
	}
	return out
}

// GetModel retrieves a specific model capability profile.
func (cr *CapabilityRegistry) GetModel(providerID, modelID string) (ModelCapability, bool) {
	cr.mu.RLock()
	defer cr.mu.RUnlock()

	key := fmt.Sprintf("%s/%s", providerID, modelID)
	m, ok := cr.models[key]
	return m, ok
}

// SetProviderHealth updates whether a provider is responsive and operational.
func (cr *CapabilityRegistry) SetProviderHealth(providerID string, healthy bool) {
	cr.mu.Lock()
	defer cr.mu.Unlock()
	cr.health[providerID] = healthy
}

// IsProviderHealthy checks if a provider is operational.
func (cr *CapabilityRegistry) IsProviderHealthy(providerID string) bool {
	cr.mu.RLock()
	defer cr.mu.RUnlock()
	h, ok := cr.health[providerID]
	if !ok {
		return true // Default optimistic
	}
	return h
}

// AutonomousRouter intelligently analyzes intent and routes tasks to the best model.
type AutonomousRouter struct {
	registry *CapabilityRegistry
}

// NewAutonomousRouter creates a new autonomous router.
func NewAutonomousRouter(cr *CapabilityRegistry) *AutonomousRouter {
	return &AutonomousRouter{
		registry: cr,
	}
}

// AnalyzeIntent inspects the user prompt and context to determine intent and complexity.
func (ar *AutonomousRouter) AnalyzeIntent(goal string, contextItemsCount int) (TaskIntent, ComplexityLevel) {
	lower := strings.ToLower(strings.TrimSpace(goal))

	// Check for complex multi-stage projects first
	if (strings.Contains(lower, "build") && (strings.Contains(lower, "website") || strings.Contains(lower, "app") || strings.Contains(lower, "system"))) ||
		strings.Contains(lower, "research and build") ||
		strings.Contains(lower, "audit and fix") ||
		strings.Contains(lower, "full stack") ||
		strings.Contains(lower, "end-to-end") {
		return IntentComplexProject, ComplexityHigh
	}

	// Coding & Software Engineering
	if strings.Contains(lower, "code") || strings.Contains(lower, "refactor") ||
		strings.Contains(lower, "debug") || strings.Contains(lower, "function") ||
		strings.Contains(lower, "golang") || strings.Contains(lower, "python") ||
		strings.Contains(lower, "typescript") || strings.Contains(lower, "javascript") ||
		strings.Contains(lower, "sql") || strings.Contains(lower, "api") ||
		strings.Contains(lower, "endpoint") || strings.Contains(lower, "git") ||
		strings.Contains(lower, "architecture") || strings.Contains(lower, "in go") ||
		strings.Contains(lower, "consensus") || strings.Contains(lower, "byzantine") {
		comp := ComplexityMedium
		if strings.Contains(lower, "architecture") || strings.Contains(lower, "distributed") || strings.Contains(lower, "concurrency") || strings.Contains(lower, "consensus") {
			comp = ComplexityHigh
		}
		return IntentCoding, comp
	}

	// Live Web Research & Literature
	if strings.Contains(lower, "search") || strings.Contains(lower, "latest") ||
		strings.Contains(lower, "who is") || strings.Contains(lower, "news") ||
		strings.Contains(lower, "find information") || strings.Contains(lower, "research") ||
		strings.Contains(lower, "current price") || strings.Contains(lower, "today") {
		return IntentResearch, ComplexityMedium
	}

	// UI/UX & Frontend Design
	if (strings.Contains(lower, "design") && (strings.Contains(lower, "ui") || strings.Contains(lower, "ux") || strings.Contains(lower, "frontend") || strings.Contains(lower, "interface") || strings.Contains(lower, "layout") || strings.Contains(lower, "color") || strings.Contains(lower, "theme"))) ||
		strings.Contains(lower, "css") || strings.Contains(lower, "wireframe") || strings.Contains(lower, "color scheme") || strings.Contains(lower, "figma") {
		return IntentDesign, ComplexityMedium
	}

	// Mathematical & Rigorous Logic
	if strings.Contains(lower, "calculate") || strings.Contains(lower, "proof") ||
		strings.Contains(lower, "math") || strings.Contains(lower, "formula") ||
		strings.Contains(lower, "equation") || strings.Contains(lower, "algorithm complexity") {
		return IntentMathLogic, ComplexityHigh
	}

	// Deep Analysis & Synthesis
	if strings.Contains(lower, "compare") || strings.Contains(lower, "analyze") ||
		strings.Contains(lower, "evaluate") || strings.Contains(lower, "pros and cons") ||
		strings.Contains(lower, "assessment") || contextItemsCount > 5 {
		return IntentAnalysis, ComplexityMedium
	}

	// Default: General inquiry / conversational
	if len(strings.Fields(lower)) < 15 {
		return IntentGeneral, ComplexityLow
	}
	return IntentGeneral, ComplexityMedium
}

func (ar *AutonomousRouter) suggestAlternatives(intent TaskIntent) []string {
	all := ar.registry.ListModels()
	alts := make([]string, 0, 4)
	for _, m := range all {
		if m.Available && ar.registry.IsProviderHealthy(m.ProviderID) {
			alts = append(alts, fmt.Sprintf("%s (%s/%s)", m.DisplayName, m.ProviderID, m.ModelID))
			if len(alts) >= 4 {
				break
			}
		}
	}
	if len(alts) == 0 {
		alts = append(alts, "sandbox/koda-sandbox-v1")
	}
	return alts
}

// SelectModel evaluates intent, complexity, and available models to make an explainable decision.
// In Manual Mode, it never silently reroutes or selects a fallback; it returns an explicit error.
func (ar *AutonomousRouter) SelectModel(ctx context.Context, intent TaskIntent, complexity ComplexityLevel, requestedMode OperatingMode, manualProvider, manualModel string) (RoutingDecision, error) {
	return ar.SelectModelWithFilter(ctx, intent, complexity, requestedMode, manualProvider, manualModel, nil)
}

// SelectModelWithFilter selects a model while enforcing an optional eligibility filter (credentials, user preferences, wallet affordability).
func (ar *AutonomousRouter) SelectModelWithFilter(ctx context.Context, intent TaskIntent, complexity ComplexityLevel, requestedMode OperatingMode, manualProvider, manualModel string, isAllowed func(providerID, modelID string) bool) (RoutingDecision, error) {
	// 1. Manual Mode Override: User explicitly chose a provider and model
	if requestedMode == ModeManual {
		if manualProvider == "" || manualModel == "" {
			return RoutingDecision{
				TaskIntent: intent,
				Complexity: complexity,
				Reason:     "Manual mode requires explicit provider and model specification.",
				Timestamp:  time.Now().UTC(),
			}, ErrManualSelectionRequired
		}

		m, ok := ar.registry.GetModel(manualProvider, manualModel)
		alts := ar.suggestAlternatives(intent)
		if !ok {
			return RoutingDecision{
				SelectedProvider: manualProvider,
				SelectedModel:    manualModel,
				Reason:           fmt.Sprintf("Manual model %s/%s was not found.", manualProvider, manualModel),
				Alternatives:     alts,
				TaskIntent:       intent,
				Complexity:       complexity,
				Timestamp:        time.Now().UTC(),
			}, fmt.Errorf("%w: model %s/%s; suggested alternatives: %s", ErrManualModelNotFound, manualProvider, manualModel, strings.Join(alts, ", "))
		}

		if !ar.registry.IsProviderHealthy(manualProvider) || !m.Available {
			return RoutingDecision{
				SelectedProvider: manualProvider,
				SelectedModel:    manualModel,
				Reason:           fmt.Sprintf("Manual provider %s is currently degraded or unavailable.", manualProvider),
				Alternatives:     alts,
				TaskIntent:       intent,
				Complexity:       complexity,
				Timestamp:        time.Now().UTC(),
			}, fmt.Errorf("%w: provider %s; suggested alternatives: %s", ErrManualProviderUnavailable, manualProvider, strings.Join(alts, ", "))
		}

		return RoutingDecision{
			SelectedProvider: manualProvider,
			SelectedModel:    manualModel,
			Reason:           "User explicit manual selection honored.",
			TaskIntent:       intent,
			Complexity:       complexity,
			Alternatives:     alts,
			EstimatedCost:    (m.InputCostPerM + m.OutputCostPerM*2) / 1000,
			Capabilities:     m.Tags,
			FallbackOptions:  []string{},
			ConfidenceScore:  1.0,
			Timestamp:        time.Now().UTC(),
		}, nil
	}

	// 2. Autonomous Selection Matrix
	type candidateScore struct {
		model ModelCapability
		score int
	}

	all := ar.registry.ListModels()
	candidates := make([]candidateScore, 0, len(all))

	for _, m := range all {
		if !m.Available || !ar.registry.IsProviderHealthy(m.ProviderID) {
			continue
		}
		if isAllowed != nil && !isAllowed(m.ProviderID, m.ModelID) {
			continue
		}
		// Calculate fit score for this intent with specialist model prioritization
		var fit int
		switch intent {
		case IntentCoding:
			fit = m.CodingScore*3 + m.ReasoningScore*2
			if m.ProviderID == "chatgpt" {
				fit += 150
			}
		case IntentResearch:
			fit = m.ResearchScore*3 + m.ReasoningScore
			if m.ProviderID == "perplexity" {
				fit += 150
			}
		case IntentDesign:
			fit = m.DesignScore*3 + m.CodingScore*2
			if m.ProviderID == "claude" {
				fit += 150
			}
		case IntentMathLogic:
			fit = m.ReasoningScore*3 + m.CodingScore
			if m.ProviderID == "deepseek" {
				fit += 150
			}
		case IntentAnalysis:
			fit = m.ReasoningScore*2 + m.ResearchScore*2
		case IntentComplexProject:
			fit = m.CodingScore*2 + m.ReasoningScore*2 + m.DesignScore
		default: // IntentGeneral
			if complexity == ComplexityLow {
				costPenalty := int(m.InputCostPerM / 100)
				fit = 100 - costPenalty + int(m.ReliabilityScore*20)
				if m.ProviderID == "gemini" {
					fit += 50
				}
			} else {
				fit = m.ReasoningScore*2 + m.CodingScore
			}
		}

		// Complexity modifier
		if complexity == ComplexityHigh && m.ContextLimit >= 200000 {
			fit += 25
		}

		candidates = append(candidates, candidateScore{model: m, score: fit})
	}

	// Sort candidates by score descending
	for i := 0; i < len(candidates); i++ {
		for j := i + 1; j < len(candidates); j++ {
			if candidates[j].score > candidates[i].score {
				candidates[i], candidates[j] = candidates[j], candidates[i]
			}
		}
	}

	// Fallback to sandbox if no candidates
	if len(candidates) == 0 {
		return RoutingDecision{
			SelectedProvider: "sandbox",
			SelectedModel:    "koda-sandbox-v1",
			Reason:           "No external cloud providers available; falling back to Diagnostic Sandbox.",
			TaskIntent:       intent,
			Complexity:       complexity,
			Alternatives:     []string{},
			EstimatedCost:    0,
			Capabilities:     []string{"offline", "sandbox"},
			FallbackOptions:  []string{},
			ConfidenceScore:  0.5,
			Timestamp:        time.Now().UTC(),
		}, nil
	}

	winner := candidates[0].model
	alts := make([]string, 0, 3)
	for i := 1; i < len(candidates) && i <= 3; i++ {
		alts = append(alts, fmt.Sprintf("%s (%s)", candidates[i].model.DisplayName, candidates[i].model.ProviderID))
	}

	fallbacks := make([]string, 0, 2)
	for i := 1; i < len(candidates) && i <= 2; i++ {
		fallbacks = append(fallbacks, fmt.Sprintf("%s/%s", candidates[i].model.ProviderID, candidates[i].model.ModelID))
	}
	if len(fallbacks) == 0 {
		fallbacks = append(fallbacks, "sandbox/koda-sandbox-v1")
	}

	reason := fmt.Sprintf("Autonomous Engine matched %s based on %s intent (score %d/100, latency-cost optimized).",
		winner.DisplayName, strings.ToUpper(string(intent)), candidates[0].score)

	estTokens := int64(1500)
	if complexity == ComplexityHigh {
		estTokens = 4000
	}
	estCost := (winner.InputCostPerM*estTokens/2 + winner.OutputCostPerM*estTokens) / 1000000

	return RoutingDecision{
		SelectedProvider: winner.ProviderID,
		SelectedModel:    winner.ModelID,
		Reason:           reason,
		TaskIntent:       intent,
		Complexity:       complexity,
		Alternatives:     alts,
		EstimatedCost:    estCost,
		Capabilities:     winner.Tags,
		FallbackOptions:  fallbacks,
		ConfidenceScore:  0.94,
		Timestamp:        time.Now().UTC(),
	}, nil
}

// ConvertToDomain converts a RoutingDecision to the server's existing format if needed.
func (rd *RoutingDecision) Summary() string {
	return fmt.Sprintf("[%s / %s] %s", rd.SelectedProvider, rd.SelectedModel, rd.Reason)
}

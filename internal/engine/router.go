package engine

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"kodadev.in/koda/internal/domain"
	"kodadev.in/koda/internal/provider"
)

// Strictly Permitted KIO Model & Provider Identifiers
const (
	ModelSonarPro          = "sonar-pro"
	ModelClaudeHaiku       = "claude-haiku-5.5"
	ModelGeminiFlash       = "gemini-3.5-flash"
	ModelGPT41             = "gpt-4.1"
	ModelDeepSeekFlash     = "deepseek-v4.1-flash-1017"
	ModelDiagnosticSandbox = "koda-sandbox-v1"

	ProviderPerplexity = "perplexity"
	ProviderClaude     = "claude"
	ProviderGemini     = "gemini"
	ProviderChatGPT    = "chatgpt"
	ProviderDeepSeek   = "deepseek"
	ProviderSandbox    = "sandbox"
)

// PermittedSpecialistModels contains the strictly permitted models in KIO.
var PermittedSpecialistModels = map[string]string{
	ModelSonarPro:          ProviderPerplexity,
	ModelClaudeHaiku:       ProviderClaude,
	ModelGeminiFlash:       ProviderGemini,
	ModelGPT41:             ProviderChatGPT,
	ModelDeepSeekFlash:     ProviderDeepSeek,
	ModelDiagnosticSandbox: ProviderSandbox,
}

// IsPermittedModel checks whether a model ID is allowed in KIO.
func IsPermittedModel(modelID string) bool {
	_, ok := PermittedSpecialistModels[modelID]
	return ok
}

var (
	ErrManualProviderUnavailable = errors.New("requested manual provider is unavailable or unhealthy")
	ErrManualModelNotFound       = errors.New("requested manual model was not found in capability registry")
	ErrManualSelectionRequired   = errors.New("manual mode requires explicit provider and model specification")
	ErrUnsupportedModel          = errors.New("requested model is not in the permitted KIO registry")
	ErrInvalidClassification     = errors.New("ai classifier returned invalid structured data")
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
		// 1. Research: Perplexity Sonar Pro
		{
			ProviderID:       ProviderPerplexity,
			ModelID:          ModelSonarPro,
			DisplayName:      "Sonar Pro",
			CodingScore:      78,
			ResearchScore:    99,
			ReasoningScore:   88,
			DesignScore:      75,
			VisionSupport:    false,
			ToolCallSupport:  true,
			StreamingSupport: true,
			ContextLimit:     128000,
			MaxOutput:        8192,
			InputCostPerM:    1000,
			OutputCostPerM:   1000,
			Available:        true,
			ReliabilityScore: 0.99,
			Tags:             []string{"research", "live_web", "citations"},
		},

		// 2. Design and Creative UI: Anthropic Claude Haiku 5.5
		{
			ProviderID:       ProviderClaude,
			ModelID:          ModelClaudeHaiku,
			DisplayName:      "Claude Haiku 5.5",
			CodingScore:      94,
			ResearchScore:    86,
			ReasoningScore:   92,
			DesignScore:      98,
			VisionSupport:    true,
			ToolCallSupport:  true,
			StreamingSupport: true,
			ContextLimit:     200000,
			MaxOutput:        8192,
			InputCostPerM:    800,
			OutputCostPerM:   4000,
			Available:        true,
			ReliabilityScore: 0.99,
			Tags:             []string{"design", "ui_ux", "creative"},
		},

		// 3. General Conversation & Classification: Google Gemini 3.5 Flash
		{
			ProviderID:       ProviderGemini,
			ModelID:          ModelGeminiFlash,
			DisplayName:      "Gemini 3.5 Flash",
			CodingScore:      88,
			ResearchScore:    88,
			ReasoningScore:   89,
			DesignScore:      86,
			VisionSupport:    true,
			ToolCallSupport:  true,
			StreamingSupport: true,
			ContextLimit:     1048576,
			MaxOutput:        8192,
			InputCostPerM:    100,
			OutputCostPerM:   400,
			Available:        true,
			ReliabilityScore: 0.99,
			Tags:             []string{"general", "fast", "multimodal", "classification"},
		},

		// 4. Programming and Coding: OpenAI GPT-4.1
		{
			ProviderID:       ProviderChatGPT,
			ModelID:          ModelGPT41,
			DisplayName:      "GPT-4.1",
			CodingScore:      98,
			ResearchScore:    90,
			ReasoningScore:   95,
			DesignScore:      90,
			VisionSupport:    true,
			ToolCallSupport:  true,
			StreamingSupport: true,
			ContextLimit:     128000,
			MaxOutput:        8192,
			InputCostPerM:    2000,
			OutputCostPerM:   8000,
			Available:        true,
			ReliabilityScore: 0.99,
			Tags:             []string{"coding", "software_engineering", "full_stack"},
		},

		// 5. Mathematics and Reasoning: DeepSeek V4.1 Flash
		{
			ProviderID:       ProviderDeepSeek,
			ModelID:          ModelDeepSeekFlash,
			DisplayName:      "DeepSeek V4.1 Flash",
			CodingScore:      94,
			ResearchScore:    85,
			ReasoningScore:   99,
			DesignScore:      80,
			VisionSupport:    false,
			ToolCallSupport:  true,
			StreamingSupport: true,
			ContextLimit:     128000,
			MaxOutput:        8192,
			InputCostPerM:    200,
			OutputCostPerM:   600,
			Available:        true,
			ReliabilityScore: 0.99,
			Tags:             []string{"math_logic", "deep_reasoning", "algorithms"},
		},

		// 6. Diagnostic Sandbox (Zero-Cost Local Baseline for Unit Testing)
		{
			ProviderID:       ProviderSandbox,
			ModelID:          ModelDiagnosticSandbox,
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

// RequiredSpecialistForIntent returns the strictly permitted provider and model for a given intent.
// Model routing rules:
// - General conversation -> Gemini 3.5 Flash ONLY (gemini/gemini-3.5-flash)
// - Research -> Perplexity Sonar Pro ONLY (perplexity/sonar-pro)
// - Design / creative UI -> Claude Haiku 5.5 ONLY (claude/claude-haiku-5.5)
// - Programming -> OpenAI GPT-4.1 ONLY (chatgpt/gpt-4.1)
// - Math / reasoning -> DeepSeek V4.1 Flash ONLY (deepseek/deepseek-v4.1-flash-1017)
func RequiredSpecialistForIntent(intent TaskIntent) (providerID, modelID string) {
	switch intent {
	case IntentResearch:
		return ProviderPerplexity, ModelSonarPro
	case IntentDesign:
		return ProviderClaude, ModelClaudeHaiku
	case IntentCoding, IntentComplexProject:
		return ProviderChatGPT, ModelGPT41
	case IntentMathLogic, IntentAnalysis:
		return ProviderDeepSeek, ModelDeepSeekFlash
	case IntentGeneral:
		return ProviderGemini, ModelGeminiFlash
	default:
		return ProviderGemini, ModelGeminiFlash
	}
}

// AnalyzeIntent inspects the user prompt and context to determine intent and complexity.
func (ar *AutonomousRouter) AnalyzeIntent(goal string, contextItemsCount int) (TaskIntent, ComplexityLevel) {
	lower := strings.ToLower(strings.TrimSpace(goal))

	// 1. General Conversation / Self-Explanation / Meta / Greetings (must be evaluated before coding to avoid false positives on words like 'architecture' or 'go')
	if strings.Contains(lower, "who are you") || strings.Contains(lower, "what are you") ||
		strings.Contains(lower, "what can you do") || strings.Contains(lower, "introduce yourself") ||
		strings.Contains(lower, "explain koda") || strings.Contains(lower, "about koda") ||
		strings.Contains(lower, "koda's architecture") || strings.Contains(lower, "how do you choose") ||
		strings.Contains(lower, "how do you select") || strings.Contains(lower, "how koda chooses") ||
		strings.Contains(lower, "explain your architecture") || strings.Contains(lower, "explain your capabilities") ||
		strings.Contains(lower, "tell me about yourself") || strings.Contains(lower, "what is koda") ||
		strings.Contains(lower, "hello") || strings.Contains(lower, "hi koda") || strings.Contains(lower, "hey koda") ||
		lower == "hi" || lower == "hey" || lower == "hello" || lower == "help" {
		return IntentGeneral, ComplexityLow
	}

	// 2. Complex multi-stage projects
	if (strings.Contains(lower, "build") && (strings.Contains(lower, "website") || strings.Contains(lower, "app") || strings.Contains(lower, "system"))) ||
		strings.Contains(lower, "research and build") ||
		strings.Contains(lower, "audit and fix") ||
		strings.Contains(lower, "full stack") ||
		strings.Contains(lower, "end-to-end") {
		return IntentComplexProject, ComplexityHigh
	}

	// 3. UI/UX & Frontend Design (landing pages, web design, creative UI, styling)
	if strings.Contains(lower, "landing page") || strings.Contains(lower, "landingpage") ||
		strings.Contains(lower, "landing-page") || strings.Contains(lower, "homepage") ||
		strings.Contains(lower, "webpage") || strings.Contains(lower, "website design") ||
		strings.Contains(lower, "page design") || strings.Contains(lower, "mockup") ||
		strings.Contains(lower, "wireframe") || strings.Contains(lower, "hero section") ||
		strings.Contains(lower, "ui design") || strings.Contains(lower, "ux design") ||
		strings.Contains(lower, "creative ui") || strings.Contains(lower, "color scheme") ||
		strings.Contains(lower, "theme design") || strings.Contains(lower, "figma") ||
		strings.Contains(lower, "portfolio page") || strings.Contains(lower, "dashboard design") ||
		(strings.Contains(lower, "design") && (strings.Contains(lower, "page") || strings.Contains(lower, "site") || strings.Contains(lower, "ui") || strings.Contains(lower, "ux") || strings.Contains(lower, "screen") || strings.Contains(lower, "view") || strings.Contains(lower, "interface") || strings.Contains(lower, "layout") || strings.Contains(lower, "card") || strings.Contains(lower, "component"))) {
		return IntentDesign, ComplexityMedium
	}

	// 4. Live Web Research & Citations
	if strings.Contains(lower, "search") || strings.Contains(lower, "latest news") ||
		strings.Contains(lower, "who is") || strings.Contains(lower, "find information") ||
		strings.Contains(lower, "research") || strings.Contains(lower, "current price") ||
		strings.Contains(lower, "news today") || strings.Contains(lower, "price today") ||
		strings.Contains(lower, "today's") || strings.Contains(lower, "citations") ||
		strings.Contains(lower, "web search") || strings.Contains(lower, "recent events") {
		return IntentResearch, ComplexityMedium
	}

	// 5. Mathematical & Formal Reasoning
	if strings.Contains(lower, "calculate") || strings.Contains(lower, "proof") ||
		strings.Contains(lower, "mathematics") || strings.Contains(lower, "math") ||
		strings.Contains(lower, "formula") || strings.Contains(lower, "equation") ||
		strings.Contains(lower, "algorithm complexity") || strings.Contains(lower, "integral") ||
		strings.Contains(lower, "derivative") || strings.Contains(lower, "solve for x") ||
		strings.Contains(lower, "matrix multiplication") || strings.Contains(lower, "eigenvalue") {
		return IntentMathLogic, ComplexityHigh
	}

	// 6. Coding & Software Engineering
	if strings.Contains(lower, "code") || strings.Contains(lower, "refactor") ||
		strings.Contains(lower, "debug") || strings.Contains(lower, "golang") ||
		strings.Contains(lower, "python") || strings.Contains(lower, "typescript") ||
		strings.Contains(lower, "javascript") || strings.Contains(lower, "sql query") ||
		strings.Contains(lower, "sql") || strings.Contains(lower, "database schema") ||
		strings.Contains(lower, "write a function") || strings.Contains(lower, "write code") ||
		strings.Contains(lower, "implement algorithm") || strings.Contains(lower, "in go") ||
		strings.Contains(lower, "go worker") || strings.Contains(lower, "go code") ||
		strings.Contains(lower, "go package") || strings.Contains(lower, "go routine") ||
		strings.Contains(lower, "in python") || strings.Contains(lower, "in typescript") ||
		strings.Contains(lower, "goroutine") || strings.Contains(lower, "concurrency") ||
		strings.Contains(lower, "worker pool") || strings.Contains(lower, "waitgroup") ||
		strings.Contains(lower, "channel") || strings.Contains(lower, "mutex") ||
		strings.Contains(lower, "rest api") || strings.Contains(lower, "api endpoint") ||
		strings.Contains(lower, "dockerfile") || strings.Contains(lower, "unit test") ||
		strings.Contains(lower, "compiler error") || strings.Contains(lower, "stack trace") ||
		strings.Contains(lower, "pull request") || strings.Contains(lower, "byzantine") ||
		strings.Contains(lower, "distributed consensus") || strings.Contains(lower, "software architecture") ||
		strings.Contains(lower, "system architecture") || strings.Contains(lower, "programming") ||
		strings.Contains(lower, "function") || strings.Contains(lower, "script") ||
		strings.Contains(lower, "algorithm") {
		comp := ComplexityMedium
		if strings.Contains(lower, "distributed") || strings.Contains(lower, "concurrency") || strings.Contains(lower, "consensus") || strings.Contains(lower, "architecture") || strings.Contains(lower, "high-throughput") {
			comp = ComplexityHigh
		}
		return IntentCoding, comp
	}

	// 7. Deep Analysis & Synthesis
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

// IsAmbiguous determines if a prompt has conflicting or ambiguous signals that justify Level 2 AI classification.
func (ar *AutonomousRouter) IsAmbiguous(goal string) bool {
	lower := strings.ToLower(strings.TrimSpace(goal))
	intentsFound := 0
	if strings.Contains(lower, "search") || strings.Contains(lower, "research") || strings.Contains(lower, "who is") || strings.Contains(lower, "news") {
		intentsFound++
	}
	if strings.Contains(lower, "design") || strings.Contains(lower, "ui") || strings.Contains(lower, "ux") || strings.Contains(lower, "css") || strings.Contains(lower, "wireframe") {
		intentsFound++
	}
	if strings.Contains(lower, "code") || strings.Contains(lower, "implement") || strings.Contains(lower, "function") || strings.Contains(lower, "program") || strings.Contains(lower, "golang") || strings.Contains(lower, "python") {
		intentsFound++
	}
	if strings.Contains(lower, "math") || strings.Contains(lower, "calculate") || strings.Contains(lower, "equation") || strings.Contains(lower, "proof") || strings.Contains(lower, "formula") {
		intentsFound++
	}
	return intentsFound > 1 || strings.Contains(lower, "maybe") || strings.Contains(lower, "either") || strings.Contains(lower, "hybrid") || strings.Contains(lower, "compare and")
}

// ClassifyIntentAI uses Gemini 3.5 Flash through the provided authenticated adapter to classify ambiguous intents.
func (ar *AutonomousRouter) ClassifyIntentAI(ctx context.Context, prompt string, adapter provider.ProviderAdapter) (*AIClassification, error) {
	if adapter == nil {
		return nil, errors.New("no provider adapter provided for AI classification")
	}

	systemPrompt := `You are the Koda Intelligence Orchestrator (KIO) intent classification engine.
Analyze the user request and return a JSON object with this exact structure:
{
  "primary_intent": "general" | "coding" | "research" | "design" | "math_logic" | "analysis" | "complex_project",
  "secondary_intents": ["general" | "coding" | "research" | "design" | "math_logic" | "analysis"],
  "complexity": "low" | "medium" | "high",
  "required_capabilities": ["research", "design", "coding", "math_logic", "general"],
  "required_specialists": ["sonar-pro" | "claude-haiku-5.5" | "gemini-3.5-flash" | "gpt-4.1" | "deepseek-v4.1-flash-1017"],
  "collaboration_necessary": boolean,
  "research_necessary": boolean,
  "planning_necessary": boolean,
  "confidence": 0.95,
  "reasoning": "Brief explanation"
}

STRICT RULE: The only permitted model IDs for required_specialists are:
- "sonar-pro" (Research, web retrieval, citations)
- "claude-haiku-5.5" (Design, frontend UI/UX, creative direction)
- "gemini-3.5-flash" (General conversation, fast triage)
- "gpt-4.1" (Programming, coding, software engineering)
- "deepseek-v4.1-flash-1017" (Mathematics, formal logic, algorithmic proofs)

Never invent or return any other model identifier. Respond ONLY with valid parseable JSON.`

	var contentBuf strings.Builder
	req := provider.CompletionRequest{
		ProviderID:   ProviderGemini,
		ModelID:      ModelGeminiFlash,
		SystemPrompt: systemPrompt,
		Messages: []domain.Message{
			{
				Role:      domain.RoleUser,
				Content:   fmt.Sprintf("Classify the following user request:\n%s", prompt),
				CreatedAt: time.Now().UTC(),
			},
		},
	}

	_, err := adapter.StreamCompletion(ctx, req, func(chunk string) error {
		contentBuf.WriteString(chunk)
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("ai classification turn failed: %w", err)
	}

	content := strings.TrimSpace(contentBuf.String())
	if strings.HasPrefix(content, "```json") {
		content = strings.TrimPrefix(content, "```json")
		content = strings.TrimSuffix(content, "```")
		content = strings.TrimSpace(content)
	} else if strings.HasPrefix(content, "```") {
		content = strings.TrimPrefix(content, "```")
		content = strings.TrimSuffix(content, "```")
		content = strings.TrimSpace(content)
	}

	var classification AIClassification
	if err := json.Unmarshal([]byte(content), &classification); err != nil {
		return nil, fmt.Errorf("%w: %v (raw content: %s)", ErrInvalidClassification, err, content)
	}

	sanitizedSpecialists := make([]string, 0, len(classification.RequiredSpecialists))
	for _, spec := range classification.RequiredSpecialists {
		trimmedSpec := strings.TrimSpace(spec)
		if IsPermittedModel(trimmedSpec) {
			sanitizedSpecialists = append(sanitizedSpecialists, trimmedSpec)
		}
	}
	classification.RequiredSpecialists = sanitizedSpecialists

	return &classification, nil
}

// AnalyzeIntentHybrid implements the 3-level decision engine:
// Level 1: Deterministic rules for obvious requests
// Level 2: AI Classification via Gemini 3.5 Flash for ambiguous requests
func (ar *AutonomousRouter) AnalyzeIntentHybrid(ctx context.Context, goal string, contextItemsCount int, adapter provider.ProviderAdapter) (TaskIntent, ComplexityLevel, *AIClassification) {
	detIntent, detComplexity := ar.AnalyzeIntent(goal, contextItemsCount)

	if adapter != nil && (ar.IsAmbiguous(goal) || detIntent == IntentComplexProject) {
		aiClass, err := ar.ClassifyIntentAI(ctx, goal, adapter)
		if err == nil && aiClass != nil && aiClass.PrimaryIntent != "" {
			return aiClass.PrimaryIntent, aiClass.Complexity, aiClass
		}
	}

	return detIntent, detComplexity, nil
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

	// 2. Autonomous Selection Matrix (Strict Specialist Assignment: NO silent substitution)
	reqProvider, reqModel := RequiredSpecialistForIntent(intent)
	winner, ok := ar.registry.GetModel(reqProvider, reqModel)
	if !ok {
		return RoutingDecision{
			SelectedProvider: reqProvider,
			SelectedModel:    reqModel,
			TaskIntent:       intent,
			Complexity:       complexity,
			Timestamp:        time.Now().UTC(),
		}, fmt.Errorf("required specialist model %s/%s for %s intent is not registered: %w", reqProvider, reqModel, intent, ErrUnsupportedModel)
	}

	if !winner.Available || !ar.registry.IsProviderHealthy(reqProvider) {
		return RoutingDecision{
			SelectedProvider: reqProvider,
			SelectedModel:    reqModel,
			TaskIntent:       intent,
			Complexity:       complexity,
			Timestamp:        time.Now().UTC(),
		}, fmt.Errorf("required specialist model %s/%s for %s intent is currently unavailable: silent substitution is disabled", reqProvider, reqModel, intent)
	}

	if isAllowed != nil && !isAllowed(reqProvider, reqModel) {
		return RoutingDecision{
			SelectedProvider: reqProvider,
			SelectedModel:    reqModel,
			TaskIntent:       intent,
			Complexity:       complexity,
			Timestamp:        time.Now().UTC(),
		}, fmt.Errorf("required specialist model %s/%s for %s intent is not configured or disabled in settings: silent substitution is disabled", reqProvider, reqModel, intent)
	}

	alts := ar.suggestAlternatives(intent)
	reason := fmt.Sprintf("Autonomous Engine strictly assigned specialist %s (%s) for %s intent.",
		winner.DisplayName, winner.ProviderID, strings.ToUpper(string(intent)))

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
		FallbackOptions:  []string{},
		ConfidenceScore:  0.98,
		Timestamp:        time.Now().UTC(),
	}, nil
}

// ConvertToDomain converts a RoutingDecision to the server's existing format if needed.
func (rd *RoutingDecision) Summary() string {
	return fmt.Sprintf("[%s / %s] %s", rd.SelectedProvider, rd.SelectedModel, rd.Reason)
}

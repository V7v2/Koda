package billing

import (
	"math"
	"strings"
	"sync"
)

const CurrentPricingVersion = "2026.11-v1"

// ModelPricing defines the credit calculation rules for a specific provider model.
type ModelPricing struct {
	Provider            string `json:"provider"`
	Model               string `json:"model"`
	InputCostPerM       int64  `json:"inputCostPerM"`       // Base credits per 1,000,000 input tokens
	OutputCostPerM      int64  `json:"outputCostPerM"`      // Base credits per 1,000,000 output tokens
	CachedInputCostPerM int64  `json:"cachedInputCostPerM"` // Discounted credits for cached input tokens
	MarkupPercent       int64  `json:"markupPercent"`       // Platform margin percentage (e.g. 20)
	DefaultMaxOutput    int64  `json:"defaultMaxOutput"`    // Default max output tokens for worst-case buffer
	PricingVersion      string `json:"pricingVersion"`
	Active              bool   `json:"active"`
}

// PricingEngine manages active model pricing tables and performs integer billing calculations.
type PricingEngine struct {
	mu    sync.RWMutex
	rules map[string]ModelPricing // key: "provider/model"
}

// NewPricingEngine initializes the default pricing rules for all Koda supported models.
func NewPricingEngine() *PricingEngine {
	pe := &PricingEngine{
		rules: make(map[string]ModelPricing),
	}
	pe.loadDefaultRules()
	return pe
}

func (pe *PricingEngine) loadDefaultRules() {
	defaults := []ModelPricing{
		// 1. Google Gemini (high throughput, cost efficient)
		{
			Provider:            "gemini",
			Model:               "gemini-2.0-flash",
			InputCostPerM:       100, // $0.10 / 1M tokens -> 100 credits
			OutputCostPerM:      400, // $0.40 / 1M tokens -> 400 credits
			CachedInputCostPerM: 25,
			MarkupPercent:       20,
			DefaultMaxOutput:    4096,
			PricingVersion:      CurrentPricingVersion,
			Active:              true,
		},
		{
			Provider:            "gemini",
			Model:               "gemini-2.5-pro",
			InputCostPerM:       1250, // $1.25 / 1M tokens
			OutputCostPerM:      5000, // $5.00 / 1M tokens
			CachedInputCostPerM: 312,
			MarkupPercent:       20,
			DefaultMaxOutput:    8192,
			PricingVersion:      CurrentPricingVersion,
			Active:              true,
		},
		{
			Provider:            "gemini",
			Model:               "gemini-1.5-pro",
			InputCostPerM:       1250,
			OutputCostPerM:      5000,
			CachedInputCostPerM: 312,
			MarkupPercent:       20,
			DefaultMaxOutput:    4096,
			PricingVersion:      CurrentPricingVersion,
			Active:              true,
		},
		{
			Provider:            "gemini",
			Model:               "gemini-1.5-flash",
			InputCostPerM:       75,
			OutputCostPerM:      300,
			CachedInputCostPerM: 18,
			MarkupPercent:       20,
			DefaultMaxOutput:    4096,
			PricingVersion:      CurrentPricingVersion,
			Active:              true,
		},

		// 2. OpenAI (GPT-4o, GPT-4o-mini, o3-mini)
		{
			Provider:            "openai",
			Model:               "gpt-4o",
			InputCostPerM:       2500,  // $2.50 / 1M tokens -> 2500 credits
			OutputCostPerM:      10000, // $10.00 / 1M tokens -> 10000 credits
			CachedInputCostPerM: 1250,
			MarkupPercent:       20,
			DefaultMaxOutput:    4096,
			PricingVersion:      CurrentPricingVersion,
			Active:              true,
		},
		{
			Provider:            "openai",
			Model:               "gpt-4o-mini",
			InputCostPerM:       150,
			OutputCostPerM:      600,
			CachedInputCostPerM: 75,
			MarkupPercent:       20,
			DefaultMaxOutput:    4096,
			PricingVersion:      CurrentPricingVersion,
			Active:              true,
		},
		{
			Provider:            "openai",
			Model:               "o3-mini",
			InputCostPerM:       1100,
			OutputCostPerM:      4400,
			CachedInputCostPerM: 550,
			MarkupPercent:       20,
			DefaultMaxOutput:    4096,
			PricingVersion:      CurrentPricingVersion,
			Active:              true,
		},

		// 3. Anthropic (Claude 3.7 Sonnet, Claude 3.5 Haiku)
		{
			Provider:            "claude",
			Model:               "claude-3-7-sonnet-latest",
			InputCostPerM:       3000,  // $3.00 / 1M tokens
			OutputCostPerM:      15000, // $15.00 / 1M tokens
			CachedInputCostPerM: 300,   // Prompt caching 90% discount
			MarkupPercent:       20,
			DefaultMaxOutput:    4096,
			PricingVersion:      CurrentPricingVersion,
			Active:              true,
		},
		{
			Provider:            "claude",
			Model:               "claude-3-5-haiku-latest",
			InputCostPerM:       800,
			OutputCostPerM:      4000,
			CachedInputCostPerM: 80,
			MarkupPercent:       20,
			DefaultMaxOutput:    4096,
			PricingVersion:      CurrentPricingVersion,
			Active:              true,
		},

		// 4. Perplexity (Sonar Search Models)
		{
			Provider:            "perplexity",
			Model:               "sonar-pro",
			InputCostPerM:       3000,
			OutputCostPerM:      15000,
			CachedInputCostPerM: 1500,
			MarkupPercent:       20,
			DefaultMaxOutput:    4096,
			PricingVersion:      CurrentPricingVersion,
			Active:              true,
		},
		{
			Provider:            "perplexity",
			Model:               "sonar",
			InputCostPerM:       1000,
			OutputCostPerM:      1000,
			CachedInputCostPerM: 500,
			MarkupPercent:       20,
			DefaultMaxOutput:    4096,
			PricingVersion:      CurrentPricingVersion,
			Active:              true,
		},

		// 5. Offline Diagnostic Sandbox (Always 0 credits / 100% Free)
		{
			Provider:            "koda-sandbox",
			Model:               "koda-diagnostic-v1",
			InputCostPerM:       0,
			OutputCostPerM:      0,
			CachedInputCostPerM: 0,
			MarkupPercent:       0,
			DefaultMaxOutput:    4096,
			PricingVersion:      CurrentPricingVersion,
			Active:              true,
		},
		{
			Provider:            "koda-sandbox",
			Model:               "koda-critic-v1",
			InputCostPerM:       0,
			OutputCostPerM:      0,
			CachedInputCostPerM: 0,
			MarkupPercent:       0,
			DefaultMaxOutput:    4096,
			PricingVersion:      CurrentPricingVersion,
			Active:              true,
		},
		{
			Provider:            "koda-sandbox",
			Model:               "koda-synthesizer-v1",
			InputCostPerM:       0,
			OutputCostPerM:      0,
			CachedInputCostPerM: 0,
			MarkupPercent:       0,
			DefaultMaxOutput:    4096,
			PricingVersion:      CurrentPricingVersion,
			Active:              true,
		},
	}

	for _, rule := range defaults {
		key := strings.ToLower(rule.Provider + "/" + rule.Model)
		pe.rules[key] = rule
	}
}

// GetPricing retrieves pricing rules for a given provider and model.
// Falls back to a safe baseline if specific model is unlisted.
func (pe *PricingEngine) GetPricing(provider, model string) ModelPricing {
	pe.mu.RLock()
	defer pe.mu.RUnlock()

	key := strings.ToLower(provider + "/" + model)
	if rule, ok := pe.rules[key]; ok && rule.Active {
		return rule
	}

	// Provider-level fallback
	for _, rule := range pe.rules {
		if strings.EqualFold(rule.Provider, provider) && rule.Active {
			return rule
		}
	}

	// Safe conservative default
	return ModelPricing{
		Provider:         provider,
		Model:            model,
		InputCostPerM:    1500,
		OutputCostPerM:   6000,
		MarkupPercent:    20,
		DefaultMaxOutput: 4096,
		PricingVersion:   CurrentPricingVersion,
		Active:           true,
	}
}

// CalculateMaxReservation computes the upper-bound credit reservation required before sending a request.
// It reserves against prompt input tokens + worst-case maximum output tokens with markup.
func (pe *PricingEngine) CalculateMaxReservation(provider, model string, estimatedPromptTokens int64) int64 {
	rule := pe.GetPricing(provider, model)
	if rule.InputCostPerM == 0 && rule.OutputCostPerM == 0 {
		return 0 // Free tier / Sandbox
	}

	if estimatedPromptTokens < 1 {
		estimatedPromptTokens = 1
	}
	maxOutput := rule.DefaultMaxOutput
	if maxOutput < 512 {
		maxOutput = 4096
	}

	// Input portion: (tokens * rate) / 1,000,000
	rawInputCost := float64(estimatedPromptTokens*rule.InputCostPerM) / 1000000.0
	// Output portion: worst case maximum allowed output
	rawOutputCost := float64(maxOutput*rule.OutputCostPerM) / 1000000.0

	totalRaw := (rawInputCost + rawOutputCost) * (1.0 + float64(rule.MarkupPercent)/100.0)

	// Ceil to nearest integer credit with minimum buffer of 1
	reserved := int64(math.Ceil(totalRaw))
	if reserved < 1 {
		reserved = 1
	}
	return reserved
}

// CalculateActualCharge computes the final credit consumption based on verified token counts.
// Never uses floating-point arithmetic in persisted ledger records.
func (pe *PricingEngine) CalculateActualCharge(provider, model string, inputTokens, outputTokens, cachedTokens int64) (int64, string) {
	rule := pe.GetPricing(provider, model)
	if rule.InputCostPerM == 0 && rule.OutputCostPerM == 0 {
		return 0, rule.PricingVersion
	}

	// Net regular input tokens (excluding cached)
	regularInput := inputTokens - cachedTokens
	if regularInput < 0 {
		regularInput = 0
	}

	inputCost := float64(regularInput*rule.InputCostPerM) / 1000000.0
	cachedCost := float64(cachedTokens*rule.CachedInputCostPerM) / 1000000.0
	outputCost := float64(outputTokens*rule.OutputCostPerM) / 1000000.0

	subtotal := (inputCost + cachedCost + outputCost) * (1.0 + float64(rule.MarkupPercent)/100.0)

	// Round up to integer credit; minimum 1 credit for completed billable turns
	credits := int64(math.Ceil(subtotal))
	if credits < 1 && (inputTokens > 0 || outputTokens > 0) {
		credits = 1
	}
	return credits, rule.PricingVersion
}

// ListAllPricing returns all active model pricing rules for public /api/pricing inquiry.
func (pe *PricingEngine) ListAllPricing() []ModelPricing {
	pe.mu.RLock()
	defer pe.mu.RUnlock()

	var result []ModelPricing
	for _, rule := range pe.rules {
		if rule.Active {
			result = append(result, rule)
		}
	}
	return result
}

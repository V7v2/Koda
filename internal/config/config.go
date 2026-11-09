package config

import (
	"bufio"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

// Config holds server-only runtime configuration and provider credentials.
// Credentials must never be serialized to client responses.
type Config struct {
	Host                    string   `json:"-"`
	Port                    int      `json:"-"`
	DataDir                 string   `json:"-"`
	OpenAIAPIKey            string   `json:"-"`
	OpenAIBaseURL           string   `json:"-"`
	AnthropicAPIKey         string   `json:"-"`
	AnthropicBaseURL        string   `json:"-"`
	GeminiAPIKey            string   `json:"-"`
	GeminiBaseURL           string   `json:"-"`
	DeepSeekAPIKey          string   `json:"-"`
	DeepSeekBaseURL         string   `json:"-"`
	GrokAPIKey              string   `json:"-"`
	GrokBaseURL             string   `json:"-"`
	PerplexityAPIKey        string   `json:"-"`
	PerplexityBaseURL       string   `json:"-"`
	MistralAPIKey           string   `json:"-"`
	MistralBaseURL          string   `json:"-"`
	MetaAPIKey              string   `json:"-"`
	MetaBaseURL             string   `json:"-"`
	GoogleClientID          string   `json:"-"`
	GoogleClientSecret      string   `json:"-"`
	GoogleRedirectURL       string   `json:"-"`
	RazorpayKeyID           string   `json:"-"`
	RazorpayKeySecret       string   `json:"-"`
	RazorpayWebhookSecret   string   `json:"-"`
	DatabaseURL             string   `json:"-"`
	AllowedHosts            []string `json:"-"`
	OperatorToken           string   `json:"-"`
	Environment             string   `json:"-"`
	EnableSimulatedPayments bool     `json:"-"`
}

// SafeRuntimeSummary is safe to expose to the workspace UI. It contains zero secret material.
type SafeRuntimeSummary struct {
	ProductDomain            string            `json:"productDomain"`
	Version                  string            `json:"version"`
	BindAddress              string            `json:"bindAddress"`
	DataDir                  string            `json:"dataDir"`
	GoogleAuthConfigured     bool              `json:"googleAuthConfigured"`
	PaymentGatewayConfigured bool              `json:"paymentGatewayConfigured"`
	DatabaseConfigured       bool              `json:"databaseConfigured"`
	ProviderCredentials      map[string]bool   `json:"providerCredentials"`
	ProviderEnvVars          map[string]string `json:"providerEnvVars"`
}

// Load reads optional .env file from the given directory and merges environment variables.
// Existing process environment variables take precedence over .env file entries.
func Load(workDir string) Config {
	if workDir != "" {
		loadDotEnv(filepath.Join(workDir, ".env"))
	}
	loadDotEnv(".env")

	host := strings.TrimSpace(os.Getenv("KODA_HOST"))
	if host == "" {
		if os.Getenv("PORT") != "" {
			host = "0.0.0.0"
		} else {
			host = "127.0.0.1"
		}
	}

	port := 8420
	if rawPort := strings.TrimSpace(os.Getenv("KODA_PORT")); rawPort != "" {
		if parsed, err := strconv.Atoi(rawPort); err == nil && parsed > 0 && parsed <= 65535 {
			port = parsed
		}
	} else if rawPort := strings.TrimSpace(os.Getenv("PORT")); rawPort != "" {
		if parsed, err := strconv.Atoi(rawPort); err == nil && parsed > 0 && parsed <= 65535 {
			port = parsed
		}
	}

	dataDir := strings.TrimSpace(os.Getenv("KODA_DATA_DIR"))
	if dataDir == "" {
		if workDir != "" {
			dataDir = filepath.Join(workDir, ".koda", "data")
		} else {
			dataDir = filepath.Join(".koda", "data")
		}
	}

	openAIBase := strings.TrimRight(strings.TrimSpace(os.Getenv("OPENAI_BASE_URL")), "/")
	if openAIBase == "" {
		openAIBase = "https://api.openai.com/v1"
	}

	anthropicBase := strings.TrimRight(strings.TrimSpace(os.Getenv("ANTHROPIC_BASE_URL")), "/")
	if anthropicBase == "" {
		anthropicBase = "https://api.anthropic.com/v1"
	}

	geminiBase := strings.TrimRight(strings.TrimSpace(os.Getenv("GEMINI_BASE_URL")), "/")
	if geminiBase == "" {
		geminiBase = "https://generativelanguage.googleapis.com/v1beta"
	}

	var allowedHosts []string
	if rawAllowed := strings.TrimSpace(os.Getenv("KODA_ALLOWED_HOSTS")); rawAllowed != "" {
		for _, h := range strings.Split(rawAllowed, ",") {
			if trimmed := strings.TrimSpace(h); trimmed != "" {
				allowedHosts = append(allowedHosts, trimmed)
			}
		}
	}

	googleClientID := strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_ID"))
	if googleClientID == "" {
		googleClientID = strings.TrimSpace(os.Getenv("KODA_GOOGLE_CLIENT_ID"))
	}
	googleClientSecret := strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_SECRET"))
	if googleClientSecret == "" {
		googleClientSecret = strings.TrimSpace(os.Getenv("KODA_GOOGLE_CLIENT_SECRET"))
	}
	googleRedirect := strings.TrimSpace(os.Getenv("GOOGLE_REDIRECT_URL"))
	if googleRedirect == "" {
		googleRedirect = strings.TrimSpace(os.Getenv("KODA_GOOGLE_REDIRECT_URL"))
	}
	if googleRedirect == "" {
		googleRedirect = "http://" + host + ":" + strconv.Itoa(port) + "/auth/google/callback"
	}

	metaKey := strings.TrimSpace(os.Getenv("GROQ_API_KEY"))
	if metaKey == "" {
		metaKey = strings.TrimSpace(os.Getenv("META_API_KEY"))
	}
	metaBase := strings.TrimRight(strings.TrimSpace(os.Getenv("GROQ_BASE_URL")), "/")
	if metaBase == "" {
		metaBase = strings.TrimRight(strings.TrimSpace(os.Getenv("META_BASE_URL")), "/")
	}

	env := strings.TrimSpace(os.Getenv("KODA_ENV"))
	if env == "" {
		env = strings.TrimSpace(os.Getenv("APP_ENV"))
	}
	if env == "" {
		env = strings.TrimSpace(os.Getenv("ENV"))
	}
	if env == "" {
		env = "development"
	}

	rawSim := strings.ToLower(strings.TrimSpace(os.Getenv("KODA_ENABLE_SIMULATED_PAYMENTS")))
	if rawSim == "" {
		rawSim = strings.ToLower(strings.TrimSpace(os.Getenv("ENABLE_SIMULATED_PAYMENTS")))
	}
	enableSim := rawSim == "true" || rawSim == "1" || rawSim == "yes"
	if rawSim == "" && env != "production" {
		enableSim = true
	}

	return Config{
		Host:                    host,
		Port:                    port,
		DataDir:                 dataDir,
		Environment:             env,
		EnableSimulatedPayments: enableSim,
		OpenAIAPIKey:            strings.TrimSpace(os.Getenv("OPENAI_API_KEY")),
		OpenAIBaseURL:           openAIBase,
		AnthropicAPIKey:         strings.TrimSpace(os.Getenv("ANTHROPIC_API_KEY")),
		AnthropicBaseURL:        anthropicBase,
		GeminiAPIKey:            strings.TrimSpace(os.Getenv("GEMINI_API_KEY")),
		GeminiBaseURL:           geminiBase,
		DeepSeekAPIKey:          strings.TrimSpace(os.Getenv("DEEPSEEK_API_KEY")),
		DeepSeekBaseURL:         strings.TrimRight(strings.TrimSpace(os.Getenv("DEEPSEEK_BASE_URL")), "/"),
		GrokAPIKey:              strings.TrimSpace(os.Getenv("GROK_API_KEY")),
		GrokBaseURL:             strings.TrimRight(strings.TrimSpace(os.Getenv("GROK_BASE_URL")), "/"),
		PerplexityAPIKey:        strings.TrimSpace(os.Getenv("PERPLEXITY_API_KEY")),
		PerplexityBaseURL:       strings.TrimRight(strings.TrimSpace(os.Getenv("PERPLEXITY_BASE_URL")), "/"),
		MistralAPIKey:           strings.TrimSpace(os.Getenv("MISTRAL_API_KEY")),
		MistralBaseURL:          strings.TrimRight(strings.TrimSpace(os.Getenv("MISTRAL_BASE_URL")), "/"),
		MetaAPIKey:              metaKey,
		MetaBaseURL:             metaBase,
		GoogleClientID:          googleClientID,
		GoogleClientSecret:      googleClientSecret,
		GoogleRedirectURL:       googleRedirect,
		RazorpayKeyID:           strings.TrimSpace(os.Getenv("RAZORPAY_KEY_ID")),
		RazorpayKeySecret:       strings.TrimSpace(os.Getenv("RAZORPAY_KEY_SECRET")),
		RazorpayWebhookSecret:   strings.TrimSpace(os.Getenv("RAZORPAY_WEBHOOK_SECRET")),
		DatabaseURL:             strings.TrimSpace(os.Getenv("DATABASE_URL")),
		AllowedHosts:            allowedHosts,
		OperatorToken:           loadOperatorToken(),
	}
}

// IsProduction reports whether the server is configured in a production environment.
func (c Config) IsProduction() bool {
	env := strings.ToLower(strings.TrimSpace(c.Environment))
	return env == "production" || env == "prod"
}

// AllowSimulatedPayments reports whether simulated payment endpoints and provider are permitted.
// In production, this always returns false regardless of configuration flags.
func (c Config) AllowSimulatedPayments() bool {
	if c.IsProduction() {
		return false
	}
	return c.EnableSimulatedPayments
}

func loadOperatorToken() string {
	tok := strings.TrimSpace(os.Getenv("KODA_OPERATOR_TOKEN"))
	if tok == "" {
		tok = strings.TrimSpace(os.Getenv("OPERATOR_TOKEN"))
	}
	return tok
}

// SafeSummary returns non-sensitive runtime metadata for UI inspection.
func (c Config) SafeSummary() SafeRuntimeSummary {
	dbConfigured := c.DatabaseURL != "" || strings.TrimSpace(os.Getenv("POSTGRES_URL")) != ""
	return SafeRuntimeSummary{
		ProductDomain:            "kodadev.in",
		Version:                  "0.1.0-genesis",
		BindAddress:              c.Host + ":" + strconv.Itoa(c.Port),
		DataDir:                  c.DataDir,
		GoogleAuthConfigured:     c.GoogleClientID != "",
		PaymentGatewayConfigured: c.RazorpayKeyID != "",
		DatabaseConfigured:       dbConfigured,
		ProviderCredentials: map[string]bool{
			"openai":       c.OpenAIAPIKey != "",
			"anthropic":    c.AnthropicAPIKey != "",
			"gemini":       c.GeminiAPIKey != "",
			"deepseek":     c.DeepSeekAPIKey != "",
			"grok":         c.GrokAPIKey != "",
			"perplexity":   c.PerplexityAPIKey != "",
			"mistral":      c.MistralAPIKey != "",
			"meta":         c.MetaAPIKey != "",
			"koda-sandbox": true,
		},
		ProviderEnvVars: map[string]string{
			"openai":       "OPENAI_API_KEY",
			"anthropic":    "ANTHROPIC_API_KEY",
			"gemini":       "GEMINI_API_KEY",
			"deepseek":     "DEEPSEEK_API_KEY",
			"grok":         "GROK_API_KEY",
			"perplexity":   "PERPLEXITY_API_KEY",
			"mistral":      "MISTRAL_API_KEY",
			"meta":         "GROQ_API_KEY",
			"koda-sandbox": "(none required — local diagnostic sandbox)",
		},
	}
}

func loadDotEnv(path string) {
	f, err := os.Open(path)
	if err != nil {
		return
	}
	defer f.Close()

	scanner := bufio.NewScanner(f)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		idx := strings.IndexByte(line, '=')
		if idx <= 0 {
			continue
		}
		key := strings.TrimSpace(line[:idx])
		val := strings.TrimSpace(line[idx+1:])
		val = strings.Trim(val, `"'`)
		if key != "" && os.Getenv(key) == "" {
			_ = os.Setenv(key, val)
		}
	}
}

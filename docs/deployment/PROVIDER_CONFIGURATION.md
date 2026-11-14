# MANAGED AI PROVIDER CONFIGURATION SPECIFICATION

## 1. Managed Model Promise
Koda operates as a fully managed AI execution workspace:
- **Zero Client Setup:** Customers do not need their own API accounts or keys.
- **Provider Isolation:** External provider credentials are configured exclusively on the server.
- **Explainable Autonomous Routing:** Koda chooses the provider and model dynamically based on intent, complexity, and available wallet balance.

---

## 2. Server Environment Variables for Live Providers

| Provider | Environment Variable | Default Base URL | Supported Production Models |
| :--- | :--- | :--- | :--- |
| **OpenAI** | `OPENAI_API_KEY` | `https://api.openai.com/v1` | `gpt-4o`, `gpt-4o-mini`, `o3-mini` |
| **Anthropic** | `ANTHROPIC_API_KEY` | `https://api.anthropic.com/v1` | `claude-3-5-sonnet-20241022`, `claude-3-5-haiku` |
| **Google Gemini** | `GEMINI_API_KEY` | `https://generativelanguage.googleapis.com/v1beta` | `gemini-2.0-flash`, `gemini-1.5-pro` |
| **Perplexity** | `PERPLEXITY_API_KEY` | `https://api.perplexity.ai` | `sonar-large`, `sonar-small` |
| **DeepSeek** | `DEEPSEEK_API_KEY` | `https://api.deepseek.com/v1` | `deepseek-chat`, `deepseek-reasoner` |

---

## 3. Autonomous Routing Selection Matrix
When a user submits a prompt in **Auto** mode (`mode == "auto"`):
1. **Intent & Complexity Analysis:** The prompt is analyzed for code presence, mathematical reasoning, multi-file context, or research requirements.
2. **Fitness Scoring:**
   - Coding intent: `CodingScore*3 + ReasoningScore*2`.
   - Research intent: `ResearchScore*3 + ReasoningScore`.
   - General / Low complexity: prioritizes speed and cost-efficiency.
3. **Health Validation:** Providers with missing credentials or high error rates are filtered out via `ar.registry.IsProviderHealthy(providerID)`.
4. **Affordability Gating:** If the top-scoring candidate requires a credit reservation exceeding the user's available balance, Koda automatically falls back to an affordable healthy model before rejecting the request.
5. **Offline Fallback:** If zero external cloud credentials are configured, Koda safely falls back to the deterministic **Diagnostic Sandbox** (`koda-sandbox-v1`) with honest metadata disclosure.

---

## 4. Manual Model Selection Constraints
When a user sets **Manual** mode:
- The backend honors the user's explicit `provider` and `model`.
- If the requested model is degraded or unconfigured, the router **never silently reroutes** to an alternative. It returns an explicit error (`MANUAL_PROVIDER_UNAVAILABLE`) with suggested alternatives.

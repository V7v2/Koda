# KODA PROJECT STATE — OMNI-ROUTER FULL REWRITE & CONNECTED ACCOUNTS HUB

**Module**: `kodadev.in/koda`  
**Workspace**: `C:\Users\aaran\OneDrive\Desktop\science spectrum allen`  
**Date**: October 17, 2026  
**Status**: Verified & Production-Ready Baseline (Zero BYOK, Zero OpenRouter, Federated OAuth Sessions)  

---

## 1. Executive Summary & Architectural Mandate

Koda has completed a full rewrite into an **Autonomous Omni-Router and Multi-Account Federation Gateway** with **Zero BYOK (Bring Your Own Key)** and **Zero OpenRouter proxies**:
1. **Zero Raw API Keys & Zero Third-Party Proxies**: No OpenRouter middleware, no BYOK error prompts. Koda operates with authenticated account sessions and OAuth bearer tokens stored strictly locally in AES-256-GCM encrypted vaults (`.koda_vault.key`).
2. **Primary Login Identity**: Users authenticate with a primary profile email (`aarancooldki@gmail.com Primary`). This identity serves as the default fallback credential across all supported AI providers if no secondary account is linked.
3. **Multi-Provider Connected Accounts Hub (Vibiz AI Style UI)**:
   - Header with user profile details, primary email indicator, linked secondary emails list, and `+ Add email address` inline form.
   - Connected Accounts section featuring the **Top 6 AI Providers**:
     1. **ChatGPT** (`gpt-4o`, `o3-mini`, `gpt-4.1-mini`)
     2. **Claude** (`claude-3-7-sonnet`, `claude-3-5-sonnet`, `claude-3-5-haiku`)
     3. **Perplexity** (`sonar-pro`, `sonar`, `sonar-reasoning-pro`)
     4. **Gemini** (`gemini-2.0-flash`, `gemini-1.5-pro`, `gemini-2.5-pro`)
     5. **Grok** (`grok-3`, `grok-2`)
     6. **DeepSeek** (`deepseek-reasoner` R1, `deepseek-chat` V3)
   - Each provider row shows the active routing session: either a dedicated secondary connected session (e.g. `work.aaran@company.com`) or fallback to `aarancooldki@gmail.com (Primary)`.
   - Clean `+ Connect account` / `Manage` buttons allowing users to connect and federate secondary accounts.

---

## 2. Omni-Router & Multi-Account Architecture

### A. Local Encrypted Credential Vault (`internal/auth/federation.go`)
- **AES-256-GCM Encryption**: Key stored at `.koda_vault.key` (0600 permissions).
- **Primary Identity Fallback**: Prompts directed to any provider automatically resolve to active secondary accounts; if none exist, they fall back gracefully to the primary identity (`aarancooldki@gmail.com`).
- **Zero Cloud Telemetry**: Raw secrets are never leaked into logs, snapshot exports, or client JSON payloads (`EncryptedSecret` marked `json:"-"` and actively zeroed in `ListAccounts`).
- **Secret Masking**: `MaskSecret(secret)` displays standard prefix/suffix obfuscation.
- **Priority & Rate-Limit Balancing**: Traverses active accounts using priority (1 = highest) and token-bucket usage tracking.

### B. Top 6 Provider Adapters (`internal/provider/`)
- **ChatGPT (`openai.go`)**: Canonical provider ID `chatgpt` (aliased to `openai`), targeting `/v1/chat/completions` with SSE streaming.
- **Claude (`anthropic.go`)**: Canonical provider ID `claude` (aliased to `anthropic`), targeting `/v1/messages` with extended thinking.
- **Perplexity (`perplexity.go`)**: Search-grounded reasoning completions via `https://api.perplexity.ai/chat/completions`.
- **Gemini (`gemini.go`)**: Multimodal 1M–2M token context completions via Google Generative Language SSE.
- **Grok (`grok.go`)**: xAI Grok flagship reasoning completions via `https://api.x.ai/v1/chat/completions`.
- **DeepSeek (`deepseek.go`)**: DeepSeek R1 reasoning and V3 chat completions via `https://api.deepseek.com/chat/completions` with transparent chain-of-thought delta streaming.

### C. Server Endpoints & State (`internal/server/server.go`)
- `GET /api/v1/profile`: Returns active `UserProfile` with linked emails.
- `POST /api/v1/profile/email`: Attaches a secondary email identity.
- `DELETE /api/v1/profile/email/{email}`: Detaches a secondary email identity.
- `GET /api/v1/accounts`: Lists federated provider accounts with masked secrets.
- `POST /api/v1/accounts/connect`: Connects a secondary provider session.
- `GET /api/v1/bootstrap`: Returns runtime summary, profile, providers, and accounts.

---

## 3. Vibiz AI Style Design System (`web/dist/`)

- **Profile Card**:
  - Gradient avatar initial, founder identity, primary email chip with `Primary` badge.
  - Linked secondary email chips with delete controls.
  - Inline `+ Add email address` form.
- **Connected Accounts Grid**:
  - Provider logo with custom brand badges (ChatGPT green, Claude terracotta, Perplexity cyan, Gemini violet, Grok silver, DeepSeek blue).
  - Provider title and model list.
  - Connected session email display with green status dot.
  - Action buttons: `+ Connect account` sheet / `Disconnect`.
- **Connect Sheet**:
  - Select account email identity, subscription tier (Plus, Pro, Team, Enterprise), and session bearer token.

---

## 4. Multi-Platform Build System & Verified Artifacts

Compiled via:
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-all.ps1
```

### Verified Binary Artifacts in `dist/bin/`:
| Platform | Target Binary | Size | SHA-256 Hash |
| :--- | :--- | :--- | :--- |
| **Windows AMD64** | `koda-windows-amd64.exe` | 8.28 MB | `D1E546546A5440B4D4134EE1C9D0A425D361153FD66FB1DBB1CE245BBDB956CF` |
| **Linux AMD64** | `koda-linux-amd64` | 8.06 MB | `9A075CFC13E0A116A2A1BFD0C4B67DA4A8F1E2572F3C6D94D45815A8821E2D1E` |
| **Linux ARM64** | `koda-linux-arm64` | 7.44 MB | `E2FD6DC001BF27C4E908283FE53DA03BAFCAEED3021FE020B31DC88C97404257` |
| **macOS ARM64** | `koda-darwin-arm64` | 7.65 MB | `AE50A2D35519325418C564AB58FFF928B671C45D0FC23956459687747CD23A72` |

---

## 5. Strict Account Gateway (v0-Style Hard Gating)

1. **Zero Account = Zero Generation**:
   - Backend validation in `internal/server/server.go` (`handleStreamMessage` & `handleStreamDebate`) rejects any incoming generation request with `HTTP 428 Precondition Required` (`ACCOUNT_REQUIRED`) if zero active accounts are configured in Vault or if no active account matches the requested provider.
   - Router candidate resolution (`internal/provider/aggregator.go`) strictly resolves targets from active accounts and never manufactures mock targets when federation is active.
   - Debate execution (`internal/agent/consensus.go`) requires active targets and halts if zero targets are available.
2. **v0-Style Modal Overlay & Composer Lock**:
   - When active accounts count is 0, the composer textarea is disabled with placeholder `🔒 Strict Account Gateway: Connect an account to start collaborating...`.
   - The send button is locked with label `🔒 Account Required` (disabled).
   - A non-dismissible, backdrop-blurred modal overlay (`.gateway-overlay-backdrop`) renders on top of the app with Google One-Click Connect and provider session buttons.
   - An inline security warning banner (`.gateway-banner`) renders above the composer dock.
3. **UI/UX Polish**:
   - Feed clearance: `padding-bottom: calc(var(--s-16) + 48px)` ensures messages are never hidden behind the docked composer.
   - 1px hairline trace lines, glowing nodes, and high-contrast consensus cards against obsidian `#090A0F`.

---

## 6. Verification Matrix & Test Results

- **Go Vet**: `go vet ./...` completed with exit code 0.
- **Unit & Integration Tests**: 100% pass across all packages (`go test -count=1 ./...`).
  - `internal/auth`: Vault encryption round-trip, account priority, provider matching, primary fallback resolution.
  - `internal/provider`: Top 6 adapters (ChatGPT, Claude, Perplexity, Gemini, Grok, DeepSeek), SSE streaming, capability matrix.
  - `internal/agent`: Task planner and debate-consensus multi-agent loop.
  - `internal/server`: Profile CRUD endpoints, connected accounts, bootstrap, host/origin security guards, `TestStrictAccountGatewayLockdown` (asserts HTTP 428 `ACCOUNT_REQUIRED` on prompt and debate streams when zero accounts exist, and verifies streaming succeeds once accounts are active).
  - `internal/store`: Persistent state, atomic file commit, profile methods.

---

## 7. Critical Direction Correction & UX Repairs (October 24, 2026)

1. **Product Re-Alignment (Unified External Multi-Model Platform)**:
   - Formally retired the notion of Koda as an offline local LLM chatbot or deterministic diagnostic simulator.
   - Grounded architecture as a multi-model orchestration workspace connecting 12 external AI ecosystems (Google Gemini, OpenAI ChatGPT, Anthropic Claude, DeepSeek, Perplexity, xAI Grok, Microsoft Copilot, Mistral, Meta AI, You.com, Character.AI, Poe).
   - Upstream consumer subscriptions (ChatGPT Plus, Claude Pro, etc.) do not grant API credentials; all provider integrations strictly enforce honest credential boundaries.
2. **UX Problem 1 Resolved (Sandbox Chatbot Behavior)**:
   - Diagnostic sandbox recognizes demonstration prompts (`"Explain the solar system"`, `"who are you"`, `"What is Koda?"`, `"What context is available?"`, `"Calculate 500 divided by 20"`).
   - Unsupported queries honestly explain the simulator boundaries and list demonstration queries.
   - All simulated outputs retain explicit banner labeling.
3. **UX Problem 2 Resolved (Project Inspector Layout Clipping)**:
   - Desktop layout enforces `grid-template-columns: var(--rail-w, 64px) minmax(0, 1fr) minmax(320px, 360px)`.
   - `.vault` enforces `min-width: 320px; box-sizing: border-box; display: flex; flex-direction: column;`.
   - Collapsing cleanly sets column to `0px` and hides content (`display: none !important`), eliminating clipped 40px strips.
   - Added topbar Inspector toggle button for instant show/hide across all viewport sizes.
   - On viewports `< 1024px`, Project Inspector transitions to a slide-over drawer (`transform: translateX(100%)` / `transform: translateX(0)`).
4. **UX Problem 3 Resolved (Safe Markdown Rendering)**:
   - Implemented `renderMarkdownSafe(text)` in `koda-render.js`.
   - Safe HTML pre-escaping prevents XSS vulnerabilities.
   - Accurately renders headings (`#`, `##`, `###`), bold (`**`), italic (`*`), blockquotes (`>`), bullet lists (`-`), inline code (`` ` ``), and code blocks (```` ``` ````).
5. **UX Problem 4 Resolved (Welcome & Empty State)**:
   - Replaced generic placeholder with differentiated welcome states:
     - Sandbox mode presents system architecture overview and clickable demonstration pills.
     - Cloud mode presents multi-provider workspace summary, active provider status, and Account Center quick actions.
6. **Key Validation Probes Implemented**:
   - Added lightweight `ValidateKey(ctx, apiKey)` implementations to `OpenAIAdapter`, `AnthropicAdapter`, `GeminiAdapter`, `DeepSeekAdapter`, `GrokAdapter`, and `PerplexityAdapter`.



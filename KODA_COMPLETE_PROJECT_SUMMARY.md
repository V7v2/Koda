# KODA DEV — COMPLETE PROJECT INTELLIGENCE & STATUS REPORT

> **Investigation Date:** 2026-11-12  
> **Repository Branch:** `koda-2-0` (`a3b0a62`)  
> **Scope & Constraints:** Strictly **read-only** static and local Go-test investigation. No source files, configurations, migrations, Git history, dependencies, environment secrets, or databases were modified or queried remotely. Only this deliverable report (`KODA_COMPLETE_PROJECT_SUMMARY.md`) was written in the repository root.

---

## A. Executive Summary

**Koda Dev** is a full-stack Go + vanilla ES2024 web AI workspace and prepaid billing platform targeting multi-provider LLM chat, cost-pass-through billing in Indian Rupees (INR / micro-paise), and approval-gated autonomous task execution.

**Actual Current State:** Koda Dev is an **advanced, security-hardened pre-production / staging beta**, **not production-ready for multi-tenant public launch**. Between November 6 and November 12, 2026, substantial engineering effort went into building a fail-closed financial accounting core (`internal/billing`), a native Argon2id email/password authentication subsystem (`internal/auth`), a PKCE Google OIDC integration, an integer-precision FX/fee quote engine, PostgreSQL migrations `001`–`010`, and an automated Go test suite (**258 passing unit/HTTP tests**, **10 skipped PostgreSQL integration tests** in the local environment).

However, inspection of the actual code reveals several critical architectural seams and unfinished subsystems:
1. **Zero Live Payment Collection:** Only `SimulatedProvider` (explicitly blocked when `ENV=production`) is registered in `internal/payment/engine.go`. Legacy `RazorpayGateway` (`internal/payment/razorpay.go`) is unattached dead code, and no live Koda Pay gateway adapter exists yet. Setting `KODA_LIVE_PAYMENTS_ENABLED=true` fails server startup (`payment.ErrLivePaymentsUnconfigured`).
2. **Incomplete Multi-Tenancy:** Native auth (`native_users` / `native_sessions`), wallets/billing (`wallets`, `wallet_transactions`, `payments`, `ai_usage`, `financial_ledger_entries`), conversations (`/api/v1/conversations/*`, `/api/chat`), user model preferences (`/api/v1/user/preferences`), and engine tasks (`/api/engine/tasks`) are tenant-scoped by `userID`. By contrast, **projects, tasks, context items, tool approvals, routing preferences, workspace exports, and BYOA provider accounts (`internal/store/store.go`) remain global single-tenant state** without `UserID` ownership enforcement.
3. **Split Persistence Architecture:** Billing and Native Auth use PostgreSQL (when `DATABASE_URL` is set), whereas conversations, projects, user preferences, and engine tasks still persist to local disk JSON files (`workspace_state.json`, `engine_tasks.json`). Multi-replica or ephemeral container deployments will split or lose workspace/conversation state.
4. **Stubbed Autonomous Engine Tools & Browser:** While `POST /api/chat` executes real OpenAI, Anthropic, and Gemini SSE streams backed by reservation/settlement billing, the autonomous orchestration subsystem's tools (`internal/engine/tools.go`) and browser manager (`internal/engine/browser.go`) are mocked string stubs.
5. **Unverified PostgreSQL & External Integrations Locally:** All 10 `TestPG_*` PostgreSQL tests skipped because no local PostgreSQL / `KODA_TEST_POSTGRES_URL` is present, `gcc` is unavailable for `go test -race`, and live external APIs (OpenAI, Anthropic, Gemini, Google OIDC, Resend) were not called.

---

## B. Product Vision

Based on [README.md](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/README.md), [ARCHITECTURE.md](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/ARCHITECTURE.md), [web/dist/pricing.html](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/web/dist/pricing.html), and code comments across `internal/billing` and `internal/engine`, Koda's intended product direction comprises:
- **Dual-Mode AI Workspace:** Free local workstation runtime (using user-owned keys / local Diagnostic Sandbox) plus a hosted cloud workspace (`kodadev.in`) where users consume managed frontier models (OpenAI, Anthropic, Gemini, etc.) without managing individual API keys.
- **Autonomous & Manual Routing:** Autonomous model selection by default (`auto`), switching cleanly to manual provider/model selection when desired, with transparent model capabilities and per-turn routing decisions.
- **Koda Pay (0% AI Usage Markup Pass-Through Billing):** Prepaid INR wallet stored in integer micro-paise (`1 INR = 100 paise = 100,000,000 micro-paise`), passing wholesale AI provider token costs through at 0% markup while disclosing payment gateway processing fees, fee taxes, FX conversion costs, and Koda service fees upfront via server-computed immutable quotes (`CheckoutQuote`).
- **Identity & Multi-Tenancy:** Native Koda accounts (email + Argon2id password + email verification + password reset) as the primary identity system, optional Google OpenID Connect login, and strict per-user isolation across conversations, wallets, preferences, and workspace data.
- **Governed Agent Execution:** Multi-step planning, policy evaluation, human-in-the-loop approval gates for destructive/publishing tools, browser/companion execution, and cryptographic auditability.

---

## C. Current Architecture

### System Overview

- **Backend Runtime:** Single Go binary ([cmd/koda/main.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/cmd/koda/main.go), Go 1.24 module in [go.mod](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/go.mod), compiled with `go1.27.0 windows/amd64` locally) serving HTTP REST + SSE APIs and embedding static frontend assets from `web/dist` via [web/embed.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/web/embed.go).
- **Primary Web Frontend (`web/dist/`):** Static HTML + Vanilla ES2024 JavaScript modules ([web/dist/app/koda-main.js](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/web/dist/app/koda-main.js), [koda-render.js](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/web/dist/app/koda-render.js), [api.js](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/web/dist/app/api.js), [settings-main.js](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/web/dist/app/settings-main.js), etc.) deployed to Vercel (`vercel.json`, `web/dist/vercel.json`) connecting cross-origin to the canonical Go backend (e.g. Railway per [railway.json](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/railway.json)).
- **Unused / Contained Frontend & Vercel Artifacts:**
  - `src/` (`src/App.tsx`, `src/main.tsx`, `src/components/AppShell.tsx`) is an orphaned React/TS scaffold with **no root `package.json`**.
  - `web/dist/api/*` (Vercel serverless JS routes consolidated in commit `819a1a1` and hardened in `a3b0a62`) are fail-closed containment stubs returning `503 CANONICAL_BACKEND_REQUIRED` or empty unauthenticated bootstrap state so Vercel never fakes auth/sessions.
- **Persistence Split:**
  - **PostgreSQL (`lib/pq v1.12.3`):** Managed via `internal/billing/store_postgres.go`, `internal/auth/native_postgres.go`, and SQL migrations `001`–`010`. Mandatory in `production` and when `KODA_REQUIRE_POSTGRES=true`.
  - **Local Disk JSON (`internal/store/store.go`, `internal/engine/persistence.go`):** `workspace_state.json` and `engine_tasks.json` protected by advisory file locking (`lock_posix.go` / `lock_windows.go`).

```mermaid
flowchart LR
  subgraph Client["Frontend (Vercel Static / Embedded web/dist)"]
    UI["app.html + settings.html + index.html\n(Vanilla ES2024: koda-main/render/api.js)"]
    VStub["web/dist/api/* Vercel Stubs\n(Fail-Closed 503 CANONICAL_BACKEND_REQUIRED)"]
  end

  subgraph GoServer["Canonical Go Backend (internal/server)"]
    MW["Middleware: Host Check, Origin/CORS,\nSession Auth, Rate Limiters"]
    AuthH["Native Auth & Google OIDC Handlers\n(/api/v1/auth/*, /auth/google/*)"]
    ChatH["Unified Chat & Engine Handlers\n(/api/chat, /api/engine/*)"]
    PayH["Wallet & Payment Handlers\n(/api/v1/wallet/*, /api/v1/payments/*)"]
    LegacyH["Workspace / Projects / Tools / BYOA / MCP\n(/api/v1/projects*, /tools/*, /accounts*, /mcp)"]
  end

  subgraph DomainCore["Domain & Execution Core"]
    NativeAuth["internal/auth\nArgon2id + Resend Email + JWKS OIDC"]
    BillingCore["internal/billing + internal/payment\nWalletService + FeeEngine + PaymentEngine\n(SimulatedProvider ONLY)"]
    EngineCore["internal/engine\nRouter + Orchestrator + Policy + BillingBoundary\n(Stubbed Tools & BrowserManager)"]
    ProvReg["internal/provider\nOpenAI, Anthropic, Gemini,\nAggregator/Grok/DeepSeek/Perplexity, Sandbox"]
  end

  subgraph Persistence["Split Persistence Layer"]
    PG[("PostgreSQL (migrations 001-010)\nNative Auth, Wallets, Payments,\nFX/Fee Rules, Ledger, AIUsage")]
    Disk[("Local Disk JSON (.koda)\nworkspace_state.json + engine_tasks.json\n(Projects, Conversations, Prefs, Google Sessions)")]
  end

  subgraph External["External Services"]
    LLMs["OpenAI / Anthropic / Gemini / OpenRouter / xAI"]
    Resend["Resend HTTP API (Email OTP/Reset)"]
    Google["Google OIDC + JWKS"]
  end

  UI -- "HTTPS + HttpOnly Cookie / Session Token" --> MW
  MW --> AuthH & ChatH & PayH & LegacyH
  AuthH --> NativeAuth --> PG
  AuthH --> Google
  NativeAuth --> Resend
  PayH --> BillingCore --> PG
  ChatH --> BillingCore
  ChatH --> EngineCore --> ProvReg --> LLMs
  LegacyH --> Disk
  ChatH --> Disk
  EngineCore --> Disk
```

---

## D. Feature Inventory

Every major feature is classified using strictly one primary status:
`VERIFIED IMPLEMENTED` | `PARTIALLY IMPLEMENTED` | `IMPLEMENTED BUT UNVERIFIED` | `MOCKED / SIMULATED` | `PLANNED` | `MISSING` | `BROKEN` | `BLOCKED`.

| Area | Feature | Status | Repository Evidence & Rationale |
| :--- | :--- | :--- | :--- |
| **Auth** | Native email/password registration & login (Argon2id) | `IMPLEMENTED BUT UNVERIFIED` | Implemented cleanly in [native.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/auth/native.go) (`argon2.IDKey`, timing-safe dummy check) and [auth_native_handlers.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/auth_native_handlers.go); HTTP tests pass against in-memory repo, while PostgreSQL lifecycle tests (`TestPG_*`) skipped locally. |
| **Auth** | Email verification & password reset delivery (Resend) | `IMPLEMENTED BUT UNVERIFIED` | [email_resend.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/auth/email_resend.go) implements `ResendEmailSender` cleanly with fail-closed unconfigured errors and single-use SHA-256 tokens (`native.go`), tested via `httptest`; never verified against live Resend API, and sends raw hex tokens rather than clickable links. |
| **Auth** | Google OpenID Connect (PKCE + JWKS) | `IMPLEMENTED BUT UNVERIFIED` | [google.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/auth/google.go) implements PKCE S256, `state` cookie validation, JWKS RS256 verification, and signed return URLs; tested via mock HTTP tests, not verified end-to-end against live Google OAuth. |
| **Auth** | Native + Google account linking / merging | `MISSING` | Explicit non-merging boundary documented in [010_native_koda_accounts.sql](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/migrations/010_native_koda_accounts.sql#L22); Google uses `sub` (`server.go` L3045) and Native uses `koda_usr_*`, creating two separate wallets/workspaces for the same email. |
| **Auth** | Better Auth integration | `MISSING` | Zero Better Auth SDK, config, schema, or endpoints exist anywhere in Go or JS (`package.json` does not exist). |
| **Multi-Tenancy** | Conversation & Chat tenant isolation | `VERIFIED IMPLEMENTED` | Enforced on `/api/v1/conversations*` (`server.go` L1623–1737) and `/api/chat` (`engine_handlers.go` L636–650), including blocking empty `conv.UserID` in hosted mode; verified by IDOR tests. |
| **Multi-Tenancy** | Wallet, Billing, User Preferences & Engine Task isolation | `PARTIALLY IMPLEMENTED` | Wallets/payments/usage/ledger and `/api/v1/user/preferences` and `/api/engine/tasks` scope by `userID`, **but** user preferences and engine tasks still live on single-node JSON disk rather than PostgreSQL. |
| **Multi-Tenancy** | Projects, Tasks, Context, Tool Approvals & BYOA Accounts isolation | `MISSING` | `domain.Project`, `domain.ToolApprovalRequest`, and `domain.ProviderAccount` ([models.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/domain/models.go#L166-L301)) lack `UserID`. `handleBootstrap` and project/tool/account handlers share a single global store across all signed-in users. |
| **AI Engine** | OpenAI, Anthropic, Gemini chat + SSE streaming | `IMPLEMENTED BUT UNVERIFIED` | Real HTTP SSE adapters exist ([openai.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/provider/openai.go), [anthropic.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/provider/anthropic.go), [gemini.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/provider/gemini.go)), including token usage extraction; tested against mock HTTP servers, unverified against live provider keys here. |
| **AI Engine** | Additional adapters (Grok, DeepSeek, Perplexity, Meta, Mistral) | `PARTIALLY IMPLEMENTED` | Wrapper structs in `internal/provider/` delegate to `AggregatorProvider` (OpenRouter/OpenAI-compatible) or direct OpenAI-style endpoints; not individually runtime-tested against live providers. |
| **AI Engine** | Autonomous model routing (`auto` mode) | `PARTIALLY IMPLEMENTED` | Heuristic complexity classifier + static scorecard in [router.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/engine/router.go) selects configured OpenAI/Anthropic/Gemini/etc. models, and `/api/chat` falls back across enabled configured models on failure (never falling back to Sandbox). Dynamic cost/latency feedback and `Orchestrator` credential/preference gating are missing. |
| **AI Engine** | Autonomous tool execution & cloud/companion browser | `MOCKED / SIMULATED` | All 7 tools in [tools.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/engine/tools.go) and both modes of `BrowserManager` in [browser.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/engine/browser.go) return canned hardcoded strings rather than real web fetches, file creation, or companion execution. |
| **AI Engine** | Tool human-in-the-loop approval flow | `PARTIALLY IMPLEMENTED` | Legacy `agent.Runtime` and `engine.Policy` flag sensitive actions for approval; however `/api/v1/tools/approvals/{id}/resolve` ([server.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/server.go#L2052-L2087)) lacks tenant ownership checks and hardcodes actor `"operator"`, while UI exposure for `/api/engine/tasks/{id}/approve` is minimal. |
| **Billing** | Prepaid wallet, reserve/settle/release, integer micro-paise accounting | `VERIFIED IMPLEMENTED` | `WalletService`, `money.go`, `pricing.go`, `billing_boundary.go`, and `store_memory.go`/`store_postgres.go` implement exact integer arithmetic, pre-flight balance reservation (`ReserveCredits`), actual token settlement (`SettleReservation`), and crash recovery (`reservation_recovery.go`). Passed all in-memory/HTTP tests (`TestPG_*` skipped). |
| **Billing** | FX conversion snapshots, Fee Engine & Checkout Quotes | `VERIFIED IMPLEMENTED` | [fee_engine.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/billing/fee_engine.go) & [models.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/billing/models.go) compute exact paise fee splits (`DEDUCTED_FROM_GROSS`, `ADDED_ON_TOP`, `ABSORBED_BY_KODA`), fail closed when active FX snapshots or non-simulated fee rules are missing, and persist expiring single-use quotes. |
| **Billing** | Live Koda Pay payment rail / external gateway settlement | `MISSING` | `PaymentEngine` registers only `SimulatedProvider` (disabled in production). `RazorpayGateway` ([razorpay.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/payment/razorpay.go)) implements only a deprecated `Gateway` interface and is never registered. Zero live payment processing exists. |
| **Billing** | Simulated wallet top-up flow (dev/staging testing) | `MOCKED / SIMULATED` | `POST /api/v1/payments/quotes`, `/orders`, `/simulate-complete` run real quote/order/ledger code paths via `SimulatedProvider` when `ENV != production` and `KODA_ENABLE_SIMULATED_PAYMENTS=true`. |
| **Billing** | Webhook signature verification, refunds, and chargeback disputes | `IMPLEMENTED BUT UNVERIFIED` | Backend endpoints (`handlePaymentWebhook` in [payment_handlers.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/payment_handlers.go)), `RecordPaymentRefund` (shortfall freeze), and `RecordPaymentDispute` (wallet freeze) exist in `store_postgres.go`/`store_memory.go`; no live webhook adapter or external PG tests can execute without a registered live `WebhookVerifier` and Postgres. |
| **Database** | PostgreSQL schema & idempotent migrations (`001`–`010`) | `IMPLEMENTED BUT UNVERIFIED` | Migrations `001`–`010` + `migrate_postgres.go` handle wallet/payment/FX/ledger/native-auth tables; all 10 `TestPG_*` tests skipped locally due to missing PostgreSQL instance. |
| **Frontend** | Production workspace & settings UI (`web/dist/app/*`) | `IMPLEMENTED BUT UNVERIFIED` | Rich vanilla ES2024 workspace (`app.html`), 12-section settings (`settings.html`), native auth modal, wallet/quote modal (`koda-render.js` L1585–1794, L3921–4100), and SSE chat UI exist; not browser-E2E tested in this read-only audit. |
| **Frontend** | React scaffold (`src/`) & Vercel serverless stubs (`web/dist/api/*`) | `BROKEN` / `PARTIALLY IMPLEMENTED` | `src/` has no `package.json`/build pipeline; `web/dist/api/*` intentionally returns `503 CANONICAL_BACKEND_REQUIRED` as containment stubs pending direct Go backend URL configuration. |
| **Infra** | MCP Server (`POST /api/v1/mcp`) | `PARTIALLY IMPLEMENTED` | [internal/mcp/server.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/mcp/server.go) implements JSON-RPC 2.0 MCP tools/resources over `store.Store` and `provider.Registry`, guarded by `isProtectedEndpoint` in `server.go`, but operates on global un-tenanted store projects/tasks. |

---

## E. Authentication and User Accounts

### Architectural Reality vs. Product Intent
- **Native Koda Identity (`internal/auth/native.go`, `internal/auth/native_postgres.go`, `migrations/010_native_koda_accounts.sql`):** Implemented natively in Go without Better Auth (no Better Auth code, config, or packages exist).
- **Password Security:** `internal/auth/native.go` (L23–31) uses **Argon2id** (`time=3`, `memory=64 MiB`, `threads=2`, `keyLen=32`, `saltLen=16`) with PHC-format storage, constant-time byte comparison (`subtle.ConstantTimeCompare`), and a precomputed dummy hash check on unknown accounts to mitigate user enumeration timing leaks (`Login`, L413). Passwords must be `8..128` runes without ASCII control characters (`ValidatePassword`, L150–167).
- **Sessions & Tokens:** Opaque 32-byte random hex tokens (`koda_sess_*`) are hashed via **SHA-256** (`HashOpaqueToken`, L251–258) before persistence. `NativeSessionTTL` is **24 hours**, email verification tokens expire in **24 hours**, and password reset tokens expire in **30 minutes** (L29–31). Password resets and `/api/v1/auth/sessions/revoke-all` revoke active sessions cleanly.
- **Email Delivery (`internal/auth/email_resend.go`):** `ResendEmailSender` integrates with `https://api.resend.com/emails` using `RESEND_API_KEY` and `AUTH_EMAIL_FROM` (defaulting to `"Koda <onboarding@kodadev.in>"`, L32). If unconfigured, it fails closed with `ErrEmailProviderUnconfigured`.
  - *Gap:* Registration succeeds immediately and signs the user in even when `email_verified=false` and even if Resend is unconfigured (`koda-render.js` L2905–2907), and verification/reset emails embed a raw opaque hex token to copy-paste manually rather than a clickable verification/reset URL (`email_resend.go` L53–81).
- **Google OpenID Connect (`internal/auth/google.go`):** Full OAuth2 Authorization Code flow with **PKCE (`S256`)**, anti-CSRF `state` cookie, OIDC `nonce`, Google JWKS RS256 ID token signature verification (`VerifyIDToken`, L325–445), strict `email_verified` enforcement, and host-allowlisted `return_to` validation.
  - *Gap:* Google OIDC sessions still live in the in-memory/JSON `store.Store` (`workspace_state.json`) keyed by Google `sub`, whereas native sessions live in `native_sessions` (PostgreSQL/memory) keyed by `koda_usr_<24 hex>`. Cross-provider identity linking/merging is explicitly unimplemented, so logging in with Google vs. native email/password for the same email produces two isolated identities and separate wallets.
- **Cookies & CORS (`internal/server/auth_native_handlers.go` L29–43, `server.go` L3073–3086):** Sets `koda_session` as `HttpOnly`, `Secure` when HTTPS/forwarded-HTTPS, `MaxAge: 86400`, and `SameSite=None` when hosted over HTTPS (to allow Vercel → Railway cross-origin cookies) or `SameSite=Lax` locally.
- **Auth Rate Limiting & CSRF Gaps (Detailed in Section H):**
  - `clientRateKey` (`auth_native_handlers.go` L14–27) trusts the raw `X-Forwarded-For` header directly and `rateBuckets` (`server.go` L92) never evicts old entries.
  - Because hosted cookies use `SameSite=None` without CSRF tokens, browser-borne cookie endpoints (notably `GET /logout` / `GET /auth/logout` in `server.go` L774–775, and any request reaching backend without an `Origin` header) lack defense-in-depth CSRF protection.

---

## F. AI Engine

### Provider Adapters (`internal/provider/`)
- **Core First-Class Providers (Real HTTP + SSE Streaming + Usage Parsing):**
  - **OpenAI** ([openai.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/provider/openai.go)): `/v1/chat/completions` streaming with `stream_options: {"include_usage": true}`. Supports OpenAI API key + base URL override.
  - **Anthropic** ([anthropic.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/provider/anthropic.go)): `/v1/messages` with `anthropic-version: 2023-06-01`, `message_start` & `message_delta` token usage parsing.
  - **Google Gemini** ([gemini.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/provider/gemini.go)): `generativelanguage.googleapis.com/v1beta/models/...:streamGenerateContent?alt=sse`, `usageMetadata` extraction, plus `ValidateCredentials` probe.
- **Secondary / Aggregator Adapters:**
  - [aggregator.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/provider/aggregator.go) + thin provider wrappers (`grok.go`, `deepseek.go`, `perplexity.go`, `meta.go`, `mistral.go`) route through OpenAI-compatible or OpenRouter-compatible APIs when configured.
  - **Diagnostic Sandbox** ([sandbox.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/provider/sandbox.go)): Local non-billed synthetic responder; `honest_chat_test.go` and `server.go` enforce that normal cloud requests **never silently fall back to Sandbox** when credentials or balances are missing.
- **Error Handling & Security:** Upstream errors are scrubbed through `security.RedactSecrets` (`internal/security/guard.go` L95–110) before surfacing via `formatProviderError` (`engine_handlers.go`). HTTP adapters use explicit request contexts and timeouts.

### Chat vs. Autonomous Orchestration Engine (`internal/engine/`, `internal/server/engine_handlers.go`)
1. **Unified Chat (`POST /api/chat` in `engine_handlers.go`):**
   - Authoritative user-facing chat endpoint.
   - Enforces authentication and conversation ownership (`conv.UserID == userID`).
   - Resolves model selection from per-user `UserModelPreferences` (`routingMode: "auto" | "manual"`, `preferredManualModel`, `enabledModels`).
   - **Autonomous Routing (`internal/engine/router.go`):** Classifies prompts deterministically via keyword/length heuristics (`coding`, `analysis`, `reasoning`, `research`, `creative`, `general`, complexity tiers) and ranks configured candidates (`openai`, `anthropic`, `gemini`, etc.). In `auto` mode, `handleUnifiedChat` attempts ordered enabled candidates and fails over on provider errors (unless client explicitly requested manual mode).
   - **Billing Lifecycle (`internal/engine/billing_boundary.go`):** Before invoking a cloud model, executes `PreFlightEstimate` → `ReserveCredits` → creates `ProviderAttempt` (`RESERVING` → `DISPATCHED`) → streams SSE tokens → computes wholesale micro-paise cost from `internal/billing/pricing.go` + active `FXSnapshot` → calls `SettleReservation` and `RecordAIUsage`, or `ReleaseReservation` on empty/failed turns. **Zero-markup pass-through** (customer charge = wholesale provider cost).
   - *Gap:* **Unbilled background LLM call:** `launchAsyncAITitle` (`engine_handlers.go` L1050–1052, L1236–1285) calls `s.engine.ExecuteChatTurnStrict` with `context.Background()` to generate short AI titles for conversations `>= 12` words without checking wallet balance, creating a reservation, or recording `AIUsage`.
2. **Autonomous Multi-Stage Task Engine (`POST /api/engine/tasks`, `internal/engine/orchestrator.go`):**
   - Implements structured stages (`PLAN` → `ROUTE` → `EVALUATE` → `EXECUTE` → policy approval pause → `FINALIZE`) persisted to `engine_tasks.json`.
   - *Gaps:*
     - `ToolRegistry` ([tools.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/engine/tools.go) L64–171) and `BrowserManager` ([browser.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/engine/browser.go) L119–187) are **100% mocked/stubbed** (`[Stubbed Page Inspection]`, `[Stubbed Cloud Browser Execution]`, `[Mock File Draft]`, `[Stubbed Deployment Executed]`, etc.).
     - `Orchestrator` `ExecuteTask` runs model selection without strictly enforcing `userPrefs.EnabledModels` / `isProviderConfigured`, unlike `handleUnifiedChat`.
     - Companion pairing endpoints (`/api/engine/companion/pair`, `/connect`) exist in `engine_handlers.go`, but companion execution is simulated in `BrowserManager`.
3. **Provider Management Note:** Native cloud keys live on the backend (`Config` / env vars) for managed billed usage. Legacy BYOA provider account endpoints (`/api/v1/accounts*`) in `server.go` / `federation.go` persist encrypted keys in the global un-tenanted `store.Store` and default to `aarancooldki@gmail.com` metadata fallbacks.

---

## G. Wallet, Billing and Koda Pay

### Monetary Precision & Accounting Core (`internal/billing/`)
- **Integer-Only Ledger (`money.go`, `models.go`):** Zero floating-point money math. All internal wallet balances and usage charges are tracked in **micro-paise** (`1 INR = 100 paise = 100,000,000 micro-paise`, i.e., `1 paisa = 1,000,000 micro-paise`, `CreditsPerUSD` scaled dynamically via integer USD→INR `FXSnapshot` rates in micro-INR per USD).
- **Pre-Flight Reservation & Settlement (`wallet_service.go`, `attempt_tracker.go`, `store_postgres.go`, `reservation_recovery.go`):**
  - `ReserveCredits` uses `SELECT ... FOR UPDATE` row locking (Postgres) or mutex locking (memory) to move funds from `available = balance - reserved_balance` into `reserved_balance` atomically.
  - `SettleReservation` reconciles actual provider token usage cost (`pricing.go` model tariff table × active `FXSnapshot`), deducts actual cost (plus shortfall guard / excess release back to `available`), updates `wallet_transactions`, and appends `financial_ledger_entries`.
  - On startup/recovery, `reservation_recovery.go` sweeps orphaned `RESERVING`/`DISPATCHED` attempts older than threshold and reconciles or releases stale reservations.
- **Quotes, Fees & FX (`fee_engine.go`, `payment_handlers.go`):**
  - `POST /api/v1/payments/quotes` builds a persisted `CheckoutQuote` (with TTL) disclosing exact integer paise lines: `requestedAmountPaise`, `aiAllocationPaise`, `aiAllocationMicroPaise`, `pgFeePaise`, `pgFeeTaxPaise`, `fxConversionCostPaise`, `kodaServiceFeePaise`, `absorbedFeePaise`, `totalPayablePaise`, plus `feeRuleVersion` and `fxSnapshot`.
  - Supports three fee-bearer modes (`DEDUCTED_FROM_GROSS`, `ADDED_ON_TOP`, `ABSORBED_BY_KODA`).
  - **Fail-Closed Design:** Missing FX snapshots (`ErrNoActiveFXSnapshot`), stale/non-live FX in production, or missing fee rules (`ErrFeeRuleUnconfigured`) immediately return unavailable quotes / errors rather than silently inventing rates or fees (`TestKodaPay_ProductionSimulationBlocked_And_MissingFXFailsClosed` verifies this).
- **Refunds & Disputes (`store_postgres.go` L2385–2615):**
  - `RecordPaymentRefund` enforces idempotency (`pay_refund:<ref>`), reverses available credits up to `CreditsGranted`, and if the user already spent part of those credits (`shortfall > 0`), sets `wallets.dispute_frozen = TRUE` with an explanatory `dispute_reason` so the wallet is locked from further AI spend.
  - `RecordPaymentDispute` freezes the wallet (`dispute_frozen = TRUE`) and logs `PAYMENT_DISPUTED` in `financial_ledger_entries`.

### Koda Pay & Payment Gateway Reality Check
- **`PaymentEngine` (`internal/payment/engine.go` L32–50):** Registers **only** `SimulatedProvider` (`NewSimulatedProvider(allowSimulation)`). No live Indian payment rail (Koda Pay PSP adapter, Razorpay, Cashfree, PhonePe, Stripe) is registered.
- **Simulated vs. Live Enforcement:**
  - `POST /api/v1/payments/orders/{id}/simulate-complete` executes real `ClaimPaymentOrderForSettlement` → `ConsumeCheckoutQuote` → `TopUpWallet` → `AppendLedgerEntries` logic **only** when `ENV != "production"` and simulation is opted in (`KODA_ENABLE_SIMULATED_PAYMENTS=true` or non-production default). In `ENV=production`, `AllowSimulatedPayments()` returns `false` unconditionally (`config.go`).
  - `POST /api/v1/payments/webhooks/{provider}` validates signatures via registered `WebhookVerifier`s (`Verifiers` map in `PaymentEngine`), **none of which are registered for any live provider**.
  - `RazorpayGateway` ([internal/payment/razorpay.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/payment/razorpay.go)) only implements the older `payment.Gateway` interface (`internal/payment/gateway.go`) and is completely unreferenced by `PaymentEngine`, `cmd/koda`, or `internal/server`.
- **Direct Operator Top-Ups (`wallet_handlers.go` L161–187):** `/api/v1/wallet/topup`, `/goodwill-credit`, and `/reverse-credit` strictly require `X-Koda-Operator-Token` (`isOperatorAuth`). Ordinary user session tokens and cookies are rejected with `403`.

---

## H. Security Assessment

### 1. Active / Unresolved Current Findings

| Finding ID | Severity | File & Exact Line(s) | Technical Explanation | Reproducible? | Fix Status | Evidence | Remaining Risk |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **SEC-001** | **CRITICAL** | [internal/store/store.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/store/store.go)<br>[internal/domain/models.go#L166-L301](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/domain/models.go#L166-L301)<br>[internal/server/server.go#L1203-L1564](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/server.go#L1203-L1564), [#L2052-L2087](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/server.go#L2052-L2087), [#L2295-L2490](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/server.go#L2295-L2490), [#L2693-L2709](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/server.go#L2693-L2709) | **Cross-Tenant Data Exposure & Mutation on Global Workspace Store:** While conversations, wallets, and native user accounts are tenant-scoped, `Projects`, `Tasks`, `ContextItems`, `ToolApprovalRequests`, `RoutingPreferences`, `ProviderAccounts`, `AuditLog`, and `Workspace Snapshot/Import/Reset` have no `UserID` ownership field or per-user filtering. Any authenticated user in hosted mode calling `GET /api/v1/bootstrap` (L1203), `/api/v1/projects*`, `/api/v1/accounts*`, `/api/v1/tools/*`, `/api/v1/routing/preferences`, or `/api/v1/workspace/*` reads and mutates the shared global workspace across all tenants. Also `/api/v1/tools/approvals/{id}/resolve` lets any authenticated user approve/reject any tool request while recording `"operator"` as actor. | Yes (by inspection of all listed handlers when 2 hosted users exist) | **OPEN / UNFIXED** | Source inspection across `domain/models.go`, `store/store.go`, and `server/server.go`; test suite only tests IDOR on conversations, engine tasks, payments, and wallets. | **Critical confidentiality & integrity breach** in any multi-user deployment where projects, context files, BYOA keys, or approvals are used. |
| **SEC-002** | **HIGH** | [internal/server/auth_native_handlers.go#L14-L27](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/auth_native_handlers.go#L14-L27)<br>[internal/server/server.go#L92](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/server.go#L92) | **Rate-Limit Bypass via Untrusted `X-Forwarded-For` + Unbounded Map Growth:** `clientRateKey()` unconditionally prefers the leftmost IP in `X-Forwarded-For` over `r.RemoteAddr`. Any client that can send forged `X-Forwarded-For` headers (or connect behind proxies that append rather than strip client headers) rotates IPs per request, bypassing per-IP limits on login (20/min), registration (10/min), email verification confirm (20/min), and password reset confirm (10/min). Furthermore, `rateBuckets` (`sync.Map`) never prunes expired keys, allowing gradual memory exhaustion under random-IP/email spray. | Yes (by inspection) | **OPEN / UNFIXED** | Verified directly in `auth_native_handlers.go` L14–27. | Brute-force token/password guessing (mitigated per-email for login at 8/min, but unmitigated across sprayed accounts or IP-keyed token confirm endpoints) + memory growth DoS. |
| **SEC-003** | **MEDIUM-HIGH** | [internal/server/server.go#L433-L488](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/server.go#L433-L488), [#L774-L775](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/server.go#L774-L775)<br>[internal/server/auth_native_handlers.go#L29-L43](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/auth_native_handlers.go#L29-L43) | **Cross-Site Cookie (`SameSite=None`) CSRF Exposure & `GET /logout` CSRF:** To support Vercel frontend → Railway backend requests, hosted HTTPS sets `koda_session` with `SameSite=None`. `validateSessionAuth` accepts the cookie alone without requiring a CSRF token or custom header, and `isAllowedOrigin("")` (L435–437) returns `true`. Although modern browsers send `Origin` on cross-origin `POST`s (mitigating most `POST` CSRF if `Origin` is validated), `GET /auth/logout` and `GET /logout` (L774–775) clear `koda_session` on `GET`, enabling trivial third-party logout CSRF (`<img src="...">`), and any non-`Origin` state-changing request relies solely on browser behavior rather than token verification. | Yes (GET logout CSRF reproducible by inspection) | **OPEN / UNFIXED** | Direct code inspection of `setSessionCookie` & `Handler()` middleware. | Cross-site logout forcing and absence of defense-in-depth CSRF tokens on cookie-authenticated mutations. |
| **SEC-004** | **MEDIUM** | [internal/server/engine_handlers.go#L1050-L1052](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/engine_handlers.go#L1050-L1052), [#L1236-L1285](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/engine_handlers.go#L1236-L1285) | **Unbilled Background LLM Execution (`launchAsyncAITitle`):** After a chat completion in a default-titled conversation (`>= 12` words or truncated fallback), `handleUnifiedChat` triggers `launchAsyncAITitle` using `s.engine.ExecuteChatTurnStrict(context.Background(), ...)` with **zero balance check, zero credit reservation, zero `AttemptTracker` entry, and zero `AIUsage` recording**. | Yes (by inspection) | **OPEN / UNFIXED** | `engine_handlers.go` L1050–1052 and L1236–1285. | Users with minimal wallet balance can repeatedly create new conversations with 12+ word prompts to trigger unbilled cloud title-generation API calls paid by the platform operator. |
| **SEC-005** | **LOW-MEDIUM** | [internal/store/store.go#L133-L134](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/store/store.go#L133-L134), [#L283-L284](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/store/store.go#L283-L284)<br>[internal/auth/federation.go#L208](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/auth/federation.go#L208) | **Hardcoded Personal Identity Fallback & Pre-Seeded Store Defaults:** `store.go` seeds default founder profile metadata (`"Aaran (Founder)"`, `"aarancooldki@gmail.com"`) and `federation.go` references fallback founder email strings when building metadata. | Yes | **OPEN / UNFIXED** | Verified directly in `store.go` and `federation.go`. | Unwanted founder PII/email metadata surfacing in legacy `/api/v1/profile` or non-hosted local mode responses. |

*(Note: A non-security logic gap in `internal/engine/orchestrator.go` (`ExecuteTask`) also executes task stages without filtering models through `userPrefs.EnabledModels` / `isProviderConfigured`, unlike `handleUnifiedChat`.)*

---

### 2. Historical Security Findings — Rechecked & Verified Resolved

| Historical Target | Current Fix Status | File & Line Evidence | Verification Basis & Remaining Caveat |
| :--- | :--- | :--- | :--- |
| **Bootstrap session-token & PII exposure** | **FIXED (Hosted Mode)** | [server.go#L1132-L1166](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/server.go#L1132-L1166) | In hosted mode (`staging` / `production`), unauthenticated requests to `GET /api/v1/bootstrap` receive `sessionToken: ""`, `profile: nil`, and empty `conversations`, `accounts`, `wallet`, `tools`, `toolApprovals`, `auditLog`. Verified by `TestMission008_ProductionBootstrapRedactionAndCORS` & `TestMission0081_StagingBootstrapAuthStatusCORSAndIsolation`. *(Caveat: non-hosted local `development` still returns bootstrap token to local browser by design; authenticated hosted requests still receive global `projects` per SEC-001.)* |
| **Conversation IDOR & ownerless legacy conversations** | **FIXED** | [server.go#L1623-L1737](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/server.go#L1623-L1737)<br>[engine_handlers.go#L636-L650](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/engine_handlers.go#L636-L650) | All `/api/v1/conversations/*` and `/api/chat` handlers reject missing/empty `conv.UserID` in hosted mode and mismatched `conv.UserID != callerUserID` with `403`. Verified by `TestMission008_ConversationIDORProtectionAndSecretRedaction` and `TestNativeAuth_RegistrationLoginSessionLogoutAndIsolationHTTP`. |
| **Unbilled legacy SSE chat endpoint (`/api/v1/conversations/{id}/messages/stream`)** | **FIXED (Hosted Mode)** | [server.go#L1752-L1755](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/server.go#L1752-L1755) | Returns `410 Gone` (`ENDPOINT_DEPRECATED`) when `s.cfg.IsHosted()` is true, forcing hosted traffic through billed `/api/chat`. *(Caveat: non-hosted `development` mode still leaves this route active.)* |
| **Missing PostgreSQL driver & silent in-memory billing fallback** | **FIXED** | [cmd/koda/main.go#L18](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/cmd/koda/main.go#L18)<br>[server.go#L38](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/server.go#L38), [#L186-L188](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/server.go#L186-L188), [#L1041-L1044](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/server.go#L1041-L1044) | `_ "github.com/lib/pq"` is registered in both `main.go` and `server.go`. `server.New` fails fast with `billing.ErrPostgresUnconfigured` if `DATABASE_URL` is missing in `production` or when `KODA_REQUIRE_POSTGRES=true`; `/readyz` returns `503` if PostgreSQL drops. Verified by `TestMission008_ProductionFailsFastWithoutDatabaseURL` and `TestWalletPostgresConfiguredWithoutDriverFailsFast`. |
| **Direct wallet top-up authorization (`/api/v1/wallet/topup`)** | **FIXED** | [wallet_handlers.go#L161-L187](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/wallet_handlers.go#L161-L187) | Strictly restricted to `s.isOperatorAuth(r)` (`X-Koda-Operator-Token`). Rejects ordinary user session tokens and cookies. Verified by `TestWalletTopUpAuthorizationEnforcement` & `TestBootstrapSessionTokenCannotPerformOperatorTopUp`. |
| **Payment idempotency, order replay & concurrent double-credit** | **FIXED (Logic & Memory Verified; PG Logic Present)** | [store_postgres.go#L669-L850](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/billing/store_postgres.go#L669-L850), [#L1407-L1491](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/billing/store_postgres.go#L1407-L1491)<br>[migrations/002..005](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/migrations/002_wallet_topup_idempotency.sql) | Row locking (`FOR UPDATE`), `ClaimPaymentOrderForSettlement` atomic `CREATED`/`PENDING -> PROCESSING` transition, unique partial indexes (`002`–`005`), and duplicate-reference conflict checks prevent double credits and cross-user reference reuse. Verified in memory via 20-worker concurrency tests (`TestWalletTopUpConcurrentHTTP_CaseA_20Workers`, `CaseB`); Postgres concurrency test (`TestPG_Concurrency...`) skipped locally. |
| **Wildcard CORS (`*.vercel.app`) & DNS Rebinding** | **FIXED** | [config.go#L152](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/config/config.go#L152), [#L349-L355](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/config/config.go#L349-L355)<br>[server.go#L433-L488](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/server.go#L433-L488) | Explicit allowlisted hosts only; `Config.Validate()` forbids wildcard origins/hosts (`*`) and `server.Handler()` checks `r.Host` and `Origin`. |
| **Secret leakage in error messages** | **FIXED** | [guard.go#L95-L110](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/security/guard.go#L95-L110)<br>[engine_handlers.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/internal/server/engine_handlers.go) | `security.RedactSecrets` masks `sk-*`, `AIza*`, `ghp_*`, Bearer tokens, and query keys across provider errors and logs. |

---

## I. Database and Persistence

### PostgreSQL Schema (`migrations/001`–`010` + `internal/billing/migrate_postgres.go`)
Embedded via `migrations/embed.go` and tracked in `schema_migrations`:
- `001_wallet_and_billing.sql`: `wallets`, `wallet_transactions`, `payments`, `ai_usage` (plus `002` top-up idempotency, `003` unique `provider_order_id`, `004` namespace isolation, `005` unique reservation reference).
- `006_provider_attempts.sql`: `provider_attempts` state machine for pre-flight reservations & recovery.
- `007_fx_fee_quotes.sql`: `fx_snapshots`, `fee_rules`, `checkout_quotes`.
- `008_financial_ledger_and_passthrough.sql`: Immutable `financial_ledger_entries` + pass-through columns & wallet `dispute_frozen`.
- `009_financial_config_lifecycle.sql`: Config lifecycle metadata / constraints for FX & fee rules.
- `010_native_koda_accounts.sql`: `native_users`, `native_sessions`, `native_auth_tokens` (email verification & password reset), `native_auth_audit`.

### Split-Brain Persistence Gap
| Data Domain | Hosted Storage (`DATABASE_URL` set) | Local / Missing DB Storage | Multi-Replica / Ephemeral Safety |
| :--- | :--- | :--- | :--- |
| Native Auth (`users`, `sessions`, `tokens`, `audit`) | **PostgreSQL** (`010_native_koda_accounts.sql`) | In-memory (`native.go`) — **not persisted across restarts** | Safe in PG |
| Wallets, Payments, Attempts, FX/Fee Rules, Quotes, Ledger, AIUsage | **PostgreSQL** (`001`–`009`) | In-memory (`store_memory.go`) — forbidden in `production` / `RequirePostgres` | Safe in PG |
| Conversations, Google OIDC Sessions, User Model Preferences, Projects, Tasks, Context, BYOA Accounts, AuditLog | **Local disk JSON (`workspace_state.json`)** | Local disk JSON (`workspace_state.json`) | **UNSAFE for horizontal scaling or ephemeral containers without persistent disk** |
| Engine Tasks (`POST /api/engine/tasks`) | **Local disk JSON (`engine_tasks.json`)** | Local disk JSON (`engine_tasks.json`) | **UNSAFE for horizontal scaling or ephemeral containers without persistent disk** |

**Production Readiness Finding:** Billing and Native Auth have strong PostgreSQL schema integrity, transactions, and startup auto-migration controls (`KODA_AUTO_MIGRATE`, `-migrate`), **but** Koda cannot scale horizontally across multiple replicas or run safely on ephemeral Railway/Cloud Run containers without a persistent disk volume until conversations, Google OIDC sessions, user model preferences, engine tasks, and tenant-scoped projects are migrated from local JSON files into PostgreSQL.

---

## J. Testing and Verification

All verification commands below were executed cleanly against the repository without modifying any source code or databases:

### 1. Environment Tooling Verification
- `go version`: `go version go1.27.0 windows/amd64`
- `git`, `node`, `npm`, `docker`: installed on host.
- `psql`: **not installed** (`False`) — no local PostgreSQL server / `KODA_TEST_POSTGRES_URL`.
- `gcc`: **not installed** (`False`) — `go test -race` cannot run (`CGO_ENABLED=1` requires `gcc`).

### 2. Executed Commands & Exact Results

#### Command 1: `go vet ./...`
- **Result:** Passed (Exit Code `0`, 0 warnings/errors).

#### Command 2: `go test -v -count=1 ./...`
- **Result:** Passed with Skips (Exit Code `0`)
  - **258** individual/parent `--- PASS` assertions
  - **10** `--- SKIP` PostgreSQL integration tests (`TestPG_*`)
  - **0** `--- FAIL`

**Per-Package Breakdown:**
- `kodadev.in/koda/internal/agent` — **PASS** (`3.209s`)
- `kodadev.in/koda/internal/auth` — **PASS** (`2.947s`, **1 SKIP**: `TestPG_NativeAuthPostgresLifecycleRestartAndReset`)
- `kodadev.in/koda/internal/billing` — **PASS** (`0.764s`, **5 SKIPs**: `TestPG_FreshMigrationsTrackingAndConstraintEnforcement`, `TestPG_UpgradeFromLegacySchemaPreservesExistingData`, `TestPG_FullRepositoryLifecycleRefundsDisputesAndFeeRules`, `TestPG_ConcurrencyTopUpsReservationsQuotesAndSettlements`, `TestPG_FXLifecycleSelectionExpiryAndHistoricalPreservation`)
- `kodadev.in/koda/internal/config` — **PASS** (`0.326s`)
- `kodadev.in/koda/internal/engine` — **PASS** (`3.139s`)
- `kodadev.in/koda/internal/mcp` — **PASS** (`0.683s`)
- `kodadev.in/koda/internal/payment` — **PASS** (`0.938s`)
- `kodadev.in/koda/internal/provider` — **PASS** (`1.342s`)
- `kodadev.in/koda/internal/security` — **PASS** (`0.280s`)
- `kodadev.in/koda/internal/server` — **PASS** (`15.112s`, **4 SKIPs**: `TestPG_Mission016_NativeAuthFullPostgresE2E`, `TestPG_FullServerRestartPersistenceAndCrossAccountIsolation`, `TestPG_FailureRecovery_MidCrashSettlementAndFailClosedBoot`, `TestPG_ConfigHydrationPrecedenceHistoricalQuoteStabilityAndMigrationPolicy`)
- `kodadev.in/koda/internal/store` — **PASS** (`0.449s`)
- **Packages with `[no test files]` (5):** `cmd/koda`, `internal/domain`, `migrations`, `web`, `Serby/voice-env/Lib/site-packages/pre_commit/resources`

### 3. Coverage & Verification Limitations
1. **Zero Runtime Verification of PostgreSQL Code Paths:** All SQL statements, `FOR UPDATE` locking, unique partial constraints (`002`–`005`), migrations (`001`–`010`), PG restart persistence, and PG concurrency behavior in `store_postgres.go` and `native_postgres.go` were **statically inspected only** (`10` `TestPG_*` skipped).
2. **No Race Detector Run:** `go test -race` could not execute on Windows without `gcc`.
3. **No Live External API Execution:** OpenAI, Anthropic, Gemini, Resend, and Google OIDC interactions were verified only through unit tests/`httptest` mocks and static inspection.
4. **No Automated Frontend / Playwright Browser Run:** Frontend JS behavior (`web/dist/app/*.js`) and responsive UI flows were inspected statically; no JS test suite (`package.json`) exists in the repository.

---

## K. Git and Development History

- **Total Commits:** `68` commits on repository.
- **Branches:**
  - `koda-2-0` (**active**, `HEAD` at `a3b0a62`, synced with `origin/koda-2-0`)
  - `master` (`2edde75`)
  - `fix/workspace-app-polish` (`6def3f0`)
- **Key Verified Commits & Milestones:**
  - `cf91f1e` (`2026-10-29`): `Initial commit: Koda Genesis 001.1` — Earliest commit in repository.
  - `6def3f0`–`8bbcbe6` (`2026-10-31`): Black monochrome precision UI restoration, Koda 2.0 Stage 0–2 workspace/settings overhaul, legal pages.
  - `5cc8d0b`–`e70581e` (`2026-11-01`–`2026-11-04`): Experimental browser-automation bridge scripts (`scripts/*_bridge.py`) and zero-key mirror phase (later archived/removed from active UI in favor of managed cloud APIs).
  - `2eed044`–`becb335` (`2026-11-06`): Google OAuth UI wiring and removal of `operator@koda.local` legacy profile flows.
  - `434ea77` (`2026-11-06`): Core wallet, payment gateway primitives, PostgreSQL schema, provider token usage extraction.
  - **`8d3b606` (`2026-11-08`)**: **Verified present on `koda-2-0`** (`8d3b60676ff091ea2b96429e57ad39e855a87309`, `"feat(engine,billing): implement multi-provider execution engine, wallet persistence, and idempotency migrations"`, 44 files changed, `+9384/-207` lines). Introduced `internal/engine`, provider HTTP integrations, `PaymentEngine` improvements, and idempotency migrations.
  - `8c0a8cd` (`2026-11-09`): Product upgrade — managed AI execution, wallet UX, auto-routing, per-user preferences, usage analytics.
  - `8844581` (`2026-11-09`): Mission 006 handover & operational documentation (`docs/handover/*`, `docs/deployment/*`).
  - `ff2776b`–`a3b0a62` (`2026-11-11`–`2026-11-12`): Native Koda email/password auth modal & backend integration, Vercel Hobby function limit consolidation (`819a1a1`), and canonical Go identity unification + Vercel containment stubs (`a3b0a62`).
- **Note on "Larry" Concept:** Searches across repository docs, reports, and filenames returned **0 matches** for `"Larry"`. If an earlier prototype existed prior to `cf91f1e` (`2026-10-29`), its Git history was squashed or initialized cleanly in `Koda Genesis 001.1`.

---

## L. Completed Work (Repository-Evidence Backed)

1. **Precision Integer Wallet & Ledger Engine (`internal/billing/`):** Micro-paise integer balance, reservations (`ReserveCredits`), settlements (`SettleReservation`), releases, crash recovery (`reservation_recovery.go`), immutable ledger entries, refunds with shortfall freezing, and chargeback dispute freezes.
2. **Checkout Quotes, Fee Engine & FX Lifecycle (`internal/billing/fee_engine.go`, `payment_handlers.go`):** Server-authoritative quotes with explicit fee-bearer modes, integer paise fee/tax/FX math, fail-closed checks on missing FX/fee config, and persisted expiring quotes.
3. **Security Hardening for Staging/Hosted Mode (`internal/server/`, `internal/config/`, `internal/security/`):** Fail-closed PostgreSQL enforcement in production, explicit Host/Origin validation without wildcards, bootstrap secret/PII redaction when unauthenticated, conversation IDOR enforcement, deprecated unbilled streaming route in hosted mode, operator-token isolation on `/api/v1/wallet/topup`, and `RedactSecrets` scrubbing.
4. **Native Identity & Session Lifecycle (`internal/auth/native*.go`, `email_resend.go`, `google.go`, `migrations/010`):** Argon2id password hashing, SHA-256 hashed 24h sessions, email verification & 30m password reset tokens via Resend, plus standalone Google OIDC PKCE + JWKS verification.
5. **Multi-Provider Streaming & Usage Metering (`internal/provider/`, `engine_handlers.go`):** Live SSE + token-usage extraction for OpenAI, Anthropic, and Gemini; unified `/api/chat` billing integration; and automatic honest error reporting without silent sandbox fallback.
6. **Frontend Workspace & Settings UI (`web/dist/`):** Polished vanilla ES2024 app, native auth modal, Koda Pay simulation/quote wallet modal, 12-section settings center, and hardened Vercel serverless containment stubs (`web/dist/api/*`).

---

## M. Outstanding Work

1. **Integrate a Real Payment Gateway into `PaymentEngine` (`MISSING`):** Implement and register a live `PaymentProvider` + `WebhookVerifier` (Koda Pay PSP rail, e.g. Razorpay Checkout/Orders/Webhooks/Refunds updated to `PaymentProvider` or chosen PSP) with webhook replay/signature tests. Without this, production top-ups are impossible.
2. **Complete Multi-Tenant Ownership Across `store.Store` (`CRITICAL GAP`):** Add `UserID` ownership scoping and handler checks to `Projects`, `Tasks`, `ContextItems`, `ToolApprovalRequests`, `RoutingPreferences`, `ProviderAccounts`, and `Workspace` export/import/reset, and stop exposing `store.Store` global data via `handleBootstrap` and `/api/v1/mcp`.
3. **Migrate Disk-Bound State to PostgreSQL (`HIGH PRIORITY`):** Move conversations, Google OIDC sessions, `UserModelPreferences`, `engine_tasks`, and tenant-scoped workspace projects from `workspace_state.json` / `engine_tasks.json` into PostgreSQL so containers can redeploy and scale without losing user data.
4. **Fix Security Gaps (`SEC-001`–`SEC-004`):** Stop trusting raw `X-Forwarded-For` without trusted proxy config + add rate-limiter eviction (`SEC-002`); restrict `/logout` to `POST` + add CSRF protection for cross-origin cookie mutations (`SEC-003`); reserve/meter or disable `launchAsyncAITitle` (`SEC-004`); enforce `EnabledModels`/credentials inside `engine.Orchestrator`.
5. **Replace Stubbed Engine Tools & Browser (`MOCKED / SIMULATED`):** Either wire real sandboxed implementations in `internal/engine/tools.go` and `internal/engine/browser.go` or clearly disable `/api/engine/tasks` / stubbed tools in hosted builds until ready.
6. **Complete Auth Account UX & Identity Linking:** Decide whether to allow verified-email account linking between Native and Google accounts; add clickable verification/password-reset URLs (`?verify_token=` / `?reset_token=` frontend handling) instead of raw hex token copy-paste; decide if unverified emails should be restricted from paid features.
7. **Run Live PostgreSQL Integration & CI Verification:** Execute all 10 skipped `TestPG_*` suites against real PostgreSQL, enable `-race` on Linux CI ([.github/workflows/ci.yml](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/.github/workflows/ci.yml)), and clean up 10+ tracked/untracked `.exe` build artifacts (`koda_*.exe`) and orphaned `src/`/`Serby/` directories.

---

## N. Production Readiness Assessment

| Dimension | Verdict | Justification |
| :--- | :--- | :--- |
| **Authentication** | **NOT READY** | Native Argon2id + Google OIDC are strong cryptographically, but PG auth tests could not run here, `X-Forwarded-For` rate-limit spoofing + `GET /logout` CSRF exist, unlinked Native vs. Google emails fragment accounts, and email tokens lack clickable links. |
| **Security** | **NOT READY (BLOCKER: SEC-001)** | Despite major fixes on bootstrap, conversation IDOR, CORS, and secret redaction, `Projects`, `Tasks`, `Context`, `ToolApprovals`, and `Accounts` remain un-tenanted across logged-in users (`SEC-001`), alongside `launchAsyncAITitle` unbilled calls (`SEC-004`). |
| **Billing** | **NOT READY (CORE READY, RAIL MISSING)** | Integer wallet, reservation/settlement, fee engine, and fail-closed quote guarantees are mature (`internal/billing`), **but zero live payment gateway is registered** (`PaymentEngine` only has `SimulatedProvider`). |
| **Database** | **NOT READY** | PostgreSQL schema `001`–`010` is well-structured, **but** conversations, user model preferences, Google OIDC sessions, projects, and engine tasks are still written to local JSON files (`workspace_state.json`, `engine_tasks.json`). |
| **Reliability** | **PARTIAL** | Crash-recovery logic (`reservation_recovery.go`), `/readyz` DB outage detection, graceful shutdown, and non-fallback provider honesty are strong; unverified under `-race`, concurrent Postgres load, and multi-instance scaling due to JSON disk locking. |
| **Deployment** | **STAGING ONLY** | `Dockerfile`, `railway.json`, `vercel.json`, `.env.example`, and `.github/workflows/ci.yml` exist; workspace root is cluttered with build `.exe` artifacts (`koda_exhibition_*.exe`, `koda_v2_release.exe`, etc.) and Python `Serby/`/`scripts/*_bridge.py` scripts. Live staging/prod Railway+Vercel parity was not externally probed. |
| **Frontend** | **BETA / PRE-PRODUCTION** | Functional vanilla JS workspace, native auth modal, and simulation Koda Pay modal exist; lacks automated browser/unit test suite (`package.json` absent), live payment checkout widget integration, and verification/reset deep-link UI flows. |

---

## O. Recommended Next Milestones

1. **Milestone 1 — Security & Multi-Tenancy Closure (P0 Blocker)**
   - Add `UserID` isolation to `Projects`, `Tasks`, `ContextItems`, `ToolApprovalRequests`, `ProviderAccounts`, and `RoutingPreferences` (or disable legacy un-tenanted endpoints in `IsHosted()`).
   - Fix `SEC-002` (trusted proxy IP handling + periodic cleanup of `rateBuckets`), `SEC-003` (`POST`-only logout + CSRF token / custom-header check for cookie-auth mutations), and `SEC-004` (bill or disable `launchAsyncAITitle`).
2. **Milestone 2 — Persistent PostgreSQL Unification (P0 Reliability)**
   - Migrate `Conversations`, `Google OIDC Sessions`, `UserModelPreferences`, `EngineTasks`, and tenant `Projects` into PostgreSQL migrations `011+`.
   - Remove dependency on local `workspace_state.json` / `engine_tasks.json` in hosted deployments so Railway/Cloud Run containers are stateless.
   - Stand up PostgreSQL in CI & locally and run all 10 `TestPG_*` tests + `go test -race ./...`.
3. **Milestone 3 — Live Koda Pay Gateway & Webhook Settlement (P0 Commercial)**
   - Implement a live `PaymentProvider` + `WebhookVerifier` (and refund orchestration) in `internal/payment/`.
   - Configure production FX feed refresh job (`fx_snapshots`) and non-simulated `FeeRuleSet` rows in PostgreSQL.
   - Wire live checkout UI inside `renderWalletModal` (`web/dist/app/koda-render.js`) and run live sandbox PSP E2E verification.
4. **Milestone 4 — Engine Honesty & Auth UX Polish (P1)**
   - Either implement real sandboxed execution for `internal/engine/tools.go` & `browser.go` + `Orchestrator` credential gating, or disable stubbed agent tools in hosted production.
   - Add clickable verification/reset URL links in `ResendEmailSender`, explicit Native↔Google account linking policy, and frontend E2E tests (Playwright).
   - Clean repository root artifacts (`*.exe`, unused `src/`, `Serby/`, legacy `scripts/*_bridge.py`).

---

## P. Repository Map

| Path | Purpose & Key Contents |
| :--- | :--- |
| [cmd/koda/main.go](file:///c:/Users/aaran/OneDrive/Desktop/science%20spectrum%20allen/cmd/koda/main.go) | CLI & HTTP server entrypoint (`_ "github.com/lib/pq"`, flags, graceful shutdown, `-mcp`, `-migrate`). |
| `internal/config/` | `config.go` — env/dotenv config, `Validate()`, `SafeSummary()`, host/CORS/FX/payment production guards. |
| `internal/server/` | HTTP router, middleware (`server.go`), native auth handlers (`auth_native_handlers.go`), wallet APIs (`wallet_handlers.go`), payment quotes/orders/webhooks (`payment_handlers.go`), unified `/api/chat` & `/api/engine/*` (`engine_handlers.go`), plus 13 test files. |
| `internal/auth/` | `native.go`, `native_postgres.go`, `email_resend.go`, `google.go`, `federation.go` — identity, password hashing, email delivery, OIDC, legacy BYOA encryption. |
| `internal/billing/` | `models.go`, `money.go`, `pricing.go`, `fee_engine.go`, `wallet_service.go`, `attempt_tracker.go`, `repository.go`, `store_postgres.go`, `store_memory.go`, `migrate_postgres.go`. |
| `internal/payment/` | `engine.go`, `provider.go` (active `PaymentEngine` + `SimulatedProvider`), legacy unattached `gateway.go` & `razorpay.go`. |
| `internal/provider/` | `registry.go`, `openai.go`, `anthropic.go`, `gemini.go`, `aggregator.go`, `sandbox.go`, plus `grok.go`, `deepseek.go`, `perplexity.go`, `meta.go`, `mistral.go`. |
| `internal/engine/` | `engine.go`, `router.go`, `orchestrator.go`, `provider_api.go`, `billing_boundary.go`, `reservation_recovery.go`, `persistence.go`, stubbed `tools.go` & `browser.go`, `policy.go`, `evaluator.go`, `planner.go`. |
| `internal/agent/`, `internal/mcp/` | Legacy bounded agent runtime (`runtime.go`, `planner.go`, `consensus.go`, `math.go`, `loop_guard.go`) and JSON-RPC 2.0 MCP server (`mcp/server.go`). |
| `internal/store/`, `internal/domain/`, `internal/security/` | Local JSON `workspace_state.json` store with OS file locks; domain structs; secret redaction & SSRF/path guards (`guard.go`). |
| `migrations/` | SQL migrations `001` through `010` + `embed.go`. |
| `web/` | Embedded frontend (`embed.go`), `web/dist/*.html`, ES2024 modules in `web/dist/app/`, and Vercel containment stubs in `web/dist/api/`. |
| `docs/` | Deployment checklists (`docs/deployment/*`), business handover suite (`docs/handover/*`), storage & demo docs. |
| `scripts/`, `src/`, `Serby/`, `*.exe` | Legacy local Python browser bridges, deployment check scripts, unused React stub (`src/`), Python virtualenv (`Serby/`), and Windows executables in repo root. |

---

## Q. Known Unknowns

1. **PostgreSQL Runtime Behavior:** Cannot verify live Postgres migrations, row-lock contention handling, PG connection pool behavior under load, or `TestPG_*` suites without a live PostgreSQL instance (`KODA_TEST_POSTGRES_URL` unavailable).
2. **Production Infrastructure & Environment Variables:** Live Railway environment variables, deployed Vercel `KODA_BACKEND_URL` runtime settings, SSL/proxy header stripping (`X-Forwarded-For` sanitization at Railway edge), backup schedules, and database volume/RAM specs are external to the repository.
3. **Live External Services:** Live OpenAI, Anthropic, Gemini, Resend, and Google OAuth credential validity, rate limits, and actual token usage schema alignment across every model ID in `pricing.go` were not tested externally.
4. **Live Koda Pay PSP Selection:** Which production payment gateway/aggregator will replace `SimulatedProvider` (since the prompt specifies Razorpay is not the intended final payment direction and `PaymentEngine` contains no live adapter yet) is a product/business decision external to the repo.
5. **Pre-`cf91f1e` Project Origins:** Any earlier prototype history ("Larry") prior to `2026-10-29` (`cf91f1e`) is absent from Git history and repository files.

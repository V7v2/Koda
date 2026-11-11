# KODA PRODUCT CONTEXT

**Source Codebase:** `C:\Users\aaran\OneDrive\Desktop\science spectrum allen` (`kodadev.in/koda`, Go `1.24` / `go1.27.0`)  
**Last Verified Against Source:** November 10, 2026  
**Purpose:** Ground all future creative concepts in what Koda *actually is and does*, preventing fabricated dashboards, nonexistent features, or contradictory pricing claims.

---

## 1. What Koda Actually Is

**Koda** (`kodadev.in`) is a **unified managed AI workspace and governed agent execution platform** shipped as a standalone Go backend (`cmd/koda/main.go`) with an embedded modular ES2024 web workspace (`web/embed.go`, `web/dist/`).

It solves three real user problems documented in `docs/handover/01_EXECUTIVE_BRIEF.md`:
1. **Model Fragmentation:** Instead of juggling separate subscriptions/tabs across ChatGPT, Claude, Gemini, etc., users collaborate in one workspace with **Auto** routing (Koda selects the optimal model) or **Manual** model selection.
2. **Context Amnesia:** Users pin **Workspace Memory** items (project notes, directives, constraints) that are automatically injected into turns and tracked by approximate token budget.
3. **Unsafe Tool Execution:** Consequential agent actions (e.g., writing files, executing commands, modifying DBs) are **fail-closed** behind a **Human Tool Approval Gate** (`PENDING` → operator clicks Approve/Reject → logged in an audit trail).

---

## 2. Verified Capabilities (Confirmed in Source Code & `MISSION_005/006/007` Reports)

| Capability | Verification Status | Evidence in Codebase |
| :--- | :--- | :--- |
| **Standalone Go Server + Embedded Web UI** | **VERIFIED** | `cmd/koda/main.go`, `web/embed.go`, `go test ./...` passes across 11 packages (`MISSION_006/007`). |
| **Multi-Provider Adapter Registry** | **VERIFIED (Code & Contract)** | `internal/provider/registry.go` registers adapters for **OpenAI (ChatGPT)**, **Anthropic (Claude)**, **Google Gemini**, **DeepSeek**, **Perplexity**, **Grok**, **Mistral**, **Meta**, plus offline **`koda-sandbox`**. |
| **Auto & Manual Model Routing** | **VERIFIED** | `internal/engine/router.go` scores registered models (`CodingScore`, `ResearchScore`, `ReasoningScore`, `DesignScore`, cost, health) for Auto mode, or honors explicit `providerId`/`modelId` in Manual mode. |
| **SSE Streaming Chat (`/api/chat`)** | **VERIFIED** | Real-time Server-Sent Events streaming from Go backend with no client-side Python bridge required. |
| **Pinned Workspace Memory & Inspector** | **VERIFIED** | Right-hand `Inspector` panel with tabs: **Memory**, **Tasks**, **Approvals**, **Evidence** (`artifacts_verify/1440_workspace_chat.png`, `internal/domain/models.go`). |
| **Fail-Closed Human Tool Approval Gates** | **VERIFIED** | `internal/agent/` + `internal/server/` pause consequential tool execution until operator approves/rejects via `/api/v1/tools/approve`. |
| **Prepaid Credit Wallet & 402 Gating** | **VERIFIED** | `internal/billing/wallet_service.go`, `internal/billing/pricing.go` (`balance`, `reservedBalance`, `availableBalance`, two-phase reserve/settle, HTTP `402 INSUFFICIENT_BALANCE` when balance is 0). |
| **First-Prompt Auto Titling & Thread CRUD** | **VERIFIED** | Automatically titles new threads from the first prompt while preserving manual renames (`MISSION_005_REPORT.md`). |
| **Snapshot Integrity (SHA-256)** | **VERIFIED** | `DESIGN-LOCK.md` & UI `Verify SHA-256` / `Export JSON` actions in Inspector (`1440_workspace_chat.png`). |
| **Dark / Light Theme Persistence** | **VERIFIED** | `[data-theme="dark"|"light"]` in `web/dist/styles/koda.css` and `localStorage`. |
| **SQLite Local Persistence + PostgreSQL Migrations** | **VERIFIED (SQLite) / PREPARED (Postgres)** | `.koda/data/` SQLite runtime verified; `migrations/001`–`006.sql` & `github.com/lib/pq` compiled (`MISSION_007_FINAL_REPORT.md`). |
| **Desktop / Multi-Platform Go Binaries** | **VERIFIED (Built)** | Cross-compiled artifacts in `dist/bin/` (Windows, Linux, macOS) & root `koda*.exe`. |

---

## 3. Relevant Product Interfaces & Real Visuals

When showing the Koda interface on a screen in a product film, **match the real UI** (inspected in `artifacts_verify/1440_workspace_chat.png`, `web/dist/index.html`, `web/dist/app.html`):
- **Workspace Layout (`app.html`):**
  1. **Left Slim Icon Rail (`64px`):** Canonical `K` logo at top, workspace/chat/new/settings icons below.
  2. **Top Bar:** `koda` wordmark, session badge (e.g., `#SESS_...`), home/search/inspector-toggle/theme-toggle/account buttons.
  3. **Center Conversation Canvas:** Clean monochrome message cards on `#000000`, bottom pill composer bar with attachment icon, mode pills (`Auto | Single | Debate`), model selector dropdown, `"Ask anything"` placeholder, send button.
  4. **Right Inspector Panel (`320–360px`):** Tabs for `Memory`, `Tasks`, `Approvals`, `Evidence`; `Pinned context` bar with token counter (`~170 tok / 8,000`), buttons (`+ Add Note`, `Inspect Prompt`, `Export JSON`, `Verify SHA-256`), and pinned memory cards.
- **Landing Page (`index.html`):**
  - Headline: `"Your AI forgets. Koda keeps the notes."`
  - Hero right card: `"Workspace Memory & Approval Gate"` showing pinned memory rows (`~1.2k tok`, `~850 tok`) and an interactive approval row (`deploy_production_service`).
  - Capability pills: `Persistent Memory`, `Multi-Model Debate`, `Human Tool Gates`, `Zero Telemetry`.

---

## 4. Implemented-Not-Verified, Proposed, and Conflicting Product Claims

Creative AIs **MUST NOT** advertise the following as live production guarantees without qualification:

1. **Live Cloud Provider Execution:** Requires configuring `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, etc. on the backend server. Without server keys, Koda falls back cleanly to the offline **`koda-sandbox`** diagnostic simulator (`[SIMULATED — KODA LOCAL DIAGNOSTIC SANDBOX]`).
2. **Real Fiat Payment Processing:** Razorpay/Stripe webhook handlers exist in `internal/payment/`, but live merchant activation and public HTTPS webhooks are not yet live (dev uses `/api/v1/payments/simulate/complete`).
3. **Hosted Cloud Production Deployment:** Vercel (`outputDirectory: "web/dist"`) and Railway (`Dockerfile`, `railway.json`) configurations were prepared in product Mission 007, but live deployment (`koda-workspace.vercel.app` returned 404 during Mission 007 creative audit) and external PostgreSQL provisioning remain pending owner action.
4. **Pricing / Auth Copy Conflict Inside Repo:**
   - **Current codebase (`internal/billing/pricing.go`, `docs/handover/02_PRODUCT_SPECIFICATION.md`, `web/dist/index.html`):** Managed AI workspace with **server-managed keys** and a **prepaid credit wallet** (20% platform markup over model base token cost; Starter/Builder/Pro credit packs).
   - **Stale static pages & older screenshots (`web/dist/pricing.html`, `web/dist/byoa.html`, `artifacts_verify/1440_account_center_providers.png`):** Still contain older copy claiming *"100% Free · Zero Subscriptions · Zero Token Surcharges"* or *"Connect your developer keys (BYOK)"*.
   - **Creative Rule:** Follow `docs/handover/08_MARKETING_AND_BRAND_BRIEF.md`: **Never claim "completely free forever / zero token surcharges"** or **"Autonomous OS / AGI"**, and **never invent fake metrics** (like Mission 009.1's fabricated `"100.0% Deterministic Consensus / RTX 5070 / 8.2 GB ALLOC"` dashboard in `koda_screen_texture.png`).

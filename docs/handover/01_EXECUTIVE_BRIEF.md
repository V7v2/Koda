# 01 — EXECUTIVE BRIEF

## 1. What Koda Is
**Koda** (`kodadev.in`) is a managed AI workspace and governed execution platform. It replaces fragmented AI chats, manual prompt engineering across multiple model subscriptions, and brittle local client bridges with a single, unified environment.

Koda abstracts external AI infrastructure:
- Users interact directly with Koda.
- Koda autonomously selects and orchestrates AI providers (OpenAI, Anthropic, Google Gemini) based on task intent, model capabilities, and cost.
- An internal prepaid credit wallet meters and settles token usage transparently.
- Persistent workspace memory and human tool approval gates ensure context is preserved across turns while keeping dangerous tool execution fail-closed.

---

## 2. What Problem It Solves
1. **Model Fragmentation & Subscription Sprawl:** Teams and knowledge workers currently juggle ChatGPT, Claude, and Gemini subscriptions separately, having to manually copy-paste context and guess which model is best suited for reasoning, coding, or summarization.
2. **Context Amnesia:** Standard web chats lose critical system constraints and architectural rules as conversations stretch, requiring repeated re-prompting.
3. **Execution Hazards:** Autonomous AI agents that execute terminal commands or write files directly can cause catastrophic system damage. Koda introduces fail-closed tool approval gates requiring human sign-off before consequential mutations execute.
4. **Dev Complexity for Non-Engineers:** Prior iterations required running local Python bridge scripts (`claude_bridge.py`) and configuring raw API keys. Koda eliminates this by managing provider routing directly in the backend.

---

## 3. Product Positioning
- **Category:** Managed AI Workspace & Governed Execution Runtime.
- **Core Value Proposition:** *"Your AI forgets. Koda keeps the notes."*
- **Target Audience:** Developers, technical product teams, researchers, and professional creators who require multi-model intelligence, guaranteed context retention, and governed execution without managing cloud API keys or infrastructure.

---

## 4. Current Product Capabilities (Verified in Codebase)
- **Unified Managed Backend:** All chat requests route through `/api/chat` with Server-Sent Events (SSE) streaming. Zero local bridges required.
- **Autonomous & Manual Model Routing:** Auto mode evaluates capability, intent, and pricing to dispatch tasks; Manual mode allows users to pin specific enabled models.
- **Internal Prepaid Credit Wallet:** Account-scoped wallet tracking `balance`, `reservedBalance`, and `availableBalance`. Full reservation-and-settlement lifecycle with idempotency checks.
- **Credit Gating:** Pre-dispatch affordability verification halts requests with HTTP `402 INSUFFICIENT_BALANCE` if credits are inadequate.
- **First-Prompt Automatic Titling:** Conversations are automatically titled based on initial user intent upon the first message.
- **Fail-Closed Tool Approvals:** Destructive actions (file writes, terminal commands) require manual operator approval logged in an append-only audit ledger.
- **Dual Persistent Storage:** SQLite repository for standalone local deployments (`.koda/data/koda.db`) and PostgreSQL migration scripts for scale.

---

## 5. Current Limitations & Technical Debt
- **Cloud Provider Credentials:** Live external calls to OpenAI, Anthropic, or Gemini require setting server environment variables (`OPENAI_API_KEY`, etc.). In development/offline setups, Koda cleanly falls back to diagnostic execution with honest disclosure.
- **Real Payment Gateways:** Real payment settlement via Razorpay/Stripe is architected with webhook signature verification, but live merchant credentials and public webhook endpoints are not active in local development. A simulated completion endpoint (`/api/v1/payments/simulate/complete`) is provided for testing.
- **PostgreSQL Runtime Verification:** The primary verified database in active use is SQLite. PostgreSQL drivers and schemas are implemented in code but require external PostgreSQL instances for live production validation.

---

## 6. Immediate Business & Operating Priorities
1. **Complete Team Handover:** Transition operational and administrative responsibilities to the 6-person functional operating team using the handover runbooks.
2. **Configure Production Provider Vault:** Secure production API keys for OpenAI, Anthropic, and Gemini in the backend server environment.
3. **Connect Production Payment Gateway:** Finalize merchant credentials (Razorpay/Stripe) and bind webhook listeners to process real customer fiat top-ups.
4. **Deploy Staging & Production Runtimes:** Promote the verified Go binary and embedded web frontend to managed container/cloud infrastructure.

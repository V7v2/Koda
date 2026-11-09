# 06 — SECURITY AND TRUST MODEL

## 1. Authentication Assumptions & Session Management
- **Token Generation:** Upon successful bootstrap or Google OAuth verification, the server issues a cryptographically secure session token (`crypto/rand` 32-byte hex).
- **Transport Security:** In production, all communication MUST occur over HTTPS/TLS. The session token is transmitted via the `Authorization: Bearer <token>` HTTP header.
- **Session Expiration:** Session tokens expire after a configured lifetime (default 7 days) and are validated on every authenticated REST and SSE endpoint.
- **Account Isolation:** Every session is strictly tied to an authenticated `userId`. All queries to conversations, messages, projects, and wallets filter by `userId` to enforce multi-tenant isolation.

---

## 2. Backend Authorization Boundaries
- **Zero Frontend Trust:** The client UI cannot dictate whether a tool runs, whether credits are deducted, or what provider is invoked. All business logic is evaluated and enforced server-side.
- **Consequential Tool Approval Gates:**
  - File modifications, database writes, and terminal executions are classified as high-risk actions.
  - The backend intercepts tool calls before execution and marks them as `PENDING` in the `tool_approvals` table.
  - Only explicit operator sign-off via `POST /api/v1/tools/approve` transitions the state to `APPROVED` and permits execution.
  - An append-only audit trail captures timestamp, actor, tool name, arguments, and resolution.
- **Administrative Endpoints:**
  - Administrative credit additions or system configuration endpoints require the `KODA_OPERATOR_TOKEN` header. If unconfigured, administrative mutations are hard-disabled at the router level.

---

## 3. Secret Handling & Provider Isolation
- **Server-Side Key Encapsulation:** Cloud provider API keys (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`) and payment secrets (`RAZORPAY_KEY_SECRET`, `STRIPE_WEBHOOK_SECRET`) reside exclusively in server memory and environment variables.
- **Zero Client Leakage:** No API key is ever transmitted to the web browser. The frontend only receives sanitized provider identifiers (e.g. `openai`, `gpt-4o`) and model capability metadata.
- **Audit Logging:** System logging packages (`slog`) automatically redact sensitive tokens and credentials from trace logs.

---

## 4. Financial & Double-Spend Defenses
- **Integer Minor Units:** All fiat currencies are handled in minor units (e.g. integer paise or cents) to eliminate IEEE 754 floating-point rounding errors.
- **Two-Phase Reservation System:**
  1. **Phase 1 (Pre-Flight):** Atomically verify `availableBalance >= requiredReservation` and lock the reservation.
  2. **Phase 2 (Post-Flight):** Calculate actual token burn, debit the settled amount, and release any remaining hold.
- **Idempotency Guarantees:** All payment completions and credit additions enforce unique transaction keys (`payment_order_id`, `reference_id`). Replaying the same completion request returns the existing transaction result without granting duplicate credits.

---

## 5. Security Properties: Verified vs. Unverified

| Security Property | Status | Evidence / Verification Method |
| :--- | :---: | :--- |
| **Account Data Isolation** | `VERIFIED` | Unit tests verify cross-user conversation fetching returns `404` or empty arrays. |
| **Pre-Dispatch Wallet Gating** | `VERIFIED` | Requests with 0 balance are halted with HTTP `402 INSUFFICIENT_BALANCE`. |
| **Tool Execution Interception** | `VERIFIED` | Consequential actions halt with `status=PENDING` pending operator approval. |
| **Simulated Payment Idempotency**| `VERIFIED` | Replaying `simulate/complete` with same order ID does not credit double funds. |
| **Live Webhook HMAC Validation** | `IMPLEMENTED NOT VERIFIED` | Razorpay/Stripe SHA-256 HMAC verification code exists in `internal/payment/` but requires live production webhook payloads. |
| **Multi-Node Distributed Locking**| `NOT IMPLEMENTED` | Currently uses single-node atomic mutexes in SQLite. Distributed Redis locks needed for multi-instance scaling. |

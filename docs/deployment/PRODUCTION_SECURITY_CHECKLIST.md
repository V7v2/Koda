# PRODUCTION SECURITY & MULTI-TENANT AUDIT CHECKLIST

## 1. Multi-Tenant Account Isolation
- [x] **Zero Cross-Account Leakage:** Every conversation, project, wallet, and message query strictly filters by authenticated `user_id`.
- [x] **Server-Side Verification:** User identity is extracted from cryptographically random bearer session tokens validated on the server. Never trust `user_id` supplied in request bodies.
- [x] **Ownership Assertion:** `internal/server/engine_handlers.go` explicitly asserts `conv.UserID == userID` before permitting chat turns or message retrieval.

---

## 2. Network & Transport Security
- [x] **HTTPS Enforcement:** Production deployments MUST enforce TLS 1.3 across all public endpoints.
- [x] **Strict Security Headers Applied:**
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
- [x] **Host Header Validation:** Unrecognized `Host` headers are rejected with `403 INVALID_HOST` to prevent DNS rebinding attacks.
- [x] **CORS Origin Policy:** Validates `Origin` against `ALLOWED_HOSTS` (supporting `*.vercel.app` and `kodadev.in`). Cross-origin requests from unapproved domains are rejected with `403 CROSS_ORIGIN_FORBIDDEN`.

---

## 3. Secret & Credential Encapsulation
- [x] **Zero Client-Side Keys:** No OpenAI, Anthropic, or Gemini API keys are bundled or transmitted to the browser.
- [x] **Operator Token Guard:** High-impact administrative endpoints require `KODA_OPERATOR_TOKEN`. If unconfigured, administrative mutations fail closed.
- [x] **Log Sanitization:** Sensitive credentials and authorization tokens are redacted from `log/slog` output.

---

## 4. Execution & Tool Safety
- [x] **Fail-Closed Tool Approvals:** Destructive actions (file writes, terminal execution) pause with status `PENDING` awaiting human sign-off via `POST /api/v1/tools/approve`.
- [x] **Immutable Audit Trail:** All tool approval decisions are recorded in an append-only audit ledger with cryptographic hashes.
- [x] **Timeout Limits:** All external provider calls and tool actions enforce context timeouts to prevent runaway resource consumption.

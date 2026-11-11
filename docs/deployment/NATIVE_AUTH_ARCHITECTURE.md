# NATIVE KODA AUTHENTICATION & BETTER AUTH COMPATIBILITY EVALUATION

## 1. Current Authentication Architecture Audit

Koda's backend is implemented in pure Go (`net/http` `ServeMux` in `cmd/koda`, `internal/server`, `internal/auth`, `internal/store`, `internal/domain`), paired with static ES modules (`web/dist`) embedded directly in the Go binary or served statically from Vercel (`vercel.json`).

### Existing Strengths
- Google OpenID Connect with PKCE + single-use nonce + RSA JWKS verification (`internal/auth/google.go`).
- Hosted redaction of unauthenticated `/api/v1/bootstrap` and `/api/v1/auth/status`.
- Cookie security (`HttpOnly`, `Secure` over TLS/proxy headers, `SameSite=None` in cross-origin hosted HTTPS, constant-time token comparison, HMAC-signed PKCE cookie verification).
- Per-user isolation across wallets, checkout quotes, payment orders, conversations, preferences, and autonomous engine tasks via `Server.resolveUserID(r)`.

### Verified Gaps for Native Accounts
1. **Sessions Stored in Local File Store (`internal/store/store.go`):** `Sessions` are currently persisted in `.koda/data/workspace_state.json`, which does not share across multi-instance containers or survive ephemeral Railway container rebuilds without a persistent volume.
2. **External Identity Coupling:** Previously, `domain.UserSession` only carried `GoogleSub` / `GoogleUser` / `ID`, without an explicit first-class canonical Koda `UserID` field (`userId`) independent of third-party OAuth subjects. *(Mitigated at the model/resolution layer in Mission 015 by adding `UserSession.UserID` + `AuthMethod` and resolving `sessionUserID(sess)` canonically first.)*
3. **No Native Credential Storage / Recovery Flows:** There are currently no `users`, `auth_accounts`, `auth_sessions`, or `verification_tokens` tables in PostgreSQL migrations `001`–`009`, nor password hashing / email verification / reset / per-user session revocation endpoints.

---

## 2. Better Auth Compatibility Evaluation

**Verdict: Do NOT embed Better Auth as a separate Node.js/TypeScript authentication server alongside Koda's Go backend.**

| Evaluation Criterion | Better Auth (Sidecar Node.js Service) | Native Koda Auth in Go (Recommended) |
| :--- | :--- | :--- |
| **Runtime Architecture** | Introduces a second Node.js HTTP service beside Go (`Dockerfile` + `railway.json`). | Zero new runtime; single Go binary in `Dockerfile` and Railway. |
| **Competing Auth Risk** | High: Node Better Auth would manage its own cookies/endpoints while Go `internal/server` enforces `koda_session`, CORS, `isAllowedHost`, and `resolveUserID`, risking session split and CSRF/cookie drift. | None: one session middleware (`validateSessionAuth` / `resolveUserID`) owns both native password logins and Google OIDC logins. |
| **Database Ownership** | Better Auth owns/expects TypeScript-managed migrations (`user`, `session`, `account`, `verification`), creating dual migration ownership with `koda -migrate`. | Single PostgreSQL migration pipeline (`migrations/010_...` under advisory lock `704202611`). |
| **Financial & Workspace FK Safety** | Requires cross-service identity sync to bind canonical `user_id` in `wallets`, `checkout_quotes`, `payments`, `financial_ledger_entries`. | Canonical `koda_usr_*` UUID generated and bound atomically on sign-up or first OAuth link in PostgreSQL. |

**Recommendation:** Keep Better Auth's *conceptual schema separation* (canonical `users`, linked `auth_accounts` supporting `email_password` + `google_oidc`, persistent `auth_sessions`, expiring single-use `verification_tokens`) **implemented natively inside Koda's Go backend** rather than introducing a TypeScript Better Auth runtime.

---

## 3. Proposed Native Go Authentication Plan (Migration `010`, Pending Founder Approval)

### A. Canonical Identity & Account Tables (PostgreSQL `010_native_koda_accounts.sql`)
1. `users`: `id` (`koda_usr_<uuid>`, PK), `email` (unique case-insensitive index), `email_verified` (`BOOLEAN`), `display_name`, `role`, `status` (`active | suspended`), `created_at`, `updated_at`.
2. `auth_accounts`: `id`, `user_id` (`FK -> users.id`), `provider` (`native_password | google_oidc`), `provider_account_id` (Google `sub` or normalized email), `password_hash` (Argon2id PHC string via `golang.org/x/crypto/argon2`), `created_at`, `UNIQUE(provider, provider_account_id)`.
3. `auth_sessions`: `id` (hashed 256-bit bearer/cookie token SHA-256 stored at rest, never raw secret in DB), `user_id` (`FK -> users.id`), `auth_method`, `expires_at`, `revoked_at`, `user_agent_hash`, `created_at`, `last_seen_at`.
4. `verification_tokens`: `id`, `user_id`, `purpose` (`verify_email | password_reset`), `token_hash` (SHA-256), `expires_at`, `consumed_at`.

### B. Security Controls
- **Passwords:** Argon2id (`time=3, memory=64MB, threads=2, keyLen=32`) with 16-byte CSPRNG salt; minimum password length & breach-common check; constant-time verification.
- **Account Recovery & Enumeration Resistance:** Generic `202 Accepted` on `POST /api/v1/auth/password-reset/request` regardless of email existence; single-use time-limited SHA-256-hashed reset tokens; invalidating all active sessions upon password change.
- **Session Revocation:** `POST /api/v1/auth/logout` revokes caller's PostgreSQL session row (`revoked_at = NOW()`); `POST /api/v1/auth/sessions/revoke-all` revokes all sessions for the user across devices.
- **Cross-Account Protection:** Only allow linking Google OIDC onto an existing email account **if both** the Google ID token asserts `email_verified == true` **and** the user explicitly verifies ownership or signs into the matching verified primary account (never blindly auto-merge unverified emails!).

---

## 4. Migration Risks & Mitigations
1. **Legacy Wallet / Conversation `user_id` Continuity:** Existing dev/staging test wallets and conversations keyed directly on Google `sub` (e.g., `"1038..."`) or `"user_primary"` would break if `user_id` switches abruptly without mapping.
   - **Mitigation:** Look up `auth_accounts(provider='google_oidc', provider_account_id=sub)` during Google callback -> resolve linked `users.id`; for pre-existing Google subjects without a `users` row, backfill `users.id = legacy_sub` (or link `legacy_user_id` in one atomic migration) so wallets and conversations remain intact with zero orphaned balances.
2. **Cookie vs Bearer Transition:** `web/dist` supports both `HttpOnly` `koda_session` cookie (HTTPS cross-origin) and explicit token headers (`Authorization: Bearer` / `X-Koda-Session-Token`). Keep hashing session lookup uniform across both transport mechanisms.
3. **Email Delivery Provider Dependency:** Password reset and email verification require transactional email delivery (SMTP/Resend/Postmark) — blocked until founder selects an email transport provider.

---

## 5. Founder Decisions Required Before Authoring Migration `010`
1. Confirm **native Go auth** (no separate Node.js Better Auth service) as the single authentication system.
2. Confirm whether **self-service email/password sign-up** is enabled at staging launch or invite-only/staging-gated first.
3. Select the **transactional email provider** (for email verification and password reset links) and sender domain (`kodadev.in`).
4. Decide **legacy ID continuity policy** for existing Google OIDC subjects (`preserve existing sub as canonical ID on backfill` vs `explicit re-key`).

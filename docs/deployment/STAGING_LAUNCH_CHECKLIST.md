# KODA STAGING LAUNCH CHECKLIST (RAILWAY + VERCEL + POSTGRESQL)

Legend:
- `[REPO READY]` — Implemented and verified locally in code/config/tests.
- `[FOUNDER / EXTERNAL ACCOUNT REQUIRED]` — Requires Railway, Vercel, DNS, Google Cloud, or Payment Gateway dashboard access and explicit founder approval.

---

## 1. Railway Project & PostgreSQL Provisioning
- [x] `[REPO READY]` `Dockerfile` compiles static non-root (`koda:koda`) runtime image with embedded `/app/migrations` and `/healthz` healthcheck.
- [x] `[REPO READY]` `railway.json` sets `builder: DOCKERFILE`, `preDeployCommand: ["/app/koda -migrate"]`, `startCommand: "/app/koda"`, `healthcheckPath: "/healthz"`.
- [ ] `[FOUNDER / EXTERNAL ACCOUNT REQUIRED]` Create Railway project + `staging` environment and attach managed PostgreSQL 16 service (`DATABASE_URL`).

## 2. Environment Variable Configuration (No Real Money / No Committed Secrets)
- [ ] `[FOUNDER / EXTERNAL ACCOUNT REQUIRED]` Configure Railway `staging` variables:
  - `ENV=staging`
  - `KODA_HOST=0.0.0.0` (Railway injects `PORT`)
  - `DATABASE_URL=${{Postgres.DATABASE_URL}}`
  - `KODA_AUTO_MIGRATE=false`
  - `KODA_REQUIRE_POSTGRES=true`
  - `ALLOWED_HOSTS=<staging-frontend-domain>,<staging-railway-domain>` (never `*` or blanket `*.vercel.app`)
  - `KODA_OPERATOR_TOKEN=<unique 24+ byte hex secret generated securely>`
  - `KODA_SESSION_SECRET=<unique 32+ byte hex secret generated securely>`
  - `ENABLE_SIMULATED_PAYMENTS=true` (staging only; automatically hard-disabled when `ENV=production`)
  - Non-live FX bootstrap or DB seed: e.g. valid persisted row in `fx_snapshots` + `fee_rules` (or temporary `KODA_FX_USD_INR_PAISE` override in non-live staging testing)
  - Optional AI / OAuth staging credentials (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URL=https://<staging-railway-domain>/auth/google/callback`)

## 3. Migration Execution & Schema Safety
- [x] `[REPO READY]` `koda -migrate` runs embedded `001`–`009` atomically under PostgreSQL advisory lock `704202611` with SHA-256 verification.
- [x] `[REPO READY]` With `KODA_AUTO_MIGRATE=false`, app startup runs `VerifyEmbeddedSchemaApplied` read-only and fails closed on missing/modified migrations.
- [ ] `[FOUNDER / EXTERNAL ACCOUNT REQUIRED]` Confirm Railway `preDeployCommand` (`/app/koda -migrate`) completes before web service receives traffic and `schema_migrations` contains `9` rows.

## 4. Domain, TLS & CORS / Host Security
- [x] `[REPO READY]` `Host: healthcheck.railway.app` allowed strictly on `GET`/`HEAD` `/healthz` and `/readyz` probes (blocked `403` on `/api/*` and CORS `Origin`).
- [x] `[REPO READY]` Hosted cookies (`koda_session`) enforce `HttpOnly`, `Secure` over HTTPS proxy headers, and `SameSite=None` for Vercel -> Railway cross-origin auth.
- [ ] `[FOUNDER / EXTERNAL ACCOUNT REQUIRED]` Enable Railway public HTTPS domain (`RAILWAY_PUBLIC_DOMAIN`) and match Vercel staging frontend origin in `ALLOWED_HOSTS` and Google OAuth Authorized Redirect URIs.

## 5. First Deployment Procedure & Smoke Checks
- [ ] `[FOUNDER / EXTERNAL ACCOUNT REQUIRED]` Trigger initial Railway staging deploy from verified commit, inspect pre-deploy migration logs, then verify:
  1. `GET https://<staging-railway-domain>/healthz` -> `200 {"status":"ok",...}`
  2. `GET https://<staging-railway-domain>/readyz` -> `200 {"status":"ready","database":true,"storage":"postgresql"}`
  3. `GET https://<staging-railway-domain>/api/v1/bootstrap` -> `200` with `"sessionToken":""`, `"profile":null`, `"wallet":null`
  4. `GET https://<staging-railway-domain>/api/v1/wallet/summary` (unauthenticated) -> `401`
  5. `OPTIONS /api/v1/bootstrap` with untrusted `Origin: https://evil.example` -> `403 CROSS_ORIGIN_FORBIDDEN`
  6. Seed non-live test `fx_snapshots` + `fee_rules` row, create quote via authenticated test session, redeploy/restart container, verify quote & ledger persist.

## 6. Monitoring, Backup & Rollback Readiness
- [ ] `[FOUNDER / EXTERNAL ACCOUNT REQUIRED]` Configure Railway deployment alerts / log monitoring for HTTP `5xx`, `/readyz` `503` transitions, and DB connection errors.
- [ ] `[FOUNDER / EXTERNAL ACCOUNT REQUIRED]` Verify managed PostgreSQL automated snapshots are enabled and execute one manual pre-rollout `pg_dump` + `pg_restore --list` sanity test ([BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md)).
- [ ] `[FOUNDER / EXTERNAL ACCOUNT REQUIRED]` Document Railway deployment rollback (`Redeploy` previous healthy revision; restore pre-migration `pg_dump` into fresh DB if schema revert is required).

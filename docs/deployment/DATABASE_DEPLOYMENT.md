# DATABASE DEPLOYMENT & MIGRATION SPECIFICATION

## 1. Storage Overview
Koda implements a dual-persistence abstraction:
- **Local Development / Standalone:** Concurrency-safe atomic file-backed JSON store with cross-process directory locking (`.koda/data/state.json`).
- **Hosted Production:** Enterprise PostgreSQL 15+ with row-level locking (`SELECT ... FOR UPDATE`), transaction isolation (`LevelReadCommitted`), and automated migration tracking.

The Go binary registers the native PostgreSQL driver via `github.com/lib/pq`.

---

## 2. Migration Catalog
All database migrations reside in `migrations/` and execute sequentially in forward order:

| File | Migration Name | Purpose |
| :--- | :--- | :--- |
| `001_wallet_and_billing.sql` | `001_wallet_and_billing` | Provisions `wallets`, `wallet_transactions`, and `payments` tables with non-negative balance check constraints. |
| `002_wallet_topup_idempotency.sql` | `002_wallet_topup_idempotency` | Enforces unique `reference_id` index on `wallet_transactions` to eliminate duplicate credits. |
| `003_payments_provider_order_id_unique.sql` | `003_payments_provider_order_id_unique` | Enforces unique `provider_order_id` on payments table. |
| `004_payment_identifier_namespace_isolation.sql`| `004_payment_identifier_namespace_isolation` | Indexes `(gateway, provider_order_id)` to isolate multiple payment gateway namespaces. |
| `005_wallet_reservation_reference_unique.sql` | `005_wallet_reservation_reference_unique` | Enforces atomic uniqueness for reservation hold and release ledger references. |
| `006_provider_attempts.sql` | `006_provider_attempts` | Provisions `provider_attempts` table tracking durability, token count metrics, and reconciliation state. |
| `007_fx_fee_quotes.sql` | `007_fx_fee_quotes` | Provisions `fx_snapshots`, `fee_rules`, and `checkout_quotes` for FX snapshots, fee schedules, and quote-bound checkout. |
| `008_financial_ledger_and_passthrough.sql` | `008_financial_ledger_and_passthrough` | Provisions `financial_ledger`, micro-paise wallet columns, AI pass-through tracking, goodwill credits, and disputes. |
| `009_financial_config_lifecycle.sql` | `009_financial_config_lifecycle` | Hardens active FX/fee-rule lifecycle indexing, non-live schedule flags, and configuration auditability. |

---

## 3. Production & Staging Provisioning (Railway PostgreSQL)

### Step 1: Provision Managed Database
1. In the Railway project dashboard, add a **PostgreSQL** service (managed PostgreSQL 16).
2. Link the Koda backend service variable `DATABASE_URL` to `${{Postgres.DATABASE_URL}}` (or reference variable).

### Step 2: Automated Pre-Deploy Migrations (`koda -migrate`)
Never run raw `psql -f` directly against production tables unless recovering from an emergency, because `koda -migrate` tracks every applied file and SHA-256 checksum in `schema_migrations` under PostgreSQL advisory lock `704202611`:

```json
"preDeployCommand": ["/app/koda -migrate"]
```

To run manually against an explicit target database:
```bash
DATABASE_URL="postgres://..." /app/koda -migrate
```

At application startup when `KODA_AUTO_MIGRATE=false` (default in `ENV=production`), Koda performs a read-only `VerifyEmbeddedSchemaApplied` check and fails closed (`exit 1`) if any of migrations `001`–`009` are missing or checksum-mismatched.

### Step 3: Verification Query
```sql
SELECT version, filename, checksum, applied_at
FROM schema_migrations
ORDER BY version ASC;
-- Expected: 9 rows (001_wallet_and_billing through 009_financial_config_lifecycle)
```

---

## 4. Connection Pooling & Resource Limits
Configured in `internal/server/server.go`:
- `db.SetMaxOpenConns(25)`: Prevents exhausting server connection limits.
- `db.SetMaxIdleConns(5)`: Retains warm connections for low-latency queries.
- `db.SetConnMaxLifetime(5 * time.Minute)`: Rotates stale connections gracefully.

---

## 5. Fail-Safe Operating Guarantee
If `DATABASE_URL` or `POSTGRES_URL` is set, but the database is unreachable or credentials fail, the server **fails fast on boot** and terminates with code 1. **Koda never silently falls back to in-memory or uncommitted local storage when production database configuration is present.**

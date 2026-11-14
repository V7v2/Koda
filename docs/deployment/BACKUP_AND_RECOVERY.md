# BACKUP AND RECOVERY SPECIFICATION

## 1. Data Classification
Koda persists two tiers of operational data:
1. **Critical Financial & User Data (PostgreSQL):** Wallets, immutable ledger transactions, payment records, durable provider attempts, conversations, and messages.
2. **Configuration & Workspace Metadata:** Project context notes, memory anchors, and provider account routing preferences.

---

## 2. Automated PostgreSQL Backups (Railway)
- **Snapshot Frequency:** Automated daily snapshots managed by Railway with 7-day retention.
- **Point-in-Time Recovery (PITR):** Supported on Railway Team/Pro plans with write-ahead log (WAL) archiving.

---

### Manual Database Export Procedure
Before applying schema migrations or deploying breaking changes, create and verify a compressed logical backup:
```bash
# 1. Dump entire PostgreSQL database (schema, data, financial ledger, schema_migrations)
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-privileges --file="koda_backup_$(date +%Y%m%d_%H%M%S).dump"

# 2. Verify archive integrity cleanly without modifying live DB
pg_restore --list koda_backup_*.dump > /dev/null && ls -lh koda_backup_*.dump
```

---

## 4. Recovery & Rollback Procedure

### A. Disposable Restore Verification (Recommended Before Rollout)
```bash
createdb "$TEST_POSTGRES_ADMIN_URL/koda_restore_check"
pg_restore --no-owner --no-privileges -d "$TEST_RESTORE_DATABASE_URL" koda_backup_latest.dump
psql "$TEST_RESTORE_DATABASE_URL" -c "SELECT version, checksum FROM schema_migrations ORDER BY version;"
DATABASE_URL="$TEST_RESTORE_DATABASE_URL" /app/koda -migrate
# Expect: PostgreSQL migrations verified/applied successfully (0 newly applied)
```

### B. Failed Deployment / Rollback Procedure
1. **If `preDeployCommand` (`/app/koda -migrate`) fails:**
   - Each migration executes inside an isolated PostgreSQL transaction with its `schema_migrations` row insert; Railway aborts the rollout before booting the new container, leaving traffic on the previous healthy revision.
2. **If a new web revision fails healthcheck or runtime smoke checks:**
   - Roll back immediately in Railway (`Deployments` -> previous healthy deployment -> `Redeploy`) or via Railway CLI.
   - If database state must also be restored to pre-migration state, put traffic in maintenance, restore into a fresh PostgreSQL database using `pg_restore`, switch `DATABASE_URL` to the restored database, confirm `DATABASE_URL="$NEW_DATABASE_URL" /app/koda -migrate` succeeds, and verify `GET /readyz` returns `200 ready`.

### C. Disaster Recovery & Restoration
```bash
# 1. Provision fresh PostgreSQL service & capture NEW_DATABASE_URL
# 2. Restore schema, financial ledger, FX/fee config, and schema_migrations
pg_restore --clean --if-exists --no-owner --no-privileges -d "$NEW_DATABASE_URL" koda_backup_latest.dump

# 3. Verify migration integrity & update DATABASE_URL on Koda backend service
DATABASE_URL="$NEW_DATABASE_URL" /app/koda -migrate
railway variables --set "DATABASE_URL=$NEW_DATABASE_URL"

# 4. Verify health and database readiness
curl -fsS https://<your-railway-domain>/healthz
curl -fsS https://<your-railway-domain>/readyz
```

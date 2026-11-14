# INCIDENT RESPONSE & TRIAGE PROTOCOL

## 1. Incident Severity Definitions & Escalation

| Level | Classification | Impact Threshold | SLA Response | Incident Commander |
| :---: | :--- | :--- | :---: | :--- |
| **Sev-1** | **Platform Critical** | Public app down; database failure; data breach or account leakage. | < 15 min | DevOps Lead & Founder/CEO |
| **Sev-2** | **Financial / Billing** | Payment processed but balance not credited; double debit incident. | < 1 hour | Finance Lead & Engineering |
| **Sev-3** | **Provider Degraded** | Upstream AI provider outage (OpenAI / Claude); high stream failure rate. | < 2 hours | Product / Engineering Lead |
| **Sev-4** | **Cosmetic / Minor** | Isolated visual defect; non-blocking navigation anomaly. | < 24 hours | Support Lead |

---

## 2. Emergency Operational Playbooks

### Playbook A: Database Connection Failure (Sev-1)
1. **Symptom:** `/readyz` returns HTTP 503 `DATABASE_UNAVAILABLE`.
2. **Action:**
   - Inspect Railway PostgreSQL metrics (CPU, RAM, connection pool count).
   - If connections exhausted, restart backend service to release leaked connection handles.
   - Verify network connectivity from container to PostgreSQL host.

### Playbook B: Upstream AI Provider Outage (Sev-3)
1. **Symptom:** Chat requests to Claude or OpenAI return 500/503 errors.
2. **Action:**
   - Verify official provider status page (e.g. `status.openai.com`, `status.anthropic.com`).
   - If outage is confirmed, switch default router preference to healthy alternative provider in `/settings.html` or update fleet priority.
   - The autonomous router will automatically down-weight degraded providers.

### Playbook C: Compromised Secret or Operator Token (Sev-1)
1. **Action:**
   - Immediately rotate `KODA_OPERATOR_TOKEN` in Railway environment variables.
   - Trigger zero-downtime redeploy (`railway up` or redeploy in dashboard).
   - Review audit log records (`auditLog` table) for unauthorized invocations.

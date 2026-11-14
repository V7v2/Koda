# 04 — TEAM ROLES AND ACCESS MODEL

## 1. Operating Model Overview
Koda operates under founder leadership with a functional six-person operating team. Access permissions are strictly governed by the principle of **least privilege**, zero shared credentials, and separation between development and production environments.

---

## 2. Six-Person Role Matrix

### Role 1: Founder / CEO — Strategic Leadership
- **Primary Responsibilities:**
  - Product vision and strategic roadmap prioritization.
  - Final approval on commercial pricing, provider partnerships, and production deployments.
  - Capital allocation, business model adjustments, and executive leadership.
- **Decision Authority:**
  - Ultimate sign-off on changes to ledger exchange rates, pricing tiers, and legal terms.
  - Final escalation authority on security or critical incident disclosures.
- **Permission Boundaries:**
  - High-level analytics, financial reporting dashboards, and operator admin controls.
  - Does not manage raw production deployment secrets or daily pull requests.

### Role 2: Technical / DevOps Lead
- **Primary Responsibilities:**
  - Infrastructure provisioning, continuous integration, and production deployment pipelines.
  - Site reliability, database backup policies, uptime monitoring, and TLS certificates.
  - Server-side environment secrets management (production API keys, gateway tokens).
- **Decision Authority:**
  - Architectural approvals for cloud infrastructure, networking, and security policies.
- **Permission Boundaries:**
  - Production cloud accounts, domain DNS records, container registries, and server env files.
  - No direct authority to modify billing models or consumer financial terms without CEO sign-off.

### Role 3: Product / Engineering Lead
- **Primary Responsibilities:**
  - Feature implementation across backend (`internal/*`) and frontend (`web/dist/*`).
  - Bug prioritization, code reviews, unit and regression test coverage.
  - Coordinating provider adapter integration and engine router optimization.
- **Decision Authority:**
  - Repository branch merges, code formatting guidelines, and architectural refactoring.
- **Permission Boundaries:**
  - Full write access to GitHub development branches (`koda-2-0`, feature branches).
  - Staging environment deployment access; no direct production database write privileges.

### Role 4: Marketing Lead
- **Primary Responsibilities:**
  - Public brand positioning, landing page messaging (`web/dist/index.html`), and feature communication.
  - Content strategy, developer community outreach, and product release notes.
  - Ensuring promotional claims strictly reflect verified platform capabilities.
- **Decision Authority:**
  - Public website copy, social communications, and media assets.
- **Permission Boundaries:**
  - Content repository branches and CMS tools; no access to backend code, customer databases, or infrastructure.

### Role 5: Customer Support / Community Lead
- **Primary Responsibilities:**
  - User support, ticket intake, issue triage, and bug reproduction.
  - Monitoring community channels (Discord, GitHub Discussions, user forums).
  - Escalating critical billing discrepancies, authorization failures, or outages to engineering.
- **Decision Authority:**
  - Issue severity classification (Sev-1 through Sev-4) and support response drafting.
- **Permission Boundaries:**
  - Read-only customer support portal, audit log viewer, and documentation repos.
  - Zero direct access to modify customer wallet balances or user passwords.

### Role 6: Finance / Operations Lead
- **Primary Responsibilities:**
  - Financial reconciliation between external payment gateway collections (Razorpay/Stripe) and internal Koda credit grants.
  - Monitoring AI provider invoice costs (OpenAI, Anthropic, Gemini) versus credit burn revenue.
  - Operational compliance, vendor management, and business reporting.
- **Decision Authority:**
  - Accounting ledger reconciliation reports and operational expenditure tracking.
- **Permission Boundaries:**
  - Read-only access to billing transaction ledgers and payment gateway reporting.
  - Explicitly prohibited from moving customer funds or executing arbitrary credit adjustments.

---

## 3. Team Access Matrix Summary

| Role | Git Code Access | Staging Deploy | Prod Secrets | DB Read | DB Write | Financial Ledger |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Founder / CEO** | Read/Admin | No | No (Audited) | Read-only | No | Full View |
| **DevOps Lead** | Admin | Full | Full Access | Full (Admin)| Audit-only | Audit Logs |
| **Product Lead** | Write | Full | Test Keys | Staging | Staging | Test Ledgers |
| **Marketing Lead** | Web/Docs | Staging Web | None | None | None | None |
| **Support Lead** | Docs/Issues | None | None | Masked View | None | User View |
| **Finance Lead** | Docs/Reports| None | None | Audit-only | None | Full View |

---

## 4. Escalation Paths

1. **Security / Data Breach Incident (Sev-1):**
   - Finder -> DevOps Lead -> Engineering Lead -> Founder/CEO.
   - Immediate freeze of affected endpoints; rotation of API keys.
2. **Billing / Ledger Discrepancy (Sev-2):**
   - Support Lead -> Finance Lead -> Engineering Lead.
   - Verification of transaction logs against gateway records.
3. **Provider Outage / Major Model Degradation (Sev-3):**
   - Support / Automated Monitor -> Engineering Lead.
   - Switch Auto router to fallback model; update user status banner.
4. **General UI / Minor Bug (Sev-4):**
   - Support Lead logs ticket -> Product Lead schedules in sprint.

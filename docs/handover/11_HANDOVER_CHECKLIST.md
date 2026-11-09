# 11 — HANDOVER CHECKLIST

## 1. Handover Milestone Sign-Off
Use this checklist to track the structured onboarding of the six-person operating team under Founder leadership.

---

### Step 1: Repository & Codebase Access Preparation
- [x] Repository cleaned of all sensitive secrets, local API keys, and test credit cards.
- [x] Unit tests passing 100% across all 11 Go packages (`go test -count=1 ./...`).
- [x] Static code analysis clean with zero warnings (`go vet ./...`).
- [x] Frontend ES2024 assets validated for syntax integrity.
- [ ] Technical Lead invited to GitHub repository (`https://github.com/V7v2/Koda.git`) with admin privileges.
- [ ] Product / Engineering Lead granted write access to working branches.

---

### Step 2: Role-Specific Onboarding Review

#### 1. Founder / CEO
- [ ] Read `01_EXECUTIVE_BRIEF.md`.
- [ ] Reviewed `04_TEAM_ROLES_AND_ACCESS.md` decision authorities.
- [ ] Verified pricing packages in `07_FINANCIAL_AND_USAGE_MODEL.md`.

#### 2. Technical / DevOps Lead
- [ ] Reviewed `03_TECHNICAL_ARCHITECTURE.md`.
- [ ] Executed local launch from `05_OPERATIONS_RUNBOOK.md`.
- [ ] Verified server logs and port binding on `http://127.0.0.1:8420`.
- [ ] Reviewed `06_SECURITY_AND_TRUST.md` secret handling guidelines.

#### 3. Product / Engineering Lead
- [ ] Reviewed `02_PRODUCT_SPECIFICATION.md` user journeys.
- [ ] Verified Auto and Manual routing flows in the web workspace.
- [ ] Inspected reservation and settlement handlers in `internal/billing/wallet_service.go`.
- [ ] Reviewed `10_KNOWN_ISSUES_AND_ROADMAP.md` backlog.

#### 4. Marketing Lead
- [ ] Reviewed `08_MARKETING_AND_BRAND_BRIEF.md`.
- [ ] Inspected public landing page copy in `web/dist/index.html`.
- [ ] Verified that all promotional claims reflect verified product capabilities.

#### 5. Customer Support / Community Lead
- [ ] Reviewed `09_CUSTOMER_SUPPORT_PLAYBOOK.md`.
- [ ] Understood Sev-1 through Sev-4 escalation procedures.
- [ ] Familiarized with common error codes (`402 INSUFFICIENT_BALANCE`, `UNKNOWN_PROVIDER`).

#### 6. Finance / Operations Lead
- [ ] Reviewed `07_FINANCIAL_AND_USAGE_MODEL.md`.
- [ ] Understood integer minor unit pricing and credit rates.
- [ ] Verified ledger transaction table schema (`wallet_transactions`).

---

### Step 3: Production Readiness & Deployment Gates
- [ ] Staging environment provisioned.
- [ ] Cloud provider API keys configured in staging vault.
- [ ] Payment processor merchant account approved and sandbox webhook configured.
- [ ] Live payment test executed with test cards.
- [ ] Final launch sign-off from Founder / CEO.

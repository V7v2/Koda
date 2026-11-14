# TEAM DEPLOYMENT & INFRASTRUCTURE ACCESS MATRIX

## 1. Principles of Infrastructure Governance
Production infrastructure access is strictly restricted based on the principle of **least privilege**. No shared accounts or unrotated keys are permitted.

---

## 2. Team Role Responsibilities & Access Boundaries

| Role | Cloud Platform Access | Production Secret Access | Deployment Authority | Incident Duty |
| :--- | :--- | :--- | :---: | :---: |
| **Founder / CEO** | Owner on Vercel & Railway | Emergency Access Only | Final Approval | Executive Lead |
| **DevOps Lead** | Admin on Vercel & Railway | Full (Production Key Vault) | Primary Deployer | Primary Responder |
| **Product Lead** | Staging Access Only | Staging Test Keys | Staging Deployer | Escalation Point |
| **Marketing Lead** | Vercel Analytics / Content | None | None | Communication |
| **Customer Support Lead** | Read-Only Audit Dashboards | None | None | Triage Intake |
| **Finance Lead** | Read-Only Payment Dashboards | None | None | Financial Audit |

---

## 3. High-Impact Actions Requiring Founder Authorization
The following operations MUST receive explicit written sign-off from the Founder / CEO before execution:
1. Activating live payment processing or real credit card collection.
2. Promoting infrastructure architecture changes or provisioning new paid cloud services.
3. Modifying internal wallet credit conversion rates or pricing tiers.
4. Performing production database schema drops, data migrations, or rollbacks.
5. Granting new administrative or secret access to external contributors.

---

## 4. Secret Rotation & Access Revocation Policy
- When an employee or team member departs, access MUST be revoked within 1 hour:
  1. Remove user from Railway and Vercel team accounts.
  2. Rotate `KODA_OPERATOR_TOKEN`.
  3. Rotate provider API keys (`OPENAI_API_KEY`, etc.) if compromised.
- Every production credential MUST be rotated at least every 90 days.

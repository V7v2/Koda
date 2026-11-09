# 09 — CUSTOMER SUPPORT PLAYBOOK

## 1. Support Philosophy & Tone
- **Empathy, Clarity, Precision:** Respect customer technical intelligence while delivering straightforward, actionable answers.
- **Root-Cause Transparency:** Never blame the user when a provider error or system fault occurs. Explain what happened honestly and outline the immediate fix.

---

## 2. Issue Severity Classification

| Level | Severity Name | Description | Target Response Time | Escalation Contact |
| :---: | :--- | :--- | :---: | :--- |
| **Sev-1** | **Critical Outage / Security** | Platform down; cross-account data leak; unauthorized balance drain. | < 15 minutes | DevOps Lead + Founder/CEO |
| **Sev-2** | **Billing / Credit Error** | Payment completed but credits not granted; double debit recorded. | < 2 hours | Finance Lead + Engineering |
| **Sev-3** | **Provider Failure / Degradation** | OpenAI/Claude streaming failing; fallback router looping. | < 4 hours | Product / Engineering Lead |
| **Sev-4** | **Minor UI / Non-Blocking Defect** | Visual glitch; typo; dark/light theme flicker; cosmetic bug. | < 24 hours | Support Lead / Product Team |

---

## 3. Standard Troubleshooting Triage Steps

### Step 1: Gather Required Ticket Information
When triaging any user-reported issue, ensure the following fields are captured:
1. User Account Email or Session Identifier.
2. Conversation ID (found in URL query `?conv=...` or thread metadata).
3. Selected Routing Mode (**Auto** or **Manual**).
4. Target Model (e.g., `gpt-4o`, `claude-3-5-sonnet`, `gemini-2-flash`).
5. Exact error message or HTTP status code displayed in UI toast/banner.
6. Timestamp of incident (with time zone).

### Step 2: Common Support Scenarios & Resolution Scripts

#### Scenario A: User reports "Insufficient balance" (HTTP 402)
- **Root Cause:** User's available credits are below the required reservation threshold (typically 15–30 credits).
- **Resolution:**
  - Guide the user to the Wallet pill in the topbar or `/settings.html`.
  - Explain that Koda requires a temporary hold before initiating a turn to prevent unbounded overages.
  - Advise purchasing a top-up pack to restore immediate access.

#### Scenario B: User reports "Provider Offline" or "Falling back to Diagnostic Sandbox"
- **Root Cause:** Cloud API keys for the requested provider are unconfigured on the host server.
- **Resolution:**
  - Confirm whether the server is operating in self-hosted mode without configured keys.
  - If self-hosting, direct the user to the Operations Runbook to configure `OPENAI_API_KEY`, etc.
  - If on managed cloud, escalate to DevOps Lead (Sev-3) to inspect server provider environment variables.

#### Scenario C: User reports "Payment Completed but Credits Not Reflected"
- **Root Cause:** Payment gateway webhook dropped or delay in payment provider notification.
- **Resolution:**
  - Request the user's Gateway Transaction ID (`pay_...`).
  - Finance Lead verifies the gateway dashboard for `SUCCEEDED` status.
  - If confirmed, trigger server-side idempotent reconciliation or manual administrative ledger grant using `KODA_OPERATOR_TOKEN`.

---

## 4. Refund & Dispute Policy
- If a turn fails to deliver a complete response due to an upstream provider drop, Koda's wallet ledger automatically releases the reservation.
- If a customer was charged credits for an empty or corrupted turn, Support can verify the turn in the `messages` table and issue a compensatory credit adjustment.

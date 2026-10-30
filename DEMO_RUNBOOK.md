# Koda Genesis — Exhibition Runbook (October 31, 2026)

This runbook provides the exact, deterministic demonstration sequence for the Koda sovereign AI workspace exhibition.

---

## 1. Verified Executables & Launch Commands

Both executables are compiled, standalone, zero-dependency Go binaries embedding the complete Monochrome Precision frontend.

### Primary Release Candidate (Enhanced Overnight Candidate)
- **File:** `koda_exhibition_candidate_20261031.exe`
- **Size:** `14,061,568 bytes`
- **SHA-256:** `F1565BF8D59CDA2FB53BDE4C5336A9155FDF842993E55776076EA64D3107F5E1`
- **Features Included:** Evidence Ledger (11 items), Execution Badges (`SIMULATED`, `LIVE`), Permission Tiers Explainer (Tiers 0, 1, 2), Snapshot SHA-256 Verification, Guided Repo-Inspector Workflow (7-stage stepper), Security Finding A-1 Guard.

### Frozen Release (Baseline from Step 4 Audit)
- **File:** `koda_exhibition_20261031.exe`
- **Size:** `14,011,904 bytes`
- **SHA-256:** `59A8C3B85694EE88723267377ACF6E2B5AE956A11FC4D851539A0318DACEE8EA`

---

## 2. Launch Instructions

### Recommended Launch Command (PowerShell / Command Prompt)
Run the candidate from the workspace root:

```powershell
.\koda_exhibition_candidate_20261031.exe
```

By default, Koda starts listening on local loopback:
- **Canonical Workspace URL:** `http://127.0.0.1:8420/app.html`
- **Canonical Docs & Specs:** `http://127.0.0.1:8420/docs.html`
- **Security & Identity:** `http://127.0.0.1:8420/auth.html`
- **Persistent Store:** `.koda/data/` (or specify isolated directory)

### Isolated Rehearsal Mode (Protects Real Data)
To test during rehearsal without modifying real `.koda/data`:

```powershell
.\koda_exhibition_candidate_20261031.exe -port 8428 -data-dir .koda/test_overnight
```
Then navigate to: `http://127.0.0.1:8428/app.html`.

### Port Conflict Fallback
If port 8420 is occupied:
```powershell
.\koda_exhibition_candidate_20261031.exe -port 8425
```

---

## 3. Four-Minute Exhibition Demonstration Workflow

### Minute 1: Sovereign Architecture & Execution Badges
1. Open `http://127.0.0.1:8420/app.html` in Chrome or Edge.
2. Highlight the **Monochrome Precision** workspace interface (pure black `#000`, 1px borders, text diet under 50 words on dashboard, zero third-party telemetry, self-hosted typography).
3. In the model dropdown at the top of the composer, select:
   `Diagnostic Sandbox (koda-diagnostic-v1)`
4. Send an offline prompt:
   ```text
   Verify local sovereign runtime status.
   ```
5. Point out the **Execution Badge**:
   - The assistant response header displays an explicit `SIMULATED` pill badge (`status-indicator--pending`).
   - Contrast this with live provider execution: *"Koda never fakes a live response. If an external API is not configured or in sandbox mode, execution is honestly badged as SIMULATED."*

---

### Minute 2: Evidence Ledger & Security Finding A-1
1. In the right-hand **Inspector** panel, click the **Evidence** tab (shows `Evidence 11`).
2. Show the judges the live Evidence Ledger:
   - **Filter Pills:** Click `Verified` (8 items), `Implemented` (1), `Simulated` (1), `Proposed` (1).
   - Point out **Security Finding A-1 Context-Preview Guard**:
     *"During our security audit, we identified Finding A-1: prompt assembly preview lacked session token verification. We patched `GET /api/v1/projects/:id/context-preview` with strict loopback session authorization, verified by automated test `TestContextPreviewRequiresSessionAuthorization`."*
   - Point out other verified milestones: AES-256 Vault, Anti-DNS Rebinding, AST Math Evaluator, MCP Server.

---

### Minute 3: Guided Repo-Inspector Workflow & Permission Tiers
1. Switch to the **Tasks** tab in the Inspector.
2. At the top of the tab, demonstrate the **Guided Repo-Inspector Workflow Stepper**:
   - Shows `Stage 1: Repository & Environment Inspection`.
   - Click **Advance Stage →** to step through:
     `Inspect → Plan → Implement → Test → Review → Verify → Report`.
   - Explain: *"Every change in Koda follows an evidence-based loop with explicit checkpoints."*
3. Switch to the **Approvals** tab:
   - Click the **Permission Policy (Tiers 0, 1, 2)** accordion to expand it:
     - **Tier 0:** Autonomous Read-Only (session token guarded).
     - **Tier 1:** Workspace Mutation (operator session + audit log).
     - **Tier 2:** Restricted External Execution (consequential file/shell actions halt for operator sign-off).
   - Click **Trigger Tool Gate** and click **Approve** to demonstrate fail-closed execution.

---

### Minute 4: Snapshot SHA-256 Verification & Export
1. Switch to the **Memory** tab.
2. Click **Verify SHA-256**:
   - The **Snapshot SHA-256 Integrity Verification** modal opens.
   - Click **Hash Current Workspace**.
   - Show the result card:
     - Status: `Cryptographically Verified (Valid)`
     - SHA-256: 64-character hex digest
     - Header Check: `MATCHES X-Koda-Snapshot-SHA256`
     - Counts of projects, conversations, and tasks.
3. Click **Export JSON**:
   - Downloads the canonical portable archive.
4. Conclude: *"Koda gives developers and operators complete sovereignty over their data, their AI models, and their agent execution."*

---

## 4. Emergency Troubleshooting & Recovery

| Issue | Root Cause | Immediate Fix |
| :--- | :--- | :--- |
| **Port occupied (`bind: address already in use`)** | Another background daemon is holding port 8420. | Launch with `-port 8425` or `-port 8428`. |
| **Page shows blank or loading spinner** | Browser cached old JS/CSS bundle. | Hard refresh using `Ctrl + F5` or open in an Incognito window. |
| **Provider credential error** | Cloud model selected without API key. | Switch model dropdown to `Diagnostic Sandbox (koda-diagnostic-v1)`. |
| **Need to wipe rehearsal data** | Test runs created scratch notes. | Launch with a fresh temporary data directory: `-data-dir .koda/clean_demo`. |

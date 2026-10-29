# Koda Genesis 001.1 — Demonstration Runbook
**Target Milestone**: Public Release 001.1  
**Architecture**: Unified Local Go Binary (`kodadev.in/koda`) + Pure Vanilla JS Embedded Client  
**Execution Mode**: 100% Offline Diagnostic Sandbox / Zero-Cost Demonstration  

---

## 1. Executive Summary & Philosophy

Koda Genesis is an autonomous AI workspace and business operating system engineered to run locally with zero cloud dependencies required for demonstration.

During this demonstration, **no paid API keys, cloud subscriptions, or external internet connections are required**. Koda operates honestly:
- Unconfigured cloud providers (Gemini, Claude, OpenAI) strictly report `ACCOUNT_REQUIRED` and lock down their gateway rather than fabricating responses or silently falling back to simulation.
- The built-in **Koda Diagnostic Sandbox** (`koda-diagnostic-v1`) provides 100% offline, real-time Server-Sent Events (SSE) streaming, context assembly, token budgeting, and tool approval gates with visible telemetry.

---

## 2. Hardware & Software Prerequisites

- **Host Machine**: Windows 11 Laptop (x64 / ARM64) or macOS / Linux.
- **Runtime Dependencies**: Zero external runtimes required. The Go binary embeds all HTML, CSS, JavaScript, and asset files.
- **Network**: Completely offline capable. Server binds strictly to `127.0.0.1`.
- **Browser**: Google Chrome, Microsoft Edge, Mozilla Firefox, or Safari.

---

## 3. Launch Procedure

### Step 1: Open Terminal in Project Directory
```powershell
cd "<path-to-koda-repository>"
```

### Step 2: Launch Koda Executable
```powershell
.\koda.exe
```
*Optional custom port override:*
```powershell
.\koda.exe -port=8420
```

### Step 3: Verify Startup Banner
You will observe the cinematic startup console:
```text
==============================================================
  KODA UNIFIED AI WORKSPACE // kodadev.in (v0.1.0-genesis)
  Local Workspace URL : http://127.0.0.1:8420
  Persistent Store    : <workspace-path>\.koda\data
  OpenAI Adapter      : UNCONFIGURED (set OPENAI_API_KEY to enable live calls)
  Anthropic Adapter   : UNCONFIGURED (set ANTHROPIC_API_KEY to enable live calls)
  Gemini Adapter      : UNCONFIGURED (set GEMINI_API_KEY to enable live calls)
  Local Sandbox       : READY (Simulated / Offline Diagnostic)
==============================================================
```

### Step 4: Open Browser
Navigate to:
```text
http://127.0.0.1:8420
```
*(Use `Ctrl + F5` or `Cmd + Shift + R` if previously cached in browser).*

---

## 4. Curated 3–5 Minute Demonstration Script

Follow this choreographed sequence to showcase Koda’s core architectural strengths.

### Act 1: Interface Architecture & Local Sovereignty (30 Seconds)
1. **Show Topbar**: Point out the clean UI layout, the active session token pill (`3969c106…`), and the real-time connection dot (`live`).
2. **Key Talking Point**:
   > *"Koda is built as a sovereign, self-contained desktop operating system. The entire frontend is served directly out of the compiled Go binary with no external CDNs, tracking scripts, or cloud dependencies."*

---

### Act 2: Honest Provider Gateway & Account Required State (45 Seconds)
1. **Check Router Bar**: Notice the engine is set to `Gemini 2.0 Flash` by default with the badge `🌐 CLOUD AI ROUTER`.
2. **Observe Composer Banner**: Notice the amber lockdown banner:
   `🔒 Account Required: No connected credentials for Gemini in Vault.`
3. **Attempt a Turn**: Type `Hello Koda` in the composer and press Enter.
   - The system intercepts the request and prevents simulated text from pretending to be live AI.
4. **Click `+ Account Center`**:
   - The modal appears displaying Google OIDC identity and Vault provider slots.
   - Close modal by clicking `✕`.
5. **Key Talking Point**:
   > *"Unlike mock interfaces that pretend to query cloud AI, Koda enforces strict cryptographic and account boundaries. Unconfigured cloud providers fail transparently with HTTP 428 Precondition Required, protecting user credentials."*

---

### Act 3: Offline Diagnostic Sandbox & Real-time SSE Streaming (60 Seconds)
1. **Switch to Sandbox**: In the composer banner, click the **`Diagnostic Sandbox`** button (or select `Koda Diagnostic Sandbox (koda-diagnostic-v1)` from the top MODEL dropdown).
2. **Notice State Changes**:
   - Topbar displays: `⚡ OFFLINE DIAGNOSTIC SANDBOX`.
   - Router panel displays: `OFFLINE SIMULATION`.
   - Composer unlocks immediately with placeholder: `"Test offline with Koda Diagnostic Sandbox..."`.
3. **Send a Test Prompt**: Type `Explain the core architecture of Koda` and press **Enter**.
4. **Observe Live Output**:
   - Real-time token streaming begins immediately over Server-Sent Events (SSE).
   - The card displays the banner:
     `> [SIMULATED — KODA LOCAL DIAGNOSTIC SANDBOX]`
   - Below the banner, turn telemetry displays:
     - Exact project ID (`proj_genesis01`)
     - Number of pinned context items injected
     - Calculated token count and latency metrics
5. **Key Talking Point**:
   > *"When running offline or during testing, Koda uses an internal diagnostic model that mimics full SSE streaming and context calculation without costing a penny or requiring internet access."*

---

### Act 4: Context Pinning & Token Budgeting (60 Seconds)
1. **Inspect Right Sidebar**: Click the **`Context`** tab in the right-hand **Project Inspector**.
2. **Examine Token Budget**:
   - The inspector displays: `WORKSPACE TOKEN BUDGET: ~252 tok pinned`.
   - Point out that pinned items are injected into the system prompt for every turn.
3. **Click `Inspect Prompt`**:
   - A modal opens showing the exact assembled system prompt that gets dispatched to the provider.
   - Review the token estimation and click **`Close`**.
4. **Add a Live Context Note**:
   - Click **`+ Add Note`**.
   - Title: `Exhibition Demo Rule`
   - Content: `Always prioritize offline stability and security verification.`
   - Checkbox: `Pin to system prompt immediately` (checked).
   - Click **`Save Context Item`**.
5. **Observe Instant Reconciliation**:
   - The item appears in the list with `★ Pinned`.
   - The token meter dynamically updates.
   - Click `★ Pinned` to toggle to `☆ Pin` (unpinned) and back to verify live reactivity.
6. **Key Talking Point**:
   > *"Koda solves context drift by maintaining a persistent project memory. Pinned architectural rules and facts are automatically prepended to prompts with strict token-budget tracking."*

---

### Act 5: Bounded Agent Runtime & Tool Approval Gate (60 Seconds)
1. **Switch to Tools Tab**: Click the **`Tools`** tab in the Project Inspector.
2. **Review Registered Tools**:
   - `workspace.search_context` (Read-only context search)
   - `workspace.calculate_math` (Deterministic arithmetic evaluator)
   - `workspace.pin_memory_note` (Consequential context writer)
   - `workspace.snapshot_audit_summary` (Security audit compiler)
3. **Trigger Execution Gate**:
   - Click the button **`⚡ Trigger Tool Gate (Audit Digest)`**.
4. **Inspect the Approval Queue**:
   - An amber card immediately appears under **APPROVAL QUEUE (1)**:
     - Tool: `workspace.snapshot_audit_summary`
     - Status: `Awaiting Decision`
     - Reason: `"Compile recent security audit events and write pinned digest into workspace context"`
5. **Resolve the Approval**:
   - Click the green **`Approve`** button.
   - Status transitions to `EXECUTED` with a confirmation toast.
   - The security audit event is committed to the local audit trail.
6. **Key Talking Point**:
   > *"Autonomous agents without boundaries are dangerous. Koda implements a strict Human-in-the-Loop permission gate: dangerous or state-altering tools cannot execute without explicit human approval."*

---

### Act 6: Security Redaction & State Persistence (30 Seconds)
1. **Test Secret Redaction**:
   - Type in composer: `My test API key is AIzaSyD9876543210ZYXWVUTSRQPONMLKJIHGFED`
   - Send the message in Sandbox mode.
   - The system redacts the key pattern to `[REDACTED_SECRET]` before writing to disk.
2. **Verify Persistence**:
   - Refresh the browser (`Ctrl + F5`).
   - Notice all conversation turns, context items, and audit logs persist intact from `.koda/data/workspace_state.json`.

---

### Act 7: Sovereign Workspace Tasks, Search, Project Export & MCP (45 Seconds)
1. **Explore Action Items & Tasks Tab**:
   - In the right-hand Project Inspector, click the **`Tasks`** tab.
   - View seeded milestone tasks (e.g. Genesis baseline completion).
   - Click **`+ New Action Item`**, enter `Exhibition Live Readiness Check`, and save.
   - Click the checkmark to mark a task as completed; notice live counter updates (`X/Y Done`).
2. **Deterministic Workspace Search**:
   - Click the topbar **`Search`** button (or press keyboard shortcut).
   - Enter a search term (e.g., `Architecture` or `Milestone`).
   - Notice instant deterministic matching across notes, tasks, and transcripts without sending data to external vector databases.
3. **Sovereign One-Click Project Export**:
   - Return to the **`Context`** tab.
   - Click **`Export JSON`** to instantly download the full project archive as a structured, portable JSON document.
   - Click **`Export MD`** to download a human-readable Markdown digest suitable for documentation or GitHub wikis.
4. **Model Context Protocol (MCP 2024-11-05)**:
   - External agentic tools (Claude Desktop, Cursor, Gemini apps) can query Koda's tools and context directly over HTTP JSON-RPC 2.0 at `/api/v1/mcp`.
5. **Key Talking Point**:
   > *"Koda ensures complete data sovereignty. You own your project notes, tasks, and conversations with full local persistence, instant offline search, portable JSON/Markdown exports, and open MCP protocol interoperability."*

---

## 5. Troubleshooting & Fallback Procedures

| Symptom | Cause | Resolution |
| :--- | :--- | :--- |
| `bind: address already in use` | Another process is using port 8420 | Run with alternative port: `.\koda.exe -port=8425` |
| Browser shows old layout | Browser cached previous static bundle | Press `Ctrl + F5` (Windows) or `Cmd + Shift + R` (macOS) |
| Streaming doesn't start | Model selector is set to Gemini without key | Switch model to `Koda Diagnostic Sandbox (koda-diagnostic-v1)` |
| Windows Firewall prompt | Local server listening on local interface | Click "Allow on private networks" or close (binding is `127.0.0.1`) |

---

## 6. Official Verification Record

The following capabilities were validated on Windows 11 with the standalone executable `koda.exe`:
- **Full Go Test Suite**: 100% Pass across all 7 packages (`agent`, `auth`, `config`, `provider`, `security`, `server`, `store`).
- **Static Compilation**: Windows AMD64, Linux AMD64, Linux ARM64, macOS ARM64 compiled into `dist/bin/`.
- **End-to-End Automated Test**: Executed via `scratch/verify_demo_capabilities.ps1` with exit code 0.
- **Offline Readiness Verdict**: **READY FOR LIVE DEMONSTRATION**.

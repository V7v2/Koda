# 05 — OPERATIONS RUNBOOK

## 1. Local Development & Testing Quickstart

### Prerequisites
- Go 1.22+ or Go 1.24+ installed and on `$PATH`.
- Node.js 18+ (optional, only for running syntax linters on JS files).
- Git.

### Build and Launch Instructions
```powershell
# 1. Clone repository and navigate to root
cd "c:\Users\aaran\OneDrive\Desktop\science spectrum allen"

# 2. Compile the Koda unified executable
go build -o koda.exe ./cmd/koda

# 3. Launch the server daemon
.\koda.exe
```

The process will start listening immediately on `http://127.0.0.1:8420`.

### Active Application Endpoints
- **Landing Page:** `http://127.0.0.1:8420/`
- **Interactive Workspace:** `http://127.0.0.1:8420/app.html`
- **Settings & Analytics:** `http://127.0.0.1:8420/settings.html`
- **System Health / Bootstrap:** `http://127.0.0.1:8420/api/v1/bootstrap`

---

## 2. Environment Configuration Reference

| Environment Variable | CLI Flag Equivalent | Default | Scope | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `PORT` | `--port` | `8420` | Core | HTTP port for server binding. |
| `KODA_DATA_DIR` | `--data-dir` | `.koda/data` | Core | Path to SQLite database and local configuration files. |
| `KODA_SIMULATED_PAYMENTS`| `--enable-simulated-payments` | `true` (dev) | Billing | Enables simulated top-up completion for local testing. |
| `KODA_OPERATOR_TOKEN` | `--operator-token` | Empty | Security | Secret bearer token required for admin balance adjustments. |
| `OPENAI_API_KEY` | None | Empty | Provider | Live credentials for OpenAI models (GPT-4o). |
| `ANTHROPIC_API_KEY` | None | Empty | Provider | Live credentials for Anthropic models (Claude 3.5). |
| `GEMINI_API_KEY` | None | Empty | Provider | Live credentials for Google Gemini models. |

> **Note:** Never commit production API keys or tokens into version control or share them in chat sessions.

---

## 3. Running Verification & Test Suites

### Full Go Test Suite
```powershell
go test -count=1 ./cmd/... ./internal/...
```
*Expected result:* All 11 packages report `ok` with 0 failures.

### Static Code Analysis (Go Vet)
```powershell
go vet ./cmd/... ./internal/...
```
*Expected result:* Exits with code 0 and no warnings.

### Frontend Syntax & Integrity Check
```powershell
python -c "import glob, subprocess; [subprocess.check_call(['node', '-c', f]) for f in glob.glob('web/dist/app/*.js')]"
```
*Expected result:* All modules in `web/dist/app/*.js` validate without syntax errors.

---

## 4. Log Inspection & Monitoring

Server logs are emitted in structured `log/slog` key-value format to standard output:
- `level=INFO`: Normal lifecycle events (boot, server listen, session auth).
- `level=WARN`: Handled anomalies (insufficient balance, missing provider key fallback).
- `level=ERROR`: Unexpected internal server faults.

To capture logs to a persistent file:
```powershell
.\koda.exe 2>&1 | Tee-Object -FilePath "koda_server.log"
```

---

## 5. Common Operational Issues & Recovery

### Issue 1: Port 8420 Already in Use
- **Symptom:** Server crashes on startup with `bind: address already in use`.
- **Diagnosis:** An earlier instance of `koda.exe` or another service is holding port 8420.
- **Resolution:**
  ```powershell
  # Find PID using port 8420
  netstat -ano | findstr :8420
  # Stop the process (replace <PID>)
  Stop-Process -Id <PID> -Force
  ```

### Issue 2: `402 INSUFFICIENT_BALANCE` on Chat Send
- **Symptom:** User submits prompt, but composer displays insufficient credits error.
- **Diagnosis:** User's available wallet balance is below the required 30-credit reservation threshold.
- **Resolution:** Use the top-up dialog in `/app.html` or `/settings.html` to simulate a top-up (in dev mode) or inspect transaction records in the SQLite database (`wallet_transactions` table).

### Issue 3: External Cloud Provider Offline Fallback
- **Symptom:** Chat responses indicate "Local Diagnostic Sandbox" execution instead of live GPT-4o or Claude.
- **Diagnosis:** `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` are not set in the server environment.
- **Resolution:** Set the corresponding environment variable before running `koda.exe`:
  ```powershell
  $env:OPENAI_API_KEY="sk-..."
  .\koda.exe
  ```

# Hindsight Proof of Concept (S1–S5)

Minimal, reproducible proof of concept for **Koda / HackForHyd 4.0 Incident Intelligence** using the official `hindsight-client` Python SDK.

## Setup

### 1. Install dependencies
```powershell
python -m venv hindsight_poc\.venv
hindsight_poc\.venv\Scripts\Activate.ps1
pip install -r hindsight_poc\requirements.txt
```

### 2. Choose Hindsight Backend

#### Option A: Hindsight Cloud (Recommended for Spike)
1. Set your API key (never commit it):
   ```powershell
   $env:HINDSIGHT_API_KEY = "<your-hindsight-api-key>"
   $env:HINDSIGHT_BASE_URL = "https://api.hindsight.vectorize.io"
   ```

#### Option B: Local Hindsight (Docker)
Requires an LLM provider key (e.g. `OPENAI_API_KEY` or `GROQ_API_KEY`):
```powershell
docker run --rm -p 8888:8888 -e HINDSIGHT_API_LLM_API_KEY=$env:GROQ_API_KEY ghcr.io/vectorize-io/hindsight:latest
$env:HINDSIGHT_BASE_URL = "http://localhost:8888"
```

## Run S1–S5 Spike
```powershell
python hindsight_poc\run_spike.py
```
Outputs are written to `hindsight_poc\logs\spike_results.json`.

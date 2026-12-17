# Incident Intelligence (HackForHyd 4.0)

An evidence-first incident investigation agent for the **OrderFlow** service simulator, powered by **Hindsight Cloud** persistent memory and **Airouter (`openai/gpt-oss-120b`)**.

## Problem Statement
Production incident responders often repeat failed fixes across software versions (e.g., `restart_workers` resolves `v2.14` memory growth but only masks a `v2.15` leak). Incident Intelligence investigates live metrics/logs first, recalls version-tagged historical incidents from Hindsight, and applies verified fixes.

## Architecture
- **OrderFlow Simulator (`orderflow_sim/simulator.py`):** Deterministic tick-based state machine (`F1`–`F4`, `v2.14`/`v2.15`/rollback).
- **Evidence-First Agent (`orderflow_sim/agent_runner.py`):** Executes `get_service_info`, `get_metrics`, `search_logs`, and `get_recent_changes` before querying Hindsight.
- **Hindsight Memory (`orderflow_sim/memory.py`):** Retains structured `IncidentRecord`s and resolves recalled IDs back to full versioned records.
- **Web Console (`orderflow_sim/console_app.py`):** Dark incident-console UI at `http://127.0.0.1:8787`.

## Setup & Run
1. Copy `.env.example` to `hindsight_poc/.env` and set `HINDSIGHT_API_KEY` and `AIROUTER_API_KEY`.
2. Install dependencies:
   ```powershell
   pip install -r hindsight_poc\requirements.txt
   pip install openai
   ```
3. Run unit tests:
   ```powershell
   python -m pytest orderflow_sim\tests\ -v
   ```
4. Launch the Incident Intelligence Web Console:
   ```powershell
   python -m orderflow_sim.console_app
   ```
   Open `http://127.0.0.1:8787`.

## Verified Final Benchmark Results (1,200 Runs)
- **Scope:** `1,200 / 1,200` unique scored runs (`5` seeds × `60` incidents × `4` arms), `0` API failures, `0` duplicates/omissions.
- **Arm A (No Memory):** `90.00%` first-attempt success (`278,500` tokens)
- **Arm B (Plain RAG):** `98.00%` first-attempt success (`690,441` tokens)
- **Arm C (Hindsight R+R):** `93.00%` first-attempt success (`471,227` tokens)
- **Arm D (Hindsight R+R+Reflect):** `95.33%` first-attempt success (`527,041` tokens — 23.7% fewer tokens than Arm B)

## Honest Limitations
- Hindsight + reflection (`95.33%`) did not outperform Plain RAG (`98.00%`) on first-attempt success.
- The ≥3-incident adaptation lag improvement criterion (`D` vs `B`) failed (`D` F1 lag `9.0` vs `B` `5.0`).
- Phase 2 stale-fix rate and over-distrust rate were non-recoverable from `FINAL_BENCHMARK_EXECUTION_LOG.jsonl` because per-attempt `fix_name` strings were not logged.

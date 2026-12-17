# Hindsight Proof of Concept — Spike Report (S1–S5)

**Date:** 2026-12-16  
**Backend:** Hindsight Cloud (`https://api.hindsight.vectorize.io`)  
**Bank ID:** `koda-poc-1797426403`  
**Log Evidence:** `hindsight_poc/logs/spike_results.json`

---

## 1. Environment & Authentication

- **Auth:** `HINDSIGHT_API_KEY` loaded from `hindsight_poc/.env` (excluded by `.gitignore:23:.env`).
- **SDK:** `hindsight-client` installed in Python `3.12.10`.
- **LLM Key:** No separate LLM provider key was needed for Hindsight Cloud.

---

## 2. S1–S5 Test Results

| Test | Description | Status | Evidence / Notes |
| :--- | :--- | :--- | :--- |
| **S1** | Basic retain and recall (10 incidents) | **VERIFIED PASS** | Retained 10/10 records; `recall` returned 38 items including `F1 worker version v2.14 experiences memory growth...` |
| **S2** | Version-specific recall (`v2.14` Resolves vs `v2.15` Masked) | **VERIFIED PASS** | Top 5 results for v2.15 symptom query surfaced both v2.15 (`delays OOMKill by 45 minutes`) and v2.14 (`earlier: Rolling worker restart resolves...`), keeping versions and outcomes distinct. |
| **S3** | Reflection preserving version condition | **VERIFIED PASS** | Reflection output explicitly distinguished: **v2.14:** `restart_workers` is a **resolution** (stabilizes memory); **v2.15:** `restart_workers` is a **mask** (delays failure by 45 minutes due to an unaddressed parser leak). |
| **S4** | Rollback to `v2.14` + fresh incident | **VERIFIED PASS** | Top 5 post-rollback recall returned `Restarting workers resolves the RSS memory growth issue on F1 worker v2.14` while preserving the v2.15 leak distinction. |
| **S5** | Performance & benchmark feasibility | **VERIFIED PASS** | `retain_10_sec`: `34.212s` (~3.42s/record); `recall_s1_sec`: `0.683s`; `recall_s2_sec`: `1.33s`; `reflect_s3_sec`: `6.131s`; `total_sec`: `48.998s`. Reflection token usage: `input=30926, output=564, total=31490, cached=11301`. |

---

## 3. Benchmark Feasibility Estimate (S5)

- **160-run development benchmark:** ~12 minutes of Hindsight overhead (at ~4.4s per retain+recall pair), **feasible**.
- **1,200-run final evaluation:** ~88 minutes sequential Hindsight overhead (reducible via `async_mode=True` or concurrent banks), **feasible**; budget `reflect` calls carefully given ~31.5k tokens per reflection.

---

## 4. Open Questions & Remaining Blockers

- **Band AI Role:** Band AI's required role in the Incident Intelligence submission remains unresolved (excluded from this spike).
- **Minor SDK Cleanup:** `run_spike.py` emitted an `Unclosed client session` aiohttp warning on exit (non-blocking).

---

## 5. GO / NO-GO for Full Simulator Development

**GO.**  
All S1–S5 tests achieved **VERIFIED PASS** against Hindsight Cloud, confirming version-aware recall, conditional reflection, rollback handling, and acceptable latency for both the 160-run and 1,200-run benchmarks.

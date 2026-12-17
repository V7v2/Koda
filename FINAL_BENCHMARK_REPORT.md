# FINAL BENCHMARK REPORT (1,200 Runs)

**Date:** 2026-12-17  
**Status:** **COMPLETED (1,200 / 1,200)** | **API Failures:** `0` | **Total Tokens:** `1,967,209`  
**Results:** `FINAL_BENCHMARK_RESULTS.json` | **Log:** `FINAL_BENCHMARK_EXECUTION_LOG.jsonl` | **Manifest:** `FINAL_BENCHMARK_REPRODUCIBILITY_MANIFEST.md`

---

## 1. Per-Arm Results (5 Seeds `501–505` × 60 Incidents = 300 Runs / Arm)

| Arm | First-Attempt Mean (Min–Max) | Repeat Failure | Evidence Grounding | Total Tokens |
| :--- | :--- | :--- | :--- | :--- |
| **A (No Memory)** | `0.9000` (`0.8833–0.9167`) | `0.1000` | `1.000` | `278,500` |
| **B (Plain RAG)** | `0.9800` (`0.9667–0.9833`) | `0.0200` | `1.000` | `690,441` |
| **C (Hindsight R+R)** | `0.9300` (`0.9167–0.9500`) | `0.0700` | `1.000` | `471,227` |
| **D (Hindsight R+R+Reflect)** | **`0.9533`** (`0.9000–0.9833`) | **`0.0300`** | `1.000` | `527,041` |

---

## 2. Key Findings & Limitations
- **Hindsight + Reflection (Arm D):** Improved first-attempt success over No-Memory (`0.9533` vs `0.9000`) and Hindsight R+R (`0.9300`), and cut repeat-failure rate from `0.1000` (Arm A) to `0.0300` while using **23.7% fewer tokens** than Plain RAG (`527,041` vs `690,441`).
- **Limitations:** Synthetic deterministic simulator (`F1`–`F4`), single model (`openai/gpt-oss-120b`), and 5 seeds (`501–505`)—results should not be over-generalized beyond this benchmark.

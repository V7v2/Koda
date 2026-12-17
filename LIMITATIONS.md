# Limitations

1. **Plain RAG Outperformed Hindsight on Accuracy:** Plain RAG (`98.00%`) beat Hindsight+Reflect (`95.33%`) on first-attempt success, though Arm D used 23.7% fewer tokens (`527,041` vs `690,441`).
2. **Adaptation Lag Criterion Failed:** Arm D did not cut adaptation lag by ≥3 incidents vs Arm B.
3. **Unlogged Per-Attempt Fix Names:** Phase 2 stale-fix rate and over-distrust rate are non-recoverable from `FINAL_BENCHMARK_EXECUTION_LOG.jsonl`.
4. **Synthetic Simulator:** Results are from a deterministic 4-scenario simulator (`F1`–`F4`) on 5 seeds.

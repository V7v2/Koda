# Benchmark Methodology

- **Design:** 4 arms (`A`: No Memory, `B`: Plain RAG, `C`: Hindsight Retain+Recall, `D`: Hindsight Retain+Recall+Reflect every 6 incidents) × 5 seeds (`501–505`) × 60 incidents/seed (`F1`–`F4`, `v2.14` Phase 1, `v2.15` Phase 2, post-rollback `v2.14` Phase 3) = `1,200` runs.
- **Model & Budgets:** `openai/gpt-oss-120b` via Airouter, `temperature=0.0`, `8` investigation calls, `4` fix attempts, `1,500`-token memory cap.
- **Ground Truth:** Hidden `_scenario_id` is never exposed to the agent; scoring runs post-hoc.

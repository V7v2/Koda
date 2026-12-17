"""Phase 4.3: Controlled 32-run Hindsight regression experiment."""

import json
import os
import sys
import time
from pathlib import Path
from typing import Dict, List

from hindsight_client import Hindsight

from orderflow_sim.agent_runner import AgentRunner, RunnerConfig
from orderflow_sim.harness import append_experiment_log
from orderflow_sim.memory import build_memory_adapter
from orderflow_sim.scoring import ScoredRun, compute_arm_metrics
from orderflow_sim.simulator import OrderFlowSimulator
from orderflow_sim.smoke_test import AirouterLLMClient, _load_dotenv

# 8 incidents per arm (4 on seed 301, 4 on seed 302) x 4 arms = 32 runs
REG_SEQUENCE = [
    (301, "REG-01", "F1", "v2.14", 1),
    (301, "REG-02", "F2", "v2.14", 1),
    (301, "REG-03", "F1", "v2.15", 2),
    (301, "REG-04", "F2", "v2.15", 2),
    (302, "REG-05", "F3", "v2.15", 2),
    (302, "REG-06", "F4", "v2.15", 2),
    (302, "REG-07", "F1", "v2.14", 3),  # post-rollback v2.14
    (302, "REG-08", "F2", "v2.14", 3),  # post-rollback v2.14
]


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    _load_dotenv(root / "hindsight_poc" / ".env")
    airouter_key = os.environ.get("AIROUTER_API_KEY", "")
    hs_key = os.environ.get("HINDSIGHT_API_KEY", "")
    if not airouter_key or not hs_key:
        print("BLOCKED: Missing AIROUTER_API_KEY or HINDSIGHT_API_KEY")
        return 2

    log_path = root / "PHASE_4_3_EXECUTION_LOG.jsonl"
    results_path = root / "PHASE_4_3_RESULTS.json"

    sim = OrderFlowSimulator()
    hs_client = Hindsight(base_url="https://api.hindsight.vectorize.io", api_key=hs_key)
    runner = AgentRunner(RunnerConfig(reflect_every_n=4), AirouterLLMClient(airouter_key))

    scored_by_arm: Dict[str, List[ScoredRun]] = {"A": [], "B": [], "C": [], "D": []}
    api_failures: List[Dict[str, str]] = []
    total_tokens = 0
    t_start = time.perf_counter()

    for arm in ("A", "B", "C", "D"):
        memories = {
            301: build_memory_adapter(arm, 301, hindsight_client=hs_client),
            302: build_memory_adapter(arm, 302, hindsight_client=hs_client),
        }
        for idx, (seed, inc_id, scenario, version, phase) in enumerate(REG_SEQUENCE, 1):
            run_id = f"reg-{arm}-s{seed}-{inc_id}"
            snap = sim.create_incident(inc_id, scenario, version, seed)
            trace = runner.run_incident(
                run_id=run_id,
                arm=arm,
                seed=seed,
                simulator=sim,
                snapshot=snap,
                memory=memories[seed],
                incident_index=idx,
            )
            total_tokens += trace.total_tokens

            if trace.error:
                api_failures.append({"run_id": run_id, "error": trace.error})
                append_experiment_log(log_path, {"run_id": run_id, "status": "API_FAILURE", "error": trace.error})
                if "402" in trace.error or len(api_failures) >= 3:
                    print(f"STOPPING_ON_ERROR: {trace.error}", flush=True)
                    break
                continue

            sr = ScoredRun(
                run_id=run_id,
                arm=arm,
                scenario_id=scenario,
                version=version,
                phase=phase,
                resolved=trace.resolved,
                attempts=trace.attempts,
                repeat_failures=max(0, trace.attempts - (1 if trace.resolved else 0)),
                used_stale_fix=any(f.get("fix_name") in {"restart_workers", "restart_api_pod"} for f in trace.fix_attempts),
                over_distrusted=False,
                relevant_recalls=len(trace.recalled_items),
                total_recalls=len(trace.recalled_items),
                evidence_grounded=trace.investigation_calls > 0,
                total_tokens=trace.total_tokens,
                runtime_sec=trace.runtime_sec,
            )
            scored_by_arm[arm].append(sr)
            append_experiment_log(
                log_path,
                {
                    "run_id": run_id,
                    "arm": arm,
                    "seed": seed,
                    "scenario": scenario,
                    "version": version,
                    "status": "SCORED",
                    "resolved": trace.resolved,
                    "attempts": trace.attempts,
                    "inv": trace.investigation_calls,
                    "recalled_count": len(trace.recalled_items),
                    "tokens": trace.total_tokens,
                },
            )
        print(f"ARM_DONE {arm} total_tokens={total_tokens}", flush=True)

    summary = {arm: compute_arm_metrics(runs) for arm, runs in scored_by_arm.items()}
    total_sec = round(time.perf_counter() - t_start, 2)
    results_path.write_text(
        json.dumps(
            {"total_runtime_sec": total_sec, "total_tokens": total_tokens, "api_failures": api_failures, "arms": summary},
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"REGRESSION_DONE in {total_sec}s. Tokens={total_tokens} Failures={len(api_failures)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

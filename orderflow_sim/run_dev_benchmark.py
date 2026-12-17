"""Phase 4: 160-Run Development Benchmark runner with append-only logging and financial safeguards."""

import json
import os
import sys
import time
from pathlib import Path
from typing import Dict, List, Set

from hindsight_client import Hindsight

from orderflow_sim.agent_runner import AgentRunner, RunnerConfig
from orderflow_sim.harness import append_experiment_log, generate_dev_benchmark_specs
from orderflow_sim.memory import build_memory_adapter
from orderflow_sim.scoring import ScoredRun, compute_arm_metrics
from orderflow_sim.simulator import OrderFlowSimulator
from orderflow_sim.smoke_test import AirouterLLMClient, _load_dotenv


def load_completed_run_ids(log_path: Path) -> Set[str]:
    if not log_path.exists():
        return set()
    done: Set[str] = set()
    for line in log_path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        try:
            obj = json.loads(line)
            if obj.get("status") == "SCORED":
                done.add(obj["run_id"])
        except Exception:
            continue
    return done


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    _load_dotenv(root / "hindsight_poc" / ".env")
    airouter_key = os.environ.get("AIROUTER_API_KEY", "")
    hs_key = os.environ.get("HINDSIGHT_API_KEY", "")
    if not airouter_key or not hs_key:
        print("BLOCKED: Missing AIROUTER_API_KEY or HINDSIGHT_API_KEY")
        return 2

    log_path = root / "DEV_BENCHMARK_EXECUTION_LOG.jsonl"
    results_path = root / "DEV_BENCHMARK_RESULTS.json"
    report_path = root / "DEV_BENCHMARK_REPORT.md"

    specs = generate_dev_benchmark_specs()
    completed_ids = load_completed_run_ids(log_path)

    sim = OrderFlowSimulator()
    hs_client = Hindsight(base_url="https://api.hindsight.vectorize.io", api_key=hs_key)
    cfg = RunnerConfig()
    runner = AgentRunner(cfg, AirouterLLMClient(airouter_key))

    memories = {}
    scored_by_arm: Dict[str, List[ScoredRun]] = {"A": [], "B": [], "C": [], "D": []}
    api_failures: List[Dict[str, str]] = []
    consecutive_errors = 0
    total_tokens = 0
    t_start = time.perf_counter()

    for idx, spec in enumerate(specs, 1):
        if spec.run_id in completed_ids:
            continue

        mem_key = (spec.arm, spec.seed)
        if mem_key not in memories:
            memories[mem_key] = build_memory_adapter(spec.arm, spec.seed, hindsight_client=hs_client)

        inc_num = int(spec.incident_id.split("-")[1])
        snap = sim.create_incident(spec.incident_id, spec.scenario_id, spec.version, spec.seed)
        trace = runner.run_incident(
            run_id=spec.run_id,
            arm=spec.arm,
            seed=spec.seed,
            simulator=sim,
            snapshot=snap,
            memory=memories[mem_key],
            incident_index=inc_num,
        )
        total_tokens += trace.total_tokens

        if trace.error:
            consecutive_errors += 1
            api_failures.append({"run_id": spec.run_id, "error": trace.error})
            append_experiment_log(
                log_path,
                {
                    "run_id": spec.run_id,
                    "arm": spec.arm,
                    "seed": spec.seed,
                    "incident_id": spec.incident_id,
                    "status": "API_FAILURE",
                    "error": trace.error,
                    "tokens": trace.total_tokens,
                    "runtime_sec": trace.runtime_sec,
                },
            )
            if "402" in trace.error or consecutive_errors >= 3:
                print(f"STOPPING_ON_ERROR at {spec.run_id}: {trace.error}", flush=True)
                break
            continue

        consecutive_errors = 0
        phase = 1 if spec.version == "v2.14" else 2
        sr = ScoredRun(
            run_id=spec.run_id,
            arm=spec.arm,
            scenario_id=spec.scenario_id,
            version=spec.version,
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
        scored_by_arm[spec.arm].append(sr)
        append_experiment_log(
            log_path,
            {
                "run_id": spec.run_id,
                "arm": spec.arm,
                "seed": spec.seed,
                "incident_id": spec.incident_id,
                "status": "SCORED",
                "resolved": trace.resolved,
                "attempts": trace.attempts,
                "inv": trace.investigation_calls,
                "tokens": trace.total_tokens,
                "runtime_sec": trace.runtime_sec,
            },
        )

        if inc_num == 20:
            print(
                f"BATCH_DONE arm={spec.arm} seed={spec.seed} progress={idx}/160 total_tokens={total_tokens} api_failures={len(api_failures)}",
                flush=True,
            )

    summary = {arm: compute_arm_metrics(runs) for arm, runs in scored_by_arm.items()}
    total_sec = round(time.perf_counter() - t_start, 2)
    results_payload = {
        "total_runtime_sec": total_sec,
        "total_tokens": total_tokens,
        "api_failures_count": len(api_failures),
        "api_failures": api_failures,
        "arms": summary,
    }
    results_path.write_text(json.dumps(results_payload, indent=2), encoding="utf-8")

    lines = [
        "# DEV BENCHMARK REPORT (160 Runs)",
        "",
        f"- **Total Runtime:** {total_sec}s",
        f"- **Total Tokens:** {total_tokens}",
        f"- **API Failures:** {len(api_failures)}",
        "",
        "## Per-Arm Metrics",
        "",
        "| Arm | First-Attempt | Avg Attempts | Repeat Failure | P2 Stale | Total Tokens |",
        "| :--- | :--- | :--- | :--- | :--- | :--- |",
    ]
    for arm in ("A", "B", "C", "D"):
        m = summary.get(arm, {})
        lines.append(
            f"| {arm} | {m.get('first_attempt_success', 0)} | {m.get('avg_attempts_to_resolution', 0)} | "
            f"{m.get('repeat_failure_rate', 0)} | {m.get('phase2_stale_fix_rate', 0)} | {m.get('total_tokens', 0)} |"
        )
    report_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"BENCHMARK_FINISHED in {total_sec}s. Tokens={total_tokens} Failures={len(api_failures)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

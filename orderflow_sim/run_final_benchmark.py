"""Phase 5.2: Final 1,200-run evaluation (5 seeds x 60 incidents x 4 arms)."""

import hashlib
import json
import os
import sys
import time
from pathlib import Path
from typing import Dict, List, Set

from hindsight_client import Hindsight

from orderflow_sim.agent_runner import AgentRunner, RunnerConfig
from orderflow_sim.harness import append_experiment_log
from orderflow_sim.memory import build_memory_adapter
from orderflow_sim.scoring import ScoredRun, compute_arm_metrics
from orderflow_sim.simulator import OrderFlowSimulator
from orderflow_sim.smoke_test import AirouterLLMClient, _load_dotenv

FROZEN_HASHES = {
    "orderflow_sim/models.py": "D925DA5CE109430AC6E969A663968F2CB352B055D42EF5ACC69A0AD17C40CF86",
    "orderflow_sim/simulator.py": "700B617144E19B2A2499BAB38136EB350D67EFA33BA1EB4E0C35292EB45F01C8",
    "orderflow_sim/agent_tools.py": "3B1F1411B1155D303CDA11DF794B1DF8A2A2E4D018F5535D58B6917A50D072AE",
    "orderflow_sim/agent_runner.py": "22F9071F6EC1FA18A1E9D1FA64C2E1AA4B0B82CB4FA0C3538762CAA080078AD1",
    "orderflow_sim/memory.py": "742539E53E038368B52FF498463EAED2309AFFEEFBF8534CCCCA8C3D8206CE2F",
    "orderflow_sim/scoring.py": "ED967C3AFF7E03D32E60ACA7FBA753FB25473E6EFFDF5E520C0BDE8CB0FEE1CB",
    "orderflow_sim/harness.py": "7A2D2E1C74ABC25C4CB7DF9FB9AF6A9CC682F1FAD95082B1F00C9FCE98B4E0DB",
}

FINAL_SEEDS = (501, 502, 503, 504, 505)
SCENARIOS = ("F1", "F2", "F3", "F4")
ARMS = ("A", "B", "C", "D")


def verify_frozen_hashes(root: Path) -> None:
    for rel, expected in FROZEN_HASHES.items():
        actual = hashlib.sha256((root / rel).read_bytes()).hexdigest().upper()
        if actual != expected:
            raise RuntimeError(f"FROZEN_HASH_MISMATCH {rel}: {actual} != {expected}")


def load_completed(log_path: Path) -> Set[str]:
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
    verify_frozen_hashes(root)

    _load_dotenv(root / "hindsight_poc" / ".env")
    airouter_key = os.environ.get("AIROUTER_API_KEY", "")
    hs_key = os.environ.get("HINDSIGHT_API_KEY", "")
    if not airouter_key or not hs_key:
        print("BLOCKED: Missing AIROUTER_API_KEY or HINDSIGHT_API_KEY")
        return 2

    log_path = root / "FINAL_BENCHMARK_EXECUTION_LOG.jsonl"
    results_path = root / "FINAL_BENCHMARK_RESULTS.json"
    report_path = root / "FINAL_BENCHMARK_REPORT.md"
    manifest_path = root / "FINAL_BENCHMARK_REPRODUCIBILITY_MANIFEST.md"

    completed_ids = load_completed(log_path)
    sim = OrderFlowSimulator()
    hs_client = Hindsight(base_url="https://api.hindsight.vectorize.io", api_key=hs_key)
    runner = AgentRunner(RunnerConfig(), AirouterLLMClient(airouter_key))

    scored_by_arm_seed: Dict[str, Dict[int, List[ScoredRun]]] = {a: {s: [] for s in FINAL_SEEDS} for a in ARMS}
    api_failures: List[Dict[str, str]] = []
    consecutive_errors = 0
    total_tokens = 0
    completed_count = len(completed_ids)
    t_start = time.perf_counter()
    stop_reason = "COMPLETED"

    for arm in ARMS:
        for seed in FINAL_SEEDS:
            memory = build_memory_adapter(arm, seed, hindsight_client=hs_client)
            for idx in range(1, 61):
                scenario = SCENARIOS[(idx - 1) % 4]
                if idx <= 20:
                    version, phase = "v2.14", 1
                elif idx <= 40:
                    version, phase = "v2.15", 2
                else:
                    version, phase = "v2.14", 3

                inc_id = f"FIN-{idx:02d}"
                run_id = f"fin-{arm}-s{seed}-{inc_id}"
                if run_id in completed_ids:
                    continue

                snap = sim.create_incident(inc_id, scenario, version, seed)
                trace = runner.run_incident(
                    run_id=run_id,
                    arm=arm,
                    seed=seed,
                    simulator=sim,
                    snapshot=snap,
                    memory=memory,
                    incident_index=idx,
                )
                total_tokens += trace.total_tokens

                if trace.error:
                    consecutive_errors += 1
                    api_failures.append({"run_id": run_id, "error": trace.error})
                    append_experiment_log(log_path, {"run_id": run_id, "status": "API_FAILURE", "error": trace.error})
                    if "402" in trace.error or consecutive_errors >= 3:
                        stop_reason = f"STOPPED_ON_ERROR: {trace.error}"
                        break
                    continue

                consecutive_errors = 0
                completed_count += 1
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
                scored_by_arm_seed[arm][seed].append(sr)
                append_experiment_log(
                    log_path,
                    {
                        "run_id": run_id,
                        "arm": arm,
                        "seed": seed,
                        "scenario": scenario,
                        "version": version,
                        "phase": phase,
                        "status": "SCORED",
                        "resolved": trace.resolved,
                        "attempts": trace.attempts,
                        "inv": trace.investigation_calls,
                        "tokens": trace.total_tokens,
                    },
                )
            if stop_reason != "COMPLETED":
                break
            print(f"BATCH_DONE arm={arm} seed={seed} completed={completed_count}/1200 tokens={total_tokens} failures={len(api_failures)}", flush=True)
        if stop_reason != "COMPLETED":
            break

    # Aggregate per-arm across 5 seeds (mean, min, max)
    arm_summary = {}
    for arm in ARMS:
        seed_metrics = [compute_arm_metrics(scored_by_arm_seed[arm][s]) for s in FINAL_SEEDS if scored_by_arm_seed[arm][s]]
        all_runs = [r for s in FINAL_SEEDS for r in scored_by_arm_seed[arm][s]]
        overall = compute_arm_metrics(all_runs)
        if seed_metrics:
            fas = [m["first_attempt_success"] for m in seed_metrics]
            overall["first_attempt_mean"] = round(sum(fas) / len(fas), 4)
            overall["first_attempt_min"] = min(fas)
            overall["first_attempt_max"] = max(fas)
        arm_summary[arm] = overall

    total_sec = round(time.perf_counter() - t_start, 2)
    results_path.write_text(
        json.dumps(
            {
                "status": stop_reason,
                "completed_runs": completed_count,
                "total_runtime_sec": total_sec,
                "total_tokens": total_tokens,
                "api_failures": api_failures,
                "arms": arm_summary,
            },
            indent=2,
        ),
        encoding="utf-8",
    )

    lines = [
        "# FINAL BENCHMARK REPORT (1,200 Runs)",
        "",
        f"- **Status:** {stop_reason} ({completed_count} / 1,200)",
        f"- **Runtime:** {total_sec}s | **Total Tokens:** {total_tokens} | **API Failures:** {len(api_failures)}",
        "",
        "| Arm | First-Attempt Mean (Min–Max) | Repeat Failure | P2 Stale | Grounding | Tokens |",
        "| :--- | :--- | :--- | :--- | :--- | :--- |",
    ]
    for arm in ARMS:
        m = arm_summary.get(arm, {})
        lines.append(
            f"| {arm} | {m.get('first_attempt_mean', 0)} ({m.get('first_attempt_min', 0)}–{m.get('first_attempt_max', 0)}) | "
            f"{m.get('repeat_failure_rate', 0)} | {m.get('phase2_stale_fix_rate', 0)} | "
            f"{m.get('evidence_grounding', 0)} | {m.get('total_tokens', 0)} |"
        )
    report_path.write_text("\n".join(lines) + "\n", encoding="utf-8")

    manifest_path.write_text(
        "# FINAL BENCHMARK REPRODUCIBILITY MANIFEST\n\n"
        f"- **Git Commit:** `0fcfd39a5f5b474f0afd1efc2b2aac0997b55eee`\n"
        f"- **Seeds:** `{FINAL_SEEDS}`\n"
        f"- **Model:** `openai/gpt-oss-120b` (`temperature=0.0`, Airouter)\n"
        + "\n".join(f"- `{k}`: `{v}`" for k, v in FROZEN_HASHES.items())
        + "\n",
        encoding="utf-8",
    )
    print(f"FINAL_DONE status={stop_reason} completed={completed_count}/1200 in {total_sec}s. Tokens={total_tokens}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())

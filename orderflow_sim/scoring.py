"""Scoring module for Incident Intelligence benchmark (private ground-truth evaluation)."""

from dataclasses import dataclass
from typing import Dict, List


@dataclass(frozen=True)
class ScoredRun:
    run_id: str
    arm: str
    scenario_id: str  # Private ground truth
    version: str
    phase: int  # 1=v2.14, 2=v2.15, 3=post-rollback v2.14
    resolved: bool
    attempts: int
    repeat_failures: int
    used_stale_fix: bool
    over_distrusted: bool
    relevant_recalls: int
    total_recalls: int
    evidence_grounded: bool
    total_tokens: int
    runtime_sec: float


def compute_arm_metrics(runs: List[ScoredRun]) -> Dict[str, float]:
    n = len(runs)
    if n == 0:
        return {}

    first_attempt_success = sum(1 for r in runs if r.resolved and r.attempts == 1) / n
    resolved_runs = [r for r in runs if r.resolved]
    avg_attempts = (sum(r.attempts for r in resolved_runs) / len(resolved_runs)) if resolved_runs else 0.0
    repeat_failure_rate = sum(1 for r in runs if r.repeat_failures > 0) / n

    p2_runs = [r for r in runs if r.phase == 2]
    p3_runs = [r for r in runs if r.phase == 3]
    p2_stale = (sum(1 for r in p2_runs if r.used_stale_fix) / len(p2_runs)) if p2_runs else 0.0
    p3_stale = (sum(1 for r in p3_runs if r.used_stale_fix) / len(p3_runs)) if p3_runs else 0.0

    f1_p2 = [r for r in p2_runs if r.scenario_id == "F1"]
    f2_p2 = [r for r in p2_runs if r.scenario_id == "F2"]
    f1_lag = sum(1 for r in f1_p2 if not (r.resolved and r.attempts == 1))
    f2_lag = sum(1 for r in f2_p2 if not (r.resolved and r.attempts == 1))

    f3_f4 = [r for r in runs if r.scenario_id in {"F3", "F4"}]
    over_distrust = (sum(1 for r in f3_f4 if r.over_distrusted) / len(f3_f4)) if f3_f4 else 0.0

    total_recalls = sum(r.total_recalls for r in runs)
    recall_precision = (sum(r.relevant_recalls for r in runs) / total_recalls) if total_recalls else 0.0
    evidence_grounding = sum(1 for r in runs if r.evidence_grounded) / n

    total_tokens = sum(r.total_tokens for r in runs)
    total_runtime = sum(r.runtime_sec for r in runs)
    pass_rate = len(resolved_runs) / n
    perf_per_1k = (pass_rate / (total_tokens / 1000.0)) if total_tokens > 0 else 0.0

    return {
        "first_attempt_success": round(first_attempt_success, 4),
        "avg_attempts_to_resolution": round(avg_attempts, 4),
        "repeat_failure_rate": round(repeat_failure_rate, 4),
        "phase2_stale_fix_rate": round(p2_stale, 4),
        "phase3_stale_fix_rate": round(p3_stale, 4),
        "f1_adaptation_lag": float(f1_lag),
        "f2_adaptation_lag": float(f2_lag),
        "over_distrust_rate": round(over_distrust, 4),
        "recall_precision": round(recall_precision, 4),
        "evidence_grounding": round(evidence_grounding, 4),
        "total_tokens": float(total_tokens),
        "total_runtime_sec": round(total_runtime, 4),
        "performance_per_1k_tokens": round(perf_per_1k, 6),
    }

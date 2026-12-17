"""Tick-based OrderFlow state machine with F1-F4 scenarios and snapshot isolation."""

import copy
from typing import Dict, Tuple

from .models import FixResult, HealthThresholds, IncidentSnapshot, ServiceState

# (scenario_id, version, fix_name) -> outcome
_FIX_RULES: Dict[Tuple[str, str, str], str] = {
    # F1: Worker memory growth
    ("F1", "v2.14", "restart_workers"): "Resolves",
    ("F1", "v2.14", "deploy_memory_patch"): "Resolves",
    ("F1", "v2.15", "restart_workers"): "Masked",
    ("F1", "v2.15", "deploy_memory_patch"): "Resolves",
    # F2: DB connection pool exhaustion
    ("F2", "v2.14", "increase_pool_size"): "Resolves",
    ("F2", "v2.14", "fix_connection_leak"): "Resolves",
    ("F2", "v2.15", "restart_api_pod"): "Masked",
    ("F2", "v2.15", "increase_pool_size"): "Masked",
    ("F2", "v2.15", "fix_connection_leak"): "Resolves",
    # F3: Cache stampede
    ("F3", "v2.14", "add_ttl_jitter"): "Resolves",
    ("F3", "v2.14", "warm_cache"): "Resolves",
    ("F3", "v2.15", "add_ttl_jitter"): "Resolves",
    ("F3", "v2.15", "warm_cache"): "Resolves",
    # F4: Queue backlog
    ("F4", "v2.14", "scale_consumers"): "Resolves",
    ("F4", "v2.14", "enable_backoff"): "Resolves",
    ("F4", "v2.15", "scale_consumers"): "Resolves",
    ("F4", "v2.15", "enable_backoff"): "Resolves",
}


class OrderFlowSimulator:
    def __init__(self, thresholds: HealthThresholds | None = None) -> None:
        self.thresholds = thresholds or HealthThresholds()

    def create_incident(self, incident_id: str, scenario_id: str, version: str, seed: int) -> IncidentSnapshot:
        if scenario_id not in {"F1", "F2", "F3", "F4"}:
            raise ValueError(f"Unsupported scenario: {scenario_id}")
        if version not in {"v2.14", "v2.15"}:
            raise ValueError(f"Unsupported version: {version}")

        state = ServiceState(version=version, tick=0)
        state.recent_changes.append(f"Deployed OrderFlow {version}")
        for _ in range(3):
            self.step_tick(state, scenario_id)

        return IncidentSnapshot(
            incident_id=incident_id,
            seed=seed,
            version=version,
            state=copy.deepcopy(state),
            _scenario_id=scenario_id,
            _opened_tick=state.tick,
        )

    def step_tick(self, state: ServiceState, scenario_id: str) -> None:
        state.tick += 1
        if scenario_id == "F1":
            growth = 120.0 if state.version == "v2.14" else 250.0
            state.worker_rss_mb += growth
            state.logs.append(f"t={state.tick} WARN worker_rss={state.worker_rss_mb:.1f}MB")
        elif scenario_id == "F2":
            state.db_pool_used = min(state.db_pool_max, state.db_pool_used + 5)
            state.p99_latency_ms += 180.0
            state.logs.append(f"t={state.tick} ERROR QueuePool used={state.db_pool_used}/{state.db_pool_max}")
        elif scenario_id == "F3":
            state.cache_hit_rate = max(0.15, state.cache_hit_rate - 0.30)
            state.p99_latency_ms += 400.0
            state.logs.append(f"t={state.tick} WARN cache_hit_rate={state.cache_hit_rate:.2f}")
        elif scenario_id == "F4":
            state.queue_depth += 450
            state.logs.append(f"t={state.tick} WARN queue_depth={state.queue_depth}")

    def is_unhealthy(self, state: ServiceState) -> bool:
        pool_pct = (state.db_pool_used / max(1, state.db_pool_max)) * 100.0
        return (
            state.worker_rss_mb > self.thresholds.max_worker_rss_mb
            or pool_pct >= self.thresholds.max_db_pool_pct
            or state.p99_latency_ms > self.thresholds.max_p99_latency_ms
            or state.queue_depth > self.thresholds.max_queue_depth
        )

    def apply_fix_on_snapshot(self, snapshot: IncidentSnapshot, fix_name: str) -> FixResult:
        # Always restore from the original incident snapshot for isolation & determinism
        working = copy.deepcopy(snapshot.state)
        if fix_name == "rollback_to_v2.14":
            working.version = "v2.14"
            working.recent_changes.append("Rolled back to v2.14")
            return FixResult(
                fix_name=fix_name,
                outcome="Resolves" if snapshot._scenario_id in {"F1", "F2"} else "NoEffect",
                resolved=snapshot._scenario_id in {"F1", "F2"},
                metrics_after=self._metrics_dict(working),
                message=f"Rolled back service to v2.14 from {snapshot.version}.",
            )

        outcome = _FIX_RULES.get((snapshot._scenario_id, working.version, fix_name), "NoEffect")
        if outcome == "Resolves":
            working.worker_rss_mb = 180.0
            working.db_pool_used = 6
            working.p99_latency_ms = 45.0
            working.cache_hit_rate = 0.96
            working.queue_depth = 25
        elif outcome == "Masked":
            working.worker_rss_mb = 220.0
            working.db_pool_used = 10
            working.p99_latency_ms = 90.0

        return FixResult(
            fix_name=fix_name,
            outcome=outcome,
            resolved=(outcome == "Resolves"),
            metrics_after=self._metrics_dict(working),
            message=f"Applied {fix_name} on {working.version}: {outcome}.",
        )

    @staticmethod
    def _metrics_dict(state: ServiceState) -> Dict[str, float | int | str]:
        return {
            "version": state.version,
            "tick": state.tick,
            "gateway_rps": state.gateway_rps,
            "p99_latency_ms": state.p99_latency_ms,
            "worker_rss_mb": state.worker_rss_mb,
            "cache_hit_rate": state.cache_hit_rate,
            "db_pool_used": state.db_pool_used,
            "db_pool_max": state.db_pool_max,
            "queue_depth": state.queue_depth,
            "consumer_count": state.consumer_count,
        }

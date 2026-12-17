"""Data models for the OrderFlow Incident Intelligence simulator."""

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional


@dataclass(frozen=True)
class HealthThresholds:
    max_worker_rss_mb: float = 512.0
    max_db_pool_pct: float = 90.0
    max_p99_latency_ms: float = 500.0
    max_queue_depth: int = 1000


@dataclass
class ServiceState:
    version: str = "v2.14"
    tick: int = 0
    # Components
    gateway_rps: float = 120.0
    p99_latency_ms: float = 45.0
    worker_count: int = 4
    worker_rss_mb: float = 180.0
    cache_hit_rate: float = 0.96
    db_pool_used: int = 6
    db_pool_max: int = 20
    queue_depth: int = 25
    consumer_count: int = 4
    logs: List[str] = field(default_factory=list)
    recent_changes: List[str] = field(default_factory=list)


@dataclass
class IncidentSnapshot:
    incident_id: str
    seed: int
    version: str
    state: ServiceState
    # Private ground truth (never exposed to agent tools)
    _scenario_id: str = ""
    _opened_tick: int = 0


@dataclass(frozen=True)
class FixResult:
    fix_name: str
    outcome: str  # "Resolves" | "Masked" | "NoEffect"
    resolved: bool
    metrics_after: Dict[str, Any]
    message: str


@dataclass(frozen=True)
class IncidentRecord:
    incident_id: str
    version: str
    symptom: str
    attempted_fix: str
    verified_outcome: str
    notes: str

    def to_text(self) -> str:
        return (
            f"[{self.incident_id}] Version: {self.version} | "
            f"Symptom: {self.symptom} | Attempted Fix: {self.attempted_fix} | "
            f"Verified Outcome: {self.verified_outcome} | Notes: {self.notes}"
        )

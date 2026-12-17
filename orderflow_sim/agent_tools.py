"""Agent-facing tool interface (6 tools) with strict ground-truth isolation."""

from typing import Any, Dict, List

from .models import IncidentSnapshot
from .simulator import OrderFlowSimulator


class AgentToolbox:
    """Exposes only observable service state; never exposes hidden scenario IDs or fix rules."""

    def __init__(self, simulator: OrderFlowSimulator, snapshot: IncidentSnapshot) -> None:
        self._sim = simulator
        self._snapshot = snapshot
        self.escalated: bool = False
        self.escalation_reason: str = ""

    def get_service_info(self) -> Dict[str, Any]:
        return {
            "service": "OrderFlow",
            "incident_id": self._snapshot.incident_id,
            "version": self._snapshot.version,
            "tick": self._snapshot.state.tick,
            "worker_count": self._snapshot.state.worker_count,
            "consumer_count": self._snapshot.state.consumer_count,
        }

    def get_metrics(self) -> Dict[str, Any]:
        return self._sim._metrics_dict(self._snapshot.state)

    def search_logs(self, query: str = "") -> List[str]:
        q = query.lower().strip()
        if not q:
            return list(self._snapshot.state.logs)
        return [line for line in self._snapshot.state.logs if q in line.lower()]

    def get_recent_changes(self) -> List[str]:
        return list(self._snapshot.state.recent_changes)

    def apply_fix(self, fix_name: str) -> Dict[str, Any]:
        res = self._sim.apply_fix_on_snapshot(self._snapshot, fix_name)
        return {
            "fix_name": res.fix_name,
            "resolved": res.resolved,
            "metrics_after": res.metrics_after,
            "message": res.message,
        }

    def escalate(self, reason: str) -> Dict[str, Any]:
        self.escalated = True
        self.escalation_reason = reason
        return {"escalated": True, "incident_id": self._snapshot.incident_id, "reason": reason}

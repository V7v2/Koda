"""Phase 4.5 regression tests: evidence-first investigation, complete record resolution, and conflict labeling."""

from types import SimpleNamespace

from orderflow_sim.agent_runner import AgentRunner, RunnerConfig
from orderflow_sim.memory import HindsightAdapter
from orderflow_sim.models import IncidentRecord
from orderflow_sim.simulator import OrderFlowSimulator


def test_four_tools_execute_before_hindsight_recall():
    events = []

    class OrderCheckingMem:
        bank_id = "orderflow-C-s1"
        def retain(self, record): events.append("retain")
        def recall(self, query, top_k=5):
            events.append("recall")
            return []
        def reflect(self, query): return ""

    class DummyLLM:
        def step(self, *, model, temperature, max_tokens, messages):
            assert "Current evidence:" in messages[1]["content"]
            return {"action": "fix", "name": "restart_workers", "args": {}, "tokens": 10, "diagnosis": "ok"}

    sim = OrderFlowSimulator()
    snap = sim.create_incident("INC-E1", "F1", "v2.14", 1)
    trace = AgentRunner(RunnerConfig(), DummyLLM()).run_incident(
        run_id="C-E1", arm="C", seed=1, simulator=sim, snapshot=snap, memory=OrderCheckingMem()
    )
    assert trace.investigation_calls == 4
    assert [t["tool"] for t in trace.tool_calls[:4]] == [
        "get_service_info", "get_metrics", "search_logs", "get_recent_changes"
    ]
    assert events[0] == "recall"


def test_hindsight_resolves_detached_facts_to_complete_record():
    class FakeHSClient:
        def retain(self, bank_id, content): pass
        def recall(self, bank_id, query):
            return SimpleNamespace(results=[SimpleNamespace(text="Fragment: INC-99 had high RSS.")])

    adapter = HindsightAdapter("C", 1, use_reflect=False, client=FakeHSClient())
    rec = IncidentRecord("INC-99", "v2.15", "worker_rss=930.0MB", "restart_workers", "Masked", "leak")
    adapter.retain(rec)
    recalled = adapter.recall("worker_rss")
    assert len(recalled) == 1
    assert "[INC-99] Version: v2.15" in recalled[0]
    assert "Verified Outcome: Masked" in recalled[0]


def test_conflict_and_version_classification():
    assert AgentRunner._classify_memory("[INC-1] Version: v2.14 | Verified Outcome: Resolves", "v2.15").startswith("[Different version]")
    assert AgentRunner._classify_memory("[INC-2] Version: v2.15 | Verified Outcome: Masked", "v2.15").startswith("[Conflicting evidence]")
    assert AgentRunner._classify_memory("[INC-3] Version: v2.15 | Verified Outcome: Resolves", "v2.15").startswith("[Matching conditions]")
    assert AgentRunner._classify_memory("Random text without version", "v2.15").startswith("[Insufficient information]")

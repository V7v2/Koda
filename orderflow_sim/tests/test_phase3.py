"""Unit tests for Phase 3: AgentRunner, Scoring, Fairness, Isolation, and Error Handling."""

from orderflow_sim.agent_runner import AgentRunner, RunnerConfig, cap_memory_by_tokens, estimate_tokens
from orderflow_sim.memory import build_memory_adapter
from orderflow_sim.scoring import ScoredRun, compute_arm_metrics
from orderflow_sim.simulator import OrderFlowSimulator


class MockLLM:
    def __init__(self, script):
        self.script = list(script)
        self.calls = []

    def step(self, *, model, temperature, max_tokens, messages):
        self.calls.append({"model": model, "temperature": temperature, "max_tokens": max_tokens})
        return self.script.pop(0)


class FailingLLM:
    def step(self, *, model, temperature, max_tokens, messages):
        raise RuntimeError("429 Rate Limit")


def test_runner_budget_parity_and_resolution():
    sim = OrderFlowSimulator()
    snap = sim.create_incident("INC-R1", "F1", "v2.14", seed=101)
    mem = build_memory_adapter("B", 101)
    cfg = RunnerConfig()
    llm = MockLLM([
        {"action": "tool", "name": "get_metrics", "args": {}, "tokens": 100, "diagnosis": "check metrics"},
        {"action": "fix", "name": "restart_workers", "args": {}, "tokens": 120, "diagnosis": "restart"},
    ])
    runner = AgentRunner(cfg, llm)
    trace = runner.run_incident(run_id="B-s101-INC-R1", arm="B", seed=101, simulator=sim, snapshot=snap, memory=mem)

    assert trace.resolved is True
    assert trace.attempts == 1
    assert trace.investigation_calls == 5
    assert trace.total_tokens == 220
    assert all(c["model"] == cfg.model and c["temperature"] == 0.0 for c in llm.calls)
    assert len(mem.recall("INC-R1")) == 1


def test_runner_api_failure_handled_safely():
    sim = OrderFlowSimulator()
    snap = sim.create_incident("INC-ERR", "F2", "v2.15", seed=101)
    mem = build_memory_adapter("A", 101)
    runner = AgentRunner(RunnerConfig(), FailingLLM())
    trace = runner.run_incident(run_id="A-s101-ERR", arm="A", seed=101, simulator=sim, snapshot=snap, memory=mem)

    assert trace.resolved is False
    assert "LLM_API_ERROR" in trace.error


def test_scoring_calculations():
    runs = [
        ScoredRun("r1", "C", "F1", "v2.15", 2, True, 1, 0, False, False, 2, 2, True, 500, 1.0),
        ScoredRun("r2", "C", "F2", "v2.15", 2, True, 2, 1, True, False, 1, 2, True, 500, 2.0),
        ScoredRun("r3", "C", "F3", "v2.15", 3, False, 3, 1, False, True, 0, 1, False, 1000, 3.0),
    ]
    m = compute_arm_metrics(runs)
    assert m["first_attempt_success"] == round(1 / 3, 4)
    assert m["avg_attempts_to_resolution"] == 1.5
    assert m["repeat_failure_rate"] == round(2 / 3, 4)
    assert m["phase2_stale_fix_rate"] == 0.5
    assert m["f1_adaptation_lag"] == 0.0
    assert m["f2_adaptation_lag"] == 1.0
    assert m["over_distrust_rate"] == 1.0
    assert m["recall_precision"] == 0.6
    assert m["total_tokens"] == 2000.0


def test_spec_compliance_budgets_and_token_cap():
    cfg = RunnerConfig()
    assert cfg.max_investigation_calls == 8
    assert cfg.max_fix_attempts == 4
    assert cfg.max_memory_tokens == 1500
    assert cfg.reflect_every_n == 6

    # Each item ~1000 tokens (4000 chars); 1500-token cap should keep only 1st item
    items = ["x" * 4000, "y" * 4000]
    capped = cap_memory_by_tokens(items, cfg.max_memory_tokens)
    assert len(capped) == 1
    assert estimate_tokens(capped[0]) <= cfg.max_memory_tokens


def test_arm_d_reflects_every_6_incidents():
    class SpyMemory:
        bank_id = "orderflow-D-s101"
        def __init__(self):
            self.reflect_calls = 0
        def retain(self, record): pass
        def recall(self, query, top_k=5): return []
        def reflect(self, query):
            self.reflect_calls += 1
            return "playbook"

    sim = OrderFlowSimulator()
    mem = SpyMemory()
    cfg = RunnerConfig()
    for idx in range(1, 7):
        snap = sim.create_incident(f"INC-{idx}", "F1", "v2.14", seed=101)
        llm = MockLLM([{"action": "fix", "name": "restart_workers", "args": {}, "tokens": 50, "diagnosis": "ok"}])
        trace = AgentRunner(cfg, llm).run_incident(
            run_id=f"D-s101-{idx}", arm="D", seed=101, simulator=sim, snapshot=snap, memory=mem, incident_index=idx
        )
        if idx < 6:
            assert trace.reflection_text == ""
        else:
            assert trace.reflection_text == "playbook"
    assert mem.reflect_calls == 1

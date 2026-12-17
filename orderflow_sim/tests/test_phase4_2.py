"""Phase 4.2 regression tests for memory encoding, recall queries, and Arm D reflection."""

from orderflow_sim.agent_runner import AgentRunner, RunnerConfig
from orderflow_sim.simulator import OrderFlowSimulator


def test_f1_f2_f3_f4_symptoms_distinguishable_and_no_ground_truth():
    sim = OrderFlowSimulator()
    s1 = AgentRunner._build_observable_symptom(sim.create_incident("I1", "F1", "v2.15", 1))
    s2 = AgentRunner._build_observable_symptom(sim.create_incident("I2", "F2", "v2.15", 1))
    s3 = AgentRunner._build_observable_symptom(sim.create_incident("I3", "F3", "v2.15", 1))
    s4 = AgentRunner._build_observable_symptom(sim.create_incident("I4", "F4", "v2.15", 1))

    assert len({s1, s2, s3, s4}) == 4
    assert "worker_rss=930.0MB" in s1
    assert "db_pool=20/20" in s2
    assert "cache_hit=0.15" in s3
    assert "queue_depth=1375" in s4
    for s in (s1, s2, s3, s4):
        assert "F1" not in s and "F2" not in s and "F3" not in s and "F4" not in s


def test_recall_query_includes_symptoms_and_logs():
    sim = OrderFlowSimulator()
    snap = sim.create_incident("I2", "F2", "v2.15", 1)
    q = AgentRunner._build_recall_query(snap)
    assert "db_pool=20/20" in q
    assert "QueuePool" in q
    assert "F2" not in q


def test_arm_d_reflection_reaches_subsequent_context():
    class SpyMem:
        bank_id = "orderflow-D-s101"
        def retain(self, record): pass
        def recall(self, query, top_k=5): return []
        def reflect(self, query): return "v2.14: restart_workers Resolves; v2.15: Masked"

    class CaptureLLM:
        def __init__(self):
            self.last_user_msg = ""
        def step(self, *, model, temperature, max_tokens, messages):
            self.last_user_msg = messages[1]["content"]
            return {"action": "fix", "name": "restart_workers", "args": {}, "tokens": 10, "diagnosis": "ok"}

    sim = OrderFlowSimulator()
    llm = CaptureLLM()
    runner = AgentRunner(RunnerConfig(), llm)
    mem = SpyMem()

    # Run incident 6 (triggers reflect)
    snap6 = sim.create_incident("I6", "F1", "v2.14", 101)
    runner.run_incident(run_id="D-6", arm="D", seed=101, simulator=sim, snapshot=snap6, memory=mem, incident_index=6)
    assert "Playbook reflection" not in llm.last_user_msg

    # Run incident 7 (receives reflection in context)
    snap7 = sim.create_incident("I7", "F1", "v2.15", 101)
    runner.run_incident(run_id="D-7", arm="D", seed=101, simulator=sim, snapshot=snap7, memory=mem, incident_index=7)
    assert "Playbook reflection: v2.14: restart_workers Resolves; v2.15: Masked" in llm.last_user_msg

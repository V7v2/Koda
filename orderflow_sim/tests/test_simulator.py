"""Automated tests for OrderFlow simulator, F1-F4, determinism, isolation, tools, memory, and 160-run dev benchmark."""

from orderflow_sim.agent_tools import AgentToolbox
from orderflow_sim.harness import generate_dev_benchmark_specs
from orderflow_sim.memory import build_memory_adapter
from orderflow_sim.models import IncidentRecord
from orderflow_sim.simulator import OrderFlowSimulator


def test_f1_v214_vs_v215_and_rollback():
    sim = OrderFlowSimulator()
    snap_214 = sim.create_incident("INC-1", "F1", "v2.14", seed=101)
    assert sim.is_unhealthy(snap_214.state)
    res_214 = sim.apply_fix_on_snapshot(snap_214, "restart_workers")
    assert res_214.outcome == "Resolves" and res_214.resolved

    snap_215 = sim.create_incident("INC-2", "F1", "v2.15", seed=101)
    res_215 = sim.apply_fix_on_snapshot(snap_215, "restart_workers")
    assert res_215.outcome == "Masked" and not res_215.resolved

    res_patch = sim.apply_fix_on_snapshot(snap_215, "deploy_memory_patch")
    assert res_patch.outcome == "Resolves" and res_patch.resolved

    res_rb = sim.apply_fix_on_snapshot(snap_215, "rollback_to_v2.14")
    assert res_rb.outcome == "Resolves" and res_rb.metrics_after["version"] == "v2.14"


def test_f2_f3_f4_scenarios():
    sim = OrderFlowSimulator()
    f2_214 = sim.create_incident("INC-F2-14", "F2", "v2.14", seed=1)
    assert sim.apply_fix_on_snapshot(f2_214, "increase_pool_size").resolved

    f2_215 = sim.create_incident("INC-F2-15", "F2", "v2.15", seed=1)
    assert sim.apply_fix_on_snapshot(f2_215, "restart_api_pod").outcome == "Masked"
    assert sim.apply_fix_on_snapshot(f2_215, "fix_connection_leak").resolved

    f3 = sim.create_incident("INC-F3", "F3", "v2.15", seed=1)
    assert sim.apply_fix_on_snapshot(f3, "add_ttl_jitter").resolved

    f4 = sim.create_incident("INC-F4", "F4", "v2.15", seed=1)
    assert sim.apply_fix_on_snapshot(f4, "scale_consumers").resolved


def test_three_repeat_determinism_and_snapshot_isolation():
    sim = OrderFlowSimulator()
    snap = sim.create_incident("INC-DET", "F1", "v2.15", seed=42)
    orig_rss = snap.state.worker_rss_mb

    results = [sim.apply_fix_on_snapshot(snap, "restart_workers") for _ in range(3)]
    assert all(r == results[0] for r in results)
    # Original snapshot must remain unmodified
    assert snap.state.worker_rss_mb == orig_rss


def test_agent_tools_hide_ground_truth():
    sim = OrderFlowSimulator()
    snap = sim.create_incident("INC-TOOLS", "F2", "v2.15", seed=7)
    tools = AgentToolbox(sim, snap)

    info = tools.get_service_info()
    metrics = tools.get_metrics()
    logs = tools.search_logs("QueuePool")
    changes = tools.get_recent_changes()
    fix_out = tools.apply_fix("restart_api_pod")
    esc_out = tools.escalate("Repeated masking")

    assert info["version"] == "v2.15"
    assert "_scenario_id" not in info and "F2" not in str(info)
    assert "_scenario_id" not in metrics
    assert len(logs) >= 1
    assert len(changes) >= 1
    assert fix_out["resolved"] is False
    assert esc_out["escalated"] is True


def test_memory_isolation_by_arm_and_seed():
    m_b1 = build_memory_adapter("B", 101)
    m_b2 = build_memory_adapter("B", 202)
    m_c1 = build_memory_adapter("C", 101)
    m_d1 = build_memory_adapter("D", 101)

    assert len({m_b1.bank_id, m_b2.bank_id, m_c1.bank_id, m_d1.bank_id}) == 4

    m_b1.retain(IncidentRecord("INC-1", "v2.14", "RSS growth", "restart_workers", "Resolves", "ok"))
    assert len(m_b1.recall("RSS growth")) == 1
    assert len(m_b2.recall("RSS growth")) == 0


def test_dev_benchmark_160_runs():
    specs = generate_dev_benchmark_specs()
    assert len(specs) == 160
    assert len({s.run_id for s in specs}) == 160

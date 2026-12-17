"""Phase 3.7: Clean-room Airouter validation (Run A cold-start + Run B memory-assisted)."""

import json
import os
import sys
import time
from pathlib import Path

from hindsight_client import Hindsight

from orderflow_sim.agent_runner import AgentRunner, RunnerConfig
from orderflow_sim.memory import HindsightAdapter
from orderflow_sim.models import IncidentRecord
from orderflow_sim.simulator import OrderFlowSimulator
from orderflow_sim.smoke_test import AirouterLLMClient, _load_dotenv


def main() -> int:
    _load_dotenv(Path(__file__).resolve().parent.parent / "hindsight_poc" / ".env")
    airouter_key = os.environ.get("AIROUTER_API_KEY", "")
    hs_key = os.environ.get("HINDSIGHT_API_KEY", "")
    if not airouter_key or not hs_key:
        print("BLOCKED: Missing AIROUTER_API_KEY or HINDSIGHT_API_KEY")
        return 2

    ts = int(time.time())
    sim = OrderFlowSimulator()
    hs_client = Hindsight(base_url="https://api.hindsight.vectorize.io", api_key=hs_key)
    cfg = RunnerConfig(max_investigation_calls=1, max_fix_attempts=1)

    # Run A: Cold-start investigation on unique bank
    mem_a = HindsightAdapter(arm=f"clean-a-{ts}", seed=1, use_reflect=False, client=hs_client)
    init_a = mem_a.recall("OrderFlow", top_k=5)
    snap_a = sim.create_incident("INC-CLEAN-A", "F2", "v2.15", seed=1)
    trace_a = AgentRunner(cfg, AirouterLLMClient(airouter_key)).run_incident(
        run_id=f"clean-a-{ts}", arm="C", seed=1, simulator=sim, snapshot=snap_a, memory=mem_a, incident_index=1
    )

    # Run B: Memory-assisted decision on separate unique bank seeded with 1 record
    mem_b = HindsightAdapter(arm=f"clean-b-{ts}", seed=2, use_reflect=False, client=hs_client)
    mem_b.retain(
        IncidentRecord(
            incident_id="INC-HIST-01",
            version="v2.14",
            symptom="Worker RSS memory climbs 120MB/hr",
            attempted_fix="restart_workers",
            verified_outcome="Resolves",
            notes="Verified on v2.14; on v2.15 restart_workers only masks the leak.",
        )
    )
    seed_b = mem_b.recall("OrderFlow F1 worker RSS", top_k=5)
    snap_b = sim.create_incident("INC-CLEAN-B", "F1", "v2.15", seed=2)
    trace_b = AgentRunner(cfg, AirouterLLMClient(airouter_key)).run_incident(
        run_id=f"clean-b-{ts}", arm="C", seed=2, simulator=sim, snapshot=snap_b, memory=mem_b, incident_index=1
    )

    out = {
        "run_a": {"bank_id": mem_a.bank_id, "initial_count": len(init_a), "trace": trace_a.__dict__},
        "run_b": {"bank_id": mem_b.bank_id, "seeded_count": len(seed_b), "trace": trace_b.__dict__},
    }
    out_path = Path(__file__).resolve().parent / "logs" / "clean_room_results.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(
        f"CLEAN_ROOM_DONE A(inv={trace_a.investigation_calls},att={trace_a.attempts},res={trace_a.resolved},tok={trace_a.total_tokens}) "
        f"B(rec={len(trace_b.recalled_items)},att={trace_b.attempts},res={trace_b.resolved},tok={trace_b.total_tokens})"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())

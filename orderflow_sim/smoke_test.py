"""Phase 3.4: Single-incident live integration smoke test (Airouter + AgentRunner + Hindsight)."""

import json
import os
import sys
from pathlib import Path
from typing import Any, Dict, List

from hindsight_client import Hindsight
from openai import OpenAI

from orderflow_sim.agent_runner import AgentRunner, RunnerConfig
from orderflow_sim.memory import HindsightAdapter
from orderflow_sim.scoring import ScoredRun, compute_arm_metrics
from orderflow_sim.simulator import OrderFlowSimulator


def _load_dotenv(env_path: Path) -> None:
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


class AirouterLLMClient:
    def __init__(self, api_key: str, base_url: str = "https://api.airouter.in/v1") -> None:
        self._client = OpenAI(api_key=api_key, base_url=base_url)

    def step(
        self,
        *,
        model: str,
        temperature: float,
        max_tokens: int,
        messages: List[Dict[str, str]],
    ) -> Dict[str, Any]:
        prompt_suffix = (
            "\nRespond ONLY with a valid JSON object matching: "
            '{"action": "tool"|"fix"|"escalate", "name": "<tool_or_fix_name>", '
            '"args": {}, "diagnosis": "<short diagnosis>"}. '
            "Investigation tools: get_service_info, get_metrics, search_logs, get_recent_changes. "
            "Fixes: restart_workers, deploy_memory_patch, increase_pool_size, fix_connection_leak, "
            "add_ttl_jitter, warm_cache, scale_consumers, enable_backoff, rollback_to_v2.14."
        )
        patched = list(messages)
        patched[0] = {"role": "system", "content": patched[0]["content"] + prompt_suffix}
        resp = self._client.chat.completions.create(
            model=model,
            temperature=temperature,
            max_tokens=max_tokens,
            messages=patched,
            response_format={"type": "json_object"},
        )
        content = resp.choices[0].message.content or "{}"
        data = json.loads(content)
        data["tokens"] = getattr(resp.usage, "total_tokens", 0)
        return data


def main() -> int:
    _load_dotenv(Path(__file__).resolve().parent.parent / "hindsight_poc" / ".env")
    airouter_key = os.environ.get("AIROUTER_API_KEY", "")
    hs_key = os.environ.get("HINDSIGHT_API_KEY", "")
    if not airouter_key or not hs_key:
        print("BLOCKED: Missing AIROUTER_API_KEY or HINDSIGHT_API_KEY")
        return 2

    sim = OrderFlowSimulator()
    snap = sim.create_incident("INC-SMOKE-01", "F1", "v2.15", seed=999)
    hs_client = Hindsight(base_url="https://api.hindsight.vectorize.io", api_key=hs_key)
    memory = HindsightAdapter(arm="smoke", seed=999, use_reflect=False, client=hs_client)
    runner = AgentRunner(RunnerConfig(), AirouterLLMClient(airouter_key))

    trace = runner.run_incident(
        run_id="smoke-s999-INC-SMOKE-01",
        arm="C",
        seed=999,
        simulator=sim,
        snapshot=snap,
        memory=memory,
        incident_index=1,
    )

    scored = compute_arm_metrics([
        ScoredRun(
            run_id=trace.run_id,
            arm="C",
            scenario_id="F1",
            version="v2.15",
            phase=2,
            resolved=trace.resolved,
            attempts=trace.attempts,
            repeat_failures=max(0, trace.attempts - (1 if trace.resolved else 0)),
            used_stale_fix=any(f.get("fix_name") == "restart_workers" for f in trace.fix_attempts),
            over_distrusted=False,
            relevant_recalls=len(trace.recalled_items),
            total_recalls=len(trace.recalled_items),
            evidence_grounded=trace.investigation_calls > 0,
            total_tokens=trace.total_tokens,
            runtime_sec=trace.runtime_sec,
        )
    ])

    out_path = Path(__file__).resolve().parent / "logs" / "smoke_test_result.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps({"trace": trace.__dict__, "scored": scored}, indent=2), encoding="utf-8")
    print(f"SMOKE_TEST_DONE resolved={trace.resolved} attempts={trace.attempts} inv={trace.investigation_calls} tokens={trace.total_tokens} err={trace.error}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

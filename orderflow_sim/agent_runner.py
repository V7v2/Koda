"""LLM Agent Runner for Arms A-D with strict budget parity and error handling."""

import time
from dataclasses import dataclass, field
from typing import Any, Dict, List, Protocol

from .agent_tools import AgentToolbox
from .memory import MemoryAdapter
from .models import IncidentRecord, IncidentSnapshot
from .simulator import OrderFlowSimulator


@dataclass(frozen=True)
class RunnerConfig:
    model: str = "openai/gpt-oss-120b"
    temperature: float = 0.0
    max_investigation_calls: int = 8
    max_fix_attempts: int = 4
    max_output_tokens: int = 1024
    max_memory_tokens: int = 1500
    reflect_every_n: int = 6
    system_prompt: str = (
        "You are an Incident Intelligence agent for OrderFlow. "
        "Use the provided tools to investigate metrics, logs, and recent changes, "
        "then apply the minimal verified fix or escalate."
    )


def estimate_tokens(text: str) -> int:
    return max(1, len(text) // 4) if text else 0


def cap_memory_by_tokens(items: List[str], max_tokens: int) -> List[str]:
    kept: List[str] = []
    used = 0
    for item in items:
        tok = estimate_tokens(item)
        if used + tok > max_tokens:
            break
        kept.append(item)
        used += tok
    return kept


class LLMClient(Protocol):
    def step(
        self,
        *,
        model: str,
        temperature: float,
        max_tokens: int,
        messages: List[Dict[str, str]],
    ) -> Dict[str, Any]:
        """Return {'action': 'tool'|'fix'|'escalate', 'name': str, 'args': dict, 'tokens': int, 'diagnosis': str}."""
        ...


@dataclass
class RunTrace:
    run_id: str
    arm: str
    seed: int
    incident_id: str
    resolved: bool
    escalated: bool
    attempts: int
    investigation_calls: int
    recalled_items: List[str] = field(default_factory=list)
    reflection_text: str = ""
    tool_calls: List[Dict[str, Any]] = field(default_factory=list)
    fix_attempts: List[Dict[str, Any]] = field(default_factory=list)
    diagnoses: List[str] = field(default_factory=list)
    total_tokens: int = 0
    runtime_sec: float = 0.0
    error: str = ""


class AgentRunner:
    def __init__(self, config: RunnerConfig, llm: LLMClient) -> None:
        self.config = config
        self.llm = llm
        self._latest_reflection_by_bank: Dict[str, str] = {}

    @staticmethod
    def _build_observable_symptom(snapshot: IncidentSnapshot) -> str:
        s = snapshot.state
        changes = "; ".join(s.recent_changes[-2:]) if s.recent_changes else "none"
        return (
            f"version={snapshot.version} tick={s.tick} "
            f"worker_rss={s.worker_rss_mb:.1f}MB db_pool={s.db_pool_used}/{s.db_pool_max} "
            f"p99={s.p99_latency_ms:.1f}ms cache_hit={s.cache_hit_rate:.2f} "
            f"queue_depth={s.queue_depth} changes=[{changes}]"
        )

    @classmethod
    def _build_recall_query(cls, snapshot: IncidentSnapshot) -> str:
        logs_tail = " | ".join(snapshot.state.logs[-2:]) if snapshot.state.logs else ""
        return f"OrderFlow {cls._build_observable_symptom(snapshot)} logs=[{logs_tail}]"

    def run_incident(
        self,
        *,
        run_id: str,
        arm: str,
        seed: int,
        simulator: OrderFlowSimulator,
        snapshot: IncidentSnapshot,
        memory: MemoryAdapter,
        incident_index: int = 1,
    ) -> RunTrace:
        t0 = time.perf_counter()
        toolbox = AgentToolbox(simulator, snapshot)
        trace = RunTrace(
            run_id=run_id,
            arm=arm,
            seed=seed,
            incident_id=snapshot.incident_id,
            resolved=False,
            escalated=False,
            attempts=0,
            investigation_calls=0,
        )

        # 1. Evidence-first investigation (execute up to 4 core tools before memory recall)
        evidence_parts: List[str] = []
        for tool_name in ("get_service_info", "get_metrics", "search_logs", "get_recent_changes"):
            if trace.investigation_calls >= self.config.max_investigation_calls:
                break
            trace.investigation_calls += 1
            out = self._dispatch_tool(toolbox, tool_name, {})
            trace.tool_calls.append({"tool": tool_name, "args": {}, "output": out})
            evidence_parts.append(f"{tool_name}={out}")
        evidence_summary = " | ".join(evidence_parts)

        # 2. Memory recall capped by actual token budget, labeled against current evidence
        query = self._build_recall_query(snapshot)
        recalled = memory.recall(query, top_k=20)
        capped = cap_memory_by_tokens(recalled, self.config.max_memory_tokens)
        trace.recalled_items = [self._classify_memory(item, snapshot.version) for item in capped]
        prior_reflection = self._latest_reflection_by_bank.get(memory.bank_id, "") if arm == "D" else ""

        messages: List[Dict[str, str]] = [
            {"role": "system", "content": self.config.system_prompt},
            {
                "role": "user",
                "content": (
                    f"Incident {snapshot.incident_id} on OrderFlow {snapshot.version}.\n"
                    f"Current evidence: {evidence_summary}\n"
                    f"Historical memories (current evidence takes precedence): {trace.recalled_items}"
                    + (f"\nPlaybook reflection: {prior_reflection}" if prior_reflection else "")
                ),
            },
        ]

        while trace.attempts < self.config.max_fix_attempts and not trace.resolved and not trace.escalated:
            try:
                decision = self.llm.step(
                    model=self.config.model,
                    temperature=self.config.temperature,
                    max_tokens=self.config.max_output_tokens,
                    messages=messages,
                )
            except Exception as exc:
                trace.error = f"LLM_API_ERROR: {exc}"
                break

            trace.total_tokens += int(decision.get("tokens", 0))
            if decision.get("diagnosis"):
                trace.diagnoses.append(str(decision["diagnosis"]))

            action = decision.get("action")
            name = str(decision.get("name", ""))
            args = decision.get("args") or {}

            if action == "tool":
                if trace.investigation_calls >= self.config.max_investigation_calls:
                    messages.append({"role": "user", "content": "Investigation budget exhausted; apply_fix or escalate."})
                    continue
                trace.investigation_calls += 1
                out = self._dispatch_tool(toolbox, name, args)
                trace.tool_calls.append({"tool": name, "args": args, "output": out})
                messages.append({"role": "user", "content": f"Tool {name} output: {out}"})
            elif action == "fix":
                trace.attempts += 1
                res = toolbox.apply_fix(name)
                trace.fix_attempts.append(res)
                trace.resolved = bool(res.get("resolved", False))
                messages.append({"role": "user", "content": f"Fix {name} result: {res}"})
            elif action == "escalate":
                res = toolbox.escalate(str(args.get("reason", "Escalated by agent")))
                trace.escalated = True
                trace.tool_calls.append({"tool": "escalate", "args": args, "output": res})
            else:
                trace.error = f"INVALID_ACTION: {action}"
                break

        # Retain structured record after incident finishes
        last_fix = trace.fix_attempts[-1]["fix_name"] if trace.fix_attempts else "none"
        outcome = "Resolves" if trace.resolved else ("Escalated" if trace.escalated else "Failed")
        memory.retain(
            IncidentRecord(
                incident_id=snapshot.incident_id,
                version=snapshot.version,
                symptom=self._build_observable_symptom(snapshot),
                attempted_fix=last_fix,
                verified_outcome=outcome,
                notes=trace.diagnoses[-1] if trace.diagnoses else "",
            )
        )
        if arm == "D" and incident_index > 0 and incident_index % self.config.reflect_every_n == 0:
            reflect_prompt = (
                "Synthesize version-specific fix effectiveness from verified incidents. "
                "Preserve exact version conditions (e.g. v2.14 vs v2.15) and never generalize across versions."
            )
            trace.reflection_text = memory.reflect(reflect_prompt)
            self._latest_reflection_by_bank[memory.bank_id] = trace.reflection_text
        trace.runtime_sec = round(time.perf_counter() - t0, 4)
        return trace

    @staticmethod
    def _classify_memory(item: str, current_version: str) -> str:
        if "Version:" not in item and "version=" not in item:
            return f"[Insufficient information] {item}"
        if current_version not in item:
            return f"[Different version] {item}"
        if "Masked" in item or "Failed" in item:
            return f"[Conflicting evidence] {item}"
        return f"[Matching conditions] {item}"

    @staticmethod
    def _dispatch_tool(toolbox: AgentToolbox, name: str, args: Dict[str, Any]) -> Any:
        if name == "get_service_info":
            return toolbox.get_service_info()
        if name == "get_metrics":
            return toolbox.get_metrics()
        if name == "search_logs":
            return toolbox.search_logs(str(args.get("query", "")))
        if name == "get_recent_changes":
            return toolbox.get_recent_changes()
        return {"error": f"Unknown investigation tool: {name}"}

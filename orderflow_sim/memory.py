"""Memory adapters for Arms A (None), B (Plain RAG), C (Hindsight R+R), D (Hindsight R+R+Reflect)."""

import re
from typing import Dict, List, Protocol

from .models import IncidentRecord


class MemoryAdapter(Protocol):
    bank_id: str

    def retain(self, record: IncidentRecord) -> None: ...
    def recall(self, query: str, top_k: int = 5) -> List[str]: ...
    def reflect(self, query: str) -> str: ...


class NoMemoryAdapter:
    def __init__(self, arm: str, seed: int) -> None:
        self.bank_id = f"none-{arm}-s{seed}"

    def retain(self, record: IncidentRecord) -> None:
        return None

    def recall(self, query: str, top_k: int = 5) -> List[str]:
        return []

    def reflect(self, query: str) -> str:
        return ""


class PlainRAGAdapter:
    """Simple keyword-overlap RAG baseline, isolated per arm and seed."""

    def __init__(self, arm: str, seed: int) -> None:
        self.bank_id = f"rag-{arm}-s{seed}"
        self._docs: List[str] = []

    def retain(self, record: IncidentRecord) -> None:
        self._docs.append(record.to_text())

    def recall(self, query: str, top_k: int = 5) -> List[str]:
        q_tokens = set(query.lower().split())
        scored = sorted(
            self._docs,
            key=lambda d: len(q_tokens.intersection(d.lower().split())),
            reverse=True,
        )
        return scored[:top_k]

    def reflect(self, query: str) -> str:
        return ""


class HindsightAdapter:
    """Hindsight Cloud adapter with isolated bank_id and immutable full-record resolution."""

    def __init__(self, arm: str, seed: int, use_reflect: bool, client: object | None = None) -> None:
        self.bank_id = f"orderflow-{arm}-s{seed}"
        self.use_reflect = use_reflect
        self._client = client
        self._records_by_id: Dict[str, IncidentRecord] = {}

    def retain(self, record: IncidentRecord) -> None:
        self._records_by_id[record.incident_id] = record
        if self._client is not None:
            self._client.retain(bank_id=self.bank_id, content=record.to_text())

    def recall(self, query: str, top_k: int = 5) -> List[str]:
        if self._client is None:
            return []
        try:
            res = self._client.recall(bank_id=self.bank_id, query=query)
        except Exception as exc:
            if "404" in str(exc) or "not found" in str(exc).lower():
                return []
            raise
        raw_texts = [r.text for r in getattr(res, "results", [])[:top_k]]
        resolved: List[str] = []
        seen_ids: set[str] = set()
        for txt in raw_texts:
            matched_ids = re.findall(r"\b(?:INC|DEV|REG|SMOKE)-[A-Z0-9-]+\b", txt)
            if matched_ids:
                for inc_id in matched_ids:
                    if inc_id in self._records_by_id and inc_id not in seen_ids:
                        seen_ids.add(inc_id)
                        resolved.append(self._records_by_id[inc_id].to_text())
            else:
                resolved.append(txt)
        return resolved[:top_k]

    def reflect(self, query: str) -> str:
        if not self.use_reflect or self._client is None:
            return ""
        return str(self._client.reflect(bank_id=self.bank_id, query=query))


def build_memory_adapter(arm: str, seed: int, hindsight_client: object | None = None) -> MemoryAdapter:
    if arm == "A":
        return NoMemoryAdapter(arm, seed)
    if arm == "B":
        return PlainRAGAdapter(arm, seed)
    if arm == "C":
        return HindsightAdapter(arm, seed, use_reflect=False, client=hindsight_client)
    if arm == "D":
        return HindsightAdapter(arm, seed, use_reflect=True, client=hindsight_client)
    raise ValueError(f"Unknown arm: {arm}")

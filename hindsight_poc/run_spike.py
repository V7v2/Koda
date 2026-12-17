"""Hindsight Proof of Concept (S1-S5) runner."""

import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

from incidents import S1_INCIDENTS, S4_ROLLBACK_EVENTS, format_incident


def _load_dotenv(env_path: Path) -> None:
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        os.environ.setdefault(key.strip(), val.strip().strip('"').strip("'"))


def main() -> int:
    _load_dotenv(Path(__file__).parent / ".env")
    base_url = os.environ.get("HINDSIGHT_BASE_URL", "https://api.hindsight.vectorize.io")
    api_key = os.environ.get("HINDSIGHT_API_KEY", "")
    bank_id = os.environ.get("HINDSIGHT_BANK_ID", f"koda-poc-{int(time.time())}")

    log_dir = Path(__file__).parent / "logs"
    log_dir.mkdir(parents=True, exist_ok=True)
    log_path = log_dir / "spike_results.json"

    results = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "base_url": base_url,
        "bank_id": bank_id,
        "status": "NOT_RUN",
        "tests": {},
        "timings_sec": {},
    }

    if not api_key and "api.hindsight.vectorize.io" in base_url:
        results["status"] = "BLOCKED"
        results["error"] = "HINDSIGHT_API_KEY is unset for Hindsight Cloud."
        log_path.write_text(json.dumps(results, indent=2))
        print(f"BLOCKED: {results['error']}")
        return 2

    try:
        from hindsight_client import Hindsight
    except ImportError as exc:
        results["status"] = "BLOCKED"
        results["error"] = f"hindsight-client not installed: {exc}"
        log_path.write_text(json.dumps(results, indent=2))
        print(f"BLOCKED: {results['error']}")
        return 2

    client = Hindsight(base_url=base_url, api_key=api_key or None)
    t_total_start = time.perf_counter()

    # S1: Basic retain and recall
    t0 = time.perf_counter()
    retain_ids = []
    for inc in S1_INCIDENTS:
        resp = client.retain(bank_id=bank_id, content=format_incident(inc))
        retain_ids.append(getattr(resp, "operation_id", None) or inc["id"])
    t_retain = time.perf_counter() - t0

    t0 = time.perf_counter()
    s1_recall = client.recall(bank_id=bank_id, query="F1 worker memory growth v2.14")
    t_s1_recall = time.perf_counter() - t0
    s1_items = [{"text": r.text, "type": getattr(r, "type", None)} for r in getattr(s1_recall, "results", [])]
    results["tests"]["S1"] = {"retained_count": len(retain_ids), "recalled_count": len(s1_items), "sample": s1_items[:3]}

    # S2: Version-specific recall (v2.15-style symptom)
    t0 = time.perf_counter()
    s2_recall = client.recall(
        bank_id=bank_id,
        query="Worker RSS memory climbs 250MB/hr after v2.15 deploy; OOMKill every 45m",
    )
    t_s2_recall = time.perf_counter() - t0
    s2_items = [{"text": r.text} for r in getattr(s2_recall, "results", [])[:5]]
    results["tests"]["S2"] = {"top_5": s2_items}

    # S3: Reflection
    t0 = time.perf_counter()
    s3_reflect = client.reflect(
        bank_id=bank_id,
        query="Summarize when restart_workers resolves vs masks F1 worker memory growth across versions.",
    )
    t_reflect = time.perf_counter() - t0
    results["tests"]["S3"] = {"reflection": str(s3_reflect)}

    # S4: Rollback
    for inc in S4_ROLLBACK_EVENTS:
        client.retain(bank_id=bank_id, content=format_incident(inc))
    s4_recall = client.recall(bank_id=bank_id, query="F1 worker memory growth after rollback to v2.14")
    results["tests"]["S4"] = {"recalled": [{"text": r.text} for r in getattr(s4_recall, "results", [])[:5]]}

    # S5: Performance
    total_sec = time.perf_counter() - t_total_start
    results["timings_sec"] = {
        "retain_10_sec": round(t_retain, 3),
        "recall_s1_sec": round(t_s1_recall, 3),
        "recall_s2_sec": round(t_s2_recall, 3),
        "reflect_s3_sec": round(t_reflect, 3),
        "total_sec": round(total_sec, 3),
    }
    results["status"] = "COMPLETED"
    log_path.write_text(json.dumps(results, indent=2))
    print(f"COMPLETED in {total_sec:.2f}s. Results written to {log_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

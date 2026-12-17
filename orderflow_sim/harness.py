"""Experiment harness for 20 incidents x 2 seeds x 4 arms = 160-run dev benchmark."""

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List

from .models import IncidentSnapshot
from .simulator import OrderFlowSimulator

ARMS = ("A", "B", "C", "D")
SEEDS = (101, 202)
SCENARIOS = ("F1", "F2", "F3", "F4")


@dataclass(frozen=True)
class BenchmarkRunSpec:
    run_id: str
    arm: str
    seed: int
    incident_id: str
    scenario_id: str
    version: str


def generate_dev_benchmark_specs() -> List[BenchmarkRunSpec]:
    """Generate 20 incidents x 2 seeds x 4 arms = 160 deterministic run specs."""
    specs: List[BenchmarkRunSpec] = []
    for arm in ARMS:
        for seed in SEEDS:
            for idx in range(20):
                scenario = SCENARIOS[idx % len(SCENARIOS)]
                version = "v2.14" if idx < 10 else "v2.15"
                inc_id = f"DEV-{idx + 1:02d}"
                specs.append(
                    BenchmarkRunSpec(
                        run_id=f"{arm}-s{seed}-{inc_id}",
                        arm=arm,
                        seed=seed,
                        incident_id=inc_id,
                        scenario_id=scenario,
                        version=version,
                    )
                )
    return specs


def append_experiment_log(log_path: Path, entry: Dict[str, object]) -> None:
    log_path.parent.mkdir(parents=True, exist_ok=True)
    with log_path.open("a", encoding="utf-8") as f:
        f.write(json.dumps(entry) + "\n")

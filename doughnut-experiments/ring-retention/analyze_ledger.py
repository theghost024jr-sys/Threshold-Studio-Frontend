"""Exploratory occupancy and trace-identity summaries; not pattern classifications."""

import json
import math
from pathlib import Path


HERE = Path(__file__).resolve().parent


def window(samples):
    world_phase = [0.0] * (16 * 8)
    material = [0.0] * 16
    ids = set()
    for sample in samples:
        phase = min(7, int(sample["discharge_phase"] * 8))
        for trace in sample["traces"]:
            ids.add(trace["id"])
            world_bin = min(15, int(trace["world_angle"] / (2 * math.pi) * 16))
            material_bin = min(15, int(trace["material_angle"] / (2 * math.pi) * 16))
            world_phase[world_bin * 8 + phase] += trace["strength"]
            material[material_bin] += trace["strength"]
    return world_phase, material, ids


def cosine(first, second):
    product = sum(a * b for a, b in zip(first, second))
    denominator = math.sqrt(sum(x * x for x in first) * sum(x * x for x in second))
    return product / denominator if denominator else None


def summarize(trial):
    samples = trial["samples"]
    before = window(samples[481:961])
    after = window(samples[1441:1921])
    reinforced = [
        hit
        for event in trial["events"]
        for hit in event["reinforced"]
    ]
    return {
        "initial_charge": trial["initial_charge"],
        "retention": trial["retention"],
        "rule": trial["rule"],
        "disrupted": trial["disrupted"],
        "event_count": len(trial["events"]),
        "reinforcement_samples_before": sum(hit["frame"] <= 960 for hit in reinforced),
        "reinforcement_samples_after": sum(hit["frame"] > 960 for hit in reinforced),
        "trace_ids_in_both_windows": sorted(before[2] & after[2]),
        "world_position_phase_cosine": cosine(before[0], after[0]),
        "material_position_cosine": cosine(before[1], after[1]),
    }


def main():
    with (HERE / "ring-retention-ledger.json").open(encoding="utf-8") as stream:
        ledger = json.load(stream)
    print(json.dumps({
        "interpretation": (
            "Exploratory binned occupancy similarities, not pattern identity or stability classifications. "
            "Windows and bins were selected during development, not preregistered."
        ),
        "before_seconds": [60.125, 120],
        "after_seconds": [180.125, 240],
        "bins": {"world_angle": 16, "discharge_phase": 8, "material_angle": 16},
        "trials": [summarize(trial) for trial in ledger["trials"]],
    }, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()

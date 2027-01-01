"""Validated state transfer for the invented charge experiment."""

from dataclasses import asdict
import hashlib
import json
import math
from pathlib import Path

from charge_model import VertexState


def model_hash():
    return hashlib.sha256(Path(__file__).with_name("charge_model.py").read_bytes()).hexdigest()


def checkpoint(states, frame, dt, supplies):
    return {
        "schema_version": 1,
        "last_frame": frame,
        "dt": dt,
        "model_sha256": model_hash(),
        "supplies": list(supplies),
        "vertices": [{"vertex": i, **asdict(state)} for i, state in enumerate(states)],
    }


def restore(data, first_frame, dt, supplies):
    if data["schema_version"] != 1 or data["model_sha256"] != model_hash():
        raise ValueError("Checkpoint schema or charge-model source does not match.")
    if type(data["last_frame"]) is not int or data["last_frame"] != first_frame - 1:
        raise ValueError("Checkpoint must immediately precede the requested first frame.")
    if data["dt"] != dt or data["supplies"] != list(supplies):
        raise ValueError("Checkpoint timestep or charge supplies do not match.")
    if len(data["vertices"]) != len(supplies):
        raise ValueError("Checkpoint vertex count does not match.")
    result = []
    for i, value in enumerate(data["vertices"]):
        if type(value["vertex"]) is not int or value["vertex"] != i:
            raise ValueError("Checkpoint vertex identity does not match.")
        numbers = [value[name] for name in ("charge", "development", "cooldown")]
        if any(type(number) not in (float, int) or not math.isfinite(number) for number in numbers):
            raise ValueError("Checkpoint state values must be finite numbers.")
        if not (0 <= numbers[0] <= 1 and 0 <= numbers[1] <= .98 and 0 <= numbers[2] <= .3):
            raise ValueError("Checkpoint state is outside the model's range.")
        if not isinstance(value["target"], str):
            raise ValueError("Checkpoint target must be a frame-object name.")
        result.append(VertexState(numbers[0], numbers[1], numbers[2], value["target"]))
    return result


def load(path, first_frame, dt, supplies):
    with open(path, encoding="utf-8") as stream:
        return restore(json.load(stream), first_frame, dt, supplies)

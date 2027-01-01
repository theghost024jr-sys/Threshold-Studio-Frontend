"""Verify the baked scene against its saved numerical record."""

import json
import math
from pathlib import Path

import bpy


HERE = Path(__file__).resolve().parent
with (HERE / "ring-retention-ledger.json").open(encoding="utf-8") as stream:
    ledger = json.load(stream)


def object_named(scene, prefix):
    matches = [obj for obj in scene.objects if obj.name.split(".")[0] == prefix]
    if len(matches) != 1:
        raise RuntimeError(f"{scene.name}: expected one {prefix}, got {len(matches)}")
    return matches[0]


for trial in ledger["trials"]:
    name = f'{trial["initial_charge"]:.2f} | {trial["retention"]} | {trial["rule"]}'
    if trial["disrupted"]:
        name += " | disruption"
    scene = bpy.data.scenes[name]
    if not bpy.context.window:
        raise RuntimeError("Blender did not provide a window context for scene evaluation.")
    bpy.context.window.scene = scene
    if scene.frame_end != len(trial["samples"]) or scene.render.fps != 8:
        raise RuntimeError(f"{name}: incorrect timeline")
    rings = [object_named(scene, f"Ring {index} - material") for index in (1, 2)]
    filament = object_named(scene, "Discharge - active event only")
    arcs = {
        int(obj.name.split(".")[0].split()[1]): obj
        for obj in scene.objects if obj.name.startswith("Trace ")
    }
    event_frames = [event["frame"] for event in trial["events"]]
    frames = {0, 1, 960, 961, len(trial["samples"]) - 1}
    for frame in event_frames:
        frames.update((frame, min(frame + 1, len(trial["samples"]) - 1)))
    for frame in sorted(frames):
        sample = trial["samples"][frame]
        scene.frame_set(frame + 1)
        for index, ring in enumerate(rings):
            if not math.isclose(ring.rotation_euler.z, sample["ring_angles"][index], abs_tol=0.0002):
                raise RuntimeError(f"{name} frame {frame}: ring angle differs from ledger")
        if filament.hide_render != (sample["active_event"] is None):
            raise RuntimeError(f"{name} frame {frame}: filament visibility differs")
        active = {trace["id"]: trace for trace in sample["traces"]}
        for trace_id, arc in arcs.items():
            trace = active.get(trace_id)
            if arc.hide_render != (trace is None):
                raise RuntimeError(f"{name} frame {frame}: trace {trace_id} visibility differs")
            if trace:
                difference = (arc.rotation_euler.z - trace["world_angle"] + math.pi) % (2 * math.pi) - math.pi
                if abs(difference) > 0.0002:
                    raise RuntimeError(f"{name} frame {frame}: trace {trace_id} position differs")
                if not math.isclose(arc.data.bevel_factor_end, trace["strength"] / 2, abs_tol=0.00001):
                    raise RuntimeError(f"{name} frame {frame}: trace {trace_id} strength mapping differs")

print(f'VERIFIED {len(ledger["trials"])} scenes against ledger, including event and disruption frames')

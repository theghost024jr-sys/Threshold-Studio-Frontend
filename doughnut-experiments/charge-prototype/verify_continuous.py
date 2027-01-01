import bpy
import json
import os
import sys
from dataclasses import asdict

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)
from charge_model import Candidate, VertexState, step
from charge_checkpoint import load

OUTPUT = os.path.join(ROOT, "continuous")
with open(os.path.join(OUTPUT, "charge-ledger.json"), encoding="utf-8") as stream:
    data = json.load(stream)
records = data["records"]
assert len(records) == 2160 * 6
supplies = [.12 + i * .008 for i in range(6)]
dt = 1 / data["fps"]
states = [VertexState() for _ in range(6)]
for row in records:
    result = step(states[row["vertex"]], Candidate(row["target"], row["distance"], row["orientation"]), dt, supplies[row["vertex"]])
    for key, value in asdict(result).items():
        assert row[key] == value, (row["frame"], row["vertex"], key)
for boundary in (720, 1440):
    resumed = load(os.path.join(OUTPUT, f"checkpoint-{boundary:06d}.json"), boundary + 1, dt, supplies)
    for row in records[boundary*6:]:
        result = step(resumed[row["vertex"]], Candidate(row["target"], row["distance"], row["orientation"]), dt, supplies[row["vertex"]])
        for key, value in asdict(result).items():
            assert row[key] == value, (boundary, row["frame"], row["vertex"], key)
    assert resumed == states
final_state = load(os.path.join(OUTPUT, "checkpoint-002160.json"), 2161, dt, supplies)
assert final_state == states
assert any(records[720*6+i]["charge_after"] != records[i]["charge_after"] for i in range(6))


def owners():
    scene = bpy.context.scene
    result = list(scene.objects)
    result += [obj.data.shape_keys for obj in scene.objects if obj.type == "MESH" and obj.data.shape_keys]
    result += [mat.node_tree for mat in bpy.data.materials if mat.use_nodes]
    return result


def original_channels():
    result = []
    for owner in owners():
        animation = owner.animation_data
        if animation:
            for track in animation.nla_tracks:
                if track.name == "Existing independent motion":
                    for strip in track.strips:
                        for layer in strip.action.layers:
                            for action_strip in layer.strips:
                                bag = action_strip.channelbag(strip.action_slot)
                                if bag:
                                    for curve in bag.fcurves:
                                        result.append((owner.name, owner, curve.data_path, curve.array_index))
    return result


def values(channels):
    result = {}
    for name, owner, path, index in channels:
        value = owner.path_resolve(path)
        result[(name, path, index)] = float(value[index] if hasattr(value, "__len__") else value)
    return result


base = os.path.join(os.path.dirname(ROOT), "continuous-charge-before.blend")
bpy.ops.wm.open_mainfile(filepath=base)
channels = original_channels()
assert len(channels) == 29
baseline = {}
world = {}
names = ["Torus", "Torus.001", "Torus.002", "Hex Study - Faceted Core", "Hex Study - Inner Frame", "Hex Study - Middle Frame", "Hex Study - Outer Frame"]
for frame in range(1, 721):
    bpy.context.scene.frame_set(frame)
    baseline[frame] = values(channels)
    world[frame] = {name: tuple(x for row in bpy.data.objects[name].matrix_world for x in row) for name in names}
bpy.ops.wm.open_mainfile(filepath=os.path.join(OUTPUT, "continuous-charge.blend"))
scene = bpy.context.scene
assert (scene.frame_start, scene.frame_end) == (1, 2160)
channels = original_channels()
assert len(channels) == 29
from mathutils import Vector
for frame in range(1, 2161):
    scene.frame_set(frame)
    expected = baseline[frame] if frame <= 720 else baseline[(frame-1)%240+1]
    actual = values(channels)
    assert actual.keys() == expected.keys()
    for key in actual:
        assert abs(actual[key] - expected[key]) < .00001, (frame, key)
    if frame <= 720:
        for name in names:
            actual_world = tuple(x for row in bpy.data.objects[name].matrix_world for x in row)
            assert max(abs(x-y) for x, y in zip(actual_world, world[frame][name])) < .00002
    for row in records[(frame-1)*6:frame*6]:
        obj = bpy.data.objects[f"Calculated charge - vertex {row['vertex']}"]
        assert abs(obj["charge_after"] - row["charge_after"]) < .00001
        start = Vector(obj.data.splines[0].points[0].co[:3])
        end = Vector(obj.data.splines[0].points[-1].co[:3])
        assert (start - Vector(row["origin"])).length < .00001
        gap = (end - Vector(row["destination"])).length
        assert gap < .00001 if row["phase"] == "discharge" else gap > .00001
        intensity = bpy.data.materials[f"Charge contour {row['vertex']}"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value
        assert abs(intensity - (.08 + 1.3*row["charge_after"]**2)) < .00001
summary = {
    "frames": 2160,
    "counts": data["counts"],
    "events_per_cycle": [sum(row["phase"] == "discharge" for row in records[start*6:(start+720)*6]) for start in (0,720,1440)],
    "exact_checkpoint_resume": [720, 1440],
    "final_checkpoint_ready_for_frame": 2161,
    "preserved_original_channels": 29,
    "boundary_readings": [records[(frame-1)*6:(frame-1)*6+6] for frame in (719,720,721,722,1439,1440,1441,1442,2160)],
}
with open(os.path.join(OUTPUT, "verification.json"), "x", encoding="utf-8") as stream:
    json.dump(summary, stream, indent=2)
print("VERIFIED_CONTINUOUS", {key: value for key, value in summary.items() if key != "boundary_readings"})

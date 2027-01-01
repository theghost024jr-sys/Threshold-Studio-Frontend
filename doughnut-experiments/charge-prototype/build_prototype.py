"""Run inside Blender; evaluate charge sequentially, then bake its visual record."""

import bpy
import argparse
import csv
import json
import math
import os
import sys
from dataclasses import asdict
from mathutils import Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)
from charge_model import Candidate, VertexState, step
from charge_checkpoint import checkpoint, load


SCENE = bpy.context.scene
CORE = bpy.data.objects["Hex Study - Faceted Core"]
FRAMES = [bpy.data.objects[name] for name in ("Hex Study - Inner Frame", "Hex Study - Middle Frame", "Hex Study - Outer Frame")]
parser = argparse.ArgumentParser()
parser.add_argument("--probe", action="store_true")
parser.add_argument("--output-dir", default=ROOT)
parser.add_argument("--state-in", help="Checkpoint immediately before the scene's first frame.")
arguments = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
output_dir = os.path.abspath(arguments.output_dir)
os.makedirs(output_dir, exist_ok=True)
OUTPUT = os.path.join(output_dir, "diamond-charge.blend")
LEDGER = os.path.join(output_dir, "charge-ledger.json")
checkpoint_frames = [frame for frame in range(SCENE.frame_start, SCENE.frame_end + 1) if frame % 720 == 0 or frame == SCENE.frame_end]
checkpoint_paths = {frame: os.path.join(output_dir, f"checkpoint-{frame:06d}.json") for frame in checkpoint_frames}
if not arguments.probe and any(os.path.exists(path) for path in [OUTPUT, LEDGER, os.path.join(output_dir, "discharges.csv"), *checkpoint_paths.values()]):
    raise RuntimeError("Refusing to overwrite a prototype or its evidence.")
if len(CORE.data.vertices) != 6:
    raise RuntimeError("Expected the preserved six-vertex diamond.")
FPS = SCENE.render.fps / SCENE.render.fps_base
ORIGINAL_FRAME = SCENE.frame_current
supplies = [.12 + vertex.index * .008 for vertex in CORE.data.vertices]
if arguments.state_in:
    states = load(arguments.state_in, SCENE.frame_start, 1 / FPS, supplies)
elif SCENE.frame_start == 1:
    states = [VertexState() for _ in CORE.data.vertices]
else:
    raise ValueError("A segment starting after frame 1 requires --state-in; charge cannot silently reset.")
initial_state = checkpoint(states, SCENE.frame_start - 1, 1 / FPS, supplies)
checkpoints = {}
records = []
for frame in range(SCENE.frame_start, SCENE.frame_end + 1):
    SCENE.frame_set(frame)
    normal_matrix = CORE.matrix_world.to_3x3().inverted().transposed()
    for vertex, state in zip(CORE.data.vertices, states):
        origin = CORE.matrix_world @ vertex.co
        outward = (normal_matrix @ vertex.co.normalized()).normalized()
        candidates = []
        for obj in FRAMES:
            success, point, normal, face = obj.closest_point_on_mesh(obj.matrix_world.inverted() @ origin)
            if not success:
                raise RuntimeError(f"No surface candidate on {obj.name}.")
            destination = obj.matrix_world @ point
            delta = destination - origin
            distance = delta.length
            direction = delta.normalized() if distance > .000001 else outward
            target_normal = (obj.matrix_world.to_3x3().inverted().transposed() @ normal).normalized()
            orientation = math.sqrt(max(0.0, outward.dot(direction)) * abs(target_normal.dot(direction)))
            candidate = Candidate(obj.name, distance, min(1.0, orientation))
            quality = max(0, 1 - distance / 1.2) * orientation
            candidates.append((quality, candidate, destination))
        _, candidate, destination = max(candidates, key=lambda item: item[0])
        result = step(state, candidate, 1 / FPS, supplies[vertex.index])
        records.append({
            "frame": frame,
            "vertex": vertex.index,
            "origin": list(origin),
            "destination": list(destination),
            **asdict(candidate),
            **asdict(result),
            "visual_phase": "withdrawing" if result.phase == "dormant" and result.development > .03 else result.phase,
        })
    if frame in checkpoint_paths:
        checkpoints[frame] = checkpoint(states, frame, 1 / FPS, supplies)

events = [row for row in records if row["phase"] == "discharge"]
counts = {phase: sum(row["phase"] == phase for row in records) for phase in ("dormant", "partial", "discharge")}
print("CALCULATED_COUNTS", counts)
print("CALCULATED_EVENTS", [(row["frame"], row["vertex"]) for row in events])
if arguments.probe:
    print("DISTANCE_RANGE", min(r["distance"] for r in records), max(r["distance"] for r in records))
    print("ORIENTATION_RANGE", min(r["orientation"] for r in records), max(r["orientation"] for r in records))
    print("HIGH_CHARGE_WITHOUT_DISCHARGE", sum(r["charge_after"] > .95 and r["phase"] != "discharge" for r in records))
    raise SystemExit(0)

collection = bpy.data.collections.new("Calculated vertex charge")
SCENE.collection.children.link(collection)
collection["authority"] = "Invented unitless charge model. No Threshold physics authority."
collection["source"] = "charge_model.py + evaluated frame surface proximity/orientation; sequential fixed timestep."
for name in ("Filament Study", "Diamond - Vertex potential"):
    existing = bpy.data.collections.get(name)
    if existing:
        for obj in existing.objects:
            obj.hide_viewport = True
            obj.hide_render = True

CORE.data = CORE.data.copy()
for poly in CORE.data.polygons:
    poly.use_smooth = False
silver = bpy.data.materials.new("Charge prototype - metallic silver")
silver.use_nodes = True
bsdf = silver.node_tree.nodes["Principled BSDF"]
bsdf.inputs["Base Color"].default_value = (.38, .4, .43, 1)
bsdf.inputs["Metallic"].default_value = 1
bsdf.inputs["Roughness"].default_value = .25
CORE.data.materials.clear()
CORE.data.materials.append(silver)


def visual_material(name):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.surface_render_method = "BLENDED"
    material.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = .4
    return material


objects = []
for vertex in CORE.data.vertices:
    name = f"Calculated charge - vertex {vertex.index}"
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = .009
    curve.bevel_resolution = 2
    for count in (9, 4, 4):
        spline = curve.splines.new("POLY")
        spline.points.add(count - 1)
    obj = bpy.data.objects.new(name, curve)
    collection.objects.link(obj)
    material = visual_material(name)
    obj.data.materials.append(material)
    objects.append(obj)

for row in records:
    frame = row["frame"]
    obj = objects[row["vertex"]]
    origin = Vector(row["origin"])
    destination = Vector(row["destination"])
    delta = destination - origin
    distance = delta.length
    axis = delta.normalized()
    side = axis.cross(Vector((.27, .71, .61)))
    if side.length < .001:
        side = axis.cross(Vector((1, 0, 0)))
    side.normalize()
    other = axis.cross(side).normalized()
    phase = row["visual_phase"]
    if phase == "discharge":
        fraction = 1.0
    elif phase in ("partial", "withdrawing"):
        fraction = min(.8, .08 + .72 * row["development"])
    else:
        fraction = min(.12 / max(.001, distance), .025 + .065 * row["charge_after"])
    end = origin + delta * fraction
    primary = []
    for i in range(9):
        t = i / 8
        envelope = math.sin(math.pi * t)
        jitter = (side * math.sin(i * 2.7 + row["vertex"]) + other * math.sin(i * 1.9 + .4)) * .035 * envelope
        primary.append(origin.lerp(end, t) + jitter)
    for point, co in zip(obj.data.splines[0].points, primary):
        point.co = (*co, 1)
        point.radius = .8 if phase == "discharge" else max(.12, 1 - (co - origin).length / max(.001, distance * fraction))
        point.keyframe_insert(data_path="co", frame=frame)
        point.keyframe_insert(data_path="radius", frame=frame)
    for branch_index, start_index in enumerate((2, 4), 1):
        branch_root = primary[start_index]
        length = min(.1, distance * fraction * .35)
        for i, point in enumerate(obj.data.splines[branch_index].points):
            t = i / 3
            co = branch_root + axis * length * .35 * t + side * length * (1 if branch_index == 1 else -1) * t + other * length * .25 * math.sin(i * 2)
            point.co = (*co, 1)
            point.radius = max(.1, .6 * (1 - t))
            point.keyframe_insert(data_path="co", frame=frame)
    bsdf = obj.data.materials[0].node_tree.nodes["Principled BSDF"]
    color = (.5, .75, 1, 1) if phase == "discharge" else ((.065, .045, .13, 1) if phase == "partial" else (.018, .008, .035, 1))
    for socket_name in ("Base Color", "Emission Color"):
        bsdf.inputs[socket_name].default_value = color
        bsdf.inputs[socket_name].keyframe_insert(data_path="default_value", frame=frame)
    bsdf.inputs["Emission Strength"].default_value = 3 if phase == "discharge" else (.2 * row["development"] if phase == "partial" else 0)
    bsdf.inputs["Emission Strength"].keyframe_insert(data_path="default_value", frame=frame)
    for name in ("charge_after", "development", "released"):
        obj[name] = row[name]
        obj.keyframe_insert(data_path=f'["{name}"]', frame=frame)
    obj["phase_code"] = {"dormant": 0, "partial": 1, "discharge": 2}[row["phase"]]
    obj.keyframe_insert(data_path='["phase_code"]', frame=frame)

# Constant interpolation avoids inventing discharges between calculated frames.
for obj in objects:
    for owner in (obj, obj.data, obj.data.materials[0].node_tree):
        anim = owner.animation_data
        if anim and anim.action:
            for layer in anim.action.layers:
                for strip in layer.strips:
                    bag = strip.channelbag(anim.action_slot)
                    if bag:
                        for curve in bag.fcurves:
                            for key in curve.keyframe_points:
                                key.interpolation = "CONSTANT"

for row in events:
    SCENE.timeline_markers.new(f"Calculated discharge: vertex {row['vertex']}", frame=row["frame"])
SCENE["charge_prototype"] = "Sequential causal results baked for safe playback. Charge persists across internal cycle boundaries; use the final checkpoint for another segment. Playback itself does not run a live solver."
SCENE["charge_counts"] = json.dumps(counts)
with open(LEDGER, "x", encoding="utf-8") as stream:
    json.dump({"model": "invented unitless charge", "fps": FPS, "counts": counts, "initial_state": initial_state, "checkpoints": checkpoints, "records": records}, stream, indent=2)
for frame, data in checkpoints.items():
    with open(checkpoint_paths[frame], "x", encoding="utf-8") as stream:
        json.dump(data, stream, indent=2)
with open(os.path.join(output_dir, "discharges.csv"), "x", encoding="utf-8", newline="") as stream:
    writer = csv.DictWriter(stream, fieldnames=["frame", "vertex", "target", "distance", "orientation", "charge_before", "charge_after", "released"])
    writer.writeheader()
    writer.writerows({key: row[key] for key in writer.fieldnames} for row in events)
SCENE.frame_set(ORIGINAL_FRAME)
bpy.ops.wm.save_as_mainfile(filepath=OUTPUT, copy=True, check_existing=False)
print("SAVED", OUTPUT, "LEDGER", LEDGER)

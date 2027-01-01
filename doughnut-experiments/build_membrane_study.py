"""Bake pressure-driven flex separately, preserving the corrected material baseline."""

from dataclasses import asdict
import json
import math
from pathlib import Path
import sys

import bpy

ROOT = Path(r"C:\Threshold")
EXPERIMENT = ROOT / "doughnut-experiments"
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(EXPERIMENT))
sys.path.insert(0, str(EXPERIMENT / "charge-prototype"))
from charge_model import Candidate, VertexState, step
from membrane_pressure import reading, respond, target_deflection

SOURCE = EXPERIMENT / "material-studies" / "04-specified-materials" / "study.blend"
OUTPUT = EXPERIMENT / "material-studies" / "05-pressure-membrane"
if OUTPUT.exists():
    raise RuntimeError("Refusing to overwrite a pressure membrane study.")
OUTPUT.mkdir()
bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
scene = bpy.context.scene
lens = bpy.data.objects["Parachute Fabric Platform"]
core = bpy.data.objects["Hex Study - Faceted Core"]
targets = [bpy.data.objects[name] for name in ("Hex Study - Inner Frame", "Hex Study - Middle Frame", "Hex Study - Outer Frame")]
if lens.parent or len(core.data.vertices) != 6:
    raise RuntimeError("Unexpected membrane parent or diamond topology.")
states = [VertexState() for _ in range(6)]
fps = scene.render.fps / scene.render.fps_base
mesh = lens.data.copy()
lens.data = mesh
if mesh.shape_keys.animation_data and mesh.shape_keys.animation_data.action:
    mesh.shape_keys.animation_data.action = mesh.shape_keys.animation_data.action.copy()
base = [point.co.copy() for point in mesh.shape_keys.key_blocks[0].data]
heights = [0.0] * len(base)
rx = max(abs(point.x) for point in base)
ry = max(abs(point.y) for point in base)
records = []
samples = {}
for frame in range(1, 362):
    scene.frame_set(frame)
    normal_matrix = core.matrix_world.to_3x3().inverted().transposed()
    sources = []
    for vertex, state in zip(core.data.vertices, states):
        origin = core.matrix_world @ vertex.co
        outward = (normal_matrix @ vertex.co.normalized()).normalized()
        candidates = []
        for obj in targets:
            success, point, normal, face = obj.closest_point_on_mesh(obj.matrix_world.inverted() @ origin)
            if not success:
                raise RuntimeError(f"No evaluated surface on {obj.name}")
            destination = obj.matrix_world @ point
            delta = destination - origin
            distance = delta.length
            direction = delta.normalized() if distance > 1e-6 else outward
            target_normal = (obj.matrix_world.to_3x3().inverted().transposed() @ normal).normalized()
            orientation = min(1, math.sqrt(max(0, outward.dot(direction)) * abs(target_normal.dot(direction))))
            candidates.append((max(0, 1 - distance / 1.2) * orientation, Candidate(obj.name, distance, orientation)))
        candidate = max(candidates, key=lambda value: value[0])[1]
        result = step(state, candidate, 1 / fps, 0.12 + vertex.index * 0.008)
        pressure = reading(result.charge_after, candidate.orientation)
        sources.append((tuple(origin), pressure))
        records.append({"frame": frame, "vertex": vertex.index, "origin": list(origin), **asdict(candidate), **asdict(result),
                        "engine_pressure": asdict(pressure), "alignment_mapping": "surface orientation"})
    for index, point in enumerate(base):
        world = lens.matrix_world @ point
        radius = math.hypot(point.x / rx, point.y / ry)
        target = target_deflection(tuple(world), radius, sources)
        heights[index] = respond(heights[index], target, 1 / fps)
    if (frame - 1) % 3 == 0:
        samples[frame] = list(heights)

for frame, values in samples.items():
    key = lens.shape_key_add(name=f"Pressure flex - frame {frame:03}")
    for index, point in enumerate(key.data):
        point.co = base[index]
        point.co.z += values[index]
    for at, value in ((frame - 3, 0), (frame, 1), (frame + 3, 0)):
        if frame == 361 and at > frame:
            continue
        key.value = value
        key.keyframe_insert(data_path="value", frame=at)
action = mesh.shape_keys.animation_data.action
for layer in action.layers:
    for strip in layer.strips:
        for bag in strip.channelbags:
            for curve in bag.fcurves:
                if curve.data_path.startswith('key_blocks["Pressure flex'):
                    for key in curve.keyframe_points:
                        key.interpolation = "LINEAR"

scene.frame_start = 1
scene.frame_end = 361
center = min(range(len(base)), key=lambda index: math.hypot(base[index].x, base[index].y))
edge = [index for index, point in enumerate(base) if math.hypot(point.x / rx, point.y / ry) > 0.9999]
max_edge = max(abs(values[index]) for values in samples.values() for index in edge)
max_deflection = max(abs(value) for values in samples.values() for value in values)
if max_edge > 1e-8 or max_deflection < 0.1:
    raise RuntimeError("Membrane did not visibly flex while preserving its rim.")
max_bake_error = 0.0
for frame in (1, 61, 121, 181, 241, 301, 361):
    scene.frame_set(frame)
    active = [key for key in mesh.shape_keys.key_blocks if key.name.startswith("Pressure flex")]
    if abs(sum(key.value for key in active) - 1) > 1e-6:
        raise RuntimeError("Baked flex weights do not preserve their selected sample.")
    actual = sum((key.data[center].co.z - base[center].z) * key.value for key in active)
    max_bake_error = max(max_bake_error, abs(actual - samples[frame][center]))
if max_bake_error > 1e-6:
    raise RuntimeError("Baked membrane differs from the calculated deflection.")
thin = lens.modifiers.new("Study - thin membrane interface", "SOLIDIFY")
thin.thickness = 0.006
thin.offset = 0
scene.frame_set(361)
if lens.parent:
    raise RuntimeError("Membrane acquired an assembly parent.")
bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / "study.blend"), compress=True)
with (OUTPUT / "pressure-ledger.json").open("x", encoding="utf-8") as stream:
    json.dump({"initial_state": "Explicit zero state at frame 0; fresh corrected-geometry study, not a resumed browser branch",
               "records": records}, stream, separators=(",", ":"))
report = {
    "source": str(SOURCE), "frames": [1, 361], "fps": fps,
    "authority": "Engine pressure primitives with declared study inputs; membrane deformation is presentation only",
    "pressure": "calculate_slit_dynamics(A=surface orientation, E=0, coupling=0, sensitivity=0), calculate_pressure(Q=calculated post-step charge)",
    "disabled_inputs": "No environmental intake or resonance in this bounded study; no upper-sphere charge is assigned",
    "mapping": "Signed source-to-membrane vertical direction; distance policy; local smooth kernel; fixed rim; bounded 0.25-second visual relaxation",
    "gravity": "No Newtonian gravity or Threshold membrane-force law is claimed",
    "geometry_history": "Fresh sequential charge on corrected scene; existing browser and Python histories untouched",
    "sampled_shape_keys": len(samples), "shape_sampling_frames": 3, "interpolation": "LINEAR",
    "max_deflection": max_deflection, "max_rim_displacement": max_edge,
    "max_sampled_center_bake_error": max_bake_error,
    "thin_interface": "0.006 scene-unit Solidify, centered on the preserved deforming surface; presentation geometry only",
    "center_deflection": {str(frame): samples[frame][center] for frame in (1, 61, 121, 181, 241, 301, 361)},
    "source_count": 6,
}
with (OUTPUT / "verification.json").open("x", encoding="utf-8") as stream:
    json.dump(report, stream, indent=2)
scene.render.resolution_x = 420
scene.render.resolution_y = 540
scene.cycles.samples = 16
for frame in range(1, 362, 6):
    scene.frame_set(frame)
    scene.render.filepath = str(OUTPUT / f"frame-{frame:03}.png")
    bpy.ops.render.render(write_still=True)
print("PRESSURE_MEMBRANE_COMPLETE", json.dumps(report), flush=True)

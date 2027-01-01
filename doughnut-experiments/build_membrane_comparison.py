"""Controlled visibility and pressure-response comparisons; never overwrite history."""

import argparse
import hashlib
import json
import math
from pathlib import Path
import sys
import struct

import bpy
from bpy_extras.object_utils import world_to_camera_view

ROOT = Path(r"C:\Threshold")
EXPERIMENT = ROOT / "doughnut-experiments"
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(EXPERIMENT))
from build_material_studies import immutable_animation, original_meshes, render_view
from membrane_pressure import reading, respond, target_deflection

SOURCE = EXPERIMENT / "material-studies" / "05-pressure-membrane"
OUTPUT = EXPERIMENT / "material-studies" / "06-readable-membrane"
FRAME = 146
VERTEX = 5
POSE = ((10, -16, 8), (0, 0, 0), 12.3, (420, 540))

parser = argparse.ArgumentParser()
phase = parser.add_mutually_exclusive_group()
phase.add_argument("--finish", action="store_true")
phase.add_argument("--retune", action="store_true")
phase.add_argument("--verify", action="store_true")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])

if args.verify:
    def snapshot():
        shapes = {}
        for obj in bpy.data.objects:
            if obj.type != "MESH" or not obj.data.shape_keys:
                continue
            shapes[obj.name] = {}
            for key in obj.data.shape_keys.key_blocks:
                digest = hashlib.sha256()
                for point in key.data:
                    digest.update(struct.pack("<3f", *point.co))
                shapes[obj.name][key.name] = digest.hexdigest()
        return {
            "meshes": original_meshes(), "animation": immutable_animation(), "shapes": shapes,
            "parents": {obj.name: obj.parent.name if obj.parent else None for obj in bpy.data.objects if obj.type != "CAMERA"},
            "lights": {obj.name: [obj.data.energy, list(obj.data.color), obj.hide_render]
                       for obj in bpy.data.objects if obj.type == "LIGHT"},
        }

    bpy.ops.wm.open_mainfile(filepath=str(SOURCE / "study.blend"))
    original = snapshot()
    bpy.ops.wm.open_mainfile(filepath=str(OUTPUT / "clear-study-v2.blend"))
    if original != snapshot():
        raise RuntimeError("Retuned recorded-history scene altered original geometry, keys, animation, parents or lights.")
    text = (OUTPUT / "comparison-data.js").read_text(encoding="utf-8")
    data = json.loads(text.removeprefix("globalThis.membraneComparisonData=").rstrip(";\n"))
    lens = bpy.data.objects["Parachute Fabric Platform"]
    keys = lens.data.shape_keys.key_blocks
    base = keys[0]
    center = min(range(len(base.data)), key=lambda index: math.hypot(base.data[index].co.x, base.data[index].co.y))
    worst = 0.0
    for record in data["actual"]:
        bpy.context.scene.frame_set(record["frame"])
        measured = sum((key.data[center].co.z - base.data[center].co.z) * key.value
                       for key in keys if key.name.startswith("Pressure flex"))
        worst = max(worst, abs(record["deflection"] - measured))
        if abs(measured - record["section"][len(record["section"]) // 2]["deflection"]) > 1e-9:
            raise RuntimeError("Cross-section and measured center disagree.")
    if worst > 1e-9:
        raise RuntimeError("Published readings differ from saved recorded-history geometry.")
    bpy.ops.wm.open_mainfile(filepath=str(OUTPUT / "controlled-probe.blend"))
    lens = bpy.data.objects["Parachute Fabric Platform"]
    probe = lens.data.shape_keys.key_blocks["Controlled pressure-state probe"]
    basis = lens.data.shape_keys.key_blocks[0]
    saved_center = probe.data[center].co.z - basis.data[center].co.z
    if abs(saved_center - data["cases"][2]["deflection"]) > 1e-6:
        raise RuntimeError("Saved held-state probe differs from published deflection.")
    report = {
        "original_mesh_coordinates_shape_keys_curves_parents_and_lights_preserved": True,
        "actual_samples_checked": len(data["actual"]), "maximum_center_readout_error": worst,
        "saved_probe_center_error": abs(saved_center - data["cases"][2]["deflection"]),
        "source_ledger_sha256": hashlib.sha256((SOURCE / "pressure-ledger.json").read_bytes()).hexdigest(),
    }
    with (OUTPUT / "invariants.json").open("x", encoding="utf-8") as stream:
        json.dump(report, stream, indent=2)
    print("MEMBRANE_INVARIANTS_VERIFIED", json.dumps(report), flush=True)
    raise SystemExit(0)

if not args.finish and not args.retune:
    if OUTPUT.exists():
        raise RuntimeError("Refusing to overwrite a membrane comparison.")
    OUTPUT.mkdir()
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE / "study.blend"))
else:
    if (OUTPUT / "comparison-data.js").exists():
        raise RuntimeError("Comparison already completed.")
    bpy.ops.wm.open_mainfile(filepath=str(OUTPUT / ("clear-study.blend" if args.retune else "clear-study-v2.blend")))

scene = bpy.context.scene
lens = bpy.data.objects["Parachute Fabric Platform"]
scene.cycles.samples = 24
scene.cycles.seed = 17
scene.cycles.use_animated_seed = False
keys = lens.data.shape_keys.key_blocks
base = [point.co.copy() for point in keys[0].data]
flex = [key for key in keys if key.name.startswith("Pressure flex")]
center = min(range(len(base)), key=lambda index: math.hypot(base[index].x, base[index].y))


def draw(path):
    return render_view(scene, path, *POSE)


def deflections():
    return [
        sum((key.data[index].co.z - point.z) * key.value for key in flex)
        for index, point in enumerate(base)
    ]


def cross_section(values):
    return [
        {"x": (lens.matrix_world @ base[index]).x, "deflection": values[index]}
        for index in sorted(
            [index for index, point in enumerate(base) if abs(point.y) < 1e-5],
            key=lambda index: base[index].x,
        )
    ]


if args.retune:
    if (OUTPUT / "clear-study-v2.blend").exists():
        raise RuntimeError("Retuned study already exists.")
    scene.frame_set(FRAME)
    shader = lens.active_material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["IOR"].default_value = 1.05
    shader.inputs["Thin Film IOR"].default_value = 1.05
    shader.inputs["Specular IOR Level"].default_value = 0.08
    shader.inputs["Coat Weight"].default_value = 0
    draw(OUTPUT / "reflection-after-v2.png")
    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / "clear-study-v2.blend"), compress=True)
    print("VISIBILITY_RETUNE_COMPLETE", OUTPUT, flush=True)
    raise SystemExit(0)

if not args.finish:
    scene.frame_set(FRAME)
    draw(OUTPUT / "reflection-before.png")
    material = lens.active_material.copy()
    material.name = "Study - clearer pressure membrane"
    lens.data.materials.clear()
    lens.data.materials.append(material)
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (0.94, 0.97, 0.99, 1)
    shader.inputs["Transmission Weight"].default_value = 1
    shader.inputs["IOR"].default_value = 1.12
    shader.inputs["Roughness"].default_value = 0.045
    shader.inputs["Specular IOR Level"].default_value = 0.12
    shader.inputs["Coat Weight"].default_value = 0.01
    shader.inputs["Coat Roughness"].default_value = 0.08
    shader.inputs["Thin Film IOR"].default_value = 1.22
    shader.inputs["Thin Film Thickness"].default_value = 450
    draw(OUTPUT / "reflection-after.png")
    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / "clear-study.blend"), compress=True)
    rim = sorted(
        [point for point in base if math.hypot(point.x / 3, point.y / 3) > 0.9999],
        key=lambda point: math.atan2(point.y, point.x),
    )
    width, height = POSE[3]
    polygon = []
    for point in rim:
        projected = world_to_camera_view(scene, scene.camera, lens.matrix_world @ point)
        polygon.append([projected.x * width, (1 - projected.y) * height])
    with (OUTPUT / "visibility-mask.json").open("x", encoding="utf-8") as stream:
        json.dump({"size": list(POSE[3]), "polygon": polygon, "frame": FRAME,
                   "camera": [list(row) for row in scene.camera.matrix_world]}, stream)
    print("VISIBILITY_PILOT_COMPLETE", OUTPUT, flush=True)
    raise SystemExit(0)

with (SOURCE / "pressure-ledger.json").open(encoding="utf-8") as stream:
    records = json.load(stream)["records"]
if len(records) != 361 * 6:
    raise RuntimeError("Source pressure history is incomplete.")
frames = [1, 61, 101, 116, 122, 128, 134, 140, 145, 146, 147, 152, 154, 158,
          164, 170, 176, 177, 182, 194, 218, 220, 222, 241, 301, 349, 350, 361]
telemetry = []
for frame in frames:
    scene.frame_set(frame)
    rows = records[(frame - 1) * 6:frame * 6]
    selected = rows[VERTEX]
    added = deflections()
    filename = f"frame-{frame:03}.png"
    draw(OUTPUT / filename)
    telemetry.append({
        "frame": frame, "vertex": VERTEX, "image": filename, "charge": selected["charge_after"],
        "pressure": selected["engine_pressure"]["total_pressure"],
        "mean_pressure": sum(row["engine_pressure"]["total_pressure"] for row in rows) / 6,
        "released": selected["released"], "phase": selected["phase"],
        "deflection": added[center], "max_deflection": max(abs(value) for value in added),
        "section": cross_section(added),
        "scope": "Study 05 recorded history; measured baked flex at this frame",
    })

scene.frame_set(FRAME - 1)
prior = deflections()
scene.frame_set(FRAME)
rows = records[(FRAME - 1) * 6:FRAME * 6]
if rows[VERTEX]["released"] <= 0:
    raise RuntimeError("Chosen frame has no recorded discharge.")


def sources(before=False, zero=False):
    return [
        (row["origin"], reading(0 if zero else row["charge_before" if before else "charge_after"], row["orientation"]))
        for row in rows
    ]


def targets(source):
    return [
        target_deflection(tuple(lens.matrix_world @ point), math.hypot(point.x / 3, point.y / 3), source)
        for point in base
    ]


before_sources, after_sources = sources(before=True), sources()
after_target = targets(after_sources)
# The before probe uses the actual preceding deflection; geometry is held at 146.
before_height = list(prior)
after_height = list(prior)
trace = []
for tick in range(25):
    trace.append({"seconds": tick / 24, "deflection": after_height[center]})
    if tick < 24:
        after_height = [respond(value, target, 1 / 24) for value, target in zip(after_height, after_target)]
off_height = list(after_height)
off_trace = []
for tick in range(25):
    off_trace.append({"seconds": tick / 24, "deflection": off_height[center]})
    if tick < 24:
        off_height = [respond(value, 0, 1 / 24) for value in off_height]
if off_trace[0]["deflection"] != trace[-1]["deflection"] or abs(off_trace[-1]["deflection"]) >= abs(off_trace[0]["deflection"]) * 0.02:
    raise RuntimeError("Zero-pressure relaxation did not carry and release the preceding deflection.")

action = lens.data.shape_keys.animation_data.action
for layer in action.layers:
    for strip in layer.strips:
        for bag in strip.channelbags:
            for curve in bag.fcurves:
                if curve.data_path.startswith('key_blocks["Pressure flex'):
                    curve.mute = True
for key in flex:
    key.value = 0
probe = lens.shape_key_add(name="Controlled pressure-state probe")
probe.value = 1
cases = []
for name, label, values, source, charge, elapsed in (
    ("zero", "Zero-pressure control", [0.0] * len(base), sources(zero=True), 0, 0),
    ("before", "Accumulated / pre-release", before_height, before_sources, rows[VERTEX]["charge_before"], 0),
    ("after", "Post-release pressure held for 1 second", after_height, after_sources, rows[VERTEX]["charge_after"], 1),
):
    for index, point in enumerate(probe.data):
        point.co = base[index]
        point.co.z += values[index]
    bpy.context.view_layer.update()
    filename = f"case-{name}.png"
    draw(OUTPUT / filename)
    cases.append({
        "id": name, "label": label, "frame": FRAME, "vertex": VERTEX, "image": filename,
        "charge": charge, "pressure": source[VERTEX][1].total_pressure,
        "mean_pressure": sum(pressure.total_pressure for origin, pressure in source) / 6,
        "deflection": values[center], "max_deflection": max(abs(value) for value in values),
        "elapsed": elapsed, "scope": "Controlled state probe; pose and source origins frozen at frame 146",
        "section": cross_section(values),
    })

for name, location in (("through-top", (8, -12, 11)), ("through-bottom", (8, -12, -10))):
    render_view(scene, OUTPUT / f"{name}.png", location, (0, 0, 0), 12.3, (420, 540))
bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / "controlled-probe.blend"), compress=True)
data = {
    "fps": 24, "sample_rate": 4, "source_frame": FRAME, "vertex": VERTEX,
    "actual": telemetry, "cases": cases, "post_release_trace": trace, "pressure_off_trace": off_trace,
    "discharge": {"frame": FRAME, "vertex": VERTEX, "released": rows[VERTEX]["released"],
                  "charge_before": rows[VERTEX]["charge_before"], "charge_after": rows[VERTEX]["charge_after"]},
}
with (OUTPUT / "comparison-data.js").open("x", encoding="utf-8") as stream:
    stream.write("globalThis.membraneComparisonData=")
    json.dump(data, stream, separators=(",", ":"))
    stream.write(";\n")
with (OUTPUT / "verification.json").open("x", encoding="utf-8") as stream:
    json.dump({
        "source": str(SOURCE), "source_history_modified": False, "camera_lights_fixed_across_cases": True,
        "discharge": data["discharge"], "cases": cases,
        "pressure_off_initial": off_trace[0], "pressure_off_final": off_trace[-1],
        "held_state_is_probe_not_future_history": True,
        "actual_deflection": "Measured from existing baked shape keys, not replaced by a new pressure prediction",
        "refraction": "Principled transmission 1, IOR 1.05; coat removed and reduced specular, no Alpha shortcut",
    }, stream, indent=2)
print("READABLE_MEMBRANE_COMPLETE", json.dumps(data["discharge"]), flush=True)

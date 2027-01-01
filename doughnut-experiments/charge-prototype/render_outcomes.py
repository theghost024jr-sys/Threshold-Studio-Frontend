import bpy
import json
import math
import os
import runpy
import sys
from mathutils import Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)
from preview_setup import setup_preview
OUTCOMES = os.path.join(ROOT, "three-outcomes")
rotation = runpy.run_path(os.path.join(ROOT, "ring_z_rotation.py"))
SAMPLES = {
    "blocked": [1, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 720],
    "partial": list(range(655, 712, 2)),
    "complete": list(range(166, 189)),
}
VERTICES = {"blocked": 3, "partial": 3, "complete": 3}
summary = {}
for scenario, samples in SAMPLES.items():
    folder = os.path.join(OUTCOMES, scenario)
    with open(os.path.join(folder, "charge-ledger.json"), encoding="utf-8") as stream:
        data = json.load(stream)
    records = data["records"]
    bpy.ops.wm.open_mainfile(filepath=os.path.join(folder, "study.blend"))
    scene = bpy.context.scene
    frame_before = scene.frame_current
    lower = {name: bpy.data.objects[name].matrix_world.copy() for name in ("Hex Study - Faceted Core", "Hex Study - Inner Frame", "Hex Study - Middle Frame", "Hex Study - Outer Frame")}
    rotation["add_ring_z"](scene)
    for name, matrix in lower.items():
        assert max(abs(x-y) for ra, rb in zip(matrix, bpy.data.objects[name].matrix_world) for x, y in zip(ra, rb)) < .00001
    saved = os.path.join(folder, "study-z.blend")
    if os.path.exists(saved):
        raise RuntimeError("Refusing to overwrite a study with Z rotations.")
    bpy.ops.wm.save_as_mainfile(filepath=saved, copy=True, check_existing=False)
    assert data["counts"]["discharge"] == (26 if scenario == "complete" else 0)
    vertex = VERTICES[scenario]
    selected = [records[(frame-1)*6 + vertex] for frame in samples]
    if scenario == "blocked":
        assert all(row["phase"] == "dormant" for row in records)
        assert records[-6 + vertex]["charge_after"] == 1
    elif scenario == "partial":
        assert max(row["development"] for row in selected) > .9
        assert min(row["development"] for row in selected[-5:]) < .05
        assert any(row["visual_phase"] == "withdrawing" for row in selected)
    else:
        event = next(row for row in selected if row["phase"] == "discharge")
        assert event["frame"] == 176 and event["released"] > .6
        next_row = records[event["frame"]*6 + vertex]
        assert next_row["charge_after"] < .4
    # Check saved visual endpoints and tip emission against the ledger.
    for frame in range(1, 721):
        scene.frame_set(frame)
        for row in records[(frame-1)*6:frame*6]:
            obj = bpy.data.objects[f"Calculated charge - vertex {row['vertex']}"]
            points = obj.data.splines[0].points
            assert (Vector(points[0].co[:3]) - Vector(row["origin"])).length < .00001
            destination_gap = (Vector(points[-1].co[:3]) - Vector(row["destination"])).length
            assert destination_gap < .00001 if row["phase"] == "discharge" else destination_gap > .00001
            expected = .08 + 1.3 * row["charge_after"] ** 2
            actual = bpy.data.materials[f"Charge contour {row['vertex']}"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value
            assert abs(actual - expected) < .00001

    setup_preview(scene, 5.7 if scenario == "partial" else 3.5)
    preview_folder = os.path.join(folder, "preview-frames")
    os.makedirs(preview_folder, exist_ok=True)
    for frame in samples:
        path = os.path.join(preview_folder, f"{frame:03d}.png")
        if os.path.exists(path):
            raise RuntimeError("Refusing to overwrite preview frames.")
        scene.frame_set(frame)
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
    summary[scenario] = {
        "frames": samples,
        "vertex": vertex,
        "readings": selected,
        "counts": data["counts"],
        "condition": scene["condition_change"],
    }
    print("VERIFIED_AND_RENDERED", scenario)
with open(os.path.join(OUTCOMES, "moving-evidence.json"), "x", encoding="utf-8") as stream:
    json.dump(summary, stream, indent=2)

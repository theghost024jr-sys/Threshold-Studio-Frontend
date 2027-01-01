"""Independent geometry counterfactuals using the unchanged charge model."""

import bpy
import json
import os
import runpy
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SCENARIO = sys.argv[sys.argv.index("--") + 1]
if SCENARIO not in ("blocked", "partial", "complete"):
    raise ValueError("Choose blocked, partial or complete.")
OUTPUT = os.path.join(ROOT, "three-outcomes", SCENARIO)
os.makedirs(OUTPUT, exist_ok=True)
FINAL = os.path.join(OUTPUT, "study.blend")
if os.path.exists(FINAL) or os.path.exists(os.path.join(OUTPUT, "diamond-charge.blend")):
    raise RuntimeError("Refusing to overwrite a previous study.")
frames = [bpy.data.objects[name] for name in ("Hex Study - Inner Frame", "Hex Study - Middle Frame", "Hex Study - Outer Frame")]
if SCENARIO == "blocked":
    for obj in frames:
        obj.location.z += 5
elif SCENARIO == "partial":
    for obj in frames:
        obj.scale *= 1.5
bpy.context.scene["condition_change"] = {
    "blocked": "All three frames translated 5 local Z units; no changes to charge rules.",
    "partial": "All three frames scaled 1.5 around their own centers; no changes to charge rules.",
    "complete": "Original frame geometry and animation; no changes to charge rules.",
}[SCENARIO]
sys.argv = [sys.argv[0], "--", "--output-dir", OUTPUT]
result = runpy.run_path(os.path.join(ROOT, "build_prototype.py"), run_name="__main__")
scene = bpy.context.scene
records = result["records"]
objects = result["objects"]
core = result["CORE"]

from charge_tips import add_charge_tips
add_charge_tips(scene, core, records)
bpy.ops.wm.save_as_mainfile(filepath=FINAL, copy=True, check_existing=False)
print("OUTCOME_STUDY", SCENARIO, result["counts"], FINAL)

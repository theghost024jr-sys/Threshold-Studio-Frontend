"""Extend original motion and calculate three cycles without resetting charge."""

import bpy
import os
import runpy
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)
from charge_tips import add_charge_tips
from extend_motion import extend_original_motion

OUTPUT = os.path.join(ROOT, "continuous")
os.makedirs(OUTPUT, exist_ok=True)
FINAL = os.path.join(OUTPUT, "continuous-charge.blend")
SOURCE = os.path.join(OUTPUT, "animation-source.blend")
if os.path.exists(FINAL) or os.path.exists(SOURCE):
    raise RuntimeError("Refusing to overwrite continuous-study files.")
scene = bpy.context.scene
if (scene.frame_start, scene.frame_end) != (1, 720):
    raise RuntimeError("Expected the preserved 720-frame scene.")
extend_original_motion(scene, 2160)
bpy.ops.wm.save_as_mainfile(filepath=SOURCE, copy=True, check_existing=False)
sys.argv = [sys.argv[0], "--", "--output-dir", OUTPUT]
result = runpy.run_path(os.path.join(ROOT, "build_prototype.py"), run_name="__main__")
add_charge_tips(scene, result["CORE"], result["records"])
bpy.ops.wm.save_as_mainfile(filepath=FINAL, copy=True, check_existing=False)
print("CONTINUOUS_STUDY", FINAL, "frames", scene.frame_end, "counts", result["counts"])

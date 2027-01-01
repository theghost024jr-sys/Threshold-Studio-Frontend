"""Continue from a checkpoint using the unbaked animation-source scene."""

import argparse
import bpy
import json
import os
import runpy
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)
from charge_tips import add_charge_tips
from extend_motion import extend_original_motion

parser = argparse.ArgumentParser()
parser.add_argument("--state-in", required=True)
parser.add_argument("--output-dir", required=True)
parser.add_argument("--frames", type=int, default=720)
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
if args.frames < 1:
    raise ValueError("A continuation needs at least one frame.")
if bpy.data.collections.get("Calculated vertex charge"):
    raise ValueError("Load animation-source.blend, not a previously baked charge scene.")
with open(args.state_in, encoding="utf-8") as stream:
    data = json.load(stream)
if type(data["last_frame"]) is not int:
    raise ValueError("Checkpoint frame must be an integer.")
scene = bpy.context.scene
scene.frame_start = data["last_frame"] + 1
extend_original_motion(scene, data["last_frame"] + args.frames)
scene.frame_set(scene.frame_start)
output = os.path.abspath(args.output_dir)
os.makedirs(output, exist_ok=True)
final = os.path.join(output, "continuation.blend")
if os.path.exists(final):
    raise RuntimeError("Refusing to overwrite a continuation.")
sys.argv = [sys.argv[0], "--", "--state-in", args.state_in, "--output-dir", output]
result = runpy.run_path(os.path.join(ROOT, "build_prototype.py"), run_name="__main__")
add_charge_tips(scene, result["CORE"], result["records"])
bpy.ops.wm.save_as_mainfile(filepath=final, copy=True, check_existing=False)
print("CONTINUED_STATE", scene.frame_start, scene.frame_end, final)

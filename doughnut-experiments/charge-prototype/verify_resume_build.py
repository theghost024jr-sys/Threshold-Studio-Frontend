"""Recalculate actual animated geometry after loading a checkpoint."""

import bpy
import json
import os
import runpy
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
OUTPUT = os.path.join(ROOT, "continuous")
bpy.ops.wm.open_mainfile(filepath=os.path.join(OUTPUT, "animation-source.blend"))
scene = bpy.context.scene
scene.frame_start = 721
scene.frame_end = 800
scene.frame_set(721)
sys.argv = [
    sys.argv[0], "--", "--state-in", os.path.join(OUTPUT, "checkpoint-000720.json"),
    "--output-dir", os.path.join(OUTPUT, "resume-721"),
]
resumed = runpy.run_path(os.path.join(ROOT, "build_prototype.py"), run_name="__main__")
with open(os.path.join(OUTPUT, "charge-ledger.json"), encoding="utf-8") as stream:
    original = json.load(stream)
assert resumed["records"] == original["records"][720*6:800*6]
assert len(resumed["records"]) == 80*6
print("VERIFIED_ACTUAL_RESUME: all 480 recalculated vertex/frame records match the uninterrupted build exactly.")

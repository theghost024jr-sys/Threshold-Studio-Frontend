import bpy
import json
import os
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)
from preview_setup import setup_preview

OUTPUT = os.path.join(ROOT, "continuous")
bpy.ops.wm.open_mainfile(filepath=os.path.join(OUTPUT, "continuous-charge.blend"))
scene = bpy.context.scene
setup_preview(scene, 3.5)
frames = [708, 712, 716, 719, 720, 721, 722, 724, 728, 736, 748, 760, 768, 770, 771, 772, 774, 780, 792, 800]
folder = os.path.join(OUTPUT, "preview-frames")
os.makedirs(folder, exist_ok=True)
for frame in frames:
    path = os.path.join(folder, f"{frame:04d}.png")
    if os.path.exists(path):
        raise RuntimeError("Refusing to overwrite a continuity preview.")
    scene.frame_set(frame)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
with open(os.path.join(OUTPUT, "preview-frames.json"), "x", encoding="utf-8") as stream:
    json.dump(frames, stream)
print("RENDERED_CONTINUITY_CLIP", frames)

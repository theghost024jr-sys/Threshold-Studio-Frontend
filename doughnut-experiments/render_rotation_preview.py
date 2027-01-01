"""Render a separate saved study sequentially; never alter the live scene."""

from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(r"C:\Threshold\doughnut-experiments")
OUTPUT = ROOT / "rotation-corrected-preview.webp"
FRAMES = ROOT / "rotation-preview-frames"
if OUTPUT.exists() or FRAMES.exists():
    raise RuntimeError("Refusing to overwrite a rotation preview.")
FRAMES.mkdir()
scene = bpy.context.scene
camera_data = bpy.data.cameras.new("Rotation verification camera")
camera = bpy.data.objects.new("Rotation verification camera", camera_data)
scene.collection.objects.link(camera)
camera.location = (10, -16, 8)
camera.rotation_euler = (Vector((0, 0, 0)) - camera.location).to_track_quat("-Z", "Y").to_euler()
camera_data.type = "ORTHO"
camera_data.ortho_scale = 13.7
scene.camera = camera
scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 420
scene.render.resolution_y = 520
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.film_transparent = False
for frame in range(1, 242, 6):
    scene.frame_set(frame)
    path = FRAMES / f"frame-{frame:04}.png"
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
print(f"ROTATION_FRAMES {FRAMES}: 41 sampled frames, frames 1-241; encode externally at 4 fps")

import bpy
import os
from mathutils import Vector

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "three-outcomes", "partial")
bpy.ops.wm.open_mainfile(filepath=os.path.join(ROOT, "study-z.blend"))
scene = bpy.context.scene
for obj in bpy.data.collections["Calculated vertex charge"].objects:
    obj.hide_render = obj.name != "Calculated charge - vertex 3"
camera_data = bpy.data.cameras.new("Withdrawal detail preview")
camera = bpy.data.objects.new(camera_data.name, camera_data)
scene.collection.objects.link(camera)
camera.location = (7, -12, -8)
camera.rotation_euler = (Vector((0, 0, -2.35)) - camera.location).to_track_quat("-Z", "Y").to_euler()
camera_data.type = "ORTHO"
camera_data.ortho_scale = 4.8
scene.camera = camera
for name, loc, power in [("key", (4,-7,-4), 900), ("fill", (-5,-3,-1), 500), ("rim", (2,5,-2), 700)]:
    data = bpy.data.lights.new("Detail " + name, "AREA")
    data.energy = power
    data.size = 7
    obj = bpy.data.objects.new(data.name, data)
    scene.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = (Vector((0,0,-2.35)) - obj.location).to_track_quat("-Z", "Y").to_euler()
scene.render.engine = "BLENDER_EEVEE"
scene.eevee.taa_render_samples = 8
scene.render.resolution_x = 480
scene.render.resolution_y = 480
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
folder = os.path.join(ROOT, "focused-frames")
os.makedirs(folder, exist_ok=True)
for frame in range(655, 712, 3):
    path = os.path.join(folder, f"{frame:03d}.png")
    if os.path.exists(path):
        raise RuntimeError("Refusing to overwrite a focused preview.")
    scene.frame_set(frame)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
print("FOCUSED_WITHDRAWAL_RENDERED")

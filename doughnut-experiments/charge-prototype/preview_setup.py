import bpy
from mathutils import Vector


def setup_preview(scene, scale):
    camera_data = bpy.data.cameras.new("Temporary charge preview")
    camera = bpy.data.objects.new(camera_data.name, camera_data)
    scene.collection.objects.link(camera)
    camera.location = (7, -12, .6)
    camera.rotation_euler = (Vector((0, 0, -2.35)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = scale
    scene.camera = camera
    for name, location, power, size in [("key", (4, -7, 4), 900, 8), ("fill", (-5, -3, -1), 500, 7), ("rim", (2, 5, -2), 700, 6)]:
        light = bpy.data.lights.new("Temporary " + name, "AREA")
        light.energy = power
        light.shape = "DISK"
        light.size = size
        obj = bpy.data.objects.new(light.name, light)
        scene.collection.objects.link(obj)
        obj.location = location
        obj.rotation_euler = (Vector((0, 0, -2.35)) - obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 8
    scene.render.resolution_x = 480
    scene.render.resolution_y = 480
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"

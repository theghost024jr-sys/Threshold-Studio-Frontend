import bpy
import math


RATES = {"Torus": 480, "Torus.001": -600, "Torus.002": 720}


def add_ring_z(scene):
    parent = bpy.data.objects["Upper Assembly - Z Spin"]
    for name in RATES:
        obj = bpy.data.objects[name]
        if obj.parent != parent:
            raise RuntimeError(f"{name} no longer has the expected assembly parent.")
        if bpy.data.objects.get(name + " - Continuous Z"):
            raise RuntimeError(f"{name} already has a continuous Z control.")
    frame = scene.frame_current
    created = []
    for name, period in RATES.items():
        obj = bpy.data.objects[name]
        parent_inverse = obj.matrix_parent_inverse.copy()
        pivot = bpy.data.objects.new(name + " - Continuous Z", None)
        scene.collection.objects.link(pivot)
        pivot.parent = parent
        pivot.empty_display_type = "PLAIN_AXES"
        pivot.empty_display_size = .18
        obj.parent = pivot
        obj.matrix_parent_inverse = parent_inverse
        pivot.rotation_mode = "XYZ"
        for keyframe, angle in ((1, 0), (1 + abs(period), math.copysign(2 * math.pi, period))):
            pivot.rotation_euler.z = angle
            pivot.keyframe_insert(data_path="rotation_euler", index=2, frame=keyframe)
        animation = pivot.animation_data
        for layer in animation.action.layers:
            for strip in layer.strips:
                bag = strip.channelbag(animation.action_slot)
                if bag:
                    for curve in bag.fcurves:
                        for key in curve.keyframe_points:
                            key.interpolation = "LINEAR"
                        cycles = curve.modifiers.new("CYCLES")
                        cycles.mode_before = "REPEAT_OFFSET"
                        cycles.mode_after = "REPEAT_OFFSET"
        pivot["purpose"] = "Additional independent Z rotation; original ring actions preserved."
        pivot["period_frames"] = period
        created.append(pivot)
    scene.frame_set(frame)
    return created

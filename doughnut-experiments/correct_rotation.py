"""Correct the live assembly direction without replacing existing ring animation."""

import json
import math
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(r"C:\Threshold\doughnut-experiments")
BEFORE = ROOT / "rotation-correction-before.blend"
AFTER = ROOT / "rotation-corrected.blend"
REPORT = ROOT / "rotation-verification.json"
for path in (BEFORE, AFTER, REPORT):
    if path.exists():
        raise RuntimeError(f"Refusing to overwrite {path}")


def curves(action):
    return [
        curve
        for layer in action.layers
        for strip in layer.strips
        for bag in strip.channelbags
        for curve in bag.fcurves
    ]


def action_record(action):
    return [
        {
            "path": curve.data_path,
            "axis": curve.array_index,
            "keys": [
                [list(key.co), list(key.handle_left), list(key.handle_right), key.interpolation]
                for key in curve.keyframe_points
            ],
            "modifiers": [
                [modifier.type, getattr(modifier, "mode_before", None), getattr(modifier, "mode_after", None)]
                for modifier in curve.modifiers
            ],
        }
        for curve in curves(action)
    ]


scene = bpy.context.scene
upper = bpy.data.objects["Upper Assembly - Z Spin"]
lower = bpy.data.objects["Lower Assembly - Z Spin"]
lens = bpy.data.objects["Parachute Fabric Platform"]
names = ["Torus", "Torus.001", "Torus.002", "Icosphere.001", lens.name]
pivots = [bpy.data.objects[f"{name} - Continuous Z"] for name in names[:3]]
if upper.parent or lower.parent or lens.parent:
    raise RuntimeError("Unexpected assembly or lens parent; correction requires inspection.")
for obj in [upper, lower, *pivots]:
    if obj.rotation_mode != "XYZ" or obj.constraints or abs(obj.rotation_euler.x) > 1e-6 or abs(obj.rotation_euler.y) > 1e-6:
        raise RuntimeError(f"{obj.name} is not an unconstrained Z-only control.")
    if obj in pivots and obj.parent != upper:
        raise RuntimeError(f"{obj.name} is not parented to the upper assembly.")

action = lower.animation_data.action
rotation = [curve for curve in curves(action) if curve.data_path == "rotation_euler" and curve.array_index == 2]
if len(rotation) != 1 or len(rotation[0].keyframe_points) != 2 or action.users != 1:
    raise RuntimeError("Unexpected lower rotation action.")
curve = rotation[0]
keys = curve.keyframe_points
if any(key.interpolation != "LINEAR" for key in keys) or keys[0].co.x != 1 or keys[1].co.x != 241:
    raise RuntimeError("Unexpected lower rotation keyframes.")
if abs(keys[0].co.y) > 1e-6 or abs(keys[1].co.y - 4 * math.pi) > 1e-5:
    raise RuntimeError("Lower rotation is not the expected positive two-turn curve.")

frame = scene.frame_current
filename = bpy.data.filepath
playing = bool(bpy.context.screen and bpy.context.screen.is_animation_playing)
if playing:
    bpy.ops.screen.animation_cancel(restore_frame=False)
bpy.ops.wm.save_as_mainfile(filepath=str(BEFORE), copy=True)
original_actions = {item.name: action_record(item) for item in bpy.data.actions}
parents = {obj.name: obj.parent.name if obj.parent else None for obj in bpy.data.objects}


def sample():
    records = []
    for current in range(1, 242):
        scene.frame_set(current)
        sphere = bpy.data.objects["Icosphere.001"]
        records.append({
            "frame": current,
            "matrices": {name: bpy.data.objects[name].matrix_world.copy() for name in names},
            "root_angles": [upper.rotation_euler.z, lower.rotation_euler.z],
            "pivot_angles": [obj.rotation_euler.z for obj in pivots],
            "pivot_axes": [(obj.matrix_world.to_3x3() @ Vector((0, 0, 1))).normalized() for obj in pivots],
            "lens_shape": [key.value for key in lens.data.shape_keys.key_blocks],
            "sphere_emission": [
                list(node.inputs["Emission Color"].default_value) + [node.inputs["Emission Strength"].default_value]
                for material in sphere.data.materials if material.use_nodes
                for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED"
            ],
        })
    return records


original = sample()
for key in keys:
    key.co.y *= -1
    key.handle_left.y *= -1
    key.handle_right.y *= -1
curve.update()
corrected = sample()
unchanged_actions = {item.name: action_record(item) for item in bpy.data.actions if item != action}
if unchanged_actions != {name: value for name, value in original_actions.items() if name != action.name}:
    raise RuntimeError("An unrelated animation curve changed.")
if parents != {obj.name: obj.parent.name if obj.parent else None for obj in bpy.data.objects}:
    raise RuntimeError("Parent hierarchy changed.")

max_preserved_error = 0.0
for before, after in zip(original, corrected):
    for name in names:
        error = max(abs(before["matrices"][name][r][c] - after["matrices"][name][r][c]) for r in range(4) for c in range(4))
        max_preserved_error = max(max_preserved_error, error)
    if before["lens_shape"] != after["lens_shape"] or before["sphere_emission"] != after["sphere_emission"]:
        raise RuntimeError("Lens animation or sphere emission changed.")
    if abs(after["root_angles"][0] - before["root_angles"][0]) > 1e-6 or abs(after["root_angles"][1] + before["root_angles"][1]) > 1e-6:
        raise RuntimeError("Counter-rotation verification failed.")
    if any((axis - Vector((0, 0, 1))).length > 1e-6 for axis in after["pivot_axes"]):
        raise RuntimeError("Ring control axis is not world Z.")
if max_preserved_error > 1e-6:
    raise RuntimeError("Upper assembly or lens world transforms changed.")

# Reversing the root must account for every lower child's world transform.
max_lower_error = 0.0
lower_children = [obj for obj in bpy.data.objects if obj.parent == lower]
for current in [1, 31, 61, 91, 121, 181, 241]:
    scene.frame_set(current)
    angle = lower.rotation_euler.z
    for obj in lower_children:
        actual = obj.matrix_world.copy()
        lower.rotation_euler.z = -angle
        bpy.context.view_layer.update()
        previous = obj.matrix_world.copy()
        lower.rotation_euler.z = angle
        bpy.context.view_layer.update()
        center = lower.matrix_world.translation
        expected = Matrix.Translation(center) @ Matrix.Rotation(2 * angle, 4, "Z") @ Matrix.Translation(-center) @ previous
        error = max(abs(actual[r][c] - expected[r][c]) for r in range(4) for c in range(4))
        max_lower_error = max(max_lower_error, error)
if max_lower_error > 2e-5:
    raise RuntimeError("Lower parent/world-transform verification failed.")

fps = scene.render.fps / scene.render.fps_base
ring_motion = []
for name in names[:3]:
    rates = []
    residual = 0.0
    for before, after in zip(corrected, corrected[1:]):
        first = before["matrices"][name].to_quaternion().to_matrix()
        last = after["matrices"][name].to_quaternion().to_matrix()
        delta = last @ first.transposed()
        angle = math.atan2(delta[1][0], delta[0][0])
        expected = Matrix.Rotation(angle, 3, "Z")
        residual = max(residual, max(abs(delta[r][c] - expected[r][c]) for r in range(3) for c in range(3)))
        rates.append(math.degrees(angle) * fps)
    if residual > 2e-5:
        raise RuntimeError(f"{name} has non-Z world rotation increments.")
    ring_motion.append({
        "name": name, "actual_increment_axis": "world Z",
        "max_non_z_rotation_matrix_error": residual,
        "observed_degrees_per_second_range": [min(rates), max(rates)],
        "includes": "upper root + independent Z pivot + original NLA rotation",
    })
controls = []
for obj in [upper, lower, *pivots]:
    fc = next(item for item in curves(obj.animation_data.action) if item.data_path == "rotation_euler" and item.array_index == 2)
    first, last = fc.keyframe_points
    rate = math.degrees((last.co.y - first.co.y) / (last.co.x - first.co.x))
    controls.append({
        "name": obj.name, "axis": "world Z", "parent": obj.parent.name if obj.parent else None,
        "degrees_per_frame": rate, "degrees_per_second": rate * fps,
        "direction_viewed_from_positive_z": "counterclockwise" if rate > 0 else "clockwise",
        "frames_per_turn": 360 / abs(rate),
        "interpolation": "LINEAR", "extrapolation": "REPEAT_OFFSET",
    })
scene.frame_set(frame)
bpy.ops.wm.save_as_mainfile(filepath=str(AFTER), copy=True)
if bpy.data.filepath != filename:
    raise RuntimeError("Live filename changed.")
report = {
    "live_filename_preserved": filename,
    "before": str(BEFORE), "corrected_copy": str(AFTER),
    "fps": fps, "verified_frames": [1, 241], "assembly_cycle_seconds": 240 / fps,
    "controls": controls, "only_changed_action": action.name,
    "actual_ring_motion": ring_motion,
    "unchanged_action_count": len(unchanged_actions),
    "upper_and_lens_max_world_error": max_preserved_error,
    "lower_parent_max_world_error": max_lower_error,
    "sphere_emission_and_lens_shape_unchanged": True,
    "charge_history_files_changed": False,
    "browser_history": "Existing exported geometry and charge runs remain pre-correction records; not overwritten.",
    "parent_effect": "Ring control world angle = upper-root angle + ring-control angle. Original mesh NLA adds its own local motion.",
}
with REPORT.open("x", encoding="utf-8") as stream:
    json.dump(report, stream, indent=2)
print(json.dumps(report, indent=2))

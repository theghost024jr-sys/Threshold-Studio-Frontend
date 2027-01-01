"""Build a separate, baked Blender study and its numerical ledger."""

import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector


HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import model


OUTPUT = HERE / "ring-retention-study.blend"
LEDGER = HERE / "ring-retention-ledger.json"
if OUTPUT.exists() or LEDGER.exists():
    raise RuntimeError("Study output already exists; preserve or move it before rebuilding.")
if not bpy.data.filepath:
    raise RuntimeError("Open the explicitly selected source Blender file first.")

source_path = bpy.data.filepath
source_scene = bpy.context.scene
source_names = ("Torus", "Torus.001", "Icosphere", "Hex Study - Faceted Core")
sources = {name: bpy.data.objects[name] for name in source_names}


def material(name, color, metallic=0, emission=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = 0.3
    if emission:
        shader.inputs["Emission Color"].default_value = (*color, 1)
        shader.inputs["Emission Strength"].default_value = emission
    return mat


metal = material("Experiment - ring metal", (0.32, 0.36, 0.38), 0.85)
dark = material("Experiment - trace and diamond", (0.008, 0.009, 0.011), 0.3)
marker_mat = material("Experiment - material frame marker", (0.55, 0.28, 0.08), 0.6)
sphere_mat = material("Experiment - steady sphere", (0.55, 0.65, 0.72), emission=1.5)


def copy_mesh(scene, source, name, mat):
    obj = bpy.data.objects.new(name, source.data.copy())
    scene.collection.objects.link(obj)
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    return obj


def point_camera(camera, point):
    camera.rotation_euler = (Vector(point) - camera.location).to_track_quat("-Z", "Y").to_euler()


def make_curve(scene, name, points, thickness, mat):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 1
    curve.bevel_depth = thickness
    curve.bevel_resolution = 2
    spline = curve.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for point, position in zip(spline.points, points):
        point.co = (*position, 1)
    curve.materials.append(mat)
    obj = bpy.data.objects.new(name, curve)
    scene.collection.objects.link(obj)
    return obj


def linear_action(animated):
    animation = animated.animation_data
    if not animation or not animation.action:
        return
    for layer in animation.action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for curve in bag.fcurves:
                    for point in curve.keyframe_points:
                        point.interpolation = "LINEAR"


def visibility(obj, frame, visible):
    obj.hide_render = not visible
    obj.hide_viewport = not visible
    obj.keyframe_insert(data_path="hide_render", frame=frame)
    obj.keyframe_insert(data_path="hide_viewport", frame=frame)


def create_scene(trial):
    name = f'{trial["initial_charge"]:.2f} | {trial["retention"]} | {trial["rule"]}'
    if trial["disrupted"]:
        name += " | disruption"
    scene = bpy.data.scenes.new(name)
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.fps = round(1 / model.DT)
    scene.frame_start = 1
    scene.frame_end = len(trial["samples"])
    scene.render.resolution_x = 960
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new(name + " world")
    scene.world.color = (0.035, 0.035, 0.035)

    camera_data = bpy.data.cameras.new(name + " camera")
    camera = bpy.data.objects.new(name + " camera", camera_data)
    scene.collection.objects.link(camera)
    camera.location = (6.6, -8.5, 6.7)
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = 7.4
    point_camera(camera, (0.5, 0, 0))
    scene.camera = camera
    for location, power, size in (((1, -3, 6), 1000, 5), ((-4, 2, 4), 800, 4)):
        light_data = bpy.data.lights.new(name + " light", "AREA")
        light_data.energy = power
        light_data.shape = "DISK"
        light_data.size = size
        light = bpy.data.objects.new(name + " light", light_data)
        scene.collection.objects.link(light)
        light.location = location
        point_camera(light, (0, 0, 0))

    sphere = copy_mesh(scene, sources["Icosphere"], "Sphere - steady emission", sphere_mat)
    sphere.scale = (0.48,) * 3
    sphere.location = (0, 0, 0.45)
    diamond = copy_mesh(scene, sources["Hex Study - Faceted Core"], "Diamond - modeled charge", dark)
    diamond.location = (model.DIAMOND_X, 0, 0)
    diamond.scale = (0.8,) * 3

    for index, source_name in enumerate(("Torus", "Torus.001")):
        ring = copy_mesh(scene, sources[source_name], f"Ring {index + 1} - material", metal)
        # Source torus centerline radius is 1; keep its cross-section visibly thin.
        for vertex in ring.data.vertices:
            x, y, z = vertex.co
            radial = math.hypot(x, y)
            if radial:
                scaled = model.RING_RADII[index] + (radial - 1) * 0.28
                vertex.co.x = x / radial * scaled
                vertex.co.y = y / radial * scaled
            vertex.co.z = z * 0.28
        ring.location.z = model.RING_HEIGHTS[index]
        for sample in trial["samples"]:
            frame = sample["frame"] + 1
            if frame in (1, model.DISRUPTION_STEP + 1, model.DISRUPTION_STEP + 2, scene.frame_end):
                ring.rotation_euler.z = sample["ring_angles"][index]
                ring.keyframe_insert(data_path="rotation_euler", index=2, frame=frame)
        linear_action(ring)
        marker = copy_mesh(scene, sources["Icosphere"], f"Ring {index + 1} - frame marker", marker_mat)
        marker.parent = ring
        marker.location = (model.RING_RADII[index], 0, 0.10)
        marker.scale = (0.07,) * 3

    filament = make_curve(
        scene, "Discharge - active event only",
        [(model.DIAMOND_X - 0.4, 0, 0), (model.RING_RADII[trial["target_ring"]], 0,
                                        model.RING_HEIGHTS[trial["target_ring"]] + 0.08)],
        0.025, dark,
    )
    visibility(filament, 1, False)
    for event in trial["events"]:
        visibility(filament, event["frame"] + 1, True)
        if event["frame"] + model.CONTACT_STEPS + 1 <= scene.frame_end:
            visibility(filament, event["frame"] + model.CONTACT_STEPS + 1, False)

    by_id = {}
    for sample in trial["samples"]:
        for trace in sample["traces"]:
            by_id.setdefault(trace["id"], []).append((sample["frame"], trace))
    for trace_id, readings in by_id.items():
        ring_index = readings[0][1]["ring"]
        radius = model.RING_RADII[ring_index]
        height = model.RING_HEIGHTS[ring_index] + 0.085
        points = [
            (radius * math.cos(angle), radius * math.sin(angle), height)
            for angle in (0, 0.04, 0.08, 0.12, 0.16)
        ]
        arc = make_curve(scene, f"Trace {trace_id:03}", points, 0.045, dark)
        first_frame = readings[0][0] + 1
        if first_frame > 1:
            visibility(arc, 1, False)
            visibility(arc, first_frame - 1, False)
        visibility(arc, first_frame, True)
        previous = None
        unwrapped = 0.0
        for sample_frame, trace in readings:
            angle = trace["world_angle"]
            if previous is None:
                unwrapped = angle
            else:
                unwrapped += (angle - previous + math.pi) % (2 * math.pi) - math.pi
            previous = angle
            arc.rotation_euler.z = unwrapped
            arc.keyframe_insert(data_path="rotation_euler", index=2, frame=sample_frame + 1)
            arc.data.bevel_factor_end = trace["strength"] / 2
            arc.data.keyframe_insert(data_path="bevel_factor_end", frame=sample_frame + 1)
        last_frame = readings[-1][0] + 1
        if last_frame < scene.frame_end:
            visibility(arc, last_frame + 1, False)
        linear_action(arc)
        linear_action(arc.data)

    scene["study"] = "Hypothetical local experiment; not Engine physics"
    scene["trial"] = name
    scene["sample_frame_offset"] = 1
    scene["model_seconds_per_frame"] = model.DT
    scene["disruption_after_blender_frame"] = model.DISRUPTION_STEP + 1 if trial["disrupted"] else -1
    scene.frame_set(1)
    return scene


trials = list(model.all_trials())
scenes = [create_scene(trial) for trial in trials]
if bpy.context.window:
    bpy.context.window.scene = scenes[0]
bpy.data.scenes.remove(source_scene)
with LEDGER.open("x", encoding="utf-8") as stream:
    json.dump({
        "authority": "Hypothetical local study; not Engine law or electrical physics",
        "source": source_path,
        "geometry": "Idealized circular centerlines; copied Blender meshes are presentation",
        "trials": trials,
    }, stream, separators=(",", ":"), allow_nan=False)
bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT), compress=True)
print("STUDY_SAVED", OUTPUT, "TRIALS", len(trials), "LEDGER", LEDGER, flush=True)

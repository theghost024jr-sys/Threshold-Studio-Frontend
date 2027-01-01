"""Build separate procedural material studies from the corrected motion baseline."""

import argparse
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

ROOT = Path(r"C:\Threshold\doughnut-experiments")
SOURCE = ROOT / "rotation-corrected.blend"
OUTPUT = ROOT / "material-studies"
PROFILES = [
    {
        "slug": "01-titanium-graphite", "title": "Titanium / graphite",
        "metal": (0.42, 0.49, 0.55), "brass": (0.48, 0.29, 0.09),
        "bodies": [(0.018, 0.027, 0.034), (0.009, 0.015, 0.019), (0.035, 0.042, 0.045)],
        "diamond": (0.22, 0.27, 0.33), "roughness": 0.19,
        "membrane": (0.66, 0.82, 0.91), "film": 410, "core": (0.27, 0.46, 1.0),
        "glaze": 0.20, "lens_roughness": 0.095, "frame_bevel": 0.012, "facet_bump": 0.0015,
        "tint_shell": False, "grazing_energy": 240,
    },
    {
        "slug": "02-brass-ceramic", "title": "Aged brass / black ceramic",
        "metal": (0.36, 0.22, 0.065), "brass": (0.61, 0.39, 0.12),
        "bodies": [(0.011, 0.007, 0.016), (0.024, 0.012, 0.009), (0.045, 0.025, 0.018)],
        "diamond": (0.12, 0.14, 0.17), "roughness": 0.13,
        "membrane": (0.90, 0.72, 0.51), "film": 590, "core": (1.0, 0.40, 0.11),
        "glaze": 0.12, "lens_roughness": 0.16, "frame_bevel": 0.003, "facet_bump": 0.0004,
        "tint_shell": True, "grazing_energy": 400,
    },
    {
        "slug": "03-satin-opal", "title": "Satin alloy / opal membrane",
        "metal": (0.32, 0.40, 0.47), "brass": (0.30, 0.33, 0.39),
        "bodies": [(0.034, 0.051, 0.074), (0.012, 0.025, 0.045), (0.06, 0.075, 0.10)],
        "diamond": (0.29, 0.33, 0.39), "roughness": 0.31,
        "membrane": (0.70, 0.64, 0.93), "film": 270, "core": (0.46, 0.73, 1.0),
        "glaze": 0.07, "lens_roughness": 0.20, "frame_bevel": 0.003, "facet_bump": 0.0004,
        "tint_shell": True, "grazing_energy": 400,
    },
]


def node(material, kind):
    return material.node_tree.nodes.new(kind)


def connect(material, source, socket, target, input_name):
    material.node_tree.links.new(source.outputs[socket], target.inputs[input_name])


def principled(name, color, metallic, roughness):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    return material, shader


def noise_bump(material, shader, scale, strength, distance):
    noise = node(material, "ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = 2
    bump = node(material, "ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = distance
    connect(material, noise, "Fac", bump, "Height")
    connect(material, bump, "Normal", shader, "Normal")
    return noise


def brushed(name, color, dark=False):
    material, shader = principled(name, tuple(c * (0.28 if dark else 1) for c in color), 0.95, 0.32)
    shader.inputs["Anisotropic"].default_value = 0.68
    coordinates = node(material, "ShaderNodeTexCoord")
    center = node(material, "ShaderNodeVectorMath")
    center.operation = "SUBTRACT"
    center.inputs[1].default_value = (0.5, 0.5, 0.5)
    connect(material, coordinates, "Generated", center, 0)
    marks = node(material, "ShaderNodeTexWave")
    marks.wave_type = "RINGS"
    marks.rings_direction = "Z"
    marks.inputs["Scale"].default_value = 145
    connect(material, center, "Vector", marks, "Vector")
    bump = node(material, "ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.09
    bump.inputs["Distance"].default_value = 0.002
    connect(material, marks, "Fac", bump, "Height")
    connect(material, bump, "Normal", shader, "Normal")
    wear = node(material, "ShaderNodeTexNoise")
    wear.inputs["Scale"].default_value = 13
    mapping = node(material, "ShaderNodeMapRange")
    mapping.inputs["To Min"].default_value = 0.24
    mapping.inputs["To Max"].default_value = 0.41
    connect(material, wear, "Fac", mapping, "Value")
    connect(material, mapping, "Result", shader, "Roughness")
    return material


def immutable_animation():
    return {
        action.name: [
            [curve.data_path, curve.array_index, [[*key.co, key.interpolation] for key in curve.keyframe_points]]
            for layer in action.layers for strip in layer.strips
            for bag in strip.channelbags for curve in bag.fcurves
        ]
        for action in bpy.data.actions
    }


def original_meshes():
    return {
        obj.name: [list(vertex.co) for vertex in obj.data.vertices]
        for obj in bpy.data.objects if obj.type == "MESH"
    }


def detached_mesh(obj):
    obj.data = obj.data.copy()
    return obj.data


def membrane(name, profile):
    material, shader = principled(name, profile["membrane"], 0.0, profile["lens_roughness"])
    shader.inputs["IOR"].default_value = 1.24
    shader.inputs["Transmission Weight"].default_value = 0.82
    shader.inputs["Coat Weight"].default_value = 0.23
    shader.inputs["Coat Roughness"].default_value = 0.055
    shader.inputs["Thin Film IOR"].default_value = 1.34
    noise = noise_bump(material, shader, 8, 0.075, 0.009)
    film = node(material, "ShaderNodeMapRange")
    film.inputs["To Min"].default_value = profile["film"] - 85
    film.inputs["To Max"].default_value = profile["film"] + 85
    connect(material, noise, "Fac", film, "Value")
    connect(material, film, "Result", shader, "Thin Film Thickness")
    geometry = node(material, "ShaderNodeNewGeometry")
    face_tint = node(material, "ShaderNodeMixRGB")
    face_tint.inputs[1].default_value = (*profile["membrane"], 1)
    face_tint.inputs[2].default_value = (*tuple(c * 0.88 for c in reversed(profile["membrane"])), 1)
    connect(material, geometry, "Backfacing", face_tint, 0)
    connect(material, face_tint, "Color", shader, "Base Color")
    transparent = node(material, "ShaderNodeBsdfTransparent")
    mix = node(material, "ShaderNodeMixShader")
    mix.inputs[0].default_value = profile["glaze"]
    connect(material, transparent, "BSDF", mix, 1)
    connect(material, shader, "BSDF", mix, 2)
    connect(material, mix, "Shader", material.node_tree.nodes.get("Material Output"), "Surface")
    return material


def sphere_layers(profile):
    sphere = bpy.data.objects["Icosphere.001"]
    mesh = detached_mesh(sphere)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    shell = sphere.active_material.copy()
    shell.name = "Study - patterned translucent sphere shell"
    mesh.materials.clear()
    mesh.materials.append(shell)
    shader = shell.node_tree.nodes.get("Principled BSDF")
    shader.inputs["IOR"].default_value = 1.35
    shader.inputs["Subsurface Weight"].default_value = 0.0
    shader.inputs["Transmission Weight"].default_value = 0.3
    shader.inputs["Alpha"].default_value = 1
    shader.inputs["Coat Weight"].default_value = 0.3
    if profile["tint_shell"]:
        tint = node(shell, "ShaderNodeRGB")
        tint.outputs["Color"].default_value = (*profile["core"], 1)
        connect(shell, tint, "Color", shader, "Emission Color")
        connect(shell, tint, "Color", shader, "Base Color")
    pattern = node(shell, "ShaderNodeTexVoronoi")
    pattern.feature = "DISTANCE_TO_EDGE"
    pattern.inputs["Scale"].default_value = 21
    bump = node(shell, "ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.13
    bump.inputs["Distance"].default_value = 0.006
    connect(shell, pattern, "Distance", bump, "Height")
    connect(shell, bump, "Normal", shader, "Normal")
    transparent = node(shell, "ShaderNodeBsdfTransparent")
    mix = node(shell, "ShaderNodeMixShader")
    mix.inputs[0].default_value = 0.18
    connect(shell, transparent, "BSDF", mix, 1)
    connect(shell, shader, "BSDF", mix, 2)
    connect(shell, mix, "Shader", shell.node_tree.nodes.get("Material Output"), "Surface")

    inner = bpy.data.objects.new("Study - inner luminous core", mesh.copy())
    bpy.context.scene.collection.objects.link(inner)
    inner.parent = sphere
    inner.scale = (0.67, 0.67, 0.67)
    material, inner_shader = principled("Study - inner core emission", profile["core"], 0, 0.3)
    material.node_tree.nodes.get("Principled BSDF").inputs["Emission Color"].default_value = (*profile["core"], 1)
    strength = inner_shader.inputs["Emission Strength"]
    driver = strength.driver_add("default_value").driver
    variable = driver.variables.new()
    variable.name = "brightness"
    variable.type = "SINGLE_PROP"
    variable.targets[0].id_type = "NODETREE"
    variable.targets[0].id = shell.node_tree
    variable.targets[0].data_path = shader.inputs["Emission Strength"].path_from_id("default_value")
    driver.expression = "max(0, brightness) * 4"
    inner.data.materials.clear()
    inner.data.materials.append(material)


def dormant_paths(core):
    material, shader = principled("Study - dormant carbon filaments", (0.009, 0.006, 0.015), 0.25, 0.32)
    for obj in list(bpy.data.objects):
        if obj.name.startswith("Filament"):
            obj.hide_render = True
    for vertex in core.data.vertices:
        origin = vertex.co.copy()
        axis = origin.normalized()
        side = axis.cross(Vector((0.31, 0.77, 0.55))).normalized()
        for branch in range(3):
            curve = bpy.data.curves.new(f"Study - vertex {vertex.index} branch {branch}", "CURVE")
            curve.dimensions = "3D"
            curve.resolution_u = 8
            curve.bevel_depth = 0.0045 if branch == 0 else 0.0022
            curve.bevel_resolution = 2
            spline = curve.splines.new("BEZIER")
            spline.bezier_points.add(4)
            for index, point in enumerate(spline.bezier_points):
                t = index / 4
                start = 0 if branch == 0 else 0.08
                point.co = origin + axis * (start + t * (0.22 if branch == 0 else 0.12))
                point.co += side * (math.sin(t * 8 + vertex.index) * 0.015 * t + branch * t * 0.035)
                point.radius = 1 - 0.82 * t
                point.handle_left_type = point.handle_right_type = "AUTO"
            obj = bpy.data.objects.new(curve.name, curve)
            bpy.context.scene.collection.objects.link(obj)
            obj.parent = core
            curve.materials.append(material)


def area_light(name, location, color, energy, size, target=(0, 0, 0)):
    light = bpy.data.lights.new(name, "AREA")
    light.energy = energy
    light.color = color
    light.shape = "DISK"
    light.size = size
    obj = bpy.data.objects.new(name, light)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def build(profile):
    rings = ["Torus", "Torus.001", "Torus.002"]
    for index, name in enumerate(rings):
        obj = bpy.data.objects[name]
        mesh = detached_mesh(obj)
        color = profile["brass"] if index == 1 else profile["metal"]
        mesh.materials.clear()
        mesh.materials.append(brushed(f"Study - {name} machined exterior", color))
        mesh.materials.append(brushed(f"Study - {name} dark inner face", color, True))
        radii = [math.hypot(vertex.co.x, vertex.co.y) for vertex in mesh.vertices]
        major = (min(radii) + max(radii)) / 2
        for polygon in mesh.polygons:
            radius = sum(math.hypot(mesh.vertices[i].co.x, mesh.vertices[i].co.y) for i in polygon.vertices) / len(polygon.vertices)
            polygon.material_index = int(radius < major)
            polygon.use_smooth = True

    frame_names = ["Hex Study - Inner Frame", "Hex Study - Middle Frame", "Hex Study - Outer Frame"]
    for index, name in enumerate(frame_names):
        obj = bpy.data.objects[name]
        mesh = detached_mesh(obj)
        body, shader = principled(f"Study - {name} ceramic body", profile["bodies"][index], 0.08, 0.38 + index * 0.04)
        noise_bump(body, shader, 85, 0.1, 0.002)
        edge, shader = principled(f"Study - {name} metallic edge", profile["metal"], 0.9, 0.23)
        mesh.materials.clear()
        mesh.materials.append(body)
        mesh.materials.append(edge)
        for polygon in mesh.polygons:
            polygon.material_index = 0
            polygon.use_smooth = False
        for modifier in obj.modifiers:
            if modifier.type == "BEVEL":
                modifier.width = profile["frame_bevel"]
                modifier.segments = 1
                modifier.material = 1

    core = bpy.data.objects["Hex Study - Faceted Core"]
    mesh = detached_mesh(core)
    mesh.materials.clear()
    for index in range(8):
        color = tuple(c * (0.78 + index % 3 * 0.16) for c in profile["diamond"])
        material, shader = principled(f"Study - crystalline facet {index}", color, 0.96, profile["roughness"])
        noise = noise_bump(material, shader, 52, 0.055, profile["facet_bump"])
        mapping = node(material, "ShaderNodeMapRange")
        mapping.inputs["To Min"].default_value = profile["roughness"] * 0.65
        mapping.inputs["To Max"].default_value = profile["roughness"] * 1.5
        connect(material, noise, "Fac", mapping, "Value")
        connect(material, mapping, "Result", shader, "Roughness")
        shader.inputs["Coat Weight"].default_value = 0.17
        mesh.materials.append(material)
    for polygon in mesh.polygons:
        polygon.material_index = polygon.index % 8
        polygon.use_smooth = False
    for modifier in core.modifiers:
        if modifier.type == "BEVEL":
            modifier.width = 0.003
            modifier.segments = 1
    dormant_paths(core)

    lens = bpy.data.objects["Parachute Fabric Platform"]
    mesh = detached_mesh(lens)
    mesh.materials.clear()
    mesh.materials.append(membrane("Study - thin iridescent membrane", profile))
    for polygon in mesh.polygons:
        polygon.material_index = 0
    sphere_layers(profile)

    scene = bpy.context.scene
    for obj in bpy.data.objects:
        if obj.type == "LIGHT":
            obj.hide_render = True
    scene.world = scene.world.copy()
    scene.world.use_nodes = True
    background = scene.world.node_tree.nodes.get("Background")
    background.inputs["Color"].default_value = (0.055, 0.065, 0.08, 1)
    background.inputs["Strength"].default_value = 0.25
    area_light("Study - broad warm key", (4, -6, 7), (1, 0.86, 0.70), 1100, 5)
    area_light("Study - cool metal rim", (-5, 3, 4), (0.68, 0.81, 1), 1500, 3)
    area_light("Study - ceramic grazing light", (2, -4, -1), (0.8, 0.88, 1), profile["grazing_energy"], 2, (0, 0, -2.35))
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 8
    scene.cycles.transparent_max_bounces = 12
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    return scene


def render_view(scene, path, location, target, ortho_scale, size):
    if path.exists():
        raise RuntimeError(f"Refusing to overwrite {path}")
    camera_data = bpy.data.cameras.new(f"Study camera - {path.stem}")
    camera = bpy.data.objects.new(camera_data.name, camera_data)
    scene.collection.objects.link(camera)
    camera.location = location
    camera.rotation_euler = (Vector(target) - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = ortho_scale
    scene.camera = camera
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    return camera


def build_study(number):
    profile = PROFILES[number - 1]
    directory = OUTPUT / profile["slug"]
    if directory.exists():
        raise RuntimeError(f"Refusing to overwrite study {directory}")
    directory.mkdir(parents=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
    actions = immutable_animation()
    meshes = original_meshes()
    parents = {obj.name: obj.parent.name if obj.parent else None for obj in bpy.data.objects}
    scene = build(profile)
    scene.frame_set(91)
    if meshes != {name: [list(vertex.co) for vertex in bpy.data.objects[name].data.vertices] for name in meshes}:
        raise RuntimeError("Original base mesh coordinates changed.")
    if actions != {name: immutable_animation()[name] for name in actions}:
        raise RuntimeError("Original animation curves changed.")
    if parents != {name: bpy.data.objects[name].parent.name if bpy.data.objects[name].parent else None for name in parents}:
        raise RuntimeError("Original parent hierarchy changed.")
    for frame in (1, 61, 121, 241):
        scene.frame_set(frame)
        upper = bpy.data.objects["Upper Assembly - Z Spin"]
        lower = bpy.data.objects["Lower Assembly - Z Spin"]
        if abs(lower.rotation_euler.z + 2 * upper.rotation_euler.z) > 1e-5:
            raise RuntimeError("Counter-rotation changed.")
    scene.frame_set(91)
    camera = render_view(scene, directory / "full.png", (10, -16, 8), (0, 0, 0), 12.3, (480, 620))
    bpy.ops.wm.save_as_mainfile(filepath=str(directory / "study.blend"))
    render_view(scene, directory / "diamond.png", (3, -5, -0.8), (0, 0, -2.35), 1.9, (500, 500))
    render_view(scene, directory / "through-top.png", (8, -12, 11), (0, 0, 0), 12.3, (420, 500))
    render_view(scene, directory / "through-bottom.png", (8, -12, -10), (0, 0, 0), 12.3, (420, 500))
    report = {
        "title": profile["title"], "baseline": str(SOURCE), "frame": 91,
        "original_base_coordinates_preserved": True, "original_animation_curves_preserved": True,
        "original_parent_hierarchy_preserved": True, "counter_rotation_preserved": True,
        "presentation_only": True, "charge_model_or_history_changed": False,
        "mesh_changes": "Copied mesh shading/material slots; narrower core bevel; one-segment metallic frame bevels. Base coordinates unchanged.",
        "sphere": "Added inner child core. Emission driver reads existing shell emission strength, not scale. Cycles emission illuminates surfaces.",
        "filaments": "New non-emissive vertex-rooted branching curves. Original scheduled filaments hidden in this study only. No new discharge events.",
        "membrane": f"Existing billow retained; thin-film shader, front/back tint, local bump, {100 * (1 - profile['glaze']):.0f}% transparent shader mix.",
        "sphere_color": "Original shell color" if not profile["tint_shell"] else "Study palette tint; original brightness animation retained",
        "assets": "Procedural local materials only; no vault assets or external services.",
        "renders": ["full.png", "diamond.png", "through-top.png", "through-bottom.png"],
    }
    with (directory / "verification.json").open("x", encoding="utf-8") as stream:
        json.dump(report, stream, indent=2)
    print("MATERIAL_STUDY_COMPLETE", directory, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--studies", type=int, nargs="+", default=[1, 2, 3], choices=[1, 2, 3])
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    for number in args.studies:
        build_study(number)

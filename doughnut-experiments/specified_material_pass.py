"""Controlled material-only comparison using James's supplied Blender values."""

import json
from pathlib import Path
import sys

import bpy

ROOT = Path(r"C:\Threshold\doughnut-experiments")
sys.path.insert(0, str(ROOT))
from build_material_studies import immutable_animation, noise_bump, original_meshes, principled, render_view

OUTPUT = ROOT / "material-studies" / "04-specified-materials"
SOURCE = ROOT / "material-studies" / "03-satin-opal" / "study.blend"
if OUTPUT.exists():
    raise RuntimeError("Refusing to overwrite specified material study.")
OUTPUT.mkdir()
bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
scene = bpy.context.scene
scene.frame_set(91)
actions = immutable_animation()
meshes = original_meshes()
parents = {obj.name: obj.parent.name if obj.parent else None for obj in bpy.data.objects}


def color(hex_value):
    rgb = [int(hex_value[index:index + 2], 16) / 255 for index in (1, 3, 5)]
    return tuple(value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4 for value in rgb)


def assign(obj, materials):
    obj.data = obj.data.copy()
    obj.data.materials.clear()
    for material in materials:
        obj.data.materials.append(material)


def material(name, hex_value, metallic, roughness, **settings):
    result, shader = principled(name, color(hex_value), metallic, roughness)
    shader.inputs["Emission Strength"].default_value = 0
    for key, value in settings.items():
        shader.inputs[key.replace("_", " ")].default_value = value
    return result, shader


for name in ("Torus", "Torus.001", "Torus.002"):
    obj = bpy.data.objects[name]
    brass = name == "Torus.001"
    mat = obj.data.materials[0].copy()
    mat.name = f"Specified - {'aged brass' if brass else 'brushed titanium'} - {name}"
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color("#B58A35" if brass else "#858D98"), 1)
    shader.inputs["Metallic"].default_value = 1
    shader.inputs["Roughness"].default_value = 0.32 if brass else 0.28
    shader.inputs["Anisotropic"].default_value = 0.35 if brass else 0.65
    shader.inputs["Coat Weight"].default_value = 0.05 if brass else 0.10
    shader.inputs["Coat Roughness"].default_value = 0.18
    shader.inputs["Emission Strength"].default_value = 0
    for node in mat.node_tree.nodes:
        if node.type == "BUMP":
            node.inputs["Strength"].default_value = 0.08
            node.inputs["Distance"].default_value = 0.002
        if node.type == "MAP_RANGE":
            node.inputs["To Min"].default_value = 0.25 if brass else 0.26
            node.inputs["To Max"].default_value = 0.42 if brass else 0.30
    inner = mat.copy()
    inner.name = f"Specified - darker inner {name}"
    inner_shader = inner.node_tree.nodes.get("Principled BSDF")
    inner_shader.inputs["Base Color"].default_value = (*tuple(value * 0.3 for value in color("#B58A35" if brass else "#858D98")), 1)
    assign(obj, [mat, inner])

body, shader = material("Specified - graphite ceramic", "#20272D", 0.15, 0.48, Coat_Weight=0.12, Coat_Roughness=0.22)
noise_bump(body, shader, 85, 0.08, 0.001)
edge, shader = material("Specified - reflected blue metallic edge", "#5A8D9B", 0.85, 0.25)
for name in ("Hex Study - Inner Frame", "Hex Study - Middle Frame", "Hex Study - Outer Frame"):
    assign(bpy.data.objects[name], [body, edge])

facets = []
for label, roughness in (("polished", 0.08), ("standard", 0.16), ("dark", 0.30)):
    mat, shader = material(f"Specified - {label} crystalline silver", "#65717F", 0.95, roughness,
                           Coat_Weight=0.20, Coat_Roughness=0.08)
    noise_bump(mat, shader, 100, 0.035, 0.0003)
    facets.append(mat)
core = bpy.data.objects["Hex Study - Faceted Core"]
assign(core, facets)
for polygon in core.data.polygons:
    polygon.material_index = polygon.index % 3
    polygon.use_smooth = False

lens, lens_shader = material("Specified - transmission iridescent membrane", "#B8CED5", 0, 0.08,
                              Transmission_Weight=0.85, IOR=1.45, Coat_Weight=0.15, Coat_Roughness=0.05,
                              Thin_Film_Thickness=450, Thin_Film_IOR=1.40)
noise_bump(lens, lens_shader, 8, 0.06, 0.007)
assign(bpy.data.objects["Parachute Fabric Platform"], [lens])
for polygon in bpy.data.objects["Parachute Fabric Platform"].data.polygons:
    polygon.material_index = 0

sphere = bpy.data.objects["Icosphere.001"]
brightness_source = sphere.active_material.node_tree
source_shader = brightness_source.nodes.get("Principled BSDF")
source_strength = source_shader.inputs["Emission Strength"]
source_value = source_strength.default_value
if source_value <= 0:
    raise RuntimeError("Cannot preserve emission timing from a zero reference brightness.")
shell, shader = material("Specified - violet translucent shell", "#4B3970", 0.15, 0.22, Transmission_Weight=0.35)
shader.inputs["Emission Color"].default_value = (*color("#8C42FF"), 1)
shader.inputs["Emission Strength"].default_value = 0.15
noise_bump(shell, shader, 21, 0.08, 0.004)
assign(sphere, [shell])
inner = bpy.data.objects["Study - inner luminous core"]
inner_material, shader = material("Specified - violet inner emission", "#2B174B", 0, 0.35)
shader.inputs["Emission Color"].default_value = (*color("#8C42FF"), 1)
shader.inputs["Emission Strength"].default_value = 2
driver = shader.inputs["Emission Strength"].driver_add("default_value").driver
variable = driver.variables.new()
variable.name = "original_brightness"
variable.type = "SINGLE_PROP"
variable.targets[0].id_type = "NODETREE"
variable.targets[0].id = brightness_source
variable.targets[0].data_path = source_strength.path_from_id("default_value")
driver.expression = f"max(0, original_brightness) * {2 / source_value!r}"
assign(inner, [inner_material])

dormant, shader = material("Specified - dormant filament", "#100D19", 0.20, 0.35)
conducting, shader = material("Specified - conducting filament", "#B5E8FF", 0, 0.20)
shader.inputs["Emission Color"].default_value = (*color("#78D8FF"), 1)
shader.inputs["Emission Strength"].default_value = 5
for obj in bpy.data.objects:
    if obj.name.startswith("Study - vertex") and obj.type == "CURVE":
        obj.data = obj.data.copy()
        obj.data.materials.clear()
        obj.data.materials.append(dormant)
        obj.data.materials.append(conducting)


def controlled_lighting():
    for name, energy, tint in (
        ("Study - broad warm key", 500, (1, 1, 1)),
        ("Study - cool metal rim", 250, (0.65, 0.8, 1)),
        ("Study - ceramic grazing light", 150, (1, 0.62, 0.30)),
    ):
        lamp = bpy.data.objects[name]
        lamp.data.energy = energy
        lamp.data.color = tint


controlled_lighting()
scene.frame_set(91)
if meshes != original_meshes():
    raise RuntimeError("Material pass changed base mesh coordinates.")
if actions != {name: immutable_animation()[name] for name in actions}:
    raise RuntimeError("Material pass changed original animation curves.")
if parents != {obj.name: obj.parent.name if obj.parent else None for obj in bpy.data.objects}:
    raise RuntimeError("Material pass changed parent hierarchy.")

mat_readings = {
    mat.name: {socket.name: list(socket.default_value) if socket.type == "RGBA" else socket.default_value
               for socket in mat.node_tree.nodes.get("Principled BSDF").inputs
               if socket.name in ("Base Color", "Metallic", "Roughness", "Anisotropic", "Coat Weight", "Coat Roughness",
                                  "Transmission Weight", "IOR", "Thin Film Thickness", "Thin Film IOR",
                                  "Emission Color", "Emission Strength")}
    for mat in bpy.data.materials if mat.name.startswith("Specified")
}
assert lens_shader.inputs["Transmission Weight"].default_value > 0.84
assert lens_shader.inputs["Thin Film Thickness"].default_value == 450
assert conducting.node_tree.nodes.get("Principled BSDF").inputs["Emission Strength"].default_value == 5
assert abs(inner_material.node_tree.nodes.get("Principled BSDF").inputs["Emission Strength"].default_value - 2) < 1e-5
report = {
    "source": str(SOURCE), "frame": 91, "renderer": "Cycles CPU, 24 samples",
    "colors": "Supplied sRGB hex converted to linear shader values",
    "original_coordinates_curves_and_parents_preserved": True, "charge_behavior_changed": False,
    "lights_watts": [500, 250, 150], "materials": mat_readings,
    "sphere": "Inner brightness normalized to 2 at frame 91 using the prior independent brightness curve; no new pulse schedule",
    "filaments": "Dormant material assigned; conducting material prepared but not activated without calculated event evidence",
    "lens": "Principled transmission, not an Alpha/Transparent shader mix",
}
render_view(scene, OUTPUT / "full.png", (10, -16, 8), (0, 0, 0), 12.3, (480, 620))
bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / "study.blend"))
render_view(scene, OUTPUT / "diamond.png", (3, -5, -0.8), (0, 0, -2.35), 1.9, (500, 500))
render_view(scene, OUTPUT / "through-top.png", (8, -12, 11), (0, 0, 0), 12.3, (420, 500))
render_view(scene, OUTPUT / "through-bottom.png", (8, -12, -10), (0, 0, 0), 12.3, (420, 500))
for thickness in (300, 700):
    lens_shader.inputs["Thin Film Thickness"].default_value = thickness
    render_view(scene, OUTPUT / f"film-{thickness}.png", (10, -16, 8), (0, 0, 0), 12.3, (480, 620))
with (OUTPUT / "verification.json").open("x", encoding="utf-8") as stream:
    json.dump(report, stream, indent=2)

for index, slug in enumerate(("01-titanium-graphite", "02-brass-ceramic", "03-satin-opal"), 1):
    bpy.ops.wm.open_mainfile(filepath=str(ROOT / "material-studies" / slug / "study.blend"))
    scene = bpy.context.scene
    scene.frame_set(91)
    controlled_lighting()
    render_view(scene, OUTPUT / f"comparison-{index:02}.png", (10, -16, 8), (0, 0, 0), 12.3, (480, 620))
print("SPECIFIED_MATERIAL_PASS_COMPLETE", OUTPUT, flush=True)

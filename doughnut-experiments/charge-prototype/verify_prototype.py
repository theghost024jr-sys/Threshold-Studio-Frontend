import bpy
import json
import math
import os
import sys
from mathutils import Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)
from charge_model import Candidate, VertexState, step

BASE = os.path.join(os.path.dirname(ROOT), "charge-prototype-before.blend")
NEW = os.path.join(ROOT, "diamond-charge.blend")
with open(os.path.join(ROOT, "charge-ledger.json"), encoding="utf-8") as stream:
    ledger = json.load(stream)
records = ledger["records"]
assert len(records) == 720 * 6
states = [VertexState() for _ in range(6)]
for row in records:
    actual = step(states[row["vertex"]], Candidate(row["target"], row["distance"], row["orientation"]), 1 / ledger["fps"], .12 + row["vertex"] * .008)
    assert actual.phase == row["phase"]
    assert abs(actual.charge_after - row["charge_after"]) < .000001
    if row["phase"] == "discharge":
        assert row["distance"] <= .45 and row["orientation"] >= .8 and row["charge_before"] >= .9
        assert row["released"] > 0
        assert abs(row["charge_before"] - row["charge_after"] - row["released"]) < .000001

names = ["Hex Study - Faceted Core", "Hex Study - Inner Frame", "Hex Study - Middle Frame", "Hex Study - Outer Frame", "Torus", "Torus.001", "Torus.002", "Upper Assembly - Z Spin", "Lower Assembly - Z Spin"]
bpy.ops.wm.open_mainfile(filepath=BASE)
baseline = {}
for frame in range(1, 721):
    bpy.context.scene.frame_set(frame)
    baseline[frame] = (
        {name: tuple(x for row in bpy.data.objects[name].matrix_world for x in row) for name in names},
        bpy.data.objects["Parachute Fabric Platform"].data.shape_keys.key_blocks["Gentle billow"].value,
    )
bpy.ops.wm.open_mainfile(filepath=NEW)
scene = bpy.context.scene
assert (scene.frame_start, scene.frame_end) == (1, 720)
for frame in range(1, 721):
    scene.frame_set(frame)
    for name in names:
        actual = tuple(x for row in bpy.data.objects[name].matrix_world for x in row)
        assert all(abs(a - b) < .00001 for a, b in zip(actual, baseline[frame][0][name])), (frame, name)
    billow = bpy.data.objects["Parachute Fabric Platform"].data.shape_keys.key_blocks["Gentle billow"].value
    assert abs(billow - baseline[frame][1]) < .00001
    for row in records[(frame-1)*6:frame*6]:
        obj = bpy.data.objects[f"Calculated charge - vertex {row['vertex']}"]
        origin = Vector(obj.data.splines[0].points[0].co[:3])
        end = Vector(obj.data.splines[0].points[-1].co[:3])
        assert (origin - Vector(row["origin"])).length < .00001
        if row["phase"] == "discharge":
            assert (end - Vector(row["destination"])).length < .00001
        else:
            assert (end - Vector(row["destination"])).length > .00001
        assert abs(obj["charge_after"] - row["charge_after"]) < .00001

# Counterfactual: actually displace the candidate geometry, then recalculate.
states = [VertexState() for _ in range(6)]
counter_events = 0
frames = [bpy.data.objects[name] for name in ("Hex Study - Inner Frame", "Hex Study - Middle Frame", "Hex Study - Outer Frame")]
core = bpy.data.objects["Hex Study - Faceted Core"]
for frame in range(1, 721):
    scene.frame_set(frame)
    saved = [obj.matrix_world.copy() for obj in frames]
    for obj in frames:
        matrix = obj.matrix_world.copy()
        matrix.translation += Vector((0, 0, 5))
        obj.matrix_world = matrix
    bpy.context.view_layer.update()
    normal_matrix = core.matrix_world.to_3x3().inverted().transposed()
    for vertex, state in zip(core.data.vertices, states):
        origin = core.matrix_world @ vertex.co
        outward = (normal_matrix @ vertex.co.normalized()).normalized()
        candidates = []
        for obj in frames:
            success, point, normal, face = obj.closest_point_on_mesh(obj.matrix_world.inverted() @ origin)
            assert success
            delta = obj.matrix_world @ point - origin
            direction = delta.normalized()
            target_normal = (obj.matrix_world.to_3x3().inverted().transposed() @ normal).normalized()
            orientation = math.sqrt(max(0, outward.dot(direction)) * abs(target_normal.dot(direction)))
            candidate = Candidate(obj.name, delta.length, min(1, orientation))
            quality = max(0, 1 - delta.length/1.2) * orientation
            candidates.append((quality, candidate))
        candidate = max(candidates, key=lambda item: item[0])[1]
        counter_events += step(state, candidate, 1/ledger["fps"], .12 + vertex.index*.008).phase == "discharge"
    for obj, matrix in zip(frames, saved):
        obj.matrix_world = matrix
    bpy.context.view_layer.update()
assert counter_events == 0
assert all(state.charge == 1 for state in states)
print("VERIFIED: all 720 frames preserve original motion; ledger replays exactly; only discharges reach destinations; displaced frames produce zero discharges while every vertex saturates.")
bpy.ops.wm.open_mainfile(filepath=NEW)
scene = bpy.context.scene
collection = bpy.data.collections.new("Temporary preview setup")
scene.collection.children.link(collection)
camera_data = bpy.data.cameras.new("Charge preview")
camera = bpy.data.objects.new("Charge preview", camera_data)
collection.objects.link(camera)
camera.location = (7, -12, .6)
camera.rotation_euler = (Vector((0, 0, -2.35)) - camera.location).to_track_quat("-Z", "Y").to_euler()
camera_data.type = "ORTHO"
camera_data.ortho_scale = 4.1
scene.camera = camera
for name, loc, power, size in [("key", (4, -7, 4), 900, 8), ("fill", (-5, -3, -1), 500, 7), ("rim", (2, 5, -2), 700, 6)]:
    data = bpy.data.lights.new("Preview " + name, "AREA")
    data.energy = power
    data.shape = "DISK"
    data.size = size
    obj = bpy.data.objects.new(data.name, data)
    collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = (Vector((0,0,-2.35)) - obj.location).to_track_quat("-Z", "Y").to_euler()
scene.render.engine = "BLENDER_EEVEE"
scene.eevee.taa_render_samples = 24
scene.render.resolution_x = 600
scene.render.resolution_y = 600
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
events = [row for row in records if row["phase"] == "discharge"]
saturated = [row for row in records if row["charge_after"] >= .99 and row["phase"] != "discharge"]
sample_frames = [1, 100, events[0]["frame"], events[2]["frame"], saturated[0]["frame"]]
summary = {
    "counts": ledger["counts"],
    "events": len(events),
    "frames_with_discharge": len({row["frame"] for row in events}),
    "saturated_without_discharge": len(saturated),
    "counterfactual_events": counter_events,
    "preview_frames": sample_frames,
}
for frame in sample_frames:
    path = os.path.join(ROOT, f"preview-{frame}.png")
    if os.path.exists(path):
        raise RuntimeError("Refusing to overwrite a preview.")
    scene.frame_set(frame)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
with open(os.path.join(ROOT, "verification.json"), "x", encoding="utf-8") as stream:
    json.dump(summary, stream, indent=2)
print("VERIFIED_SUMMARY", summary)

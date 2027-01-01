"""Export measured study geometry and charge history for an entirely local viewer."""

import base64
import bpy
import json
import os
import struct
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)
from charge_model import Candidate, VertexState, step

OUTPUT = os.path.join(ROOT, "continuous")
PATH = os.path.join(OUTPUT, "workbench-data.js")
if os.path.exists(PATH):
    raise RuntimeError("Refusing to overwrite exported workbench data.")
with open(os.path.join(OUTPUT, "charge-ledger.json"), encoding="utf-8") as stream:
    ledger = json.load(stream)
targets = ["Hex Study - Inner Frame", "Hex Study - Middle Frame", "Hex Study - Outer Frame"]
states = [VertexState() for _ in range(6)]
rows = []
phases = {"dormant": 0, "partial": 1, "discharge": 2, "withdrawing": 3}
for row in ledger["records"]:
    state = states[row["vertex"]]
    result = step(state, Candidate(row["target"], row["distance"], row["orientation"]), 1 / ledger["fps"], .12 + row["vertex"] * .008)
    assert result.phase == row["phase"] and result.charge_after == row["charge_after"]
    rows.extend([
        *row["origin"], *row["destination"], row["distance"], row["orientation"],
        targets.index(row["target"]), phases[row["phase"]], row["charge_before"],
        row["charge_after"], row["development"], row["released"], row["suitability"],
        state.development, state.cooldown, targets.index(state.target), phases[row["visual_phase"]],
    ])


def packed(values):
    return base64.b64encode(struct.pack("<" + "f" * len(values), *values)).decode("ascii")


bpy.ops.wm.open_mainfile(filepath=os.path.join(OUTPUT, "animation-source.blend"))
scene = bpy.context.scene
scene.frame_set(1)
names = ["Hex Study - Faceted Core", *targets, "Torus", "Torus.001", "Torus.002", "Icosphere.001", "Parachute Fabric Platform"]
meshes = []
for name in names:
    obj = bpy.data.objects[name]
    mesh = obj.data
    mesh.calc_loop_triangles()
    positions, normals, colors, deltas = [], [], [], []
    keys = mesh.shape_keys
    for triangle in mesh.loop_triangles:
        polygon = mesh.polygons[triangle.polygon_index]
        mat = mesh.materials[polygon.material_index]
        shader = mat.node_tree.nodes.get("Principled BSDF") if mat.use_nodes else None
        color = list(shader.inputs["Base Color"].default_value[:3]) if shader else list(mat.diffuse_color[:3])
        if name == "Hex Study - Faceted Core":
            color = [.38, .40, .43]
        elif name in targets:
            color = [value*.3 + neutral*.7 for value, neutral in zip(color, (.34,.37,.4))]
        elif name == "Icosphere.001":
            color = [.25,.12,.5]
        for index in triangle.vertices:
            vertex = mesh.vertices[index]
            positions.extend(vertex.co)
            normals.extend(vertex.normal if polygon.use_smooth else triangle.normal)
            colors.extend(color)
            deltas.extend(keys.key_blocks["Gentle billow"].data[index].co - keys.key_blocks["Rest"].data[index].co if keys else (0,0,0))
    meshes.append({
        "name": name,
        "group": "lower" if name in names[:4] else ("lens" if keys else "upper"),
        "positions": packed(positions), "normals": packed(normals),
        "colors": packed(colors), "deltas": packed(deltas),
        "count": len(positions)//3, "matrices": [], "shape": [],
        "emission": .3 if name == "Icosphere.001" else 0,
        "alpha": .2 if keys else 1,
    })
for frame in range(1, 2161):
    scene.frame_set(frame)
    for item in meshes:
        obj = bpy.data.objects[item["name"]]
        item["matrices"].extend(obj.matrix_world[row][col] for col in range(4) for row in range(4))
        item["shape"].append(obj.data.shape_keys.key_blocks["Gentle billow"].value if obj.data.shape_keys else 0)
for mesh in meshes:
    mesh["matrices"] = packed(mesh["matrices"])
    mesh["shape"] = packed(mesh["shape"])
data = {
    "frames": 2160, "fps": ledger["fps"], "rowSize": 19, "targets": targets,
    "rows": rows, "meshes": meshes, "initial": ledger["initial_state"],
    "counts": ledger["counts"],
    "authority": "Invented charge model. Exported Blender geometry; presentation lighting is not physics.",
}
assert len(rows) == 2160*6*19
with open(PATH, "x", encoding="utf-8") as stream:
    stream.write("globalThis.chargeStudyData = ")
    json.dump(data, stream, separators=(",", ":"))
    stream.write(";\n")
print("EXPORTED_WORKBENCH", PATH, "bytes", os.path.getsize(PATH), "triangles", sum(mesh["count"]//3 for mesh in meshes))

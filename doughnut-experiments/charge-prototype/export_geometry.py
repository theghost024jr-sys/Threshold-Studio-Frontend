"""Export evaluated frame surfaces and unchanged-geometry query results in Blender."""

import bpy
import hashlib
import json
import math
import os
import sys
from mathutils import Vector
from mathutils.geometry import closest_point_on_tri

ROOT = os.path.dirname(os.path.abspath(__file__))
OUTPUT = os.path.join(ROOT, "continuous", "geometry-data.js")
SOURCE = os.path.join(ROOT, "continuous", "animation-source.blend")
if "--verify-only" in sys.argv:
    if os.path.normcase(bpy.data.filepath) != os.path.normcase(SOURCE):
        raise RuntimeError("Expected the preserved geometry source.")
    references = []
    core = bpy.data.objects["Hex Study - Faceted Core"]
    for frame in (28, 229, 771, 1440):
        bpy.context.scene.frame_set(frame)
        core_normal = core.matrix_world.to_3x3().inverted().transposed()
        for vertex in core.data.vertices:
            origin = core.matrix_world @ vertex.co
            outward = (core_normal @ vertex.co.normalized()).normalized()
            for target, (name, shift) in enumerate(zip(("Inner", "Middle", "Outer"), ((-.4, .2, 1.5), (-1.3, 0, .6), (.1, .5, -.3)))):
                obj = bpy.data.objects[f"Hex Study - {name} Frame"]
                success, point, normal, _ = obj.closest_point_on_mesh(obj.matrix_world.inverted() @ (origin - Vector(shift)))
                if not success:
                    raise RuntimeError("No translated surface reference.")
                destination = obj.matrix_world @ point + Vector(shift)
                delta = destination - origin
                distance = delta.length
                direction = delta.normalized() if distance > .000001 else outward
                normal = (obj.matrix_world.to_3x3().inverted().transposed() @ normal).normalized()
                orientation = min(1.0, math.sqrt(max(0.0, outward.dot(direction)) * abs(normal.dot(direction))))
                evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
                mesh = evaluated.to_mesh()
                mesh.calc_loop_triangles()
                local = obj.matrix_world.inverted() @ (origin - Vector(shift))
                normal_matrix = obj.matrix_world.to_3x3().inverted().transposed()
                incident_orientations = []
                for triangle in mesh.loop_triangles:
                    nearby = closest_point_on_tri(local, *[mesh.vertices[index].co for index in triangle.vertices])
                    if (nearby - point).length < .00001:
                        face_normal = (normal_matrix @ triangle.normal).normalized()
                        incident_orientations.append(min(1.0, math.sqrt(max(0.0, outward.dot(direction)) * abs(face_normal.dot(direction)))))
                evaluated.to_mesh_clear()
                references.append({"frame": frame, "vertex": vertex.index, "target": target, "shift": shift,
                                   "result": [*destination, distance, orientation], "incident_orientations": incident_orientations})
    with open(os.path.join(ROOT, "continuous", "geometry-reference.json"), "x", encoding="utf-8") as stream:
        json.dump(references, stream, indent=2)
    print("GEOMETRY_REFERENCES", len(references))
    raise SystemExit(0)
if os.path.exists(OUTPUT):
    raise RuntimeError("Refusing to overwrite geometry evidence.")
if os.path.normcase(bpy.data.filepath) != os.path.normcase(SOURCE):
    raise RuntimeError("Expected the preserved unbaked animation source.")
scene = bpy.context.scene
core = bpy.data.objects["Hex Study - Faceted Core"]
frames = [bpy.data.objects["Hex Study - " + name + " Frame"] for name in ("Inner", "Middle", "Outer")]
surfaces = []
for obj in frames:
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = evaluated.to_mesh()
    mesh.calc_loop_triangles()
    triangles = [
        [*[float(value) for index in tri.vertices for value in mesh.vertices[index].co], *tri.normal]
        for tri in mesh.loop_triangles
    ]
    surfaces.append({"name": obj.name, "triangles": triangles, "matrices": [], "inverses": [], "normal_matrices": []})
    evaluated.to_mesh_clear()
outward = []
candidates = []
for frame in range(1, 2161):
    scene.frame_set(frame)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj, surface in zip(frames, surfaces):
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        mesh.calc_loop_triangles()
        triangles = [
            [*[float(value) for index in tri.vertices for value in mesh.vertices[index].co], *tri.normal]
            for tri in mesh.loop_triangles
        ]
        if triangles != surface["triangles"]:
            raise RuntimeError(f"Animated local surface requires a per-frame export: {obj.name}, frame {frame}")
        evaluated.to_mesh_clear()
        for key, matrix in (("matrices", obj.matrix_world), ("inverses", obj.matrix_world.inverted())):
            surface[key].extend(matrix[row][col] for col in range(4) for row in range(4))
        normal_matrix = obj.matrix_world.to_3x3().inverted().transposed()
        surface["normal_matrices"].extend(normal_matrix[row][col] for col in range(3) for row in range(3))
    core_normal = core.matrix_world.to_3x3().inverted().transposed()
    for vertex in core.data.vertices:
        origin = core.matrix_world @ vertex.co
        direction_out = (core_normal @ vertex.co.normalized()).normalized()
        outward.extend(direction_out)
        for obj in frames:
            success, point, normal, _ = obj.closest_point_on_mesh(obj.matrix_world.inverted() @ origin)
            if not success:
                raise RuntimeError(f"No surface on {obj.name}.")
            destination = obj.matrix_world @ point
            delta = destination - origin
            distance = delta.length
            direction = delta.normalized() if distance > .000001 else direction_out
            target_normal = (obj.matrix_world.to_3x3().inverted().transposed() @ normal).normalized()
            orientation = min(1.0, math.sqrt(max(0.0, direction_out.dot(direction)) * abs(target_normal.dot(direction))))
            candidates.extend([*destination, distance, orientation])
with open(SOURCE, "rb") as stream:
    fingerprint = hashlib.sha256(stream.read()).hexdigest()
payload = {"schema_version": 1, "frames": 2160, "source_sha256": fingerprint,
           "surfaces": surfaces, "outward": outward, "candidates": candidates}
with open(OUTPUT, "x", encoding="utf-8") as stream:
    stream.write("globalThis.chargeGeometryData=")
    json.dump(payload, stream, separators=(",", ":"))
    stream.write(";\n")
print("EXPORTED_GEOMETRY", os.path.getsize(OUTPUT), [len(surface["triangles"]) for surface in surfaces])

"""Presentation-only tip contours driven by calculated remaining charge."""

import bpy
from mathutils import Vector


def add_charge_tips(scene, core, records):
    tips = bpy.data.collections.new("Charge readings - tip contours")
    scene.collection.children.link(tips)
    materials = []
    for vertex in core.data.vertices:
        root = vertex.co.copy()
        normal = root.normalized()
        side = normal.cross(Vector((.27, .71, .61))).normalized()
        other = normal.cross(side).normalized()
        data = bpy.data.curves.new(f"Charge contour {vertex.index}", "CURVE")
        data.dimensions = "3D"
        data.bevel_depth = .006
        data.bevel_resolution = 2
        for sign in (-1, 1):
            spline = data.splines.new("POLY")
            points = [root - normal * .07 + side * sign * .035 + other * .006, root + normal * .008, root - normal * .07 - side * sign * .035 + other * .006]
            spline.points.add(2)
            for point, co in zip(spline.points, points):
                point.co = (*co, 1)
        obj = bpy.data.objects.new(data.name, data)
        tips.objects.link(obj)
        obj.parent = core
        mat = bpy.data.materials.new(data.name)
        mat.use_nodes = True
        shader = mat.node_tree.nodes["Principled BSDF"]
        shader.inputs["Base Color"].default_value = (.12, .075, .2, 1)
        shader.inputs["Emission Color"].default_value = (.19, .10, .32, 1)
        data.materials.append(mat)
        materials.append(mat)
    for row in records:
        socket = materials[row["vertex"]].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]
        socket.default_value = .08 + 1.3 * row["charge_after"] ** 2
        socket.keyframe_insert(data_path="default_value", frame=row["frame"])
    for mat in materials:
        anim = mat.node_tree.animation_data
        for layer in anim.action.layers:
            for strip in layer.strips:
                bag = strip.channelbag(anim.action_slot)
                if bag:
                    for curve in bag.fcurves:
                        for key in curve.keyframe_points:
                            key.interpolation = "CONSTANT"
    scene["tip_contours"] = "Designed contour and violet emission map charge_after; darkness follows calculated charge loss. Not physical illumination."
    return tips

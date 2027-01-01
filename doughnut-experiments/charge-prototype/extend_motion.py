import math
import bpy


def extend_original_motion(scene, end_frame):
    if type(end_frame) is not int or end_frame < scene.frame_start:
        raise ValueError("The new end frame must follow the segment start.")
    owners = list(scene.objects)
    owners += [obj.data.shape_keys for obj in scene.objects if obj.type == "MESH" and obj.data.shape_keys]
    owners += [mat.node_tree for mat in bpy.data.materials if mat.use_nodes]
    strips = []
    for owner in owners:
        animation = owner.animation_data
        if animation:
            for track in animation.nla_tracks:
                if track.name == "Existing independent motion":
                    strips.extend(track.strips)
    if len(strips) != 10:
        raise RuntimeError(f"Expected ten original motion strips, found {len(strips)}.")
    for strip in strips:
        if (strip.action_frame_start, strip.action_frame_end) != (1, 241):
            raise RuntimeError("An original motion strip no longer matches the study.")
    for strip in strips:
        strip.repeat = max(strip.repeat, math.ceil(end_frame / 240))
    scene.frame_end = end_frame

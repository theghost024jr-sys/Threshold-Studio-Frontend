"""A local, unitless ring-retention experiment, not Threshold or electrical physics."""

import math


DT = 1 / 8
STEPS = 1920
DISRUPTION_STEP = 960
CONTACT_STEPS = 4
RING_RADII = (1.80, 2.15)
RING_HEIGHTS = (-0.16, 0.16)
DIAMOND_X = 2.9
INITIAL_SPEEDS = (math.pi, -math.pi)
PROPAGATION_SPEED = 0.5
CONTACT_ANGLE = 0.35
RETENTION = {"short": 1.0, "medium": 3.5, "long": 15.0}
RULES = ("control", "pulse", "dwell")
INITIAL_CHARGES = (0.0, 0.25, 0.5)


def angular_distance(first, second):
    return abs((first - second + math.pi) % (2 * math.pi) - math.pi)


def destination():
    """Nearest idealized ring centerline to the fixed diamond center."""
    distances = [
        math.hypot(DIAMOND_X - radius, height)
        for radius, height in zip(RING_RADII, RING_HEIGHTS)
    ]
    return min(range(len(distances)), key=distances.__getitem__)


def simulate(retention, rule, disrupted=False, steps=STEPS, disruption_step=DISRUPTION_STEP,
             initial_charge=0.0):
    if retention not in RETENTION or rule not in RULES:
        raise ValueError("Unknown retention or interaction rule.")
    if not isinstance(steps, int) or steps < 1:
        raise ValueError("Steps must be a positive integer.")
    if not isinstance(disruption_step, int) or disruption_step < 1:
        raise ValueError("Disruption step must be a positive integer.")
    if disrupted and rule == "control":
        raise ValueError("The disruption condition follows a reinforcement condition.")
    if initial_charge not in INITIAL_CHARGES:
        raise ValueError("Unknown initial charge.")

    life = RETENTION[retention]
    target = destination()
    ring_angles = [0.0, 0.0]
    traces = []
    events = []
    samples = []
    next_id = 1
    charge = initial_charge
    active_event = None

    for frame in range(steps + 1):
        if frame:
            speeds = list(INITIAL_SPEEDS)
            if disrupted and frame > disruption_step:
                speeds[target] *= 1.25
            ring_angles = [
                angle + speed * DT for angle, speed in zip(ring_angles, speeds)
            ]
            charge += DT / 4
            for trace in traces:
                if trace["strength"] > 0:
                    trace["material_angle"] += PROPAGATION_SPEED * DT
                    remaining = trace["strength"] - DT / life
                    trace["strength"] = 0.0 if remaining <= 1e-12 else remaining

            if charge >= 1 - 1e-12:
                charge -= 1
                active_event = {
                    "id": len(events) + 1,
                    "frame": frame,
                    "ring": target,
                    "contact_angle_world": 0.0,
                    "reinforced": [],
                }
                events.append(active_event)
                # The contact point is fixed in space, not in the ring's material.
                traces.append({
                    "id": next_id,
                    "origin_event": active_event["id"],
                    "ring": target,
                    "birth_frame": frame,
                    "material_angle": -ring_angles[target],
                    "strength": 1.0,
                })
                next_id += 1

            if active_event and frame - active_event["frame"] < CONTACT_STEPS:
                for trace in traces:
                    if trace["origin_event"] == active_event["id"] or trace["strength"] <= 0:
                        continue
                    if trace["ring"] != target:
                        continue
                    world_angle = trace["material_angle"] + ring_angles[target]
                    if angular_distance(world_angle, 0) > CONTACT_ANGLE:
                        continue
                    increment = 0.0
                    if rule == "pulse" and frame == active_event["frame"]:
                        increment = 0.3
                    elif rule == "dwell":
                        increment = 0.6 * DT
                    if increment:
                        applied = min(increment, 2.0 - trace["strength"])
                        trace["strength"] += applied
                        if applied:
                            active_event["reinforced"].append({
                                "frame": frame, "trace_id": trace["id"], "amount": applied
                            })

            for trace in traces:
                if trace["strength"] == 0 and "death_frame" not in trace:
                    trace["death_frame"] = frame

        live = []
        for trace in traces:
            if trace["strength"] > 0:
                world = (trace["material_angle"] + ring_angles[trace["ring"]]) % (2 * math.pi)
                live.append({
                    "id": trace["id"],
                    "ring": trace["ring"],
                    "material_angle": trace["material_angle"] % (2 * math.pi),
                    "world_angle": world,
                    "strength": trace["strength"],
                })
        samples.append({
            "frame": frame,
            "ring_angles": list(ring_angles),
            "charge": charge,
            "discharge_phase": charge,
            "active_event": (
                active_event["id"] if active_event
                and frame - active_event["frame"] < CONTACT_STEPS else None
            ),
            "traces": live,
        })

    return {
        "retention": retention,
        "retention_seconds": life,
        "initial_charge": initial_charge,
        "rule": rule,
        "disrupted": disrupted,
        "disruption_after_frame": disruption_step if disrupted else None,
        "dt": DT,
        "target_ring": target,
        "traces": traces,
        "events": events,
        "samples": samples,
    }


def all_trials():
    for initial_charge in INITIAL_CHARGES:
        for retention in RETENTION:
            yield simulate(retention, "control", initial_charge=initial_charge)
            for rule in ("pulse", "dwell"):
                yield simulate(retention, rule, initial_charge=initial_charge)
                yield simulate(retention, rule, disrupted=True, initial_charge=initial_charge)

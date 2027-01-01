"""Presentation mapping of existing Engine pressure primitives onto a membrane."""

import math

from engine.force import DistancePolicy
from engine.metabolism import MetabolicState, calculate_pressure, calculate_slit_dynamics, pressure_gradient

DISTANCE = DistancePolicy(decay_per_unit=0.4)
REFERENCE = calculate_pressure(MetabolicState(charge=0, slit_openness=0, resonance=0))
GAIN = 1.25
MAX_DEFLECTION = 0.8
RESPONSE_SECONDS = 0.25


def reading(charge, orientation):
    """Orientation-to-alignment is a declared study input mapping, not Engine law."""
    slit = calculate_slit_dynamics(
        alignment=orientation, environmental_energy=0,
        neighbor_coupling=0, resonance_sensitivity=0,
    )
    return calculate_pressure(MetabolicState(
        charge=charge, slit_openness=slit.slit_openness, resonance=slit.resonance,
    ))


def target_deflection(point, radius, sources):
    if len(point) != 3 or not all(math.isfinite(value) for value in point):
        raise ValueError("Membrane point must have three finite coordinates.")
    if not math.isfinite(radius) or radius < 0 or not sources:
        raise ValueError("A finite radius and explicit pressure sources are required.")
    envelope = max(0, 1 - radius * radius) ** 2
    total = 0.0
    for origin, pressure in sources:
        if len(origin) != 3 or not all(math.isfinite(value) for value in origin):
            raise ValueError("Pressure origin must have three finite coordinates.")
        distance = math.dist(point, origin)
        planar_distance = math.hypot(point[0] - origin[0], point[1] - origin[1])
        local = math.exp(-planar_distance * planar_distance / (2 * 1.2**2))
        direction = 0 if origin[2] == point[2] else math.copysign(1, origin[2] - point[2])
        total += direction * pressure_gradient(pressure, REFERENCE) * DISTANCE.evaluate(distance) * local
    return max(-MAX_DEFLECTION, min(MAX_DEFLECTION, GAIN * envelope * total / len(sources)))


def respond(previous, target, dt):
    if not all(math.isfinite(value) for value in (previous, target, dt)) or dt <= 0:
        raise ValueError("Response requires finite state and a positive timestep.")
    return previous + (target - previous) * min(1, dt / RESPONSE_SECONDS)

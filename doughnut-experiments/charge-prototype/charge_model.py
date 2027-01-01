"""Invented, unitless charge rules for a local visual experiment, not electrostatics."""

from dataclasses import dataclass
import math


@dataclass(frozen=True)
class Candidate:
    target: str
    distance: float
    orientation: float


@dataclass
class VertexState:
    charge: float = 0.0
    development: float = 0.0
    cooldown: float = 0.0
    target: str = ""


@dataclass(frozen=True)
class Result:
    phase: str
    charge_before: float
    charge_after: float
    development: float
    released: float
    suitability: float


def step(state: VertexState, candidate: Candidate, dt: float, supply: float) -> Result:
    values = (candidate.distance, candidate.orientation, dt, supply)
    if not all(math.isfinite(value) for value in values):
        raise ValueError("Charge inputs must be finite.")
    if candidate.distance < 0 or not 0 <= candidate.orientation <= 1 or dt <= 0 or supply < 0:
        raise ValueError("Invalid charge input range.")
    state.cooldown = max(0.0, state.cooldown - dt)
    state.charge = min(1.0, max(0.0, state.charge + (supply - .025 * state.charge) * dt))
    before = state.charge
    if candidate.target != state.target:
        state.development *= .35
        state.target = candidate.target
    proximity = max(0.0, 1.0 - candidate.distance / 1.2)
    suitability = proximity * candidate.orientation
    if state.cooldown == 0 and state.charge >= .25 and suitability >= .15:
        state.development = min(.98, state.development + suitability * state.charge * 2.4 * dt)
    else:
        state.development = max(0.0, state.development - .65 * dt)
    developed = state.development
    can_discharge = (
        state.cooldown == 0
        and state.charge >= .9
        and candidate.distance <= .45
        and candidate.orientation >= .8
        and state.development >= .92
    )
    released = 0.0
    if can_discharge:
        released = .7 * state.charge
        state.charge -= released
        state.development = 0.0
        state.cooldown = .3
        phase = "discharge"
    elif state.development > .03 and suitability >= .15:
        phase = "partial"
    else:
        phase = "dormant"
    return Result(phase, before, state.charge, developed, released, suitability)

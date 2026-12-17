"""Bounded production adapter for the established primitive return loop."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping
from typing import Any

from .circuit_mirror import (
    CircuitMirrorConfig,
    CircuitMirrorSignal,
    CircuitMirrorState,
    EvidenceSummary,
    MirrorState,
    ReflectionContext,
    reflect_circuit_mirror,
)
from .force import (
    DistancePolicy,
    FieldState,
    ForceContext,
    ForcePolicy,
    ForceState,
    NodeFieldState,
    ReorganizationPolicy,
    ResistancePolicy,
    evaluate_force,
)
from .node_physics import (
    AccelerationPolicy,
    ConstraintPolicy,
    DampingPolicy,
    NodeMotionState,
    NodePhysicsContext,
    TimePolicy,
    VelocityPolicy,
    integrate_node,
)
from .pressure import (
    PressureAccumulationPolicy,
    PressureCancellationPolicy,
    PressureContext,
    PressureDecayPolicy,
    PressureState,
    evaluate_pressure,
)
from .structural import (
    FlowerState,
    StructuralContext,
    StructuralRegime,
    StructuralState,
    StructuralThresholds,
    StructuralWindows,
    evaluate_structure,
)
from .topology import (
    FlowerTopology,
    NodeLifecycle,
    TopologicalNode,
    TopologyContext,
    TopologyState,
    evaluate_topology,
)
from .identity_migration import IdentityMigrationDecision
from .identity_pressure_map import (
    CollapseState,
    IdentityPressureSnapshot,
    PressureState as IdentityPressureState,
)
from .identity_resonance import IdentityResonanceSignature
from .worldstate_driver import (
    BasinFlowerTopology,
    BasinTopology,
    FlowerTopology as BasinFlower,
    WorldstateFields,
    advance_worldstate,
)
from .worldstate_snapshot import FlowerStateSnapshot, WorldPressureMap, WorldResonanceMap


@dataclass(frozen=True)
class PrimitiveRuntimeState:
    mirror: CircuitMirrorState
    pressure: PressureState
    force: ForceState
    motion: NodeMotionState
    structure: StructuralState
    topology: TopologyState


@dataclass(frozen=True)
class RuntimeEra:
    id: str = "runtime-era:0"
    resonance_baseline: float = 0.0
    drift_vector_magnitude: float = 1.0


class RuntimeFlowerAdapter:
    def update_basin_geometry(
        self,
        flower_id: str,
        topology: BasinFlowerTopology,
        pressure_profile: Mapping[str, float],
        resonance_profile: Mapping[str, float],
    ) -> Mapping[str, object]:
        return {
            basin_id: {
                "pressure": pressure_profile[basin_id],
                "resonance": resonance_profile[basin_id],
            }
            for basin_id in topology.flowers[flower_id].basin_ids
        }

    def resolve_collapse_events(
        self,
        flower_id: str,
        identity_snapshots: tuple[IdentityPressureSnapshot, ...],
        topology: BasinFlowerTopology,
    ) -> tuple[object, ...]:
        return tuple(
            snapshot.identity_id
            for snapshot in identity_snapshots
            if topology.basins[snapshot.basin_id].flower_id == flower_id
            and snapshot.collapse_state is CollapseState.TRIGGERED
        )

    def resolve_migration_flows(
        self,
        flower_id: str,
        identity_snapshots: tuple[IdentityPressureSnapshot, ...],
        topology: BasinFlowerTopology,
    ) -> tuple[object, ...]:
        return tuple(
            snapshot.identity_id
            for snapshot in identity_snapshots
            if topology.basins[snapshot.basin_id].flower_id == flower_id
            and snapshot.migration_state.permitted
        )


class RuntimeEraAdapter:
    def advance(
        self,
        era_state: object,
        flower_states: tuple[FlowerStateSnapshot, ...],
        world_pressure_map: WorldPressureMap,
        world_resonance_map: WorldResonanceMap,
    ) -> object:
        baseline = sum(world_resonance_map.resonance_by_flower.values())
        return RuntimeEra(
            "runtime-era:0",
            baseline,
            getattr(era_state, "drift_vector_magnitude", 1.0),
        )


class PrimitiveRuntime:
    """Advances existing primitives without inventing relationship topology."""

    mirror_config = CircuitMirrorConfig(
        noise_threshold=.1,
        evidence_threshold=.5,
        resonance_threshold=.75,
        contradiction_threshold=.6,
        resolution_threshold=.5,
        inversion_threshold=.8,
        resolution_epsilon=.01,
        evidence_gain=.5,
        coherence_gain=.2,
        phase_reorientation_gain=.5,
        fracture_threshold=2,
    )
    pressure_context = PressureContext(
        0,
        1,
        PressureDecayPolicy(.9),
        PressureAccumulationPolicy(1., 1.),
        PressureCancellationPolicy(),
    )
    force_policies = (
        DistancePolicy(0.),
        ForcePolicy(1.),
        ReorganizationPolicy(),
        ResistancePolicy(0.),
    )
    structural_thresholds = StructuralThresholds(
        .01, .01, .01, .9, .9, .001, .5, .5, .01,
        1., 1., 1., 0., .01, 1., 1., 1., 1., 1., 1.,
    )
    structural_windows = StructuralWindows(2, 2, 2, 2, 2, 2)

    def __init__(self, node_id: str) -> None:
        flower_id = f"runtime-flower:{node_id}"
        topology_node = TopologicalNode(
            node_id,
            flower_id,
            0,
            NodeLifecycle.ACTIVE,
        )
        self._state = PrimitiveRuntimeState(
            mirror=CircuitMirrorState(MirrorState.SEEKING, .6, .8, .7, .2, .4),
            pressure=PressureState(node_id, 0, (), 0., None, None, 0, ()),
            force=ForceState(node_id, 0, 0),
            motion=NodeMotionState(
                node_id, 0, (0., 0.), (0., 0.), (0., 0.), 1., 1., .1, 0
            ),
            structure=StructuralState(
                node_id,
                0,
                StructuralRegime.STABLE,
                flower_id,
                0,
                1.,
                (),
            ),
            topology=TopologyState(
                0,
                0,
                (topology_node,),
                (),
                (FlowerTopology(flower_id, (0,), (node_id,)),),
            ),
        )

    @property
    def state(self) -> PrimitiveRuntimeState:
        return self._state

    def identity_snapshot(self) -> IdentityPressureSnapshot:
        pressure = self._state.pressure.total
        pressure_state = (
            IdentityPressureState.OVERLOADED
            if pressure >= 1.0
            else IdentityPressureState.REVEALED
            if pressure >= .25
            else IdentityPressureState.LATENT
        )
        resonance = IdentityResonanceSignature(
            self._state.mirror.resonance,
            .6,
            self._state.mirror.coherence,
            self._state.mirror.evidence,
            0.,
        )
        migration = IdentityMigrationDecision(
            False,
            0.,
            None,
            None,
            ("corridor_closed",),
        )
        return IdentityPressureSnapshot(
            self._state.pressure.node_id,
            self._state.pressure.node_id,
            pressure,
            pressure,
            1.,
            pressure_state,
            CollapseState.NONE,
            resonance,
            migration,
            0.,
            self._state.mirror.coherence,
            False,
            False,
        )

    @property
    def flower_topology(self) -> tuple[str, BasinTopology]:
        node = self._state.topology.nodes[0]
        return node.node_id, BasinTopology(
            node.node_id,
            node.flower_id or self._state.structure.home_flower_id,
            (),
        )

    def advance(self, node_id: str, input_id: str, world_tick: int) -> dict[str, Any]:
        if node_id != self._state.pressure.node_id:
            raise ValueError("runtime node_id mismatch")
        prior = self._state
        sequence = prior.pressure.sequence + 1
        evidence = EvidenceSummary(
            (input_id,),
            (node_id,),
            ("activation",),
            1.,
            1.,
            1.,
            1.,
        )
        mirror = reflect_circuit_mirror(
            prior.mirror,
            CircuitMirrorSignal(.8, .6, .7, .3, 0., evidence),
            ReflectionContext(f"reflection:{input_id}", node_id, sequence, world_tick),
            self.mirror_config,
        )
        elapsed_ticks = max(1, world_tick - prior.pressure.last_evaluated_at)
        pressure = evaluate_pressure(
            prior=prior.pressure,
            mirror_output=mirror.output,
            context=PressureContext(
                world_tick,
                elapsed_ticks,
                self.pressure_context.decay_policy,
                self.pressure_context.accumulation_policy,
                self.pressure_context.cancellation_policy,
            ),
        )
        force = evaluate_force(
            pressure,
            FieldState(world_tick, ()),
            NodeFieldState(node_id, prior.motion.position),
            prior.force,
            ForceContext(world_tick, *self.force_policies),
        )
        physics = integrate_node(
            prior.motion,
            force,
            NodePhysicsContext(
                world_tick,
                elapsed_ticks,
                TimePolicy(1.),
                AccelerationPolicy(1.),
                DampingPolicy(),
                VelocityPolicy(1.),
                ConstraintPolicy(),
                0.,
                0.,
                .001,
            ),
        )
        structure = evaluate_structure(
            node_id,
            pressure,
            force,
            physics,
            FlowerState(
                prior.structure.home_flower_id,
                (0., 0.),
                (1.,),
                1.,
            ),
            prior.structure,
            StructuralContext(
                world_tick,
                self.structural_thresholds,
                self.structural_windows,
            ),
        )
        topology = evaluate_topology(
            prior.topology,
            (structure,),
            TopologyContext(prior.topology.version, world_tick),
        )
        self._state = PrimitiveRuntimeState(
            mirror=mirror.next_state,
            pressure=pressure.resulting_state,
            force=ForceState(node_id, pressure.sequence, world_tick),
            motion=physics.resulting_state,
            structure=structure.resulting_state,
            topology=topology.resulting_state,
        )
        transition_id = f"transition:{world_tick}:{input_id}"
        return {
            "transitionId": transition_id,
            "worldTick": world_tick,
            "sourceEventIds": [input_id],
            "mirror": {
                "reflectionId": mirror.output.reflection_id,
                "sequence": mirror.output.sequence,
                "classification": mirror.output.classification.value,
                "transition": mirror.output.transition.value,
                "demandId": mirror.output.demand.demand_id if mirror.output.demand else None,
            },
            "pressure": {
                "sequence": pressure.sequence,
                "total": pressure.resulting_total,
                "delta": pressure.delta,
                "sourceDemands": list(pressure.resulting_state.source_demands),
            },
            "force": {
                "magnitude": force.effective_magnitude,
                "tension": force.tension,
            },
            "motion": {
                "position": list(physics.position),
                "velocity": list(physics.velocity),
                "distance": physics.distance,
                "class": physics.motion_class.value,
            },
            "structure": {
                "regime": structure.regime.value,
                "proposalCount": len(structure.proposals),
            },
            "topology": {
                "version": topology.resulting_state.version,
                "committed": topology.committed,
                "eventIds": [event.event_id for event in topology.events],
            },
        }


def aggregate_worldstate(runtimes: Mapping[str, PrimitiveRuntime], world_tick: int) -> dict[str, Any]:
    ordered = tuple(runtime for _, runtime in sorted(runtimes.items()))
    snapshots = tuple(runtime.identity_snapshot() for runtime in ordered)
    basins = dict(runtime.flower_topology for runtime in ordered)
    flowers: dict[str, tuple[str, ...]] = {}
    for basin_id, basin in basins.items():
        flowers.setdefault(basin.flower_id, tuple())
        flowers[basin.flower_id] += (basin_id,)
    topology = BasinFlowerTopology(
        {
            flower_id: BasinFlower(flower_id, basin_ids)
            for flower_id, basin_ids in flowers.items()
        },
        basins,
    )
    result = advance_worldstate(
        f"tick:{world_tick}",
        snapshots,
        topology,
        RuntimeFlowerAdapter(),
        RuntimeEraAdapter(),
        RuntimeEra(),
        WorldstateFields(.3, 0, .8, 1., 1., 1., 1., 1.),
    )
    return {
        "tickId": result.tick_id,
        "eraId": result.era_id,
        "symbolicWeather": result.symbolic_weather.value,
        "seasonalResonance": result.seasonal_resonance,
        "astralAlignment": result.astral_alignment,
        "turbulence": result.turbulence,
        "density": result.density,
        "drift": result.drift,
        "pressure": {
            "byFlower": dict(result.world_pressure_map.pressure_by_flower),
            "byBasin": dict(result.world_pressure_map.pressure_by_basin),
        },
        "resonance": {
            "byFlower": dict(result.world_resonance_map.resonance_by_flower),
            "byBasin": dict(result.world_resonance_map.resonance_by_basin),
        },
        "flowers": [
            {
                "flowerId": flower.flower_id,
                "basinGeometry": dict(flower.basin_geometry),
                "pressureProfile": dict(flower.pressure_profile),
                "resonanceProfile": dict(flower.resonance_profile),
                "uncertaintyProfile": dict(flower.uncertainty_profile),
                "collapseEvents": list(flower.collapse_events),
                "migrationFlows": list(flower.migration_flows),
            }
            for flower in result.flower_states
        ],
    }

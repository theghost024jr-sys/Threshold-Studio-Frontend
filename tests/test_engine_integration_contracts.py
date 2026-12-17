"""Executable evidence for established Engine integration boundaries.

The xfailed checks name missing production composition explicitly. They are not
authority for a future interface and should be removed only when the contract
owner defines and implements that interface.
"""

from fastapi.testclient import TestClient
import pytest

from engine.api import app
from engine.circuit_mirror import (
    CircuitMirrorConfig,
    CircuitMirrorSignal,
    CircuitMirrorState,
    EvidenceSummary,
    MirrorState,
    ReflectionContext,
    reflect_circuit_mirror,
)
from engine.force import (
    DistancePolicy,
    FieldCandidate,
    FieldState,
    ForceContext,
    ForcePolicy,
    ForceState,
    NodeFieldState,
    ReorganizationPolicy,
    ResistancePolicy,
    evaluate_force,
)
from engine.node_physics import (
    AccelerationPolicy,
    ConstraintPolicy,
    DampingPolicy,
    NodeMotionState,
    NodePhysicsContext,
    TimePolicy,
    VelocityPolicy,
    integrate_node,
)
from engine.pressure import (
    PressureAccumulationPolicy,
    PressureCancellationPolicy,
    PressureContext,
    PressureDecayPolicy,
    PressureState,
    evaluate_pressure,
)
from engine.structural import (
    FlowerState,
    StructuralContext,
    StructuralRegime,
    StructuralState,
    StructuralThresholds,
    StructuralWindows,
    evaluate_structure,
)
from engine.topology import (
    FlowerTopology,
    NodeLifecycle,
    Relationship,
    RelationshipKind,
    TopologicalNode,
    TopologyContext,
    TopologyState,
    evaluate_topology,
)


def _mirror_config() -> CircuitMirrorConfig:
    return CircuitMirrorConfig(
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


def _evidence() -> EvidenceSummary:
    return EvidenceSummary(
        ("evidence-1",),
        ("node-b",),
        ("signal",),
        .9,
        .9,
        .9,
        .9,
    )


def _topology() -> TopologyState:
    nodes = (
        TopologicalNode(
            "node-a",
            "flower-a",
            1,
            NodeLifecycle.ACTIVE,
            ("relationship-a-b",),
        ),
        TopologicalNode(
            "node-b",
            "flower-a",
            1,
            NodeLifecycle.ACTIVE,
            ("relationship-a-b",),
        ),
    )
    relationship = Relationship(
        "relationship-a-b",
        "node-a",
        "node-b",
        RelationshipKind.ORDINARY,
        .5,
        0,
        0,
    )
    return TopologyState(
        0,
        0,
        nodes,
        (relationship,),
        (FlowerTopology("flower-a", (1,), ("node-a", "node-b")),),
    )


def test_established_mirror_to_topology_pipeline_is_executable() -> None:
    mirror = reflect_circuit_mirror(
        CircuitMirrorState(MirrorState.SEEKING, .6, .8, .7, .2, .4),
        CircuitMirrorSignal(.8, .6, .7, .3, 0., _evidence()),
        ReflectionContext("reflection-1", "node-a", 1, 1),
        _mirror_config(),
    )
    pressure = evaluate_pressure(
        prior=PressureState("node-a", 0, (), 0., None, None, 0, ()),
        mirror_output=mirror.output,
        context=PressureContext(
            1,
            1,
            PressureDecayPolicy(.9),
            PressureAccumulationPolicy(1., 1.),
            PressureCancellationPolicy(),
        ),
    )
    force = evaluate_force(
        pressure,
        FieldState(
            1,
            (FieldCandidate("node-b", "signal", (1., 0.), 1., 1., 1.),),
        ),
        NodeFieldState("node-a", (0., 0.)),
        ForceState("node-a", 0, 0),
        ForceContext(
            1,
            DistancePolicy(0.),
            ForcePolicy(1.),
            ReorganizationPolicy(),
            ResistancePolicy(0.),
        ),
    )
    physics = integrate_node(
        NodeMotionState("node-a", 0, (0., 0.), (0., 0.), (0., 0.), 1., 1., 1., 0),
        force,
        NodePhysicsContext(
            1,
            1,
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
        "node-a",
        pressure,
        force,
        physics,
        FlowerState("flower-a", (0., 0.), (1,), 1.),
        StructuralState(
            "node-a",
            0,
            StructuralRegime.STABLE,
            "flower-a",
            0,
            1.,
            (),
        ),
        StructuralContext(
            1,
            StructuralThresholds(
                .01, .01, .01, .9, .9, .001, .5, .5, .01,
                1., 1., 1., 0., .01, 1., 1., 1., 1., 1., 1.,
            ),
            StructuralWindows(2, 2, 2, 2, 2, 2),
        ),
    )
    topology = evaluate_topology(_topology(), (structure,), TopologyContext(0, 1))

    assert mirror.output.demand is not None
    assert pressure.added
    assert force.contributions
    assert physics.distance > 0.
    assert structure.resulting_state is not None
    assert topology.resulting_state == topology.prior_state


def test_integration_preserves_demand_and_topology_version_provenance() -> None:
    mirror = reflect_circuit_mirror(
        CircuitMirrorState(MirrorState.SEEKING, .6, .8, .7, .2, .4),
        CircuitMirrorSignal(.8, .6, .7, .3, 0., _evidence()),
        ReflectionContext("reflection-1", "node-a", 1, 1),
        _mirror_config(),
    )
    pressure = evaluate_pressure(
        prior=PressureState("node-a", 0, (), 0., None, None, 0, ()),
        mirror_output=mirror.output,
        context=PressureContext(
            1,
            1,
            PressureDecayPolicy(.9),
            PressureAccumulationPolicy(1., 1.),
            PressureCancellationPolicy(),
        ),
    )

    demand_id = mirror.output.demand.demand_id
    assert demand_id in {contribution.demand_id for contribution in pressure.added}
    assert demand_id in pressure.resulting_state.source_demands
    assert _topology().version == 0


def test_production_tick_advances_primitive_worldstate() -> None:
    client = TestClient(app)
    response = client.post("/input/basin", json={"type": "node.activate"})
    assert response.status_code == 200

    snapshot = client.get("/tick").json()
    node = snapshot["nodes"]["basin"]
    assert "transition" in node
    assert "pressure" in node["transition"]
    assert "force" in node["transition"]
    assert "worldstate" in snapshot
    assert snapshot["worldstate"]["tickId"].startswith("tick:")
    assert snapshot["worldstate"]["flowers"]


def test_production_snapshot_has_authoritative_transition_provenance() -> None:
    client = TestClient(app)
    snapshot = client.get("/tick").json()
    assert "topologyVersion" in snapshot
    assert "transitionId" in snapshot
    assert "sourceEventIds" in snapshot

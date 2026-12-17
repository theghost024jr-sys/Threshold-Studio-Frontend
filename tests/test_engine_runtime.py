from engine.graph import Graph


def test_activation_advances_one_traceable_primitive_transition() -> None:
    graph = Graph(("node-a",), clock=lambda: 123.0)

    accepted = graph.apply_input("node-a", {"type": "node.activate"})
    snapshot = graph.tick()

    assert accepted["responded"] is True
    assert snapshot["sequence"] == 1
    assert len(snapshot["transitions"]) == 1
    transition = snapshot["transitions"][0]
    assert transition["sourceEventIds"] == ["input:1:node-a:0"]
    assert transition["mirror"]["classification"] == "compatible"
    assert transition["mirror"]["demandId"]
    assert transition["pressure"]["delta"] > 0.0
    assert transition["pressure"]["sourceDemands"] == [transition["mirror"]["demandId"]]
    assert transition["force"]["magnitude"] == 0.0
    assert transition["motion"]["distance"] == 0.0
    assert transition["structure"]["proposalCount"] == 0
    assert transition["topology"]["committed"] is False
    assert snapshot["nodes"]["node-a"]["transition"] == transition


def test_runtime_transition_survives_subsequent_snapshot_without_replaying() -> None:
    graph = Graph(("node-a",))
    graph.apply_input("node-a", {"type": "node.activate"})
    first = graph.tick()
    second = graph.tick()

    assert first["transitions"]
    assert second["transitions"] == []
    assert second["nodes"]["node-a"]["transition"] == first["nodes"]["node-a"]["transition"]


def test_recorded_only_input_and_repeated_activation_do_not_advance_runtime() -> None:
    graph = Graph(("node-a",))
    graph.apply_input("node-a", {"action": "select"})
    selection = graph.tick()

    graph.apply_input("node-a", {"type": "node.activate"})
    activation = graph.tick()
    graph.apply_input("node-a", {"type": "node.activate"})
    repeated = graph.tick()

    assert selection["transitions"] == []
    assert len(activation["transitions"]) == 1
    assert repeated["transitions"] == []
    assert repeated["nodes"]["node-a"]["transition"] == activation["nodes"]["node-a"]["transition"]


def test_worldstate_projects_runtime_state_deterministically() -> None:
    graph = Graph(("node-a",), clock=lambda: 123.0)
    graph.apply_input("node-a", {"type": "node.activate"})
    first = graph.tick()
    second = graph.tick()

    first_world = first["worldstate"]
    second_world = second["worldstate"]
    assert first_world["tickId"] == "tick:1"
    assert first_world["eraId"] == "runtime-era:0"
    assert first_world["pressure"]["byBasin"]["node-a"] > 0.0
    assert first_world["resonance"]["byBasin"]["node-a"] > 0.0
    assert first_world["flowers"][0]["flowerId"] == "runtime-flower:node-a"
    assert first_world["flowers"][0]["collapseEvents"] == []
    assert first_world["flowers"][0]["migrationFlows"] == []
    assert second["transitionId"] is None
    assert second["sourceEventIds"] == []
    assert second["topologyVersion"] == first["topologyVersion"]
    assert second_world["pressure"] == first_world["pressure"]
    assert second_world["resonance"] == first_world["resonance"]

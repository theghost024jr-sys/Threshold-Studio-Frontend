from fastapi.testclient import TestClient

from engine.api import app, create_graph, graph


client = TestClient(app)


def test_tick_returns_graph_snapshot() -> None:
    response = client.get("/tick")

    assert response.status_code == 200
    assert response.json()["sequence"] >= 1
    assert "nodes" in response.json()


def test_health_reports_current_authority_mode_and_sequence() -> None:
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert response.json()["persistence"] in {"journal", "memory"}
    assert response.json()["sequence"] == graph.sequence
    assert response.json()["canonicalNodes"] == len(graph.canonical_node_ids)


def test_configured_api_token_protects_runtime_requests(monkeypatch) -> None:
    monkeypatch.setenv("THRESHOLD_ENGINE_API_TOKEN", "server-secret")

    denied = client.get("/tick")
    health = client.get("/health", headers={"authorization": "Bearer server-secret"})

    assert denied.status_code == 403
    assert health.status_code == 200


def test_graph_factory_restores_configured_journal(tmp_path, monkeypatch) -> None:
    journal = tmp_path / "engine.jsonl"
    monkeypatch.setenv("THRESHOLD_ENGINE_JOURNAL", str(journal))
    first = create_graph()
    first.apply_input("basin", {"type": "node.activate"})
    first.tick()

    second = create_graph()
    snapshot = second.tick()

    assert snapshot["sequence"] == 2
    assert snapshot["nodes"]["basin"]["active"] is True
    assert snapshot["transitions"] == []
    assert snapshot["worldstate"] is not None


def test_node_state_returns_only_matching_authoritative_transition() -> None:
    node_id = "dialogues"
    graph.apply_input(node_id, {"type": "node.activate"})
    tick = graph.tick()
    transition_id = tick["nodes"][node_id]["transition"]["transitionId"]

    exact = client.get(
        f"/state/{node_id}",
        params={"transition_id": transition_id},
    )
    mismatched = client.get(
        f"/state/{node_id}",
        params={"transition_id": "transition:not-this"},
    )

    assert exact.status_code == 200
    assert exact.json()["transition"]["transitionId"] == transition_id
    assert mismatched.status_code == 404


def test_node_activation_is_applied_on_next_tick() -> None:
    response = client.post("/input/basin", json={"type": "node.activate"})

    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert response.json()["recorded"] is True
    assert response.json()["responded"] is True

    state = graph.tick()
    assert state["nodes"]["basin"]["active"] is True
    assert state["nodes"]["basin"]["lastInput"] == {"type": "node.activate"}
    assert state["inputs"][-1]["nodeId"] == "basin"


def test_rejects_unknown_nodes_and_legacy_activation_fields() -> None:
    unknown = client.post("/input/not-a-canonical-node", json={"type": "node.activate"})
    legacy = client.post("/input/basin", json={"click": True})

    assert unknown.status_code == 400
    assert unknown.json()["detail"] == "unknown canonical node_id: not-a-canonical-node"
    assert legacy.status_code == 400
    assert legacy.json()["detail"] == "legacy activation fields are not supported; use type 'node.activate'"


def test_activation_preserves_canonical_ontology_and_never_materializes_unknown_nodes() -> None:
    canonical_before = graph.canonical_node_ids
    runtime_before = graph.runtime_node_ids

    activated = client.post("/input/glyph_archive", json={"type": "node.activate"})
    unknown = client.post("/input/nonexistent-node", json={"type": "node.activate"})
    state = graph.tick()

    assert activated.status_code == 200
    assert state["nodes"]["glyph_archive"]["active"] is True
    assert state["nodes"]["glyph_archive"]["lastInput"] == {"type": "node.activate"}
    assert "glyph_archive" in graph.runtime_node_ids
    assert graph.canonical_node_ids == canonical_before
    assert graph.runtime_node_ids.issuperset(runtime_before)
    assert unknown.status_code == 400
    assert "nonexistent-node" not in graph.runtime_node_ids
    assert graph.canonical_node_ids == canonical_before


def test_allows_the_local_pages_frontend_origin() -> None:
    response = client.get("/tick", headers={"origin": "http://127.0.0.1:8788"})

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://127.0.0.1:8788"


def test_select_is_recorded_but_never_responds() -> None:
    response = client.post("/input/lagoon", json={"action": "select"})

    assert response.status_code == 200
    body = response.json()
    assert body["recorded"] is True
    assert body["responded"] is False
    assert body["reason"] == "recorded-only"

    state = graph.tick()
    assert state["nodes"]["lagoon"]["active"] is False
    assert state["nodes"]["lagoon"]["inputCount"] == 1


def test_repeated_activation_is_recorded_without_a_second_response() -> None:
    first = client.post("/input/herb_room", json={"type": "node.activate"})
    second = client.post("/input/herb_room", json={"type": "node.activate"})

    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json()["responded"] is True
    assert second.json()["responded"] is False
    assert second.json()["recorded"] is True
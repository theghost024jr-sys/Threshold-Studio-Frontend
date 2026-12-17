import json

import pytest

from engine.graph import Graph
from engine.transition_store import JsonTransitionStore, TransitionStoreError


def test_graph_replays_durable_transition_after_restart(tmp_path) -> None:
    path = tmp_path / "transitions.jsonl"
    first = Graph(("node-a",), transition_store=JsonTransitionStore(path), clock=lambda: 123.0)
    first.apply_input("node-a", {"type": "node.activate"})
    original = first.tick()

    restored = Graph(("node-a",), transition_store=JsonTransitionStore(path))
    snapshot = restored.tick()

    assert snapshot["sequence"] == 2
    assert snapshot["transitions"] == []
    assert snapshot["nodes"]["node-a"]["transition"] == original["nodes"]["node-a"]["transition"]
    assert snapshot["worldstate"] == original["worldstate"] | {
        "tickId": "tick:2",
    }


def test_transition_store_is_idempotent_for_duplicate_record(tmp_path) -> None:
    store = JsonTransitionStore(tmp_path / "transitions.jsonl")
    record = {
        "recordId": "one",
        "sequence": 1,
        "nodeId": "node-a",
        "inputId": "input:1:node-a:0",
        "input": {"type": "node.activate"},
        "receivedAt": 1.0,
        "transition": {"transitionId": "one"},
        "worldstate": None,
        "topologyVersion": 0,
    }

    store.append(record)
    store.append(record)

    assert store.load() == [record]
    assert len((tmp_path / "transitions.jsonl").read_text().splitlines()) == 1


def test_transition_store_rejects_corrupt_and_divergent_replay(tmp_path) -> None:
    path = tmp_path / "transitions.jsonl"
    path.write_text("{not-json}\n", encoding="utf-8")
    with pytest.raises(TransitionStoreError, match="unreadable"):
        Graph(("node-a",), transition_store=JsonTransitionStore(path))

    path.unlink()
    graph = Graph(("node-a",), transition_store=JsonTransitionStore(path))
    graph.apply_input("node-a", {"type": "node.activate"})
    graph.tick()
    record = json.loads(path.read_text().splitlines()[0])
    record["transition"]["pressure"]["total"] = 0.0
    path.write_text(json.dumps(record) + "\n", encoding="utf-8")

    with pytest.raises(TransitionStoreError, match="diverged"):
        Graph(("node-a",), transition_store=JsonTransitionStore(path))

from __future__ import annotations

from copy import deepcopy
from threading import RLock
from time import time
from typing import Any, Callable, Collection

from .runtime import PrimitiveRuntime, aggregate_worldstate
from .transition_store import JsonTransitionStore, transition_records


class Graph:
    """Authoritative, process-local state for the Threshold field."""

    def __init__(
        self,
        node_ids: Collection[str],
        clock: Callable[[], float] = time,
        transition_store: JsonTransitionStore | None = None,
    ) -> None:
        self._clock = clock
        self._lock = RLock()
        self._sequence = 0
        self._node_ids = frozenset(node_id.strip() for node_id in node_ids if node_id.strip())
        self._nodes: dict[str, dict[str, Any]] = {}
        self._pending_inputs: list[dict[str, Any]] = []
        self._runtimes: dict[str, PrimitiveRuntime] = {}
        self._transition_store = transition_store
        if transition_store:
            for record in transition_store.load():
                node_id = record["nodeId"]
                runtime = PrimitiveRuntime(node_id)
                runtime = self._runtimes.setdefault(node_id, runtime)
                transition = runtime.advance(
                    node_id,
                    record["inputId"],
                    record["sequence"],
                )
                if transition != record["transition"]:
                    from .transition_store import TransitionStoreError
                    raise TransitionStoreError(
                        f"transition replay diverged: {record['recordId']}"
                    )
                if record["sequence"] <= self._sequence:
                    from .transition_store import TransitionStoreError
                    raise TransitionStoreError("transition journal sequence regressed")
                self._sequence = record["sequence"]
                self._nodes[node_id] = {
                    "id": node_id,
                    "active": True,
                    "inputCount": record.get("inputCount", 1),
                    "lastInput": deepcopy(record["input"]),
                    "updatedAt": record["receivedAt"],
                    "transition": deepcopy(transition),
                }

    def apply_input(self, node_id: str, data: dict[str, Any]) -> dict[str, Any]:
        normalized_id = node_id.strip()
        if not normalized_id:
            raise ValueError("node_id must not be empty")
        if normalized_id not in self._node_ids:
            raise ValueError(f"unknown canonical node_id: {normalized_id}")
        if "click" in data or "active" in data:
            raise ValueError("legacy activation fields are not supported; use type 'node.activate'")

        received_at = self._clock()
        with self._lock:
            node = self._nodes.setdefault(
                normalized_id,
                {"id": normalized_id, "active": False, "inputCount": 0},
            )
            responded = False
            if data.get("type") == "node.activate" and node["active"] is not True:
                node["active"] = True
                responded = True
            node["inputCount"] += 1
            node["lastInput"] = deepcopy(data)
            node["updatedAt"] = received_at
            self._pending_inputs.append(
                {
                    "nodeId": normalized_id,
                    "data": deepcopy(data),
                    "receivedAt": received_at,
                    "advanceRuntime": responded,
                }
            )
            return {
                "status": "ok",
                "recorded": True,
                "responded": responded,
                "reason": "state-changed" if responded else "recorded-only",
            }

    @property
    def canonical_node_ids(self) -> frozenset[str]:
        return self._node_ids

    @property
    def sequence(self) -> int:
        with self._lock:
            return self._sequence

    def snapshot_for_node(self, node_id: str) -> dict[str, Any] | None:
        with self._lock:
            node = self._nodes.get(node_id)
            if not node:
                return None
            snapshot = {
                "sequence": self._sequence,
                "node": deepcopy(node),
                "topologyVersion": (
                    self._runtimes[node_id].state.topology.version
                    if node_id in self._runtimes
                    else 0
                ),
            }
            if node_id in self._runtimes:
                snapshot["worldstate"] = aggregate_worldstate(
                    self._runtimes,
                    self._sequence,
                )
            else:
                snapshot["worldstate"] = None
            return snapshot

    def transition_for_node(
        self,
        node_id: str,
        transition_id: str | None = None,
    ) -> dict[str, Any] | None:
        snapshot = self.snapshot_for_node(node_id)
        if not snapshot:
            return None
        transition = snapshot["node"].get("transition")
        if not transition:
            return None
        if transition_id and transition.get("transitionId") != transition_id:
            return None
        return {
            "nodeId": node_id,
            "sequence": snapshot["sequence"],
            "topologyVersion": snapshot["topologyVersion"],
            "transition": transition,
            "worldstate": snapshot["worldstate"],
        }

    @property
    def runtime_node_ids(self) -> frozenset[str]:
        with self._lock:
            return frozenset(self._nodes)

    def tick(self) -> dict[str, Any]:
        with self._lock:
            self._sequence += 1
            transitions = []
            for pending in self._pending_inputs:
                if not pending.get("advanceRuntime"):
                    continue
                node_id = pending["nodeId"]
                input_id = f"input:{self._sequence}:{node_id}:{len(transitions)}"
                runtime = self._runtimes.setdefault(node_id, PrimitiveRuntime(node_id))
                transition = runtime.advance(node_id, input_id, self._sequence)
                transitions.append(transition)
                node = self._nodes.setdefault(
                    node_id,
                    {"id": node_id, "active": False, "inputCount": 0},
                )
                node["transition"] = deepcopy(transition)
            snapshot = {
                "sequence": self._sequence,
                "timestamp": self._clock(),
                "nodes": deepcopy(self._nodes),
                "inputs": deepcopy(self._pending_inputs),
                "transitions": deepcopy(transitions),
            }
            if self._runtimes:
                snapshot["worldstate"] = aggregate_worldstate(
                    self._runtimes,
                    self._sequence,
                )
                snapshot["topologyVersion"] = max(
                    runtime.state.topology.version
                    for runtime in self._runtimes.values()
                )
            else:
                snapshot["worldstate"] = None
                snapshot["topologyVersion"] = 0
            snapshot["transitionId"] = (
                transitions[-1]["transitionId"] if transitions else None
            )
            snapshot["sourceEventIds"] = [
                source_id
                for transition in transitions
                for source_id in transition["sourceEventIds"]
            ]
            if self._transition_store and transitions:
                for record in transition_records(
                    self._sequence,
                    self._nodes,
                    self._pending_inputs,
                    transitions,
                    snapshot["worldstate"],
                    snapshot["topologyVersion"],
                ):
                    self._transition_store.append(record)
            self._pending_inputs.clear()
            return snapshot

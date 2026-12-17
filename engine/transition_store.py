"""Append-only local transition journal and deterministic replay helpers."""
from __future__ import annotations

from copy import deepcopy
import hashlib
import json
import os
from pathlib import Path
from typing import Any, Iterable


class TransitionStoreError(RuntimeError):
    pass


class JsonTransitionStore:
    """A small durable store for one Engine graph.

    Production hosting may replace this implementation behind the same methods.
    """

    def __init__(self, path: str | Path) -> None:
        self.path = Path(path)

    @staticmethod
    def _canonical_bytes(record: Any) -> bytes:
        return json.dumps(
            record,
            sort_keys=True,
            separators=(",", ":"),
            ensure_ascii=False,
        ).encode("utf-8")

    @classmethod
    def record_id(cls, input_id: str, transition: dict[str, Any]) -> str:
        return hashlib.sha256(
            cls._canonical_bytes({"inputId": input_id, "transition": transition})
        ).hexdigest()

    def append(self, record: dict[str, Any]) -> None:
        record_id = str(record.get("recordId", ""))
        if not record_id:
            raise TransitionStoreError("transition record requires recordId")
        existing = {item["recordId"]: item for item in self.load()}
        if record_id in existing:
            if existing[record_id] != record:
                raise TransitionStoreError(
                    f"transition record identity collision: {record_id}"
                )
            return
        self.path.parent.mkdir(parents=True, exist_ok=True)
        encoded = self._canonical_bytes(record)
        with self.path.open("ab") as journal:
            journal.write(encoded + b"\n")
            journal.flush()
            os.fsync(journal.fileno())

    def load(self) -> list[dict[str, Any]]:
        if not self.path.exists():
            return []
        records: list[dict[str, Any]] = []
        try:
            with self.path.open("r", encoding="utf-8") as journal:
                for line_number, line in enumerate(journal, 1):
                    if not line.strip():
                        continue
                    record = json.loads(line)
                    if not isinstance(record, dict):
                        raise ValueError("record is not an object")
                    records.append(record)
        except (OSError, UnicodeError, json.JSONDecodeError, ValueError) as error:
            raise TransitionStoreError(
                f"transition journal is unreadable at line {locals().get('line_number', 0)}"
            ) from error
        seen: set[str] = set()
        for record in records:
            record_id = record.get("recordId")
            if not isinstance(record_id, str) or not record_id:
                raise TransitionStoreError("transition journal record lacks recordId")
            if record_id in seen:
                raise TransitionStoreError(
                    f"transition journal contains duplicate recordId: {record_id}"
                )
            seen.add(record_id)
        return records

    def replay(self) -> dict[str, Any]:
        records = self.load()
        nodes: dict[str, dict[str, Any]] = {}
        sequence = 0
        worldstate = None
        topology_version = 0
        for record in records:
            if not isinstance(record.get("nodeId"), str):
                raise TransitionStoreError("transition record lacks nodeId")
            if not isinstance(record.get("sequence"), int) or record["sequence"] <= 0:
                raise TransitionStoreError("transition record lacks positive sequence")
            if record["sequence"] <= sequence:
                raise TransitionStoreError("transition journal sequence regressed")
            sequence = record["sequence"]
            node_id = record["nodeId"]
            node = nodes.setdefault(
                node_id,
                {"id": node_id, "active": True, "inputCount": 0},
            )
            node["inputCount"] += 1
            node["lastInput"] = deepcopy(record.get("input"))
            node["updatedAt"] = record.get("receivedAt")
            node["transition"] = deepcopy(record.get("transition"))
            worldstate = deepcopy(record.get("worldstate"))
            topology_version = int(
                record.get("topologyVersion", topology_version)
            )
        return {
            "sequence": sequence,
            "nodes": nodes,
            "worldstate": worldstate,
            "topologyVersion": topology_version,
        }


def transition_records(
    sequence: int,
    nodes: dict[str, dict[str, Any]],
    inputs: Iterable[dict[str, Any]],
    transitions: list[dict[str, Any]],
    worldstate: dict[str, Any] | None,
    topology_version: int,
) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    for transition in transitions:
        source_ids = transition.get("sourceEventIds", ())
        input_id = source_ids[0] if source_ids else ""
        pending = next(
            (
                item
                for item in inputs
                if item.get("advanceRuntime")
                and f"input:{sequence}:{item.get('nodeId')}:{len(records)}" == input_id
            ),
            None,
        )
        if pending is None:
            raise TransitionStoreError(
                f"transition has no matching accepted input: {input_id}"
            )
        node_id = str(pending["nodeId"])
        record = {
            "recordId": JsonTransitionStore.record_id(input_id, transition),
            "sequence": sequence,
            "nodeId": node_id,
            "inputId": input_id,
            "input": deepcopy(pending["data"]),
            "inputCount": nodes[node_id]["inputCount"],
            "receivedAt": pending["receivedAt"],
            "transition": deepcopy(transition),
            "worldstate": deepcopy(worldstate),
            "topologyVersion": topology_version,
        }
        records.append(record)
    return records

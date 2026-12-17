import json
import os
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware

from engine.graph import Graph
from engine.transition_store import JsonTransitionStore

app = FastAPI(title="Threshold Engine", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:8000",
        "http://localhost:8000",
        "http://127.0.0.1:8788",
        "http://localhost:8788",
        "https://www.thresholdstudiowebsite.org",
        "https://threshold-studio-frontend.pages.dev",
    ],
    allow_methods=["GET", "POST"],
    allow_headers=["content-type"],
)

def load_canonical_node_ids() -> frozenset[str]:
    repository_root = Path(__file__).resolve().parents[1]
    registry_path = repository_root / "website" / "data" / "threshold-vault.json"
    topology_path = repository_root / "website" / "config" / "world-topology.json"
    try:
        registry = json.loads(registry_path.read_text(encoding="utf-8"))
        topology = json.loads(topology_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise RuntimeError(
            f"unable to load canonical node registry: {registry_path}, {topology_path}"
        ) from error

    document_node_ids = {
        str(node.get("id", "")).strip()
        for node in registry.get("nodes", [])
        if isinstance(node, dict) and str(node.get("id", "")).strip()
    }
    topology_node_ids = {
        str(place.get("id", "")).strip()
        for place in topology.get("places", [])
        if isinstance(place, dict) and str(place.get("id", "")).strip()
    }
    node_ids = frozenset(document_node_ids | topology_node_ids)
    if not node_ids:
        raise RuntimeError(f"canonical node registry contains no node IDs: {registry_path}")
    return node_ids


def create_graph() -> Graph:
    journal_path = os.environ.get("THRESHOLD_ENGINE_JOURNAL")
    store = JsonTransitionStore(journal_path) if journal_path else None
    return Graph(load_canonical_node_ids(), transition_store=store)


graph = create_graph()


def require_engine_authorization(request: Request) -> None:
    expected = os.environ.get("THRESHOLD_ENGINE_API_TOKEN")
    if not expected:
        return
    supplied = request.headers.get("authorization")
    if supplied != f"Bearer {expected}":
        raise HTTPException(status_code=403, detail="Engine authorization required")


@app.get("/health")
def health(request: Request) -> dict[str, Any]:
    require_engine_authorization(request)
    return {
        "status": "ok",
        "persistence": "journal" if os.environ.get("THRESHOLD_ENGINE_JOURNAL") else "memory",
        "sequence": graph.sequence,
        "canonicalNodes": len(graph.canonical_node_ids),
    }


@app.get("/tick")
def tick(request: Request) -> dict[str, Any]:
    require_engine_authorization(request)
    return graph.tick()

@app.get("/state/{node_id}")
def node_state(node_id: str, request: Request, transition_id: str | None = None) -> dict[str, Any]:
    require_engine_authorization(request)
    state = graph.transition_for_node(node_id, transition_id)
    if state is None:
        raise HTTPException(status_code=404, detail="authoritative node state not found")
    return state


@app.post("/input/{node_id}")
def input_node(node_id: str, data: dict[str, Any], request: Request) -> dict[str, Any]:
    require_engine_authorization(request)
    try:
        return graph.apply_input(node_id, data)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
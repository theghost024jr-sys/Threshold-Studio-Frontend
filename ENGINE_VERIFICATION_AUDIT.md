# Threshold Engine Verification Audit

**Status:** Read-only implementation audit  
**Scope:** Python Engine, repository contracts, tests, and directly connected browser/API interfaces  
**Verification:** `python -m pytest tests -q` — 263 passed

## Executive finding

Threshold has a substantial set of deterministic Python primitives, including tested local physics, identity, player, Warden, uncertainty, recovery-policy, and topology operations. The central return-loop path also executes end-to-end in test harnesses.

That is not the same as a live integrated world Engine. The FastAPI runtime currently exposes a small process-local `Graph` that records node inputs and toggles an `active` flag. Its `/tick` and `/input/{node_id}` routes do not call the Circuit Mirror, pressure, force, node-physics, structural, topology, or worldstate-driver mechanisms. The repository’s Meta-Engine contract explicitly describes the current surface as standalone primitives and marks system composition as future work.

**Bottom line:** primitive behavior is demonstrably alive; the documented causal pipeline is demonstrably composable in tests; the application runtime is not yet that pipeline. Focused runtime probes confirmed topology proposal-handling defects and exposed an unresolved demand-resolution provenance question, detailed below.

## Evidence boundary and audit-retirement handling

This report uses repository sources: `README.md`, `THRESHOLD-META-ENGINE-CONTRACT.md`, `REPOSITORY_CONTRACT.md`, Python Engine modules, tests, and the browser Engine interface. I did not inspect the vault because Doug’s current authorized reading list and note statuses were not available.

The chat-visible retirement rule is applied narrowly: a retired finding is not reopened without a recorded trigger or material evidence change; repeating the same failure under unchanged conditions is not a trigger; preserve the original closure. This run produced no failing Python tests and does not reopen a prior finding. A vault-ledger check for previously retired Engine findings remains pending Doug’s list.

## Implemented and tested mechanisms

The Meta-Engine contract identifies these as current primitives, not as proof of a complete integrated simulation. The corresponding source modules contain callable implementations; focused tests exercise the listed behavior. Passing tests demonstrate the covered examples, not completeness.

| Mechanism family | Implemented surface | Evidence and test coverage |
|---|---|---|
| Local field and identity mechanics | Metabolism, slit intake, pressure and orbit calculations; identity pressure, resonance, migration, collapse, and snapshots; basins, clusters, halo, cascades, storms, immunity, and spirit effects. | `engine/metabolism.py`, `engine/identity_*.py`, `engine/basins.py`, `engine/clusters.py`, `engine/halo.py`, `engine/cascades.py`, `engine/storms.py`, `engine/immunity.py`, and `engine/spirit.py`; focused tests include `test_metabolism.py`, `test_identity_pressure.py`, `test_identity_resonance.py`, `test_identity_migration.py`, `test_identity_collapse.py`, `test_basins.py`, `test_clusters.py`, `test_halo.py`, `test_cascades.py`, `test_storms.py`, `test_immunity.py`, and `test_spirit.py`. |
| Evidence-to-topology return loop | Circuit Mirror reflection and demand; provenance-preserving pressure; Field-supported force; node motion; structural proposals; atomic topology evaluation. | `README.md` documents the order and boundaries. `test_return_loop.py` runs supported, resolving, persistent, and insufficient-evidence paths. `test_fib_flower_scenario_001.py` runs a deterministic six-tick scenario. These are test compositions, not calls made by the FastAPI application. |
| Player, Flower, Garden, and era behavior | Player influence and contracts; capabilities, interference, weights, catalysis; Flower interaction, Garden cycles/equilibrium/evolution/navigation; era and narrative classification. | Implementations are in the corresponding `engine/` modules; representative tests include `test_players.py`, `test_weights.py`, `test_interference.py`, `test_catalysis.py`, `test_garden.py`, `test_cycles.py`, `test_equilibrium.py`, `test_evolution.py`, `test_navigation.py`, `test_eras.py`, `test_era_mechanics.py`, `test_narrative.py`, and `test_narrative_arcs.py`. |
| Warden, elevation, uncertainty, and recovery policy | Agataga Sense; Warden activation/stances; boundary elevation; unresolved fields, uncertainty stabilization, coherence recovery, soft elevation, hesitation resolution; typed error and recovery decisions. | `test_agataga.py`, `test_warden.py`, `test_warden_activation.py`, `test_warden_stances.py`, `test_boundary_elevation.py`, `test_unresolved.py`, `test_uncertainty.py`, `test_uncertainty_dynamics.py`, `test_coherence_recovery.py`, and `test_recovery.py`. `recover()` returns a policy decision; it does not itself execute a retry, replay, rebuild, or quarantine. |
| Worldstate aggregation | `advance_worldstate()` aggregates identity snapshots and delegates geometry, collapse, migration, and era work through adapter protocols. It returns an immutable snapshot. | `test_worldstate_driver.py` exercises aggregation and invalid-basin rejection. Its `FlowerAdapter` and `EraAdapter` are test implementations; no production adapter/caller was found. |
| HTTP node interface | FastAPI loads canonical node IDs, serves a graph snapshot, and records or activates inputs in a process-local `Graph`. | `test_engine_api.py` exercises both routes, canonical-ID rejection, selection recording, activation, and CORS. This is the runtime that the browser interface calls. |

`engine/contracts.py` contains page-render-job `TypedDict`s, not an Engine primitive registry or system schema. `engine/__init__.py` re-exports many primitives but does not compose or schedule them.

## Runtime trace

1. `engine/api.py` constructs one module-level `Graph` using canonical node IDs from `website/data/threshold-vault.json`.
2. `GET /tick` calls `graph.tick()`. It increments a sequence and returns the current in-memory nodes and pending inputs, then clears the pending-input list.
3. `POST /input/{node_id}` calls `graph.apply_input()`. It rejects noncanonical IDs and legacy `click`/`active` fields. `type: "node.activate"` flips the node’s `active` flag; other accepted payloads are recorded without a world simulation response.
4. The browser `engine-interface.js` defaults to `http://127.0.0.1:8000` and calls those two routes. Its client-side contract limits supported payloads, but the Python API accepts a generic dictionary. A direct TestClient probe of `{"type":"unrecognized.action"}` returned HTTP 200 with `recorded-only`.
5. The graph’s state is process-local; no durable state store or event journal is involved in this API path. The repository exposes no production startup/composition path that connects the primitive return loop to these routes.

The repository interface contract describes `node.activate` and `{action: "select"}` as the supported schemas. Because server-side validation accepts other dictionaries as recorded-only inputs, client-side validation is currently stricter than the API boundary.

## Documented targets versus current behavior

`THRESHOLD-META-ENGINE-CONTRACT.md` expressly says that the current Python surface is standalone deterministic primitives. It also says the repository does not yet run one complete integrated world simulation, produce new Engines, host an authoritative multiplayer system, or publish a Meta-Engine API.

The contract lists the following as **architectural targets, not current behavior**: a versioned primitive registry; a declarative system-definition schema; a composer and dependency resolver; generated-system snapshot/event schemas; a formal Echo propagation clock; transition provenance records; and contradiction-detection tooling. I found no implementation of those targets in the inspected Engine source.

No literal `TODO`, `NotImplementedError`, or explicit `stub` markers were found in the Python Engine scan. That absence is not evidence that the full system is implemented. The clearest simulated collaborators are the test-only worldstate adapters; the six-tick return-loop scenario is also a test harness rather than the application runtime.

## Additional runtime findings and contract question

These behaviors were reproduced independently. Existing tests either avoid the topology inputs or do not assert the intended multi-demand relief semantics; one scenario test deliberately detects missing lineage without specifying how resolution should behave. The topology cases conflict with the repository's stated validation/event contract. The pressure case is confirmed behavior, but the intended resolution scope is not specified clearly enough to classify it as a defect.

### Topology proposal validation and event semantics are inconsistent

- **Actual implementation:** `_validate()` accepts `FRACTURE_PROPAGATION` after the generic known/live-node checks. `_apply()` has no fracture branch, while `_event()` falls back to `RELATIONSHIP_WEAKENED` for unhandled proposal types. Separately, `_validate()` does not validate the target relationship for `WEAKEN_RELATIONSHIP`; `_apply()` indexes it directly.
- **Runtime evidence:** a focused Pylance execution submitted a fracture proposal and got `committed=True`, an unchanged node state, and a `relationship_weakened` event. Submitting a weaken proposal with a missing relationship ID raised `KeyError`.
- **Contract/test evidence:** `README.md` says Topology Authority validates legality, checks global invariants, and commits atomic successor states with immutable events; its recovery contract allows an invalid topology candidate to abort atomically. `test_topology.py` covers anchor commitment and stale-version rejection, but not fracture proposals or missing weaken targets. Return-loop tests only assert that fracture proposals are absent from their selected scenarios.
- **Classification:** confirmed implementation defect. The fracture proposal is represented as a committed event despite no corresponding state transition, and malformed weaken input bypasses validation and raises during apply.
- **Missing behavior:** explicit legality checks for relationship targets and defined transaction/event semantics for fracture proposals. Do not invent a fracture mutation.
- **Next investigation:** establish authorized fracture semantics, then add focused tests for supported fracture outcomes and malformed relationship targets before changing topology behavior.

### Shared-dimension pressure relief has unresolved demand identity semantics

- **Actual implementation:** `_relieve_components()` matches by discrepancy dimension, reduces the whole component, and records every `component.source_demands` ID as resolved. `reflect_circuit_mirror()` produces a `RESOLUTION_ACHIEVED` output without `demand_lineage`, even when the prior Mirror state has an active demand ID.
- **Contract evidence:** `README.md` calls pressure provenance-preserving and distinguishes active resolution relief from decay, but does not state whether resolving one dimensional discrepancy resolves every demand aggregated into that component. `DemandLineageRelation.RESOLVES` is supported by the schema, but is optional on `MirrorOutput`.
- **Runtime evidence:** a focused probe resolved `demand:reflection-1` while the same pressure component also contained `demand-unrelated`; `PressureRelief.resolved_demand_ids` contained both. The resolution output's `demand_lineage` was `None`.
- **Test evidence:** `test_resolution_actively_relieves_matching_pressure_components` exercises a single-demand component. `test_fib_flower_scenario_001_diff.py::test_repeated_observation_does_not_establish_persistent_identity` deliberately raises when a later reflection gets a new demand ID without explicit lineage. `test_demand_lineage.py` validates manually supplied resolving lineage, while `test_circuit_mirror.py::test_resolution_reports_delta_and_clears_demand` does not require the producer to emit it.
- **Classification:** confirmed behavior; correctness status requires a contract ruling. The probe demonstrates broad dimension-level attribution, but the repository does not yet settle whether this is intended resolution scope or a provenance defect.
- **Open question:** should a resolution clear all pressure demands on a matched dimension, or only demand identities explicitly resolved by Mirror lineage? If partial relief is intended, how should the unresolved portion of a shared component be represented?
- **Next investigation:** request the authorized Engine reading list/ruling before changing relief or lineage behavior; then add a multi-demand test for the settled semantics.

### Caller trace

Pylance references for `reflect_circuit_mirror()`, `evaluate_pressure()`, and `evaluate_topology()` point to test callers only: the return-loop and Fib Flower scenario compositions, focused primitive tests, and recovery tests. No production Engine/API caller is present in those reference results. This is consistent with the earlier runtime finding that the FastAPI `Graph` path does not execute the return loop.

## Five highest-impact integration gaps

### 1. The application runtime does not execute the Engine return loop

- **Contract:** `README.md` defines the causal path from contact through topology authority and authoritative world state.
- **Actual implementation:** the API delegates only to `Graph`; the primitive functions are separate callable modules.
- **Runtime/test evidence:** `test_engine_api.py` verifies graph input and snapshots; `test_return_loop.py` separately composes the primitives. Code references show `advance_worldstate()` is called only from its test (apart from its package re-export), and `evaluate_topology()`/`reflect_circuit_mirror()` are used in tests rather than the API path.
- **Missing behavior:** a production tick runner that supplies evidence, carries each resulting state forward, connects the primitive layers, and returns their authoritative result.
- **Next investigation:** define the intended Engine runtime entrypoint and state ownership from authorized contracts, then trace each pipeline stage into it before implementation.

### 2. State durability and recovery execution are absent from the exposed runtime

- **Contract:** the README’s recovery rules require causal recovery from trustworthy checkpoints and deterministic rebuilds; the recovery module defines decisions such as retry, re-evaluate, rebuild, quarantine, and halt.
- **Actual implementation:** `Graph` holds mutable state in process memory. `recover()` selects and returns an action; it does not execute the action, persist checkpoints, replay history, or rebuild state.
- **Runtime/test evidence:** `graph.py` has only in-memory dictionaries/lists and clears pending inputs on tick. In `test_recovery.py`, the `_replay()` helper is defined in the test itself; it is not an Engine replay implementation.
- **Missing behavior:** a documented, implemented persistence/checkpoint/history boundary and the executor that applies recovery decisions.
- **Next investigation:** establish the authorized storage and event-history contract before choosing or adding a persistence mechanism.

### 3. Worldstate orchestration has an adapter seam, not production collaborators

- **Contract:** the Engine contract presents snapshots, Flowers, and worldstate as part of the current primitive surface, while keeping transitions explicit.
- **Actual implementation:** `advance_worldstate()` aggregates already-computed snapshots and calls `FlowerWorldstateAdapter`/`EraWorldstateAdapter` protocols. It does not construct those snapshots from raw contact or provide concrete adapters.
- **Runtime/test evidence:** code references show no production caller; `test_worldstate_driver.py` supplies the only concrete adapters found.
- **Missing behavior:** an authorized production adapter set and a defined, connected transition sequence.
- **Next investigation:** recover the intended adapter responsibilities and transition order from Doug’s reading list before treating the test adapters as doctrine.

### 4. The Meta-Engine is still a documented target

- **Contract:** the Meta-Engine contract explicitly identifies the registry, schema, composer, dependency resolver, generated-system records, and provenance tooling as future targets.
- **Actual implementation:** standalone primitives and an unrelated website build graph exist; `engine/build-graph.json` is a build-time website dependency graph, not an Engine primitive registry/composer.
- **Runtime/test evidence:** no Engine source or tests implement the listed target capabilities.
- **Missing behavior:** the target layer as enumerated by the contract.
- **Next investigation:** decide which target is authorized and sufficiently specified to implement; do not infer a composer from existing module imports or the website build graph.

### 5. The server does not enforce the documented input schema

- **Contract:** `REPOSITORY_CONTRACT.md` specifies only node selection and canonical node activation inputs.
- **Actual implementation:** the FastAPI route accepts `dict[str, Any]`; `Graph.apply_input()` rejects two legacy keys but otherwise records unrecognized payloads.
- **Runtime/test evidence:** a direct request with `{"type":"unrecognized.action"}` returned HTTP 200, `recorded: true`, and `responded: false`. Existing tests cover supported selection/activation and legacy-field rejection, not unknown action rejection.
- **Missing behavior:** server-side validation that accepts only the contract’s exact input shapes and rejects unsupported payloads.
- **Next investigation:** confirm the intended rejection response and compatibility requirements, then add narrow API tests before tightening validation.

## Verification record

- `python -m pytest tests -q` — **263 passed in 18.64s**.
- `python -m pytest tests/test_topology.py tests/test_pressure.py tests/test_circuit_mirror.py tests/test_demand_lineage.py tests/test_fib_flower_scenario_001_diff.py tests/test_return_loop.py -q` — **73 passed in 5.15s**.
- `python -m pytest tests/test_node_physics.py tests/test_navigation.py tests/test_uncertainty.py tests/test_force.py -q` — **14 passed in 4.96s**.
- `test_fib_flower_scenario_001_diff.py::test_repeated_observation_does_not_establish_persistent_identity` confirms missing lineage is detected as a provenance error in that scenario; it does not prescribe automatic identity persistence.
- Read the Engine API, graph, worldstate driver/snapshot, recovery, player-contract, and package-export implementations.
- Compared the runtime routes with the browser Engine interface and the repository’s Engine contracts.
- Used symbol references to distinguish production callers from test-only compositions.
- Confirmed the direct API behavior for an unrecognized action using FastAPI `TestClient`.
- Used focused Pylance runtime probes to verify fracture proposal handling, invalid weaken targets, resolution lineage, and multi-demand pressure relief.
- No Engine source, tests, or vault files were changed; the standalone visualization experiment is separate from the audit.

## Parallel follow-up investigations

These read-only checks extend the earlier audit. They did not inspect vault material.

### Engine math and edge-condition candidates

These behaviors were reproduced and traced through their consumers. They are not all established defects:

| Candidate | Reproduction and observed outcome | Downstream effect and classification |
|---|---|---|
| Force replay | Integrating a force with `pressure_sequence=1`, tick 2, and vector `(0.6321205588, 0)` against a node at sequence 1 / last tick 1 accepts it and moves the node by that vector. `integrate_node()` rejects lower sequences but permits equality. | Physics can feed motion into structural observations in the test return-loop composition, but no production caller consumes the pipeline. Tests cover lower sequences, not replay/equality. Whether a force must be consumed once is unresolved. |
| Basin-rim crossing | A `PlayerTopologyPosition` with pressure `.8` in basin `"new"`, previous pressure `.2`, and rim `.5` returns `crossed_basin_rim=True`; the function receives no previous basin ID. | Only tests call `navigate_garden()`; no downstream Engine transition consumes the boolean. Whether crossing requires same-basin continuity is unresolved. |
| Uncertainty coefficients | Unresolved `.8`, threshold `.5`, and four coefficients of `1` return `defers_resolution=True` and damping fields `.8`; the evaluator does not change any state. | No Engine/test caller consumes these values. README calls them bounded damping values but does not define whether they represent damping amount or retention. Multiplication is documented behavior; downstream use is unresolved. |
| Force candidate skips | An attractive component with an invalid candidate yields no force contribution and an undirected load with reason `NO_VALID_RELATIONSHIP`; zero-distance candidates also produce no direction. | Structural evaluation records gross/effective force and tension but does not inspect `undirected_load`. Skip behavior is confirmed; distinct diagnostics are a contract question. |

These are investigation candidates, not implementation instructions. Do not change behavior until the relevant semantics are established.

### Repository contract collision check

A bounded comparison of `README.md`, `THRESHOLD-META-ENGINE-CONTRACT.md`, `REPOSITORY_CONTRACT.md`, selected Engine implementations, and their tests found no strong explicit contradiction. The Meta-Engine contract's standalone-primitives scope is compatible with the README's module-level descriptions; the checked metabolism law also matched implementation and test behavior. This is not a vault-wide or exhaustive repository collision audit.

### Production runtime accountability

- The API loads canonical IDs from `website/data/threshold-vault.json`; `GET /tick` and `POST /input/{node_id}` delegate to the module-level Graph.
- Browser `engine-interface.js` calls those routes. `node-field.js` submits selection; `node-editor.js` submits selection or validated activation. The main-hub adapter distinguishes unavailable, rejected, recorded-only, and state-changed outcomes.
- Client validation restricts selection to `{action: "select"}` and checks canonical activation IDs, while server input handling accepts other dictionaries as record-only unless separately rejected. Existing browser tests mock `fetch`; they do not prove live browser-to-API integration.
- The worker identity-preservation test covers an asset fallback's route identity, not Engine state fallback. Graph state remains process-local as described earlier.
- Next checks: determine the intended production Engine endpoint/configuration, server-side schema parity, and graph restart/persistence semantics.

### Vault work remains gated

No vault notes or retirement records were inspected. The user supplied a bounded candidate list explicitly marked recommendation-only, not authorization or an audit; its quoted statuses are not treated as authority. In particular, metadata `status: active` remains distinct from an in-body finding disposition of `RETIRED`.

Vault archaeology remains pending Doug's authorized reading list and scope, with declared statuses and relevant retirement/supersession records.

## Recovery, worldstate, and test-oracle follow-up

The following are repository-only findings. Runtime behaviors and test results are recorded as observed; recommendations remain gated on contract semantics.

### Recovery/worldstate edge cases

- **Recovery checkpoint provenance:** a stale-code error at tick 900 / topology version 999 with a checkpoint at tick 1 / version 14 produced `REEVALUATE` from `FORCE`, with `authoritative_state_preserved=True`. The selection path does not compare the error's tick/version with the checkpoint. The README requires reevaluation from a trustworthy checkpoint, but the inspected contract does not state whether these fields must match or may be replayed across; classify this as an unresolved checkpoint-compatibility rule, not yet a confirmed defect.
- **Worldstate source-tick provenance:** `advance_worldstate()` accepts an arbitrary `tick_id`, while its adapter inputs carry no common source-tick/version check. Mixed-age snapshots therefore cannot be identified by the output. Whether callers guarantee same-tick inputs or the driver must enforce this remains unspecified.
- **Non-finite weather input:** a NaN aggregate makes every weather threshold comparison false and falls through to `FOG`. This is a confirmed behavior; whether non-finite fields are prohibited at this boundary needs contract confirmation. Treating invalid numeric input as ordinary weather risks hiding corrupt data.

### Test-oracle limitations

- The Fib Flower diff tests check that deltas are numeric and correctly shaped, but not that foreign-source availability changes any measured delta. This is a coverage gap, not evidence that the implementation produces zero deltas.
- Return-loop resolution tests exclude selected proposal types and check settling/rest for their fixture, but do not assert all structural health indicators or regimes.
- Worldstate tests use cooperative adapters that return the expected events/flows; they verify aggregation/orchestration, not independent enforcement of those policies.
- Recovery replay tests exercise a test-local arithmetic helper, not checkpoint restoration or the `recover()` decision path.

The six focused modules reviewed for these test-oracle findings passed: **38 passed**. Passing results establish their current assertions, not the unasserted behaviors above. No Engine code or tests were changed.

## Hub identity correction

The route/atlas audit found that the World Map labeled `/index.html` as “Threshold Hub” even though the topology names it “Hub Entry”; `/hub.html` is the separate “Return Hub” entry. I changed only the map label to “Hub Entry”, leaving its link and both Hub pages untouched.

The focused route, atlas, and canary checks passed: `node --test website/tests/world-map-atlas.test.mjs website/tests/route-layers.test.mjs website/tests/gate4-canary-coverage.test.mjs` — **9 passed**. The atlas test verifies route presence, not label-to-place identity, which is why the mismatch was not caught.

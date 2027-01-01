---
status: implementation-record
authority: local-development-record
engine_law: false
packet_review: pending
recorded: 2026-12-31
---

# Kinetic installation: implementation, evidence, and review handoff

This is the consolidated local record of the work completed in this conversation. It distinguishes implemented behavior, calculated evidence, presentation, and proposed work. It does not establish Threshold physics or claim that Doug, EchoRoot, or Thera have reviewed this packet.

## 1. Current result

Open the [Diamond / Charge Studio](charge-prototype/continuous/index.html) locally. It displays the existing diamond, three hexagonal frames, three torus rings, sphere, and fabric lens.

The studio provides camera orbit/zoom, complete frame scrubbing, playback, six-vertex inspection, event navigation, local checkpoint export/import, selectable runs, cancellable recalculation, and XYZ frame intervention.

**Concrete verified intervention:** starting with the original frame-730 charge state, translate the inner hexagon by +1.5 world Z units. At frame 771:

| Observation | Original run | Translated-frame run |
|---|---:|---:|
| Vertex 3 remaining charge | approximately 0.2703 | approximately 0.9011 |
| Completed discharge | Yes | No |
| Chosen destination | Inner frame | Middle frame |
| Translated-run destination distance | — | approximately 0.6029 scene units |

The moved run holds charge because its discharge conditions do not all open. This is not a scheduled absence of lightning. The original run remains selectable.

Detailed operating instructions and limitations: [continuous study README](charge-prototype/continuous/README.md).

## 2. Preserved boundaries and actual changes

- No Threshold Engine contracts or public website routes were changed by this experiment.
- The vault, original Thera bridge, repaired Thera bridge, Ollama model, model prompts, and retrieval behavior were not modified.
- Separate Blender studies and safety copies were saved; the browser work does not modify the live Blender scene.
- Earlier explicitly approved live-scene changes added filaments and independent torus Z controls. Later diamond treatment, causal-charge baking, continuous-charge work, and browser interventions are separate studies or browser calculations, not silently merged into that live scene.
- The live scene retained its existing filename. Do not confuse a live scene's filename, unsaved edits, a preserved snapshot, and a later study.
- The original opaque platform was hidden rather than deleted when the fabric lens was introduced.
- Previous long filaments were hidden in later treatments rather than deleted.
- The earlier continuous browser report was preserved as [report.html](charge-prototype/continuous/report.html) before its page became the interactive studio.
- No commit, pull request, deployment, or backend integration was performed for this work.

### Principal preservation files

| File | Purpose |
|---|---|
| [00-preserved-original.blend](00-preserved-original.blend) | Preserved starting scene; also the live scene's retained filename. |
| [diamond-treatment-before.blend](diamond-treatment-before.blend) | Snapshot before the separate diamond visual treatment. |
| [charge-prototype-before.blend](charge-prototype-before.blend) | Snapshot before the causal-charge prototype. |
| [three-outcomes-before.blend](three-outcomes-before.blend) | Starting point for the three-condition comparison. |
| [rings-z-before.blend](rings-z-before.blend) | Snapshot before independent torus Z controls. |
| [rings-independent-z.blend](rings-independent-z.blend) | Separately saved live-scene copy with those controls. |
| [continuous-charge-before.blend](continuous-charge-before.blend) | Snapshot before continuous-state development. |
| [workbench-before.blend](workbench-before.blend) | Live-scene safety copy before browser geometry export. |

These are different records, not interchangeable restoration instructions. Do not replace current user work merely because a snapshot exists.

## 3. Development sequence

1. **Thera's Desk:** separate local conversational frontend with visibly labeled mock replies, evidence, history, timestamps, stop control, and export. No live Thera conversation or backend integration.
2. **Attachment prototype:** separate local frontend with selected-file previews, attachment storage/export, mock evidence, and simulated lifecycle/error states. Attached files were not examined by Thera.
3. **Installation geometry:** retained the upper ring assembly, developed the lower hexagonal assembly and diamond, and introduced the translucent billowing fabric lens.
4. **Distinct motion:** sphere breathing; diamond proportion changes; independent rings, frames, and assembly motion. These originated as animation studies.
5. **Filament studies:** dormant branches, partial illumination, and sparse complete paths, initially generated as designed animation.
6. **Five separate visual experiments:** rotation gating, vertex charge markers, irregular paths, contrasting lens cues, and near-alignments. They were visual/keyframed studies, not a common physical solver.
7. **Diamond refinement:** larger, sharp metallic-silver facets; shorter vertex-rooted branching; older long wires hidden.
8. **Causal charge:** per-vertex state, geometry-dependent candidate selection, accumulation, development, discharge drain, and cooldown. Calculations were subsequently baked for safe Blender playback.
9. **Three moving outcomes:** changed geometry produced blocked, partial-withdrawal, and completed-discharge outcomes with the same rules.
10. **Independent torus Z controls:** added continuous pivots while preserving existing ring actions and parent transforms.
11. **Continuous state:** extended the original motion to 2,160 frames; charge and destination state did not reset at cycle boundaries.
12. **Interactive studio:** local browser rendering of source geometry/transforms and exact numerical history, with validated browser recalculation and checkpoint handling.
13. **Fabric afterimage:** a designed fading response to recorded charge releases, distinct from current conduction.
14. **Frame intervention:** moved frame surfaces receive new geometric queries; charge carries from the selected checkpoint; the previous run remains accessible.

At this snapshot, the proposed continuous-intervention/history feature was **not implemented**. See section 9 for that proposal and section 14 for its subsequent implementation.

### Earlier study entry points

- [Five-study gallery](index.html):
  [rotation gate](01-rotation-gate.blend),
  [vertex markers](02-vertex-charge.blend),
  [irregular paths](03-irregular-paths.blend),
  [lens cues](04-lens-cues.blend),
  [near-alignments](05-near-alignments.blend).
- [Separate diamond treatment](diamond-vertex-treatment.blend).
- [720-frame causal prototype](charge-prototype/index.html) and [model documentation](charge-prototype/README.md).
- [Three-condition comparison](charge-prototype/three-outcomes/index.html) and [comparison documentation](charge-prototype/three-outcomes/README.md).
- [Current interactive studio](charge-prototype/continuous/index.html).

## 4. What actually determines an event

The authoritative rules **for this invented experiment** are in [charge_model.py](charge-prototype/charge_model.py). The browser port is [charge-model.js](charge-prototype/continuous/charge-model.js).

Each of six vertices holds charge, development, cooldown, and destination identity. At 24 fixed steps per second:

- Supply: `0.12 + vertex_index × 0.008` per second.
- Leakage: `0.025 × charge` per second; charge clamped to `[0,1]`.
- Candidate suitability: `max(0, 1 - distance / 1.2) × orientation`.
- Orientation combines outward-tip alignment and two-sided surface alignment.
- Development grows when charge ≥ 0.25, suitability ≥ 0.15, and cooldown is zero; otherwise it decays.
- Switching destination reduces development to 35%.
- Discharge requires charge ≥ 0.9, distance ≤ 0.45, orientation ≥ 0.8, development ≥ 0.92, and zero cooldown.
- A discharge releases 70% of charge, clears development, and starts a 0.3-second cooldown.

Event timestamps and required event counts are not inputs. No random flash schedule is used. The units are invented; this is not an electrostatics solver. Upper ring/sphere motion does not supply electrical charge to the lower model.

### Geometry calculation

[export_geometry.py](charge-prototype/export_geometry.py) evaluates the preserved unbaked Blender source. Each hexagonal frame has 336 evaluated triangles; local surface geometry was checked for consistency over all 2,160 frames.

[geometry.js](charge-prototype/continuous/geometry.js):

- Reuses original surface queries for unchanged frames.
- Recalculates closest points for translated frames in object-local space.
- Transforms contact and normal into world space.
- Reconsiders all three destinations before stepping the same charge model.
- Retains a deterministic nearest-triangle normal at ambiguous shared edges.

The moved solver does not promise the same incident-face choice as Blender's BVH. Across 72 translated reference queries:

- Maximum measured coordinate difference: approximately `0.0001407` scene units.
- Maximum measured distance difference: approximately `0.0000002100` scene units.
- Tested limits: coordinates < `0.0002`; distance < `0.000001`; orientation within `0.00001` of a nearest incident surface normal.

These are numerical verification limits, not Threshold laws. The original unchanged-geometry record remains exactly reproducible.

## 5. What is visually designed

- Original sphere breathing, diamond restructuring, and ring/frame motion are animation, not outcomes of the charge model.
- Jagged filament shape, branching, thickness, color, lighting, and tip contours are presentation mappings.
- A dark or incomplete filament does not assert conduction.
- Only a calculated release gets the complete blue-white path.
- The fabric afterimage maps event frame, vertex XY origin, and released charge into a wave that expands and fades over 2.4 seconds. At most eight recent releases are displayed.
- The fabric response does not feed back into charge or geometry queries. It is not a fabric-mechanics simulation or proven inter-assembly coupling.
- Frames render evaluated bevel surfaces. Other browser meshes use exported base geometry and are not pixel-exact Blender renders.

**Event, active connection, surviving trace, and persistent relationship are not interchangeable claims.**

## 6. Evidence and checks

| Record/check | Verified result |
|---|---|
| Original 720-frame prototype | 26 vertex discharges on 22 frames; 521 near-saturated readings without discharge. |
| Three-condition comparison | Blocked: no partial paths or discharge. Enlarged frames: 2,890 partial states, no discharge. Original geometry: 26 discharges. |
| Torus Z controls | +1 turn/480 frames, −1 turn/600, +1 turn/720; original ring actions and expected world transforms retained. |
| Continuous Blender record | 2,160 frames; 84 discharges, distributed 26/29/29 across cycles; 29 original animated channels checked. |
| Checkpoint continuity | Exact replay from 720 and 1,440; actual Blender rebuild of 721–800 matched all 480 vertex/frame records. |
| Beyond endpoint | Separate 2161–2184 segment calculated from checkpoint 2160, not zero charge. |
| Browser model | All 246,240 numerical fields match the Python-derived original record exactly. |
| Geometry tests | 72 translated Blender references; valid incident normals; unchanged baseline exact; changed conditions; blocked discharge with retained charge. |
| Shifted checkpoint | Exact remaining-result replay after geometry-aware export/import. |
| Browser behavior | Original run retained; post-release checkpoint state correct; invalid model/geometry metadata rejected; cancellation does not create a completed run; playback stops at endpoint; inspected WebGL error state zero. |

Latest executed commands:

```powershell
node --check 'C:\Threshold\doughnut-experiments\charge-prototype\continuous\workbench.js'
node 'C:\Threshold\doughnut-experiments\charge-prototype\continuous\test-workbench.cjs'
node 'C:\Threshold\doughnut-experiments\charge-prototype\continuous\test-geometry.cjs'
Set-Location 'C:\Threshold\doughnut-experiments\charge-prototype'
python -m unittest test_charge_model
```

All passed; the Python suite has seven tests. Documentation updates do not claim a new test run or reviewer approval.

Evidence: [prototype verification](charge-prototype/verification.json), [continuous verification](charge-prototype/continuous/verification.json), [translated geometry references](charge-prototype/continuous/geometry-reference.json), [browser regression](charge-prototype/continuous/test-workbench.cjs), [geometry regression](charge-prototype/continuous/test-geometry.cjs), [Python tests](charge-prototype/test_charge_model.py).

The complete continuous ledger is `charge-prototype/continuous/charge-ledger.json`. Its browser export is `workbench-data.js`; evaluated geometry is `geometry-data.js`. Do not substitute screenshots or GIFs for these records.

### Browser numerical row layout

Each frame contains six records; each record contains 19 values:

| Fields | Meaning |
|---|---|
| 0–2 / 3–5 | Vertex origin / chosen destination XYZ. |
| 6–8 | Distance, orientation, destination index. |
| 9 | Calculated phase: dormant 0, partial 1, discharge 2. |
| 10–13 | Charge before/after, developed path before reset, released charge. |
| 14 | Suitability. |
| 15–17 | Actual post-step development, cooldown, destination index. |
| 18 | Presentation phase, additionally withdrawing 3. |

Checkpoint export uses **post-step** fields, not pre-discharge development.

## 7. Storage, failures, and limits

This section records the pre-chronology snapshot. Section 14 updates in-page branch behavior; state-only export and page-session storage limits still apply.

- Blender charge studies are baked records. Playing a saved scene does not install or run a solver.
- The original continuous browser run has complete history. A new recalculated run currently begins at its checkpoint; earlier records remain in previous selectable runs, not in its own timeline.
- Imported checkpoints carry state and geometry, **not earlier event history**. Earlier afterimages are not reconstructed or borrowed.
- Browser runs are retained for the current page session only. Reloading/closing loses unsaved runs. Export checkpoints before doing so; this is not a full-session archive.
- Schema 1 is the original charge checkpoint. Shifted geometry uses a schema-2 envelope containing charge state, all three XYZ offsets, and geometry-source fingerprint.
- The existing Python continuation rejects schema 2. Extracting its inner charge state would silently lose the geometry intervention and must not be presented as valid continuation.
- Browser geometry ends at frame 2160. Continuing a shifted installation beyond it needs a future geometry-aware continuation implementation.
- The integrated browser did not emit a download during testing. Export also exposes copyable JSON and does not claim a file was saved.
- Earlier parallel GPU previews crashed Blender through the graphics driver. Saved studies survived and sequential rendering succeeded. This is a recorded local incident, not a general claim about GPU reliability.
- No actual Ollama availability or Thera response was tested through the frontend prototypes.

## 8. Threshold sources and status

The user supplied Doug's bounded Fib Flower reference list. The reported 34 plural-phrase matches and 181 singular/plural matches are **supplied inventory counts**, not a fresh scan performed by Kesh.

The listed sources were located through the active Obsidian vault configuration; the bridge's stated vault path did not resolve them. No vault-wide crawl, move, edit, index rebuild, or authority inference from timestamps was performed.

Sources read, relative to the active vault:

| Source | Declared status / treatment |
|---|---|
| `backend/99 - Reference/Cosmology & Physics/Fractal Geometry - Reshaped Triangles - Flower Contact.md` | No status declared; not adopted as a mechanism. |
| `backend/99 - Reference/Geometry & Topology/Mobius String That Can Fold And Unfold.md` | No status declared; not adopted as topology or field law. |
| `backend/99 - Reference/Cosmology & Physics/Cross Flower Echoing.md` | No status declared; not adopted as entanglement or emotional-state behavior. |
| `engine/20 - Threshold/Architecture/Presence, Interaction, and Influence — Exploratory Draft.md` | Historical exploratory draft, explicitly superseded. |
| `engine/20 - Threshold/Architecture/Presence, Interaction, and Influence — Seed.md` | Open, exploratory, noncanonical, not Engine law; inspiration for distinguishing an event from its surviving record. |

No vault image, mesh, or audio asset was imported into the kinetic installation in this source-reading phase. Asset reuse needs an actual supplied asset list and provenance, not invented source attribution.

## 9. Original proposal — subsequently implemented in section 14

**Continuous interventions with retained chronology:**

1. At selected frame T, preserve the existing record through T.
2. Apply a changed frame position beginning at T+1.
3. Recalculate only the future from the actual post-step charge state at T.
4. Keep earlier geometry, events, and attributable fabric traces visible when scrubbing.
5. Permit a later intervention that returns a frame without resetting charge.
6. Forking from an earlier moment preserves that branch's past, replaces its future, and retains the previous run separately.
7. Imported state-only checkpoints must still disclose unavailable earlier history.

This requires a per-frame geometry-change timeline and tests for exact prefix preservation, repeated intervention, correct time-boundary geometry, trace continuity, and no retroactive event creation. None of that is claimed as implemented by this report.

## 10. Review handoffs

### Doug — source and provenance review

**Ready-to-send request; not sent by this record:**

> Doug, please review the local `doughnut-experiments/EXPERIMENT-RECORD.md` and the existing studio documentation. This is a bounded, read-only source/provenance check. Resolve the declared status of the three unclassified reference notes listed in section 8; distinguish any usable exploratory design material from established mechanics. Check whether our separation of calculated discharge, designed afterimage, and persistent relationship is represented honestly. If already-known local visual assets are useful, provide their exact paths, provenance, and declared status. Do not crawl or modify the vault, promote a note, alter Engine contracts, or infer authority from filenames or dates. Return supported/open/conflict/not-found findings, identifying the evidence you actually examined.

### EchoRoot — focused design critique

**For the user to relay:**

> We now have geometry-dependent charge, retained charge when connection fails, and a presentation-only fabric afterimage. Moving the inner hexagon changes a measured discharge outcome; the original run remains available. Proposed next: preserve history through T, change geometry at T+1, and allow later interventions without resetting charge. Does that observation model fit Threshold's distinctions among presence, encounter, surviving trace, and sustained relationship? Identify specific overclaims or missing evidence rather than prescribe guaranteed connection, new physics, or additional effects. The complete local implementation record is available for review.

### Thera — optional bounded local reader

**Not invoked; no backend or prompt changes authorized by this packet:**

> Read this supplied implementation record as a limited packet, not the entire vault. Identify claims supported by its numerical records, claims that are presentation choices, and questions needing more evidence. Pay particular attention to no-discharge outcomes, checkpoint history limits, and the proposed time boundary T/T+1. State what you have and have not examined. Do not infer Threshold authority or invent prior memory.

If Thera participates later, preserve her actual request, response, timestamps, evidence examined, and any timeout/error. Do not substitute a mock Desk reply or an assumed opinion.

## 11. Separate Thera interface thread

[Thera's Desk documentation](../thera-desk/README.md) and [attachment-prototype documentation](../thera-desk-attachments/README.md) are separate deliverables, not a live integration with this sculpture.

Both are visibly simulated. They preserve submitted mock conversation history in their own browser IndexedDB stores. The attachment prototype additionally stores selected file bytes and provides a combined export. Neither establishes model memory, vault retrieval, image understanding, or a real Thera response.

The bridge is a command-line program rather than a browser endpoint. Real integration still requires reviewed structured evidence/error/cancellation handling, persistence policy, local API/origin controls, and explicit authorization. See the [attachment integration requirements](../thera-desk-attachments/INTEGRATION-REQUIREMENTS.md).

## 12. Handoff snapshot before chronology implementation

- Consolidated implementation record: prepared.
- Doug's list: supplied by the user and used as bounded source input.
- This packet sent to Doug: **not yet**.
- EchoRoot review of this packet: **pending; user offered to relay**.
- Thera involvement: **optional; not invoked**.
- Continuous-intervention chronology: **proposed, not implemented**.
- Existing studio/model/geometry checks: passed as recorded above.

Review responses should be appended as dated, attributable evidence without silently rewriting this implementation snapshot into a different claim.

## 13. Supplied comparison: Verya and Threshold

**Received:** 2026-12-31, supplied by James as "Pasted text #1." Its author and original publication date were not established. This is contextual discussion, not a confirmed Doug source review or a ruling on the installation.

The supplied comparison characterizes Verya as companion-centered symbolic continuity and Threshold as an investigation of the conditions under which identity, relationships, and meaning can persist or change without falsifying their history. Its external descriptions and linked claims about Verya have not been independently verified here. Its descriptions of Threshold include ambitions and proposals, not proof that every listed mechanism exists.

### Useful distinctions for this experiment

- A preserved record, retrieved evidence, context actually supplied to a model, recognition, and inferred continuity are different observations.
- Evidence may survive without recognition or a relationship surviving.
- Accurate reconstruction from a record does not demonstrate uninterrupted internal memory.
- Neither symbolic familiarity nor a convincing response proves continuity.
- The installation's retained numerical state demonstrates continuity of this invented calculation, not continuity of an AI identity or Threshold relationship.
- The fabric afterimage represents a recorded calculated release; it does not demonstrate a sustained relationship.

### Proposed research, not performed

The text proposes comparing symbolic anchors, summaries, original transcripts, and retrieved evidence after removing active context. Suggested observations include factual recognition, invented continuity, acknowledged gaps, and revision when contradictory evidence appears.

No such model experiment was run. Any future study would need to record exactly what each model received, define measurable outcomes, and distinguish observed response behavior from claims about internal experience. This proposal does not authorize Thera integration or changes to her prompts, retrieval, or model.

**Review status remains pending:** this supplied comparison does not resolve the three reference-note statuses, establish external Verya claims, or constitute Doug's bounded provenance review.

## 14. Continuous intervention chronology implemented

**Recorded:** 2026-12-31, after James authorized "so do that." This updates the implementation status, not the pending source-review status.

### Behavior

- An in-page intervention preserves every numerical field and the geometry timeline through selected frame T.
- The new position takes effect at T+1. The future is calculated from the actual post-step charge, development, cooldown, and target at T.
- A later move, including returning to zero offsets, carries state rather than resetting it.
- Scrubbing restores historical geometry, offset controls, charge, event navigation, and attributable fabric traces.
- Forking earlier keeps that branch's past and replaces only its future interventions. Previous runs are not mutated.
- Only completed calculations become selectable runs. Cancellation retains the previous run.
- Checkpoint exports use the selected frame's offsets. They remain state-only: neither prior events nor the geometry timeline is serialized. Imports explicitly disclose unavailable earlier history.

### Verification

Both existing Node runners passed: exact parity across all 246,240 original numerical fields, the 72 independent geometry references, and focused chronology cases covering exact prefixes, T/T+1 geometry, repeated movement/return, earlier branching, historical checkpoint offsets, retained releases, state-only imports, and cancellation isolation.

Browser controls were exercised as well:

1. Move the inner frame +1.5 Z at frame 771. At 772 the new geometry is active and the frame-771 vertex-3 release still produces an attributable fabric trace. Scrubbing to 771 restores zero offsets and charge approximately 0.2703.
2. Return the frame at 800. Zero offsets begin at 801; the frame-800 checkpoint remains exactly equal to its pre-intervention value. The frame-771 event survives both interventions.
3. Import a geometry-aware frame-800 checkpoint. The new history starts at 800, reports unavailable earlier history, and has no borrowed earlier traces.
4. Cancel an inner-frame move at 730. The selected frame, original geometry, and single original run remain unchanged; the status explicitly reports cancellation.
5. Complete that move instead. At 771, vertex 3 retains approximately 0.9011 charge and releases nothing. The browser is left at this demonstration with the original run still selectable.

These browser checks reported no WebGL errors.

### Changed files and remaining limits

Implementation changes are limited to the studio's `geometry.js`, `workbench.js`, `index.html`, existing `test-geometry.cjs`, and related documentation. No model rules, Blender scene, vault, bridge, Engine contracts, or public website routes were changed.

Full branch histories remain page-session only; closing or reloading loses unsaved history. A saved checkpoint preserves state and current geometry, not the whole branch. Geometry beyond frame 2160 remains unavailable in this browser. No AI identity continuity, sustained Threshold relationship, or new physics is established by these calculations.

## 15. Returned geometry versus fresh state

**Recorded:** 2026-12-31, following James's supplied critique. The critique correctly identifies session-only history as a durability boundary and asks that branch identity accompany measurements. Its reference to moving the diamond is not what the current controls implement: this experiment translates the inner hexagonal frame, leaving the diamond's recorded motion unchanged.

### Controlled protocol

- **Original:** unchanged recorded Python history.
- **Away:** fork Original at 730; inner frame +1.5 world Z begins at 731 and remains through 800.
- **Returned:** fork Away at 800; zero offsets begin at 801. All charge, development, cooldown, and target state is retained.
- **Synthetic fresh:** create a separate checkpoint at 800 with the original zero-charge, zero-development, zero-cooldown, empty-target initial states; calculate zero-offset geometry beginning at 801. This is a deliberately constructed control, not a recovered history or a genuine Thera conversation.

The comparison uses the **same absolute animation frames**, not an animation restart at frame 1. All nine geometry-input fields for every vertex and frame from 801 through 2160 are exactly equal between Returned and Synthetic fresh. Thus origin, contact, distance, orientation, and selected geometric destination are controlled; their incoming model states differ.

### Branch-labelled measurements

All rows below concern **vertex 3**, with zero frame offsets at frame **801**:

| Branch | Remaining charge at 801 | First discharge after 800 |
|---|---:|---:|
| Original | approximately 0.4393060534 | 896 |
| Returned | 1 | 809 |
| Synthetic fresh | approximately 0.006 | 968 |

At frame 801, both Returned and Synthetic fresh have distance approximately 0.3356710430 and orientation approximately 0.9903756744. Neither discharges at 801. Returned discharges at 809 while Synthetic fresh does not.

The earlier frame-771 values also belong to different explicitly defined branches:

- **Original, frame 771, vertex 3:** approximately 0.2703 remaining charge, after discharge.
- **Away, frame 771, vertex 3:** approximately 0.9011 remaining charge, no discharge.
- The separate section-14 trace-retention check moved the frame only **after 771**, so its branch retains Original's 771 discharge. It is not the Away branch defined here.

### Finding and boundary

Within this invented procedural model, identical future geometry does not determine identical behavior: carried state changes the discharge outcome. This controls geometry, not charge alone; development, cooldown, and remembered target are also part of the retained state. It does not establish physical electrostatics or AI/relationship continuity.

The existing regression test now checks exact future geometry-input equality, retained versus fresh charge, and the different discharge outcomes. The inspector identifies run, frame, and vertex next to its readings. Full branch durability remains unimplemented; no vault, bridge, Engine, or Blender changes were required.

### Browser reproduction

The controls and checkpoint importer reproduced this protocol. In the current page session, Run 0 is Original, Run 1 (`intervention @ 730`) is Away, Run 2 (`intervention @ 800`) is Returned, and Run 3 (`unchanged @ 800`) is Synthetic fresh, imported from the deliberately constructed `synthetic-fresh-800.json` browser File.

At frame 809, vertex 3 releases **0.7000** in Run 2 and **0.0000** in Run 3. Both show distance **0.3390** and orientation **0.9516** (rounded inspector readings; full future geometry equality is checked numerically). The page is left on Run 2 at 809, with all four runs selectable and no WebGL error. These run numbers identify this page session only, not durable archive IDs.

## 16. Assembly rotation correction

**Recorded:** 2026-12-31, following James's supplied rotation correction. This is an explicitly authorized live Blender correction, unlike the preceding browser-only changes.

### Inspection and precise change

The live scene retained its original filename and had unsaved changes. Its upper and lower roots both had positive Z curves: the upper made one turn per 240 frames, the lower two. That was not counter-rotation.

The three rings already had genuine continuous Z controls parented to the upper root. Original mesh actions, repeated through NLA, also animate Z; their X tilt is constant and Y unchanged. Their observed motion is not just their independent control speed.

Only the lower root's Z key values and matching handle ordinates were negated. The original ring actions, Z pivots, upper root, object parents, geometry, lens, sphere emission, and other actions were preserved. No additional effects were added.

### Curve-derived rates at 24 fps

Directions below are viewed from positive world Z toward the origin.

| Control | Axis | Degrees/second | Direction | Frames/turn |
|---|---|---:|---|---:|
| Upper assembly root | World Z | +36 | Counterclockwise | 240 |
| Lower assembly root | World Z | -72 | Clockwise | 120 |
| Torus independent pivot | World Z | +18 relative to upper | Counterclockwise relative to upper | 480 |
| Torus.001 independent pivot | World Z | -14.4 relative to upper | Clockwise relative to upper | 600 |
| Torus.002 independent pivot | World Z | +12 relative to upper | Counterclockwise relative to upper | 720 |

Each control uses linear keys and repeat-offset extrapolation. Upper and lower roots have no parents or constraints. Ring pivots inherit the upper root: before original mesh animation, their world rates are +54, +21.6, and +48 degrees/second respectively. The lens has no assembly parent and does not inherit either rotation.

### Numerical and visual verification

- Evaluated every frame from 1 through 241: upper +360 degrees, lower -720 degrees. This is a complete upper-root cycle and two lower-root cycles, not a common period of all independent ring animations.
- All 20 unrelated actions remain exactly unchanged.
- Upper/ring/sphere/lens world transforms remain exactly unchanged by the correction; lens shape animation and sphere emission also match.
- Lower-child world transforms agree with the expected reversal around the lower root's own center within approximately 0.000000574.
- Ring pivots' axes remain world Z. Actual ring world-orientation increments match pure Z increments with maximum matrix residual below 0.000000447.
- The original mesh NLA contributes varying speed: observed Torus rates are approximately +54 to +108.23 degrees/second; Torus.001 approximately -105.44 to +159.45; Torus.002 approximately +48 to +1488.00, including a repeat-boundary jump. These are finite-frame observed rates, not constant control settings.

The second ring's original action reverses direction, and the third has a repeat seam. Those original behaviors were retained as requested; they must not be described as uniform rotation or masked by claiming only the pivot speed.

The [cycle preview](rotation-corrected-preview.webp) renders both assemblies together, frames 1-241 sampled every six frames and presented at 4 fps, once. It shows the complete ten-second assembly interval plus one final sampled frame. It is not a new charge simulation.

### Preservation and deliverables

- [Before correction](rotation-correction-before.blend): copy of the actual live scene including its then-unsaved changes.
- [Corrected scene](rotation-corrected.blend): separate persistent saved copy; the original live filename was not overwritten.
- [Numerical verification](rotation-verification.json): rates, axes, preservation checks, and actual ring-motion measurements.
- [Correction script](correct_rotation.py): refuses existing outputs and unexpected controls; validates preservation before saving the corrected copy.
- [Preview renderer](render_rotation_preview.py): runs against the separate saved scene, sequentially. System Python/Pillow encoded the frames because Blender's Python lacked Pillow; temporary frames were removed after the 41-frame WebP was verified.

The existing browser geometry exports, checkpoint branches, and charge-history files remain untouched **pre-correction records**. They have not been silently reinterpreted as results of the corrected lower rotation. A future charge study using corrected geometry would require a distinct export and recalculation, not replacing this history.

## 17. Distinct material studies and supplied specifications

**Recorded:** 2026-12-31, after James supplied the material-identity brief and then specific Blender 5.1 starting values. These values are artistic choices, not measured material properties or Threshold physics.

The [local material gallery](material-studies/index.html) contains four preserved material studies:

1. **Titanium / graphite:** machined rings, dark inner metal, a cool crystalline diamond and blue membrane. Inspection found the membrane too reflective and the frame bevel trim too broad.
2. **Aged brass / black ceramic:** warmer metal, narrower trim, dark ceramic bodies, darker polished facets and an amber membrane.
3. **Satin alloy / opal membrane:** softer silver reflections, blue-black ceramic, lighter membrane coating and a cooler layered sphere.
4. **Specified titanium / brass / violet:** James's supplied material values, including true Principled transmission rather than the earlier Transparent-shader mix.

Each has whole-installation, diamond-detail, above-membrane and below-membrane renders, plus a separately saved Blender study and verification JSON. The fourth also includes 300/450/700 nm thin-film comparisons and rerenders of the earlier three studies under the same camera, frame 91, world, and 500/250/150 W lighting. Earlier brighter detail renders are labeled separately rather than represented as controlled comparisons.

### Supplied-value pass

- Titanium: sRGB `#858D98`, metallic 1, roughness base 0.28, anisotropy 0.65, coat 0.10.
- Brass: `#B58A35`, metallic 1, roughness base 0.32, anisotropy 0.35, coat 0.05; roughness varies 0.25-0.42.
- Graphite ceramic: `#20272D`, metallic 0.15, roughness 0.48, coat 0.12; thin edges `#5A8D9B`, metallic 0.85, roughness 0.25.
- Silver diamond: `#65717F`, metallic 0.95, flat triangular faces with roughness 0.08/0.16/0.30, coat 0.20; no emission.
- Membrane: `#B8CED5`, transmission 0.85, IOR 1.45, roughness 0.08, coat 0.15, film 450 nm and film IOR 1.40.
- Violet sphere: inner emission `#8C42FF`, strength normalized to 2 at frame 91 using the prior independent brightness curve; outer strength 0.15 with transmission 0.35. No new pulse schedule.
- Dormant filaments: `#100D19`, metallic 0.20, roughness 0.35, no emission.
- Conducting material: `#B5E8FF`, emission `#78D8FF`, strength 5. It is prepared but not activated without event evidence.

Hex colors are converted from sRGB to linear shader values, not written as sRGB numbers into linear sockets. Shader inputs are recorded in [the specified-pass verification](material-studies/04-specified-materials/verification.json).

### Geometry, animation, and limits

The first three studies copy mesh data for shading/material assignment, narrow the core bevel, make the frame bevels faceted, add a child luminous sphere core, and add short tapered branching curves rooted at the six diamond vertices. They hide the original scheduled filaments **only inside those separate studies**. The new branches are dormant, not fabricated electrical events.

Original base coordinates, parent hierarchy, animation curves and opposing assembly rotations are checked and preserved. The supplied-value pass does not modify mesh coordinates, parents, or original animation curves at all; it changes materials and controlled lighting on study 03's presentation geometry. Existing procedural charge behavior is untouched.

Cycles lets actual mesh emission contribute lighting. Rings, frames and diamond remain non-emissive. The membrane remains reflection-heavy at the comparison angle, so this is not a final material ruling. Thin-film changes are subtle; no stronger effect is claimed than the renders show.

Everything is local and procedural: no vault assets were scanned, copied, or transmitted. No live Blender scene, original scene file, Engine module, vault, bridge, or public route was modified by this material pass.

Scripts: [initial study builder](build_material_studies.py), [supplied-value pass](specified_material_pass.py).

## 18. Flexible membrane using Threshold pressure primitives

**Recorded:** 2026-12-31, following James's instructions "make the membrane flexiblle," "it's easier like gravitaional pull," and "use the threshold rules." The interrupted direction question supplied no ruling; no response was inferred.

The [flexible study](material-studies/05-pressure-membrane/study.blend) and [motion preview](material-studies/05-pressure-membrane/preview.webp) are separate from all four material-only comparisons.

### Existing rules actually used

- [Engine metabolism](../engine/metabolism.py): `calculate_slit_dynamics()` computes `S = A²`; `calculate_pressure()` computes `P = Q * S * (1 + R) * (1 + D)`; `pressure_gradient()` gives the signed difference from a declared passive reference.
- [Engine distance policy](../engine/force.py): `DistancePolicy.evaluate()` supplies `1 / (1 + decay_per_unit * distance)`.
- [Existing invented charge model](charge-prototype/charge_model.py): unchanged charge accumulation, leakage, pathway development, discharge and cooldown.

The exploratory Seed and unclassified reference notes did not establish a membrane gravity law. This study does **not** claim Newtonian gravity, call the Mirror-backed Force resolver, establish a valid relationship, or extend Engine physics into a 3D cloth simulation.

### Declared study inputs and presentation mapping

The study calculates a **fresh** 361-frame, six-vertex charge record against the actual corrected frame geometry in material study 04. Initial charge is explicitly zero at frame 0; no prior browser branch is resumed or rewritten.

Each calculated surface orientation maps to alignment. Intake, neighbor coupling and resonance sensitivity are explicitly disabled in this bounded experiment. No Threshold charge or pressure is assigned to the upper sphere. Post-step diamond charge enters the Engine pressure primitive, so a release changes the pressure used afterward rather than preserving pre-release pressure as if nothing happened.

Six actual vertex origins provide localized pressure sources. Their height relative to the membrane determines the presentation direction; distance attenuation and a local smooth footprint modulate a bounded height displacement. A rim envelope fixes the **added flex** at the perimeter. A 0.25-second visual relaxation carries deflection into subsequent frames. These mappings and gains are design choices, not additional Engine laws.

Actual mesh shape keys record the sequential result every three frames, with linear interpolation. The original billow remains. The membrane remains unparented to either assembly. A centered 0.006 scene-unit Solidify modifier gives the separate flexible study a thin refractive interface.

### Measured result

- Maximum calculated deflection: approximately **0.505904 scene units**.
- Maximum added rim deflection: approximately **9.35e-17**.
- Maximum checked center shape-key bake error: approximately **1.37e-8**.
- Center deflection at 121: approximately **-0.464218**; at 181: **-0.228214**; at 361: **-0.445544**.
- 121 deformation samples across frames 1-361. The preview shows 61 rendered samples at 4 fps, once, retaining the full frame interval rather than claiming a live solver.

Zero charge or closed alignment produces no pressure pull. The study does not force a periodic ripple or invent resonance to guarantee movement.

### Verification and preservation

Three focused membrane tests pass, covering zero/closed inputs, direction and distance, fixed rim, retained relaxation and invalid values. The existing Engine metabolism suite also passes all **18 tests**.

```powershell
Set-Location 'C:\Threshold'
python -m unittest discover -s 'C:\Threshold\doughnut-experiments' -p 'test_membrane_pressure.py'
python -m pytest 'C:\Threshold\tests\test_metabolism.py' -q
```

Blender verification checks visible deflection, rim preservation, normalized sample weights and sampled center bake agreement. [The pressure ledger](material-studies/05-pressure-membrane/pressure-ledger.json) preserves actual corrected-geometry inputs, charge results and Engine pressure readings; [verification JSON](material-studies/05-pressure-membrane/verification.json) records mapping and limits.

Independent Python replay also matches all **2,166** charge rows exactly and verifies every stored pressure reading against post-step charge and the existing Engine primitives.

This adds no force back into the diamond or frame motion, changes no charge rules, and overwrites no original histories. The prior material-only studies remain unchanged. Generated rendering intermediates were removed after the 61-frame WebP was verified; three linked stills remain.

Scripts: [pressure-to-presentation mapping](membrane_pressure.py), [membrane builder](build_membrane_study.py), [focused tests](test_membrane_pressure.py).

## 19. Readable membrane: synchronized evidence and controlled response

**Authorization:** James's "please do" following the proposed clearer material, zero/accumulation/post-discharge comparison, synchronized readings, and retained relaxation check.

Open the [local comparison](material-studies/06-readable-membrane/index.html). It requires no server, package installation, CDN, or network request. The [earlier material gallery](material-studies/index.html#membrane) links to it without replacing study 05.

### Visibility, measured rather than assumed

The new [retuned scene](material-studies/06-readable-membrane/clear-study-v2.blend) starts from study 05's saved geometry and complete baked animation. Only membrane presentation is retuned: real Principled transmission 1, interface and thin-film IOR 1.05, reduced specular contribution, no coat, and a near-neutral transmission tint. This intentionally departs from the supplied material starting values, in a separate study, to make the existing geometry visible. It uses no Alpha transparency shortcut.

At frame 146, [before](material-studies/06-readable-membrane/reflection-before.png) and [after](material-studies/06-readable-membrane/reflection-after-v2.png) use the same 420 x 540 camera, lighting, geometry and render seed. Inside the projected preserved membrane-rim mask, neutral bright pixels (every RGB channel >=180; channel spread <=35) decrease from **2,110 to 0**. The first retune reduced this count only **34.1%**, below the chosen 50% acceptance check, and was not accepted. [The measurement](material-studies/06-readable-membrane/visibility-result.json) identifies its frame, mask and threshold.

This is a bright-glare measurement at the main comparison angle, not elimination of all reflection. [Above](material-studies/06-readable-membrane/through-top.png) and [below](material-studies/06-readable-membrane/through-bottom.png) views show the assemblies through the interface; the grazing lower view still has a strong reflection to the left. No final universal material ruling is claimed.

### Image and numerical readings share one sample

The browser explicitly selects 28 rendered frames from study 05's existing frame 1-361 history, including individual release frames. Each image is paired with that frame's source vertex 5 charge, Engine pressure, mean six-source pressure, and measured added center flex from the actual saved shape-key bake. A local X-diameter cross-section uses the same measured shape-key values, with a fixed vertical scale. Original curvature and billow are excluded from this **added-flex** plot, not removed from the scene.

There is no animated-image counter pretending to know a WebP's current frame. Images are decoded before committing their numerical readings; superseded image requests cannot overwrite newer selections. Missing images or data produce explicit errors, not fallback scenes or successful-looking readings.

Playback shows up to four rendered samples per second, once, retaining the final sample. It is not real time: sample gaps vary and intermediate frames are explicitly omitted. Pause, previous/next, timeline selection and three controlled conditions remain local.

### Fixed-pose probes, not fabricated future history

The actual selected release belongs to **study 05 / frame 146 / vertex 5**. Charge before release is **0.903368819647**, after release **0.271010645894**, with **0.632358173753** released.

The three [probe renders](material-studies/06-readable-membrane/controlled-probe.blend) use the same assembly pose, source origins, camera, lighting and original billow at 146:

| Condition | Vertex 5 charge | Vertex 5 pressure | Mean six-source pressure | Added center flex |
|---|---:|---:|---:|---:|
| Explicit zero-pressure, zero-deflection control | 0 | 0 | 0 | 0 |
| Accumulated / pre-release input | 0.903369 | 0.857939 | 0.840235 | -0.505904 |
| Post-release pressure held for 24 steps / 1 second | 0.271011 | 0.405798 | 0.764878 | -0.470485 |

The accumulated shape carries the actual preceding baked deflection from frame 145 into the fixed pose. The post-release probe carries that same deflection through the existing response mapping with frame 146's post-release pressure held constant. **It is not frame 170 or a newly calculated future charge history.** The zero control is a separate declared initial condition, not erasure of the original run.

A release reduces one source's pressure; the other five still exert pressure in this presentation mapping. The membrane therefore retains substantial deflection. In the actual changing-geometry history, aggregate pressure can even rise across a release as alignment changes. We do not force the whole membrane to flatten whenever one vertex discharges.

A separate all-pressure-removal diagnostic starts from the held post-release deflection, **-0.470485**, and carries it toward **-0.005918** after one second (about 1.26% remaining). It does not reset the state or add an oscillation. This diagnostic is explicitly distinguished from the actual discharge record.

### Preservation and verification

All prior material scenes, study 05's ledger and baked history, browser experimental branches, original mesh geometry, assembly motion, sphere emission and billow remain untouched. The controlled probe mutes only pressure-flex curves in its own saved copy and assigns an explicitly named probe shape key; the retuned recorded-history scene retains the original complete flex animation.

No Engine module, vault, original/repaired Thera bridge, public route or live Blender scene is modified. No backend integration, external review, commit, or deployment is claimed.

Five focused membrane tests pass, including single-source release with remaining pressure and retained zero-pressure relaxation. All 18 existing metabolism tests pass.

Independent saved-scene verification confirms the original mesh coordinates, all shape-key coordinates, animation curves, parents and lights match study 05 exactly in the retuned recorded-history copy. All 28 published center readings match the saved bake with **zero error**; the saved controlled-probe center differs by only **1.32e-8** from its published calculation. [Invariants and source-ledger SHA-256](material-studies/06-readable-membrane/invariants.json) preserve these checks.

Browser checks pass for all 28 image/readout pairs, all three controlled conditions, one-playback stopping at 361, replay, pause, and recovery from a deliberately missing image without replacing the prior successful image/readings. The deliberate failure is restored entirely in the browser test; no missing test image or edited source-data file is left behind. The page has no horizontal overflow at the actual 211 CSS-pixel viewport. Resource checks verify the gallery/comparison links and every one of the 31 synchronized image records.

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.1\blender.exe' --background 'C:\Threshold\doughnut-experiments\material-studies\06-readable-membrane\clear-study-v2.blend' --python-exit-code 1 --python 'C:\Threshold\doughnut-experiments\build_membrane_comparison.py' -- --verify
```

Builders and the invariant writer refuse existing outputs. The completed verification is linked above; the command must not overwrite it.

Scripts: [comparison builder](build_membrane_comparison.py), [browser controller](material-studies/06-readable-membrane/comparison.js), [focused tests](test_membrane_pressure.py). [Verification and probe measurements](material-studies/06-readable-membrane/verification.json) and [source ledger](material-studies/05-pressure-membrane/pressure-ledger.json) remain accessible.

## 20. Supplied recurring-themes interpretation

James supplied a 392-line discussion identifying twelve recurring themes and four questions: what survives, what changes, what it means, and how we know. It is recorded here as **supplied interpretation**, not independently verified historical provenance, a Doug review, or a new Engine law. Authorship and original publication date are not established by the attachment.

Its useful connection to these experiments is preservation without preventing change: earlier records remain available, while changed conditions and retained state can change later outcomes. A surviving record is not proof of uninterrupted recognition or memory.

Two implementation details must remain precise:

- Manual geometry interventions in this studio translate **hexagonal frames**, not the diamond. The diamond continues its existing animation; the intervention experiment does not change its mesh.
- The implemented charge model is **deterministic**. Its complete state, geometry inputs and rules determine the next step. Outcomes need not be keyframed in advance, but that does not make them random or establish physical emergence.

The membrane adds another bounded example: discharge changes a pressure input, but does not erase deflection or every other source. The images, source record, controlled probes and numerical readings make those distinctions examinable without promoting the interpretation into authority.

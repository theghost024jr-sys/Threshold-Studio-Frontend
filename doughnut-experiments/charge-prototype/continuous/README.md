# Continuous charge study

The same invented charge rules now run for **2,160 consecutive frames**. Charge, development, cooldown and destination identity carry through frames 720 and 1,440 without restarting.

This remains an independent local experiment, not established Threshold physics or an electrical-field solver.

See the [consolidated experiment record and Doug/EchoRoot/Thera handoffs](../../EXPERIMENT-RECORD.md) for the complete development history, preservation map, source status, and review handoffs.

## Interactive local studio

Open [index.html](index.html) directly in a browser. No server, package installation, CDN or network connection is required. The [previous static report](report.html) remains available.

The studio builds on the existing installation, not replacement objects: the diamond, three hexagonal frames, three independently spinning torus rings, sphere and fabric lens use exported Blender meshes and recorded world transforms.

**Later rotation correction:** the separate [corrected Blender scene](../../rotation-corrected.blend) counter-rotates the lower assembly; [its cycle preview](../../rotation-corrected-preview.webp) and [verification record](../../EXPERIMENT-RECORD.md#16-assembly-rotation-correction) show the result. This studio's geometry and charge histories remain their original pre-correction records. They were not overwritten or visually rotated independently of their recorded charge inputs.

The later [material gallery and flexible membrane](../../material-studies/index.html#membrane) are also separate studies. The membrane uses existing Engine pressure primitives with declared study inputs and a fresh charge record on corrected geometry. It does not rewrite this studio's history or establish a membrane-force law.

The newer [readable membrane comparison](../../material-studies/06-readable-membrane/index.html) pairs each rendered sample with its actual charge, pressure and measured baked deflection. Separate fixed-pose probes compare zero, accumulated and post-release inputs without relabeling those probes as recorded future history.

- Drag to orbit and scroll to zoom. Switch between the whole installation and the diamond assembly.
- Scrub frames 0–2160, play at 0.5x/1x/2x, or use the left/right arrow keys to step. Space toggles playback.
- Select one of six vertices to inspect charge, pathway development, distance, orientation, cooldown and released charge. Event navigation follows that vertex.
- At discharge, gates show **pre-release conditions**, while remaining charge and cooldown show **post-release state**.
- Frame 0 and a resumed run's first frame are explicitly incoming checkpoints, not events.
- Export a checkpoint at any frame. Exports use post-step development, cooldown and destination identity, including after a discharge. JSON is also exposed for copying, because the VS Code integrated browser did not emit a download during verification. The studio never claims that a file was successfully saved.
- Calculate from the selected checkpoint or open a local JSON checkpoint. Schema, model fingerprint, timestep, supplies, vertex identities, numeric bounds and destination names are validated before calculation.
- Recalculation creates another selectable run without changing the original recorded history. Runs are retained for the current page session; save checkpoints before closing or reloading.
- Choose a hexagonal frame, set its XYZ offsets, and **Move & recalculate**. This applies a world-space translation after the selected checkpoint while preserving independent rotation. Controls are drafts until applied.
- At selected frame T, the new branch retains all numerical history and geometry through T, applies the move at T+1, and recalculates its future from the actual post-step state at T. Earlier releases remain available to event navigation and fabric afterimages.
- Move again or return a frame to zero offsets later: charge is carried, not reset. Scrubbing restores that moment's geometry and offset controls. Forking from an earlier moment removes later interventions only in the new branch; the previous run is retained.
- Geometry calculation yields regularly so the camera remains usable. **Cancel calculation** discards incomplete work and retains the previous run.
- Playback stops at frame 2160. A final checkpoint can be opened, but later geometry requires Python continuation below. Hiding the tab pauses playback.

### What is calculated, and what is presentation

The JavaScript model reproduces **all 246,240 numerical fields** of the Python export exactly; this is checked both by the regression test and on page initialization. Charge is not reset at cycle boundaries. For unchanged frames, original surface-query results are reused exactly. **Translated frames get fresh closest-point queries against all 336 evaluated triangles**, using recorded world transforms, inverse transforms and diamond outward directions. All three candidate destinations are reconsidered before stepping charge.

The geometry calculation preserves Blender's object-local nearest-point convention, then transforms the contact and normal back into world space. At a shared edge, more than one incident face normal can be valid. The moved-frame solver deterministically retains the first strictly nearest triangle; it does not claim Blender's BVH will select the same incident face. Across 72 independently exported translated Blender references, destination-coordinate differences are below 0.0002 scene units, distance differences below 0.000001, and orientation matches a nearest incident surface normal within 0.00001. Thin bevel projections and Float32 reference calculations are not bit-identical to JavaScript double precision.

Depth-tested branching tubes, charge-dependent tip contours, studio lighting and colors are presentation mappings. A dark path does not assert conduction. Only a calculated discharge gets a complete blue-white path; geometry may obscure it from some angles.

Graphics buffers use Float32 values, but numerical charge history and checkpoint state retain double precision. The three frames now render their **evaluated bevel surfaces**, matching the moved-frame query geometry. Other meshes retain the base-geometry export without evaluated modifiers. Fabric deformation uses the exported shape delta and recorded shape values. This browser view is not a pixel-exact Blender render and does not modify the live Blender scene.

Files added for the studio: `workbench-data.js`, `charge-model.js`, `workbench.js`, `test-workbench.cjs`, `geometry-data.js`, `geometry.js`, `geometry-reference.json`, `test-geometry.cjs`. Exporters are `..\export_workbench.py` and `..\export_geometry.py`. The previous page was preserved as `report.html` before replacing `index.html`. A live-scene safety copy is `..\..\workbench-before.blend`.

Run the focused numerical verification:

```powershell
node 'C:\Threshold\doughnut-experiments\charge-prototype\continuous\test-workbench.cjs'
node 'C:\Threshold\doughnut-experiments\charge-prototype\continuous\test-geometry.cjs'
```

Browser checks also cover checkpoint import/rejection, post-discharge state, retained original runs, frame-2160 stopping and WebGL errors.

### Geometry-aware checkpoints

An unchanged-geometry export remains the original schema-1 charge checkpoint. A shifted installation exports a **schema-2 envelope** containing that charge state, all three XYZ offsets and the geometry-source SHA-256. Import validates both geometry and charge before resuming. Selecting the original run restores its original geometry.

Export uses the offsets at the selected historical frame, not the final offsets of the branch. Checkpoints contain **state only**, not the numerical past, release history, or geometry-change timeline. Import therefore starts a separate history at its checkpoint; it never borrows earlier events. The full branch history remains page-session only and is lost on reload or close.

**Do not extract the inner charge state and feed it to the existing Python continuation script.** It would lose the intervention. That script rejects the schema-2 envelope; extending a shifted installation beyond frame 2160 requires a future geometry-aware Python continuation implementation. No backend or live Blender integration was added.

Verified condition change: starting from the original frame-730 state, translating the inner frame by +1.5 Z holds vertex 3 at approximately 0.9011 charge at frame 771, without discharge; the closest chosen frame is then the middle frame, approximately 0.6029 units away. The original frame-771 run remains available with its discharge and post-release charge of approximately 0.2703.

### Returned geometry versus fresh state

Move the inner hexagon +1.5 Z after frame 730, then return it to zero after 800. Compare with a synthetic zero-state checkpoint at 800 using the same zero-offset geometry and absolute animation frames. Every future geometry-input field matches exactly, but vertex 3's first discharge after 800 occurs at **809** in the returned-history branch, versus **968** in the synthetic fresh branch (**896** in the original recorded branch).

At frame 801, remaining charge is 1 in the returned branch, approximately 0.006 in the synthetic fresh branch, and approximately 0.4393060534 in the original. Neither returned nor fresh discharges on 801. The difference establishes dependence on carried model state, not geometry alone; development, cooldown, and target memory are carried along with charge. The controls translate hexagonal frames, not the diamond. See [the branch-labelled protocol and results](../../EXPERIMENT-RECORD.md#15-returned-geometry-versus-fresh-state).

## Threshold source and fabric afterimage

Doug's supplied reading list was used directly; no vault-wide scan was performed. Obsidian's active-vault configuration located the source files when the bridge's stated vault path did not resolve them. The vault was not modified.

Sources read, relative to that vault:

| Source | Declared status | Treatment |
|---|---|---|
| `backend/99 - Reference/Cosmology & Physics/Fractal Geometry - Reshaped Triangles - Flower Contact.md` | No status declared | Read, not adopted as a mechanism. |
| `backend/99 - Reference/Geometry & Topology/Mobius String That Can Fold And Unfold.md` | No status declared | Read, not adopted as a topology or field rule. |
| `backend/99 - Reference/Cosmology & Physics/Cross Flower Echoing.md` | No status declared | Read, not adopted as entanglement or emotional-state behavior. |
| `engine/20 - Threshold/Architecture/Presence, Interaction, and Influence — Exploratory Draft.md` | Historical exploratory draft; explicitly superseded | Preserved source, not governing guidance. |
| `engine/20 - Threshold/Architecture/Presence, Interaction, and Influence — Seed.md` | Open, exploratory, noncanonical, not Engine law | Inspiration for distinguishing a brief event from its surviving record; not an implementation contract. |

The existing fabric lens now receives a **presentation-only afterimage** of calculated diamond releases. Each visible wave is rooted in a recorded event's frame, vertex position and released charge. It expands and fades over 2.4 seconds; the eight latest eligible releases are shown. Dormant or partial pathways never create a release trace. The fabric can keep a fading mark after conduction has ended, without asserting that a connection remains active.

**Fabric afterimage** toggles the mapping without changing charge, geometry inputs or checkpoints. Scrubbing reconstructs the mapping from that run's event history, so it does not depend on which frames were played first. In-page interventions retain earlier attributable releases, including traces still fading at the intervention boundary. Imported checkpoints contain state, not earlier event history: imported runs create afterimages only from their own subsequent calculated events. No unavailable earlier history is invented or borrowed from the original run.

This is a designed visual response, not simulated fabric mechanics, electromagnetism, influence propagation, entanglement or new Threshold physics. The original Blender fabric animation and live scene remain unchanged.

## Preserved motion

The live scene was saved first as `..\..\continuous-charge-before.blend`; it was not modified.

Ten original 240-frame NLA strips now repeat nine times, so the original scene animation continues instead of freezing after frame 720. The independent assembly spins and three added torus Z controls continue through their existing repeat-offset curves.

Verified the original 29 animated channels across all 2,160 frames and the original world transforms across the first 720 frames.

## State and checkpoints

The calculated record produces **84 discharges**, distributed 26 / 29 / 29 across the three cycles. Event times are not prescribed; the similar later counts do not imply an intended rhythm.

Each checkpoint contains:

- All six vertex identities.
- Charge, development, cooldown and chosen destination frame.
- The last processed frame.
- Timestep and charge supplies.
- A SHA-256 fingerprint of the charge-model source.

Files: `checkpoint-000720.json`, `checkpoint-001440.json`, `checkpoint-002160.json`.

Resuming requires the checkpoint immediately preceding the first frame, the same model source, timestep, supplies and valid finite state values. A segment starting after frame 1 without a checkpoint fails explicitly.

## Verified continuity

- Exact replay from both internal checkpoints matches every later result of the uninterrupted run.
- An actual Blender rebuild of frames 721–800 from the frame-720 checkpoint produced **480 identical vertex/frame records**, including the discharge at 771.
- A further segment, [frames 2161–2184](beyond-2160/continuation.blend), was built from the final checkpoint, not from zero charge.
- Vertex 3: charge at frame 720 is 0.635813; at 721 it is 0.641151, rather than restarting near 0.006.
- At frame 771, charge drops from 0.901066 to 0.270320 because of a calculated discharge.

## Continue farther

Use the preserved, unbaked `animation-source.blend`. The continuation script automatically extends the original motion strips and starts immediately after the checkpoint. Use a new output folder:

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.1\blender.exe' --background 'C:\Threshold\doughnut-experiments\charge-prototype\continuous\animation-source.blend' --python-exit-code 1 --python 'C:\Threshold\doughnut-experiments\charge-prototype\continue_segment.py' -- --state-in 'C:\Threshold\doughnut-experiments\charge-prototype\continuous\checkpoint-002160.json' --output-dir 'C:\Threshold\doughnut-experiments\charge-prototype\cycle-four'
```

By default this calculates the next 720 frames. `--frames` selects another positive segment length. It produces a `.blend`, ledger, discharge log and new checkpoint. It refuses to overwrite existing output.

Do not load a previously baked charge scene as input; its presentation objects belong to its previous segment.

## Playback limitations

The Blender files are still baked records, not live solvers. Scrubbing is safe because charge has already been calculated sequentially. Restarting playback repeats that record; it does **not** automatically continue the simulation after its final frame. Continue via the checkpoint instead.

The clip in the preserved browser report plays once and holds at its end. It shows selected labeled frames at altered speed, not real-time physics. The interactive studio instead displays the complete frame history and stops at its endpoint.

Branch geometry, tip contours, color and emission remain designed mappings of calculated state.

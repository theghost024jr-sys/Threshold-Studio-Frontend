# Diamond charge experiment

An invented, unitless causal model, **not physically accurate electrostatics or established Threshold physics**.

The [consolidated experiment record and review handoffs](../EXPERIMENT-RECORD.md) document the full development sequence, source status, verified results, limits, and proposed next work.

The starting scene was preserved as `..\charge-prototype-before.blend`. The prototype changes only the diamond's material/shading and adds calculated filament objects. Previous filament objects are hidden, not deleted. The original geometry, transforms, timeline, independent rotations and fabric animation remain intact.

## What is calculated

At every frame, sequentially, each of the six vertices:

1. Gains charge from a constant supply: `0.12 + vertex_index × 0.008` per second. Leakage is `0.025 × charge` per second; charge is clamped to `[0, 1]`.
2. Finds the closest surface point on each animated frame mesh.
3. Measures distance and orientation. Orientation is the square root of the product of the positive outward-tip/destination alignment and the absolute destination-surface/direction alignment. The frame surface is treated as two-sided.
4. Chooses the frame with greatest suitability: `max(0, 1 − distance / 1.2) × orientation`.
5. Develops a potential path when charge is at least `0.25`, suitability at least `0.15`, and cooldown is zero. Development increases by `suitability × charge × 2.4` per second. Otherwise it decays at `0.65` per second. Switching destination frames reduces development to 35%.
6. Discharges **only** if charge is at least `0.9`, distance at most `0.45` Blender units, orientation at least `0.8`, development at least `0.92`, and cooldown zero.
7. Releases 70% of its accumulated charge, resets development and starts a 0.3-second cooldown. Subsequent events therefore depend on previous discharges.

No event frame numbers, random flash schedule or required number of discharges are inputs. The model uses a fixed timestep derived from the scene frame rate (24 fps for this study).

## What remains visual

The branching geometry, jagged offsets, colors, thickness and emission levels are designed representations, not solved electrical fields.

- **Dormant:** a very short dark root.
- **Partial:** a dim, incomplete path driven by development; it reaches at most 80% of the measured destination distance.
- **Discharge:** a blue-white complete path on the calculated event frame, accompanied by a recorded charge reduction.

A partial path is not conduction. After a discharge, any continuing dark geometry is not ongoing current.

## Baking versus a live simulation

The causal model runs first. Its results are then baked into constant-interpolation Blender keyframes for safe, reproducible playback and scrubbing. **The keyframes record calculated events; they do not decide when events happen.**

Opening the `.blend` does not install a live solver or execute Python. Changing geometry, motion or rules requires recalculation. Restarting playback repeats the stored 720-frame record; it does not carry final charge into another cycle.

To calculate a changed scene, run Blender with that scene and this builder, choosing a **new output folder**:

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.1\blender.exe' --background 'C:\path\to\changed-scene.blend' --python-exit-code 1 --python 'C:\Threshold\doughnut-experiments\charge-prototype\build_prototype.py' -- --output-dir 'C:\Threshold\doughnut-experiments\charge-recalculated'
```

The builder refuses to overwrite an existing prototype or ledger.

## Evidence and validation

The follow-up [three moving outcomes](three-outcomes/index.html) compares blocked, enlarged-frame and original-frame conditions using this same charge model. It adds charge-driven tip contours and a dark withdrawal treatment for decaying development. The separate studies also include the requested independent Z rotations for all three upper torus rings. See [the comparison notes](three-outcomes/README.md); the original saved prototype is unchanged.

The subsequent [continuous-state study](continuous/index.html) calculates 2,160 frames without resetting at 720 or 1,440. Validated checkpoints preserve charge, development, cooldown and destination identity. See [continuation instructions](continuous/README.md) for calculating further segments; the saved scenes remain baked records, not live solvers.

- `charge-ledger.json`: all 4,320 vertex/frame evaluations, input geometry, phase, charge before/after, path development and released charge.
- `discharges.csv`: 26 calculated events on 22 distinct frames.
- `verification.json`: independent saved-file verification and preview frame numbers.
- `index.html`: rendered examples and per-vertex readings.

Verified all 720 original animation frames against the preserved scene. The ledger replays exactly through the charge model. Every completed path reaches its destination; every non-discharge path leaves a gap.

There are 521 vertex/frame readings at charge ≥ 0.99 **without** discharge. As a geometric counterfactual, moving all candidate frames five units upward produces **zero discharges**, while all vertices eventually reach charge 1.0.

Focused tests:

```powershell
Set-Location 'C:\Threshold\doughnut-experiments\charge-prototype'
python -m unittest -v test_charge_model
```

Seven tests cover accumulation with blocked geometry, partial paths without conduction, discharge/charge feedback, geometry/supply changes, invalid inputs, exact checkpoint resume and incompatible-checkpoint rejection.

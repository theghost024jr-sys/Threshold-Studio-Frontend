# Three moving outcomes

An independent visual experiment with an invented, unitless charge model. **No new Threshold Engine law or physically accurate electrostatics.**

All three studies start from the preserved `..\..\three-outcomes-before.blend`. They use the same `..\charge_model.py`, charge supply and timestep. Conditions change the geometry, not the flash schedule.

| Study | Changed condition | Calculated outcome |
| --- | --- | --- |
| [Blocked](blocked/study-z.blend) | All frame objects translated five local Z units | Charge saturates; zero partial developments and zero discharges across 720 frames |
| [Partial](partial/study-z.blend) | All frame objects scaled 1.5 about their own centers | 2,890 partial vertex/frame states, zero discharges; vertex 3 develops then withdraws |
| [Complete](complete/study-z.blend) | Original frame geometry | 26 discharges on 22 distinct frames; each releases charge and affects subsequent state |

The partial clip follows vertex 3. Its development drops from 0.98 to zero as conditions deteriorate, while charge remains at 1.0. Other filament objects are hidden **only in that preview**, not in its saved study.

The complete clip follows vertex 3 around frame 176: charge drops from about 0.965 to 0.290. A separate vertex also discharges at frame 177; the full ledger retains both events.

## Visual changes

- Tiny violet contours at each vertex map calculated remaining charge to emission. They do not represent current.
- A dark withdrawal path follows decaying development even after the model classifies the vertex as dormant. The ledger distinguishes `phase` from `visual_phase`; this does not create a discharge.
- Dormant paths are capped at 0.12 world units so distant destinations cannot create long stray wires.
- Full bright paths still occur only on calculated discharge frames.

Branch shape, color, thickness, tip contours and emission remain designed representations. Charge history, geometry gates, development, discharge and charge loss are calculated.

## Ring Z rotations

The `study-z.blend` files include an additional independent Z control for each upper torus:

- `Torus`: one forward turn per 480 frames.
- `Torus.001`: one reverse turn per 600 frames.
- `Torus.002`: one forward turn per 720 frames.

Original ring actions and the assembly spin are preserved. This additional upper motion does not feed the lower diamond's charge calculation.

The live scene received the same controls and was saved separately as `..\..\rings-independent-z.blend`, without overwriting its original file.

## Viewing

Open [index.html](index.html) locally and play each comparison.

The GIFs contain labeled selected frames, **not real-time simulation playback**. The blocked clip compresses time; the partial and complete clips slow it down. Their cameras and lighting are preview-only. Playback repeats a saved calculated record; final charge is not carried into another cycle.

The `.blend` files retain the full 720 frames. They do not install a live solver; edits to geometry or charge rules require rebuilding.

The next [continuous-state study](../continuous/index.html) extends the calculation to three cycles, with checkpoint-based continuation rather than resetting state at the old cycle boundaries.

## Verification

- Every prototype frame checked: completed paths reach destinations, non-discharge paths leave gaps, tip emission matches remaining charge.
- All three geometric outcomes asserted, including partial withdrawal without any discharge.
- Additional ring rotations verified against exact expected matrices over all 720 frames, while original ring rotations remained unchanged.
- Five focused charge-model tests pass.
- Ledgers, discharge CSVs and `moving-evidence.json` preserve the calculated evidence independently of the previews.

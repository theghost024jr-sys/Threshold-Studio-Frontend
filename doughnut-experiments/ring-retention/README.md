# Ring retention: a local Blender experiment

This study is hypothetical, unitless, and **not Engine law or an electricity simulation**. It uses copies of the sphere, diamond, and two torus meshes from `../00-preserved-original.blend`, rearranged in a separate scene. The original Blender file and its existing hexagon-targeting charge history are not changed or continued.

Open `ring-retention-study.blend` and select a scene from Blender's scene selector. There are 45 scenes: three starting charges, each with three retention settings, a decay-only control, two reinforcement candidates, and a speed-change version of each candidate. The animation is baked: playback does not run Python or create new observations. The corresponding `ring-retention-ledger.json` contains the calculated runs.

## Provisional model

- Two idealized circular ring centerlines are centered at the origin, at heights -0.16 and +0.16 and radii 1.80 and 2.15. The copied torus geometry illustrates these centerlines; the meshes are not collision surfaces. The diamond is fixed at x=2.9. The nearest centerline is selected at each discharge; because this geometry is fixed, it is always ring 2.
- Ring rotations begin at +pi and -pi radians/second. Every disturbance propagates at +0.5 radians/second relative to its ring. Both material-frame and space-fixed positions are recorded. Gold markers show the material frames; a dark arc represents a surviving disturbance. Arc length maps to strength and is not an independently simulated shape.
- The sphere's appearance is steady. The diamond's charge increases at a fixed 0.25 per second and resets to zero at 1.0, yielding a discharge every four seconds. Initial charge is 0, 0.25, or 0.5 in the three matched sets; each varies the discharge cycle's phase relative to the speed change. This is a declared experimental input: sphere-to-diamond transfer, diamond deformation, and effects on the sphere are not modeled.
- A discharge creates one trace at the nearest point of the selected centerline, and a short dark filament is visible only during its half-second contact window. The trace starts at strength 1; absent reinforcement it loses `1 / retention_seconds` per second. It dies at zero. Short, medium, and long retention are 1, 3.5, and 15 seconds respectively. Return depends on the frame of reference and speed; retention alone does not ensure a return or an encounter.
- The only compatible encounter in either candidate is a *previously created, still-live* trace on the selected ring within 0.35 radians of the space-fixed contact point while a discharge is active. The new trace cannot reinforce itself. These are candidate definitions, not discovered properties.
- **Control:** no reinforcement.
- **Pulse:** add up to 0.3 strength once, at discharge onset, to each compatible older trace.
- **Dwell:** add up to 0.6 strength per second during the half-second contact window, in discrete 0.125-second steps, to each compatible older trace. Strength is capped at 2; the ledger records the amount actually added.
- In the disrupted runs only, the selected ring's angular speed increases by 25% **after** sample 960 (120 seconds). The undisrupted counterpart has the same initial conditions and rules. The run is 240 seconds long, with a preselected change time, whether or not a pattern has appeared.

No transfer between rings, trace merging, trace-induced discharge, change in sphere emission, or feedback to diamond charge is implemented. The rings influence trace trajectories; they do not influence discharge selection in this fixed, concentric geometry. No rule explicitly selects a visual pattern to preserve. Only three starting charges and one speed change are included, so results cannot establish general behavior.

## Reading the record

The ledger holds a separate history for each trial, including event IDs and times, trace IDs and origin events, termination times where observed, each reinforcement and its amount, and per-sample ring angles, charge, active event, and live trace strengths and positions. `discharge_phase` is the fraction of this model's fixed four-second cycle; it is not an inferred biological or Engine phase. Trace objects in Blender use the same IDs. Ledger sample 0 corresponds to Blender frame 1.

Do not equate an individual trace surviving with an overall pattern remaining recognizable. Conversely, recurring visual occupancy does not prove that the same trace survived. Comparing identity histories alongside material-frame, space-frame, and discharge-phase measurements can distinguish these questions. The ledger contains raw measurements; it does not automatically classify collapse, adaptation, persistence, migration, or a relationship.

`analyze_ledger.py` reports trace IDs appearing in both a 60.125–120-second window and a 180.125–240-second window, alongside strength-weighted occupancy similarities for material angle and for world angle paired with discharge phase. These binned summaries are exploratory, not preregistered, and similarity does not establish pattern identity or continuity. They discard timing within each window; use the full per-sample ledger to investigate further.

### Example observation

For initial charge 0 and long retention, the undisturbed pulse and dwell trials each recorded 30 reinforcement samples in the second 120 seconds. With the speed change, they recorded 1 and 2 respectively. These count timestep-level additions, not necessarily distinct encounters.

The decay-only control's world-angle/phase occupancy cosine between the two analysis windows is 1.0, while no trace ID appears in both windows. The fixed discharge cycle can reproduce the same *binned occupancy* with different traces; that result alone does not establish pattern continuity. The other starting charges and raw observations are in the ledger.

## Rebuild and verification

The build refuses to overwrite an existing study or ledger. Preserve or move both outputs before rebuilding:

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.1\blender.exe' --background 'C:\Threshold\doughnut-experiments\00-preserved-original.blend' --python-exit-code 1 --python 'C:\Threshold\doughnut-experiments\ring-retention\build_study.py'
Set-Location 'C:\Threshold\doughnut-experiments\ring-retention'
python -m unittest -v test_model
python analyze_ledger.py
& 'C:\Program Files\Blender Foundation\Blender 5.1\blender.exe' --background 'C:\Threshold\doughnut-experiments\ring-retention\ring-retention-study.blend' --python-exit-code 1 --python 'C:\Threshold\doughnut-experiments\ring-retention\verify_study.py'
```

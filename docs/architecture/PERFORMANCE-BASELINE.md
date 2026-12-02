# Architecture baseline and profiling

The functional baseline is `72ff61f`. It includes the AMAT overlays and streetscape rendering. The Windows build was verified against its production version `87b0e36b8b`. Earlier measurements in [PERF.md](../PERF.md), [PERF-ENGINE.md](../PERF-ENGINE.md) and [SIGNAGE.md](../SIGNAGE.md) document other revisions and experiments.

The benchmark campaign was paused when implementation shifted to the street furniture refactor. The startup, fixed-scene and walking results belong to the functional baseline. Long streaming, memory retention and the complete profiler overhead comparison are pending.

## Permanent performance constraint

Performance work is continuous architecture work, not a final optimization phase. New features must account for their steady-state and lifecycle costs from the start, and existing paths retain a performance budget as content and device support evolve.

- Reuse or merge geometry and materials; batch repeated objects; use shared texture atlases where content and update patterns permit. Avoid per-instance duplication of expensive geometry, materials and static textures.
- Bound caches and define who owns/releases each entry. Use reference counts where multiple live users can share a resource so eviction cannot dispose something still in use.
- Build expensive optional presentation lazily. The cockpit views follow this pattern: cabins, displays and the mirror target are created when the corresponding view is entered, then toggled rather than rebuilt on every camera change.
- Do not allocate in per-frame paths. Reuse scratch objects and buffers, update only changed texture/attribute data, and never issue redundant GPU uploads. A necessary exception needs a measured bound and a documented reason. Dirty flags and capped refresh rates are useful implementation evidence, not a substitute for profiling.
- Quality degradation must preserve essential function. Reduce resolution, draw distance, shadows and optional crowd/detail before controls, collision, simulation or access to core UI. A tier must not trade away a required action without an explicit product decision.

These are permanent decision rules, not claims that every current subsystem satisfies them or that a particular optimization improves frame time. Exceptions and costs need a measured reason and an explicit scope.

## Run and compare

```powershell
npm.cmd --prefix tools/build run build
npm.cmd --prefix tools/build run test:engine -- --browser
tools/.venv/Scripts/python -B -m unittest discover -s tools/tests -p "test_*.py"
node tools/build/architecture-baseline.mjs data/local/architecture-baseline dist
node tools/build/baseline-summary.mjs data/local/architecture-baseline --out=data/local/architecture-baseline/summary.json
```

Write benchmark outputs and summaries under the ignored `data/` tree. Use the same build configuration, hardware, local server, viewport, weather, graphics preset and sampling windows for both revisions. The runner writes the Git HEAD, built version, Node version, commands and exit codes to `runs.json`. Read the build version together with HEAD when profiling a dirty checkout or an external build tree.

The runner reuses the current probes. It alternates fresh-process and primed-cache starts and uses isolated Chrome processes across the startup arms. The primed arm loads once, navigates away, resets request counters and measures a second navigation. Only that arm gives local assets a cache lifetime. Check the observed wire bytes to confirm cache use. Filesystem, driver and OS caches vary independently. The scene and drive runs wait for loading to finish and settle before collecting frames. The drive is the existing kinematic route. Input and vehicle interactions use the separate runtime and gameplay probes.

Pass the first summary as the optional second argument to [baseline-summary.mjs](../../tools/build/baseline-summary.mjs) when summarizing a candidate. The comparison flags repeated measurements that cross the threshold and whose observed ranges separate. A flag calls for a paired rerun. Overlapping ranges need more observations to establish equivalence. Thresholds start at 3% for frame P95 or startup and 5% for JS heap. Review draw calls, triangles, allocation traces and size separately.

## Measurement contract

Every new result should make its comparison reproducible and its scope legible. Record:

- Source/build identity: Git HEAD, whether the worktree is dirty, generated catalog/build version, command and exit status. Do not present a dirty-worktree run as a clean baseline.
- Machine and runtime: OS, CPU and memory, GPU and graphics backend/driver where available, browser/version, Node/tool versions, and whether the run used a physical phone, desktop, emulated viewport or CPU-throttled profile. CPU throttling does not emulate a phone GPU or thermal behavior.
- Workload: named scene/route and camera mode, game state, traffic/crowd density, weather/time, input activity, online state, graphics tier, pixel ratio/DPR, viewport, and network/cache arm.
- Sampling: startup warm-up, settle criteria, discarded frames, measured duration/frame count, repetitions, process/profile reset, and whether a run is paired or alternated. Report sample count and median plus distribution/spread (at least P50/P95/P99 for frame intervals when available), not just a best FPS.
- Evidence type: identify whether the result is an assertion/smoke test, a screenshot, an aggregate frame measurement or an instrumented component measurement. A screenshot verifies pixels at one configuration, not frame cost; a whole-frame number does not attribute cost to one subsystem.

Keep historical results under their original revision and methodology. If either changes, label the comparison as unmatched and do not infer a regression or improvement until a controlled paired run is available.

## Instrumentation already available

| Scope | Existing probe | Interpretation |
| --- | --- | --- |
| Bootstrap, assets and tile readiness | [measure](../../tools/build/measure.mjs) | Navigation and resource milestones, transfer sizes, first GL draw, first GL draw after loading with the play UI active and the visible queue reaching zero. A draw command approximates first playability. The probe cannot observe display presentation. |
| Distributions and runtime resources | [enginebench](../../tools/build/enginebench.mjs), [scene sample](../../tools/build/signage-sample.js) | Fixed-scene frame samples, renderer counts, JS heap, long tasks and world counters. Heap samples include GC timing variance. |
| Traffic, pedestrians, UI, audio and gameplay | [rec](../../src/diagnostics/rec.js) | Opt-in system and stutter recording. It is loaded through the existing query flag. The default game keeps its existing animation hook and performs no additional instrumentation from this session. |
| Drive and streaming | [enginebench](../../tools/build/enginebench.mjs) `drive-solo` | CDP main-thread task time and sampled render time in a single browser. Full/drop timestamps bound tile residence. They do not measure the duration of synchronous disposal. World build steps expose aggregate main-thread work and named slow steps. |
| Walking and collision | [measure](../../tools/build/measure.mjs) with `--gameplay-modes` | The existing walking counters measure collision and interaction work. A separate smoke suite exercises driving, entering and leaving cars, and bridge collisions. |
| Deep CPU profiling | [profile](../../tools/build/profile.mjs), `drive-solo --cpu-profile` | Sampled main-thread and available dedicated-worker CPU stacks. Use top self samples for attribution. Inclusive scopes overlap. Worker CPU samples differ from per-job wall time and from time awaiting a slot in the worker queue. |
| Resource retention | [memory](../../tools/perf/memory.mjs) | Explicit collections, repeat starts, typed-array backing storage and GL allocation estimates. Windows reports JS, GL and canvas data. Physical process footprint uses the existing macOS probe. |

The remote exposed `main` and `feature/gameplay-e-diagnostica` during this session. The branch already contains the startup diagnostics and existing recording tools. The history also contains the removal of an unused overlay. The audit found no separate advertised performance branch to integrate.

## Test scope

The report treats the unit suites, real-browser runtime smoke tests, tile integrity comparison and the production build as separate gates. The Windows host has no Linux runtime installed. The commands use Node and Puppeteer with shared platform-specific browser discovery. Linux behavior needs a run on Linux.

The functional gate passed the production build, 88 Python tests, six JavaScript unit programs, both browser runtime programs and both production signage smoke modes. The repeated strict tile report retained all 1,122 tiles, with 133 updates and no errors. It verified preservation of the previously published overlays, tracked base content and manifest byte counts. The existing AMAT gaps remain recorded in [SIGNAGE.md](../SIGNAGE.md).

## Desktop startup results

The Windows 10.0.26300 x64 host used an Intel Core i5-1145G7, 15.7 GiB of RAM and Intel Iris Xe through ANGLE/D3D11. Node was 26.13.0 and headless Chrome was 158.0.8127.38. The viewport was 1280 × 720 at DPR 1, with clear weather at noon, the high graphics preset, a fresh browser profile per arm and no network or CPU throttling.

| Metric | Fresh process | Primed HTTP cache |
| --- | ---: | ---: |
| Ready, wall time | 14.29 s | 10.62 s |
| First GL draw | 1.55 s | 1.12 s |
| GL draw after loading with play UI active | 13.74 s | 9.18 s |
| Visible tiles ready | 13.49 s | 10.07 s |
| Bytes served through ready | 4,675,815 | 20,701 |

These are medians of three executions per cache arm. The play-state marker has two observations per arm because the first pair used a check against the debug object, which does not expose the state. Later runs use the existing play UI state. The primed observations still include between 8.02 and 11.21 seconds of wall time to ready. The transfer counts and tile milestones help distinguish cache use from the remaining work.

## Settled scenes

Each desktop cell reports the median of three runs of 180 frames. Resource counts come from Three.js and visible scene objects. A material in the visible scene can still be culled at draw time.

| Scene | FPS | Frame P50/P95/P99, ms | Draw calls | Triangles | Geometries / textures / materials | JS heap, MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Quattro Canti | 59.7 | 16.7 / 17.1 / 17.4 | 247 | 747,433 | 445 / 191 / 229 | 361 |
| Ballarò | 55.7 | 16.7 / 33.2 / 33.6 | 304 | 900,343 | 414 / 172 / 191 | 337 |
| Porto | 60.0 | 16.7 / 16.9 / 17.1 | 251 | 657,259 | 380 / 106 / 122 | 174 |
| Via Dante | 60.0 | 16.7 / 16.9 / 17.2 | 215 | 610,768 | 358 / 127 / 144 | 265 |
| Via Libertà | 60.0 | 16.7 / 16.9 / 17.0 | 240 | 763,954 | 299 / 93 / 112 | 211 |
| Mondello | 57.5 | 16.7 / 17.2 / 33.5 | 347 | 953,016 | 385 / 81 / 106 | 352 |
| Sferracavallo | 60.0 | 16.7 / 16.9 / 17.4 | 149 | 250,196 | 210 / 53 / 69 | 290 |

The largest named build steps observed in these runs were full building generation (`bldFull`) in tile `-2_-3` at 220.8 ms near Via Libertà and 195.6 ms near Via Dante. Ballarò recorded 136.7 ms in that stage for tile `-1_0`. These are maxima of the stage's wall-clock observations. They can include scheduling and GC and should be profiled before changing building generation.

## Cockpit evidence and gaps

The current cockpit/display implementation and the exact scope of its existing screenshots and tests are recorded in [VEHICLE-INTERIORS.md](VEHICLE-INTERIORS.md). The old whole-scene baseline above is not a cockpit-mode comparison. A recorded three-second Quattro Canti mode sample in `docs/gameplay-piedi/AUDIT.md` reported 56.9 FPS and 279 draw calls while walking and 60 FPS and 192 draw calls in the cabin on build `app.b31f494c7d.js`; the note does not report repeated runs or hardware for that sample. Treat it as a limited historical observation, not a before/after attribution or present-worktree result.

No controlled cockpit-specific CPU/GPU pass time, phone GPU result, long-session resource-retention result, thermal soak, or matched before/after cockpit benchmark is recorded here. The current screenshots and mode checks do not fill those gaps.

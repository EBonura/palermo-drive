# Palermo Drive — Runtime Stability & Architecture Consolidation

This document records the baseline audit, instrumentation fixes, shared frame-budget scheduler, shader/streaming pipeline consolidation, paired A/B benchmarks, and architectural quality gates.

## 1. Baseline & Quantitative Code Audit

- **Reference Commit**: `a7d4583d3fdc6a7ba2224518f9e3a5f6dcf9ce54` on branch `feature/gameplay-e-diagnostica` (preserving uncommitted local edits in [startmap.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/startmap.js)).
- **Baseline Snapshots** (stored outside Git in the session artifact directory):
  - `pre-consolidation-backup` (`4,415` files + `manifest.sha256`).
  - `baseline-dist` (frozen `dist/` bundle `app.a5c5084fd7.js`).
- **Quantitative Inventory (Stage 1 -> Stage 7)**:
  - Runtime `src/`: `344` files, `98,492 -> 98,607` lines (`84,919 -> 85,023` effective SLOC), `3,891 -> 3,894` functions, `45 -> 46` classes, `1,202 -> 1,204` exports.
  - Runtime `assets/` JS: `20` files, `3,488` lines (`3,085` SLOC), `130` exports.
  - Tests (`tools/tests/`): `109 -> 111` files (`11,953 -> 12,058` SLOC).
  - Offline tools (`tools/`): `158` files (`16,617` SLOC).
  - Bundle `dist/js/app.*.js`: `5,927,703 B -> 5,930,729 B` raw (`2,007,888 B -> 2,009,337 B` gzip, `1,602,232 B -> 1,603,724 B` brotli).
  - Multi-module circular dependencies across `364` runtime modules: **`0`**.

## 2. Instrumentation Verification & Clock Fix

- **Root Cause of `-4.6 ms` Anomaly**: Earlier harness timing initialized `prev = performance.now()` outside `requestAnimationFrame` and computed `now - prev` against `requestAnimationFrame`'s VSync `DOMHighResTimeStamp`, which can precede an IPC `evaluate()` call by several milliseconds.
- **Resolution**: `stability-profiler.mjs` measures inter-frame intervals strictly `rAF -> rAF` using the first `requestAnimationFrame` timestamp as baseline, reports explicit `anomalies: { negative, zero }` counts without silent filtering, and separates `?rec` diagnostics from the `src/diagnostics/rec.js` typed-array recorder. Both `baseline-dist` and candidate `dist/` runs recorded `negative: 0, zero: 0`.

## 3. Architectural & Runtime Stability Changes

- **Shared Frame Budget & Hysteresis ([slice.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/slice.js))**: Evolved `slice` / `sliceOver` into `frameBudget` (`FrameBudgetCoordinator`) with smoothed `ewmaMs`, load-tier hysteresis (`loadTier` `0/1/2`), and reserve-aware `claim(maxMs, minMs, reserveMs)` while keeping `slice` / `sliceOver` backward compatible.
- **Cooperative Shader Queue ([warm.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/warm.js))**: Post-loading `prepare(root)` enqueues unseen `(material, kind)` compilations into `pendingQueue` instead of compiling main + mirror + synchronous `depth()` shaders inside `world.js` `setPart()` or `scene.add()`. `warm.pump(budgetMs, maxItems)` drains at most `1` queued entry per frame with `allowAsync = true` for both main and depth passes.
- **Budgeted Streaming & Props ([world.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/world.js), [props.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/props.js), [main.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/main.js))**:
  - `world.update()` claims `runTasks` budget from `frameBudget`, caps `farUpdate(1)` to `1` dirty chunk per normal frame, and gates `refreshContext()` on `frameBudget.over(3.5)`.
  - Removed `props.pump()` from `scene.onBeforeRender` so tile prop generation never runs mid-WebGL draw pass; `main.js` invokes `propsApi.pump(camera)` and `game.warm.pump(...)` once per frame inside the shared budget.
- **LOD1 Traffic Integration & Hot-Path Consolidation ([parametric-vehicles.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/parametric-vehicles.js), [player-controller.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/player-controller.js), [vehicle.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/vehicle.js))**:
  - Switched `buildParametricTrafficGeometry` default `lodLevel` to `1` (`traffic.js` and `parked-families.js` automatically use LOD1 exterior meshes without breaking `traffic-runtime-integration.mjs`).
  - Consolidated `updatePedestrianSprite` into [player-controller.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/player-controller.js) (shrinking `main.js` by `19` inline lines and replacing `Math.hypot` with `Math.sqrt`), and reused module-level scratch matrices/vectors in `buildStreetMesh`.
- **Quality Gates ([architecture-gates.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/architecture-gates.mjs), [frame-budget.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/frame-budget.mjs))**: Enforces zero circular runtime dependencies, foundation layer import boundaries, headless builder purity, and `frameBudget` hysteresis contracts.

## 4. Paired A/B Benchmark Comparison (`baseline-dist` vs Final `dist/`)

Identical headless Chrome runs (`?debug&fixres&gfx=medium&ui=none&rec`, `1280x800`, mounted `modern-hatch`):

| Scenario | Baseline (`baseline-dist`) | Final (`dist/`) | Delta |
| :--- | :--- | :--- | :--- |
| `driveCentroStats` (`300` frames) | `p99: 116.8 ms`, `max: 250.2 ms`, `over50: 5`, `over100: 4`, `over250: 1` | `p99: 50.0 ms`, `max: 150.1 ms`, `over50: 3`, `over100: 3`, `over250: 0` | **`p99 -57.2%`**, **`max -40.0%`**, `over250: 0` |
| `coldMirrorSwitch` (`20` frames) | `max: 166.8 ms`, `newPrograms: 2`, `over50: 1`, `over100: 1` | `max: 66.7 ms`, `newPrograms: 0`, `over50: 1`, `over100: 0` | **`max -60.0%`**, `0` new programs |
| `postTeleportStats` (`240` frames) | `p99: 16.8 ms`, `max: 33.3 ms`, `over50: 0` | `p99: 33.2 ms`, `max: 33.4 ms`, `over50: 0`, `over100: 0` | Stable (`0` spikes `>50 ms`) |
| `recSummary` (full session) | `1,122` frames, `p99: 216.8 ms`, `max: 683.7 ms` | `1,143` frames, `p99: 166.7 ms`, `max: 467.0 ms` | **`p99 -23.1%`**, **`max -31.7%`** |
| `idleStats` / `mirrorDriveStats` | `idle max: 250.2 ms` / `mirror max: 250.2 ms` | `idle max: 250.3 ms` / `mirror max: 266.8 ms` | Isolated `~250 ms` ANGLE/GC frame remains |

## 5. Verification & Status Classification

- **VERIFIED IN GAME**: Production bundle `node tools/build/build.mjs` (`app.383caafd8d.js`), paired Chrome A/B profiler (`stage2-baseline-profile.json` vs `stage7-final-profile.json`, `0` errors, `0` clock anomalies), and multi-run `runtime-foot.mjs` checks.
- **VERIFIED OFFLINE**: All `19` Node test scripts (`architecture-gates.mjs`, `frame-budget.mjs`, `vehicle-construction-validation.mjs`, `parametric-vehicles.mjs`, `traffic-panel-slots.mjs`, `traffic-runtime-integration.mjs`, `garage-catalog.mjs`, `vehicle-moving-parts.mjs`, `vehicle-interactions.mjs`, `plate-generator.mjs`, `player-vehicle-rigs.mjs`, `traffic-presets.mjs`, `world-construction-foundation.mjs`, `world-collision-integration.mjs`, `cockpit-geometry.mjs`, `traffic-civil-details.mjs`, `two-wheel-traffic.mjs`, `bus-geometry.mjs`, `player-controller.mjs`) and Python unit suite (`88` tests in `2.172s`, `OK`, `1` skipped).
- **PARTIAL / OPEN LIMITS**: Isolated `~250 ms` single-frame spikes still occur once per `idleStats` / `mirrorDriveStats` window during initial post-boot WebGL/GC settling; 20–30 minute continuous soak sessions were not executed within this interactive run. Note also that the offline world audit script lives at [audit-world-collisions.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/audit-world-collisions.mjs) rather than under `tools/tests/`.
- **NOT MIGRATED**: Legacy `490` player rigs, `21` historical traffic presets, `11` two-wheeler families, and `265` landmark/monument descriptors remain preserved on their existing pipelines.

## 6. Continuous Architecture Reengineering — Checkpoint 1

- **Checkout baseline**: branch `feature/gameplay-e-diagnostica`, HEAD `aba5901bb95e357c572412f37eaf3420ba8b222e`. Existing `src/startmap.js` edits and untracked baking/input artifacts were copied outside the repository and excluded from this checkpoint. Baseline manifest and separate build: `%TEMP%/palermo-drive-baseline-20261203-021005/`.
- **Pre-change area inventory** (manual SLOC counts exclude blank lines and lines beginning with comment markers; generated assets and tests excluded): props `12 files / 4,177 lines / 3,743 SLOC / 287,317 B`; world `1 / 1,901 / 1,669 / 146,397 B`; buildings and architecture `10 / 2,739 / 2,495 / 160,572 B`; wall modules `5 / 852 / 736 / 76,010 B`; markets `2 / 446 / 381 / 32,998 B`; missions and jobs `11 / 3,633 / 3,103 / 270,837 B`; gameplay events `8 / 1,598 / 1,412 / 127,265 B`. These are inventory counts, not reduction claims.
- **Change**: `SegmentGrid2D` now stamps visited segment records per query, so a long segment replicated into multiple grid cells is geometrically evaluated once. Stamps are reset safely if the monotonic query counter reaches its integer limit. Added `tools/tests/props-spatial-context.mjs` for overlapping-cell, negative-coordinate, radius, filtering, and result checks.
- **Measurement**: a synthetic local workload (240 long segments, 12,000 nearest queries, five runs) changed from median `29.25 ms` to `15.53 ms` (`-46.9%`). This is an isolated microbenchmark, not an in-game performance claim. Props source grew by `15` lines, `14` SLOC, and `470 B`; this checkpoint improves query work, not maintenance-code size. The production output grew by `222 B`; world data stayed at `1,123` files. No gameplay A/B or soak run was performed.
- **Verification**: `props-spatial-context.mjs`, `props-lifecycle.mjs`, `prop-tile-batches.mjs`, `world-construction-foundation.mjs`, `architecture-components.mjs`, `architecture-gates.mjs` (365 runtime modules, 0 cycles), Python unit suite (`88` passed, `1` skipped; optional lidar/DEM inputs unavailable), and production build all passed.
- **Backlog**: (1) **Props generation profiles and placement rules** — high benefit, medium risk; map repeated candidate generation/occupancy logic, then migrate one category with deterministic parity. (2) **Market/props component reuse** — high benefit, medium risk; compare stall primitives with street furniture and existing composition APIs. (3) **World tile task lifecycle** — high benefit, high risk; audit cancellation, registration, and disposal before changing streaming. (4) **Building profile and facade generation** — high benefit, high risk; measure duplicated construction paths and preserve landmark output. (5) **Wall pipeline** — medium benefit, medium risk; verify actual runtime/offline consumers before merging painter, texture, and worker responsibilities. (6) **Mission/job/event definitions** — high file-count potential, high risk; inventory save IDs, lifecycle, and language strings before data migration.
- **Next checkpoint**: start with props generation/placement, where the declared priority and existing deterministic lifecycle coverage offer the best benefit-to-risk ratio. Re-measure the full props perimeter before claiming code reduction.

## 7. Continuous Architecture Reengineering — Checkpoint 2

- **Area**: wall painter and worker task. `wall-task.js` contained only the pool adapter for the existing deterministic painters. Moved `wallsTask` into `wall-paint.js`, updated `tasks.js` and related source references, and removed the separate module. The task payload, transfer buffers, taint check, and painter remain unchanged.
- **Net wall perimeter**: `5 -> 4` runtime files, `852 -> 850` lines, `736 -> 735` manual SLOC, and `76,010 -> 75,613 B` (`-397 B`). No texture or geometry implementation was duplicated.
- **Verification**: `texture-engine.mjs` (including a guard for the removed module and task registration), `fence-profile.mjs`, `architecture-gates.mjs` (`364` runtime modules, 0 cycles), Python unit suite (`88` passed, `1` skipped), and a separate production build passed. The output remains `1,436` files / `57,073,010 B`; the app bundle is `5,929,354 B`. Optional lidar and hill DEM inputs remain unavailable to the Python tests.
- **Status**: `VERIFIED OFFLINE`. No browser or in-game texture comparison was run; pixel parity is inferred from moving the existing task body verbatim and preserving painter code.
- **Next**: return to props generation/placement and look for a migration that reduces the full props perimeter, prioritizing repeated candidate scans and maintaining deterministic output. Avoid counting module moves as code reduction.

## 8. Continuous Architecture Reengineering — Checkpoint 3

- **Area**: building footprint index in `spatial-context.js`. Replaced the per-`nearWall` allocation of a `Set` with per-query stamps on indexed footprint records. The query still scans the same cells and evaluates the same outer edges; `inB`, holes, concave footprints, and normal orientation remain unchanged.
- **Measurement**: alternating A/B on `400` synthetic footprints and `12,000` queries over `10` rounds produced median `15.02 ms` with the original `Set` and `13.75 ms` with stamps (`-8.4%`). This microbenchmark measures the index helper only. The props perimeter is now `12 files / 4,197 lines / 3,762 SLOC / 287,969 B`, up from the initial `4,177 / 3,743 / 287,317`; the two props performance checkpoints have not reduced code size. Production output is `1,436` files / `57,073,084 B`, with a `5,929,428 B` app bundle. No in-game A/B was run.
- **Verification**: `props-spatial-context.mjs` now covers negative coordinates, overlapping segment cells, courtyard holes, concave footprints, and repeated nearest-wall queries. `props-lifecycle.mjs`, `prop-tile-batches.mjs`, `world-construction-foundation.mjs`, `architecture-gates.mjs` (`364` runtime modules, 0 cycles), Python (`88` passed, `1` skipped), and the production build passed. Optional lidar/DEM inputs were unavailable.
- **Status**: `VERIFIED OFFLINE`; performance result is `EXPERIMENTAL` pending an in-game workload. Continue the audit toward removing duplicated placement logic and reducing maintained props code, not just query allocations.

## 9. Continuous Architecture Reengineering — Checkpoint 4

- **Area**: props placement candidate lookups. Replaced linear arrays for planted trees, zebra-crossing footprints, and bus stops with the existing `PointGrid2D` shared spatial primitive. Exact strict-radius semantics are retained; placement ordering and random streams are unchanged.
- **Parity**: the full `0_0` tile mesh fingerprint (geometry, instance transforms, and colors) matches the captured pre-migration SHA-256 `2a1d7e04369e6443e1d0cdc5485d202f1b4f0dc2fe034e49ded997eda1ac52c6`. Reloaded tile fingerprint is also checked. This covers one representative deterministic tile, not the entire map.
- **Measurement**: a synthetic workload of 200 points and 12,000 radius queries over 10 alternating rounds measured median `43.8112 ms` for linear scans and `2.0859 ms` for `PointGrid2D` (`-95.2%`). This is an isolated microbenchmark, not an in-game performance claim. `src/props.js` is now `2,086` lines / `1,846` manual SLOC / `146,241 B`; the full props perimeter was not re-counted in this checkpoint.
- **Verification**: `props-lifecycle.mjs`, `props-spatial-context.mjs` (including exclusive radius boundary), `prop-tile-batches.mjs`, `world-construction-foundation.mjs`, `architecture-gates.mjs` (`364` runtime modules, 0 cycles), Python (`88` passed, `1` skipped), and production build passed. Optional lidar/DEM inputs remain unavailable. Production output: `1,436` files / `55,735.4 KB` raw / `37,737.1 KB` estimated gzip.
- **Status**: `VERIFIED OFFLINE`; synthetic performance result remains `EXPERIMENTAL` pending an in-game workload. Next audit: repeated market and street-furniture placement composition, seeking shared rules and measurable reduction without changing deterministic output.

## 10. Continuous Architecture Reengineering — Checkpoint 5

- **Area**: parked-car clearance against zebra crossings. Replaced the per-car scan of every generated zebra footprint with a query against the existing point grid. The broad phase covers the prior axis-aligned 15 m candidate window; the exact oriented rectangle test and strict comparisons remain unchanged. Removed the now-redundant full footprint array.
- **Parity**: the full `0_0` tile mesh fingerprint remains equal to the pre-migration SHA-256 `2a1d7e04369e6443e1d0cdc5485d202f1b4f0dc2fe034e49ded997eda1ac52c6`. Added integration checks for nearby and distant zebra footprints in the parking test. No timing claim is made for this checkpoint; the attempted direct Node microbenchmark could not load project modules because the standalone environment cannot resolve `three` outside the build/test harness.
- **Verification**: `bus-corridors.mjs`, `props-lifecycle.mjs`, `props-spatial-context.mjs`, `prop-tile-batches.mjs`, `world-construction-foundation.mjs`, `architecture-gates.mjs` (`364` runtime modules, 0 cycles), Python (`88` passed, `1` skipped), and production build passed. Optional lidar/DEM inputs remain unavailable. Production output: `1,436` files / `55,735.5 KB` raw / `37,737.2 KB` estimated gzip.
- **Status**: `VERIFIED OFFLINE`; deterministic output is verified for one tile. Next audit: measure the remaining per-car loops over parking bays, mapped signs, and lane marks, and select the broad phase with the best measured benefit and lowest parity risk.

## 11. Continuous Architecture Reengineering — Checkpoint 6

- **Area**: parked-car clearance against vertical traffic signs and cycle-lane marks. Replaced the per-car scans of the complete sign and cycle-mark arrays with `PointGrid2D` queries. Query radii cover the original square broad-phase windows; the original strict/inclusive bounds and oriented footprint tests remain in the predicates.
- **Parity**: the deterministic `0_0` tile mesh fingerprint remains equal to the captured baseline SHA-256 `2a1d7e04369e6443e1d0cdc5485d202f1b4f0dc2fe034e49ded997eda1ac52c6`. Parking integration checks cover nearby and distant signs and cycle marks. No timing claim is made; in-game workload profiling remains outstanding.
- **Verification**: `bus-corridors.mjs`, `props-lifecycle.mjs`, `props-spatial-context.mjs`, `prop-tile-batches.mjs`, `world-construction-foundation.mjs`, `architecture-gates.mjs` (`364` runtime modules, 0 cycles), Python (`88` passed, `1` skipped), and production build passed. Optional lidar/DEM inputs remain unavailable. Production output: `1,436` files / `55,735.5 KB` raw / `37,737.1 KB` estimated gzip.
- **Status**: `VERIFIED OFFLINE`; one deterministic tile confirms parity. Next: inspect the remaining parking-bay loops and full props-area size before selecting another change.

## 12. Continuous Architecture Reengineering — Checkpoint 7

- **Area**: parked-car clearance against mapped and inferred parking bays. Replaced the per-car array scans with two `PointGrid2D` indexes: one for nearby-tile bays used when testing a car in a mapped bay, and one for all reserved footprints used otherwise. Both retain the previous square prefilter and exact centre-distance test.
- **Parity**: the lifecycle test's full `0_0` tile mesh fingerprint remains equal to baseline SHA-256 `2a1d7e04369e6443e1d0cdc5485d202f1b4f0dc2fe034e49ded997eda1ac52c6`. Parking integration checks cover nearby and distant reserved footprints. No timing claim is made; real in-game profiling remains outstanding.
- **Verification**: `bus-corridors.mjs`, `props-lifecycle.mjs`, `props-spatial-context.mjs`, `prop-tile-batches.mjs`, `world-construction-foundation.mjs`, `architecture-gates.mjs` (`364` runtime modules, 0 cycles), Python (`88` passed, `1` skipped), and production build passed. Optional lidar/DEM inputs remain unavailable. Production output: `1,436` files / `55,735.6 KB` raw / `37,737.2 KB` estimated gzip.
- **Status**: `VERIFIED OFFLINE`; one deterministic tile confirms parity. Next audit: check the implementation's candidate counts against actual tile data and revisit total props maintenance size before another migration.

## 13. Continuous Architecture Reengineering — Checkpoint 8

- **Area**: lazy construction of optional props point grids. Runtime instrumentation on tile `0_0` found three empty 12 m grids (parking bays, vertical signs, and cycle marks) and one empty 24 m zebra-footprint grid. Those grids are now created only when their corresponding data exists; bus-stop indexing is lazy too. The 24 m query count on this tile fell from `1,327` to `1,302` because the unused zebra-footprint lookup was removed. This is a query-count result, not a timing or FPS claim.
- **Parity and sample scope**: `props-lifecycle.mjs` still verifies the complete deterministic `0_0` mesh fingerprint against `2a1d7e04369e6443e1d0cdc5485d202f1b4f0dc2fe034e49ded997eda1ac52c6`. This sample has no vertical signs, cycle marks, or fitting inferred parking bays (`parkingSurfaceAt` is intentionally false in that test); the world inventory separately shows a maximum of 815 mapped bays in tile `-2_-3`, so this sample does not establish performance for dense-signage tiles.
- **Code-size audit**: current props perimeter remains `12 files / 4,205 lines / 3,770 manual SLOC`, versus baseline `12 / 4,177 / 3,743` (git blob bytes `284,660` versus `283,382`). The indexed work has not reduced maintained props code; future checkpoints must target real duplication/removal, not add indexes by default.
- **Verification**: `props-lifecycle.mjs`, `bus-corridors.mjs`, `props-spatial-context.mjs`, `prop-tile-batches.mjs`, `world-construction-foundation.mjs`, `architecture-gates.mjs` (`364` runtime modules, 0 cycles), Python (`88` passed, `1` skipped), and production build passed. Optional lidar/DEM inputs remain unavailable. Production output: `1,436` files / `55,735.8 KB` raw / `37,737.4 KB` estimated gzip.
- **Status**: `VERIFIED OFFLINE`; deterministic parity holds for the fixture tile. Next work should use dense real tiles for profiling, then remove or consolidate repeated props placement code to reverse the measured source growth.

## 14. Continuous Architecture Reengineering — Checkpoint 9

- **Area**: market and poor-quarter street-name classification in `props.js`. Promoted the three regexes from per-tile generator state to module constants and derived the broader market regex from the historical-stall regex, removing the duplicated eight-name pattern. The stall classifier still matches only the eight historic market streets; the wider wear/litter classifier still adds Capo, Carini, and Beati Paoli.
- **Code size**: normalized `src/props.js` source bytes decreased by `29 B` against the pre-change branch head. This is a small local cleanup; the total props perimeter remains above the original baseline documented in checkpoint 8.
- **Verification**: `props-lifecycle.mjs` (full deterministic `0_0` tile fingerprint), `bus-corridors.mjs`, `props-spatial-context.mjs`, `prop-tile-batches.mjs`, `world-construction-foundation.mjs`, `architecture-gates.mjs` (`364` runtime modules, 0 cycles), Python (`88` passed, `1` skipped), and production build passed. Optional lidar/DEM inputs remain unavailable. Production output: `1,436` files / `55,735.9 KB` raw / `37,737.3 KB` estimated gzip.
- **Status**: `VERIFIED OFFLINE`; one deterministic tile confirms placement parity. Continue toward larger deduplication/removal opportunities and profile dense signage tiles before making further index changes.

## 15. Continuous Architecture Reengineering — Checkpoint 10

- **Area**: props litter and market-waste placement. Merged the repeated `free` + `lane` checks into a shared `freeLane` predicate at six call sites. It preserves the original evaluation order (`inB`, occupancy radius `0.55`, then road/raised/paving); the separate `lane` predicate remains for mega-waste footprint checks that intentionally ignore occupancy.
- **Code size**: the complete props perimeter stayed at `12 files / 4,206 lines / 3,771 manual SLOC`; normalized bytes decreased by `52 B` against the pre-change branch head. This consolidation reduces repeated conditions but does not reduce line-based SLOC.
- **Verification**: `props-lifecycle.mjs` (full deterministic `0_0` fingerprint), `bus-corridors.mjs`, `props-spatial-context.mjs`, `prop-tile-batches.mjs`, `world-construction-foundation.mjs`, `architecture-gates.mjs` (`364` runtime modules, 0 cycles), Python (`88` passed, `1` skipped), and production build passed. Optional lidar/DEM inputs remain unavailable. Production output: `1,436` files / `55,735.9 KB` raw / `37,737.3 KB` estimated gzip.
- **Status**: `VERIFIED OFFLINE`; one deterministic fixture tile confirms parity. Next: continue auditing placement sequences for repeated validation and emission logic, prioritizing removal of maintained code while retaining random-stream order.

## 16. Continuous Architecture Reengineering — Checkpoint 11

- **Area**: world streaming landmark readiness. `lmReady` and `lmNeighboursPending` independently traversed the same tile rectangle and applied the same pending-neighbour predicate. `lmReady` now delegates that check to `lmNeighboursPending`; anchor readiness and the 8-second timeout still run first and are unchanged.
- **Code size**: removed five net lines and `339 B` from `src/world.js` (`1` line added, `6` removed). No new module or wrapper was introduced.
- **Verification**: `world-workers.mjs`, `world-collision-integration.mjs` (100k hot-loop queries), `world-construction-foundation.mjs`, `architecture-gates.mjs` (`364` runtime modules, 0 cycles), Python (`88` passed, `1` skipped), and production build passed. Optional lidar/DEM inputs remain unavailable. Production output: `1,436` files / `55,735.6 KB` raw / `37,737.2 KB` estimated gzip.
- **Status**: `VERIFIED OFFLINE`; the scan predicate is shared and the timeout/readiness branches remain in place. Next: audit the remaining tile task state transitions for repeated disposal/registration sequences with real consumers before consolidating.

## Continuous Architecture Reengineering — Checkpoint 12

- **Area**: world tile release lifecycle. Full tile release now drops its lean-renderer occlusion grid before unregistering the tile's other resources, matching the existing downgrade path. This prevents a released tile's occlusion raster from remaining registered.
- **Regression guard**: added `world-lifecycle.mjs`, a static source guard requiring both downgrade and full release to drop their occlusion grid, with release ordering checked before other teardown. This is a source-level guard, not a browser streaming soak test.
- **Verification**: `world-lifecycle.mjs`, `world-workers.mjs`, `world-collision-integration.mjs` (100k queries), `world-construction-foundation.mjs` (5 pilots), and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped; optional lidar/DEM inputs unavailable. Production build passed to a temporary output directory: 1,436 files / 55,735.6 KB raw / 37,737.2 KB estimated gzip.
- **Status**: `VERIFIED OFFLINE`; no in-game tile-streaming soak was performed. Continue auditing concrete world resource transitions and props placement duplication.

## Continuous Architecture Reengineering — Checkpoint 13

- **Area**: interrupted world physics registration. `registerPhysics` now marks its in-progress state separately from completed physics, so `unregisterPhysics` can clean partial roof maps, wall/name grid entries, and road vertices when a tile changes LOD or is released mid-build. The completed `phys` flag keeps its prior meaning for collision and readiness consumers.
- **Regression guard**: extended `world-lifecycle.mjs` to require the in-progress marker lifecycle and to ensure partial roof state is cleared before the no-op guard; teardown must also clear partial road vertices.
- **Verification**: `world-lifecycle.mjs`, `world-workers.mjs`, `world-collision-integration.mjs` (100k queries), `world-construction-foundation.mjs` (5 pilots), and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped; optional lidar/DEM inputs unavailable. Production build passed to a temporary output directory: 1,436 files / 55,735.7 KB raw / 37,737.3 KB estimated gzip.
- **Status**: `VERIFIED OFFLINE`; interruption behavior is guarded at source level, not exercised through an in-game streaming soak. Continue auditing streaming cancellation and consolidate repeated placement work only where parity can be measured.

## Continuous Architecture Reengineering — Checkpoint 14

- **Area**: procedural crosswalk duplicate suppression in `props.js`. Replaced the growing `done` coordinate array and its full scans with the existing `PointGrid2D` primitive. The same coordinates enter the index at the same decisions, and strict `<10 m` / `<12 m` duplicate radii and insertion order are preserved. This removes linear scans but is a local optimization, not a measured in-game speed claim.
- **Code size**: `src/props.js` stayed at 2,097 lines and decreased by 5 normalized UTF-8 bytes versus the prior branch head; this is effectively no source-size reduction.
- **Parity and verification**: `props-lifecycle.mjs` (mid-build cancellation and reload determinism), `props-spatial-context.mjs`, `bus-corridors.mjs`, `prop-tile-batches.mjs`, and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped; optional lidar/DEM inputs unavailable. Production build passed to a temporary output directory: 1,436 files / 55,735.7 KB raw / 37,737.3 KB estimated gzip.
- **Status**: `VERIFIED OFFLINE`; the fixture lifecycle test protects deterministic output, but this narrow change has no dedicated timing benchmark. Continue prioritizing larger repeated placement paths and maintained-code reduction.

## Continuous Architecture Reengineering — Checkpoint 15

- **Area**: lazy allocation for the checkpoint 14 crosswalk duplicate index. The `PointGrid2D` now exists only after a mapped or generated crossing is admitted to the duplicate set; tiles with no crossing avoid allocating its internal `Map`. Candidate checks remain strict-radius queries and the golden tile remains unchanged.
- **Verification**: `props-lifecycle.mjs` (mid-build cancellation and reload determinism), `props-spatial-context.mjs`, and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped; optional lidar/DEM inputs unavailable. Production build passed to a temporary output directory: 1,436 files / 55,735.7 KB raw / 37,737.3 KB estimated gzip.
- **Status**: `VERIFIED OFFLINE`; the golden fixture confirms parity, but memory and in-game timing were not directly profiled. Continue seeking larger source-level consolidation opportunities in props placement and construction.

## Continuous Architecture Reengineering — Checkpoint 16 (candidate audit)

- **Candidate reviewed**: shop-awning duplicate checks used `placed.some(...)`. A temporary `PointGrid2D` version was tested and then reverted: it increased normalized `src/props.js` by 27 bytes, and no representative timing data showed that the added index would pay for itself at this candidate count. No behavior change was retained.
- **Backlog update**: defer another per-category placement index unless a dense-tile profile demonstrates a useful win. A higher-value consolidation candidate is the three balcony emitters in `buildings.js`; first add a real building-geometry golden fixture covering old-town, post-war, and default balcony paths so a shared emitter can be parity-checked.

## Continuous Architecture Reengineering — Checkpoint 17

- **Area**: tile physics registration state. Removed the `physicsBuilding` boolean introduced in checkpoint 13. `registerPhysics` creates `t.roofs` before its first yield, so the existing roof-map presence already marks partial registration; `unregisterPhysics` now uses that owned resource together with `phys` and pending segment-grid entries to decide whether cleanup is needed. This retains partial roof/grid/road-vertex cleanup without another tile-state flag.
- **Verification**: `world-lifecycle.mjs`, `world-workers.mjs`, `world-collision-integration.mjs` (100k queries), `world-construction-foundation.mjs` (5 pilots), and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped; optional lidar/DEM inputs unavailable. Production build passed to a temporary output directory: 1,436 files / 55,735.6 KB raw / 37,737.3 KB estimated gzip.
- **Status**: `VERIFIED OFFLINE`; the static guard asserts the partial-state marker is created before the first yield. A full in-game interruption soak remains outstanding. Next: construct the geometry golden for the three balcony modes before consolidating their repeated rail emission.

## Continuous Architecture Reengineering — Checkpoint 18

- **Area**: building balcony rail emission. The old-town, post-war, and standard balcony builders repeated the same front and optional side rail geometry. Consolidated it into one local `emitRail` implementation while retaining each caller's rail material, side omissions, slab/bracket geometry, and UV dimensions.
- **Code size**: `src/buildings.js` decreased by 2 lines and 1,095 normalized UTF-8 bytes versus the prior branch head. The existing per-style balcony construction remains distinct; this checkpoint consolidates only the repeated railing surface emission.
- **Geometry baseline**: added `buildings-geometry-golden.mjs`, capturing complete building mesh attribute/index hashes and style/triangle counts for real tiles `0_0` and `-5_-6`. Both hashes and counts match after consolidation. The canvas is stubbed, so this protects generated geometry and vertex data, not rendered facade pixels or texture appearance.
- **Verification**: `buildings-geometry-golden.mjs`, `building-engine.mjs`, `building-profile.mjs`, and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped; optional lidar/DEM inputs unavailable. Production build passed to a temporary output directory: 1,436 files / 55,734.9 KB raw / 37,737.1 KB estimated gzip.
- **Status**: `VERIFIED OFFLINE`; geometry parity is exact on one historic-centre and one peripheral tile. Next: use the new harness to audit repeated slab/bracket emission and extend fixtures if the additional modes are not represented.

## Continuous Architecture Reengineering — Checkpoint 19

- **Area**: mission reward aggregation. Replaced the `filter().reduce()` chain for per-item rewards with a single `reduce()` that includes only `collect-item` objectives. This keeps the same reward calculation while avoiding the intermediate filtered array.
- **Code size**: `src/mission-engine.js` decreased by 2 lines and increased by 1 normalized UTF-8 byte versus the prior branch head; this is a small allocation reduction, not a meaningful source-size win.
- **Verification**: `mission-engine.mjs` (lifecycle, multi-objective progression, timer precision, reward idempotency, job wiring, and cleanup), `architecture-gates.mjs` (364 runtime modules, 0 cycles), Python (88 passed, 1 skipped), and production build passed. Optional lidar/DEM inputs were unavailable. Build output: 1,436 files / 55,734.9 KB raw / 37,737.1 KB estimated gzip.
- **Candidate review**: balcony slab emission was trialed against the geometry goldens and reverted because it increased `src/buildings.js` by 116 normalized bytes. Continue prioritizing larger source reductions and use the building geometry fixture for any later surface consolidation.
- **Status**: `VERIFIED OFFLINE`; the reward path is covered by the mission-engine suite. No in-game performance profile was captured.

## Continuous Architecture Reengineering — Checkpoint 20

- **Area**: OSM lamp proximity queries in `props.js`. Replaced repeated full scans of registered lamps with the existing `PointGrid2D`, created only when the tile actually has a registered lamp. Kept the original OSM coordinates and strict `< radius` comparison; the separate occupancy and generated-lamp checks remain unchanged.
- **Workload inventory**: the 1,122 checked world tile files contain 363 mapped lamp records in total, with at most 36 records in one tile. This supports indexing without a per-tile map allocation when there are no mapped lamps; no runtime timing benchmark was captured.
- **Parity and verification**: `props-lifecycle.mjs` retains the full `0_0` instance-transform/color fingerprint and reload parity; `props-spatial-context.mjs`, `prop-tile-batches.mjs`, and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped. Production build: 1,436 files / 55,734.9 KB raw / 37,736.9 KB estimated gzip. Optional lidar/DEM inputs were unavailable.
- **Code size**: `src/props.js` increased by 1 line and 87 normalized UTF-8 bytes versus the prior branch head to replace two linear scans with bounded-cell lookups. The index removes work proportional to the number of mapped lamps for each query, but the improvement has not been timed in-game.
- **Status**: `VERIFIED OFFLINE`; generated instance output is unchanged on the deterministic fixture. Continue looking for larger hot-path scans and maintained-code reductions, validating representative dense tiles where possible.

## Continuous Architecture Reengineering — Checkpoint 21

- **Area**: procedural lamp duplicate checks. Replaced the growing `lampPts` and `rl` coordinate arrays and their linear `.some()` scans with lazy `PointGrid2D` indexes. The original strict radii (22 m and 24 m), insertion order, and reported lamp counts are preserved; OSM, curb, and residential indexes remain separate to preserve which candidates each path considers.
- **Dense workload fixture**: extended `props-lifecycle.mjs` with tile `-2_-5`, which has 36 mapped lamp records (the maximum in the 1,122-file inventory). The fixture guards completion, 240 instances, and 167,217 triangles. Dense-tile fingerprints varied across repeated headless runs even with the committed source, so this fixture does not assert attribute-level parity; the stable full fingerprint and repeat-load assertion remain on the central tile.
- **Code size**: `src/props.js` stayed at 2,098 lines and increased by 68 normalized UTF-8 bytes versus the prior branch head; the trade replaces growing coordinate arrays and scans with the shared spatial index. No in-game timing benchmark was captured.
- **Verification**: `props-lifecycle.mjs` (central full fingerprint/reload parity and dense-tile output budgets), `props-spatial-context.mjs`, `prop-tile-batches.mjs`, `architecture-gates.mjs` (364 runtime modules, 0 cycles), Python (88 passed, 1 skipped), and production build passed. Optional lidar/DEM inputs were unavailable. Build output: 1,436 files / 55,734.9 KB raw / 37,736.9 KB estimated gzip.
- **Status**: `VERIFIED OFFLINE`; the central fixture protects exact output and the dense fixture protects the full build counts. The dense-fingerprint clock variance reported here was traced and fixed in checkpoint 32.

## Continuous Architecture Reengineering — Checkpoint 22

- **Area**: mission event validation. Moved the identical `itemId` mismatch guard for `collect` and `deliver` into one shared condition in `recordEvent`, removing the duplicate branch checks. Event type handling and progress updates remain unchanged.
- **Code size**: `src/mission-engine.js` decreased by 1 line and 34 normalized UTF-8 bytes versus the prior branch head.
- **Verification**: `mission-engine.mjs` (lifecycle, multi-objective progression, timer precision, reward idempotency, job wiring, and cleanup), `architecture-gates.mjs` (364 runtime modules, 0 cycles), Python (88 passed, 1 skipped), and production build passed. Optional lidar/DEM inputs were unavailable. Build output: 1,436 files / 55,734.9 KB raw / 37,737.0 KB estimated gzip.
- **Status**: `VERIFIED OFFLINE`; the shared item filter is covered by the mission-engine suite. Continue auditing gameplay flow and larger maintenance reductions.

## Continuous Architecture Reengineering — Checkpoint 23

- **Area**: removed the unused `nearAny` helper from `props.js`; repository search found only its declaration and no call sites. Proximity checks continue through their existing dedicated paths.
- **Code size**: `src/props.js` decreased by 1 line and 81 normalized UTF-8 bytes versus the prior branch head.
- **Verification**: `props-lifecycle.mjs`, `props-spatial-context.mjs`, `mission-engine.mjs`, and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped. Production build: 1,436 files / 55,734.9 KB raw / 37,737.1 KB estimated gzip. Optional lidar/DEM inputs were unavailable.
- **Status**: `VERIFIED OFFLINE`; this is direct dead-code removal with no runtime behavior change. Continue the architecture audit.

## Continuous Architecture Reengineering — Checkpoint 24

- **Area**: removed the uncalled `taken` closure from the real OSM furniture setup in `props.js`; repository search found no invocation.
- **Code size**: `src/props.js` decreased by 1 line and 55 normalized UTF-8 bytes versus the prior branch head.
- **Verification**: `props-lifecycle.mjs`, `props-spatial-context.mjs`, `mission-engine.mjs`, and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped. Production build: 1,436 files / 55,734.8 KB raw / 37,736.8 KB estimated gzip. Optional lidar/DEM inputs were unavailable.
- **Status**: `VERIFIED OFFLINE`; direct dead-code removal, no runtime behavior change. Continue checking nearby generation helpers and their actual call sites.

## Continuous Architecture Reengineering ? Checkpoint 25

- **Area**: wall texture painter `speckles()` in `src/wall-paint.js`. Removed a duplicate `fillStyle` assignment and its unused `a` parameter; every call already supplies alpha in the color strings.
- **Verification**: `texture-engine.mjs`, `fence-profile.mjs`, and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,734.8 KB raw / 37,736.8 KB estimated gzip.
- **Status**: `VERIFIED OFFLINE`; the cleanup changes no draw calls, random-number consumption, colors, or output pixels. Continue the architecture audit.

## Continuous Architecture Reengineering ? Checkpoint 26

- **Area**: market vendor lifecycle in `src/markets.js`. Replaced the repeated global scan of all 491 stall IDs during each vendor spawn with a count maintained at the existing spawn/removal points. No market data, stall ordering, spawn radius, despawn radius, or active-vendor cap changed.
- **Verification**: `market-stalls.mjs` now exercises the real market runtime, checks eligible vendor count, removal after leaving range, respawn, and the five existing geometry fingerprints. `market-and-garden-assets.mjs`, `mission-engine.mjs`, and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,734.7 KB raw / 37,736.8 KB estimated gzip. No in-game timing benchmark was captured.
- **Backlog**: candidate `markets.js` vendor proximity scan ? every 0.5 s, the active market still checks all its stalls to find new nearby vendors and remove distant ones. Evaluate a shared spatial index for candidate activation while iterating only active vendor IDs for despawn. Expected benefit: less CPU work near a market; no net code reduction guaranteed; file count unchanged; moderate parity/lifecycle risk. Dependencies: existing `PointGrid2D` API. Required checks: market vendor lifecycle, exact nearest-first order/cap and despawn radius, market assets, architecture gates, full build; profile representative market entry/exit before claiming a frame-time gain. **Status: completed in checkpoint 27.**
- **Status**: `VERIFIED OFFLINE`; maintained count is covered across spawn, despawn, and respawn. Runtime timing improvement remains unmeasured.

## Continuous Architecture Reengineering ? Checkpoint 27

- **Area**: market vendor proximity in `src/markets.js`, using the existing `PointGrid2D` from `src/props/spatial-context.js`. Added `forEachWithin()` to enumerate points inside the strict radius and return their already-computed distance. Each market indexes its stall coordinates once; updates query nearby candidates and iterate the compact active-slot list for despawns instead of scanning every stall. The global vendor count is derived from the three active-slot lists, avoiding a second maintained count.
- **Parity**: market tests compare the spawned vendor kinds and positions in nearest-first order (slot index breaks exact-distance ties), enforce the 36-vendor cap in the densest test area, and cover far-range despawn, respawn, night closure, plus existing stall geometry fingerprints. Spatial tests verify exact-radius exclusion.
- **Measurement**: real-data inventory is 491 stalls; across 491 stall-centered 62 m queries, the full scan evaluates 82,059 distances, while the grid visits 20,022 bucket points (14,125 inside the exact radius), a 75.6% reduction in distance checks. An 11-run headless microbenchmark of those same queries measured median 2.987 ms for full scans and 1.627 ms for the grid path (-45.5%). This synthetic result is not an in-game frame-time claim. Runtime source grew by 31 lines / 1,064 bytes across the two files; file count is unchanged.
- **Verification**: `props-lifecycle.mjs`, `props-spatial-context.mjs`, `prop-tile-batches.mjs`, `market-stalls.mjs`, `market-and-garden-assets.mjs`, and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,735.2 KB raw / 37,737.0 KB estimated gzip.
- **Backlog**: profile the actual market entry/exit path in game and verify whether the grid's startup memory/build cost is justified under frame-level sampling. Then continue the second-pass audit on repeated mission/event lifecycle code; compare full behavior and file-count/code-size effects before consolidating.
- **Status**: `VERIFIED OFFLINE`; deterministic candidate selection and lifecycle are covered. In-game performance and memory remain unmeasured.

## Continuous Architecture Reengineering ? Checkpoint 28

- **Area**: terminal mission outcomes in `mission-engine.js` and four jobs (`job-hit.js`, `job-quiet.js`, `job-wanderer.js`, `job-delivery.js`). Added the engine-level `onOutcome({ ok, reason, mission })` callback for completed/failed states and migrated the four jobs from repeated transition filtering. Cancellation remains a separate transition and does not invoke the outcome callback. Quiet delivery retains its noise-specific failure path. Existing `onTransition` remains available to other consumers.
- **Code size**: across the five runtime files, 6 lines and 79 bytes were removed net; runtime file count unchanged.
- **Verification**: `mission-engine.mjs` (including production wiring for all four jobs), `mission-hud.mjs`, `mission-collect-hunts.mjs`, and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,735.2 KB raw / 37,737.0 KB estimated gzip. `interaction-engine.mjs` also ran but fails at its pre-existing source assertion requiring `KeyO` in unchanged `src/main.js`; it does not reach checks related to this mission change.
- **Status**: `VERIFIED OFFLINE` for mission outcome delivery, reward lifecycle, job wiring, cancellation, and noise/time failure routing. Continue auditing event listener and cleanup lifecycles; keep the unrelated input test mismatch visible until its current contract is reconciled.

## Continuous Architecture Reengineering ? Checkpoint 29

- **Area**: pedestrian knock-listener lifecycle in `pedestrians.js`, `event-fares.js`, `event-rave.js`, and `job-wanderer.js`. `onKnock()` now returns an idempotent disposer (including the no-world fallback). Fare, rave-leaf, and wanderer handlers subscribe when their behavior starts and unsubscribe on outcome, stop, or cancellation. The rave speaker-delivery path does not subscribe because it uses its own vehicle-deceleration signal. Police retains its instance-lifetime listener. Fare knock counts reset at job start, so idle collisions cannot leak into a later ride.
- **Lifecycle coverage**: mission integration checks fare start/ride/drown/stop; wanderer success/failure/cancel; all 14 independent food/pub/rave-leaf traces assert no listener remains after cleanup and that only the active leaf path subscribes. Pedestrian preservation tests confirm 174 ordered variants and all 2,910 fallback poses remain intact.
- **Cost and effect**: runtime source grew by 16 lines / 879 bytes across 4 files; file count unchanged. Up to 3 inactive knock callbacks are no longer invoked per crowd collision, with only the relevant active handler registered. No in-game timing benchmark was captured.
- **Verification**: `mission-engine.mjs`, `mission-collect-hunts.mjs` (14 scenarios match independent baseline), `mission-hud.mjs`, `pedestrian-cast.mjs`, `pedestrian-fallback.mjs`, and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,735.6 KB raw / 37,737.2 KB estimated gzip.
- **Backlog review**: `createMissions()` is called once from `main.js`; the four job controllers are retained singletons and each listener is installed once. Their inactive callbacks perform only a state check (the horn source emits at most four times per second while held; chaos and drowned are event-driven). Moving registration to job start would alter synchronous listener order, while no meaningful runtime win has been measured. **Status: deferred**; revisit only with evidence of listener overhead or a lifecycle bug. Continue the second-pass mission/event audit for duplicated behavior with a clearer reduction in maintained code.
- **Status**: `VERIFIED OFFLINE`; subscriber counts and independent event traces cover the migrated flows. Runtime CPU impact is unmeasured.

## Continuous Architecture Reengineering — Checkpoint 30

- **Area**: market and district name matching in `src/props.js`. Replaced the duplicated `MARKET_OR_POOR` literal with a composition of the existing `MARKET_RE` and `POOR_RE` sources, keeping the alternative order and matching semantics while retaining a single definition for each name group.
- **Code size**: the declaration decreased by 208 ASCII/UTF-8 bytes; runtime file count unchanged.
- **Verification**: `props-lifecycle.mjs` (deterministic reload and dense-tile budgets), `props-spatial-context.mjs`, `market-stalls.mjs`, `market-and-garden-assets.mjs` (all nine legacy geometries/materials/colliders), and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,735.4 KB raw / 37,737.1 KB estimated gzip.
- **Status**: `VERIFIED OFFLINE`; matching inputs are unchanged by source composition. No in-game performance claim is made.

## Continuous Architecture Reengineering — Checkpoint 31

- **Area**: shared wall materials in `wall-tex.js`. Wall and tunnel builders requested reference-counted `acquire()` on every streamed tile/structure, but neither caller releases those references. Changed both calls to `getOrCreate()` because the two materials are module-wide application-lifetime cache entries shared across these owners; this keeps their refcounts from growing with streaming while retaining the same shared material instances. Added a source guard in `texture-engine.mjs` for both cache lookups.
- **Verification**: `texture-engine.mjs`, `fence-profile.mjs`, `world-lifecycle.mjs`, `world-collision-integration.mjs` (100k queries), and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,735.4 KB raw / 37,737.1 KB estimated gzip.
- **Limits**: the materials intentionally remain cached for the application lifetime; this change corrects per-owner reference accounting and does not claim GPU-memory reduction.
- **Status**: `VERIFIED OFFLINE`; tile and bridge geometry/collision checks passed. No in-game streaming soak was run.

## Continuous Architecture Reengineering — Checkpoint 32

- **Area**: deterministic dense prop fixture in `tools/tests/props-lifecycle.mjs`. The dense tile fingerprint varied because the test called `lamps.update()`, which writes signal instance colours from `Date.now()` through the replaceable clock in `signals.js`. The generated geometry and placements were deterministic; the test was hashing a time-dependent traffic-light state.
- **Change**: froze the exported signal clock at zero in the fixture and added the dense tile's full fingerprint `3f2b8c1813c69f4d4a8f384bf0cd3893006d6bc7d8c65cdb40809cce5f7cadfc` alongside the existing instance and triangle budgets. The fixture now checks its 240 instances, 167,217 triangles, and exact fingerprint.
- **Evidence**: before freezing the clock, per-mesh hashes showed all 54 of 55 meshes unchanged; only `prop_signal` varied, matching the time-driven light code. With the clock fixed, the whole-process test produced the same fingerprint in five consecutive runs (three sequential and two concurrent), then passed again with the committed assertion. Temporary diagnostic logs were removed.
- **Verification**: `props-lifecycle.mjs`, `props-spatial-context.mjs`, and `git diff --check` passed.
- **Status**: `VERIFIED OFFLINE`; the test now separates deterministic prop output from the intentionally time-varying signal phase. No production behavior changed.

## Continuous Architecture Reengineering — Checkpoint 33

- **Area**: procedural rural lamp placement in `src/props.js`. Replaced the per-candidate scan across every existing `lamp_pole` bucket with a local `PointGrid2D`: seed it once from the same bucket coordinates, then add each accepted rural pole as it is placed. The mapped-lamp grid remains separate and is queried with the original strict radius.
- **Parity**: `props-lifecycle.mjs` retains exact central-tile output and now checks the dense tile's full fingerprint, instance count, and triangle budget; both tiles match their committed goldens. This covers selected positions and generated mesh attributes, not only aggregate counts.
- **Code size and performance**: `src/props.js` increased by 33 normalized UTF-8 bytes; runtime file count unchanged. Repeated work now uses bounded-cell queries after a one-time pass over existing poles. No in-game or microbenchmark timing was captured, so no frame-time gain is claimed.
- **Verification**: `props-lifecycle.mjs`, `props-spatial-context.mjs`, `prop-tile-batches.mjs`, and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,735.5 KB raw / 37,737.1 KB estimated gzip.
- **Status**: `VERIFIED OFFLINE`; strict-distance behavior and deterministic output match on the central and dense mapped-lamp fixtures.

## Continuous Architecture Reengineering — Checkpoint 34

- **Area**: shared 2D point-to-segment distance in `src/math.js`. Replaced the duplicate implementations in `buildings.js` and `expressway.js` with the shared pure helper. Degenerate segments, endpoint clamping, and Euclidean distance are covered directly; a fast-road index integration check confirms width-adjusted gaps still use the helper.
- **Code size**: the three runtime modules decreased by 94 normalized UTF-8 bytes net; runtime file count unchanged.
- **Parity and verification**: `buildings-geometry-golden.mjs` preserves historic-centre and peripheral mesh hashes; `building-engine.mjs`, `fence-profile.mjs`, `traffic-graph-road-class.mjs` (including fast-road gap integration), `props-spatial-context.mjs`, and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,735.3 KB raw / 37,737.0 KB estimated gzip.
- **Status**: `VERIFIED OFFLINE`; existing building output hashes and road-width-adjusted query cases remain unchanged. No runtime timing claim is made.

## Continuous Architecture Reengineering — Checkpoint 35

- **Area**: removed three more point-to-segment implementations by migrating event leash calculations in `missions.js`, route/track proximity in `job-roadworks.js`, and seafront species classification in `species.js` to `math.js:distanceToSegment()`. The roadworks module also no longer imports `clamp` solely for its removed helper.
- **Code size**: these three runtime modules decreased by 492 normalized UTF-8 bytes; runtime file count unchanged.
- **Verification**: `props-lifecycle.mjs` (central and dense full-output fingerprints), `mission-engine.mjs`, `mission-collect-hunts.mjs` (14 independent traces), `mission-hud.mjs`, `roadwork-ramps.mjs`, and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,735.0 KB raw / 37,736.7 KB estimated gzip.
- **Status**: `VERIFIED OFFLINE`; prop output, mission traces, route geometry, and roadwork fixtures remain within their existing baselines. No performance claim is made.

## Continuous Architecture Reengineering — Checkpoint 36

- **Area**: consolidated the three repeated segment-projection clamps in `props/spatial-context.js` on the existing `math.js:clamp()` helper. The spatial queries retain their existing projection, radius, and tie-breaking logic.
- **Code size**: one runtime module changed; normalized UTF-8 source decreased by 32 bytes. Runtime module count is unchanged.
- **Verification**: `props-spatial-context.mjs`, `props-lifecycle.mjs` (central and dense full-output fingerprints), `prop-tile-batches.mjs`, `architecture-gates.mjs` (364 runtime modules, 0 cycles), and `git diff --check` passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,734.9 KB raw / 37,736.7 KB estimated gzip.
- **Limits**: a small standalone clamp microbenchmark was noisy across warm-up runs; no performance gain is claimed. Next, resume the props generation and placement audit, measuring candidate reduction against deterministic output before adding a broader abstraction.
- **Status**: `VERIFIED OFFLINE`; spatial behavior and generated props match the existing offline fixtures.

## Continuous Architecture Reengineering — Checkpoint 37

- **Area**: `buildings.js` now computes each building's maximum street elevation with a scalar accumulator instead of allocating the temporary array from `pts0.map(...)` and spreading it into `Math.max(...)`. The `groundY()` calls retain their original order and count.
- **Code size**: one runtime module changed; normalized UTF-8 source increased by 38 bytes / one line. Runtime file count is unchanged. The change removes the per-building mapped array from this path; no retained heap or frame-time reduction is claimed.
- **Profiling evidence**: the headless Ballarò runtime profile recorded `bldFull` as the most frequent slow tile stage in its sample (16 steps over 6 ms, worst 43.1 ms). That sample reported four browser errors, so its stage counts are directional. The building geometry golden harness median was 718.1 ms before and 728.5 ms after across three runs, within noisy run-to-run variation; it does not demonstrate a speedup.
- **Verification**: `buildings-geometry-golden.mjs` (historic-centre and peripheral output hashes), `building-engine.mjs`, `architecture-components.mjs`, `fence-profile.mjs`, and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,734.9 KB raw / 37,736.7 KB estimated gzip.
- **Status**: `VERIFIED OFFLINE`; output remains exactly within the existing geometry fixtures. Profile results are headless Chrome evidence, not a physical-device performance claim.

## Continuous Architecture Reengineering — Checkpoint 38

- **Area**: centralized rotated polygon bounds in `signage/parking.js:projectedBounds()` and migrated both mapped-bay characterization and procedural parking-lot filling. `parkingBays()` reuses one scratch buffer for the full input list; each procedural lot replaces its two projected-coordinate arrays with one bounds tuple.
- **Code size**: two runtime modules changed; normalized UTF-8 source increased by 111 bytes / 4 lines net. Runtime file count is unchanged. The shared calculation removes one independent implementation and avoids the two per-lot projection arrays; no overall frame-time or heap reduction is claimed.
- **Verification**: `signage-parking.mjs` directly checks the shared projection and scratch-buffer contract plus mapped/inferred bay behavior; `props-lifecycle.mjs` confirms central and dense generated tile fingerprints; `props-spatial-context.mjs` and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,734.9 KB raw / 37,736.7 KB estimated gzip.
- **Measurement limit**: three `props-lifecycle.mjs` runs measured a 1,215.4 ms baseline median and a 1,216.3 ms candidate median; this harness does not resolve a performance change. No performance gain is claimed.
- **Status**: `VERIFIED OFFLINE`; full deterministic prop output remains on its existing fingerprints.

## Continuous Architecture Reengineering � Checkpoint 39

- **Area**: deterministic props/world-streamer lifecycle in `src/props.js`. `attachWorld()` now retains the existing `world.onTile()` unsubscribe callback. Replacing a streamer unsubscribes its event handler and drops all props jobs and batches owned by the previous streamer; attaching the same streamer again is idempotent.
- **Code size**: one runtime module changed by 5 net lines; the lifecycle test gained 21 lines. Runtime module count is unchanged. This adds explicit teardown state but closes the existing subscription/job leak on streamer replacement.
- **Verification**: `props-lifecycle.mjs` passed existing cancellation, reload fingerprints and dense tile golden plus new reattach/unsubscribe/cancel/idempotence checks. `architecture-gates.mjs` verified 364 runtime modules, 0 cycles. `git diff --check` passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,735.0 KB raw / ~37,736.8 KB gzip.
- **Limits**: no runtime frame-time benefit was measured or claimed; normal application startup attaches once, so the repair targets teardown/restart robustness.
- **Status**: **VERIFIED OFFLINE**; deterministic prop output remains on its existing fingerprints.

## Continuous Architecture Reengineering � Checkpoint 40

- **Area**: building generation in `src/buildings.js`. Replaced seven repeated nested `Math.min`/`Math.max` clamps in facade-era ramps, floor-count interpolation, pitched-roof projection, and orthophoto roof tint channels with the existing `math.js:clamp()` helper.
- **Code size**: one runtime module changed; line count is unchanged. This removes a second expression of clamp semantics and centralizes bounded-value behavior without adding an abstraction or file.
- **Verification**: `buildings-geometry-golden.mjs` passed for historic-centre and peripheral styles with existing hashes; `building-engine.mjs` passed (5 profiles); `architecture-gates.mjs` verified 364 runtime modules and 0 cycles; `git diff --check` passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,734.9 KB raw / ~37,736.8 KB gzip.
- **Limits**: no performance claim; the change consolidates math and keeps output exact on the existing geometry fixtures.
- **Status**: **VERIFIED OFFLINE**; fixture coverage includes historic-centre and peripheral building styles.

## Continuous Architecture Reengineering � Checkpoint 41

- **Area**: market vendor lifecycle in `src/markets.js`. The active vendor-slot total is now counted once per market update and passed through each market's spawn/despawn pass, instead of rescanning every market from every `vendors()` call. The count is incremented/decremented in the same mutation order as before, preserving the global cap.
- **Complexity**: for M markets and P markets that run vendor processing, active-slot aggregation changes from O(P � M) scans to O(M + P) per 0.5-second update. No FPS or wall-clock gain is claimed.
- **Verification**: `market-stalls.mjs` preserved all five stall geometry fingerprints, global 36-vendor cap, exact nearest-first spawn order, despawn and respawn behavior. `market-and-garden-assets.mjs` passed all nine legacy geometry/material/collider checks. `architecture-gates.mjs` verified 364 runtime modules and 0 cycles; `git diff --check` passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,734.9 KB raw / ~37,736.8 KB gzip.
- **Status**: **VERIFIED OFFLINE**; deterministic geometry and vendor lifecycle traces remain unchanged.

## Continuous Architecture Reengineering � Checkpoint 42

- **Area**: market vendor dispatch in `src/markets.js`. Replaced a per-market scan of every stall ID (`ids.some`) with the maintained `vendorSlots.length` count to determine whether a distant market has vendors requiring despawn checks.
- **Complexity**: avoids O(N) ID inspection for each distant market on each market update; uses the already-maintained active slot list. No frame-time gain is claimed.
- **Verification**: `market-stalls.mjs` passed nearest-first order, vendor cap and enter/leave/night lifecycle; `market-and-garden-assets.mjs` retained all nine legacy geometry/material/collider checks; `architecture-gates.mjs` verified 364 runtime modules and 0 cycles; `git diff --check` passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,734.9 KB raw / ~37,736.8 KB gzip.
- **Status**: **VERIFIED OFFLINE**; market lifecycle behavior remains on its existing deterministic checks.

## Continuous Architecture Reengineering � Checkpoint 43

- **Area**: market vendor lifecycle in `src/markets.js`. Removed sorting of each `vendorSlots` array after every vendor update. The list is only iterated for despawn checks; nearest-first ordering is independently determined by the sorted `near` candidate list, and no consumer reads `vendorSlots` ordering.
- **Complexity**: eliminates O(V log V) sorting for each processed market update, where V is its active vendor count. No frame-time gain is claimed.
- **Verification**: `market-stalls.mjs` passed exact nearest-first spawn order, global cap and market open/close/range lifecycle; `market-and-garden-assets.mjs` passed all nine legacy geometry/material/collider checks; `architecture-gates.mjs` verified 364 runtime modules and 0 cycles; `git diff --check` passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,734.9 KB raw / ~37,736.8 KB gzip.
- **Status**: **VERIFIED OFFLINE**; observed market behavior remains unchanged in lifecycle tests.

## Continuous Architecture Reengineering � Checkpoint 44

- **Area**: gravel road-surface queries in `src/world.js`. Kept the segment AABB broadphase, but replaced the duplicated exact point-to-segment projection and distance calculation in `onGravel()` with the established `math.js:distanceToSegment()` helper.
- **Consolidation**: the same degenerate-segment handling, clamped projection, and Euclidean distance now come from the shared geometry utility used elsewhere. Runtime file count is unchanged; no speedup is claimed because no isolated before/after benchmark for this query was run.
- **Verification**: `world-collision-integration.mjs`, `world-lifecycle.mjs`, `world-construction-foundation.mjs` (5 pilots and PDG1 round-trip), `props-spatial-context.mjs`, and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed; `git diff --check` passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,734.8 KB raw / ~37,736.8 KB gzip.
- **Status**: **VERIFIED OFFLINE**; world collision, lifecycle, and construction fixtures pass. The collision test's own hot-loop benchmark does not measure `onGravel()` and is not used as performance evidence for this change.

## Continuous Architecture Reengineering � Checkpoint 45

- **Area**: historic-centre radial fade in `src/streets.js` and `src/terrain-task.js`. Migrated both duplicate inverse-smoothstep calculations to the existing `math.js:smoothstep()` and removed the repeated clamp/polynomial expressions.
- **Architecture**: the street mesh path and worker terrain path now share one curve implementation while continuing to pass their own historic radius parameters. Runtime file count is unchanged; no performance gain is claimed.
- **Verification**: `world-workers.mjs` passed worker handoff, buffer ownership, cancellation and CPU fallback; `world-construction-foundation.mjs` passed 5 pilots and PDG1 round-trip; `world-lifecycle.mjs` and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed; `git diff --check` passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,734.8 KB raw / ~37,736.8 KB gzip.
- **Status**: **VERIFIED OFFLINE**; worker and world-construction checks pass. No dedicated rendered-image comparison was run for the terrain colour transition.

## Continuous Architecture Reengineering � Checkpoint 46

- **Area**: market vendor candidate ranking in `src/markets.js`. Replaced per-update allocation of one `[distance, stallIndex]` pair per eligible vendor with reusable candidate records owned by each market. The active candidate list is cleared and refilled each update; its stable pool retains only the maximum candidate count observed for that market.
- **Behavior**: distance/index comparator and candidate traversal order are unchanged, preserving nearest-first selection and index tie-breaking. Pool memory is bounded by the maximum nearby candidate count observed per market.
- **Verification**: `market-stalls.mjs` passed geometry fingerprints, exact nearest-first spawn order, global cap and lifecycle; it also checks pool capacity remains when candidates disappear. `market-and-garden-assets.mjs` passed all nine legacy geometry/material/collider checks; `architecture-gates.mjs` verified 364 runtime modules and 0 cycles; `git diff --check` passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,735.0 KB raw / ~37,736.9 KB gzip.
- **Limits**: no heap or frame-time benchmark was run; reduced recurring candidate-record allocations are an implementation-level observation, not a measured runtime improvement.
- **Status**: **VERIFIED OFFLINE**; market ranking and lifecycle outputs match existing checks.

## Continuous Architecture Reengineering � Checkpoint 47

- **Area**: worker terrain color generation in `src/terrain-task.js`. When both the paving field and outskirts grading need the historic radial weight for the same vertex, cache the first result and reuse it. If the paving branch does not run, grading still computes the value at its original use site.
- **Work avoided**: removes one repeated `Math.hypot` plus smoothstep calculation for each vertex where both branches execute. Curve evaluation order relative to the color operations is unchanged; no frame-time gain is claimed.
- **Verification**: `world-workers.mjs` passed worker handoff, buffer ownership, cancellation and CPU fallback; `world-construction-foundation.mjs` passed 5 pilots and PDG1 round-trip; `world-lifecycle.mjs` and `architecture-gates.mjs` (364 runtime modules, 0 cycles) passed; `git diff --check` passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,735.0 KB raw / ~37,736.8 KB gzip.
- **Backlog**: measure market entry/exit in the actual game before claiming a frame-time benefit from the vendor-query changes; retain the synthetic 491-stall benchmark only as offline evidence. Continue second-pass props/buildings consolidation using deterministic full-output fixtures; wall and market source reductions remain open. No in-game result is inferred from the current offline suite.
- **Status**: **VERIFIED OFFLINE**; worker and world-construction checks pass. Terrain colour output was not separately compared as a rendered image.


## Continuous Architecture Reengineering ? Checkpoint 48

- **Area**: reviewed the outstanding in-game market-entry/exit measurement with the integrated headless benchmark at Ballaro (`bs=ballaro&bv=props0&benchaa=0&bt=90`, four-times CPU throttling).
- **Result**: the `props0` comparison reported `-3.61 ms +/- 3.6 ms` against a `180.54 ms` baseline (`n=6`), inside the measured noise. The variant disables props, trees, and stalls together, so it cannot attribute any difference to markets. The browser also used Microsoft's Basic Render Driver through ANGLE, and the sample did not surface `markets.update` as a separately timed system.
- **Decision**: this run does not support a runtime-performance claim for the market vendor changes. Defer more market micro-optimizations until a capture isolates market entry/exit on a representative GPU. Keep the existing deterministic stall and synthetic candidate benchmarks as offline behavior/algorithm evidence only.
- **Status**: **INCONCLUSIVE MEASUREMENT**; no source behavior changed in this checkpoint.


## Continuous Architecture Reengineering - Checkpoint 49

- **Area**: achievement banner rendering in `src/achievements.js`. Removed the unused Three.js import and replaced the interpolated HTML template with explicit DOM nodes. Banner labels, achievement titles, and notes are assigned through `textContent`; decorative sparks retain their existing count, random spread, CSS variables, and order.
- **Safety and behavior**: user-visible text that resembles HTML remains literal text. The unlock queue, localization, animation classes, sound, persistence, and duplicate-unlock guard are unchanged.
- **Verification**: `achievements-ui.mjs` passed literal-markup rendering, unlock, and duplicate-guard checks; `architecture-gates.mjs` verified 364 runtime modules and 0 cycles; `git diff --check` passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,735.2 KB raw / ~37,736.8 KB gzip.
- **Status**: **VERIFIED OFFLINE**; dynamic achievement text is now rendered as text nodes.


## Continuous Architecture Reengineering - Checkpoint 50

- **Area**: removed the unused `time` accumulator from `src/ambience.js`. The module continues to derive time-of-day behavior from `game.time`; the deleted value was only incremented in `update()` and never read or exposed.
- **Behavior**: sound levels, cadence accumulator, ambience debug output, and all sound triggers are unchanged. This removes one write to an unobserved variable per frame.
- **Verification**: `audio-profiles.mjs` and `tram-vehicle.mjs` passed; `architecture-gates.mjs` verified 364 runtime modules and 0 cycles; `git diff --check` passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,735.2 KB raw / ~37,736.8 KB gzip.
- **Status**: **VERIFIED OFFLINE**; audio and tram behavior checks pass.


## Continuous Architecture Reengineering - Checkpoint 51

- **Area**: route-distance wrap in `src/arrotini.js`. Both the ambient point's `s` and a vehicle's fallback `sKnown` now use the remainder after a full loop when a time step crosses one or more complete routes. Ordinary steps under one route length keep the same distances; negative startup staggering remains unchanged.
- **Behavioral issue addressed**: subtracting the route length only once left these distances outside `[0, routeLength)` after a long frame or a vehicle lost from its route, which could then clamp the next vehicle spawn to the end of an edge.
- **Verification**: new `arrotini-routes.mjs` passed for all six authored routes with a deterministic 100,000-second step; `architecture-gates.mjs` verified 364 runtime modules and 0 cycles; `git diff --check` passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,735.2 KB raw / ~37,736.8 KB gzip. `runtime-gameplay-data.mjs` remains failing on four generic browser 404 errors (the same class of headless errors noted in prior profile records); that test does not report the missing URLs, so this run cannot attribute them to the route change.
- **Status**: **TARGETED ROUTE CHECKS VERIFIED; BROWSER INTEGRATION CHECK INCONCLUSIVE**.


## Continuous Architecture Reengineering - Checkpoint 52

- **Area**: made `runtime-gameplay-data.mjs` independent of generated bake outputs by adding `baking=off` to its source and production browser runs. The test focuses on mission/gameplay JSON lifecycle and the optional baked resources are outside that contract. Added failed-response URL/status details to its failure report.
- **Finding**: the four prior 404s were requests for optional `/baking/pack-proto/vegetation-lod.pdp` and KTX2 arrays; the source test server does not publish generated bake outputs. Disabling baking removes those unrelated requests, rather than masking other browser errors.
- **Verification**: `runtime-gameplay-data.mjs` passed in source mode (19 gameplay JSON requests) and production mode (0 separate JSON requests); `architecture-gates.mjs` verified 364 runtime modules and 0 cycles; `git diff --check` passed. Python: 88 passed, 1 skipped because optional LiDAR/DEM inputs are unavailable. Production build: 1,436 files / 55,735.2 KB raw / ~37,736.8 KB gzip.
- **Status**: **VERIFIED SOURCE AND PRODUCTION**; mission gameplay checks pass in both serving modes, with useful failed-URL diagnostics retained.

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

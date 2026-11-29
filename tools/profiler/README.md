# PDPE Overlay Module

`src/profiler/profiler.js` is a standalone, no-import browser module for an opt-in in-game overlay. It does not edit protected runtime files. The proposed `main.js`, `work-pool.js`, and `worker.js` integration is in `phase2-combined-review.patch` for owner approval. After approval, validate/apply this zero-context patch only in a detached review worktree with `git apply --check --unidiff-zero` followed by `git apply --unidiff-zero`. `tools/build/build.mjs` emits the module as a separate side file only after that dynamic import is present, so ordinary builds do not include or download the dashboard.

## Modes

- `?fps`: compact drawn-submission FPS / target badge only.
- `?profiler` or `?profiler=light`: live panel and a 10-second frame-time plot.
- `?profiler=deep`: light metrics plus an asynchronous WebGL timer query sampled every 30 eligible frames.
- `?profiler=off` or no diagnostic query: the integration does not import this module.

The exported `startProfiler({ game, renderer, world, perf, mode })` returns `beginFrame(rafTimestamp)`, `endFrame(rafTimestamp, skipped)`, record controls and `dispose()`. The proposed loop hook brackets these methods around the existing animation callback. A wrapper around the renderer measures synchronous `renderer.render()` CPU time and sums Three.js counters produced by each render call. `renderer.info` is observed as the game already uses it; its auto-reset policy is not changed.

DOM and world summaries update at most four times per second. The rolling history is a fixed typed array; recording buffers are allocated only after pressing **Record**, and frame writes use typed arrays without per-frame row objects. JSON objects and serialization are created only when **Export JSON** is pressed. `?rec` can remain enabled; when present, export includes its existing recorder summary rather than adding duplicate subsystem wrappers.

## Measurement Limits

- “Drawn FPS” counts renderer submissions observed in the JavaScript loop. Browser APIs do not confirm physical display presentation; it must not be labelled presented FPS.
- Refresh rate uses `perf.stats().refreshMs` when the existing governor exposes it, otherwise it is estimated from animation callback intervals. The target is the governor's 30/60 FPS mode or 60 FPS for a manual tier.
- GPU time is `N/A` in light mode and when `EXT_disjoint_timer_query_webgl2` is unavailable or disjoint. Queries are polled asynchronously; the overlay never calls `readPixels`.
- Heap uses the non-standard `performance.memory` API where available. Tile counts come from `world.stats()` at overlay refresh cadence. Worker occupancy and queue counts require the proposed work-pool integration; without it they display `N/A`.
- CPU frame duration brackets the animation callback, including existing `perf.frame` and `rec` hooks. Renderer CPU is measured separately around each render call.

## Integration and Overhead Review

The protected-file patch must be reviewed before application. Compare alternating active/inactive launches on the same build, viewport, quality tier, route, and machine. Use at least five paired alternations; report each pair and the median delta in `renderer.render()` CPU time and callback CPU time. Check both `?profiler=light` and the normal path. The implementation does not claim that light mode is under 0.2 ms until those measurements exist.

Run the isolated overlay smoke with `node tools/profiler/overlay-smoke.mjs`. It uses a fake renderer and validates UI, recording, and export behavior; it is not a full game integration test.

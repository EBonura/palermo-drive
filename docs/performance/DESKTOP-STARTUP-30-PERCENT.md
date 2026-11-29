# Desktop Startup 30% Candidate

Status: **experimental candidate only; not integrated or approved for production**. The shared checkout's runtime source is unchanged by this experiment. The candidate was built from reference commit `f29de8e2f82058768e08787eeba8d7745f035862`; its zero-context owner-review patch is archived as [candidate-runtime-review.patch](../perf/desktop-startup-30pct/candidate-runtime-review.patch). After owner approval, validate/apply it only in a detached worktree at the reference commit with `git apply --check --unidiff-zero` followed by `git apply --unidiff-zero`.

## Target and Metric

The fixed Windows desktop baseline in [BASELINE.md](BASELINE.md) is 11.98 s median (five launches) to `readyWallMs`, a proxy for removing the loading element, at 1280x720 / DPR 1, Chrome 158, i7-8700K and RTX 3060. A 30% reduction against that reference is 8.386 s or less. Loading removal is not proof of a presented or playable frame.

The baseline and candidate use the same route (`debug&fixres`) and production build settings. A/B arms use fresh Chrome processes, alternating order, no CPU or network throttling, and the startup-only measure runner (`--settle 0 --startup-only`). Browser and filesystem/GPU caches are not forcibly cleared.

## Candidate

The isolated candidate combines three scheduling changes while preserving the existing `visiblePending() === 0` reveal gate:

- Replace the initial synchronous `renderer.compile(scene, camera)` with Three.js r187 `renderer.compileAsync(scene, camera)`, and keep the loading cover until both the initial visible world and initial program compilation are ready.
- Under `pd4atlaswait`, yield atlas worker and shared-atlas promises instead of repeatedly polling them from the world scheduler.
- Under `pd4terrainwait`, yield terrain worker promises instead of repeatedly polling them from the world scheduler.
- Use the existing `loaddraw=3000` query override to reduce full hidden-scene rendering during the opaque loading cover while retaining periodic GPU uploads.

The measured candidate URL was `debug&fixres&pd4atlaswait&pd4terrainwait&loaddraw=3000`. These flags are opt-in in the candidate; the shared checkout still defaults to its existing behavior. Candidate source diff: `src/main.js`, `src/buildings.js`, and `src/world.js` in the temporary worktree above.

## A/B Results

The final 5-pair run and the preceding 10-pair run used the same baseline build, candidate build, query strings, browser and machine. Pooling their 15 alternating pairs:

| Metric | Baseline A | Candidate B | Change |
|---|---:|---:|---:|
| Median `readyWallMs` | 11,439 ms | 7,993 ms | -30.13% |
| Median paired absolute delta (B-A) | | | -3,255 ms |
| Median of paired percentage changes | | | -28.54% |

All 15 candidate samples were faster than their paired baselines and had no page errors or missing assets. Candidate `firstWebGLDrawCommandAfterLoading` followed loading removal by about 14-31 ms. Against the historical 11.98 s baseline, 7.993 s is 33.3% lower; that is a cross-session comparison, not the paired estimate.

Including the earlier same-setup 5-pair screen gives 20 total pairs: median-of-arms **11.369 → 8.018 s (-29.48%)**, median paired delta -3.310 s, and median paired percentage -28.97%; all 20 candidate samples were faster. The latest 15-pair subset is just over 30% by medians, while the broader 20-pair result is just under. Against the historical 11.98 s baseline, the pooled candidate median is 33.08% lower, but that cross-session comparison is not the paired treatment estimate. The target is therefore **borderline and not yet robustly demonstrated**. See the [pooled 20-pair summary](../perf/desktop-startup-30pct/pooled-20-pairs-summary.json), [initial 5-pair set](../perf/desktop-startup-30pct/ab-initial-5pairs/summary.json), [final 5-pair set](../perf/desktop-startup-30pct/ab-final-5pairs/summary.json), and [10-pair set](../perf/desktop-startup-30pct/ab-final-10pairs/summary.json).

## Functional and Visual Checks

- `workers=off` with the candidate flags reached the loading-removal milestone with no page errors or missing assets ([raw smoke](../perf/desktop-startup-30pct/diagnostics/desktop-30pct-workers-off-smoke.json)).
- Worker startup/crash and task-error fallback were not fault-injected in this candidate. The separate terrain-retained-fallback check found that a worker failure after transferring `lat.buffer` can leave the existing main-thread fallback reading a detached lattice; `phase5-terrain-fallback.patch` remains unapplied and requires streaming-owner review.
- An instrumented candidate trace for the first second after loading recorded 29 rAF callbacks, P95 interval 160 ms, `visiblePending() === 0`, no queued work, and no browser errors ([raw trace](../perf/desktop-startup-30pct/diagnostics/desktop-startup-candidate-trace3000.json)). Instrumented traces add overhead and are not the uninstrumented frame-time result.
- A desktop screenshot comparison at `qc_street` found 3 pixels above an 8/255 RGB threshold out of 921,600; baseline and candidate same-build controls found 0. At the close-up `lapa_qc`, A/B had 463 differing pixels above threshold; candidate-vs-candidate had 543 and baseline-vs-baseline 312. The sampled ground under the car matched at 12.9 m and its reset position/heading matched; the residual close-up difference is not fully explained.
- Full terrain-wait tile hashes are not byte-identical. On Quattro Canti, the A/B check found 13 differing parts (terrain, high-detail streets/buildings, one landmark, and props), versus 4 baseline A/A and 5 candidate A/A differences. This may be scheduling-sensitive ground input, not just benchmark noise; do not claim exact geometry/collision equivalence. Raw A/B and control hashes are archived in [desktop-startup-30pct](../perf/desktop-startup-30pct/diagnostics/).
- A low-detail-only terrain-wait variant stayed within the baseline hash-control count (3 A/B differences versus 4 baseline A/A and 4 candidate A/A), but its 5-pair A/B improvement was only 21.85%; it does not meet the target. Its raw run is in [lowterrain-ab-5pairs](../perf/desktop-startup-30pct/lowterrain-ab-5pairs/summary.json), with hash control in the diagnostics folder.

## Review Required

The full candidate changes files assigned to three owners: `src/main.js` (core/lead), `src/buildings.js` (buildings/facades), and `src/world.js` (streaming). Before applying it to the shared branch, request grouped owner review of async shader precompile/readiness, atlas and terrain promise waits, terrain/building hash differences, and detached-lattice worker-failure fallback. Also validate first-second frame pacing and the synchronous `buildBuildings()` path with asynchronous atlas warm-up.

Do not publish an unqualified “30% faster” claim yet. Against the official 11.98 s baseline, the pooled candidate median 8.018 s is 33.1% lower. Across all 20 same-setup paired samples, median-of-arms improvement is 29.48% and median paired percentage improvement is 28.97%; the final 15-pair subset crossed 30% by median-of-arms, while the 10-pair cohort measured 28.69% using the conventional midpoint median for even sample counts. Another matched run or a small additional safe gain is needed for a robust threshold. No candidate runtime source has been applied to the shared checkout or deployed; the review-only patch and curated raw A/B, visual, and hash evidence are included in this repository. Host-specific absolute build paths are redacted in the curated summaries; sample timings and diagnostics are unchanged. The patch still requires review from the core, buildings/facades, and streaming owners.

## Reproduction

The local A/B tool is `tools/build/desktop-startup-ab.mjs`; it launches a fresh Chrome for each arm and writes raw reports plus a summary. Example candidate comparison, after preparing an isolated candidate build:

```powershell
$candidateDist = Join-Path $env:TEMP 'dist-compile-async-waits-candidate'
node tools/build/desktop-startup-ab.mjs --a dist --b $candidateDist --query-a "debug&fixres" --query-b "debug&fixres&pd4atlaswait&pd4terrainwait&loaddraw=3000" --pairs 5 --out-dir (Join-Path $env:TEMP 'desktop-startup-review')
```

After creating a detached source worktree at the reference commit and applying the review patch, the candidate build can be reproduced with:

```powershell
$candidateSrc = Join-Path $env:TEMP 'pdpe-compile-async-candidate'
$candidateDist = Join-Path $env:TEMP 'dist-compile-async-waits-candidate'
node tools/build/build.mjs --src=$candidateSrc --out=$candidateDist
```

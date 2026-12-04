# Gameplay histories integration - working report

Status: integration merged and published on `feature/gameplay-e-diagnostica`; post-publication verification passed.

## History and backup

Local parent: `0a3787995a59c4eac9e14a6219dd750e46aa7d42` (190 exclusive commits). Remote parent: `b0655c6a5b7a01c1c49efdbb6446e4b40eb4b486` (67 exclusive commits). Common ancestor: `9647acb2f7a39c4a309c433e4e50867140aa818c`. The remote ref was verified against the requested commit before the merge. Main was not merged.

The verified bundle containing both histories is `C:/Users/USER1/Projects/palermo-drive-backups/integration-audit/palermo-drive-both-developments.bundle`, SHA-256 `AB854A6FBDF3E10BE454C8454C1A257C9655D76192B643E68A8D388C897A1160`.

## Integration matrix

| Area | Consolidation and evidence | Remaining work |
| --- | --- | --- |
| Startup, UI and input | Menu-first splitting retained; InputEngine and virtual sprint integrated. Production build and start-map browser test passed. | Repeat full browser matrix and isolated performance comparisons. |
| Missions and events | Shared mission engine retained; outcome callbacks and listener cleanup integrated. Mission Node and event UI browser tests passed. | Complete all mission and event browser scenarios. |
| Vehicles and collisions | Shared vehicle contact and traffic geometry retained; swept collision and instanced two-wheeler geometry integrated. Rig, preset, wheelie, cockpit and collision checks passed. | The diagnostic garage panel opens with six fields on desktop and compact landscape. Portrait checks passed for changing family and component and returning; vehicle visual details remain to be verified. |
| World, buildings and props | Incremental scheduling and asset profiles retained; spatial grids and frame budget integrated. World lifecycle, workers and collision browser checks passed. | Complete streaming and performance comparisons. |
| Baking and textures | Asset catalog regenerated; KTX2, PDG, sampler identity and late-load cleanup retained. Asset-baking and KTX2 request tests passed. | Reconcile GPU ownership and shared cache lifecycle. |
| Multiplayer | Online name and UI browser tests passed. | Local relay end-to-end checks passed with a targeted `ws` override; assess any production dependencies separately. |

## Legacy paths

`src/foot-collisions.js` responsibilities remain in `src/vehicles/vehicle-contact.js`; `src/vehicles/two-wheel-traffic.js` responsibilities remain in shared traffic geometry. `src/ui/screens.js` was not restored. Remote behavior was integrated into shared implementations where applicable.

## Verification and limitations

Architecture gates, the production build, Python unittest discovery (88 tests, one skipped), and 100 non-browser Node tests passed on the final source; asset-baking passed separately. One Node interaction test was updated to check the InputEngine binding and passed on rerun. Browser checks passed for the start map, wheelie, collision, foot movement, Vespa re-entry, cockpit, two-wheel traffic, online UI, achievements and event UI. The menu-first test passed in isolation after a prior concurrent run timed out (Quattro Canti selection to play 7,993 ms; Mondello 3,644 ms, single run). The KTX2 lifecycle browser test passed again after the request-lifecycle changes. Geometry delivery and KTX2 capability browser checks also passed.

The relay was built in an isolated toolchain using the project procedure (Rust, wasm32 target and worker-build 0.9). Local end-to-end tests passed: v2 20/20, v3, 18 save checks and 25 table checks including hibernation and 100,608 frames. A single pre-lifecycle-change desktop 1280x720, pixel-ratio 2 memory run after loading measured 71.4 MB heap after GC, 122.8 MB ArrayBuffers and an estimated 414.7 MB GPU allocations; no errors were reported. Repeated comparative startup, frame-time and memory samples are recorded below; prolonged comparable sessions and menu interaction comparisons remain incomplete. A single collision-browser sample is not a comparative benchmark. Source world data contains 1,123 files and was identical across the two parents; compiled output uses a different representation, so matching file counts do not prove content equivalence. No merge commit has been made.

## Quantitative audit (working snapshot)

Counts below reflect the current staged source and separate handwritten runtime from generated catalogs. SLOC excludes blank lines and lines beginning with comments; declaration counts are lexical, not a parser or a count of unique APIs. Working-tree byte counts are normalized to LF; parent counts are Git blob bytes.

| Measure | Local | Remote | Integrated working tree |
| --- | ---: | ---: | ---: |
| Runtime JS/MJS files, excluding generated | 323 | 342 | 343 |
| Lines | 90,155 | 97,716 | 99,829 |
| Approximate SLOC | 77,930 | 84,490 | 86,440 |
| Named function declarations | 3,670 | 3,681 | 3,863 |
| Class declarations | 36 | 48 | 47 |
| Export statements | 1,171 | 1,211 | 1,321 |
| Static import statements | 1,344 | 1,293 | 1,432 |
| Runtime files including CSS/HTML | 339 | 348 | 359 |
| Runtime bytes, LF normalized | 7,159,474 | 7,545,142 | 7,527,152 |
| Test files | 143 | 155 | 171 |

The integrated tree also contains 228 configuration/profile files, 220 non-world asset files, 209 documentation files, 122 generated files, 1,125 world data files and 553 tooling/other files under the audit's path-based classification. Direct dependency declarations in the build package match across the two parents; all four are declared as development dependencies. No whole runtime JS/MJS files are byte-identical after line-ending normalization; that test cannot detect duplicated functions or responsibilities.

All 1,125 tracked world and world-asset paths have identical Git object IDs across the two parents and the index. The SHA-256 of the sorted path/OID catalog is `0d8a99a570aeaa8cb411bf2059152cc1f099fa7010f41b07c99e29a56c046cca`; it is not a hash of the compiled output. The 29 overlapping paths merged automatically were screened: two JSON files were compared recursively, and additions in the other 27 were checked textually, with targeted runtime tests. This screening does not establish semantic equivalence for all interactions or removed lines.

## Lifecycle work in progress

The material registry defers disposal while references remain. KTX2 textures and baked geometries have bounded caches, epoch checks and idempotent owner leases; tests cover independent subscriber cancellation, stale completion, eviction with active owners, and repeated release. Owners for shared building, wall and prop resources remain app-lifetime. Their coordinated teardown and listener removal are not yet demonstrated, and shared work already in progress is not physically cancelled when an individual subscriber aborts. The lifecycle must not be declared fully verified on this evidence.

## Relay dependency audit

The three high-severity npm audit entries were one advisory propagated through `wrangler` ? `miniflare` ? `ws`: [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr). The affected `ws` was 8.21.0; the fix starts at 8.23.0. These are development dependencies used by the local Wrangler/Miniflare server. The published relay runs as a Rust Cloudflare Worker; the npm advisory alone does not establish exposure in that production runtime. An untrusted client reaching an affected local development server may still pose a risk. Production-only npm audit reported zero vulnerabilities.

A targeted Miniflare override to `ws` 8.23.1 was tested in an isolated installation, with all relay end-to-end checks above passing and a full npm audit reporting zero vulnerabilities. No `npm audit fix --force` was used. Existing local `relay-worker/node_modules` may still contain the former version until a fresh `npm ci`; the checked-in lockfile records the override.

The targeted Miniflare override substitutes `ws` 8.23.1 for the upstream exact 8.21.0 dependency. Relay end-to-end coverage demonstrates the local Windows use tested, not every Miniflare feature or platform, and the advisory itself was not reproduced in a dedicated exploit test.

## Comparative startup and frame sampling (intermediate integration snapshot)

Three runs per version, alternated, used the same Chrome executable, 844x390 viewport, DPR 3, 1x CPU setting, localhost and tracing. Each run used `?play&debug` and the same load-time harness; results below are medians of the three runs, not a normal menu interaction benchmark. Frame values are percentiles of successive observed animation-frame timestamps after the loading overlay lifts, then the median of those per-run percentiles. Renderer counts and JavaScript heap are point-in-time samples; `TaskDuration` accumulates over runs whose wall durations differ. Network values are encoded resource bytes recorded before the overlay lifts, not total traffic for a prolonged session.

| Measure | Local | Remote | Integrated snapshot |
| --- | ---: | ---: | ---: |
| First GL draw, s | 1.95 | 2.16 | 2.27 |
| Loading overlay lift, s | 15.91 | 18.06 | 13.73 |
| Frame interval p50 / p95 / p99, ms | 20.2 / 29.7 / 44.3 | 24.9 / 38.1 / 53.7 | 23.6 / 36.4 / 57.3 |
| JavaScript heap sample, MB | 257 | 307 | 415 |
| CDP TaskDuration, s | 48.89 | 45.38 | 53.47 |
| Run wall time, s | 64.91 | 60.93 | 67.41 |
| Draw calls at sample | 278 | 290 | 288 |
| Triangles at sample | 977,734 | 1,080,471 | 1,150,115 |
| Encoded resource bytes before overlay lift, MB | 4.86 | 11.03 | 11.06 |

No browser errors were reported in these nine valid samples. One remote trace attempt failed in the Windows analysis harness and was discarded; a corrected repeat is included. Long-task trace analysis succeeded for the remote runs only, so it cannot support a comparison. Tracing, variable world populations, software/GPU environment and different observation periods limit causal interpretation. ArrayBuffers and GPU allocation were not measured in these repeated comparative runs; menu interactivity, input-to-play, sustained-session stability and comparable long-task counts remain unmeasured. These measurements precede further lifecycle fixes and must not be presented as validation of later code.

### Updated integrated snapshot

After the eviction and bfcache changes, and before the subsequent camera-occlusion correction, three additional runs of the integrated build used the same load-time harness and settings. They were run consecutively after the parent runs, rather than interleaved with them, so machine drift and run order limit a direct comparison. Median first draw was 2.19 s, overlay lift 11.65 s; observed frame interval p50/p95/p99 was 19.0/25.9/33.3 ms. The median sampled JS heap was 410 MB, CDP TaskDuration 33.67 s over 48.99 s wall time, draw calls 280, triangles 1,051,963 and encoded resources before overlay lift 11.06 MB. No browser errors were reported. Long-task trace analysis was unavailable in all three integrated runs. These are measurements, not proof of an improvement.

After the same changes, the build, 100 non-browser Node tests, Python suite (88 tests, one skipped), and KTX2 browser lifecycle test passed. The collision browser test passed the simulated pagehide/pageshow resume and cancelled beforeunload checks, as well as seven districts. A native back/forward cache navigation and coordinated owner/listener teardown remain unverified.

## Comparative memory after loading

Three runs per build, before the subsequent camera-occlusion correction, were alternated on desktop 1280x720 at DPR 2, using the same memory harness with zero restart cycles and no drive phase. The table shows medians after a full GC in MiB. GPU allocations are instrumented estimates; process memory is private bytes reported by the harness. All nine runs reported no browser errors. This measures a post-load state, not prolonged stability or a full teardown.

| Measure | Local | Remote | Integrated |
| --- | ---: | ---: | ---: |
| JavaScript heap after GC | 69.8 | 73.4 | 72.2 |
| ArrayBuffers | 105.6 | 119.7 | 118.6 |
| Estimated GPU allocations | 407.5 | 419.7 | 415.7 |
| Renderer process private bytes | 443.3 | 470.6 | 473.5 |
| GPU process private bytes | 1,221.6 | 1,035.0 | 1,031.7 |

The raw measurement JSON is kept outside Git in `C:/Users/USER1/Projects/palermo-drive-backups/integration-audit/benchmark-20261203`. Values are dependent on browser, driver, process sharing and measured workload; they do not prove a regression or improvement by themselves.

## Blocking ownership issue

At this earlier checkpoint, props instances released their baked model leases when the last owner detached, while coordinated world teardown still needed verification. The lifecycle findings below supersede this checkpoint. Full application restart and native browser history behavior remain deferred; they are not gates for the requested merge closure.

## Repeated start stress check

One integrated desktop run attempted six menu/start cycles. The harness exited zero and printed all six start samples, but reported one error: the menu never reached the picker in one attempt. After the final start it recorded heap 85.0 MiB after GC, ArrayBuffers 118.2 MiB and estimated GPU allocations 441.5 MiB. This check is not a pass and does not demonstrate long-session stability; investigate the failed picker transition and repeat it.

The reset guard and camera-occlusion correction were applied after the comparative benchmark snapshots; final-source performance and browser suites must be repeated after these changes. The reset guard prevents new generations but does not perform teardown.

## Later browser checks and corrections

After the first integration, `runtime-bridge` exposed an actual camera-occlusion error: an accidental pedestrian OBB branch referred to undefined variables. The branch was removed from the camera path, retaining the pedestrian collision paths; the bridge test then passed from source. `runtime-bus-appearance` initially failed a three-child count because the integrated model adds a license-plate group. The test now checks the three non-plate elements, plate group, glass, wheel state, parking and restore explicitly; it passed. `runtime-cuto-passage` passed six passages by car and on foot; asset inspector, advanced validation, LOD stress, diagnostics, radio and coordinate layout checks also passed. These checks do not replace the remaining browser matrix or prove long-session ownership.

The picker failure in the first stress attempt was traced to the benchmark skipping the welcome screen. The harness now chooses Offline explicitly, handles both welcome and direct-picker paths, stops on a failed transition and returns a nonzero exit on errors. A subsequent six-start integrated run completed with exit 0 and no errors. At the final Quattro Canti sample it measured 89.4 MiB heap after GC, 127.5 MiB ArrayBuffers and 445.7 MiB estimated GPU allocation, versus 70.6 / 118.8 / 417.7 MiB at initial load. This is one sequence, with different resident assets and no baseline or teardown, so it neither proves nor excludes a leak.

The baked-resource test also exercises a synthetic packed-geometry prefetch with an active owner and four rejected resets: it checks one fetch/installation, no premature disposal, and exactly one disposal after the owner releases and reset succeeds. This verifies the guard contract, not teardown of live world owners.

## Subsequent resource and streaming cleanup

The shared resource manager now applies caching per active subscriber, including independently cancelled subscribers. Props detachment cancels tile jobs and ignores callbacks from earlier world subscriptions, including reattachment of the same world. Far-city diagnostic box counts are cached after decoding rather than recomputed for every statistics read. Targeted Node tests, Python discovery (88 tests, one skipped) and the production build passed. No comparative performance benchmark was run for these changes. The coordinated resource teardown remains open.

## Runtime teardown dependency inventory

The active runtime starts props before world in `src/main.js`. Props subscribe to world tile events, own tile jobs and replace `scene.onBeforeRender`; tile batches may reference model geometries retained in `BAKED_MODEL_LEASES`. Building and wall atlas owners retain KTX2 leases and install anonymous WebGL restore listeners. World owns pagehide/pageshow listeners, tile fetches and far-city meshes. The renderer frame loop and asynchronous prefetch can continue to reach these owners.

A safe teardown must first stop frame and scheduling entry points, invalidate pending completions and unsubscribe props from world; then remove tile, physics and far-city consumers and their callbacks; only then detach atlas restore listeners and release shared leases and caches. The current modules do not expose all of those operations, so `disposeBakedRuntime()` must not be interpreted as runtime teardown. Back-forward cache suspension must preserve owners, unlike final disposal. This inventory is not evidence that teardown or reinitialization works.

## Further owner cleanup

Props release baked model leases after the last owner detaches and restore the procedural catalog; their render hook also supports multiple owners detached in either order. Fence panel geometry, tram pole geometry and cached tree geometry are shared between tiles and must not be disposed by individual tile releases. Fence assets and debris pools now have an owner teardown after tile release. World tile release also disposes the coarse far-terrain geometry, disconnects its scene root and clears its own subscriptions and debug references. Focused props and fence tests exercise multiple owners, repeated recreation and disposal counts. These component checks do not establish whole-runtime reinitialization.

At this earlier checkpoint, global hooks, singleton structures, partially constructed tile objects and the main loop still needed coordinated teardown. Earlier collision and KTX2 browser attempts timed out while build/browser work competed; isolated repeats passed the seven-district and texture/context checks. Subsequent isolated runs exposed and fixed unpublished tile-part owner leaks; the latest evidence is below. Full application reinitialization and native browser back/forward navigation remain unverified and are deferred from this closure.

## Runtime teardown follow-up — 3 Dec 2026

Isolated Chromium teardown runs exposed two live-owner leaks after seven district teleports: first a building atlas lease, then a wall material lease. Both came from objects created by a suspended tile job but not yet published into `tile.parts`. `buildFull()` tracks its atlas-owning building group, and `place()` now tracks any unpublished part across yields; tile release deduplicates and disposes both transient owners through the regular mesh cleanup path.

World shutdown now invalidates active teleport and early-drive state, cancels prefetch and fetch work, and makes later animation-frame calls to `world.update()` return before scheduling any work. The completed tile release is repeat-safe. Wall and tunnel materials are acquired through the existing reference-counted registry; streamed wall meshes, tunnel meshes and the fence-debris pool hold leases, and wall texture teardown refuses to proceed while any lease remains. Fence hooks now attach during initialization and detach during disposal; world-owned global hooks restore their previous values on release. The focused lifecycle, fence, bridge, building, props, tram and KTX2 request tests passed after these changes.

The production build passed (1,519 output files). After the second owner fix, the isolated Chromium collision/streaming test passed all seven districts, vehicle and foot checks, simulated bfcache suspension/resume, repeated `stopStreaming()`/`releaseTiles()`, zero remaining tiles/tasks, detached world root and far-terrain geometries disposed exactly once. Its frame sample was 73 frames, 16.7 ms median, 16.9 ms p95 and 528.8 MiB JS heap. This is a single point-in-time sample, not a leak trend. A separate KTX2 browser lifecycle run passed GPU upload, four teleports, WebGL loss/restore and non-KTX2 fallback. Its latest run reported a steady 198 textures, 454–465 geometries and 384.0–397.0 MiB JS heap across four teleports; resident geometry and heap vary with streamed tiles. These runs verify real world disposal after streaming but not full application restart, native browser back/forward, or prolonged-session trends.

## Essential merge closure checks — 3 Dec 2026

Verified on the current merge worktree: no unmerged paths; both requested commits remain the two merge inputs; the sole staged source deletion is the intentional `src/wall-task.js` adapter move, covered by the texture-engine test and documented migration. No untracked files were present. `git diff --check HEAD` passed. Architecture gates passed for 366 runtime modules with zero cycles, boundary violations or duplicate-math/unused-import findings. The production build passed with 1,519 files. Latest targeted world, fence, bridge, building and lifecycle tests passed. Latest Chromium streaming/gameplay/collision test passed seven districts and repeat teardown; latest KTX2 test passed uploads, four teleports, WebGL loss/restore and fallback with no errors. The pre-existing full Node and Python suite results are recorded above; they were not rerun because the final edits were confined to world/fence lifecycle and covered by the targeted/browser checks.

Deferred backlog, no longer commit gates under the updated closure request: 30-minute sessions; extensive stress and ten full application reinitialization cycles; comparative benchmark expansion; full application lifecycle teardown/restart; native browser back/forward navigation; and the remaining browser matrix. Their absence is a limitation, not a claim of completion.

## Publication result

The merge commit is `dcb1dae5c74a31f83ce0efd105c2752749f8a5ee`, with parents `0a3787995a59c4eac9e14a6219dd750e46aa7d42` and `b0655c6a5b7a01c1c49efdbb6446e4b40eb4b486`. A normal push to `origin/feature/gameplay-e-diagnostica` succeeded. Post-push `git ls-remote` matched the local merge commit; both source commits are ancestors, the branch has zero ahead/behind commits, and the worktree is clean.

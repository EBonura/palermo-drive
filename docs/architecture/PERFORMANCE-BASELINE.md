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

## Consolidation phase 2

The comparison revision is `311a09f`, the published end of phase 1. Its production app is `app.17b66b0d79.js`. The microbenchmarks below use the original game inputs in memory and alternate execution order on the same host. Their timings describe the stated workloads.

| Workload | Baseline | Phase 2 | Evidence |
| --- | ---: | ---: | --- |
| Index and clip terrain paths on 87 baked tiles | 5.38 ms | 3.34 ms | 25 paired batches. All coordinate and offset views match. |
| Estimated retained path index data in that sample | 2,363,912 B | 489,160 B | Counts typed array bytes and eight bytes per retained reference. The terrain coordinates already belong to the tile. |
| Transfer buffer allocations in that sample | 522 | 261 | Each packet transfers one backing store containing both views. Transferred byte count stays 1,972,584. |
| Worker distance fields across 12 baked neighbourhoods | 36.57 ms | 36.44 ms | 25 paired batches. Median paired change +0.08 ms. Packed worker and sliced fallback results match the reference. |
| Surface-mask Canvas fills across 12 baked tiles | 12,234 | 8,384 | All raised, hard and sand masks match byte for byte in Chrome. Batch medians 216.2 and 198.7 ms across nine pairs. |
| Rebuild the distant hills around Quattro Canti or Mondello | 18.75 ms | 8.57 ms | 21 paired runs. The shared lifecycle and rolling height rows preserve mesh attributes, draw ranges and coverage. |
| Route 1,000 forward and reverse query pairs | 1,333 ms | 945 ms | Exact routes across six access classes, 9,183 streamed nodes and 15,809 edges. A stamped workspace reuses the heap and score buffers. |
| Build 128 stock vehicle previews | 273.8 ms | 138.2 ms | Alternating runs. Temporary deindexed geometries across eight sample builds fell from 480 to zero. All 490 full rig attribute digests match. |
| Position objects across 2,960 pedestrian atlas uploads | 2,960 | 2 | Pixel data, coordinates, mip scheduling and atlas context restoration match. |
| Road-edge probes in the 11-tile prop placement sample | 73,019 | 25,451 | 10,217 generated instances match with the deterministic mask fixture. |

Other equivalence checks cover 14,185 wall, road name and spawn registrations across 30 baked tiles with a fixed roof sampler, 178 distant mesh fingerprints, all nine procedural street textures at three seeds, 39 seeded wall textures, 40,000 vehicle-contact traces, 37,500 mission steps and 35 seeded audio cue traces. The world and facade test harnesses use deterministic inputs where the normal tile arrival order can vary.

### Cumulative source accounting

The source scope is tracked JavaScript in `src/` and `assets/`, with diagnostics and the generated asset catalog excluded. Byte and physical line counts use LF. Tokens are TypeScript scanner tokens with trivia skipped. Decisions are AST conditionals, loop and case nodes, catch clauses and short-circuit operators. Dependencies count import and re-export sites, including dynamic imports.

| Metric | Before phase 1 | Phase 1 `311a09f` | Phase 2 `2be092f` | Phase 2 change |
| --- | ---: | ---: | ---: | ---: |
| JavaScript files | 330 | 333 | 324 | −9 |
| Physical lines | 89,615 | 89,382 | 89,439 | +57 |
| JavaScript bytes | 7,030,731 | 6,961,658 | 6,932,426 | −29,232 |
| Tokens | 1,030,898 | 1,018,848 | 1,012,055 | −6,793 |
| Decisions | 36,183 | 36,026 | 35,870 | −156 |
| Functions | 11,733 | 11,576 | 11,484 | −92 |
| Classes | 28 | 28 | 28 | 0 |
| Dependency sites | 1,251 | 1,286 | 1,288 | +2 |

Across the affected files, phase 2 reduced 2,033,872 JavaScript bytes to 2,004,640 (1.44%) and 182,312 tokens to 175,519 (3.73%). The nine retired files held 25,326 bytes. Their surviving logic now lives in existing owners for pedestrian atlases, vehicle contact, far scenery, wallet rewards, parking, vegetation and wheel operations. The net reduction includes their destination code.

| Commit family | JS files | JS lines | JS bytes | JSON bytes |
| --- | ---: | ---: | ---: | ---: |
| Props, vegetation and monuments | −1 | +20 | −8,310 | +3,689 |
| Traffic, vehicles and pedestrians | −5 | −9 | −3,702 | +1,204 |
| World streaming and surface painters | −1 | +74 | −5,046 | +4,392 |
| Core, UI, missions and audio | −2 | −28 | −12,174 | +6,779 |

Static recipes and model records add 16,064 bytes of JSON in phase 2 and 49,664 bytes across both phases. Moving wallet presentation rules to the common CSS adds 1,542 bytes of CSS in phase 2. Source migrations are included in the JavaScript savings and are tracked separately in these destination sizes.

The production app fell from 5,718,504 to 5,706,967 bytes raw and from 1,935,244 to 1,933,319 bytes at gzip level 9. The preceding phase started at 5,744,645 bytes raw and 1,942,179 bytes gzipped on the startup-repaired baseline. All 1,123 world files match the phase 2 baseline by relative path and SHA-256. The core binary SHA-256 is `8eb33aa227cd436d6244c3871341596ca582578959b92d23b166746cbb348c91`.

### Browser measurements

Two paired runs compared `311a09f` and `4684994` using fresh headless Chrome 158 processes on Windows with accelerated Intel Iris Xe D3D11, a 1280 × 720 viewport, fixed resolution, high graphics, noon, clear weather, a local gzip server and vsync. Revision order was baseline, candidate, candidate, baseline. The static scene probe sampled frames for 1.8 s and collected 12 valid full-renderer GPU timer queries per scene. Startup is wall time to the harness ready marker. Heap is the V8 heap sampled after the scene. The subsequent catalog-only registration fix in `2be092f` retains the same gameplay registrations.

| Metric | Baseline 1 → Phase 2 | Baseline 2 → Phase 2 |
| --- | ---: | ---: |
| Startup to ready | 16.32 → 14.99 s | 13.07 → 13.07 s |
| Quattro Canti CPU render submit p50 | 9.2 → 8.7 ms | 7.5 → 7.6 ms |
| Quattro Canti GPU render p50 | 10.21 → 10.00 ms | 11.23 → 9.68 ms |
| Quattro Canti frame p95 | 33.0 → 16.9 ms | 33.5 → 16.9 ms |
| Quattro Canti JS heap | 102.2 → 109.1 MiB | 94.4 → 107.0 MiB |
| Mondello CPU render submit p50 | 10.8 → 4.8 ms | 6.1 → 9.0 ms |
| Mondello GPU render p50 | 26.17 → 15.50 ms | 16.51 → 18.72 ms |
| Mondello frame p95 | 49.9 → 33.4 ms | 33.4 → 33.5 ms |
| Mondello JS heap | 138.4 → 140.8 MiB | 134.6 → 131.6 MiB |

Submitted triangle counts varied across runs as nearby tiles and actors streamed in. The shorter Quattro Canti frame tail was observed in both pairs. Mondello timings and heap were mixed, and the second startup pair was effectively flat. These measurements cover the sampled desktop sessions. Physical process footprint, long-run memory retention and mobile GPU were outside the benchmark.

One separate memory probe per build compared `311a09f` and `2be092f` at Quattro Canti, at DPR 2, after a ten-second settle and forced collection. Both had four full-detail tiles, twelve low-detail tiles and six parked data records. The sampled V8 plus ArrayBuffer peak was 439.2 → 414.2 MiB. After collection, V8 was 69.3 → 70.0 MiB and ArrayBuffers were 110.9 → 109.0 MiB. Allocation counters estimated 400.6 MiB of GPU resources in both builds. Instrumented startup was 18.2 → 19.7 s in this pair. The peak and startup values describe this single instrumented pair.

### Verification

The production version `1a5334e754` passed the full JavaScript runner with Chrome and production signage probes. The dependency audit scanned 569 modules with zero violations or cycles. The Python runner passed 87 of 88 tests and skipped the native parser case because `osmium` was unavailable. The integration pass caught a catalog-only Asset Inspector caller with the previous parked registration signature. The final API keeps that caller on the compiled catalog and uses the procedural builder when the game supplies one.

## Facade atlas and runtime follow-up

The comparison revision is `840fbee`. Four atlas families now share painters for postwar bays, historic upper floors, weathered side walls and street shops. Those four sections fell from 15,611 to 9,053 JavaScript bytes. Across the complete atlas painter, including the shared laundry painter and import outside those sections, JavaScript fell from 124,671 to 118,587 bytes. The bay definition file adds 6,109 bytes of JSON. All 239 layer pixels, layer indices, variant spans and RNG draw counts match the reference independently on Canvas and OffscreenCanvas.

The atlas worker sends the eight mip level views in one backing store. Each chunk now transfers two buffers including the full-resolution image, down from nine. The total number of pixel bytes sent stays the same. In the 30-chunk production atlas, that is 270 → 60 backing buffers. A synthetic benchmark of 20 eight-layer chains per timed arm measured medians of 91.4 and 91.3 ms across 23 pairs. The improvement is in the number of transfers and backing allocations.

Twelve church wall profiles share the facade treatment, and 63 wall and roof-cap pairs share their footprints across 37 landmark modules. The latter removes one `Shape` allocation per pair, including five repeated clipping operations. All 107 differential geometry and canvas traces and five historical landmark fixture runs matched. These changes predate the small-asset migration.

Classic and rolling driving share the axle wall query and retain their individual response laws. The wall probe allocates one callback per solver over two steps, down from four, and 40,000 car and state traces match. The common plate painter, resource lifecycle and deterministic asset seeds match across 12,000 appearance cases. Pedestrian accessories reuse head outlines. One full atlas of 2,910 fallback poses now builds 6,123 curves, down from 16,929. All 5,820 RGBA poses across two resolutions match. The mission director now owns street caller setup and the shared destination lifecycle removes `src/fare-street.js`. Across 400 seeded sessions, call slots, HUD changes and RNG draws match.

| Source metric | `311a09f` | `840fbee` | `2cce509` | Cumulative change |
| --- | ---: | ---: | ---: | ---: |
| JavaScript files | 333 | 324 | 323 | −10 |
| Physical lines | 89,382 | 89,439 | 89,436 | +54 |
| JavaScript bytes | 6,961,658 | 6,932,426 | 6,912,307 | −49,351 |
| Syntax tokens | 1,930,733 | 1,918,921 | 1,910,322 | −20,411 |
| Decisions | 36,026 | 35,870 | 35,845 | −181 |
| Functions | 11,576 | 11,484 | 11,400 | −176 |
| Classes | 28 | 28 | 28 | 0 |
| Dependency sites | 1,286 | 1,288 | 1,315 | +29 |

The source scope matches the earlier table. Syntax tokens here count parsed leaf tokens, skipping documentation, trivia and EOF. This resolves lexical scanner ambiguity within template literals. The 20,119-byte JavaScript reduction since `840fbee` includes migrated callers. Static recipes add 12,871 net JSON bytes, comprising 6,764 bytes for church bays, 6,109 for the facade atlas and a net reduction of two for vehicle appearance. The selected four atlas sections are 42.0% smaller in JavaScript. The cumulative source reduction across all tracked runtime JavaScript since `311a09f` is 0.71%.

Production version `216d117164` is 5,702,499 app bytes raw and 1,933,112 gzipped at level 9, down 4,468 and 207 bytes since `840fbee`. The relative paths and SHA-256 values of all 1,123 world files and the core binary match. The dependency audit scanned 568 modules with zero cycles or violations. The Python runner passed 87 of 88 tests and skipped the optional native parser.

The focused Chromium probe found an intermittent base-pixel difference in `zen_stair` at mip levels 0–2 on the accelerated worker route. Pure software and both page fallbacks matched. Two repeated paired runs matched the complete GPU atlas on both revisions. The controlled per-layer baseline comparison also matched all 239 layers. The probe now visits fallback layers in production index order. An experiment to force the stairwell through the page fallback produced the same intermittent hash, so the production routing remains shared.

## Small-asset migration

The comparison revision is `2cce509`. The initial catalog had 84 prop definitions, 13 collectibles and 34 components. It already contained ordinary benches, bins, planters, lighting, market and beach furniture, waste, road signs and representative architectural components. This pass migrated 51 models, variants or scene groups across five families. The 14 garage groups can be inspected separately and contribute to one baked gameplay mesh. Monuments, large landmarks and geographic data were outside this pass.

| Family | Models or groups migrated | Production change and equivalence |
| --- | ---: | --- |
| Fence and guardrail panels | 5 | Four dedicated paint routines became slat, lattice and beam treatments. One geometry builder replaced the duplicated mesh writers. Ordered canvas commands, UVs, normals, batched positions and collision thresholds match. Both arms build five textures and materials and two shared geometries. |
| Vegetation | 8 | Five dedicated plant constructors were retired. Two stone pines, two bare planes, urban and forest Aleppo pine, bitter orange and oleander use the common trunk, branching, canopy and decoration builder. Eight pre-existing recipes moved from the standalone crown file to the compiled catalog. All 19 urban buffers and three forest LODs, collider values, cache identity and species selection match. A build of all 22 models retains 1,238,112 attribute bytes in both arms. |
| Vehicle accessories | 20 | The common accessory builder replaces the hard-coded option branches for spoilers, exhausts, roof fittings, rack loads, luggage, windscreens and speakers. It shares the existing player rig bake and keeps mount, mirror and applicability rules. All 490 rig fingerprints match. Chrome rendered all 20 variants and verified applicability across the eight rigs. |
| Mission food carts and kiosks | 4 | Recipe-backed indexed primitives replace the original grill and kiosk geometry blocks. Stigghiola, pollanche, granita and cornetti keep child order, mesh and instance buffers, text painting, collision bounds, seller placement and RNG draws. Explicit Three.js allocations for a four-model cold build fell from 388 to 340. |
| Officina furnishings | 14 | The room's existing `Bake` renderer replaces the dedicated `buildProps` block. Tyre stacks and drums share reusable assemblies. The 161 primitives generate the same indexed geometry, color and UV buffers by day and night. Gameplay uses one furnishings draw with 7,636 vertices and 6,240 triangles. Concatenated Inspector groups match the gameplay buffers. |

The component benchmarks measure cold builds. All timing ranges overlap across the tested arms. Fence panel medians were 78.28 and 83.26 ms for 1,000 families per batch across nine pairs. Vegetation medians were 158.54 and 161.94 ms for ten complete sets across 19 pairs. Median paired change was +8.73 ms. Vendor medians were 4.119 and 4.508 ms for four models across 90 pairs, with median paired change −0.026 ms. Officina medians were 354.11 and 340.91 ms in nine pairs of 80 room bakes. The allocation and render counts above are direct measurements.

| Source or build metric | `2cce509` | Small assets | Change |
| --- | ---: | ---: | ---: |
| Tracked runtime-scope JavaScript files | 323 | 326 | +3 |
| Physical lines | 89,436 | 89,830 | +394 |
| JavaScript bytes | 6,912,307 | 6,917,408 | +5,101 |
| Syntax tokens | 1,910,322 | 1,908,499 | −1,823 |
| Decisions | 35,845 | 36,029 | +184 |
| Functions | 11,400 | 11,482 | +82 |
| Classes | 28 | 28 | 0 |
| Dependency sites | 1,315 | 1,324 | +9 |
| Catalog definitions | 241 | 243 | +2 |
| Production app bytes | 5,702,499 | 5,736,890 | +34,391 |
| Production app bytes, gzip level 9 | 1,933,112 | 1,941,827 | +8,715 |

The source scope excludes the generated catalog and Inspector code as in the earlier tables. The vendor builder, fence renderer and Officina schema account for the three new modules. The existing vehicle model source fell by 4,076 bytes. Mission vendor runtime code fell by 2,358 bytes including the moved builder. The registry, schema and fence profile files grew by 23,184 bytes. The remaining changed JavaScript shrank by 18,083 bytes. Authored JSON grew by a net 43,146 bytes after removing the 6,203-byte standalone vegetation crown file. The combined authored JavaScript and JSON grew by 48,247 bytes in this scope. Cumulatively since `311a09f`, the branch has seven fewer JavaScript files and 44,250 fewer JavaScript bytes. The local constructor consolidation has yet to produce an overall source or size reduction for the small-asset pass.

The four active roadwork models remain in the indexed world-space renderer. Their terrain-dependent width, localized directional UVs, explicit normals and night-only lamp buffer need a parity-preserving route before migration. Other candidates include the delivery parcel, Ganci counter and its sign, small event speaker displays and workshop decoration textures. The five palm variants and the ficus keep their procedural frond and root growth. [Roadwork models](../../src/job-roadworks.js) [Delivery parcel](../../src/job-delivery.js) [Ganci stop](../../src/friend-stops.js) [Event speakers](../../src/event-rave.js) [Workshop textures](../../src/vehicles/garage-officina.js)

Production version `d8d84b7408` retained all 241 existing catalog IDs. All 51 compiled landmark entry hashes match the comparison revision. Core and all 1,123 world files match by relative path and SHA-256. The full JavaScript runner passed with `--browser`, including the Asset Inspector, gameplay data, streamed walking and the two production signage tests. The dependency audit scanned 571 modules and reported zero eager cycles, potential cycles or violations. The Python runner passed 87 cases and skipped the optional `osmium` case.

### Desktop comparison

Two production pairs used fresh Chrome processes on the same Windows and Iris Xe host. The order was baseline, candidate, candidate, baseline. Each run used fixed resolution, high graphics, noon, clear weather, vsync and a local gzip server. Each 1.8 s static scene collected 12 valid full-renderer GPU samples.

| Metric | Baseline 1 → Candidate 1 | Baseline 2 → Candidate 2 |
| --- | ---: | ---: |
| Startup to ready | 15.36 → 15.11 s | 14.50 → 13.72 s |
| JS heap at ready | 131.4 → 159.9 MiB | 145.0 → 131.2 MiB |
| Quattro Canti CPU render submit p50 | 9.2 → 9.4 ms | 8.1 → 8.0 ms |
| Quattro Canti GPU render p50 | 8.99 → 8.07 ms | 9.50 → 8.14 ms |
| Quattro Canti frame p95 | 16.9 → 16.9 ms | 33.3 → 33.2 ms |
| Quattro Canti JS heap after sampling | 109.5 → 104.4 MiB | 103.4 → 99.8 MiB |
| Mondello CPU render submit p50 | 10.2 → 4.8 ms | 6.4 → 10.8 ms |
| Mondello GPU render p50 | 24.24 → 19.10 ms | 17.54 → 16.30 ms |
| Mondello frame p95 | 50.1 → 33.4 ms | 33.4 → 49.9 ms |
| Mondello JS heap after sampling | 141.1 → 145.5 MiB | 155.7 → 142.0 MiB |

Quattro Canti submitted similar renderer triangle counts in both pairs, from 732,076 to 752,210 at p50. Mondello counts shifted with streaming, especially in the second pair, from 1,840,374 to 1,010,344. Startup was shorter and Quattro Canti GPU time fell in both samples. CPU, Mondello frame time and heap at ready varied. These observations cover the desktop sessions and V8 heap. They do not measure physical process memory or mobile GPU behavior.

## Catalog, spatial queries, traffic and race consolidation

This pass compares the small-asset checkpoint `1e899a6` with the integrated runtime at `b4688a2`. The compiler validates authored definitions and their dependency graph before emitting the immutable catalog. The exact emitted catalog can be registered directly. Caller-supplied subsets, additions and overrides still go through schema and reference validation. The prop catalog no longer builds a source map to retrieve information already present on each entry. The compiler canonicalizes each definition once and reuses the serialized rows in its manifest and output. All generated bytes and asset hashes match the previous compiler.

| Workload | Baseline | Consolidated | Evidence |
| --- | ---: | ---: | --- |
| Register the compiled catalog | 23.80 ms | 0.073 ms | Medians of 31 alternating pairs, five registrations per arm. All 243 definitions, 20 resolved variants and collider values match. |
| Compile the authored catalog | 146.78 ms | 130.38 ms | Medians of 15 alternating pairs. Median paired change −32.56 ms, with overlapping ranges and identical output. |
| Road projections during prop placement | 267,782 | 139,745 | Same 10,217 generated instances across 11 baked tiles. An independent 32-tile sample matched 21,649 instances. Both comparisons use software mask fixtures. |
| Façade normal and containment probes | 1,738 | 884 | Same 11-tile prop sample. Seven alternating tile timing pairs measured 428.22 and 420.35 ms at the median with substantial spread. |
| Temporary matrix bytes for linked traffic overlays | 29,184 | 0 | Six overlays initialize with zero backing instances and share their vehicle batch's matrix attribute. This avoids 456 initial matrix writes. The shared matrix and update ranges matched the trace harness. |
| Road and pedalò race code | 75,489 B | 73,766 B | 4,810 ordered phase, checkpoint, scene, HUD and credit events across seven complete scenarios match the reference, including RNG and cancellation. |

Four urban prop query paths now share `SegmentBuckets`, with a shared segment projection for roads, exterior walls, fences, bridges and tram clearance. The road and pedalò races reuse countdown, rival pace, checkpoint guide, HUD and payout behavior. Road and water motion, placement and cleanup stay in their respective callers. This pass introduces no JavaScript modules or JSON definitions.

| Source or build metric | `1e899a6` | Integrated | Change |
| --- | ---: | ---: | ---: |
| Tracked runtime-scope JavaScript files | 326 | 326 | 0 |
| Physical lines | 89,830 | 89,945 | +115 |
| JavaScript bytes | 6,917,408 | 6,914,494 | −2,914 |
| Syntax tokens | 1,908,499 | 1,906,700 | −1,799 |
| Decisions | 36,029 | 35,976 | −53 |
| Functions | 11,482 | 11,510 | +28 |
| Classes | 28 | 28 | 0 |
| Dependency sites | 1,324 | 1,329 | +5 |
| Production app bytes | 5,736,890 | 5,593,454 | −143,436 |
| Production app bytes, gzip level 9 | 1,941,827 | 1,893,028 | −48,799 |

The production dependency graph no longer imports the central authoring validator. Build `fb9df6f310` matches the core binary and all 1,123 world files from the comparison build by relative path and SHA-256. Relative to `311a09f`, the integrated source has seven fewer JavaScript files, 47,164 fewer JavaScript bytes and 24,033 fewer syntax tokens in the same scope. Repository-wide tracked `.js` files fell from 353 to 346. Including `.mjs` and `.cjs`, the count fell from 577 to 571. The production app is 125,050 bytes smaller raw and 42,216 bytes smaller gzipped. The cumulative source reduction is 0.68%.

The audit still ranks prop placement, façade edge generation, road markings and traffic control as the highest-complexity functions in runtime scope. Side-street crossings in `streets.js` and prop placement in `props.js` build the same ordered junction map from each tile's roads. A source-world probe compared all 886 tiles eligible for the crossing pass. All 83,891 map records match in order, and 15,358 meet the junction threshold. Their built-area queries use different building inputs because props include neighbouring footprints. A shared implementation must preserve each input and the arithmetic used at the threshold. [Road crossings](../../src/streets.js) [Prop placement](../../src/props.js)

The full JavaScript suite with Chrome, 88 Python cases (one optional osmium skip), the production build, and the 243-entry asset compiler check passed. The dependency audit reported 571 modules, zero cycles and zero violations.

The Windows production comparison ran two fresh Chrome instances for each build in baseline, candidate, candidate, baseline order. The table reports the median of the two runs for each build.

| Metric | Baseline | Candidate |
| --- | ---: | ---: |
| Navigation to ready, ms | 20,478 | 18,973 |
| JS heap at ready, MiB | 116.2 | 107.7 |
| Browser process working set sum at end, MiB | 2,025 | 2,029 |
| Browser process private commit sum at end, MiB | 1,734 | 1,744 |
| Scene B CPU render submit P50, ms | 15.9 | 15.4 |
| Scene B GPU renderer P50, ms | 10.6 | 11.5 |
| Scene B frame P95, ms | 33.6 | 33.5 |
| Scene E CPU render submit P50, ms | 10.0 | 16.9 |
| Scene E GPU renderer P50, ms | 19.0 | 21.2 |
| Scene E frame P95, ms | 41.8 | 50.1 |

The ready-time and memory ranges overlap. The working set sum can include shared pages in multiple processes. Scene E rendered different triangle counts across arms (baseline 1.81–1.83 million, candidate 0.98–1.18 million) and had higher observed CPU and frame times in the candidate. The workload variance and two runs per build prevent attribution of those changes to the refactor.

## UI presentation consolidation

Source and production comparisons use `b4688a2` and `12d6c86`. JavaScript covers tracked files in `src` and `assets` excluding generated catalog data and opt-in diagnostics. Standalone CSS and static HTML style blocks are counted together in authored stylesheet sizes. The production selector census uses the stylesheet parsed by Chrome on initial navigation, before any baseline runtime injections.

| Metric | Baseline | Candidate |
| --- | ---: | ---: |
| JavaScript files | 326 | 326 |
| JavaScript lines | 89,945 | 89,364 |
| JavaScript bytes | 6,914,494 | 6,842,417 |
| JavaScript syntax tokens | 1,906,700 | 1,905,633 |
| JavaScript AST decisions | 35,976 | 35,961 |
| JavaScript function bodies | 11,510 | 11,510 |
| Stylesheet files including component playground | 2 | 13 |
| Authored stylesheet lines | 1,285 | 2,074 |
| Authored stylesheet bytes | 131,219 | 200,619 |
| Inline style attributes in game markup and runtime templates | 18 | 6 |
| Runtime `style.cssText` sites | 29 | 3 |
| Runtime style element creation sites | 19 | 0 |
| Initial production CSS rules | 866 | 1,340 |
| Initial production selector entries | 976 | 1,502 |
| Initial production class names | 344 | 532 |
| Production app JavaScript bytes, raw / gzip 9 | 5,593,454 / 1,893,028 | 5,522,632 / 1,870,081 |
| Production index bytes, raw / gzip 9 | 106,689 / 22,269 | 162,956 / 33,477 |
| Index plus app bytes, raw / gzip 9 | 5,700,143 / 1,915,297 | 5,685,588 / 1,903,558 |
| Full build bytes, raw / estimated wire | 50,558,453 / 32,386,381 | 50,543,898 / 32,374,738 |

Most of the JavaScript byte reduction comes from moving static presentation to CSS. The combined authored JavaScript and stylesheet measurement fell by 2,677 bytes. The theme token accessor and the two radial-menu hover callbacks were removed. The function-body total stays level as some screens now build DOM with shared controls. The app loads one inlined stylesheet with zero stylesheet requests. The larger initial CSS rule count includes feature rules that formerly appeared on first use. Opt-in diagnostic HUDs still supply their own styles. Runtime progress, position and gameplay palette values continue to use local custom properties and attributes. The full build includes 1,436 files per revision, with both build reports omitted and gzip level 6 applied to supported file extensions for the wire estimate.

On local desktop Chrome with a single multiplayer offer and a 1.8 s countdown, three alternating runs per implementation produced these medians. The same fixture and visual endpoints were used with the former width animation and the current transform animation.

| Metric | Width | Transform |
| --- | ---: | ---: |
| Animation frames observed | 111 | 111 |
| Layouts | 110 | 1 |
| Style recalculations | 110 | 110 |
| Layout time, ms | 15.15 | 0.15 |
| Paint events | 220 | 3 |
| Main-thread paint time, ms | 25.37 | 0.21 |
| Main-thread task time, ms | 118.08 | 61.49 |
| Observed JavaScript heap growth, bytes | 5,724 | 5,748 |

The timer experiment covers renderer main-thread counters and JavaScript heap growth for an isolated interface. The wider gameplay comparison in the preceding section includes GPU and process memory observations. Build `ec53a056d9` preserved all 1,123 world files and core binary byte for byte. Across the cumulative phase since `311a09f`, the runtime scope has seven fewer JavaScript files, 119,241 fewer bytes and 25,100 fewer syntax tokens. The app bundle is 195,872 bytes smaller raw and 65,163 bytes smaller at gzip level 9.

Chrome checks exercised all 19 computed palette values in each of four themes, nested theme overrides, keyboard entry and horizontal overflow at seven viewport sizes from 320 × 568 to 1280 × 720. Targeted baseline comparisons covered the start picker, Garage, nitro, game overlays, HUD clock, update wall and WebGL recovery. Mouse and touch tests exercised radial menu selection, back and close at three viewport sizes, including both phone orientations.

The full JavaScript runner with Chrome, the production build and the asset compiler check passed. The dependency audit scanned 571 modules with zero cycles and violations. Python ran 88 cases with one optional osmium skip. The two-player local relay test passed the waiting notice, offer visibility, acceptance and payment, timeout and departure cases. The relay simulator logged a CORS warning for its unimplemented cloud-save route. Fresh desktop and landscape-mobile sessions passed identity dialog hit testing, privacy navigation and focus. Mobile portrait still displays the game's orientation prompt.

The follow-on asset migration records per-family source and compiled data changes, geometry equivalence and the newer production size comparison. [Small asset inventory](SMALL-ASSET-INVENTORY.md)

## Follow-on profile, traffic geometry and fare consolidation

The facade, fence and delivery parcel callers use the existing binary lookup of frozen compiled definitions. That removes three scans and 149 source bytes. The facade and fence profile fixtures and street collectible and mission suites passed. The compiler reported the same 256 definitions and catalog digest.

The traffic part emitter now handles both fixed and translated geometry for bus seating and passengers, the Ape loudspeaker, and horse-drawn vehicles. The shared implementation removes a function, eight lines and 139 JavaScript bytes. Geometry buffers and existing traffic snapshots matched, and all 21 traffic presets and 490 player rigs passed.

Taxi, urgent and night fares share their price formula with delivery, Wanderer and Festino jobs, using the existing rates. Tip rounding is shared at the same calculation boundary. The mission changes saved 126 JavaScript bytes. The old and current arithmetic matched in 120,000 comparisons. Mission engine and gameplay data checks passed.

Street crossings and prop placement use the same ordered road junction extraction. The manifest sweep checked 1,122 tiles, 15,358 junctions and 971 side-street crossings against the previous buffers and ordering. The full prop comparison matched 10,217 instances across 11 tiles.

The full tile event passes the prepared junctions to the prop job when both consume the same road array. The streamed job releases the handoff once generation takes ownership. Standalone generation and consumers with different road arrays calculate their own junctions. Chrome confirmed reuse in four live prop jobs near Quattro Canti and three near Mondello in touch mode. Across the 886 eligible paved tiles, this avoids a second pass over 18,490 drivable road records and 103,001 point visits when both consumers run at full detail.

Relative to `fe5306f`, the integrated source saves 60 runtime JavaScript bytes and adds 17 lines. Build `cc75bf6f61` is 361 app bytes smaller raw and 323 bytes larger at gzip level 9. The operation counts measure duplicated work avoided. This cycle has no paired browser timings for CPU, GPU or memory.

The production file comparison matched all 1,123 world files and the core binary by SHA-256, as well as the hashes of all 51 compiled landmark definitions. The dependency audit found zero violations or cycles across 572 modules. The Python suite passed 87 cases with one optional skip.

## Resource loading investigation

The existing esbuild split option emitted 40 JavaScript files in a separate build. The static dependency closure contained 25 files, totaling 4,266,857 bytes raw and 1,386,322 bytes at gzip level 6. Multiplayer and Hit mission code appear outside that closure. The game awaits the multiplayer import during startup when enabled, so the static closure undercounts startup requests. Officina is still statically reachable through the Garage scene. These figures describe output dependencies. Startup timing and first-use latency require browser measurements.

The follow-up split build loads the binary boot data before evaluating the game entry. Its chunks share the entry directory so existing asset and worker URLs resolve at the same depth. Officina is imported under the existing Garage transition. Seven job modules are scheduled in the first idle period after the title is revealed, with a gameplay fallback and immediate requests for diagnostic links. Recorded effects use the existing single-flight cache and start on first use, removing 17 requests for 166,803 asset bytes from the menu gesture.

Chrome observed zero Officina requests on the title screen, one on the first opening and no additional request when proceeding to the Garage. The standard build emitted version `a2af937598` at 5,407.8 KiB raw and 1,828.8 KiB gzip. The opt-in split build emitted 44 application files at 5,378.5 KiB raw and 1,827.0 KiB summed per-file gzip. The build tool uses gzip levels 9 and 6 respectively. The default stays on the standard bundle pending network and loading comparisons.

The Officina chunk was 23,662 bytes raw. Both production outputs match the pre-change baseline for the core binary and all 1,123 world files by relative path and bytes. A desktop Chrome sample with the relay disabled and an empty cache reached loading-screen removal in 12.70 s for the standard build and 13.65 s for the split build. The respective wire totals at readiness were 5,384,058 bytes across 58 requests and 5,408,744 bytes across 97 requests. With a warmed HTTP cache, the samples were 7.44 s and 8.94 s with 33,731 and 112,152 wire bytes respectively. These are single runs on a shared test host with the integration suite in progress.

Under emulated Slow 4G and 4× CPU throttling, the cold phone profile reached readiness in 50.82 s for the standard build and 46.80 s for split. First contentful paint measured 1.12 s and 2.20 s respectively. The standard build transferred 5,513,969 bytes in 60 requests up to readiness, and split transferred 5,424,577 bytes in 90 requests. Post-load JS heap snapshots were 76.2 and 92.9 MB and include garbage collection timing variance. With a warmed HTTP cache, readiness took 38.96 s and 35.28 s, with approximately 34 kB delivered for both. Both builds reported zero browser errors and zero missing resources in the sampled loads.

Across 1,200 simulated streaming frames, the tile scheduler preserved fetch order, visibility and LOD selections. Distance evaluations fell from 310,573 to 126,881 and frustum checks from 182,439 to 61,814. Chrome compared CPU and worker terrain over 51 tiles and 202,776 lattice vertices with byte-identical attributes. The vehicle template cache now releases unpinned entries as soon as its final references drop under cache pressure. Targeted coverage includes 490 player rigs, shared-template ownership and Garage transfer.

Follow-up standard version `6af2d64558` and split entry `app.ILYPTNG2.js` preserve direct links to Garage and Welcome. A Chrome interception held the delivery chunk while opening Missioni, then released it and observed all 22 delivery rows appear. The transition and mission-list fixtures cover preparation order, navigation away before completion, focus and scroll retention.

Binary tile decoders now share one pending animation-frame callback and its timeout across concurrent responses. When either resumes the decoders, both handles are cleared. A deterministic test forced two decoders through five shared rounds, exercised both wake-up paths and confirmed the existing hurry mode can decode without scheduling a wait.

## Menu-first startup

The opt-in production probe uses `node tools/build/build.mjs --menu-first --split`. It keeps the existing game entry and binary loader behind a runtime action. Critical binary preloads stay inert until that action and then start alongside the game import. Diagnostic and direct gameplay links retain their usual boot route. The menu uses the runtime's original logo, controls and localized labels. HTML still contains the shared game styles. Settings opens a separate chunk and applies saved preferences locally. Its All settings action reaches the existing runtime controls for live audio, time, network and cloud features. Garage, multiplayer and missions still use the existing game runtime.

The shared settings descriptors and storage validation can now run without the radio client. The live station records retain all 65 tracks in their original order. Garage vehicle art shares the existing canvas texture upload and restoration queue without importing the street terrain core. The compiler emits 12 Garage records in a lightweight module. The full catalog shares those same frozen rows and preserves all 256 definitions and manifest hash `fab54d9056d4`. An isolated Garage scene bundle with Three.js external fell from 196,539 to 36,034 bytes gzip. The independent Garage screen still needs a renderer handoff with the street runtime.

In local Chrome without throttling, the menu accepted keyboard input after 520 ms at 1280 × 720, 165 ms at 844 × 390, and 350 ms at 390 × 844. Before input, Chrome made 8–9 requests for 111–112 kB on the wire, with zero requests for app chunks, world tiles, core data, workers, loading tips or audio. Enter on the Drive button then loaded the runtime and reached Welcome at all three viewport sizes. The startup script was 25,064 bytes raw. These smoke samples measure menu readiness and the Drive handoff. Full drive-to-play latency needs a separate comparison.

Paired menu-ready samples used the same Chrome instance, a fresh context per build and a local gzip server. The standard path included dismissing its title screen. Each pair is one observation with other integration tests running on the host. The phone preset used Slow 4G, touch, device pixel ratio 3 and 4× CPU throttling.

| Profile and HTTP cache | Standard time and wire bytes | Menu-first time and wire bytes |
| --- | ---: | ---: |
| Desktop cold | 20.813 s / 5,391,586 B | 0.207 s / 105,349 B |
| Desktop warm | 10.013 s / 33,731 B | 0.171 s / 33,577 B |
| Phone cold | 72.931 s / 5,391,586 B | 5.268 s / 105,349 B |
| Phone warm | 77.119 s / 181,533 B | 4.249 s / 33,577 B |

In the integrated build, Chrome fetched the Options chunk only when selected. The first opening transferred 22,396 bytes in total, with zero requests for the street runtime or its data. Changing language and units survived returning to the menu and entering Welcome. The binary core was requested once after Drive, confirming that the loader reused the activated preload.

A second desktop comparison on the integrated builds measured 21.192 s and 5,391,217 wire bytes for the cold standard menu and 0.377 s and 105,791 wire bytes for Menu First. The corresponding warm samples were 12.005 s and 0.254 s. These measurements end when the menu can accept input. The first paint in the standard build can show a loading screen earlier.

Git object sizes for tracked JavaScript under `src/`, including generated catalogs, total 323 files and 7,891,237 bytes at `44d168b`. The previously published revision `1c8d961` had 320 files and 7,880,041 bytes. The consolidation reference `311a09f` had 326 files and 7,942,868 bytes under the same counting method. The menu-first increment increases the source total while reducing the bytes fetched before menu interaction.

A cold desktop interaction trace followed Drive, Welcome and the map pin at Quattro Canti. The build initially retained a 25-second street-readiness fallback even when Welcome rendered the Garage. Waiting for the first successful Garage render reduced Drive-to-Welcome from 29.49 s to 6.68 s in successive runs. Time from navigation to the first playable frame was 32.33 s for the standard build, 46.22 s for Menu First before the fix and 24.31 s after it. The respective Drive-to-play intervals were 12.83 s, 45.89 s and 23.78 s. These single cold runs were taken on a shared test host. The menu-first configuration remains opt-in while the mode-to-play interval is improved.

A separate Chrome test checked direct Garage and Welcome links with a default-framebuffer probe. The loading cover began to leave 494 ms and 212 ms after the first respective draw. Both links fetched the Officina chunk once.

A desktop spawn trace sampled the direct picker at Quattro Canti, Mondello and Palazzo dei Normanni. The selected tile reached full detail in 6.0–6.3 s and the cover released in 13.7–14.0 s. The complete actor-centered 150 m guard, including adjacent tiles, often became ready after cover release. In a separate Quattro Canti run, nearby building physics, raised masks, low streets and full terrain were ready at 14.69 s. The cover released at 15.53 s and full detail in that radius finished at 23.06 s. These traces support measuring essential collision readiness separately from the decorative completion gate.

The direct picker now requests the selected tile during the cover animation using the existing streaming queue and parsed cache. Chrome observed the Quattro Canti request start 3 ms after the click, compared with 765 ms in the baseline. Mondello and Palazzo dei Normanni started at 1 ms. The candidate fetched each selected tile once, including a Quattro Canti run with the response held for three seconds so teleport had to claim an in-flight request. The test preserved snapped spawn positions, exit and re-entry interactions, and normal neighbor acquisition. The sampling did not establish a faster end-to-end start.

## Facade bands, wheel construction and timed missions

Fifteen baked tiles matched position, normals, colors, UVs, layer indices, materials and solid boundaries for 1,074,912 facade triangles. The fixed scratch buffers reduced endpoint shade evaluations from 314,146 to 199,676. Five alternating Node samples yielded medians of 1,790 and 2,023 ms, with overlapping ranges. These runs show a reduction in shade evaluations and leave the latency effect uncertain.

Shared radial spoke and two-wheel ring construction removed 46 lines and 1,475 bytes. The differential matched 33 parametric wheel configurations and 11 two-wheel rigs, including geometry bytes, transforms, random draws and disposal order.

Hit and Quiet share timed mission lifecycle logic in the mission engine. Their controllers lost 2,536 bytes and the combined source change saved 939 bytes and 16 lines. Seeded runs matched HUD messages, results, phases, payouts and event endings.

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

## Startup Finalization & Menu First Default (`85ffdc9` → default Menu First)

Menu First with ES module splitting and critical/lazy CSS splitting is now the sole default production architecture for `DATA_MODE=bin` in [build.mjs](../../tools/build/build.mjs).

### Architectural changes

1. **Stability & Cancellation**: Added per-tile `AbortController`, `pagehide`/`beforeunload` fetch abort, stale prefetch cancellation, decode-loop abort checks in [loader.js](../../tools/build/runtime/loader.js), deferred `missions.preloadJobs()`, and isolated browser pages in [runtime-startmap.mjs](../../tools/tests/runtime-startmap.mjs). Zero premature world-tile requests occur before spot selection.
2. **Decoupled Welcome & 2D Start Map**: [startup-drive.js](../../src/ui/startup-drive.js) serves Welcome and the 2D Start Map with zero Three.js, WebGL, `core.bin`, Garage 3D build, or world tile downloads before selection. Entering Welcome non-invasively prefetches `world/manifest`, `assets/ui/startmap.json`, and `startmap.js`; selecting a spot immediately prefetches the destination guard tile(s) into `sharedResources` and hands off via `window.__pdPendingStart` (skipping the flyover and double checkerboard transition).
3. **Gameplay Spawn & Worker Priorities**: Added priority-ordered worker queues in [work-pool.js](../../src/work-pool.js) (guard terrain priority `0`, atlas slices priority `20`), direct full-detail `buildFull()` + zero-spin `earlyDriveGate` in [world.js](../../src/world.js) so guard terrain, streets, physics, and prop colliders complete before full buildings/trees/atlas resume, `<link rel="modulepreload">` for static app chunks, lazy SUCA/tape canvas textures, and eliminated spawn `getImageData` stalls in `minimap.js` and `core.js`.
4. **Shared Resource Manager & Catalog/CSS Splitting**: Added [resource-manager.js](../../src/resource-manager.js) (`createBoundedCache`, `createResourceManager`, `createScreenGate`, `sharedResources`) for deduplicated fetches, bounded shared caches, screen-change cancellation, and lazy CSS injection. Split compiled catalogs into `compiled-garage.js`, `compiled-street.js`, and lazy `compiled-landmarks.js` (~569 KB kept inside `landmarks-city.js`), and split CSS into **81.1 KB** critical inline plus lazy `garage` (11.5 KB), `runtime` (49.7 KB), and `online` (10.4 KB) sheets.
5. **GPU Resource Reclamation**: Added ref-counted landmark material/texture disposal via `releaseCanvas()` in [texture-engine.js](../../src/texture-engine.js), [lmc-kit.js](../../src/lmc-kit.js), and [landmarks.js](../../src/landmarks.js), and wired `hooks.occ?.drop(t)` into `world.js` `release(t)`.
6. **Code Consolidation & Template Migration**: Consolidated shared UI helpers into [menu.js](../../src/ui/menu.js) and migrated all 23 remaining JSON-compatible fixed asset templates into `assets/definitions/` (262 compiled definitions total; 0 remaining compatible fixed templates).

### Paired Benchmark Results (10 Alternating Rounds per Suite)

All measurements ran on Windows (headless Chrome, 1280 × 720, DPR 1, `--fixres`, `p2p=off`, local gzip server, HTTP cache disabled, fresh Chrome process per run, alternating arm order) comparing untouched `85ffdc9` Standard (`85ffdc9-std`), untouched `85ffdc9` Menu First (`85ffdc9-mf`), and the finalized Menu First candidate (`cand-mf`).

#### Suite 1 — Quattro Canti (`Menu → Guida → Welcome → Mappa → Quattro Canti → Playable`, 10 paired 3-way rounds)

| Metric (median of 10 rounds) | `85ffdc9-std` | `85ffdc9-mf` | `cand-mf` | Delta vs `std` / `mf` |
| --- | ---: | ---: | ---: | ---: |
| Menu interactive | 14,363.9 ms | 268.4 ms | 808.1 ms (182–358 ms clean) | −94.4% / — |
| Guida → Welcome | 2,063.9 ms | 4,917.5 ms | **135.8 ms** | **−93.4% / −97.2%** |
| Welcome → Start Map | 1,733.0 ms | 1,987.5 ms | **128.0 ms** | **−92.6% / −93.6%** |
| Select → First playable frame | 6,899.2 ms | 8,419.1 ms | 9,767.6 ms | +41.6% / +16.0% |
| **Total active path (Menu → Play)** | **25,698.3 ms** | **16,036.5 ms** | **11,038.4 ms** | **−57.0% / −31.2%** |
| Menu wire bytes | 5,498.4 KB | 114.0 KB | **102.7 KB** | **−98.1% / −9.9%** |
| Playable wire bytes | 6,854.3 KB | 6,902.6 KB | **4,773.1 KB** | **−30.4% / −30.8%** |
| Chrome private RAM at Menu | 1,608.2 MB | 273.2 MB | **283.3 MB** | **−82.4%** / +3.7% |
| Chrome private RAM at Play | 1,937.0 MB | 1,966.1 MB | **1,561.5 MB** | **−19.4% / −20.6%** |
| Console / page errors (10 runs) | 34/run | 33/run | **0** | **−100%** |

#### Suite 2 — Mondello (`Menu → Guida → Welcome → Mappa → Mondello → Playable`, 10 paired rounds)

| Metric (median of 10 pairs) | `85ffdc9-mf` | `cand-mf` | Delta |
| --- | ---: | ---: | ---: |
| Menu interactive | 400.4 ms | **357.6 ms** | −10.7% |
| Guida → Welcome | 5,680.3 ms | **134.2 ms** | **−97.6%** |
| Welcome → Start Map | 2,034.2 ms | **184.7 ms** | **−90.9%** |
| Select → First playable frame | 5,380.2 ms | 7,292.9 ms (3.48–4.22 s non-contended) | +35.6% |
| **Total active path (Menu → Play)** | **13,819.1 ms** | **8,126.8 ms** | **−41.2%** |
| Chrome private RAM at Play | 1,755.1 MB | **1,522.5 MB** | **−13.3% (−232.6 MB)** |
| Console / page errors | 35/run | **0** | **−100%** |

#### Suite 3 — Garage (`Menu → Garage`, 10 paired 3-way rounds)

| Metric (median of 10 rounds) | `85ffdc9-std` | `85ffdc9-mf` | `cand-mf` | Delta vs `std` / `mf` |
| --- | ---: | ---: | ---: | ---: |
| Menu interactive | 11,453.0 ms | 194.0 ms | **188.8 ms** | **−98.4% / −2.7%** |
| Menu → Garage ready | 2,266.9 ms | 2,603.3 ms | **2,581.0 ms** | +13.9% / **−0.9%** |
| Wire bytes through Garage | 5,541.8 KB | 605.8 KB | **598.4 KB** | **−89.2% / −1.2%** |
| `core.bin` / World tiles fetched | 1 / 35 | 0 / 0 | **0 / 0** | **−100%** |
| Chrome private RAM | 1,661.9 MB | 458.1 MB | **449.0 MB** | **−73.0% / −2.0%** |
| JS heap | 87.8 MB | 10.5 MB | **10.5 MB** | **−88.0%** / 0% |
| Live GL buffers / textures | 1,684 / 108 | 219 / 26 | **219 / 26** | **−87.0% / −75.9%** |
| Main-thread script CPU | 10,138.8 ms | 404.1 ms | **395.9 ms** | **−96.1% / −2.0%** |
| Garage frame P95 | 16.9 ms | 17.0 ms | **16.9 ms** | 0% / −0.6% |

#### Deep Gameplay Telemetry (3 paired 3-way Quattro Canti rounds)

| Metric (median) | `85ffdc9-std` | `85ffdc9-mf` | `cand-mf` | Delta vs `mf` |
| --- | ---: | ---: | ---: | ---: |
| Welcome / Start Map wire bytes | 5,542 / 5,829 KB | 3,258 / 3,885 KB | **458 / 528 KB** | **−85.9% / −86.4%** |
| Start Map Chrome private RAM | 1,825.9 MB | 913.4 MB | **465.3 MB** | **−49.1%** |
| JS heap at settled gameplay | 111.9 MB | 116.7 MB | **90.0 MB** | **−22.9%** |
| Cumulative WebGL `bufferData` uploads | 120.2 MB | 124.0 MB | **59.6 MB** | **−51.9%** |
| Live GL buffers / textures | 3,084 / 213 | 3,068 / 212 | **1,919 / 91** | **−37.5% / −57.1%** |
| Long task duration (>50 ms) | 10,680 ms | 9,087 ms | **6,460 ms** | **−28.9%** |
| Main-thread script / task CPU | 19,739 / 23,967 ms | 19,649 / 22,562 ms | **10,077 / 11,951 ms** | **−48.7% / −47.0%** |

### Soak & Leak Audit

- **6 repeated standalone Garage open/close cycles**: `nodes=+0`, `listeners=+0`, `glBufs=+0`, `glTexs=+0`, `heap=+0.2 MB`, `privMB: 455.7 → 455.7 MB` (cycle 1 close vs cycle 6 close).
- **4-zone city travel (`Quattro Canti → Via Libertà → Mondello → Foro Italico → Quattro Canti`)**: GPU textures drop from `139 → 89 → 87` when leaving Centro for Mondello (vs monotonic leak to `296` prior to ref-counted disposal), private RAM drops `1,639.8 → 1,410.4 MB` at Mondello, DOM nodes `2,435 → 2,442`, listeners `320 → 321`.
- **3 return-to-menu & re-entry cycles (`pd-quit-to-title`)**: completely flat across cycles 1 → 3 (`nodes: 3,009 → 3,009 → 3,009`, `listeners: 326 → 326 → 326`, `tex: 198 → 199 → 193`, `privMB: 1,843.7 → 1,902.0 → 1,888.6 MB`), zero console or page errors.

### Source, Asset, Bundle, and Wire-Byte Breakdown (`85ffdc9` vs default Menu First)

| Category | `85ffdc9` | Final default Menu First | Change / Notes |
| --- | ---: | ---: | --- |
| Manual runtime JS (`src/**/*.js`, excl. compiled) | 320 files / 6,788.3 KB | 323 files / 6,839.1 KB | +50.8 KB (`startup-drive.js`, `resource-manager.js`, schema validators, abort/disposal lifecycle) |
| Generated compiled catalogs (`src/engine/assets/compiled*.js`) | 2 files / 1,112.7 KB | 4 files / 1,130.7 KB | +18.0 KB (23 migrated templates; split into garage, street, lazy landmarks ~569 KB) |
| Authored definition JSON (`assets/definitions/**/*.json`) | 66 files / 1,491.9 KB | 70 files / 1,523.9 KB | +32.0 KB (262 compiled definitions total; loose `assets/commerce/market-stalls.json` removed) |
| Authored CSS (`src/**/*.css`) | 12 files / 199.4 KB | 12 files / 199.4 KB | Split at build into 81.1 KB critical inline + 71.6 KB lazy (`garage`, `runtime`, `online`) |
| Emitted JS bundle(s) total (`dist/js/`) | 1 file: 5,410.7 KB raw / 1,834.7 KB gz | 69 chunks: 5,418.7 KB raw / 1,847.8 KB gz | Only required chunks download per screen |
| Downloaded wire bytes: Menu | 5,498.4 KB | **102.7 KB** | **−98.1%** |
| Downloaded wire bytes: Start Map | 5,829.0 KB | **528.2 KB** | **−90.9%** |
| Downloaded wire bytes: Garage | 5,541.8 KB | **598.4 KB** | **−89.2%** |
| Downloaded wire bytes: Playable (Quattro Canti) | 6,854.3 KB | **4,773.1 KB** | **−30.4%** |

Core binary SHA-256 remains `8eb33aa227cd436d6244c3871341596ca582578959b92d23b166746cbb348c91` with all `1,123` world files preserved.

## UI integration comparison (intermediate)

Compared `da67886` and the candidate through `50dcef8` using the same baseline `runtime-menu-first-flow.mjs` script, local server, machine, headless Chrome and desktop 1280×720. The ordering was baseline/candidate then candidate/baseline. Values below are milliseconds, not a statistically sufficient performance acceptance test; OS and GPU caches are uncontrolled. The same script also passed its emulated 844×390 mobile route for both builds.

| Run | Menu | Welcome | Map | Quattro Canti selection to playable | Garage | Mondello selection to playable |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline 1 | 222 | 173 | 540 | 7,748 | 1,845 | 4,292 |
| Candidate 1 | 204 | 241 | 663 | 7,718 | 1,954 | 3,418 |
| Candidate 2 | 203 | 191 | 538 | 8,597 | 1,890 | 3,491 |
| Baseline 2 | 228 | 255 | 557 | 11,886 | 2,589 | 5,721 |

The production build reported 5,427.7 KB raw and 1,850.6 KB summed per-file gzip for the baseline, versus 5,427.7 KB raw and 1,851.4 KB gzip for the candidate, each with 68 chunks. Critical CSS was 85.8 KB in both; lazy runtime CSS was 49.7 → 49.9 KB and online CSS 10.4 → 10.5 KB. The startup flow confirmed no core binary, world tiles or runtime CSS before selection. More repeated runs and the separate HUD/CPU/memory measurements remain necessary before concluding performance parity.

### HUD trace (intermediate worktree snapshot)

The `hudlayers.mjs` probe ran in headless Chrome with the same emulated 680×277 touch viewport, DPR 3, CPU throttling 1× and 3-second samples on the same host, in baseline/candidate/candidate/baseline order. Baseline is the `da67886` build; the candidate is an isolated build from a worktree containing changes subsequently committed as `569c8d1`, `0c25834`, `483a2f1` and `465124c`. It was not built from a single clean commit and is not final-revision evidence. The first pair used the older mission wait; the second waited for the mission card to become visible. Both arms within each pair used the same wait. Compare counts per frame within a pair; these short samples do not establish frame-time or memory parity.

| Scenario | Run | Frames | DOM writes/frame | Style elements/frame | Layout/frame | Paint/frame |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Parked | Baseline 1 | 156 | 8.15 | 3.24 | 0.01 | 0.02 |
| Parked | Candidate 1 | 175 | 0 | 0.99 | 0 | 0.01 |
| Mission | Baseline 1 | 179 | 8.34 | 3.35 | 0.03 | 0.06 |
| Mission | Candidate 1 | 182 | 1.21 | 2.45 | 0.02 | 0.07 |
| Parked | Candidate 2 | 173 | 0 | 1.00 | 0 | 0.01 |
| Parked | Baseline 2 | 179 | 6.96 | 3.00 | 0 | 0.01 |
| Mission | Candidate 2 | 180 | 0.63 | 1.16 | 0.02 | 0.04 |
| Mission | Baseline 2 | 180 | 8.22 | 3.21 | 0.02 | 0.04 |

In the first baseline trace, repeated `hidden` writes on action buttons and the wheelie hint account for 1,251 of 1,272 parked-scene mutations; the candidate avoids those writes. Scene activity and animation timing still differ, so the results do not prove an overall repaint reduction. No page errors were recorded. The trace tool now uses the shared platform-specific Chrome launcher and requires a visible mission card instead of silently continuing after a missing debug state.

### Memory and driving samples (intermediate worktree snapshot)

Using the same baseline and candidate builds identified above, desktop Chrome at 1280×720 and DPR 2, graphics high, offline, after loading Quattro Canti. Memory samples use a fresh Chrome process for each arm, a 10-second settle and forced GC. The two pairs ran baseline/candidate then candidate/baseline. Windows private bytes are the largest renderer and GPU processes reported by Chrome, not a per-tab or physical-device footprint. Values are MiB.

| Run | Post-GC JS heap | ArrayBuffers | Heap + buffer peak | Largest renderer private | GPU private |
| --- | ---: | ---: | ---: | ---: | ---: |
| Baseline 1 | 68.8 | 101.9 | 404.5 | 438.8 | 1,219.1 |
| Candidate 1 | 69.9 | 101.6 | 426.8 | 433.7 | 1,224.0 |
| Candidate 2 | 69.5 | 102.2 | 413.7 | 432.1 | 1,209.9 |
| Baseline 2 | 70.1 | 102.5 | 343.0 | 432.4 | 1,208.2 |

A separate `enginebench.mjs drive-solo` sample used eight seconds on the same route, graphics high and no CPU throttling, in the same alternating order. Times below are milliseconds; main is CDP task duration divided by sampled frames. Streaming and cache timing varied between runs, so these two pairs are insufficient to establish a regression threshold or full HUD performance parity.

| Run | Frame gap P95 | Frame gap P99 | Main-thread time/frame |
| --- | ---: | ---: | ---: |
| Baseline 1 | 28.3 | 37.4 | 16.61 |
| Candidate 1 | 30.1 | 43.9 | 13.00 |
| Candidate 2 | 24.8 | 34.1 | 14.35 |
| Baseline 2 | 26.8 | 40.8 | 13.13 |

## Cockpit evidence and gaps

The current cockpit/display implementation and the exact scope of its existing screenshots and tests are recorded in [VEHICLE-INTERIORS.md](VEHICLE-INTERIORS.md). The old whole-scene baseline above is not a cockpit-mode comparison. A recorded three-second Quattro Canti mode sample in `docs/gameplay-piedi/AUDIT.md` reported 56.9 FPS and 279 draw calls while walking and 60 FPS and 192 draw calls in the cabin on build `app.b31f494c7d.js`; the note does not report repeated runs or hardware for that sample. Treat it as a limited historical observation, not a before/after attribution or present-worktree result.

No controlled cockpit-specific CPU/GPU pass time, phone GPU result, long-session resource-retention result, thermal soak, or matched before/after cockpit benchmark is recorded here. The current screenshots and mode checks do not fill those gaps.

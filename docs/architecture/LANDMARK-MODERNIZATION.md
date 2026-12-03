# Landmark modernization

The reference is the published integration at `72811c11c05984675d9902d7679746db2693df08` on `feature/gameplay-e-diagnostica`. A full branch bundle was created and verified before editing, at `data/local/backups/palermo-landmarks-baseline-72811c11.bundle` (SHA-256 `cbafb90cf69e16d48a4560d61dfd12e0d52c8e447dd7fc878601d7045387e570`). A second production build from an isolated Git archive independently reproduced the visual reference. All 71 JavaScript module payloads matched after resolving their content-hashed import names. All 1,407 files under assets, baking, data, world and CSS matched after normalizing text line endings. Commit order is `11410fda` (theatre), `a1afea0f` (fountain and shared world snapshots), and `d02396c1` (church).

## Inventory and selection

The registry comparison covers all 255 city descriptors and 10 central descriptors, including placement order, footprints suppressed, collision lines, passage overrides and tree-clear regions. Its historical identity digest is `aca1e2fb30ec194b8f986efce8240e667ef1b764948a364b911b7fcd47eada4c`.

| Baseline rendering path | Descriptors | Meaning |
|---|---:|---|
| Complete package | 58 | A source definition selects components, geometry and placement |
| Compiled shared generator | 3 | A shared church builder consumes compiled data |
| Partial conversion | 131 | A descriptor uses catalog data and still has a separate rendering path |
| Dedicated rendering | 73 | The renderer still owns the model-specific layout |

The three conversions take package coverage to 61 and dedicated descriptors to 70. Package identity and shared church membership are verified against the live registry. Classification of the remaining 204 baseline descriptors comes from the earlier per-descriptor inventory, which distinguishes the dominant path even when a builder uses shared primitives. None of the twelve baseline candidate renderers loaded a complete PDG or PDP landmark. The night lamp posts exposed by Quattro Canti and Settimo are examples of runtime behavior layered over static geometry. Porta Nuova supplies the central-package contract and Arco di Cutò supplies the precedent for preserving streamed passages and their wall overrides. [All 265 descriptors](landmark-modernization/registry-coverage.json)

The Teatro and Pretoria ranked among the four most expensive builders. San Cataldo offered an independently documented correction visible at street and skyline distances within a small, well-defined footprint. Quattro Canti remains the most expensive baseline candidate. Its four distinct fronts, lamp anchors and fountain colliders warrant a separate conversion. The cathedral's portico, towers and terrain footprint also merit independent work. The baseline terrain and placement history are described in [the landmark field notes](../faithfulness/landmarks.md).

## Candidate measurements

Fixed terrain, one first build and six complete rebuilds per candidate. The medians below use the mean of the two middle observations. Generation includes layout. Painting covers the JavaScript drawing commands only. Assembly includes batching and welding. Insertion measures the scene graph operation. Times are milliseconds. Attribute and memory counts, materials, textures and individual samples are available in the [measurement ledger](landmark-modernization/candidate-baseline.json).

| Baseline candidate | Constructor lines | First build | Rebuild | Geometry | Paint | Assembly | Insert | Batches | Triangles |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Quattro Canti | 251 | 127.1 | 108.4 | 82.5 | 8.7 | 18.4 | 0.005 | 7 | 29316 |
| Fontana Pretoria | 230 | 79.1 | 43.1 | 33.0 | 0.4 | 9.6 | 0.004 | 3 | 23248 |
| Palazzo delle Aquile | 111 | 28.2 | 20.8 | 12.1 | 7.0 | 2.6 | 0.004 | 6 | 6094 |
| Teatro Massimo | 116 | 38.6 | 34.4 | 24.9 | 2.2 | 5.8 | 0.005 | 7 | 13734 |
| Cattedrale | 123 | 37.0 | 32.3 | 24.0 | 3.6 | 4.8 | 0.003 | 13 | 13825 |
| Porta Felice | 15 | 20.3 | 18.1 | 14.7 | 1.0 | 2.6 | 0.003 | 5 | 7292 |
| San Cataldo | 33 | 10.5 | 9.9 | 6.9 | 1.5 | 1.1 | 0.003 | 5 | 2829 |
| Santa Caterina | 173 | 25.1 | 24.9 | 20.1 | 1.2 | 3.4 | 0.004 | 5 | 11201 |
| Palazzo dei Normanni | 68 | 5.1 | 4.7 | 1.4 | 2.3 | 0.8 | 0.003 | 3 | 712 |
| Politeama Garibaldi | 141 | 30.1 | 27.7 | 18.8 | 4.6 | 4.0 | 0.003 | 16 | 12808 |
| La Zisa | 74 | 10.6 | 8.8 | 3.2 | 4.9 | 0.7 | 0.002 | 11 | 1046 |
| Palazzina Cinese | 87 | 6.5 | 5.5 | 3.4 | 0.9 | 1.0 | 0.002 | 15 | 1732 |

Constructor lines refer to the entry function alone. In particular, the Palazzo dei Normanni row measures the central Torre Pisana descriptor, while the rest of the palace also has a city builder. Scene insertion excludes deferred GPU work. The three selected sites have additional real-world streaming measurements below.

A separate route through the published game covered the other nine candidates. Each group visibly left the scene and reappeared with a different object identity. The route completed 14 teleport callbacks, with six naturally cancelled network requests and zero page errors. Quattro Canti took 112 ms to construct on the first arrival and 101 ms on its return. Five central groups initially remained resident during the short circuit. Their return times were recorded only after eviction at Mondello. These are individual visits, and several groups share the same neighborhood load. The candidate ledger records both constructor time and time to scene attachment for every site. [Production route observations](landmark-modernization/candidate-baseline.json)

## Teatro Massimo

The former constructor combined the plan of the stage house, auditorium, roof, monumental stair, portico and bronze sculpture in one function. It drew smooth column shafts and painted dome seams. The package now names the assemblies, repeats the six fluted columns, gives their capitals leaf and volute relief, and models the dome ribs and the lions' manes and muzzles. The dome eave follows the theatre's published 28.73 m diameter. The figure poses, inscription, wings, stair collision and lion pedestals retain their placement. Leaf carving and sculptural anatomy are stylized. The foundation still samples the lowest point of the streamed footprint. New geometry goes through the existing material batches and construction helpers. The inspector releases the material lease for each model it discards.

The theatre's historical account documents the hexastyle portico, dome diameter, bronze scale covering and vase. The photographs show the green patina. Front, oblique, elevated and close views informed the relief and silhouette. The 40 roof ribs and 20 flutes per shaft are modeling choices. All shipped meshes and painted textures are generated by the project. [Teatro Massimo](https://www.teatromassimo.it/chi-siamo/storia/) · [Front elevation photograph](https://commons.wikimedia.org/wiki/File:Main_facade_-_Teatro_Massimo_-_Palermo_-_Italy_2015.JPG) · [Oblique and aerial photographs](https://www.palazzosovrana.it/en/about-teatro-massimo.html) · [Close portico photograph](https://www.idealista.it/news/vacanze/mete-turistiche/2025/11/12/285881-a-palermo-c-e-ancora-la-firma-di-ernesto-basile-scopri-le-sue-opere)

The historical locks on the wing masonry, inscription, material order and site metadata remain in force. A separate revision fixture covers the intentional geometry changes. Targeted tests check the emitted dome diameter, 24 stair levels, shared material lifetime and deterministic reconstruction. Production images include all ten views. The isolated sheet makes changes to the building visible where trees or traffic vary. [Street comparisons](landmark-modernization/teatro.webp) · [Isolated geometry](landmark-modernization/teatro-isolated.webp) · [Camera settings](landmark-modernization/teatro-cameras.json)

## Fontana Pretoria

The art-historical study, preparatory design and photographs distinguish the three oval bowls on the central shaft, four curvilinear fishponds and four river basins. The old model used the same stub for the animal heads and omitted extremities from the reclining figures. The package now gives the three central bowls a mildly oval profile, distinguishes five shapes for the 24 animal waterspouts, and adds hands and feet to the river figures. Exact bowl eccentricities, animal assignments and small-scale anatomy are estimates. The package specifies the marble palette, sculptural profiles, precinct, basins, flights, eight herms and figure placement. The radial construction adapts its skirt and water levels to local terrain. [Study and illustrations, figures 2–11](https://papireto.accademiadipalermo.it/wp-content/uploads/2022/07/Papireto-1-2022-pp-77-85.pdf) · [Comune di Palermo](https://turismo.comune.palermo.it/palermo-welcome-luogo-dettaglio.php?det=17&id=286&tp=68)

The site retains 79 collision segments, all nine inner risers, the alpha-tested iron fence batch, and three draw calls. Inspector group triangle counts sum to the complete model. Source and production captures show the same 26,520 triangles on the actual square. The planar Node benchmark produces 26,464 because the skirt follows the terrain. [Street comparisons](landmark-modernization/pretoria.webp) · [Isolated geometry](landmark-modernization/pretoria-isolated.webp) · [Camera settings](landmark-modernization/pretoria-cameras.json)

## San Cataldo

The custodian's photographs, plan, elevations and section document two principal entrances, a rectangular drum spanning the three raised hemispheres, the glazed openings in both levels and one projecting central apse. The side apses occupy the thickness of the end wall. The former builder put the cupolas on three independent circular drums, repeated two bays on the short elevations and left the east termination flat. The model uses the mapped building `w86870896` to locate the lowest terrain sample and the existing wall perimeter. The height of the raised base, the depth of the blind orders and the amount of the apse visible above the base are estimates against that footprint. The original ground-level rectangle remains the collision boundary. [Custodian's plans, sections and photographs](https://www.santosepolcrosicilia.it/wp-content/uploads/2020/07/scheda-italiano.pdf) · [Italian architectural heritage catalog](https://www.catalogo.beniculturali.it/detail/ArchitecturalOrLandscapeHeritage/1900382093)

The source describes the west and north portals, curved east crown, two shallow orders around the arcade, raised clerestory, grilled dome eyelets and a pierced stone crest. The existing stone painter supplies the lattice and weathering. Linear placement repeats the architectural parts. Extrusion compiles each relief outline once per assembly. The four material batches replace the five used previously. The red silhouette has three distinct crowns at 4 m intervals. The east-view pair records the change to the apse, which is partly obscured from Piazza Bellini. [Street comparisons](landmark-modernization/cataldo.webp) · [Isolated geometry](landmark-modernization/cataldo-isolated.webp) · [East apse](landmark-modernization/cataldo-apse.webp) · [Camera settings](landmark-modernization/cataldo-cameras.json)

## Results in the game and on tile re-entry

The reconstruction column compares the same released landmark re-entering the same world, with six timed Node rebuilds after the first visit per arm. The runner used identical sloped terrain, Three.js, garbage collection settings and simulated painters. Meshes, vertices, triangles and buffer sizes are from the actual production scene. Attribute bytes include the index. The geometry change is visible in the near views. [Measurements and individual runs](landmark-modernization/selected-measurements.json)

| Landmark | Rebuild median, ms | Front isolated draws | Vertices | Triangles | Attribute KiB |
|---|---:|---:|---:|---:|---:|
| Teatro Massimo | 37.80 → 5.11 | 7 → 7 | 20,873 → 27,589 | 13,734 → 24,822 | 977 → 1331 |
| Fontana Pretoria | 43.56 → 2.29 | 3 → 3 | 34,514 → 36,436 | 23,304 → 26,520 | 1620 → 1721 |
| San Cataldo | 13.42 → 5.82 | 5 → 4 | 3,209 → 13,131 | 2,829 → 8,836 | 154 → 616 |

The richer meshes increase geometry storage for every site. A full rebuild after terrain invalidation still pays for that geometry, and the first visit has no cache hit. The measured reduction applies to repeated visits with a valid snapshot. No global FPS gain follows from these figures.

The browser reported, in visit order, 120/47/28 ms to build the original Teatro and 79/10/4 ms for the updated one. Pretoria measured 78/45/63 → 77/2/5 ms. San Cataldo measured 7/13/8 → 26/3/2 ms. The more elaborate church was slower on that first uncached visit. These three-visit sequences complement the repeated fixed-terrain measurements above.

### Production streaming

Three separate teleports from a distant tile per arm used the same car location and fixed front camera, local server, low graphics, 960 × 600, clear midday and the same Intel Iris Xe via ANGLE/D3D11. The first round starts with a fresh browser context. “Returns” is the median of rounds two and three. Frame percentiles aggregate sixty animation intervals per round. Upload is a separate synchronized buffer-upload probe of the model arrays. It excludes texture upload, shader compilation and scene work. Texture storage uses the WebGL allocation at the original resolution, including mipmaps. Traffic is the median for the surrounding world during that approach. Shared materials can be counted at more than one site.

| Landmark | Arm | Rounds | Median to group, s | Returns, s | Buffer upload, ms | Frame p50 / p95 / p99, ms | Texture KiB | Traffic KiB |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Teatro Massimo | before | 3 | 19.03 | 12.11 | 0.50 | 16.8 / 33.5 / 50.0 | 3499 | 801 |
| Teatro Massimo | after | 3 | 12.63 | 13.60 | 0.70 | 31.3 / 33.6 / 132.9 | 3499 | 801 |
| Fontana Pretoria | before | 3 | 11.40 | 10.70 | 0.60 | 16.7 / 16.8 / 17.7 | 427 | 890 |
| Fontana Pretoria | after | 3 | 9.90 | 9.80 | 0.50 | 16.7 / 16.8 / 16.9 | 427 | 890 |
| San Cataldo | before | 3 | 10.22 | 9.43 | 0.10 | 16.7 / 16.9 / 17.1 | 2581 | 890 |
| San Cataldo | after | 3 | 10.50 | 10.19 | 0.20 | 16.7 / 16.9 / 17.0 | 2560 | 890 |

World arrival and frame timing include unrelated tile work, scheduling, GPU load and traffic. Early baseline rounds also encountered host contention. Teatro is the exception worth investigating: the whole-scene p99 increased from 50.0 to 132.9 ms. Five intervals over 50 ms occurred during the first modernized visit and none during its next two visits. The scenes contained approximately 1.46–1.54 million triangles, including the theatre. At Pretoria and San Cataldo the observed median remained 16.7 ms. The raw per-visit frame intervals, counts, synchronized uploads, GL storage and resource release are available separately. [Teatro measurements](landmark-modernization/teatro-browser.json) · [Pretoria measurements](landmark-modernization/pretoria-browser.json) · [San Cataldo measurements](landmark-modernization/cataldo-browser.json)

To investigate the theatre result, both meshes were drawn alternately in the same warmed WebGL context, using the same materials, at the approved near and far cameras. Across 512 measured renders the median isolated GPU time went from 0.5061 to 0.5518 ms nearby and from 0.1440 to 0.1625 ms at distance. The corresponding median paired differences were +0.0392 and +0.0156 ms. These measurements establish a modest cost for the additional relief. The cause of the two consecutive 133 ms whole-scene intervals remains undetermined. [Paired GPU measurements and samples](landmark-modernization/teatro-render-comparison.json)

## Resource ownership and baking

The regular builder remains the source of the model on the first visit and after changes in sampled terrain. For builds lasting at least 8 ms, the existing bounded-cache utility can hold lossless PDG snapshots of the material batches. A world owns at most three entries of at most 2.5 MiB each. Each entry expires after five minutes idle. World teardown cancels the timers and removes all entries. A hit checks footprint coordinates and every terrain height read by the original build. The decoder receives a private copy of each buffer. The tile owns the resulting geometry and acquires its material from the existing reference-counted registry. Partial restoration releases acquired resources and falls back to the constructor. An inspector rendering only one group bypasses the world cache.

The local bake experiment compared twenty post-warmup samples on flat terrain and verified all vertex attributes, indices and material group ranges. A production PDP would also need a placement strategy for the world-space texture coordinates, terrain-dependent ambient shading and fountain skirt. No whole-landmark network package or lossy geometry is shipped.

| Landmark | PDP bytes | Brotli PDP | Brotli declaration | PDG decode p50 / p95, ms | Brotli inflate p50 / p95, ms |
|---|---:|---:|---:|---:|---:|
| Teatro Massimo | 1,364,108 | 222,574 | 3,629 | 1.03 / 5.40 | 10.13 / 21.76 |
| Fontana Pretoria | 1,757,596 | 310,391 | 3,592 | 1.08 / 2.06 | 9.33 / 15.82 |
| San Cataldo | 631,512 | 86,209 | 1,713 | 0.58 / 0.88 | 4.49 / 8.44 |

## Authored code and data

The three removed entry functions total 379 physical lines. Some fountain algorithms survive in the specialized radial renderer, currently used by one package. Counting that renderer and shared runtime changes yields **10,958 fewer authored JavaScript bytes, 13 more physical lines and 31 more JavaScript source lines**. The declarations add 73,813 bytes, validators add 11,322 bytes and generated catalogs add 52,192 bytes. Offline experiments introduced no shipped binaries or new tracked geometry generators. The ledger gives the scope, normalized units and per-file changes. [Source accounting](landmark-modernization/source-accounting.json)

The complete distributions both contain 1,516 files. Total size increased from 57,027,334 to 57,071,690 bytes. The 71 JavaScript files increased from 5,975,166 to 6,019,522 bytes, or from 2,047,906 to 2,057,237 bytes when each file is gzip-compressed. These figures include lazy chunks and tools delivered by the production build. They measure deployment size independently of first-page transfer.

### Texture compression and distance detail

The existing libktx 4.4.2 encoder was run separately on three exact native Canvas2D painter outputs. Both profiles include full sRGB mip chains. ETC1S uses quality 192. UASTC uses RDO 1 and Zstd 18. Region error is visible RGB RMSE on an 8-bit scale after RGBA32 transcoding. The rail is alpha-tested at 0.45 in the game. [Inputs, settings and measured errors](landmark-modernization/selected-measurements.json)

| Painted element | Raw pixels, bytes | ETC1S bytes | UASTC bytes | Detail check, ETC1S / UASTC |
|---|---:|---:|---:|---|
| Teatro inscription | 262,144 | 10,634 | 23,229 | Lettering region RMSE 5.26 / 1.66 |
| Pretoria fence | 65,536 | 2,969 | 1,626 | 104 / 72 pixels cross the alpha cutoff |
| San Cataldo tracery | 655,360 | 27,981 | 75,372 | Lattice region RMSE 7.91 / 2.37 |

These textures remain generated on demand. They add zero standalone requests, use the existing material ownership and repaint on context recovery. Shipping the tested alternatives would introduce transfer and alter the inscription, fence coverage or fine lattice. The near models retain all silhouette and sculptural detail. The streamer continues to keep landmarks through its tile detail changes. This phase did not establish a distance threshold or a frame-time benefit for separate landmark LODs, so none were deployed.

## Verification and reproduction

The source and production checks covered ten matched views per site. An extra east view of San Cataldo captures the apse. In the 18 measured visits the selected tile meshes were released exactly once, active material leases survived other releases, and no disposed geometry or material was reused. The two production builds used for the earlier Teatro and Pretoria photographs and the final build produced identical geometry digests for the corresponding sites. The browser data includes the actual camera, warm returns and transfer for the surrounding tiles. GPU texture memory uses allocated dimensions because the Canvas source shrinks to 1 × 1 after upload. The CPU geometry figures cover attribute and index storage. Transient allocations, JavaScript object headers, driver overhead and render targets are outside that estimate.

From the repository root, `node --expose-gc tools/perf/landmark-rebuild.mjs . "Teatro Massimo"` measures the first construction and six returns. Supply a directory extracted from the reference commit in place of the dot to run the same harness against the original. Each model gets the same sloped terrain, layout, material lease release and independent geometry destruction. The 64-line, 2,974-byte benchmark is offline QA tooling. It is excluded from game code and build sizing. [Rebuild benchmark](../../tools/perf/landmark-rebuild.mjs)

The final checks passed for the asset compiler, architecture boundaries (368 runtime modules), complete ordered registry, footprints, parametric construction, architectural components, selected models, package fingerprints, 146 geographic descriptors, 34 urban sites and 47 palace/church/monument sites. Both terrain cases passed where supported. Collision geometry, world collision integration, cache ownership/expiry and the full asset-baking suite passed. Python discovered 88 tests with one skip in this environment. One historical gate texture check now compares the painter commands for textures its geometry actually acquires. Geometry, placement, material order and the hashes of its five used painters still match the original fixtures.

In the final production game, the two movement solvers intercepted all 528 bidirectional test sweeps. Teatro accounted for 192 across 12 added wall segments and 36 mapped segments, Pretoria for 316 across 79, and San Cataldo for 20 across its five original footprint segments. At each site an actual WebGL context loss and restoration was followed by resumed gameplay camera updates, draw submissions, and matching per-batch vertex and triangle counts. During a separate teleport, page suspension cancelled an in-flight remote tile request. The cancelled callback stayed inactive and resuming restored full detail. [Production lifecycle and collision evidence](landmark-modernization/selected-measurements.json)

The original and final production distributions contain byte-identical copies of all 1,123 world files, the core data binary, the five deployed baking resources and all 275 deployed asset files. The landmark definitions are compiled into the JavaScript graph. Both original integration parents remain reachable through the published reference commit.

The final default build regenerated `dist/` (version `45659d4346`). All 1,516 files matched the isolated production build exercised in Chromium byte for byte. Preservation suites also passed for 490 vehicle rigs, 21 traffic presets, 174 pedestrian variants and 2,910 fallback poses.

The start-map browser test found all 47 distinct locations in source and production. Quattro Canti and Mondello were playable from the picker and the return to menu passed. The first production run timed out waiting for a pin popup while another browser test was running. A standalone rerun against the same distribution passed all cases.

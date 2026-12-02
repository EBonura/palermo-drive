# Vehicle inventory and measurement

## Scope and provenance

Observed on 2026-12-01 at Git HEAD `c918446b5a92f597eb5b7c20fd25f281b15b1fa3`, with a dirty, concurrently edited worktree. This is an observation, not a frozen release. The initial traffic parity test passed before the concurrent traffic edits. The first geometry observations below were made after the player constructor was already dirty and while traffic edits were starting; they are not a complete clean-HEAD baseline. The traffic test's existing pre-extraction fingerprint provides an independent reference. A later inventory run used compiled catalog `513327ba6c0b809df5ba0b78651b6096459711dfc46c65643404f6f6f3a674d5` and these source SHA-256 hashes:

| Source | SHA-256 |
| --- | --- |
| `assets/traffic/models.js` | `834f1c146c986532c1481ba15fa088a7bddebf3f308c9c830b9f38174c740e55` |
| `src/vehicles/vehicle-models.js` | `d11543b320845a54f0c7773be01be2a1a8e74aeb0126b97af5cc1a7dffbc9ed1` |
| `src/vehicles/vehicle-art.js` | `cf702fd0c764e7348a064ad18a2cd69b6a4582b7cff679f7c3b41e3a4f711183` |
| `src/trams.js` | `b6d1f5bd19c11906808bdd0f9a38feffd0a571008eca8908dda243288ed1dc64` |
| `src/engine/assets/compiled.js` | `0de9bc93aaa7339668ec673925e7884acb4329eab93fc3c3e6a09118dced5cb3` |

The JSON authoring files may already differ from `compiled.js`; runtime constructors consume the latter. Regenerate the catalog only after coordinating with the data owner. The first diagnostic run did not guard hashes against concurrent writes, so its traffic source hash is not attributed to those earlier counts. The tool now checks its listed source hashes before and after measurement and aborts if they change; this is not an atomic snapshot of every transitive dependency.

## Construction and identities

| Family | Actual entry point and resources | Observed identities |
| --- | --- | --- |
| Player | `src/vehicles/vehicle-models.js`: `buildVehicleModel`, `buildLocalRig`, `previewPlayerVehicleRig`; rig definitions and shared Ape assembly from `assets/definitions/vehicles/player-rigs.json` and `ape-front.json`, via compiled entries. `vehicle-kit.js`, `vehicle-art.js`, `assets/vehicles/{customization,wheels,paint}.json`, garage catalog and driver are also involved. | Seven garage IDs: `calessino`, `cassone`, `lapa50`, `vespa`, `scooterone`, `motorino`, `tascia`; event ID `sulky`. Eight rig definitions, not seven total. |
| Moving traffic | `assets/traffic/models.js` `buildModels()`, one geometry per model; profile data `traffic-car-bodies`, `public-traffic-bodies`; `traffic-presets` selects models and behavior. `src/traffic.js` creates instanced pools. | 16: `panda`, `punto`, `smart`, `taxi`, `van`, `bus`, `vespa`, `vespaB`, `apePick`, `apeCrate`, `apeFood`, `apeFrutta`, `apeSfincione`, `carrozza`, `carrozzaTour`, `carretto`. |
| Special traffic | `buildPoliceModels()` and `special-traffic-models`; same pool/material path. | Five: `polizia`, `carab`, `apePol`, `monopattino`, `teamBus`. |
| Parked traffic | `buildParkedModels()` and `assets/definitions/props/parked-traffic.json`; `src/props/parked-vehicles.js` and tile batches. | Four: `parked-panda`, `parked-punto`, `parked-smart`, `parked-van`; flat wheel hubs, not the moving geometries. |
| Tram | `src/trams.js`, `tram-vehicle` profile, shared module geometry instanced along routes. | One module geometry, three modules per tram; the test's initialization creates 12 trams / 36 module instances. |

These are model identities, not counts of spawned vehicles. Traffic has 21 driving presets, which are behavior definitions rather than an additional 21 models. The street vehicle takeover path in `src/vehicles/vehicle.js` uses the actual traffic geometry and material with an instance count of one, plus optional extras. The player template cache shares geometry by type and geometry-changing parts; rigs retain independent steering, wheel and animation groups. The local and remote paths differ in paint ownership. Separate geometry includes bus destination panels, police and cart decals, and the standalone `apePick('tarp')`; cart/horse and carriage builders are also reused by other systems. `src/cockpit-display.js` supplies separate cockpit UI and bus cabin resources.

## Measured geometry

Reproduce with `node tools/build/vehicle-inventory.mjs` from the repository root. Node 26.13.0 and installed Three.js r187 were used. This invokes the real constructors in Node with minimal DOM/canvas stubs; it does not render. Each traffic row is one non-indexed geometry, positions divided by three; bytes are the sum of its typed attribute arrays, not GPU memory. Bounds in metres and exact vertices/bytes are emitted by the tool. These numbers exclude instance matrices/colors, decals, signs, textures, shadows, JS objects, duplicated uploads and renderer overhead. Instancing amortizes geometry storage but each visible instance still submits triangles. An object's geometry count is not a measured draw-call count.

The first observed traffic and parked triangle counts, before the observed traffic fingerprint changed:

| Model | Moving triangles | Parked triangles |
| --- | ---: | ---: |
| panda | 540 | 452 |
| punto | 540 | 452 |
| smart | 528 | 440 |
| taxi | 524 | - |
| van | 428 | 340 |
| bus | 756 | - |
| vespa / vespaB | 316 / 316 | - |
| apePick / apeCrate | 336 / 408 | - |
| apeFood / apeFrutta / apeSfincione | 468 / 912 / 492 | - |
| carrozza / carrozzaTour / carretto | 616 / 624 / 1724 | - |

The later hashed snapshot changed panda/punto to 548 moving and 460 parked triangles, and smart to 536 moving and 448 parked; the other rows above were unchanged in that run. Five special model counts in both observed runs: `polizia` 560, `carab` 536, `apePol` 408, `monopattino` 304, `teamBus` 900. `busSignGeometry()` has 6 triangles / 360 attribute bytes; `carrettoDecalGeometry()` has 8 / 768; `apePick('tarp')` has 348 / 41,760. These extras are not included in body counts. The measured tram module has 78 vertices, 26 triangles, 3,432 attribute bytes and local bounds `[-1.212, 0.45, -4.3]` to `[1.212, 3.1, 4.31]`. Its 36 initialized instances are a test setup, not a general visibility count.

Player snapshot, default livery, no upgrades, `rig.meshes` only, with the already modified player constructor. Counts sum geometry per listed mesh and do not include the separately dressed driver sprite. Materials are distinct material objects referenced by those meshes; transparent meshes are not necessarily windows. Bytes sum per-mesh arrays, without accounting for sharing between rigs. The Node canvas stub does not validate texture pixels.

| ID | Meshes | Materials | Transparent meshes | Triangles | Attribute/index bytes | Wheels |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| calessino | 21 | 9 | 2 | 2844 | 247752 | 3 |
| cassone | 14 | 3 | 1 | 2960 | 250224 | 3 |
| lapa50 | 13 | 2 | 1 | 2372 | 199968 | 3 |
| vespa | 12 | 1 | 0 | 1720 | 144480 | 2 |
| scooterone | 13 | 2 | 1 | 1192 | 100272 | 2 |
| motorino | 11 | 1 | 0 | 1280 | 107520 | 2 |
| tascia | 13 | 3 | 1 | 1768 | 148800 | 4 |
| sulky | 21 | 2 | 0 | 2472 | 209520 | 2 |

Inspector totals can differ: it traverses the entire preview tree, including the driver. The captured Tascia preview reported 5,308 vertices / 1,770 triangles versus the Node rig mesh total of 5,304 / 1,768. Customization, liveries, palette mode, scene state and concurrent edits can change counts.

## Glass, interiors and rendering constraints

Traffic body vertices carry RGB `color` and a paint `tint`, not alpha. `makeMaterial()` is an opaque `MeshStandardMaterial` (`transparent=false`, opacity 1, `depthWrite=true`); its shader uses `tint` only to select per-instance paint multiplication. The dark hatch glasshouse is a closed colored hexahedron. Bus, van, Ape and tram use dark colored window pieces/layers in opaque bodies. There is no physically transparent traffic glass in this measured path and dark color alone does not establish visible interiors. The opaque tram material likewise has no alpha. Some open vehicles have visible seats or riders, but that does not imply a modeled enclosed cabin for each body.

Three.js `InstancedMesh` can use a transparent material in principle; instancing itself is not a prohibition. It does not make an opaque fused mesh's glass selectively transparent. A real implementation needs distinct transparent window geometry/material or an explicitly designed alpha/shader path, and actual interior geometry with opaque occluding body faces removed where needed. An extra window batch increases rendering work; sharing transforms and synchronizing counts across moving, parked and takeover paths must be handled. Three.js sorts transparent objects rather than independently sorting each instance or intersecting triangles, so overlapping vehicles and front/back surfaces can blend incorrectly; depth writing, side selection, shadows, culling and transparency overdraw need real-device validation. Do not turn the entire existing body material transparent or claim a transparent interior from a dark overlay. No such implementation or transparent-instancing visual test is included here.

Player `MAT.glass`, `MAT.tint` and `MAT.plastic` are separate transparent materials with `depthWrite=false`; opacity is respectively 0.35, 0.82 and 0.22. Plastic is double-sided and `forceSinglePass`. Opaque plain materials can be palette-packed, but transparent materials are excluded by `plainMat`; window and seat components are authored in rig definitions, and the Tascia preview shows a steering wheel through its tinted window. This does not prove sorting is correct from every viewpoint. A separate first-person cockpit in `vehicle.js` hides the exterior rig/street visual and draws a camera-space cabin; it is not evidence that traffic exterior meshes contain a transparent, continuous interior. It has its own depth and rendering behavior.

## Inspector and visual observations

The Inspector uses the real parked builder and player preview builder, shows bounds, collision circles, composition/anchors, materials and resolved JSON. It renders parked geometry as a regular `Mesh` rather than exercising the actual instanced traffic pool; traffic/public/special/tram definitions are profile summaries, not model previews. The tram summary previously assumed `models` and threw; summaries now distinguish tram, public and special profiles. Player inspection is stock, not a comprehensive tuning or scene/traffic visualizer.

`node tools/build/vehicle-inspector-shots.mjs <existing-output-directory>` captures actual browser Inspector previews. On this Windows host, headless Chrome with ANGLE/D3D11, viewport 1280x720, DPR 1, produced `vehicle-inspector-parked-panda.png` and `vehicle-inspector-player-rig-tascia.png` under `C:\Users\Marco\AppData\Local\Temp\opencode`. The Panda has visibly dark, opaque windows; the Tascia shows cabin detail. These are working-tree snapshots, not before/after pairs or evidence of in-game instanced transparency. Files in the temporary directory are not durable repository artifacts.

## Tests and benchmark gaps

- `traffic-car-bodies.mjs` passed initially against fingerprint `5dc3a960a898205482fb26391d37650bba3b8e6912f0d27019a7a5c2d4e751b6`; after concurrent traffic edits it failed against that same historical fingerprint. Later observed actual fingerprints included `927e4513810bcbe114ee32824280181d2e9121a99120c263d947cb1c8da62e41` and `fab243a8f45094825fd8164b9505d9c586de96bd473b3df440c347f2ca6ac06e`, indicating changing inputs, not a stable comparison. It also covers signs, decals and the cart when the first assertion passes.
- `player-vehicle-rigs.mjs` failed the existing fixture comparison with the already modified `vehicle-models.js`. That test also checks geometry, anchors, animation, tuning, preview parity and ownership; do not overwrite its fixture without reviewing intended behavior and deterministic resource lifetime.
- `tram-vehicle.mjs`, `traffic-presets.mjs`, `garage-catalog.mjs`, `vehicle-contact.mjs` and `runtime-asset-inspector.mjs` passed in the observed runs. The Inspector browser test now selects all three additional vehicle profiles. A passing browser smoke test is not a visual regression or performance test.
- No controlled vehicle-specific FPS, GPU time, draw-call delta, loading, memory-retention, mobile or transparent-sorting benchmark was measured. Concurrent source edits and lack of an isolated before/after build make a performance attribution invalid. For an actual comparison freeze both revisions and compiled catalogs, use the same scene, route, traffic density, viewport, weather and hardware; measure frame distributions, GPU/CPU work, draw calls, triangles, memory and visual ordering with multiple overlapping cars. Existing `tools/build/enginebench.mjs`, `tools/build/measure.mjs` and `docs/architecture/PERFORMANCE-BASELINE.md` describe available scene probes and prior whole-scene results, which are not vehicle-specific results for this worktree.

## Integrated exterior increment

After catalog regeneration, the actual constructor reports the following body-only counts. Baseline triangles are from the original geometry snapshot or the exterior tests; buffer bytes use 120 bytes per non-indexed triangle across position, normal, color and tint attributes. They do not include signs, decals, instance buffers, textures or renderer overhead.

| Model | Before triangles / bytes | After triangles / bytes |
| --- | ---: | ---: |
| panda / punto, moving | 452 / 54,240 | 548 / 65,760 |
| smart, moving | 452 / 54,240 | 536 / 64,320 |
| panda / punto, parked | 364 / 43,680 | 460 / 55,200 |
| smart, parked | 364 / 43,680 | 448 / 53,760 |
| taxi | 524 / 62,880 | 684 / 82,080 |
| van, moving | 428 / 51,360 | 696 / 83,520 |
| van, parked | 340 / 40,800 | 608 / 72,960 |
| city bus | 756 / 90,720 | 1,180 / 141,600 |
| team bus | 900 / 108,000 | 1,324 / 158,880 |

Each affected body is still one geometry using the existing traffic material; this is not a measured draw-call count. The increases for vans and buses are substantial and need a representative dense-traffic rendering benchmark and visual review before extending the approach. Source changes add 49 lines to the existing traffic builder and 60 additions / 5 removals to the public profile; compiled catalog data is generated. No new runtime JavaScript file or dedicated vehicle constructor was introduced.

`traffic-car-bodies.mjs` now records the integrated geometry fingerprint, keeping the old reference in its source; the new civil and public exterior tests check bounds and selected visible surfaces. The full JavaScript/Chrome runner stops at the existing player-rig fixture mismatch in the dirty workspace, so it did not complete. Production build, targeted traffic geometry, public exterior, asset compiler, 21 presets, Garage, tram, Inspector, vehicle contacts and lifecycle passed. Python ran 88 tests with one skipped. The dependency audit reported 530 files, no violations and no eager or potential cycles. The production build emitted 1,123 world files and core `8eb33aa227`; this is not a fresh byte-for-byte comparison of world outputs. The landmark registry still reports 265 descriptors.

## Advanced Vehicle Engine Integration (2026-12-01)

- **Shared moving-parts & lighting engine** (`src/vehicles/moving-parts.js`, `assets/vehicles/moving-parts.json`):
  - Declarative profiles for hinged car doors/hood/trunk, sliding bus doors, Ackermann visual steering (`computeAckermannAngles`), and unified lighting/indicator/hazard states (`createVehicleLightingController`, 1.6 Hz blink).
- **Moving traffic wheel animation** (`assets/traffic/models.js`, `src/traffic.js`):
  - All 9 moving 4-wheel traffic models (`panda`, `punto`, `smart`, `taxi`, `polizia`, `carab`, `van`, `bus`, `teamBus`) emit `wheelPivot` attributes and update `wheelSpin`/`wheelSteer` via `advanceWheelSpin`. Parked (`flatHubs`) geometry remains unchanged.
- **Player vehicle controls & details** (`src/vehicles/vehicle.js`):
  - `KeyL` cycles headlights (`off → low → high`), `BracketLeft` / `BracketRight` toggle left/right indicators, `KeyX` toggles hazards (excluding bikes), `KeyO` toggles doors and `KeyK` toggles hood/trunk when stationary (`|vf| < 1.2`, auto-closing at `|vf| > 2.5`).
  - Automatic brake lamps and white reverse lamps; front and rear high-resolution (`512×128`, `LinearFilter`, bold black `#000000` on white with Italian blue bands) license plates (`'pigghia stu nummari i targa'`, `'800A'`, `'SUCA'`, `'Cuinnutu'`); stock exhaust tailpipe aligned with NOS flames; visual Ackermann steering differential on 4-wheel player rigs.
- **HD Cockpit Displays, Interiors & Asset Inspector** (`assets/vehicles/cockpit-displays.json`, `assets/vehicles/cockpit-cabins.json`, `src/cockpit-display.js`, `tools/asset-inspector.js`):
  - Smartphone navigation map upgraded to `448×832` (2x), radio tablet to `768×432`, mirrors target to `512×160` with `LinearFilter` and `generateMipmaps = false`.
  - Enriched car and bus cockpit cabins (rearview mirror, sun visors, resting wipers, center console, climate dials, gear shifter, column stalks, bus overhead mirror, switches, grab rail).
  - Asset Inspector interactive controls for wheel spin, steering angle, headlights, brake, reverse, and hazards.

## Parametric Vehicle Families, Two-Wheelers & Appearance Engine (2026-12-02)

- **6 New Parametric Civilian Car Families & 11 Rim Profiles** (`src/vehicles/parametric-vehicles.js`, `assets/vehicles/vehicle-families.json`):
  - Families: `city-micro`, `modern-hatch`, `compact-suv`, `station-wagon`, `urban-coupe`, `delivery-minivan`, each with explicit capability flags (`hasDoors`, `hasHood`, `hasTrunk`, `hasEngine`, `supportsHorn`, `supportsHeadlights`, `hasCockpit`), tapered/chamfered low-poly bodies, independent component color slots (`frontLeftDoor`, `frontRightDoor`, `hood`, `trunk`, `frontBumper`, `rearBumper`, `roof`, `mirrors`), and ref-counted shared materials via `createMaterialRegistry`.
  - 11 contoured 3D tire & rim profiles (`steel-standard`, `classic-hubcap`, `alloy-3-spoke`, `alloy-5-spoke`, `alloy-multi-spoke`, `sport-mesh`, `commercial-heavy`, `bus-heavy`, `moto-spoked`, `bicycle-spoked`, `kick-scooter`) using `LatheGeometry` shoulders, recessed barrels, spokes, and optional brake discs + stationary calipers.
- **11 Parametric Two-Wheel Vehicles** (`src/vehicles/two-wheel-builder.js`, `assets/vehicles/two-wheelers.json`):
  - **Scooters (3)**: `urban-scooter`, `sport-scooter`, `delivery-scooter`.
  - **Motorcycles (3)**: `naked-moto`, `sport-moto`, `classic-moto`.
  - **Bicycles (3)**: `city-bike`, `mountain-bike`, `trekking-bike` (crankset/pedals rotate only when `pedaling && speed > 0.1`, holding steady when coasting).
  - **Electric Kick Scooters (2)**: `urban-e-scooter`, `commuter-e-scooter` (`posture: "standing-escooter"`, `supportsStanding: true`).
- **Appearance, Weighted Colors, Rare Panels & Decals** (`src/vehicles/appearance-engine.js`, `assets/vehicles/appearance-palettes.json`, `tools/asset-inspector.js`):
  - 25 named colors across 6 weighted palettes (`70/25/5%` civilian distribution verified at `69.6/25.1/5.3%` over 10,000 samples).
  - Deterministic 0.5% rare mismatched body panel (`46/10,000` verified; strictly `0/1,000` on protected families `polizia`, `carab`, `taxi`, `bus`, `teamBus`, `player`).
  - 8 declarative decals and 5 commercial van liveries with bounded LRU decal texture cache and flush parenting to moving parts, integrated into `tools/asset-inspector.js`.

## Production Runtime Vehicle Integration (2026-12-02)

- **Production Traffic (`src/traffic.js`)**:
  - Imports `buildParametricTrafficGeometry` + `VEHICLE_FAMILIES` (`src/vehicles/parametric-vehicles.js`) and `generateVehicleAppearance` (`src/vehicles/appearance-engine.js`).
  - Spawns all 6 new civilian car families (`city-micro`, `modern-hatch`, `compact-suv`, `station-wagon`, `urban-coupe`, `delivery-minivan`) with GPU `wheelSpin`/`wheelSteer` animation and deterministic 25-color weighted palettes (`70/25/5%`), keeping institutional colors (`polizia`, `carab`, `taxi`, `bus`, `teamBus`) protected and handing off `v.appearance` in `stolen()`.
- **Player Vehicle Runtime (`src/vehicles/vehicle.js`)**:
  - Imports `buildTwoWheeler` + `getTwoWheelerDrivingProfile` (`src/vehicles/two-wheel-builder.js`) and `attachDecalToTarget` + `generateVehicleAppearance` (`src/vehicles/appearance-engine.js`).
  - Exposes `api.mountTwoWheeler(modelId, options)` / `api.dismountTwoWheeler()` with bicycle pedaling vs. coasting, capability gating (`hasDoors`, `hasCockpit`), and `street.appearance` + decal preservation on vehicle transfer.
- **Ref-counted Decal Cache & Visual Gallery**:
  - `src/vehicles/appearance-engine.js` uses ref-counted LRU eviction (`acquireDecalTexture`, `releaseDecalTexture`, `getDecalRefCount`) so live decal textures are never disposed while referenced.
  - Standalone diagnostic gallery added at `tools/vehicle-gallery.html` (excluded from production `dist/`).
- **Verified Production Bundle**: `dist/js/app.5873abe84c.js` (`5,582.9 KB` raw / `1,884.5 KB` gzip, up from `app.cd2bde069c.js` `5,520.3 KB` raw / `1,864.3 KB` gzip), confirming live bundle inclusion while preserving `core.8eb33aa227.bin` and all `1,123` world files.

## Per-model capability audit (working tree, 2026-12-02)

These rows are a conservative code-path audit, not a visual or end-to-end certification. The same ID appears separately when it has distinct player and traffic builders. **Partial** means an implementation or production route exists but is incomplete or has not passed the requested end-to-end checks; **Not verified** means the individual behavior has not been established here; **Not implemented** means no integration for that path was found; **Not applicable** means the capability does not apply to that representation. Completed and Blocked are reserved for demonstrated results and environment blocks respectively; neither is inferred from constructor tests. Earlier measurements and historical reports above describe their stated snapshots, not the current visual state.

Geometry quality and visual improvements are **Partial for every row**: builders exist, but no model has a complete current imperfection audit or before/after visual verification. The two-wheel builders now use grouped bicycle spokes, level pedals, and stationary brake calipers; those are shared rig changes rather than visual approval of each model. Legacy player tuning and specific traffic exterior changes are described in the historical sections above. The parked two-wheel row means a deterministic replacement at an existing procedural scooter-prop location, not an official parking location; the distribution and spatial fit of each model have not been verified. Interaction and driving indicate an integrated path, not demonstrated input-device coverage. All multiplayer and browser cells are **Not verified** individually.

| Model (representation) | Geometry / improvements | Moving traffic | Parked | Player interaction | Player driving | Garage | Wheel rotation | Steering | Lights | Moving parts | Rider animation |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `calessino` (player) | Partial | Not applicable | Partial | Partial | Partial | Partial | Partial | Partial | Partial | Partial | Not applicable |
| `cassone` (player) | Partial | Not applicable | Partial | Partial | Partial | Partial | Partial | Partial | Partial | Partial | Not applicable |
| `lapa50` (player) | Partial | Not applicable | Partial | Partial | Partial | Partial | Partial | Partial | Partial | Partial | Not applicable |
| `vespa` (player) | Partial | Not applicable | Partial | Partial | Partial | Partial | Partial | Partial | Partial | Partial | Partial |
| `scooterone` (player) | Partial | Not applicable | Partial | Partial | Partial | Partial | Partial | Partial | Partial | Partial | Partial |
| `motorino` (player) | Partial | Not applicable | Partial | Partial | Partial | Partial | Partial | Partial | Partial | Partial | Partial |
| `tascia` (player) | Partial | Not applicable | Partial | Partial | Partial | Partial | Partial | Partial | Partial | Partial | Not applicable |
| `sulky` (player) | Partial | Not applicable | Partial | Partial | Partial | Partial | Partial | Partial | Partial | Partial | Partial |
| `panda` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `punto` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `smart` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `taxi` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `van` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `bus` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `vespa` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Partial |
| `vespaB` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Partial |
| `apePick` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `apeCrate` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `apeFood` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `apeFrutta` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `apeSfincione` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `carrozza` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Partial |
| `carrozzaTour` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Partial |
| `carretto` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Partial |
| `polizia` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `carab` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `apePol` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `monopattino` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Partial |
| `teamBus` (traffic) | Partial | Partial | Not implemented | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `parked-panda` (parked) | Partial | Not applicable | Partial | Partial | Partial | Not implemented | Not applicable | Not applicable | Partial | Partial | Not applicable |
| `parked-punto` (parked) | Partial | Not applicable | Partial | Partial | Partial | Not implemented | Not applicable | Not applicable | Partial | Partial | Not applicable |
| `parked-smart` (parked) | Partial | Not applicable | Partial | Partial | Partial | Not implemented | Not applicable | Not applicable | Partial | Partial | Not applicable |
| `parked-van` (parked) | Partial | Not applicable | Partial | Partial | Partial | Not implemented | Not applicable | Not applicable | Partial | Partial | Not applicable |
| `city-micro` (family) | Partial | Partial | Not verified | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `modern-hatch` (family) | Partial | Partial | Not verified | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `compact-suv` (family) | Partial | Partial | Not verified | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `station-wagon` (family) | Partial | Partial | Not verified | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `urban-coupe` (family) | Partial | Partial | Not verified | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `delivery-minivan` (family) | Partial | Partial | Not verified | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not applicable |
| `urban-scooter` (two-wheel) | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Not implemented |
| `sport-scooter` (two-wheel) | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Not implemented |
| `delivery-scooter` (two-wheel) | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Not implemented |
| `naked-moto` (two-wheel) | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Not implemented |
| `sport-moto` (two-wheel) | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Not implemented |
| `classic-moto` (two-wheel) | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Not implemented |
| `city-bike` (two-wheel) | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not implemented |
| `mountain-bike` (two-wheel) | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not implemented |
| `trekking-bike` (two-wheel) | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Partial | Partial | Partial | Partial | Not implemented |
| `urban-e-scooter` (two-wheel) | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Not implemented |
| `commuter-e-scooter` (two-wheel) | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Partial | Partial | Partial | Not implemented | Not implemented |

| Model (representation) | Main color | Component colors | Rim variants | Decals | Commercial liveries | Persistence | Multiplayer | Browser verification |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `calessino` (player) | Partial | Not verified | Partial | Partial | Not applicable | Partial | Not verified | Not verified |
| `cassone` (player) | Partial | Not verified | Partial | Partial | Not applicable | Partial | Not verified | Not verified |
| `lapa50` (player) | Partial | Not verified | Partial | Partial | Not applicable | Partial | Not verified | Not verified |
| `vespa` (player) | Partial | Not verified | Partial | Partial | Not applicable | Partial | Not verified | Not verified |
| `scooterone` (player) | Partial | Not verified | Partial | Partial | Not applicable | Partial | Not verified | Not verified |
| `motorino` (player) | Partial | Not verified | Partial | Partial | Not applicable | Partial | Not verified | Not verified |
| `tascia` (player) | Partial | Not verified | Partial | Partial | Not applicable | Partial | Not verified | Not verified |
| `sulky` (player) | Partial | Not verified | Partial | Partial | Not applicable | Partial | Not verified | Not verified |
| `panda` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `punto` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `smart` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `taxi` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `van` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Partial | Partial | Not verified | Not verified |
| `bus` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `vespa` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `vespaB` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `apePick` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `apeCrate` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `apeFood` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `apeFrutta` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `apeSfincione` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `carrozza` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `carrozzaTour` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `carretto` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `polizia` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `carab` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `apePol` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `monopattino` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `teamBus` (traffic) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `parked-panda` (parked) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `parked-punto` (parked) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `parked-smart` (parked) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `parked-van` (parked) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `city-micro` (family) | Partial | Partial | Partial | Partial | Not applicable | Partial | Not verified | Not verified |
| `modern-hatch` (family) | Partial | Partial | Partial | Partial | Not applicable | Partial | Not verified | Not verified |
| `compact-suv` (family) | Partial | Partial | Partial | Partial | Not applicable | Partial | Not verified | Not verified |
| `station-wagon` (family) | Partial | Partial | Partial | Partial | Not applicable | Partial | Not verified | Not verified |
| `urban-coupe` (family) | Partial | Partial | Partial | Partial | Not applicable | Partial | Not verified | Not verified |
| `delivery-minivan` (family) | Partial | Partial | Partial | Partial | Partial | Partial | Not verified | Not verified |
| `urban-scooter` (two-wheel) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `sport-scooter` (two-wheel) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `delivery-scooter` (two-wheel) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `naked-moto` (two-wheel) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `sport-moto` (two-wheel) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `classic-moto` (two-wheel) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `city-bike` (two-wheel) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `mountain-bike` (two-wheel) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `trekking-bike` (two-wheel) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `urban-e-scooter` (two-wheel) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |
| `commuter-e-scooter` (two-wheel) | Partial | Not implemented | Not implemented | Not implemented | Not applicable | Partial | Not verified | Not verified |


The two-wheel persistence status is Partial: model and frame color travel through the in-session take and abandoned-record path, and taken procedural props stay removed across tile reloads during the session. Save restoration is not implemented for those taken props. Wheel, steering, pedal and fixed-caliper behavior have constructor-level tests; rider-to-pedal alignment and normal gameplay have not been visually verified. NPC two-wheel traffic and its rider animation are not integrated. A parked two-wheeler's appearance currently carries its frame color; component colors, rim choice, decals, and livery are not established for that path.

The appearance and rim cells for new car families refer to available builder or transfer functionality, not proof that each option is visible in the instanced moving and parked production representations. The **Not verified** parked-family status reflects the need to inspect actual bay selection and tile integration. Source-level existence is not evidence that rare panels, all decals, or commercial liveries render in traffic. Garage cells for non-player representations do not imply that taking a traffic vehicle makes its original appearance fully editable in the Garage.

## Moving traffic panel override increment

The six parametric moving-car families now carry per-vertex component slots in their baked traffic geometries and one per-instance replacement color and slot in the existing traffic shader. The moving pool writes this attribute from the vehicle's appearance when assigning an instance slot; the takeover path initializes its own attribute from the transferred appearance. Supported slots are the two front doors, hood, trunk, two bumpers and two mirrors. This is **Partial** support: the representation accepts one override per instance, legacy traffic and parked batches do not use it, and additional component overrides are not rendered. The existing generator excludes protected families and selects a mismatch with the configured 0.5% probability; actual spawned frequency has not been measured.

`tools/tests/traffic-panel-slots.mjs` checked that all eight slot values occur in each of the six baked geometries, and `tools/tests/vehicle-appearance.mjs` checked encoding and clearing. In an isolated browser scene a forced red front-left door appeared on a white Compact SUV without coloring the rest of the body. See [VEHICLE-VERIFICATION.md](VEHICLE-VERIFICATION.md) for the temporary screenshot and limitations. A naturally spawned rare panel in normal gameplay, the other slots visually, parked rendering, and performance cost remain **Not verified**.

Moving traffic also has a bounded, lazy instance batch for each parametric family and configured side-door decal, sharing decal textures by ID. Delivery Minivan appearance selects among the five existing commercial configurations. Four configurations supply a side logo; the plain-white configuration has none. An isolated browser rendering showed the Arancine logo on its side door after a placement adjustment. This is **Partial** livery support: rear lettering and stripes are not drawn by these batches, and normal-spawn gameplay, other livery visuals, takeover and performance remain **Not verified**. `tools/tests/traffic-decals.mjs` covers batch reuse, matrix copying and texture release, not actual city rendering.

# Palermo Drive — World Construction Foundation

## 1. Purpose & Design Principles

The **World Construction Foundation (WCF)** introduces a unified 3D parametric construction, topological validation, physical surface material, socket-constraint assembly, and collision/placement layer on top of Palermo Drive's existing Three.js and AssetRegistry infrastructure (`src/geometry/`, `src/engine/assets/`, `src/texture-engine.js`, `src/architecture/`, `src/vehicles/`, `src/baking/`, and `tools/asset-inspector*`).

Design invariants:
- **Zero parallel engines**: extends existing modules (`model-transform.js`, `texture-engine.js`, `moving-parts.js`, `pdg-format.js`, `asset-inspector.js`) rather than duplicating parallel pipelines.
- **No blanket city migration yet**: foundations and 5 pilot assemblies are validated first; legacy buildings, landmarks, traffic presets (`21`), vehicle rigs (`490`), pedestrian variants (`174`), fallback poses (`2,910`), and `1,123` world tiles remain untouched.
- **Incremental validation-first workflow**: offline validation catches NaN/Inf, degenerate triangles, duplicate coplanar faces, inverted winding, unintended openings, socket drift > `1 mm`, and collider drift before any asset reaches runtime.

---

## 2. Dimensional & Geometric Standard (`GEOMETRIC_STANDARD`)

Defined in [parametric-geometry.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/geometry/parametric-geometry.js):
- **Primary unit**: `1 unit = 1 metre` (`mm(n) = n * 0.001`)
- **Coordinate system**: Right-handed Y-up (`+X` right, `+Y` up, `+Z` forward)
- **Winding**: Counter-clockwise (`CCW`) outward-facing front triangles (`signedVolume > 0` for closed solids)
- **UV origin**: Bottom-left (`[0, 0]` to `[1, 1]` scaled uniformly in metres via `uvScale`)
- **Assembly socket tolerance**: `<= 1 mm` (`0.001 m`) position error, `<= 0.015 rad` angular alignment
- **Collision contact tolerance**: `0.005 m` (`5 mm`)
- **Vertex welding epsilon**: `1e-5 m`

---

## 3. Core Architecture

### 3.1 Parametric Geometry, Topology & Sockets (Phase B)
- [parametric-geometry.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/geometry/parametric-geometry.js) (`558` lines):
  - `rectProfile`, `boundsRectProfile`, `circleProfile`, `polygonSignedArea`, `profileBounds`
  - `buildExtrudedProfile` (arbitrary 2D contours + multi-hole cutouts via `THREE.ExtrudeGeometry`, auto-closing real wall thickness and window/door reveals)
  - `buildLoftedSections` (orientation-aware auto-winding across 3D cross-section rings with start/end caps)
  - `buildSweptProfile` (parallel-transport sweep along 3D polylines for pipes, cables, mouldings)
  - `buildLatheProfile` (revolution solids around `+Y`, automatically filtering collapsed zero-area pole half-quad triangles emitted at `r = 0`)
  - `buildChamferedBox`, `buildParametricSurface` (optional shell thickening into closed manifold), `mergeIndexedGeometries`
- [topology.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/geometry/topology.js) (`207` lines):
  - `analyzeTopology` & `detectOpenings` — welds vertices within `weldEpsilonM`, audits triangle area, edge half-edge counts (`boundaryEdgeCount`, `nonManifoldEdgeCount`, `opposingWindingEdges`), connected shell count, surface area, signed volume, and open boundary loops.
- [sockets.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/geometry/sockets.js) (`147` lines):
  - `createSocket`, `solveSocketConstraint` (`coincident`, `aligned`, `offset`, `mirror`, `hinge`, `parallel`, `perpendicular` compatible with `model-transform.js` column-major matrices), `transformSocket`, `verifySocketAlignment`.

### 3.2 Physical Surfaces & Entity Schema (Phase C)
- [physical-surfaces.json](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/assets/textures/physical-surfaces.json) (`142` lines) & [texture-engine.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/texture-engine.js) (`297` lines):
  - 10 canonical SI-grounded surface families (`concrete`, `stone`, `asphalt`, `wood`, `metal`, `glass`, `plastic`, `rubber`, `soil`, `grass`) + alias resolution (`SURFACE_ALIASES`), ref-counted `MeshStandardMaterial` resolution (`resolveSurfaceMaterial` using `createMaterialRegistry`), and physics/audio contact blending (`computeContactSurfacePair`).
- [entity-schema.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/engine/assets/entity-schema.js) (`180` lines):
  - Lightweight entity compiler separating frozen static archetypes (`compileEntityDefinition`) from slim runtime instances (`createEntityInstance`, `updateEntityTransform`) and flat GPU-batch records (`toInstanceRecord` -> `Float32Array(16)` matrices).

### 3.3 Collision, Swept Cast, Spatial Adapter & Placement (Phase D)
- [collision-foundation.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/physics/collision-foundation.js) (`1,175` lines):
  - 10 canonical collider primitives (`box`, `sphere`, `capsule`, `cylinder`, `segment`, `polygon`, `convexHull`, `compound`, `heightfield`, `mesh`)
  - Full 3D OBB SAT (`collideBoxBox` on 15 separating axes), exact rotated `transformColliderShape`, normalized contact output (`{ hit, point, normal, penetration, direction, relativeSpeed, relativeNormalSpeed, materialPair }`)
  - Continuous anti-tunneling `sweepShape` & `raycastShape`
  - `SpatialQueryAdapter` wrapping existing `SegmentBuckets`, `TerrainBuckets`, and cell maps without duplicating spatial data structures
  - `PlacementValidator` detecting `floating`, `buried`, `insideBuilding`, `overlap`, and `wrongSurface`, plus `snapToSurface`

### 3.4 Offline Validation Engine (Phase E)
- [geometry-validator.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/baking/geometry-validator.js) (`322` lines):
  - `validateAssetGeometry`, `auditColliderCoverage`, `verifyPdgRoundTrip`, `formatValidationReport`
  - Distinguishes blocking errors (`nan-or-inf`, `out-of-range-index`, `degenerate-triangle`, `duplicate-coplanar-face`, `inverted-winding`, `unintended-opening`, `non-manifold-edge`, `zero-normal`, `invalid-material-group`, `bounds-mismatch`, `socket-misaligned`, `collider-missing`, `collider-misaligned`, `duplicate-collider`, `pdg-roundtrip-mismatch`) from warnings and explicit exceptions (`allowOpenBottom`, `allowOpenSurface`, `allowDisconnected`).

### 3.5 Parametric Architecture & Vehicle Foundations (Phase F)
- [construction-foundation.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/architecture/construction-foundation.js) (`486` lines):
  - `createWallWithOpenings` (true wall depth + polygonal cutouts + `solid` vs pier-split `accessible` collider envelopes)
  - `createWindowUnit`, `createDoorUnit` (hinged around door-frame socket), `createBalconyAssembly`, `createStairFlight`
- [vehicle-construction.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/vehicle-construction.js) (`285` lines):
  - `defineChassisReference`, `deriveGlazingFromAperture` (glazing + rubber seal derived directly from aperture contour), `createCabinDoorAssembly` (bound to `createMovingPartsController` from `moving-parts.js`), `buildVehicleCompoundCollider`

### 3.6 Asset Inspector Extensions (Phase G)
- [asset-inspector.html](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/asset-inspector.html) (`59` lines) & [asset-inspector.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/asset-inspector.js) (`784` lines):
  - Added non-destructive `#wireframe` (`WireframeGeometry` overlay), `#normals` (cyan vertex-normal lines), and `#wcf-validation` (`validateAssetGeometry` live report via `textContent`). Excluded from production bundle (`dist/` contains `0` inspector/validator files).

---

## 4. Pilot Assemblies & Measured Legacy Comparison

Implemented in [pilot-assemblies.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/geometry/pilot-assemblies.js) (`370` lines) and verified in [world-construction-foundation.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/world-construction-foundation.mjs) (`296` lines):

| Pilot ID | Legacy Issue Addressed | Pilot Construction | Verified Metrics |
| :--- | :--- | :--- | :--- |
| `pilot-bollard` | Legacy `street-furniture.json` (`30` lines) used open 5-sided `prism` + 2D `circle` collider | Closed lathe profile (`buildLatheProfile`), metal `cylinder` collider, `groundMount` socket | `boundaryEdges=0`, `degenerateTriangles=0`, `PDG1` round-trip OK |
| `pilot-busstop` | Legacy `public-space.json` (`25` lines) used zero-thickness `face` quad + approximate box/circle collider | Extruded closed canopy + bench (`wood`) + glass windscreen (`glass`) + 3D sign tablet + compound collider | `boundaryEdges=0`, 0 unintended openings, `PDG1` round-trip OK |
| `pilot-palermo-bay` | Legacy facades used flat boxes without deep reveals or passable doorways | `createWallWithOpenings` + snapped window (`createWindowUnit`) / door (`createDoorUnit`) + `createBalconyAssembly`, `solid` vs `accessible` collider | Socket alignment `<= 1 mm`, capsule passes doorway (`hit=false`), blocked by pier (`hit=true`), `PDG1` OK |
| `pilot-car-cabin-door` | Hand-entered pane coordinates risked gaps with A/B pillars & collider drift | `defineChassisReference` + `createCabinDoorAssembly` + `deriveGlazingFromAperture` + `MOVING_PART_PROFILES` hinge | Aperture socket fit `<= 1 mm`, `PDG1` OK, `6`-shape compound collider |
| `pilot-rotated-barrier` | AABB approximations inflate across corners when rotated | Extruded Jersey concrete barrier at `45 deg` (`yawRad = PI/4`) with aligned OBB `box` collider | AABB corner probe `hit=false`, face probe `hit=true`, `boundaryEdges=0`, `PDG1` OK |

During initial validation runs, `validateAssetGeometry` directly exposed two subtle geometry defects that legacy manual assembly previously missed:
1. `THREE.LatheGeometry` emitted `32` collapsed zero-area triangles at `r=0` pole caps (`pilot-bollard`); fixed centrally inside `buildLatheProfile`.
2. `createCabinDoorAssembly` initially left door geometry in local hinge coordinates while moving its collider by `childMatrix` (`978.0 mm` center drift); fixed directly inside `createCabinDoorAssembly`.

---

## 5. Status Classification

- **Implementati**: All Core WCF modules across Phases B–G (`parametric-geometry.js`, `topology.js`, `sockets.js`, `physical-surfaces.json`, `texture-engine.js` physical surface APIs, `entity-schema.js`, `collision-foundation.js`, `geometry-validator.js`, `construction-foundation.js`, `vehicle-construction.js`, `pilot-assemblies.js`, `asset-inspector` wireframe/normals/validation overlays).
- **Verificati**: Automated checks via `node tools/tests/world-construction-foundation.mjs`, `texture-engine.mjs`, `vehicle-moving-parts.mjs`, `vehicle-interactions.mjs`, `prop-tile-batches.mjs`, `asset-baking.mjs`, `asset-compile.mjs`, `input-engine.mjs`, `runtime-asset-inspector.mjs`, Python `unittest` (`88` tests, `1` skipped), and `node tools/build/build.mjs` (`1436` dist files, `0` inspector/validator files leaked).
- **Utilizzati dagli asset pilota**: `pilot-bollard`, `pilot-busstop`, `pilot-palermo-bay`, `pilot-car-cabin-door`, `pilot-rotated-barrier` actively exercise `parametric-geometry.js`, `sockets.js`, `physical-surfaces.json`, `entity-schema.js`, `collision-foundation.js`, `construction-foundation.js`, `vehicle-construction.js`, `geometry-validator.js`, and `pdg-format.js`.
- **Predisposti**: Runtime integration hooks in `SpatialQueryAdapter` (matching `SegmentBuckets`, `TerrainBuckets`, `8 m` grid cells) and `createMovingPartsController` compatibility on vehicle doors; architectural accessible vs solid colliders.
- **Sperimentali**: Continuous swept TOI collider queries (`sweepShape`) and automatic `PlacementValidator` snapping — verified in unit tests and pilots, not yet wired into live `src/world.js` streaming or `src/props/physics.js` main loop.
- **Non ancora migrati**: All `241` legacy catalog asset definitions (`assets/definitions/**`), full Palermo city buildings (`src/architecture/generator.js`), landmarks (`265` descriptors), `490` player vehicle rigs, `21` traffic presets, and live player/pedestrian runtime collision solvers.

---

## 6. Incremental Migration Roadmap (Deferred)

1. **Stage 1 — Street Props Pilot Rollout**: Gradually convert high-count street props (`bollard`, `busstop`, `shelter`, `bin_big`, `bench`) to `parametric-geometry.js` + `physical-surfaces.json`, enforcing `validateAssetGeometry` in `tools/tests/`.
2. **Stage 2 — Architectural Bays & Accessible Interiors**: Integrate `createWallWithOpenings` + `solid`/`accessible` colliders into selected walkable Palermo arcades/porticoes without regenerating static monuments.
3. **Stage 3 — Vehicle Aperture Glazing & Doors**: Adopt `deriveGlazingFromAperture` and `createCabinDoorAssembly` inside `src/vehicles/parametric-vehicles.js` incrementally per vehicle family, verifying all `490` rigs and `21` traffic presets stay intact.
4. **Stage 4 — Runtime Collision & Placement Hooks**: Connect `SpatialQueryAdapter`, OBB rotated barrier support, and `sweepShape` selectively where thin barriers or fast vehicles exhibit tunneling.
5. **Stage 5 — Offline Validation CI Gate**: Run `validateAssetGeometry` across baked `PDG1` packs during asset baking (`tools/baking/`) with allowlist metadata for intentional open thin sheets.

---

## 7. Phase 2 — Runtime Collision, Geometry Consistency & World Integration

### 7.1 Full City & Catalog Collision Audit (`tools/audit-world-collisions.mjs`)
Audited all **1,123** baked world files (`world/manifest.json` + **1,122** `world/tiles/*.json` files) and all **241** catalog asset definitions (`src/engine/assets/compiled.js`, including **84** registered physical prop models):

- **Buildings (`86,976` total across `733` built-up tiles)**:
  - Winding mix: `76,751` clockwise (`signedArea > 0`) vs `10,225` counter-clockwise (`signedArea < 0`). Legacy zero-thickness wall fallback normals pushed inward whenever winding differed.
  - Geometry complexity: `53,722` concave buildings, `1,197` courtyards (`holes`), `6,573` multi-tile border-spanning buildings, `37` `yb`-skipped overpass/arch footprints, `2` self-intersecting footprints, `79` degenerate `< 0.01 m` edges.
- **Fences & OSM Props**:
  - `62,339` mapped fence/wall segments; `55,422` OSM point props (`busstop: 1786`, `tree: 44216`, `lamp: 363`, `crossing: 3205`, `shop: 2701`, etc.).
- **Asset Catalog (`84` registered prop models)**:
  - `3` strict closed watertight solids, `67` intentional open-bottom / thin-sheet shapes, `14` geometric defects (e.g. non-manifold/open seams in `bin_big`, `bin_over`, `ape`, `apetaxi`), `2` non-vegetation props without collider (`awning`, etc.), `10` elongated props with X/Z aspect ratio `> 1.6` previously colliding as crude single circles (`bench` `3.91:1`, `billboard` `4.84:1`, etc.).

### 7.2 Shape Support Matrix & Physical Classification
Exported via [collision-foundation.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/physics/collision-foundation.js) (`COLLISION_SUPPORT_MATRIX`) and [entity-schema.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/engine/assets/entity-schema.js) (`COLLISION_ROLES`, `classifyAssetRole`):

| Shape | Overlap | Collide | Raycast | Sweep | Contact Resolution |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `box` (OBB) | Exact | Exact | Exact | Exact | Exact |
| `sphere` | Exact | Exact | Exact | Exact | Exact |
| `capsule` | Exact | Exact | Exact | Exact | Exact |
| `cylinder` | Exact | Exact | Exact | Exact | Exact |
| `segment` | Exact | Exact | Exact | Exact | Exact |
| `polygon` (extruded) | Exact | Exact | Exact | Exact | Exact |
| `convexHull` | Exact | Exact | Partial (AABB) | Exact | Exact |
| `compound` | Exact | Exact | Exact | Exact | Exact |
| `heightfield` | Conservative | Conservative | Exact | Partial | Conservative |
| `mesh` (triangle) | Exact | Exact | Exact | Exact | Exact |

Non-uniformly scaled spheres (`transformColliderShape`) now automatically convert to oriented ellipsoid OBBs (`degradedFromSphere: true`) instead of inflating to `max(sx, sy, sz)`.

### 7.3 Runtime Integrations Implemented
1. **Buildings & Streaming Lifecycle ([world.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/world.js))**:
   - Computed winding-aware outward edge normals (`seg.nx`, `seg.nz`) via `signedAreaFlat2D` for all CW/CCW building perimeters and inward courtyard normals for `b.holes`, skipping degenerate `< 1 cm` segments.
   - Added `world.insideSolidBuilding(x, z, yRef)` reusing the existing `RC = 24 m` spatial grid across tile seams with courtyard & roof-deck exclusions.
   - Fixed **teleport collider readiness**: `tele` now waits for `t.lod === 2 && t.phys` before completing.
   - Fixed **task-cancellation leak**: `unregisterPhysics(t)` removes partial segments in `wallGrid` / `nameGrid` even if unloading mid-slice before `t.phys = true`.
   - Added `world.createSpatialQuery(propGrid)` wrapping `wallGrid` + integer-keyed prop `grid` + `groundY` inside `SpatialQueryAdapter`.
2. **Rotated & Compound Props + OBB Consolidation ([props.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/props.js), [physics.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/props/physics.js), [foot-collisions.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/foot-collisions.js))**:
   - Derived non-destructive runtime OBBs (`PROP_OBBS`) from model bounds for elongated `solid`/`object`/`bin`/`bend` props plus compound `[rearWall, bench]` OBB for `shelter` preserving walkable interior openings.
   - Consolidated `footBox`, `collideFoot`, `collidePlayer`, and `debugFootNear` onto zero-allocation `resolveCircleObb2D` so pedestrians and vehicles collide identically against rotated obstacles at `0 deg`, `45 deg`, `90 deg`, and arbitrary angles.
3. **Pedestrian, Vehicle Exit & Vehicle Anti-Tunneling ([main.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/main.js), [vehicle-sphere.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/vehicle-sphere.js), [vehicle.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/vehicle.js))**:
   - Updated `walkPhysics` with adaptive `<= 0.16 m` substepping, swept segment check (`sweepCircleSegment2D`), 2-pass corner relaxation, and `insideSolidBuilding` containment guard across `15 / 30 / 60 / 120 FPS`.
   - Updated `safeExitPoint()` to reject exits inside solid buildings or across intervening wall/fence segments (`segmentIntersect2D`).
   - Consolidated `vehicle-sphere.js` and `vehicle.js` wall loops around shared zero-alloc `resolveVehicleWallContact2D`, catching thin-wall crossings at `<= 0.28 m` substeps and high speed.
4. **In-Game Collision Debug Overlay & JSON Recorder ([foot-debug.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/foot-debug.js)) & Asset Inspector ([asset-inspector.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/asset-inspector.js))**:
   - Extended `?footdebug` / `?colldebug` (off by default, zero runtime allocation when inactive) with building walls, outward normals, OBBs, predicted sweep vectors, contact ring buffer (`hooks.onContact`), and `window.__wcfRecorder` JSON export.
   - Added `#mesh-visible` isolation toggle and physical role / friction / restitution metadata in Asset Inspector.

### 7.4 Code & Bundle Metrics (Phase 2 Deltas vs `pre-phase2-backup`)
- Modified runtime modules:
  - `src/physics/collision-foundation.js`: `1,175 -> 1,558` lines (`+383`, `+14,905 B`) — matrix, exact raycasts, zero-alloc 2D swept/OBB/wall-contact helpers, integer-keyed `SpatialQueryAdapter`
  - `src/engine/assets/entity-schema.js`: `180 -> 216` lines (`+36`, `+1,465 B`) — `COLLISION_ROLES`, `classifyAssetRole`
  - `src/world.js`: `1,790 -> 1,842` lines (`+52`, `+2,321 B`) — outward normals, `insideSolidBuilding`, teleport `t.phys` gate, mid-slice `unregisterPhysics` fix
  - `src/main.js`: `1,178 -> 1,230` lines (`+52`, `+2,346 B`) — swept/substepped `walkPhysics`, wall-safe `safeExitPoint`
  - `src/props.js`: `2,181 -> 2,209` lines (`+28`, `+1,177 B`) — `PROP_OBBS` derivation
  - `src/props/physics.js`: `619 -> 668` lines (`+49`, `+2,778 B`) — OBB support in `collidePlayer`, `collideFoot`, `debugFootNear`
  - `src/foot-collisions.js`: `64 -> 60` lines (`-4`, `-439 B`) — delegated `footBox` to shared `resolveCircleObb2D`
  - `src/foot-debug.js`: `96 -> 190` lines (`+94`, `+4,568 B`) — wall/contact/sweep debug + recorder (lazy-loaded only on `?footdebug`/`?colldebug`)
  - `src/vehicles/vehicle-sphere.js`: `200 -> 204` lines (`+4`, `+355 B`) — delegated to shared `resolveVehicleWallContact2D`
  - `src/vehicles/vehicle.js`: `1,497 -> 1,500` lines (`+3`, `+390 B`) — delegated to shared `resolveVehicleWallContact2D`
- Production bundle (`node tools/build/build.mjs`):
  - Before Phase 2: `app.0e8524c270.js` `5,736.0 KB` raw (`1,941.4 KB` gzip); `dist`: `1,436` files, `55,681.0 KB` raw
  - After Phase 2: `app.fec1323a59.js` `5,767.4 KB` raw (`1,951.4 KB` gzip, `+31.4 KB` raw / `+10.0 KB` gzip); `dist`: `1,436` files, `55,712.3 KB` raw

### 7.5 Pre-Existing Diagnostics Resolved During Phase 2
- **KTX2 `/manifest.webmanifest` 404**: Root cause was launching `ktx2-runtime-lifecycle.mjs` concurrently while `build.mjs` had cleaned `dist/` prior to re-copying `manifest.webmanifest`. Sequentially re-running `node tools/tests/ktx2-runtime-lifecycle.mjs` against the completed `dist/` build passed cleanly (`exit 0`, 0 errors).
- **`runtime-foot.mjs` error**: Pre-existing `TypeError: rig.plates?.userData.plateText is not a function` in uncommitted `src/vehicles/vehicle.js` edits outside WCF scope; all collision physics checks inside `runtime-foot.mjs` (`wallWalk: 1.10`, `wallRun: 1.10`, `propHit: true`, `parkedHit: true`, `parkedWalk: 0.28`, `trafficSameFloorHit: true`, `movingTraffic.overlap: false`) passed.

### 7.6 Phase 2 Status Classification
- **VERIFIED IN GAME**: Live streaming & collision stability across **Quattro Canti, Ballarò, Porto / La Cala, Via Dante / Politeama, Via della Libertà, Mondello, Sferracavallo** (`detail === 2`, `insideBuilding === false`, `0` console/page errors, `16.7 ms` median / `16.8 ms` p95 frame time at 60 FPS with `?colldebug`), wall walk/sprint/vehicle exit, KTX2 lifecycle, Asset Inspector (`runtime-asset-inspector.mjs`).
- **VERIFIED OFFLINE**: All `1,122` tiles & `241` catalog definitions audited (`tools/audit-world-collisions.mjs`); `world-collision-integration.mjs` (`100k` queries in `6.39–7.15 ms`, CW/CCW normals, 15/30/60/120 FPS corners, thin-wall swept TOI, non-uniform scale sphere->OBB); `world-construction-foundation.mjs`; 19 additional Node suites (`490` vehicle rigs, `21` traffic presets, `174` pedestrians, `2,910` fallback poses, `asset-baking.mjs`, etc.) and `88` Python unit tests (`1` skipped).
- **EXPERIMENTAL / PARTIAL**: Runtime `SpatialQueryAdapter` exposed on `world.createSpatialQuery`, though primary 120 Hz tight loops call direct zero-allocation helpers (`resolveVehicleWallContact2D`, `resolveCircleSegment2D`, `resolveCircleObb2D`) to avoid intermediate result arrays. Static collider baking into separate binary files skipped as `world.js` registers wall segments directly from baked tile JSONs in sub-millisecond slices.
- **NOT MIGRATED**: Legacy `490` player vehicle rigs, `21` traffic presets, `265` monument/landmark meshes (`lmc-*.js`), and the `14` legacy prop definitions flagged by offline geometry audit remain on baseline geometries until dedicated per-asset cleanup.

---

## 8. Phase 3 Deliverables: Precision Vehicle Construction & Unified Assembly

Phase 3 extends the World Construction Foundation into parametric automobile geometry without altering the preserved `490` player rig fixtures or `21` historical traffic presets. Detailed vehicle family counts and metrics are also summarized in [VEHICLE-INVENTORY.md](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/docs/architecture/VEHICLE-INVENTORY.md).

### 8.1 Regression Resolved First
- Fixed `TypeError: rig.plates?.userData.plateText is not a function` in [parked-two-wheelers.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/parked-two-wheelers.js#L48), where [plate-generator.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/plate-generator.js#L113) exposes `userData.plateText` as a string getter rather than a callable method. Re-verified cleanly in both [plate-generator.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/plate-generator.mjs) and [runtime-foot.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/runtime-foot.mjs) (`errors: []`).

### 8.2 Baseline Geometric Defects Fixed
Visual before-inspection (`wcf-phase3-screenshots/before-*.png`) and automated topology checks identified:
1. Duplicate coplanar triangles (`Z-fighting`) in `createPaneFrameGeometry`: `4–6` gasket meshes per car (`32–48` coplanar faces).
2. `frontPillar` / `rearPillar` unmitered box overhangs (`+0.06 m`) protruding out past roof corners.
3. Missing `B-pillar` dividers on 4/5-door cars (`rearDoorWindow` overlapped `doorWindow` by `~194 mm` horizontally) and missing upper structural door frames (`doorWindow` floated unconnected when hinged open).
4. Solid lower body hull blocking open doorways and under-hood cavity (`hasCabinTub: false`), plus door shutline `doorSeam_*_2` bisecting rear wheel wells.
5. Parametric street vehicles lacking `streetCockpitEyes` anchors in [vehicle.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/vehicle.js).

### 8.3 Unified Reference & Parametric Architecture Implemented
1. **Single-Source Chassis Reference ([vehicle-construction.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/vehicle-construction.js))**:
   - `defineChassisReference` now ingests either lightweight test specs or full `VEHICLE_FAMILIES` descriptors (`city-micro`, `modern-hatch`, `compact-suv`, `station-wagon`, `urban-coupe`, `delivery-minivan`), computing exact SI-metre dimensions, wheel arch openings, shared 3D glazing apertures, pillar endpoints (`A`, `B`, `C`), door hinge & panel contours, cockpit clearances, and named sockets (`createSocket`).
   - Added precision shared geometry builders:
     - `buildClosedGasketGeometry`: airtight 3D U-channel gasket loops (`0` duplicate coplanar triangles).
     - `buildDoorUpperFrameGeometry`: 3D upper door sash derived directly from the door glazing aperture (`<= 1 mm` fit).
     - `buildMiteredPillarGeometry`: unit-height mitered solid with horizontal top/bottom caps meeting roof side headers without protruding ears.
     - `buildSculptedLowerBodyGeometry` & `buildWheelWellLinersGeometry`: continuous outer fenders with circular wheel-arch cutouts (`0` raycast obstructions across all 6 families), open doorway sills revealing dark `cabinInterior` (floor, tunnel, seats, dash, steering column), sunken engine bay under `hood`, and closed rear cargo deck.
     - `buildVehicleCockpitEnvelope` & updated `buildVehicleCompoundCollider`: cockpit camera safety envelope (`driverEyeClearanceRoofM`, `driverEyeBehindWindshieldM`) and reference-aligned compound collider (`box` lower chassis + `box` greenhouse + `4` wheel `cylinder` shapes).
2. **Parametric Assembly & Cockpit Integration ([parametric-vehicles.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/parametric-vehicles.js), [vehicle.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/vehicle.js))**:
   - Wired `buildParametricCar` across all `6` families to consume `vehicle-construction.js` builders, added continuous painted roof side headers (`roofSideRail_L/R`) and rear `B-pillars` (`doorCount >= 4`), aligned closed door skin flush with fenders, aligned rear door shutlines clear of rear tires, mounted side mirrors on A-pillar cowl sails, aligned headlights/grille flush on the sloped nose fascia, and exposed `chassisRef`, `cockpitEnvelope`, and `collider` on the returned car object.
   - Populated `streetCockpitEyes` in [vehicle.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/vehicle.js) directly from `defineChassisReference(family).cockpit.driverEye` for all 6 parametric car families.
3. **Vehicle Assembly Validator & Gallery Inspection ([geometry-validator.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/baking/geometry-validator.js), [vehicle-gallery.html](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/vehicle-gallery.html), [vehicle-construction-validation.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/vehicle-construction-validation.mjs))**:
   - Added `validateVehicleAssembly(THREE, carAsset)` auditing aperture-to-glazing gap (`<= 1 mm`), coplanar Z-fighting triangles, pillar overhang/roof contact, door upper frame/hinge placement, open wheel wells (`raycast === 0`), tire-to-ground contact, L/R mirror symmetry, cockpit fit, and compound collider alignment.
   - Added Open Doors, Wireframe, Colliders wireframe overlay, and live WCF validation readouts to [vehicle-gallery.html](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/vehicle-gallery.html).
   - Verified 8 intentional negative fault injections (misaligned glass, detached gasket, pillar overhang, misplaced door panel, wrong-side door hinge, off-ground wheel, broken mirror symmetry, shifted compound collider) are all caught cleanly.

### 8.4 Code & Bundle Metrics (Phase 3 Deltas vs `pre-phase3-backup`)
- Modified / added modules:
  - [vehicle-construction.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/vehicle-construction.js): `308 -> 1,085` lines (`10,783 -> 41,331 B`) — consolidated WCF vehicle reference, lofted/extruded bodywork, gaskets, frames, pillars, interior tub, and cockpit envelope builders
  - [parametric-vehicles.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/parametric-vehicles.js): `1,350 -> 1,393` lines (`51,071 -> 53,376 B`) — unified assembly integration across all 6 car families
  - [vehicle.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/vehicle.js): `1,555 -> 1,560` lines (`100,009 -> 100,255 B`) — parametric cockpit eye integration
  - [parked-two-wheelers.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/parked-two-wheelers.js): `68 -> 68` lines (`3,451 -> 3,447 B`) — plate getter fix
  - [geometry-validator.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/baking/geometry-validator.js): `352 -> 591` lines (`13,733 -> 24,076 B`) — `validateVehicleAssembly`
  - [vehicle-gallery.html](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/vehicle-gallery.html): `1,189 -> 1,255` lines (`43,852 -> 46,696 B`) — inspection toggles & WCF validation display
  - [vehicle-construction-validation.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/vehicle-construction-validation.mjs): `120` lines (`4,664 B`) — positive + 8 negative vehicle fault tests
- Production bundle (`node tools/build/build.mjs`):
  - Before Phase 3 (`pre-phase3-backup`): `app.fec1323a59.js` `5,767.4 KB` raw (`1,951.4 KB` gzip)
  - After Phase 3: `app.4df77bb48b.js` `5,784.6 KB` raw (`1,959.1 KB` gzip, `+17.2 KB` raw / `+7.7 KB` gzip); `dist`: `1,436` files, `55,729.6 KB` raw.

### 8.5 Phase 3 Status Classification
- **VERIFIED IN GAME**: Live streamed traffic (`13` active NPCs including `modern-hatch`, `city-micro`, `compact-suv`, `delivery-minivan`, `urban-coupe`), `16.7 ms` median frame time (`767,636` tris / `213` draw calls), `0` page/console errors in [runtime-foot.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/runtime-foot.mjs) and headless Chrome verification (`CAMURRIA` player plate, pedestrian/wall/parked/traffic collisions passing), and interactive [vehicle-gallery.html](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/vehicle-gallery.html) (`Modern Hatch WCF PASS`).
- **VERIFIED OFFLINE**: All `6` parametric families in [vehicle-construction-validation.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/vehicle-construction-validation.mjs) (`0.00 mm` aperture gap, `0.00 mm` door frame gap, `0.00 mm` pillar overhang, `0` duplicate coplanar faces, PDG1 round-trip, `8/8` negative fault catches), [parametric-vehicles.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/parametric-vehicles.mjs), [traffic-panel-slots.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/traffic-panel-slots.mjs), [traffic-runtime-integration.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/traffic-runtime-integration.mjs), [garage-catalog.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/garage-catalog.mjs), [vehicle-moving-parts.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/vehicle-moving-parts.mjs), [vehicle-interactions.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/vehicle-interactions.mjs), [plate-generator.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/plate-generator.mjs), [player-vehicle-rigs.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/player-vehicle-rigs.mjs) (`490` rigs), [traffic-presets.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/traffic-presets.mjs) (`21` presets), [world-construction-foundation.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/world-construction-foundation.mjs), [world-collision-integration.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/world-collision-integration.mjs), and Python unit suite (`88` tests, `1` skipped).
- **NOT MIGRATED**: Legacy `490` player vehicle rigs, `21` historical traffic presets, and `11` procedural two-wheeler models remain preserved on their verified legacy pipelines (out of Phase 3 scope).

---

## 9. Phase 4 Deliverables: Runtime Stability, Mirror Optimization, Universal Geometry, Vehicle Reconstruction & Street Curbs

### 9.1 Frame-Time & Mirror Latency Root Cause Analysis
- **Root Cause**: Switching into `Interna con specchietti` (camera mode `5`) previously triggered a **`6,119.6 ms`** main-thread stall on a mounted parametric car (`modern-hatch`, [wcf-phase4-true-car-mirrors.json](file:///C:/Users/Marco/.gemini/antigravity/brain/d9ae8d90-70b6-4dce-ba16-4b3c56d9b7f5/wcf-phase4-true-car-mirrors.json)), synchronously compiling **`+37` GLSL programs** (`103 -> 140`) because `createCockpitMirrors` lazily allocated a `THREE.WebGLRenderTarget` whose `NoColorSpace` / no-tone-mapping FBO program cache key differed from the swapchain canvas. Additionally, synchronous `warm.prepare()` calls compiled streamed tile materials mid-drive.
- **Fixes Implemented**:
  - [cockpit-display.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/cockpit-display.js): Disabled unused stencil buffer on mirror `WebGLRenderTarget`, set `rear.far = 85`, and bound `target` around `compileAsync(scene, rear)` / `compile(scene, rear)` in `mirrors.prewarm(renderer, scene)`.
  - [warm.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/warm.js): Added `mirrorRt` (`inMirrorPass`) FBO variant pre-compilation, `compileMirrorVariant(o)`, and `setAsync(v)` so post-boot streamed meshes compile via `compileAsync`.
  - [vehicle.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/vehicle.js) & [main.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/main.js): Added `vehicle.prewarmCockpit(renderer)` (pre-allocating cockpit/mirrors and running `mirrors.prewarm`) and enabled `game.warm?.setAsync?.(true)` on loading completion.
- **Verified Runtime Benchmarks** (`phase4-profiler.mjs`, headless Chrome `?debug&fixres&gfx=medium&ui=none&rec` on mounted `modern-hatch`):
  - **Before (`wcf-phase4-true-car-mirrors.json`)**: `coldMirrorSwitch.peakFrameMs: 6,119.6 ms` (`+37` new programs), `stabilizedMirrorDrive`: `p50: 16.7 ms`, `p95: 16.8 ms`, `p99: 33.5 ms`, `max: 66.7 ms`, `low1PctFps: 29.9 FPS`, `over33: 2`.
  - **After (`wcf-phase4-final-perf.json`)**: `coldMirrorSwitch.peakFrameMs: 16.8 ms` (`0` new programs compiled, `188 -> 188`), `warmMirrorSwitch.peakFrameMs: 16.8 ms`, `stabilizedMirrorDrive`: `p50: 16.7 ms`, `p95: 16.8 ms`, `p99: 16.8 ms`, `max: 66.8 ms`, `low1PctFps: 59.5 FPS`, `over33: 1`.
  - **Remaining Streaming Variance (`__pdRec.analyse()` over `488` frames)**: `med: 16.7 ms`, `p90: 66.6 ms`, `p99: 283.5 ms`, `max: 533.4 ms`, stutter causes categorized as `world: 21`, `shader: 15`, `outside: 7`, `draw: 7`, `gc: 2` (driven by streaming tile batch uploads during continuous driving).

### 9.2 Universal Geometry, Edge-Sampled Validation & Vehicle Reconstruction
- **Universal Primitives ([parametric-geometry.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/geometry/parametric-geometry.js))**: Added `chamferPolyline2D`, `offsetPolyline2D`, `computeSurfaceContinuity` (`G0`/`G1`/`G2`), `adaptiveTessellateCurve`, and `buildShellFromSurface`.
- **Junction Contracts & Real Mesh Validation ([sockets.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/geometry/sockets.js), [geometry-validator.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/baking/geometry-validator.js), [vehicle-construction-validation.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/vehicle-construction-validation.mjs))**:
  - Added `createJunctionSpec` and `measureMeshToLoopDeviationM`.
  - Extended `validateVehicleAssembly` to sample full perimeter edges for both `windshield` and `rearWindshield`, verify closed manifold topology on `windshieldGasket` (`boundaryEdgeCount === 0`), and sweep `frontLeftDoor` / `frontRightDoor` (`+-0.9 rad`) to catch `door-hinge-sweep-collision`.
  - All `6` parametric families + `11` negative fault tests pass (`0` duplicate coplanar faces, `0 mm` windshield aperture gap, `0 mm` door frame gap, `0 mm` pillar overhang).
- **Precision Vehicle Reconstruction ([vehicle-construction.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/vehicle-construction.js), [parametric-vehicles.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/parametric-vehicles.js))**:
  - Added chamfered U-profile wrap bumpers (`buildWrapBumperGeometry`), aerodynamic chamfered wing mirrors (`buildAerodynamicMirrorGeometry`), recessed headlight/taillight bezels, twin windshield wipers, interior circular steering wheel ring (`TorusGeometry`), instrument binnacle dome, center gearshift lever, `isLod`/`lodLevel` toggles, and `buildParametricTrafficLodGeometry`.
- **Street Curbs ([streets.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/streets.js))**:
  - Subdivided curb segments over `DRAPE_MAX` and computed clamped mitered corner normals so curb top ribbons connect cleanly around turns and slopes without gaps or overlaps.
- **Gallery Diagnostics ([vehicle-gallery.html](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/vehicle-gallery.html))**:
  - Added `Exploded` (`#toggle-explode`), `LOD1` (`#toggle-lod`), and green/red junction socket markers inside `Colliders` (`#toggle-wcf-debug`).

### 9.3 Phase 4 Status Classification
- **VERIFIED IN GAME**: Mirror FBO prewarm & async shader compilation (`coldMirrorSwitch` reduced `6,119.6 ms -> 16.8 ms`, `0` new GLSL programs), production build `node tools/build/build.mjs` (`app.a5c5084fd7.js`, `5,788.8 KB` raw / `1,960.8 KB` gzip; `dist`: `1,436` files, `55,733.7 KB` raw), [runtime-foot.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/runtime-foot.mjs) (`errors: []`; note: one initial run timed out after `5,000 ms` waiting for `target === 'parked'` before the clean pass), and interactive [vehicle-gallery.html](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/vehicle-gallery.html) (`default`, `LOD1`, and `Exploded` + `Open Doors` + `Colliders`, `0` console/page errors).
- **VERIFIED IN STUDIO & OFFLINE**: All `6` `VEHICLE_FAMILIES` (`138,796` verts / `74,348` tris across cars; `15,916` verts / `17,076` tris across wheels), `4`-family showcase render (`city-micro`, `compact-suv`, `urban-coupe`, `delivery-minivan`), all `17` Node test scripts (`vehicle-construction-validation.mjs`, `parametric-vehicles.mjs`, `traffic-panel-slots.mjs`, `traffic-runtime-integration.mjs`, `garage-catalog.mjs`, `vehicle-moving-parts.mjs`, `vehicle-interactions.mjs`, `plate-generator.mjs`, `player-vehicle-rigs.mjs`, `traffic-presets.mjs`, `world-construction-foundation.mjs`, `world-collision-integration.mjs`, `cockpit-geometry.mjs`, `traffic-civil-details.mjs`, `two-wheel-traffic.mjs`, `bus-geometry.mjs`, plus `runtime-foot.mjs`), and Python unit suite (`88` tests run in `2.030s`, `OK`, `1` skipped).
- **NOT MIGRATED**: Legacy `490` player rigs, `21` historical traffic presets, `11` two-wheeler families, and `265` monument/landmark descriptors remain preserved on their existing pipelines.





# Target architecture for the streamed city

Keep the current Three.js renderer, the baked world contract and the 500 m tile lifecycle. Separate the data that describes an object from the code that places it and owns its render resources. Migrate one family at a time through the existing build and gameplay paths.

The shared catalog now registers 29 prop models and the facade, fence and landmark footprint profiles. Streamed buildings and walls use the profiles to build their geometry from the existing geographic inputs. Each subsystem owns its placement, rendering and collision decisions. See [Asset definitions and runtime ownership](ASSET-ENGINE.md) for the implemented interfaces and development workflow.

## What Palermo Drive already provides

| Area | Current implementation | Consequence for the design |
| --- | --- | --- |
| World data and streaming | `world/manifest.json` indexes 500 m tiles. `src/world.js` schedules fetch and build work, raises nearby tiles to full detail for collision, and retains low detail and far coverage under a triangle budget. `world.onTile` replays existing full tiles to new subscribers and emits drop on downgrade or release. The production loader decodes packed tiles for the same consumers. | Keep one authoritative tile lifecycle and preserve the published tile coordinates, field shapes and current event semantics during the first migrations. [Tile format](../TILES.md) · [Streamer](../../src/world.js) · [Production loader](../../tools/build/runtime/loader.js) |
| Ground and placement | Street shapes, near grids, neighbouring tile data, bridges, tunnels and harbour cuts all affect the surface. `world.js` builds masks and registers collision before full detail. Street triangulation drapes against that ground. Traffic routing, walkable surfaces, parking checks and collision use source records or spatial indexes. | Geometry builders need an explicit surface or level context where their placement depends on it. Gameplay queries and collision stay independent of whether the corresponding mesh is drawn. [World](../../src/world.js) · [Streets](../../src/streets.js) · [Traffic graph](../../src/traffic-graph.js) · [Foot collisions](../../src/vehicles/vehicle-contact.js) |
| Geometry builders | `core.js` has typed-array emitters `Buf` and `FBuf` and bit-exact attribute welding. Buildings have a separate indexed writer for facade layers. Furniture uses `MB` and a model registry inside `props.js`. Landmarks, vehicles and the garage have their own kits for different attribute, material or animation requirements. | Begin by moving model definitions behind existing builders. Compare layouts, winding, normals, UVs and ownership before sharing low-level writers. [Geometry helpers](../../src/core.js) · [Buildings](../../src/buildings.js) · [Props](../../src/props.js) · [Landmark kit](../../src/lmc-kit.js) · [Vehicle kit](../../src/vehicles/vehicle-kit.js) · [Garage kit](../../src/vehicles/garage-kit.js) |
| Batch and resource ownership | Props batch model instances by spatial cell, keep shared geometry and materials, and dispose the tile's instances and unique meshes on drop. Signage uses an atlas, board geometry by shape and artwork, a common post geometry, and tile-owned paint geometry. Vehicle templates have a separate bounded cache with a user count. | Keep ownership with the subsystem that knows whether a resource is shared. Treat the signage split between reusable geometry and per-tile buffers as a reference for nearby families. [Props](../../src/props.js) · [Signage engine](../../src/signage/engine.js) · [Vehicle models](../../src/vehicles/vehicle-models.js) |
| Rendering and restoration | The Three.js path uses precomputed bounds, frozen static transforms, shader warm-up, and optional engine comparisons. The lean engine adds occlusion, a reduced scene walk and a cached static shadow map. Selected world meshes release CPU attributes after upload and rebuild on context restore. Procedural textures and array atlases have their own restoration paths. | Move resource declarations while retaining each current culling, shadow, upload and restoration decision. Resource extraction is separate from changing those policies. [Lean renderer](../../src/engine-lean.js) · [Shader warm-up](../../src/warm.js) · [Performance notes](../PERF-ENGINE.md) · [Texture helpers](../../src/core.js) |
| Worker tasks | The work pool runs named typed-array or canvas jobs for terrain, facade atlas and wall textures. The same task implementations support the main-thread fallback. Terrain building still takes a fixed neighbour input and assembles Three.js geometry on the main thread. | Use the existing pool for measured pure stages after source inputs and output equivalence are established. [Task registry](../../src/tasks.js) · [Work pool](../../src/work-pool.js) · [Terrain task](../../src/terrain-task.js) · [Performance notes](../PERF.md) |

Two ownership details deserve special care. The world part disposer traverses a group and disposes its geometries, which suits tile-owned meshes. Props and signage use a different drop path because their instance buffers can go away while the shared model geometry stays live. In the texture helper, `freeCanvas` registers a repaint callback for reuse and restoration. A new short-lived texture cache would need an explicit way to unregister callbacks before it could safely evict resources. [World part disposal](../../src/world.js) · [Props drop](../../src/props.js) · [Signage drop](../../src/signage/engine.js) · [Canvas textures](../../src/core.js)

## Proposed boundaries

```mermaid
flowchart LR
    Data["Baked tile and provenance"] --> World["World streaming and surface queries"]
    World --> Places["Domain placement"]
    Model["Model definitions and geometry builders"] --> Batch["Domain batches and tile resources"]
    Places --> Batch
    Places --> Game["Collision and gameplay indexes"]
    Batch --> Draw["Three.js and existing rendering policies"]
    World --> Game
```

### Geometry and placement

- **Model definitions** describe reusable object-local shapes, using metres, an explicit origin and a documented facing direction. A definition emits into its existing domain builder. Keep palettes, dimensions, material selection and deterministic variations explicit. Retain the current coordinate convention of east on X, up on Y and south on Z for placement.
- **Placement** resolves world position, heading, level, source identity and eligibility. Continue to use the current world surface queries or the same captured neighbouring tile data. Geographically documented, mapped and inferred records retain their provenance through the bake and diagnostics. Preserve deterministic seeds and iteration order where they control instance names, placement slots or saved state.
- **Tile-dependent geometry** stays with its domain. Terrain, streets, walls and paint need clipped, draped or merged vertices and inherit the existing seam rules. A reusable board, meter or post can be instanced, while each paint polygon must conform to its own surface. Keep existing paint lift, clipping, render order and exclusion rules together with the domain.

### Resources and rendering

| Lifetime | Ownership to preserve |
| --- | --- |
| Shared model, material or texture | The owning domain creates it once per compatible key. Keys include the vertex layout, material or atlas variant and any geometry-affecting LOD. Dispose it only when the domain retires the resource or a bounded cache evicts an unused entry. |
| Resident tile or visible spatial cell | The tile or its subscribed subsystem owns the group, instance matrices, instance colors and unique geometry. Drop detaches the group and releases those allocations. Other tiles keep their existing shared resources and bounds. |
| Player, traffic, pedestrians and other moving objects | Their existing systems own mutable pose, animation and collision state. They can borrow suitable model resources and continue to update their instance data or rig state. |
| Graphics context | The renderer and owning resource subsystem restore from retained data, repaint inputs or the streamer. Keep resources with CPU arrays released after upload on their current rebuild paths. |

Choose batch granularity per domain and camera range. Tile or cell bounds preserve useful frustum and occlusion culling. Preserve material groups, cut-out ordering and dynamic versus static shadow eligibility when moving a factory. Retain shader warm-up and the current Three.js pin. Keep per-frame work out of model factories and use the current streaming budgets for resident construction.

Keep a small domain-local registry while the first families move. A shared lifecycle helper is worthwhile only after two consumers demonstrate the same attach, detach and release rules. Material appearance alone is insufficient to share a resource when its shader hooks, texture, alpha mode, depth policy or per-instance attributes differ.

## Migration order

| Step | Scope | Risk and main exposure | Expected benefit | Acceptance |
| --- | --- | --- | --- | --- |
| 1. Extract one furniture model | Move the meter definition out of `props.js` through its current emitter and registration path. | Low. Moving the registration could change model initialization order or omit a detail. | Demonstrates a factory boundary with one small, visible prop and one normal build path. | The same vertex data, model key, pose, collision proxy and batches through normal gameplay. |
| 2. Repeat in the furniture domain | Select another stable prop family. Move its definitions while leaving placement and collision within streamed props. | Medium. Variants can affect shared random streams, model lookup and stable placement or collision identifiers. | Localizes geometry changes and reveals the small set of builder functions the domain actually reuses. | Shared model resources survive independent tile drops. Stable slot IDs, district variants and instance counts on a repeated route. |
| 3. Standardize resource handling where behavior matches | Define a small registration and release boundary for unique meshes and borrowed shared resources. Try it on one fully owned tile part and one appropriate subscribed subsystem. | High. Early disposal, stale shadow leaves, partial builds or context restore can lose or reupload geometry. | Ownership becomes reviewable at allocation and testable at drop. | Repeated full, low and full transitions, cancellation, and context recovery keep counts bounded and preserve gameplay readiness. |
| 4. Move expensive pure geometry work selectively | Profile a self-contained tessellation or welding pass. Reuse the worker pool and keep material creation and scene attachment on the main thread. | High. Transfer overhead, stale results and a drifting neighbour snapshot can cost time or expose seams. | A measured opportunity to reduce main-thread build work. | Fixed tile inputs produce equivalent buffers and rendered output with workers on and off. Matched drives show a meaningful improvement and similar or lower memory. |
| 5. Revisit batching or rendering policy from measurements | Compare targeted changes in dense streets, open coastline and night or shadow-heavy scenes before adopting a broader atlas, batch or LOD change. | High. Larger batches can degrade culling or shadow refresh. Alpha mode and order changes can alter pixels. | A measured opportunity to reduce submission, shader or geometry work where it matters. | Pass the same footprint and gameplay checks, plus paired desktop and mobile-profile benchmarks. Record results on the tested hardware. |
| 6. Consider input, contact and gameplay boundaries | Choose separate, evidence-backed pilots from the candidates below after the factory and lifecycle work. | Medium for a bounded input adapter. High for anything that crosses physics order, shared vehicle state or progression. | Clearer dependency direction and focused tests around currently coupled behavior. | Preserve device behavior, physics outcomes and progression state under the appropriate replays. |

Keep each step independently reversible. Tile schemas, assets, attribution, material policy and collision authority have separate reasons to change and can advance in their own commits when evidence calls for it.

### Directory layout by stage

| Stage | Proposed location and entry points |
| --- | --- |
| First pull request | Add `src/props/meter-model.js` beside the existing furniture entry point. Keep the public `buildProps(ctx)` export and the current `MB` and `def` ownership. Test through the existing import and browser paths. [Props entry point](../../src/props.js) · [Signage tests](../../tools/build/signage-smoke.mjs) |
| Additional model extraction | Place bounded furniture definitions under `src/props/models/` when there are several. Move the pilot into that folder with its next sibling. Use an explicit import from the existing registry so evaluation and dependencies stay inspectable. Keep signage in its existing catalog, geometry, paint and engine modules. [Props registry](../../src/props.js) · [Sign catalog](../../src/signage/catalog.js) · [Sign geometry](../../src/signage/geometry.js) · [Sign engine](../../src/signage/engine.js) |
| Ownership and streaming pilots | Add helpers under `src/world/` only for responsibilities extracted from `world.js`, such as the ownership of a selected tile part. Keep `createWorld` and `world.onTile` as entry points. Keep props and signage lifecycle code in their respective domains until they demonstrably use the same release contract. [Streamer](../../src/world.js) · [Props tile subscriber](../../src/props.js) · [Signage tile subscriber](../../src/signage/engine.js) |
| Measured worker or renderer work | Keep CPU-only task entry points connected through `src/tasks.js` and the existing worker bundle. Renderer-facing helpers can live under `src/render/` if a measured extraction warrants it. `engine-lean.js` and `warm.js` remain the initial entry points. [Tasks](../../src/tasks.js) · [Worker bundle](../../tools/build/build.mjs) · [Renderer](../../src/engine-lean.js) · [Shader warm-up](../../src/warm.js) |
| Later gameplay pilots | A future `src/input/` may start with a single keyboard adapter. A future `src/physics/` may house shared contact helpers once their callers and axis conventions are characterized. Keep missions and jobs behind their current domain entry points while reducing dependency coupling one feature at a time. [Keyboard and simulation order](../../src/main.js) · [Vehicle contact](../../src/vehicles/vehicle-contact.js) · [Missions](../../src/missions.js) |

## First change to implement

Extract the existing parking meter shape into a domain-local module such as `src/props/meter-model.js`. The module describes the existing base, body, panel and front-facing details through the current `MB` writer. The caller still registers `meter` through the same `def` entry in `props.js`. Reuse the existing writer through the factory input so the initial change can stay inside the furniture domain. Keep eager versus lazy initialization as a separate measurement.

The existing placement branch continues to choose the baked kerb position or the current off-road snap, to evaluate the raised and road masks, and to derive heading from a mapped direction or nearby road. The existing solid collider, tile occupancy, shared material, cell boundaries, culling distances and shadow settings stay attached to that prop. The same model-local +Z defines the front. [Meter model and placement](../../src/props.js) · [Meter import tests](../../tools/tests/test_signage_meters.py)

Use the following checks before merging the pilot:

1. Compare position, normal, color and UV attributes, any index, bounds and triangle counts before and after the extraction. Include the same source tile and seed. Use `?keepgeo` with the tile hash harness where the world upload path releases CPU copies. A meter-specific assertion can inspect the live `prop_meter` instance geometry. [Tile hash harness](../../tools/perf/tilehash.mjs)
2. Visit at least one original mapped meter and one position corrected to a baked kerb. Compare the day and night views from the same camera. Approach from both directions on foot and in a vehicle. Reload and drive across the tile boundary to check batch release, and check that another resident instance retains its shared geometry. [Signage survey](../../tools/build/signage-survey.mjs) · [Signage smoke](../../tools/build/signage-smoke.mjs)
3. Run the production build and compare matched startup and drive runs with fixed viewport, time, weather and browser settings. Capture tile build time, frame P50/P95/P99, long frames, draw calls, triangles and memory. Investigate repeated increases above 3% for frame P95 or startup and above 5% for JS heap, once the change exceeds observed variation. Treat mobile emulation as a viewport and CPU comparison. A physical phone can establish mobile GPU performance. [Build](../../tools/build/build.mjs) · [Existing performance tools](../PERF.md)
4. Repeat a context-loss and restore case and confirm the same meter model renders after tiles recover. Compare one standard renderer run with `?engine=off` to distinguish a resource ownership regression from the lean renderer's scene or shadow handling. [Context handling](../../src/glcontext.js) · [Renderer diagnostics](../PERF-ENGINE.md#commands)

## Later candidates

- **Physics.** `resolveParkedContact` already defines a narrow seam shared by player and traffic. `footBox` and `collideFootTraffic` expose a similar seam for walking. Begin with reproducible tests at contact boundaries and on different elevations. Characterize which calls mutate an actor and which act as probes, and preserve the order of tile collision registration, fixed steps and pose interpolation. Test parked and moving vehicles, sidewalks, bridge levels and tile transitions. [Vehicle contact](../../src/vehicles/vehicle-contact.js) · [Foot collisions](../../src/vehicles/vehicle-contact.js) · [Vehicle contact tests](../../tools/tests/vehicle-contact.mjs) · [Walking smoke](../../tools/tests/runtime-foot.mjs)
- **Input.** Extract keyboard state registration with its matching cleanup after mapping which callbacks own gameplay actions. Preserve repeat handling, focus and editable targets, modifier keys, default browser actions, focus loss and press timing. Record how touch and gamepad currently share or feed state before considering a unified input contract. [Keyboard wiring](../../src/main.js) · [Touch controls](../../src/mobile.js) · [Gamepad](../../src/gamepad.js)
- **Gameplay.** `createMissions` already receives an environment and coordinates separate jobs. A suitable later pilot would narrow one job's dependencies or stabilize its test surface while keeping game mode transitions, map behavior, event ordering and saved identifiers. Vehicle and pedestrian behavior should continue to use tile data and collision queries. Preserve timing between simulation, camera and the separate scene or cockpit passes. [Missions](../../src/missions.js) · [Delivery job](../../src/job-delivery.js) · [Ground guide](../../src/ground-guide.js) · [Game loop](../../src/main.js)

### Example ownership extraction

Today the signage subscriber can infer ownership because its instanced children borrow geometry and its paint meshes own it. The excerpt is from [the signage drop handler](../../src/signage/engine.js).

```js
scene.remove(batch.group);
for (const child of batch.group.children) {
  if (child.isInstancedMesh) child.dispose();
  else child.geometry.dispose();
}
```

In a later lifecycle pilot, register each allocation with the tile batch when it is created. A drop can then release an instanced mesh's own state and any unique paint geometry. A separate engine teardown retains responsibility for the shared boards, posts and atlas. The existing drop guard and counter updates still surround this excerpt.

```js
// When building this tile:
batch.instances.push(boardMesh);
batch.ownedGeometries.push(paintGeometry);

// When dropping the tile:
scene.remove(batch.group);
for (const mesh of batch.instances) mesh.dispose();
for (const geometry of batch.ownedGeometries) geometry.dispose();
```

### Example keyboard adapter

The current listener both records the held key and dispatches immediate gameplay actions. The key-up and blur handlers write the same shared object. The first excerpt is abridged from [the keyboard setup](../../src/main.js).

```js
addEventListener('keydown', event => {
  keys[event.code] = true;
  // Existing camera, placement and controls actions.
});
addEventListener('keyup', event => { keys[event.code] = false; });
addEventListener('blur', () => { for (const code in keys) keys[code] = false; });
```

A later adapter could own listener registration and removal. The existing call site would still own gameplay actions and register in the same order. Touch and gamepad continue to use their current paths for this pilot.

```js
export function bindKeyboard(target, keys, handleActions) {
  function keyDown(event) {
    keys[event.code] = true;
    handleActions(event);
  }
  function keyUp(event) { keys[event.code] = false; }
  function clearKeys() { for (const code in keys) keys[code] = false; }

  target.addEventListener('keydown', keyDown);
  target.addEventListener('keyup', keyUp);
  target.addEventListener('blur', clearKeys);
  return () => {
    target.removeEventListener('keydown', keyDown);
    target.removeEventListener('keyup', keyUp);
    target.removeEventListener('blur', clearKeys);
  };
}
```

The examples are design sketches. The performance and lifecycle acceptance criteria apply once each change has been built and measured.

## Street furniture catalog boundary

The pilot groups eight existing models in one catalog and registers them through the current prop system. The shared primitive builder validates each operation before passing it to the existing mesh writer. The catalog is a synchronous JavaScript module containing data arrays, so the raw development server and bundled game use the same path. Placement, collision, batching and materials continue to use the existing systems. The geometry test compares position, color and normal snapshots against `72ff61f`. [Street furniture catalog](../../src/props/street-furniture.js) · [Primitive model builder](../../src/geometry/primitive-model.js)

Recipes express stable dimensions, colors and ordered operations such as a box, face or prism. Keep model-local coordinates in the catalog and world coordinates in the existing tile records. A new cabinet variant needs a catalog entry with its box dimensions and finish. A new part type needs one reusable operation in the builder.

JavaScript owns behavior and algorithms, including signal animation and procedural façade generation. Detailed static meshes can use GLB through an existing loader where it fits. Check both loading paths before changing the catalog's file format. They should validate the same data without requiring per-object requests.

| Family | Catalog inputs | Existing runtime owner |
| --- | --- | --- |
| Furniture | Local parts, palette and later a collider preset | Prop registry and tile placement |
| Vehicles | Body profile, wheelbase, wheel placements and a physics preset key | Shared vehicle model code, with traffic and player controllers attaching their own behavior |
| Signage | Shape, size, graphic key and support type | Sign catalog, atlas, placement and tile batches |

Use the family that already owns a resource to register it. The primitive builder can serve a vehicle body without owning steering. The signage adapter can compile a board recipe with atlas coordinates without coupling the board to a vehicle or introducing a second renderer.

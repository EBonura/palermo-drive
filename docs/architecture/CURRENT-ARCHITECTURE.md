# Palermo Drive runtime architecture

This audit describes the browser runtime on `feature/gameplay-e-diagnostica` as inspected on 2026-12-01. The source paths and symbols are the entry points for tracing behavior. See [the world format and bake notes](../TILES.md) for asset provenance and [the engine measurements](../PERF-ENGINE.md) for historical rendering experiments.

## Consolidation phase 2 entry points

- The world streamer owns the surveyed paths. The terrain worker receives clipped coordinate and offset views in a shared backing buffer. The sliced fallback reads the original tile paths and uses the same edge rasterizer, distance field and vertex writers. The city horizon and hill meshes share request and geometry disposal code in [context.js](../../src/context.js).
- The traffic graph reuses a stamped routing workspace and priority queue across forward and reverse searches. The vehicle model catalogs carry the traffic records beside their model geometry, and the vehicle-contact module owns the projection and level rules shared by parked, moving and pedestrian contact.
- The pedestrian atlas owner handles both procedural and LPC uploads. The vehicle batch builders write into final material buffers and retain their original vertex order. The vegetation catalog owns lookup and shared geometry for both scenery trees and props.
- The wallet HUD owns hit rewards from payout through presentation. The mission engine owns objective and completion transitions, and the route guide provides the shared sampled-track code for races on land and water.
- Street surfaces, wall streaks, prop debris and audio cues use JSON recipes. Their painters and audio operators preserve the original order of seeded draws and calls.

The [consolidation measurements](PERFORMANCE-BASELINE.md#consolidation-phase-2) record scope, byte counts and paired checks.

## Small-asset authoring

- Fence panel style, paint dimensions and guardrail rows belong to the fence profile. The shared panel factory supplies both streamed instances and Inspector previews and reuses two geometry layouts across five styles. [Fence profile](../../assets/definitions/infrastructure/fence-profile.json) [Panel builder](../../src/fence-panels.js)
- The vegetation entries contain growth recipes, including the forest LODs. Props, the world streamer and the Inspector share the cached geometry from the existing vegetation builder. [Urban plants](../../assets/definitions/vegetation/trees.json) [Forest LODs](../../assets/definitions/vegetation/distribution.json)
- The garage catalog owns accessory assemblies and mount requirements. The player rig picks eligible recipes for the selected vehicle and keeps the existing garage save identifiers. The Officina catalog entry feeds the indexed `Bake` path for its fixtures and furnishings. [Garage catalog](../../assets/definitions/vehicles/garage-catalog.json) [Officina furnishings](../../assets/definitions/props/officina-furnishings.json)
- Mission food vendor entries own the static cart and kiosk geometry, materials and footprints. The mission lifecycle owns NPCs, dialogue, payment and opening hours. Both gameplay and the Inspector use the vendor builder. [Vendor catalog](../../assets/definitions/commerce/food-vendors.json) [Vendor builder](../../src/food-vendors.js)

## Performance as a permanent constraint

Performance is an architectural constraint throughout feature design and maintenance, not a later polish pass. A feature is not complete merely because it works on one desktop scene; its ongoing CPU, GPU, memory, upload, loading and thermal costs must be bounded and its claims measured at the scope they describe.

- Prefer shared/merged geometry and materials, instancing for repeated objects, and existing texture atlases over per-object resources or duplicate canvases. Keep any cache bounded; when resources can outlive a caller, make ownership and reference-counted release explicit.
- Create expensive views and supporting resources lazily when their mode is entered. The cockpit is one current example; hidden optional views should not impose their full rendering cost on the normal exterior view.
- Do not allocate in per-frame paths or issue repeated uploads. Reuse scratch storage, update only dirty ranges or changed textures, and do not set GPU update flags when the underlying content has not changed. A measured exception must have a documented reason; a source-level pattern is not itself proof of a frame-time improvement.
- Quality tiers should shed optional visual cost progressively. They must preserve core control, simulation, collision and access to essential gameplay/UI functions; do not make a game action disappear to meet a rendering budget.
- Every performance claim must state the build/revision and dirty-worktree status, hardware and browser/render backend, real device versus emulation/throttling, mode and scene, viewport/DPR/quality settings, warm-up and sample duration/count, and the reported statistic and spread. Keep screenshot checks, whole-frame timings and component attribution separate. See [the measurement contract](PERFORMANCE-BASELINE.md#measurement-contract).

## Boot and composition

```mermaid
flowchart TD
    Dev["Source index.html and data scripts"] --> Main["src/main.js"]
    Build["Production index.html and binary loader"] --> Main
    Main --> Render["WebGL renderer, city scene and camera"]
    Main --> Shell["UI, input, settings and audio"]
    Main --> World["World streamer and spatial queries"]
    Main --> Game["Vehicle, walk, traffic, crowd and missions"]
    World --> Tiles["Manifest and 500 m tiles"]
    World --> Clients["Full and drop subscribers"]
    World --> Pool["Optional worker pool"]
    Pool --> Tasks["Terrain, atlases, wall textures and canvas probe"]
    Game --> Frame["Fixed player steps and frame updates"]
    World --> Frame
    Render --> Frame
```

- In the source tree, [index.html](../../index.html) loads classic data scripts and the Three.js import map before evaluating the module entry. [core.js](../../src/core.js) reads `window.PALERMO_DATA` at evaluation time and exports the geographic projection, terrain sampler and shared world callbacks. Coordinates are metres, with positive x east, positive z south and y up.
- The default [build](../../tools/build/build.mjs) emits a hashed application module and a separate hashed module worker. The generated entry waits for the critical blob decoder to install its globals before evaluating `main.js`. [The runtime loader](../../tools/build/runtime/loader.js) also wraps `window.fetch` for standard world manifest and tile URLs, requesting their binary counterparts and presenting decoded objects through a response-like `.json()`. Normal play gives the incremental decoder time between slices. A covered transition can drain the decoder in the same turn. The source server uses JSON directly.
- [main.js](../../src/main.js) is the composition root. Evaluation creates the WebGL renderer, sky, lights and viewport callback, then wires the world, vehicle, tile props, traffic, pedestrians, signage, missions, minimap and optional online session. These modules share the player record, scene, camera and world queries through explicit constructor arguments. `core.hooks` provides a second integration surface for terrain, structures and special driving surfaces.
- The same scene serves title, play and pause. The Garage supplies a separate scene and camera. Loading holds the title camera while the streamer builds the first view. `waitForCity` looks for two consecutive frames with no visible work and has a 25 s cap. A start selected by the shell calls `placeStart`, which requests destination tiles, then snaps the car to a road when full detail arrives. Its UI promise has a 12 s fallback.

## Frame, simulation and presentation

| Phase | Current work and ownership |
| --- | --- |
| Animation entry | `renderer.setAnimationLoop` advances the performance controller and optional recorder. A processed frame clamps elapsed simulation time to 0.1 s. The Garage path resets the accumulator, advances the Garage and renders that scene. |
| Fixed player simulation | In play, `main.frame` saves the previous pose and consumes 1/120 s steps. Vehicle and pedestrian movement are separate branches. The driving branch applies traffic, crowd, online, roadwear, prop and abandoned-vehicle contact, then surface grip when height and water allow it. The walking branch uses wall, height, traffic and prop footprint queries with a pedestrian radius. |
| World actors | Traffic has its own 1/30 s accumulator in [traffic.js](../../src/traffic.js), with reduced control frequency for distant vehicles. [Pedestrians](../../src/pedestrians.js) separate movement from the later camera-dependent instance write. Both update on the title flyover and suspend during pause. Missions, collectibles and several world activities advance only in play. Audio mixing, network housekeeping and other frame callbacks have their own pause gates. |
| View and streaming | `drawBlend` temporarily interpolates the player pose for visuals and camera, then restores simulation values. Camera selection covers the title, free or capture cameras, and the vehicle or walking view. The camera drives actor draw selection and world demand. Streaming can therefore continue during a city pause or flyover. |
| HUD and rendering | After world and cloud updates, the frame draws HUD, minimap and ground guide. Gameplay can render cockpit displays or mirrors before the main view. [The rendering hooks](../../src/engine-lean.js) wrap scene render lifecycle, with transient visibility changes restored after draws. |

`game.state`, the vehicle's live `car` record and mutable collections such as `mapMarkers` and `mapRoute` are shared integration points. Vehicle entry, exit and swaps in `main.js` transfer visible ownership and collision state between the active vehicle, street traffic, streamed parked props and the bounded list of abandoned vehicles. The prompt rechecks distance, unobstructed approach and target identity when the player acts. Changing this work's order can change a collision result or which actor state a camera, route planner or network packet reads.

## Streamed map and lifecycle

[The current world manifest](../../world/manifest.json) indexes 1,122 tiles with a 500 m edge. It also supplies coast and island outlines, background heights, bounds, spawn data and landmarks. [world.js](../../src/world.js) maintains resident tiles, a bounded parsed-tile cache, a request queue and generator-based build tasks. The camera or a pending teleport supplies the focus. Demand is recomputed on a half-second cadence, after movement beyond 30 m, or when an explicit change forces it. Visible pending work affects loading readiness.

| Lifecycle step | Effects exposed to other systems |
| --- | --- |
| Fetch and prepare | A tile's payload, nearby data and elevation inputs become available to staged builders. Fetch or worker completion resumes queued construction. The world exposes read-only tile queries to map consumers. |
| Low detail | Low-detail terrain and buildings provide render coverage while expensive nearby pieces are pending. The separate far-city representation fills the distance and hides its overlapping cells as tile coverage becomes available. |
| Full detail | Nearby masks, terrain and street mesh, road paint, structures and detailed buildings are built in stages. The public `world.onTile` event `full` runs after the full-detail state is set. New subscribers immediately receive a replay for already full tiles. |
| Consumers | Traffic queues the tile's roads into its directed graph. Walking crowds build spatial indices and nearby walkability masks. Props enqueue a generator and later attach their instance batches and collision slots. Signage uses the same event to build its tile's sign and paint batches. Tile visibility readiness and completion of every deferred consumer are distinct conditions. |
| Downgrade and release | `drop` is emitted before full-detail registrations and visual parts are removed. A downgrade keeps low visual coverage. A release stashes eligible decoded data, restores distant coverage and clears physical and visual residents. `emit` deduplicates public events against the set of full tiles, so releasing an already downgraded tile leaves its consumers alone. |
| Context restoration | The canvas handler pauses active driving, increases build urgency and asks the world to release and rebuild residents whose CPU-side geometry arrays were discarded after upload. Far meshes are rebuilt. Driving resumes after a stable visible queue or the recovery timeout. [glcontext.js](../../src/glcontext.js) also handles a context that remains lost. |

Map functions have separate ownership. [minimap.js](../../src/minimap.js) borrows decoded tile data, caches 2D tile pieces and overlays player pose, route and markers. `upgradeOne` limits detailed repaint work to one piece per frame, and the visible map can skip unchanged draws. The shell's start selector uses the same world coordinates. [ground-guide.js](../../src/ground-guide.js) presents the mission or follow route in the world. [route-guide.js](../../src/route-guide.js) accepts baked routes and destinations, follows progress, and reroutes against the resident traffic graph when its off-route thresholds are reached. Fixed race routes retain their given line. An unloaded destination uses the known graph toward its location as coverage grows.

The city scene and its subscribers live across starts and stops in the same page. Tile disposal releases per-tile registrations and resources. Page-owned material and texture pools can outlive individual tiles. The signage engine also exposes `dispose` for its subscription, tile resources, shared atlas and optional diagnostic UI.

## Worker boundary and dynamic entry points

[work-pool.js](../../src/work-pool.js) starts module workers lazily. Its default capacity is the reported hardware concurrency minus one, bounded to one through four. `workers=off` forces the fallback and `workers=N` is a diagnostic override. [worker.js](../../src/worker.js) receives a task name, ID and payload, invokes the shared task registry and replies with a result or error. Typed-array buffers can transfer ownership in either direction. A queued task with an aborted signal is removed. An executing task can finish in the worker after the caller has abandoned its result.

| Task | Caller and return boundary |
| --- | --- |
| `terrain` | `world.terrainMesh` sends numeric lattice, tint and field inputs. The worker produces packed vertex and field arrays. The city owns the Three.js meshes and uploads. The caller reconstructs a transferred height lattice when the task result is unavailable and falls back to the local terrain builder. |
| `atlas` | [buildings.js](../../src/buildings.js) requests bounded facade atlas slices. The page assembles returned layers into its own texture resources. |
| `walls` | [wall-tex.js](../../src/wall-tex.js) requests individual wall texture layers and caches them on the page. |
| Worker canvas probe | [work-pool.js](../../src/work-pool.js) caches one canvas comparison for buildings and walls. [taint.js](../../src/taint.js) flags text and clipping operations for painting by the page. |

The worker has an `OffscreenCanvas`-backed `document.createElement` shim. [tasks.js](../../src/tasks.js) is shared by the worker and the deferred main-thread fallback. A worker startup or process error disables the pool and requeues outstanding tasks through the fallback. An individual task error delivered in a worker reply rejects that task. Simulation, UI, route decisions and renderer calls remain on the main thread.

Runtime evaluation paths include optional online initialization (compile flag and `p2p=off`), city landmark factories, the ground route guide, job modules and driver portrait composition. The mission director starts each job module at setup with its own error handler. Diagnostics add `footdebug`, `bench`, `rec`, and the debug-only sound hook. Dynamic evaluation and network transfer are separate timing boundaries. The standard build bundles application modules together, and `--split` is a build experiment that emits real application chunks. The worker remains a separately loaded bundle. [Mission composition](../../src/missions.js)

### Vehicle, traffic and world ownership

- The player rig builder combines compiled assemblies and `assets/vehicles/` profiles with the shared kit. Garage save logic owns the selected livery, options and purchases. The garage preview, gameplay and Asset Inspector use the same rig construction. Classic and rolling driving remain in their respective controllers. [Vehicle models](../../src/vehicles/vehicle-models.js) [Garage state](../../src/vehicles/garage.js)
- The traffic model factory produces moving, parked and police variants. Traffic owns agent lifecycle and route-following state, the road graph owns connectivity, and public transport keeps its distinct route and articulation rules. [Traffic models](../../assets/traffic/models.js) [Traffic runtime](../../src/traffic.js) [Trams](../../src/trams.js)
- The composition root supplies start definitions and integrates systems. The streamer owns tile fetch, LOD, collision registration and tile-owned geometry. The worker and fallback share terrain field algorithms. The direct 2D start map loads its manifest before 3D scenery is needed. [World](../../src/world.js) [Terrain task](../../src/terrain-task.js)

[Runtime diagnostics](../../src/diagnostics) house the coordinate HUD, canvas tally and optional recorders. `main.js` still loads the WebGL recorder and canvas tally before renderer initialization. The `?bench` and `?rec` panels retain separate hashed production chunks, loaded only when selected by the query string. The build also resolves the prior source locations when it builds an archived checkout with `--src`. The worker canvas probe belongs to texture preparation, and the adaptive quality controller remains part of rendering.

## Side effects and measured hot paths

- **Page state.** Startup and module evaluation register window, input, resize, visibility and context event handlers. UI, options, missions, Garage progress and collections have browser storage integration. [cloud-save.js](../../src/cloud-save.js) starts a separate timer and page lifecycle handlers, then uploads eligible snapshots of its storage allowlist. [playlog.js](../../src/playlog.js) uses its own visit-scoped telemetry path and opt-out. [online.js](../../src/online/online.js) prepares its UI at initialization, with relay connection gated by player consent. [Audio recovery](../../src/audio-recover.js) prewarms after the first load and `pd-gesture` activates gameplay audio.
- **City build and unload.** Tile request, binary decode, neighbor masks, terrain and building stages are separate costs. The main thread can yield between build steps. A single mask operation, polygon triangulation, mesh upload or synchronous `full` subscriber may occupy a whole step. The current [signage engine](../../src/signage/engine.js) constructs per-tile instance and paint batches in that callback, then removes them on `drop`. Parking geometry also affects the separate parked-car build in [props.js](../../src/props.js).
- **Resident simulation.** Traffic builds edges across tile seams in slices. Reachability recomputation after graph changes and incremental transit reprojection happen on the main thread. During normal updates, traffic builds occupancy and checks nearby parked vehicles. The crowd updates walkability and writes only the selected instances. Fixed player steps may call several collision systems in one animation frame. These are source-confirmed execution paths with costs that vary with the resident actors and motion.
- **Presentation.** The current renderer may run city, shadow, cockpit, mirror and post-processing passes. Draw counts depend on the enabled views and visible content. The lean renderer also maintains occluder, visibility and draw bookkeeping associated with streamed parts. The minimap uses a separate 2D presentation path with tile caching and draw suppression.

The December signage verification used browser startup and frame measurements, the city and curb smoke cases, and walking and bridge smoke tests. The baseline tool logged startup medians of 21.46 s for ready and 20.46 s for visible tile completion across three desktop runs on the current Windows host. Its static scene samples recorded startup/build step maxima above 100 ms in several locations while settled desktop frame P95 ranged from 16.8 to 33.4 ms. Those measurements identify load spikes and differences by scene. They provide no per-function CPU attribution. The attempted GPU attribution probe did not produce usable timings. Older subsystem profiles and rendering measurements are available in [PERF.md](../PERF.md) and [PERF-ENGINE.md](../PERF-ENGINE.md), with different hardware and scenarios.

## Runtime consolidation after 077719d

The world shares roof-solid selection between low-detail geometry and collision registration. The geometry mesh builder supplies uniform vertex-color conversion to landfill and mission scenery, while the existing random module supplies the ordered weighted selector used by generic buildings and props. The vehicle, garage and driver modules now reside under `src/vehicles/`; imports point directly to them. The vehicle builder shares paired side-sticker emission. The day/night system shares its lamp-disc painter, sea and wake code reuse shared math helpers, prop placement shares a walkable-ground predicate, and the UI shares turntable entry and nearest-quarter selection.

This is an incremental consolidation, not completion of the broader engine simplification. Specialized scenery and vehicle accessories, traffic and pedestrian algorithms, and the remaining generic roof and facade paths still require investigation. Similar spatial grids, point-to-segment calculations and roof triangulators were retained because their numeric ordering or contracts differ. The landmark migration remains paused at the Arco di Cuto checkpoint; detailed performance campaigns remain paused.

The AST inventory uses the same production scope as the preceding audit. Against `077719d`, production JavaScript remains at 308 files; physical lines are 82,133 to 82,156, code-token lines 70,905 to 70,919, normalized bytes 6,733,467 to 6,732,683, decision nodes 34,231 to 34,211, exports 1,119 to 1,121, and eager edges 895 to 902. The audit reports zero unresolved references and zero eager or potential cycles. Asset JSON remains 98 files and 2,977,646 normalized bytes; the four generated data modules remain 9,570,149 bytes. These figures show a small reduction in source bytes and decisions, not the substantial executable-code reduction requested. The 21 vehicle files are relocations, not removed modules; no specialized constructor was retired.

Validation for this increment: the production build and the complete JavaScript/Chrome runner passed; the latter was started before the final sea helper change, which was separately checked against a 110-frame baseline wake trace. All 88 Python tests passed. The dependency audit found no violations or cycles. The 1,123 built world files match the prior build by SHA-256, and the core binary retains digest `8eb33aa227`. Roof selection was compared for 173,952 real-tile building cases; weighted selection and uniform geometry coloring were independently compared. These checks do not replace fresh Centro and Mondello screenshot comparisons or a complete multiplayer and mobile interaction audit.

## Traffic exterior increment

The existing traffic geometry builder now adds bounded exterior details to the shared hatchback bodies, while the public traffic profile adds door frames and other details to the taxi, van and city bus. Parked hatchbacks and vans use the same construction paths; the team bus inherits the city bus geometry. All details remain in the existing opaque vertex-colour geometry, without new per-detail meshes. The Inspector can summarize public, special and tram profiles, but does not yet preview those full models. See [vehicle inventory and measurements](VEHICLE-INVENTORY.md) for scope, costs and limitations.

This increment does not implement transparent traffic glazing, visible enclosed interiors, legible plate text or a new LOD. Those require separate rendering and visual validation. The complete JavaScript/Chrome runner stops at the player-rig snapshot with the pre-existing local player-builder modifications; its remaining tests are not claimed as passed. Targeted traffic, public exterior, Garage, tram, Inspector, asset compiler, vehicle lifecycle and 21-preset checks passed. The production build emitted 1,123 world files and core `8eb33aa227`; the 265 landmark descriptor test passed. Python ran 88 tests with one skipped. The module audit reported no violations or cycles.

## Vehicle authoring and cockpit profiles

The subsequent bus and cockpit pass keeps simulation separate from authoring. The traffic asset builder consumes validated vehicle profiles for hatch trim, bonnet and trunk seams, the shared police sedan kit, and bus interiors, wheels, glazing and plates. City and team buses share the build recipe. Their opaque bodies include static occupants; a separate transparent batch shares each model's instance transform buffer and count. Street takeover, abandonment and reentry use the existing vehicle extras mechanism to retain glazing and destination boards.

The camera-space cabin and device layouts live in `assets/vehicles/cockpit-cabins.json` and `assets/vehicles/cockpit-displays.json`. The cockpit overlay assembles geometry and material references from these profiles; canvas painters, navigation, radio, steering and mirror renders remain executable. The player rig and Garage customization formats are unchanged. See [vehicle authoring ownership](DATA-DRIVEN-MIGRATIONS.md#vehicle-authoring-and-cockpit-profiles) for the profile map.

## Three-door city bus

The public-traffic profile defines three double-leaf doors on the right side, with boarding arrows on the front door and no-entry symbols on the other doors. The builder derives lower side panels, frames, signs and transparent door panes from one layout. The openings clear the unchanged wheel anchors; seat and handrail placement avoids the rear access. Yellow, orange, blue and black are selected once at spawn from the traffic preset. The team bus keeps its distinct palette.

Bus wheel vertices carry local pivots and front-axle flags. The existing traffic material applies per-instance wheel spin and front steering in its vertex shader; body, tyres and rims remain in one opaque batch. Signed distance and physical radius drive spin. The street takeover uses its own instanced wheel attributes and preserves them when parked or reentered. These are visual-only changes: routes, collision circles and vehicle dimensions remain unchanged. The shadow depth material does not currently reproduce wheel deformation, and transparent sorting for overlapping buses still requires device testing.

## Shared Gameplay Engines (Interaction, Mission, Audio Profiles)

- **Interaction Engine** (`src/interaction-engine.js`, `assets/gameplay/interactions.json`):
  - Declarative interaction definitions (`vehicle-enter`, `vehicle-exit`, `vehicle-steal`, `vehicle-door-fl`, `vehicle-door-fr`, `vehicle-hood`, `vehicle-trunk`, `character-talk`, `collectible-pickup`, `mission-start`, `garage-enter`) with priority, distance, required/forbidden state guards, and explicit action registry (no executable code in JSON).
  - `resolveVehiclePartTarget(playerPos, vehiclePos, vehicleYaw, partsController)` enables independent exterior door, hood, and trunk interaction integrated into `src/vehicles/vehicle.js` (`api.getNearestPartPrompt`, `api.interactNearestPart`).
- **Mission Engine** (`src/mission-engine.js`, `assets/gameplay/mission-objectives.json`):
  - Shared state machine (`available → starting → active → paused → completed | failed | cancelled`), declarative objective types (`reach-location`, `collect-item`, `deliver-item`, `timed-objective`, `complete-interaction`, `return-to-start`), frame-rate independent countdown timers, and idempotent single-payout reward distribution.
- **Audio Profiles & Scoped Handles** (`src/audio-profiles.js`, `assets/audio/profiles.json`):
  - Deep-frozen static audio profiles for vehicle horns, sirens, interactions, and mission cues, paired with `createScopedAudioHandle(onStop)` for guaranteed cleanup on owner disposal.
- **Contextual UI Consolidation** (`src/vehicles/vehicle-prompt.js`, `tools/ui-demo.html`):
  - Vehicle interaction prompts now use `Component` from `src/ui/components.js` with targeted DOM updates; `tools/ui-demo.html` includes a Gameplay & Mission Preview section built with real `UI` components.

## Production Integration & Character Engine (2026-12-01)

- **Interaction Engine (in production)**:
  - `src/main.js` instantiates `createInteractionEngine` and wires `vehicle.getNearestPartPrompt` / `vehicle.interactNearestPart` (`KeyO` on foot + click on `vehiclePrompt`) without overriding vehicle entry (`KeyQ`), theft (`KeyE`), or mission prompts.
  - `src/vehicles/vehicle.js` imports `resolveVehiclePartTarget`.
- **Mission Engine (in production)**:
  - `src/job-hit.js` and `src/job-quiet.js` use `createMissionEngine` for state transitions (`active`, `completed`, `failed`, `cancelled`), countdown tracking, and idempotent single-payout reward distribution.
- **Audio Profiles (in production)**:
  - `src/horn.js` and `src/vehicles/vehicle-audio.js` use `getAudioProfile` and `createScopedAudioHandle` for profile-driven horn pitch/volume/maxDuration and clean disposal silencing.
- **Character Engine (in production)**:
  - `src/character-engine.js` + `assets/characters/animation-profiles.json` provide declarative animation profiles (`idle`, `walk`, `run`, `sit`, `drive`, `talk`), `evaluateCharacterAnimation`, `selectMovementAnimation`, and `createCharacterInteractionBridge` (with `unloadTile` and `dispose` cleanup).
  - `src/pedestrians.js` uses `CHARACTER_ANIMATION_PROFILES`, `evaluateCharacterAnimation`, and `selectMovementAnimation` across crowd, wheelchair, scripted, and beachgoer rendering.

## Building Engine, Texture Engine & Expanded Runtime Integration (2026-12-01)

- **Building Engine (in production)**:
  - `src/building-engine.js` + `assets/buildings/building-profiles.json`: 5 declarative generic building archetypes (`traditional-residential`, `liberty-palazzo`, `modern-apartment`, `commercial-ground`, `coastal-villa`), `resolveBuildingProfile`, `createFloorGridLayout`, `createOpeningRowLayout`, `createRoofProfileSpec`. Integrated in `src/buildings.js`.
- **Procedural Texture & Material Engine (in production)**:
  - `src/texture-engine.js` + `assets/textures/texture-profiles.json`: 7 declarative texture & typography profiles (`plaster-wall`, `tufo-stone`, `shutter-wood`, `shop-sign`, `road-sign`, `license-plate`, `bus-led`), shared Canvas 2D primitives (`drawRoundedRect`, `drawFramedPanel`, `drawFittedText`, `drawRepeatedBands`), and LRU-bounded `createMaterialRegistry` with automatic `.dispose()` on eviction/cleanup. Integrated in `src/wall-tex.js`.
- **Expanded Mission & Audio Production Coverage**:
  - `src/job-delivery.js` migrated to `createMissionEngine` (multi-step `pickup-order` → `deliver-order`, countdown timer, idempotent reward payout, `pd-drowned` / `stop()` cleanup).
  - `src/city-audio.js` integrated with `ambient` profiles (`street`, `market`, `sea`, `churchBell`) and `createScopedAudioHandle` disposal.

## Deep Architectural Consolidation & Material Safety (2026-12-02)

- **No new engines added**: deepened production adoption of existing shared engines across `src/job-wanderer.js` (`createMissionEngine`, 4 production mission callers total), `src/stadium-audio.js` (`getAudioProfile('ambient', 'stadium')` + `createScopedAudioHandle`, 4 production audio callers total), and `src/cockpit-display.js` (`drawRoundedRect` from `src/texture-engine.js`, 2 production texture-engine callers total).
- **Ref-counted Material Registry safety** (`src/texture-engine.js`, `src/wall-tex.js`): upgraded `createMaterialRegistry` with `acquire`/`release`/`refCount` so LRU eviction only disposes entries with `refCount === 0`, preventing active shared materials from ever being disposed while still referenced.
- **Verified Production Build**: `node tools/build/build.mjs` exited `0` (`core.8eb33aa227.bin`, `1,123` world files, `app.6d7df52ecd.js` `5,518.8 KB` raw / `1,863.6 KB` gzip).

## Parked two-wheel lifecycle (working tree, 2026-12-02)

`src/vehicles/parked-two-wheelers.js` reuses existing procedural scooter-prop positions from the props physics grid as approximate gameplay parking; these positions are not asserted to be official facilities. Every 500 ms during play, `src/main.js` refreshes up to 12 full replacement rigs within 35 m. A deterministic coordinate hash chooses one of the eleven models, and the original prop's instance color supplies the frame color. The original prop remains the collision owner while its visible instance is hidden. Existing access checks include these records and exclude the source collider from the reach probe; taking one removes the prop collider and transfers model, color and pose into the player vehicle path.

The replacement rig owns its geometries, materials and spoke instance buffers and is disposed when it leaves the active set or its source tile unloads; a live source prop is restored when no replacement is displayed. The source prop's taken coordinate is retained in memory across tile unloading and reloading, but is not saved across game sessions. An abandoned active two-wheeler has its own rebuilt visual and retains its model and builder options in its in-memory record. This does not establish save or multiplayer compatibility, suitable clearance at every procedural location, rider positioning, or a completed mount/dismount loop in browser gameplay. Full rigs add rendering cost; mixed-density performance has not been measured. The normal NPC traffic system does not yet spawn these eleven two-wheel models.

## Cockpit and display runtime

The current camera-space car/bus cabins, navigation phone, radio tablet and shared mirror render target are described in [Vehicle Cockpit and Display Architecture](VEHICLE-INTERIORS.md). Its source-path inventory is distinct from the dated exterior/interior history above: screenshots and smoke checks establish only their stated views and assertions, not visual parity or a cockpit-specific performance budget.

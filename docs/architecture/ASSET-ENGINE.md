# Asset definitions and runtime ownership

The [data-driven migration register](DATA-DRIVEN-MIGRATIONS.md) records current family coverage and equivalence checks.

The functional starting point is `f36414b`. Asset definitions describe reusable model-local data. Existing streamed tile records carry geographic positions and headings. The prop registry retains ownership of material selection, collision proxies, shared geometries and tile instances.

```mermaid
flowchart LR
  JSON["Authoring JSON"] --> Compile["Validate and compile"]
  Compile --> Module["Generated ES module"]
  Module --> Registry["AssetRegistry"]
  Registry --> Factory["AssetFactory"]
  Factory --> Mesh["Shared primitive mesh builder"]
  Mesh --> Models["Existing model and material tables"]
  Module --> Inspector["Local Asset Inspector"]
  Tiles["Streamed tile records"] --> Placement["Catalog placement"]
  Registry --> Placement
  Placement --> Collision["Existing tile collision state"]
  Placement --> Batches["Cell-based instancing"]
  Models --> Batches
```

## Foundation contract

Each definition has a lowercase `id`, a `schemaVersion` currently equal to 1, a `category` and a `generator` identifier. `dependencies` is an optional list of distinct asset IDs. `variants` is an optional object whose keys identify variants and whose values replace existing category fields. Asset identity, dependencies and the generator stay fixed across variants.

`AssetRegistry` validates a complete set in two passes and stores immutable copies. Category validators own semantics such as dimension or collider requirements. Duplicate IDs, unavailable dependencies and dependency cycles fail with source, asset and field information. `get(id, variant?)` resolves a definition, `has(id)` checks registration and `byCategory(category)` enumerates base definitions. `AssetFactory.create(id, variant?)` dispatches a resolved definition to a generator supplied by the owning system.

The foundation performs no rendering and owns no GPU resources. Geometry, coordinate conventions, deployment and runtime integration will be specified by each migrated category. Furniture is the first category. Vehicles, signs, buildings and roads continue to use their existing implementations until their own migration passes characterization.

## Street furniture

The source catalog under `assets/definitions` contains bench, bollard, cabinet, fontanella, hydrant, meter, phone and postbox. Geometry is model-local, in metres, with Y up. Primitive operands follow the shared mesh builder. The registry resolves material dependencies and variant overrides before registration. A prop material selects the existing shared standard or double-sided material and its instance tint policy.

Placement matches the tile item's `k` to `placement.kind`. Anchors cover the existing sidewalk snap, free placement outside buildings and the meter's baked kerb checks. Orientation rules cover fixed, random, wall alignment, supplied heading and road-facing placement. Occupancy and clearance use the existing tile occupancy functions. Collision data selects existing solid, bend or movable object behavior and supplies its dimensions and thresholds.

The existing prop renderer batches objects by model and cell. The catalog shares matching recipes within registration. Tiles own their instanced meshes and collision state. Shared buffer geometries and prop materials stay in the model tables across tile unloads.

The executable [planter fixture](../../tools/tests/fixtures/asset-planter.json) combines two boxes, one material reference and a solid circle. A tile item containing `{"k":"test_planter","x":2,"z":3,"assetVariant":"wall-facing"}` selects its variant. The fixture verifies the changed wall orientation, occupancy and collider radius alongside shared geometry. The same file includes a wider collision footprint variant of the migrated cabinet. Both additions are loaded by tests.

## Composed models

A composition lists primitive recipes, references to catalog assets, or nested groups in authored order. Reusable components live alongside the other definitions and use the same registry, compiler and primitive generator. Start with `assets/definitions/props/cafes.json` for layouts that reuse the same table and chair. The stone table variant in `assets/definitions/components/street-furniture.json` is selected by reference. Dimensions are in metres and rotation angles are in radians.

Parameters use typed scalar defaults and explicit references such as `{"param":"seatColor"}`. A component can supply overrides to its referenced asset, select a variant, or include a conditional child. Declare referenced component and material IDs in the definition's dependencies. Local transforms, attachment anchors, repeated offsets and mirror axes are data fields.

The composition builder aggregates static geometry by material. It returns movable components with independent transforms and anchors. The street furniture adapter uses the static single-material result with the existing instancing, placement and collision tables. Other runtime systems can consume the movable outputs when they add the associated behaviors.

The inspector supports component and variant selection, subtree isolation and local and model-space transforms. Selecting a component shows its bounds, pivots and anchors. Export downloads the resolved definition in the catalog's array format. It retains the ID and references from the selected definition.

The [reading nook fixture](../../tools/tests/fixtures/composed-reading-nook.json) adds a new prop and a `covered` variant entirely through data. Its test registers the fixture with the production catalog adapter and places both variants through the normal furniture placement entry point. The covered version adds a support, a canopy and a matching collider.

The current catalog has 164 definitions, including 84 props, four parked vehicles, 34 reusable architectural and composition components, and a shared vehicle front assembly. The 16 composed props are the two café layouts, the market stand and umbrella, seven planters and pots, the bench, the parking meter and three lamp models. The [architectural library](ARCHITECTURAL-COMPONENTS.md) covers columns, arches, balconies and stairs. The inspector can edit a profile and its parameter defaults in memory, preview the geometry and authored plinth footprints, and export the resolved definition.

### Definition and geometry lifetime

The compiler emits deeply frozen definition literals. The registry shares those literals and their nested arrays. Resolving a variant allocates a shallow record for its overrides. External authoring inputs remain caller-owned and the registry takes immutable snapshots of them. In ten alternating, post-GC Node trials on the 45-definition catalog, fifty retained registries per trial cost 159–163 kB each with copied inputs and 14–16 kB each with shared compiled inputs. These are incremental registry sizes. The application also retains the original compiled catalog.

Furniture registration creates a short-lived composer. Its raw triangle arrays, resolved recipes and assembly caches can be collected once registration returns. The model table keeps the final buffer geometries, the material table owns shared materials, and streamed tiles own instance buffers. The Asset Inspector runs in its own document and requests diagnostic trees with independently owned preview geometries.

Run `node tools/build/asset-bench.mjs --baseline 2242da8` from the repository root for the CPU benchmark. It alternates both revisions and reports separate measurements for catalog compilation, registration, cold geometry, assembly, instantiation and disposal. Compare the focused café measurements for equivalent geometry. Full-catalog measurements include the additional definitions. Use the existing browser profiler for frame time, heap and draw-call measurements.

## Compile and inspect

```text
assets/definitions/       Authoring JSON for props and materials
src/engine/assets/        Registry, validators and generated catalog
src/geometry/             Mesh writer and primitive recipe compiler
src/props/                Prop catalog and placement adapter
tools/build/              Compiler and isolated asset benchmark
tools/asset-inspector.*   Local preview
tools/tests/fixtures/     Data-only examples
```

1. Edit or add an array of definitions under `assets/definitions/`.
2. Run `node tools/build/assets.mjs` to validate and regenerate the single ES module.
3. Start the regular server with `python -m http.server 8790 --bind 127.0.0.1` from the repository root.
4. Open `http://127.0.0.1:8790/tools/asset-inspector.html` to preview a model or variant, show collider circles and bounds, and inspect its resolved definition. The grid and axes show the model origin.
5. Include the generated `src/engine/assets/compiled.js` with the source change. `node tools/build/assets.mjs --check` and the production build reject stale output.

The compiler sorts source paths, asset IDs and object keys. Primitive operation order is significant. Equivalent input formatting leaves the generated file untouched. Changing a material invalidates the hashes of its dependents. Editing one definition requires regeneration of one small module. The build delivers all runtime definitions in the existing bundle. Source JSON and the inspector stay in the development checkout.

For static profile reads, the compiled module exposes `assetDefinition(id)`. It returns the original frozen definition through the catalog's sorted IDs. Use `AssetRegistry.get(id, variant)` when the caller needs resolved variants and the regular registry contract. The small asset inventory covers the current recipe families, remaining templates and parity evidence. [Small asset inventory](SMALL-ASSET-INVENTORY.md)

The semantic validators in `src/engine/assets/validators.js` define the specialized v1 schema. Required prop fields are `geometry`, `material`, `dependencies`, `placement` and `collider`. Material records use the `prop-material` generator policy with two booleans. For instance, copying `assets/definitions/materials.json` with a distinct ID and setting `doubleSided` to true gives a new policy that maps to the shared double-sided prop material. Reference the new ID in both `material` and `dependencies`. Declare all material IDs used by variants on the base prop. Test data can use the complete planter fixture as a starting point. Use a unique tile kind and a unique model ID across domain tables.

Use `createFurnitureCatalog(entries)` with `entries` imported from the generated catalog. For an authored list or an edited copy, pass `assetValidators` as the second argument. The compiler runs the schema and dependency checks before emitting the immutable catalog. The adapter's `register(MeshBuilder, color, callback)` provides geometry and material policy. Its `place(item, context)` dispatches by tile kind and returns whether this catalog handled the item. `colliders` maps runtime model keys to immutable collider definitions. `createMeshBuilder(THREE)` supplies the common vertex writer, while `validatePrimitiveRecipe` and `PrimitiveModelBuilder.build` implement the recipe contract. `createFurnitureMaterial(THREE, doubleSided)` implements the shared game and inspector material presets. The build exposes `compileAssets(root)` and `syncAssetModule(root, { check })`.

For custom logic, add registered generators, placement modes or physics behaviors at the subsystem boundary. The first slice supports primitive furniture, existing material presets, three existing collider policies and existing tile placement helpers. Vehicle dynamics, road cross-sections, building authoring, signage and full asset editing are future migrations. The urban prop extension below adds airborne collision data to the same subsystem.

## Validation and measurements

The [preservation baseline](ASSET-ENGINE-BASELINE.md) records the source revision, hardware and browser conditions. Run `node tools/build/test-engine.mjs --browser` after a production build. The Python suite contains 88 tests, including the eight position, color and normal snapshots, legacy collider definitions, tile placement cases, and the fixture variant's instancing. Browser coverage includes the inspector, walking, bridges, signage, and parking. The packed world file names and SHA-256 contents match the baseline across all 1,123 files, and both builds carry the same core data digest.

The catalog has 6,926 bytes of authoring JSON and a 5,893-byte generated module. The final build validated and compared the module in 4.2 ms and built the full distribution in 18.8 s. The eight models share one material. Model instances share eight geometries. In the fixture catalog, two variants reuse their base geometry, giving nine unique geometries for eleven model keys.

`node tools/build/asset-bench.mjs` uses Node and Three.js to alternate both paths with the same meter recipe, transforms, material and batch size. Figures are medians of 21 samples after warm-up. The batch timings include placement, instance matrices and bounds. Collider record allocation, instance allocation, material creation and disposal are reported separately by the script. It runs without a GPU draw.

| Instances | Build catalog geometry, baseline / current (ms) | Registry validation and indexing (ms) | Placement and batch, baseline / current (ms) |
| ---: | ---: | ---: | ---: |
| 1 | 0.229 / 0.251 | 0.106 | 0.007 / 0.006 |
| 100 | 0.218 / 0.245 | 0.096 | 0.031 / 0.018 |
| 1,000 | 0.215 / 0.235 | 0.080 | 0.325 / 0.125 |
| 10,000 | 0.242 / 0.272 | 0.104 | 2.595 / 1.217 |

| Production Chrome run | Baseline | Current |
| --- | ---: | ---: |
| App bundle, raw bytes | 4,754,540 | 4,763,302 |
| App bundle, gzip bytes | 1,752,497 | 1,754,391 |
| Loading removed (s) | 11.98 | 13.79 |
| First draw command in play state (s) | 11.99 | 13.81 |
| Initial visible tiles complete (s) | 11.68 | 13.04 |
| Visible streaming queue stable for two seconds (s) | 15.24 | 17.98 |
| JavaScript heap sample (MB) | 126.3 | 120.5 |
| Quattro Canti frame P50 / P95 / P99 (ms) | 11.8 / 18.1 / 18.7 | 7.7 / 18.2 / 19.0 |
| Quattro Canti WebGL draw calls / triangles | 208 / 338,297 | 257 / 415,366 |

The sampled Chrome runs had no page errors or missing resources. They rendered different scene loads, even at matching spots. Two intermediate catalog builds also reached the first in-play draw at 11.77 and 12.28 s. Startup and frame comparisons remain inconclusive against the 3% threshold. Use fresh processes and multiple alternating samples before drawing a game-wide conclusion. The startup draw event is a proxy for first playable frame. The isolated benchmark demonstrates the measured catalog cost and resource reuse. Renderer throughput, GPU memory, individual engine parsing stages and in-game texture creation require separate instrumentation.

The migration removes eight hand-written placement branches and eight inline collider records from `props.js`. It also moves the general mesh writer out of that file. The shared runtime, compiler, inspector and tests increase total repository lines. The change removes 204 lines and adds 1,428 across the committed files, with zero JavaScript file deletions.

## Urban props and facade profiles

The next slice moves 12 existing models to three catalogs. `waste.json` contains the small street bin, standard and overflowing wheelie bins, and loose bags. `lighting.json` contains the street lamp, wall lantern, candelabra and utility pole. `public-space.json` contains the bus stop pole, shelter and two monument models. The catalog now registers 20 prop geometries, which share the single-sided and double-sided materials. The tinted policy uses the single-sided material with per-instance colors.

A prop uses `placement: null` when an existing city generator supplies its position and orientation, and `collider: null` when it has no collision shape. A mapped prop may declare one companion prop dependency with a positive distance along local +X. The mapped wheelie bin uses this for its adjacent bags, which share its elevation and get their own random heading. Road generation still selects the standard or overflowing bin according to the existing site rules. Lighting placement, wire spans, and the night renderer continue to use their existing model IDs. The collider schema now accepts tipping bins and soft bag piles, as well as a complete airborne body on a bend collider.

`assets/definitions/buildings/facade-profile.json` contains 14 facade styles, five named palettes, the old-town plaster palette, weighted ground-floor and rail choices, and the repeatable ground-floor tiles. The catalog build requires this profile and validates its atlas references and dimensions. Choice arrays preserve their authored order because that order affects seeded selection. The inspector displays the facade profile as data. The building renderer combines it with tile footprints, roof heights and district rules to produce the city geometry. Hand-authored landmark geometry uses the existing landmark modules.

The prop regression fixtures verify all 12 position, color and normal fingerprints, all collider definitions, and the mapped bin's exact placement and random-call order. The waste test also exercises the existing collision engine across impact thresholds, bag spills, flight, rest and respawn. The facade test verifies every extracted value and the order of the weighted choices against the legacy profile.

The production build contains 24 definitions and validates the 24,025-byte compiled module before building the city. Compared with `4469e3b`, the 1,123 packed world files and core data digest match, and the app gzip size rises from 1,754,391 to 1,759,945 bytes. The two main subsystem files lose 155 lines combined.

Night-time Chrome runs at Via Libertà and the Cathedral matched facade styles, reported heights and mesh vertex/index counts for 917 buildings across both builds and a baseline repeat. Via Libertà's latest baseline and migrated runs matched every sampled waste model's instance transforms and colors. Streamed prop totals and lamp placement summaries varied across baseline repeats, so the end-to-end timings and those counts are inconclusive as performance comparisons. Python, JavaScript and Chrome smoke suites passed, including prop collision, the inspector, walking, bridges, signage and AMAT parking.

## Market, garden, barriers and landmark footprints

`assets/definitions/props/market-and-garden.json` moves the market table, umbrella, three planters and four pots into the catalog. Placement still comes from the market and garden generators. The double-sided tinted policy shares the existing double-sided material and carries tint on the instance. The catalog now has 29 prop models and four material policies backed by two shared Three.js materials.

`assets/definitions/infrastructure/fence-profile.json` defines 13 wall kinds, five ordered panel styles, terrain-conforming dimensions and breakage thresholds. Baked panel indices depend on that order. The wall grid, terrain queries, panel painters and debris simulation use the same render and collision paths. The fixture compares legacy panel paint calls, mesh buffers, instance transforms and wall collision records across the break thresholds.

The facade profile now also holds named colors, historic and postwar selection settings, balconies, windows and ground-floor weights. The test captures both the original facade data and the extracted tuning. The window rules preserve the original random draw before selecting the authored tile.

`assets/definitions/landmarks/footprints.json` combines 166 landmark footprints, two polylines and three parametric church rows derived from the baked OSM tiles. The data retains the original ring order, coordinates, heights, IDs, holes and fronts. Seven church records also store their facade origin and face normal. Both groups of churches use the same local projection for the rendered footprint and solid outlines. Existing landmark builders and stadium consumers read it through `src/landmark-footprints.js`. Three JavaScript data files were removed. The Asset Inspector displays the fence, facade and landmark profiles, along with prop previews.

The compiler checks required profiles when their consumer modules are present. A build launched with `--src` validates the target checkout with its own catalog compiler so its data schema and runtime stay in step.

The production build contains 36 definitions in a 52,751-byte compiled module. The 1,123 packed world files and core data digest match `eee84a2`. The app gzip size rises from 1,759,945 to 1,764,817 bytes. `props.js`, `buildings.js` and `fences.js` lose 78 lines combined.

Python, JavaScript and Chrome smoke suites passed. Production Chrome snapshots match the Politeama's 16 meshes, the three fence meshes in the Giardino Inglese sample and the reported facade records for 672 surrounding buildings. The prop fixtures match positions, colors, normals and colliders across all nine models. Three zero components in the pot variant differ only in sign.

## Traffic car bodies and carriageway defaults

[Traffic car bodies](../../assets/definitions/vehicles/traffic-car-bodies.json) supply the Panda, Punto, Smart and sedan to the existing hatch builder. The sedan profile also supplies the taxi and both police cars. The profile covers mesh dimensions, roof and cabin offsets and wheel geometry. Traffic controllers, collisions and their driving parameters stay in the traffic system. The Inspector displays the named body profiles and their data.

[Carriageway widths](../../assets/definitions/roads/carriageway-widths.json) name fifteen fallback widths for road-edge and guard-rail generation. The original precedence is mapped carriageway width, class default, mapped general width, then the global fallback. The renderer and spatial queries read the same validated profile.

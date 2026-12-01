# Asset definitions and runtime ownership

The functional starting point is `f36414b`. Asset definitions describe reusable model-local data. Existing streamed tile records carry geographic positions and headings. The prop registry retains ownership of material selection, collision proxies, shared geometries and tile instances.

```mermaid
flowchart LR
  Definitions --> Registry[AssetRegistry]
  Registry --> Factory[AssetFactory]
  Factory --> Generator[Category generator]
  Generator --> Runtime[Existing domain registry]
  Tiles[Tile records] --> Runtime
```

## Foundation contract

Each definition has a lowercase `id`, a `schemaVersion` currently equal to 1, a `category` and a `generator` identifier. `dependencies` is an optional list of distinct asset IDs. `variants` is an optional object whose keys identify variants and whose values replace existing category fields. Asset identity, dependencies and the generator stay fixed across variants.

`AssetRegistry` validates a complete set in two passes and stores immutable copies. Category validators own semantics such as dimension or collider requirements. Duplicate IDs, unavailable dependencies and dependency cycles fail with source, asset and field information. `get(id, variant?)` resolves a definition, `has(id)` checks registration and `byCategory(category)` enumerates base definitions. `AssetFactory.create(id, variant?)` dispatches a resolved definition to a generator supplied by the owning system.

The foundation performs no rendering and owns no GPU resources. Geometry, coordinate conventions, deployment and runtime integration will be specified by each migrated category. Furniture is the first category. Vehicles, signs, buildings and roads continue to use their existing implementations until their own migration passes characterization.

## Street furniture

The source catalog under `assets/definitions` contains bench, bollard, cabinet, fontanella, hydrant, meter, phone and postbox. Geometry is model-local, in metres, with Y up. Primitive operands follow the shared mesh builder. The registry resolves material dependencies and variant overrides before registration. A prop material selects the existing shared standard or double-sided material and its instance tint policy.

Placement matches the tile item's `k` to `placement.kind`. Anchors cover the existing sidewalk snap, free placement outside buildings and the meter's baked kerb checks. Orientation rules cover fixed, random, wall alignment, supplied heading and road-facing placement. Occupancy and clearance use the existing tile occupancy functions. Collision data selects existing solid, bend or movable object behavior and supplies its dimensions and thresholds.

The existing prop renderer batches objects by model and cell. The catalog shares matching recipes within registration. Tiles own their instanced meshes and collision state. Shared buffer geometries and prop materials stay in the model tables across tile unloads.

The executable [planter fixture](../../tools/tests/fixtures/asset-planter.json) combines two boxes, one material reference and a solid circle. A tile item containing `{"k":"test_planter","x":2,"z":3,"assetVariant":"wall-facing"}` selects its variant. The fixture verifies the changed wall orientation, occupancy and collider radius alongside shared geometry. It is loaded only by tests.

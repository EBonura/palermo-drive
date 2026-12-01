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

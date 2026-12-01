# Architectural generator audit

This audit records the pre-migration baseline, candidate selection, and latest extraction. The [architectural components](./ARCHITECTURAL-COMPONENTS.md) document tracks the generator families and authoring contracts.

## Inventory

The local `2242da8` baseline contains **68 landmark modules and 2,793,408 bytes (2.79 MB)**. The prior `eee84a2` and `aff022c` snapshots each contain **71 modules and 2,808,094 bytes** with the same scope. The 14,686-byte decline covers the removal of `landmarks-city-data.js`, `landmarks-city-data2.js`, and `lmc-churches-data.js` and the edits to their consumers. Their extracted data now includes 31 named polygons, two polylines, and three church records in the 14,243-byte [footprint catalog](../../assets/definitions/landmarks/footprints.json).

| Baseline source scope | Files | Git bytes |
| --- | ---: | ---: |
| `src/landmarks*.js` | 2 | 237,957 |
| `src/lmc-*.js` | 66 | 2,555,451 |
| [buildings.js](../../src/buildings.js) | 1 | 84,391 |
| [building-profile.js](../../src/building-profile.js) | 1 | 11,743 |
| [atlas-layers.js](../../src/atlas-layers.js) | 1 | 124,671 |
| [hero-facades.js](../../src/hero-facades.js) | 1 | 33,666 |
| Hero facade assignments (historical `assets/facades/specs.js`) | 1 | 12,068 |
| [Facade authoring profile](../../assets/definitions/buildings/facade-profile.json) | 1 | 10,486 |

The five largest landmark modules are [landmarks.js](../../src/landmarks.js) (232,602 bytes), [lmc-batchT.js](../../src/lmc-batchT.js) (102,497), [lmc-a.js](../../src/lmc-a.js) (92,687), [lmc-r2-c3.js](../../src/lmc-r2-c3.js) (86,710), and [lmc-towns.js](../../src/lmc-towns.js) (77,294). Together they account for about 21% of the scoped bytes. These are stored source sizes, independent of the working copy's line endings and the bundled runtime size. Reproduce from the repository root in PowerShell.

```powershell
foreach ($revision in @('2242da8', 'eee84a2', 'aff022c')) {
  $sizes = @(git ls-tree -r -l $revision src | ForEach-Object {
    if ($_ -match '\s+(\d+)\tsrc/(?:landmarks[^/]*|lmc-[^/]*)\.js$') { [int]$Matches[1] }
  })
  [pscustomobject]@{ Revision = $revision; Files = $sizes.Count; Bytes = ($sizes | Measure-Object -Sum).Sum }
}
```

## Responsibilities in the current code

| Responsibility | How it appears in the source |
| --- | --- |
| Embedded geographic data | The Cutò package and footprint catalog contain the front-block coordinates and OSM IDs. Porta dei Greci uses footprint `osmW49683271` and the historic gate package. The Mondello coast anchors and building outlines are in the landmark catalog. [Cutò](../../assets/definitions/landmarks/cuto.json), [Gates](../../assets/definitions/landmarks/gates.json), [Mondello shoreline](../../assets/definitions/landmarks/mondello-shore.json), [Footprints](../../assets/definitions/landmarks/footprints.json) |
| Hardcoded dimensions | The Cutò package supplies portal width and vault depth. Carmine's front and drum dimensions remain in its source. `chooseStyle()` already reads catalog style policies for generic buildings while actual footprint dimensions and mesh layout are computed at runtime. [Cutò](../../assets/definitions/landmarks/cuto.json), [Carmine](../../src/lmc-carmine.js#L27), [Generic buildings](../../src/buildings.js#L297) |
| Material definitions | Landmark modules bind canvas dimensions, UV scale, paint functions, colors, and material options with `defMat`. The shared kit caches by the exact key. Generic buildings use a separate facade atlas, authored facade profile, and hero layer assignments. [Landmark material cache](../../src/lmc-kit.js#L45), [Landmark definition example](../../src/lmc-poste.js#L63), [Building atlas](../../src/atlas-layers.js), [Hero assignments](../../assets/definitions/buildings/facade-profile.json) |
| Repeated components | `lmc-kit.js` already defines common primitive and facade operations. Individual sites combine them into local profiles for openings, plinths, stairs, and stone trim. The samples below separate shared calls and local implementations. [Shared kit](../../src/lmc-kit.js#L127) |
| Repeated math | Carmine and Gesù have the same `clipFront` loop and the same form of local/world projection, with separate origins and normals. They retain points at `z <= zmax` and interpolate across the edge when signs change. Round 2 centro and batch R each implement the same flat slab helper over `prism`, and batch T adds holes to that helper. [Carmine](../../src/lmc-carmine.js#L15), [Gesù](../../src/lmc-gesu.js#L14), [Round 2 centro](../../src/lmc-r2-c1.js#L90), [Batch R](../../src/lmc-batchR.js#L78), [Batch T](../../src/lmc-batchT.js#L109) |
| Unique monument geometry | Cutò's inward-facing half-cylinder vault has custom UVs and participates in camera clearance. Carmine has a specific ribbed majolica dome and an individually painted tile pattern. [Cutò](../../src/landmarks/passage-parts.js), [Carmine](../../src/lmc-carmine.js#L77) |
| Placement logic | The city list supplies world coordinates, radius, generic replacement IDs and builder callbacks. City and centro entry points build in the required tile lifecycle, and geometry builders sample terrain in the appropriate coordinate frame. [City descriptors](../../src/landmarks-city.js#L2), [World city tile job](../../src/world.js#L1503), [Centro scheduling](../../src/world.js#L1620) |
| Rendering logic | The landmark kit applies transforms and mirror winding, chooses UV projection and ambient shading, and merges geometry by material before welding vertices. Generic buildings emit wall runs with an atlas and have a separate material lifecycle. [Landmark batches](../../src/lmc-kit.js#L62), [Landmark geometry](../../src/lmc-kit.js#L93), [Generic building renderer](../../src/buildings.js#L344) |
| Runtime behavior | Descriptor hooks can replace collision walls, clear fences, and request paving. Occlusion consumes `userData.solids`. Cutò's passage separately publishes navigation metrics and collision geometry. Tile-ready checks, camera clearance, and collision preservation are part of equivalence. [World wall handling](../../src/world.js#L926), [World fences and occluders](../../src/world.js#L1493), [Cutò passage](../../src/landmarks/passage-parts.js#L12), [Cutò collision](../../src/landmarks/passage-parts.js#L19) |

## Repeated component implementations

These are source samples across landmark families. Elements that share a silhouette can have different geometry, collision or painted outputs.

| Element | Implementation evidence |
| --- | --- |
| Windows | The Cutò facade painter and batch L `cWindow` independently describe framed openings, shutters and head trim. Generic facade rows can already use the seeded `paintFacade` painter. [Cutò](../../assets/definitions/landmarks/cuto.json), [Batch L](../../src/lmc-batchL.js#L200), [Shared painter](../../src/lmc-kit.js#L312) |
| Doors | Cutò's outer doors use recessed geometry and dark studded panels. Gesù paints the side doors into its front facade. Both are openings in authored facades with different visibility and render requirements. [Cutò](../../assets/definitions/landmarks/cuto.json), [Gesù](../../src/lmc-gesu.js#L46) |
| Arches | Gates, Cutò and the shared kit model architectural openings. `archBay` already covers a parametrized wall opening and appears at the Ponte dell'Ammiraglio and in the Politeama module. Cutò separately builds its actual passage vault. [Gate packages](../../assets/definitions/landmarks/gates.json), [Porta Nuova](../../assets/definitions/landmarks/porta-nuova.json), [Cutò](../../src/landmarks/passage-parts.js), [Shared arch](../../src/lmc-kit.js#L155), [Ponte dell'Ammiraglio](../../src/lmc-g.js#L487), [Politeama](../../src/lmc-a.js#L288) |
| Columns | Cutò assembles plinth, lower mouldings, marble shaft and capital and places the same order six times. The Poste colonnade also assembles a shaft and surrounding order with its own proportions. [Cutò column](../../assets/definitions/landmarks/cuto.json), [Cutò placements](../../assets/definitions/landmarks/cuto.json), [Poste](../../src/lmc-poste.js#L63) |
| Balconies | Cutò and the Round 2 palace packages assemble platforms, supports and rails in local frames. Batch L `cBalcony` paints the projecting form where separate geometry is unnecessary. [Cutò](../../assets/definitions/landmarks/cuto.json), [Round 2](../../src/landmarks/facade-palace.js), [Batch L](../../src/lmc-batchL.js#L192) |
| Cornices | Cutò has separate course, trim and dentils. Porta Carini wraps projecting trim around a ring, and Gesù adds a raking pediment cornice. [Cutò](../../assets/definitions/landmarks/cuto.json), [Porta Carini](../../assets/definitions/landmarks/packages.json), [Gesù](../../src/lmc-gesu.js#L100) |
| Roofs | Repeated flat roofs are thin courtyard-aware prisms. The shared `gable` helper already covers simple twin slopes. Carmine adds a distinct nave roof and drum above it. [Batch T](../../src/lmc-batchT.js#L109), [Shared gable](../../src/lmc-kit.js#L184), [Carmine](../../src/lmc-carmine.js#L96) |
| Domes | Carmine and Gesù both assemble a drum, curved profile and lantern, with distinct segment/material choices and painted decoration. [Carmine](../../src/lmc-carmine.js#L96), [Gesù](../../src/lmc-gesu.js#L111) |
| Towers | Martorana, San Domenico and the towns module each define a separate tower painter for openings, bands and corner trim. Roof silhouettes and the number of stages vary by location. [Martorana](../../src/lmc-martorana.js#L79), [San Domenico](../../src/lmc-sandomenico.js#L76), [Towns](../../src/lmc-towns.js#L315) |
| Stairs | The loggia uses two loops of rectangular steps with separate tread and riser values. Teatro Massimo emits 24 rectangular stair slabs and publishes collision walls around the flight. The Palchetto also pairs regular tread blocks with a dedicated stair wall generator. [Loggia steps](../../src/lmc-r2-g1.js#L420), [Teatro Massimo steps](../../src/landmarks.js#L1738), [Teatro Massimo walls](../../src/landmarks.js#L2632), [Palchetto steps and walls](../../src/lmc-r2-x1.js#L383) |
| Facades | `paintFacade` already handles standard masonry and rows of windows. Cutò uses a building-specific atlas to fit its front, adjacent bays, back and outer portals. Generic hero layers are a separate atlas path. [Shared painter](../../src/lmc-kit.js#L312), [Cutò atlas](../../src/landmarks/cuto-materials.js), [Generic atlas path](../../src/buildings.js#L522) |
| Decorative elements | Cutò paints and places its iron rail panels. The kit supplies shared balustrade, rail and statue treatments, and Carmine has its own atlantes and majolica relief. [Cutò rail](../../src/landmarks/cuto-materials.js), [Shared decoration](../../src/lmc-kit.js#L410), [Carmine](../../src/lmc-carmine.js#L96) |

## Reusable candidates

| Candidate | Authored input and existing implementation to preserve |
| --- | --- |
| Column order | Local plinth, shaft and capital profiles, their material keys, turns and repetitions. Reuse the kit's `bx`, `cyl`, batching and UV behavior. Use concrete variants for materially different orders. |
| Arched opening and surround | Width, height, reveal depth, springing, curved or pointed profile and trim. Start with `archBay` and `archShape` for standard geometry, and retain style-specific material painting and physically open passage geometry. |
| Balcony assembly | Slab thickness and offset, bracket spacing, rails, and a width variant. Reuse `part`, `bx` and the existing rail texture/material. Keep painted versions on their canvas path. |
| Stair flight | Tread, riser, count, landing and local frame. Treat contact surfaces and walls as explicit existing landmark behavior, alongside the rendered step series. |

**Original architectural migration proposal.** Extract the Doric column assembly at Arco di Cutò. Its six placements use one builder for plinth, shaft and capital, and the same component is reachable from both outer portals and the central arch. Preserve the existing single marble shaft painter, material batches, and every transform. Keep the two central lanterns as separately placed children of the authored facade and retain the passage vault, navigation metadata, terrain and all collision walls under the current descriptor. Capture the old mesh attributes, bounds, per-material batch counts and camera path through the central opening before replacing calls to `column`. Recompare the front and both approaches with the same build and camera settings after the extraction. [Repeated column placements](../../assets/definitions/landmarks/cuto.json), [Collision contract](../../src/landmarks/passage-parts.js#L19)

## Large-scale extraction

The pre-extraction workspace at `2242da8` included earlier local migrations. Counting matched landmark source paths with normalized LF line endings gives **68 modules and 2,789,406 bytes before**, and **67 modules and 2,761,863 bytes after**. Physical source lines decreased from 28,363 to 28,282. The preceding section uses Git blobs for its earlier baseline.

| Family | Coverage and consolidation |
| --- | --- |
| Geographic landmark records | 98 OSM rings and associated holes extracted from 34 landmark modules. The catalog grew from 38 to 136 footprints. IDs, numeric values and vertex ordering agree with the old literals. The record height is optional for sites whose unchanged renderer determines its own height. [Shared catalog](../../assets/definitions/landmarks/footprints.json) |
| Named building overrides | All 19 definitions formerly in `assets/facades/specs.js` are now part of the validated building profile. The renderer reads the same ordered per-wall layer arrays, balcony runs, canopies and source notes. The pure JS data file was removed. [Facade profile](../../assets/definitions/buildings/facade-profile.json) |
| Repeated algorithms | `flatRoof` consolidates three local emitters and 17 call sites, including roofs with courtyards. `clipFacadeFront` combines the identical half-plane clipping loops in Carmine and Gesù. They use the existing material bins and pass monument-specific projection functions. [Shared landmark kit](../../src/lmc-kit.js) |
| Retired landmark path | `lmc-b.js` held superseded implementations of La Zisa and Ponte dell'Ammiraglio. The game already registers the versions in `lmc-f.js` and `lmc-g.js`. The last static consumer was a diagnostic import, now switched to the active bridge builder. [World landmark registry](../../src/landmarks-city.js) |

Across the edited existing landmark sources and facade sources, **228 runtime JS lines were added and 335 removed** (107 net removed). Footprint validation adds a further two net lines. The two existing JSON files add 119 lines. These figures exclude generated catalog data, the diagnostic import update, and regression fixtures. The 34 source modules still own their specialized mesh builders, painters and gameplay hooks.

`node tools/tests/architecture-landmarks.mjs --geography` checks the **115 active city descriptors** exported by the 34 affected modules. It compares geometry and material batches, transforms, bounds, collision and placement with independently captured pre-extraction fingerprints. The comparison also includes the footprint-only Villa Pantelleria forecourt descriptor. `node tools/tests/landmark-footprints.mjs` and `node tools/tests/building-profile.mjs` pin the extracted data identities and values.

Compound source records with multiple geographic rings or site-specific frame vectors remain migration candidates. The specialized landmark painters and the generic facade atlas still contain procedural geometry and material behavior.

## Frame and architectural section consolidation

The second tranche migrates 28 more OSM records from eight landmark modules, including annex rings for San Francesco di Paola, San Lorenzo and Teatro Nuovo Montevergini. The catalog now covers **164 footprints**, including 126 records extracted across both tranches. The renderer keeps each polygon's original ring order and its authored frame. Four churches read their display placement from the same validated profile.

Twenty more facade clipping implementations now call the existing `clipFacadeFront` helper. A broader [landmark fixture](../../tools/tests/fixtures/architecture-geography-2242da8.json) checks 146 active city descriptors across 42 modules against isolated pre-extraction sources. The separate standard fixture also checks the Cutò facade and the Santuario di Santa Rosalia stairs.

Five moulding profiles and two stair profiles drive complete cornice, entablature or entrance-flight sections at six landmarks. No module was retired in this tranche. The landmark file set stays at 67 and falls from 28,282 to 28,127 physical lines, with 166 added and 321 removed. Shared generator, adapter and validation files add 77 net lines. Together those edited production paths fall by 78 lines. [Profiles and verification](ARCHITECTURAL-COMPONENTS.md#mouldings-and-entrance-stairs)

Specialized painters, facade slot placement, collision and terrain fitting stay under the original landmark builders. Compound monument packages with additional architectural metadata and complete standalone conversion remain open.

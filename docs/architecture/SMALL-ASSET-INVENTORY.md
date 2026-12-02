# Small asset inventory

The unit of inventory is a model, layout or reusable template with its own gameplay or Inspector identity. Instances placed in the world, selectable colorways and internal primitives are reported separately. Car rigs, character rigs, monuments, large landmarks and geographic data are outside the migration scope.

## Catalog coverage

| Family | Declarative coverage | Runtime components and remaining fixed models |
| --- | --- | --- |
| Street furniture, beach and waste | 60 urban prop records in the prop catalogs after excluding monuments, vehicles and Officina. They comprise 26 primitive, 16 composition, 4 decorated and 14 seeded waste definitions. The shared furniture file provides seven component IDs and three variants. | Billboard and fountain image layers and the two traffic-light models retain decoration or signal behavior. Seeded waste piles use the compiled distributions and continue to generate individual pieces. |
| Markets and gardens | Five ordered market stall recipes for fruit, vegetables, fish, meat and miscellaneous retail (now compiled in `assets/definitions/commerce/market-stalls.json`). Seven accessory meshes cover the four striped canopy colorways, tarp canopy, lamp string and crate pile. Three additional catalog components supply repeating parts. | Independently breakable frame and goods buffers are driven directly from the compiled market-stall definitions. Garden placement and masks follow terrain and footprints. |
| Vegetation | 19 urban model records, 11 species selectors, 16 distribution mixes and three forest LOD models. The species selectors and mixes describe placement. | Five palm models synthesize fronds. The ficus creates fused buttress and aerial roots from generated branch endpoints. |
| Fences, roads and buildings | Two fence geometry recipes with five appearances, 13 wall style recipes, 36 sign profiles, five road marking types, two temporary ramp types, 14 façade styles, 19 footprint overrides, six postwar rail materials, three rooftop accessory templates (`building-facade-profile`), and four active roadwork kit templates (`roadwork-kit`: trestle, warning board, cone, lamp). | Building envelopes, street fixtures that follow routes, and bridge surfaces use terrain and building inputs. |
| Shops, vendors and pubs | 16 supermarket paints, one shared totem, 11 compiled pub frontage profiles, and three pub furniture subtemplates (`pub-furniture-templates`: chair, table, parasol). The mission vendor catalog covers stigghiola and pollanche grills, granita and cornetto kiosks, and the Ganci storefront. | Named sign and doorway painters generate images. Vendor smoke, light, shutters and interaction remain live. |
| Water and port | Four marine hull or buoy recipes and 18 painted variants across gozzo, yacht, ferry and buoy. The beach race uses three more compiled templates for plain pedalò, slide pedalò and the course buoy. | Boat wakes, far water, route placement and buoy state depend on motion, wind or gameplay. Terrain-adapted waterfront geometry uses the world renderer. |
| Missions and events | 13 street collectible models, one delivery parcel with 12 mission palettes, and three migrated mission prop templates (`mission-cassette`, `mission-stadium-ball`, `mission-rave-cargo`). | One curved horns assembly remains procedural. Pickup beams, fireworks, gameplay targets and cues are dynamic effects. |
| Bellolampo equipment | Ordered colored geometry for the bulldozer, compactor, floodlight mast and the two gate-leaf orientations. | The fence, access track and pit follow the terrain. Four instanced waste batches retain placement, variation and deformation. Light cones, gulls, haze and flying debris remain live. |
| Garage and vehicle accessories | 26 compiled Garage accessory recipes, including six sticker layouts, and six authored wheel finishes. The Garage also has 57 vehicle-livery assignments across 19 names and 16 palette swatches. Four parked vehicles reuse traffic geometry. | Four color bindings and six neon selections have procedural appearance. Wings and floats retain their animated parts and shape logic. Sticker atlas graphics and dynamic license plates remain painters. |
| Officina and vehicle interiors | 15 compiled fixture groups in the Officina (including five emissive meshes in a shared group) and five compiled Officina wall decoration placements (`decorations` in `officina-furnishings`). Tablet, phone and mirror dimensions are authored. | Officina material atlases, cockpit screens and rear-view mirrors depend on rendering and runtime state. |

The prop count excludes 19 vegetation definitions shown separately, two decorative monument definitions, seven traffic or utility vehicle records, and one workshop definition. Component counts describe reuse and do not increase the count of placeable models. [Prop definitions](../../assets/definitions/props/) [Vehicle definitions](../../assets/definitions/vehicles/) [Commerce definitions](../../assets/definitions/commerce/)

## Outstanding fixed models and placement templates

| Units | Family | Status |
| ---: | --- | --- |
| 5 | Market stall bodies | Migrated to `assets/definitions/commerce/market-stalls.json` (compiled into `compiled-street.js`; legacy loose `assets/commerce/market-stalls.json` removed). |
| 3 | Rooftop accessories | Migrated into `tuning.roofProfile.accessories` of `assets/definitions/buildings/facade-profile.json` (`stairBox`, `tank`, `antenna`). |
| 4 | Roadwork kit | Migrated to `assets/definitions/roads/roadwork-kit.json` (`trestle`, `warningBoard`, `cone`, `lamp`). |
| 3 | Pub furniture subtemplates | Migrated to `assets/definitions/commerce/pub-furniture.json` (`chair`, `table`, `parasol`). |
| 5 | Officina decorations | Migrated into `decorations` of `assets/definitions/props/officina-furnishings.json` (`sign`, `saint`, `cal`, `peg`, `note`). |
| 3 | Cassette, stadium ball and speaker cargo | Migrated to `assets/definitions/collectibles/mission-props.json` (`mission-cassette`, `mission-stadium-ball`, `mission-rave-cargo`). |
| 2 | Wing and float assemblies | Retain animated, tinted and physics-dependent moving rig parts (not static fixed templates). |

All 23 remaining JSON-compatible fixed asset templates have been migrated into the compiled catalog (now **262 definitions**, split across `compiled-garage.js`, `compiled-street.js`, and lazy `compiled-landmarks.js`), leaving **0** compatible fixed templates outside the catalog. Six vegetation models and one mission horns assembly remain finite procedural models. Surfaces fitted to terrain, marker or particle effects, generated textures, interactive rig mechanics and streamed scenery are tracked by renderer family because they have no fixed model count. [Market bodies](../../src/markets.js) [Roofs](../../src/buildings.js) [Roadwork kit](../../src/job-roadworks.js) [Pub furniture](../../src/pub-fronts.js) [Officina](../../src/vehicles/garage-officina.js) [Cassette](../../src/tapes.js) [Stadium ball](../../src/stadium-ball.js) [Rave speaker cargo](../../src/event-rave.js) [Horns](../../src/event-horns.js)

## Migration balance

The pass migrated 27 models, layouts or components across seven families. The 40 rendered configurations in the table include delivery palettes, both Ganci signs and both landfill gate orientations. The four canopy colorways have separate render geometry and remain counted as four models. The 256-definition compiler catalog grew by 13 IDs. Other migrations extend existing definitions. Placed sites and repeated geometry parts are excluded from these totals.

| Family | Templates | Rendered configurations | Authored game and schema JS bytes | Authored JSON bytes | Canonical definition payload bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Market accessories | 7 | 7 | −1,821 | +7,057 | +6,431 |
| Player stickers | 6 | 6 | −717 | +5,088 | +4,593 |
| Delivery parcel | 1 | 12 | −218 | +680 | +611 |
| Ganci storefront | 1 | 2 | +337 | +3,956 | +3,509 |
| Landfill fixtures | 4 | 5 | −481 | +6,358 | +5,726 |
| Pedalò course | 3 | 3 | −622 | +1,809 | +1,512 |
| Officina emitters | 5 | 5 | −200 | +351 | +301 |
| Shared compiled lookup outside storefront code | 0 | 0 | −617 | 0 | 0 |
| **Total** | **27** | **40** | **−4,339** | **+25,299** | **+22,683** |

Authored sizes use normalized LF. The canonical payload column measures the compact JSON definition bodies before bundling, excluding file provenance and hashes. Ganci removed its dedicated geometry constructor and static material declarations. Its net JS figure includes validation and both Inspector sign previews. The landfill now defines the compactor wheel once at four ordered origins, saving 6,763 authored JSON bytes and 6,492 canonical bytes against its first migration. The asset lookup uses the compiler's existing ID order and retrieves the same frozen definition without allocating an index.

Against `12d6c86`, tracked game and asset JavaScript excluding generated catalog data and opt-in diagnostics went from 6,842,417 to 6,838,078 bytes and from 1,905,633 to 1,903,160 syntax tokens. There are 12 fewer function bodies, 21 additional AST decision sites and two additional lines. The 326 JavaScript files in this scope were retained.

The market removed the `awning`, `tarp`, `bulbs` and `crates` model writers. Delivery removed `parcelGeo`. The landfill removed the bulldozer, compactor, mast and gate-leaf constructors and their local primitive wrappers. The beach race replaced `pedaloGeometry` and `buoyGeometry` with the shared marine builder. The Garage removed the per-sticker branches from the player model and the direct emissive assembly calls from the Officina. Ganci replaced `buildGanci` and its dedicated plane and canvas helpers with the vendor builder. [Market code](../../src/markets.js) [Delivery job](../../src/job-delivery.js) [Landfill renderer](../../src/discarica.js) [Beach race](../../src/job-pedalo.js) [Player model](../../src/vehicles/vehicle-models.js) [Officina](../../src/vehicles/garage-officina.js) [Vendor builder](../../src/food-vendors.js)

| Production measure | Before | After | Change |
| --- | ---: | ---: | ---: |
| App bundle bytes | 5,522,632 | 5,537,794 | +15,162 |
| App bundle bytes, gzip level 9 | 1,870,081 | 1,872,075 | +1,994 |
| Compiled catalog bytes in app bundle | 953,692 | 975,164 | +21,472 |
| App bundle bytes outside the compiled catalog | 4,568,940 | 4,562,630 | −6,310 |
| Full build bytes | 50,543,898 | 50,559,060 | +15,162 |
| Full build estimated wire bytes | 32,374,738 | 32,376,781 | +2,043 |

The full build excludes the two diagnostic size reports, with gzip level 6 applied to supported file extensions for the wire estimate. Build `4ba26208c9` preserved all 51 compiled landmark definition hashes, the core binary and all 1,123 world files. The shared vendor batch also matched the shrine and Festino float geometry, material, collision and 1,712 random draws in a separate native test. The app bundle is 180,710 bytes smaller raw and 63,169 bytes smaller at gzip level 9 against the original phase checkpoint `311a09f`. The same cumulative comparison has seven fewer JavaScript files, 123,580 fewer JavaScript bytes and 27,573 fewer syntax tokens in the authored runtime scope. [Cumulative performance baseline](PERFORMANCE-BASELINE.md)

## Equivalence and runtime cost

- Market checks matched 491 stalls, 36 instanced batches, position, normal and color buffers, collisions, breakage and 196 seeded random draws.
- Garage checks matched 490 player rigs, including 42 sticker and base combinations. Both Officina lighting modes matched 15 draws, 10,312 triangles, 5,448 KB of texture accounting and 968 random draws across the checked room lifecycle.
- Delivery checks matched position and color bytes for all 12 palettes. Ganci checks matched index, position, normal and UV bytes, material and sign painting, footprint, seller and ring coordinates and 1,580 random draws across six sites. The 54 solid batches held 139,728 geometry bytes and six sign textures in both runs. In 31 alternating Node runs, the median total to build all six sites moved from 2.16 to 2.69 ms. The ranges overlapped.
- Landfill fixtures matched geometry and instance buffers, materials, scene order, collision handles, seeded placement, Three.js UUID generation, and rebuild and disposal on desktop and coarse touch. The wheel origins combine before the final transform writes Float32 positions.
- The beach race matched the 640, 712 and 212 triangles of the three templates, exact position, normal, color and tint buffers, shader and animated instance data. It consumed the same 279 random draws in the checked race and lifecycle.
- The same 240,000 compiled lookups on a warmed Node process took a median 1,681 ms with per-call scans and 27 ms with binary lookup across nine alternating pairs. Production reads each profile as needed. This microbenchmark measures lookup cost.

The production build, `node tools/build/assets.mjs --check` and the complete `node tools/build/test-engine.mjs --browser` suite passed. Browser checks included source and production gameplay, the start picker, streamed collision, vehicle transfer and production signage. A dedicated Inspector run selected the four market entries and three canopy variants, five landfill geometries, six sticker variants and three course models. The Python suite passed 87 cases and skipped the optional osmium case. The dependency audit scanned 572 modules with zero cycles and violations.

One fresh desktop Chrome process ran each production build at 1280 × 720 with the same seed, clear weather, a fixed rendering resolution and vsync. Each settled scene was sampled for 1.2 seconds with eight GPU timer frames.

| Chrome sample | Before | After |
| --- | ---: | ---: |
| Navigation to ready, ms | 17,607 | 14,855 |
| JS heap at ready, MiB | 73.7 | 117.4 |
| Browser process working set sum at end, MiB | 1,955.8 | 2,096.1 |
| Browser process private commit sum at end, MiB | 1,660.8 | 1,812.3 |
| Quattro Canti CPU render submit P50, ms | 10.30 | 8.50 |
| Quattro Canti GPU renderer P50, ms | 11.83 | 10.42 |
| Quattro Canti frame P95, ms | 33.30 | 33.30 |
| Mondello CPU render submit P50, ms | 11.10 | 10.20 |
| Mondello GPU renderer P50, ms | 16.60 | 16.12 |
| Mondello frame P95, ms | 33.50 | 33.40 |

These are individual desktop observations. The candidate drew 759,718 versus 734,708 median triangles at Quattro Canti and 1,249,966 versus 1,232,347 at Mondello. The process working set sums can count shared pages more than once. The sample size, GC timing and variation in rendered geometry limit attribution of the ready-time, renderer and memory differences.

# Data-driven migration coverage

The starting point is the local workspace at `2242da8`, including the existing uncommitted composition and architecture changes. The counts below refer to authoring records or runtime model IDs as specified by each row.

| Family | Change | Coverage and remaining work | Equivalence check |
|---|---|---|---|
| Urban props | Moved 13 primitive models, nine seeded heaps and five seeded litter models to the asset catalog. | 58 of 88 runtime model IDs are catalog props, up from 31. The remaining 30 include 19 vegetation models, four parked cars that already share vehicle buffers, and seven specialized models. | All 88 IDs remain. The migrated 27 match geometry, colors, material policy, placement and colliders. |
| Road signage | Moved 36 boards, five marking definitions, 29 alias groups, the support profile and the visual palette to one validated catalog. | Existing mapped controls and AMAT rules use the original placement and rendering systems. Traffic-signal meshes remain in the urban prop generators. | Alias and edge cases, canvas commands, atlas cells, geometry attributes, transformed instances and disposal all match. |
| Landmark geography | Moved 98 geographic records across 34 landmark modules. The catalog grew from 38 to 136 named footprints. | Specialized geometry and painting remain at landmark level. Three flat-roof implementations and two facade clippers were consolidated in the existing landmark infrastructure. | 115 active descriptors match positions, collision outlines, bounds, geometry and material batches. |
| Building facades | Moved 19 hero-facade overrides into the building profile. | The procedural facade system and its specialized painters remain. | Authoring values and weighted order match. |
| Vehicle bodies | Moved four shared body profiles used for Panda, Punto, Smart, taxi and two police cars. The first three also drive parked geometry. | Other vehicle geometry and the traffic, collision, camera and driving controllers remain in JavaScript. | The normal traffic, police and parked builders match baseline attributes and bounds across 25 geometry outputs, plus the police lightbar anchors. |
| Road widths | Moved 15 fallback widths and the global fallback into one profile. | The baked network and road generation algorithms retain their existing formats. | 64 width and fallback cases plus 882 spatial queries match the pre-extraction workspace. |

The first tranche reached 91 definitions and 15 reusable components. The same Asset Registry validates the vehicle, road and signage profiles. The Inspector displays their data. Seeded waste uses the shared primitive builder as a standalone prop. The compiler rejects references to seeded waste inside nested compositions until a caller needs and verifies that path.

## Code and module changes

- `src/props.js` removed 175 lines of authored models and collider tables. The shared primitive builder handles the 13 static models. The new `seeded-waste` generator preserves draw order and the seeded layouts for the other 14.
- `src/signage/catalog.js` went from 125 to 54 lines. It reads stable IDs and alias groups from the compiled profile and keeps sign classification and resolution in code.
- The landmark and facade migration removed `assets/facades/specs.js` and retired `src/lmc-b.js` after the architecture diagnostic moved to the active Ponte dell’Ammiraglio builder. See the [landmark inventory and parity evidence](ARCHITECTURAL-AUDIT.md).
- Five diagnostic modules moved into `src/diagnostics/`: `bench.js`, `rec.js`, `gl-recorder.js`, `canvas-tally.js` and `coords.js`. The two lazy build entry points retain their output contract. The dependency audit found zero eager or literal dynamic cycles and both worker entry links resolved.

## Consolidation tranche

The compiled catalog now covers **134 definitions**, including **23 reusable components** and **12 materials**. The production urban registry keeps the original set of **88 model IDs**. All 84 regular props and four parked vehicle variants resolve from authored catalog entries. The counts distinguish declarative inputs from the JavaScript algorithms that draw them.

| Family | Coverage | Verification and remaining implementation |
|---|---|---|
| Vegetation | 19 urban models and three forest LODs, plus the ordered species distribution | Geometry buffers, bounds, colliders, cache identity and 1,555 seeded selections agree. The shared geometry generator retains branching, foliage generation and LOD selection. |
| Parked vehicles | Panda, Punto, Smart and van reference the lightweight traffic geometry factory. The first three reference the shared body profile. | The factory returns the same geometry objects once per model. The same paint, collision dimensions and parking behavior remain in the runtime. Van geometry retains its dedicated traffic generator. |
| Specialized props | Scooter, Ape and Apetaxi use the primitive and composition builders. Billboard, fountain, signal and signal arm use validated profiles with the decorated generator. | Position, normals, vertex colors, billboard UVs, lamp attributes and fountain water buffers match. The decorated generator retains the code that writes these attributes. |
| Architectural sections | Seven profiles for mouldings and entrance stairs across six landmarks, plus 28 geographic records from eight modules | The catalog contains 164 footprints. Twenty duplicate facade clipping implementations now share one helper. The fixture checks 146 city descriptors. Full landmark packages and specialized painting remain in their current modules. |
| Traffic and garage | All 21 traffic presets, seven garage vehicles, one event vehicle, 15 part groups and 52 options | Resolved values, order, shared palettes and collision arrays match. Garage v1 and v2 saves produce the original active vehicle, selections and cash. Driving and purchase logic remain in JavaScript. |
| Road surfaces | Eight layer profiles, yard classification and curb geometry/material parameters | The original streamed and central-map geometry and material settings agree in deterministic profiles. Both road-edge paths reuse the carriageway width data with their original fallback rules. |
| Commerce | The 16 supermarket metadata profiles share the ordered atlas catalog | Chain matching, labels, color bands and drawing command traces agree. Each painter retains its procedural drawing code. |

Gameplay and dialogue data now live under `assets/missions/`, `assets/gameplay/` and `assets/online/`. Seven data-only modules and the mixed `assets/missions/lines.js` left the runtime tree. The one destination-selection helper from the latter now lives with its fare caller. Native JSON imports work with the Python development server. The mission controllers retain selection, rewards, conditions and dynamic substitution. The worker task registry remains in `src/tasks.js` because it dispatches executable functions.

Production JavaScript fell from 84,902 to 83,546 lines across 311 to 313 files. The eight deleted modules account for 1,684 lines, while the shared engine and validation grew to cover the authored model profiles. The dependency audit found 491 modules, no broken imports or cycles, and two resolved worker entries.

The next architectural work is to migrate compatible window rows, roof assemblies and complete landmark packages. Further vehicle work can build on the shared body profiles to migrate attachment points, wheels and player vehicle tuning. The composition compiler currently builds the seeded waste, vegetation and decorated prop generators as standalone assets.

## Landmark packages and player rigs

The compiled catalog now contains 164 definitions, including 34 architectural and composition components and 17 material definitions. The Ape front is one additional shared vehicle assembly in the vehicle category. The 88 urban model IDs and 21 traffic presets remain verified.

| Family | Runtime authoring | Coverage and verification |
|---|---|---|
| Complete landmarks | `assets/definitions/landmarks/packages.json` supplies stable placements, frames, batches, local repeated parts, material profiles and collision lines to the shared package builder. | The floating dock, Hotel Eufemia sign, Stele di Capaci and both Porta Carini pylons match legacy complete models. They use four definitions and a variant. `lmc-eufemia.js` and `lmc-port.js` were removed. The other gate and monument builders retain their remaining assets. |
| Partial landmarks and building roofs | Arched infill and gable recipes reuse the existing architectural sink and material batches. The generic building profile supplies the roof material and eligibility settings. | Eleven components and two variants serve six landmark users. The 146-descriptor fixture and building mesh snapshots agree. Specialized painters and larger compositions are retained. |
| Player vehicles | Eight authored rigs use the existing vehicle kit, ordered material batches and independently animated mounts. The three Ape chassis reference one front assembly. A separate profile supplies both steering controllers' tuning and wall-collision circles. | All eight vehicles have authored rigs. The 490 cases verify stock, paint and accessory variants, hierarchy, poses and bounds. Classic and rolling tune values match the baseline. |
| Prop streaming | `src/props/tile-batches.js` owns the instanced and tile-owned mesh assembly and disposal paths. | Completed and cancelled batches release their model instances and tile-owned geometry. Shared model geometries and materials remain in use across tiles. |

The Inspector uses the game builders for the package and rig previews. A package preview uses flat terrain and can isolate named groups. Rig previews expose the existing movable hierarchy, anchors, transforms and collision circles. The runtime varies terrain, lighting, animation and live state as it did before.

## Landmark family packages

The expanded packages preserve each landmark's registration order, replacement building IDs, stream radius and collision geometry.

| Family | Complete packages | Shared rendering |
|---|---|---|
| Mondello shoreline | Four cabin groups and three lamp groups | A shoreline layout places the cabin and lamp assemblies with the original terrain sampling and seeded choices. |
| Churches | Santa Ninfa, San Matteo, Sant'Anna, La Gancia, Tolentino, San Mattia, Sant'Antonio abate, Valverde, San Giorgio dei Genovesi, Santa Maria la Nova, Sant'Eulalia dei Catalani and San Sebastiano | The painted church builder uses the authored roofs, masonry bays, facade openings and decorations. Church packages can reuse surveyed footprints, and the canvas painters retain their individual facade details. |
| Banded churches | Sant'Orsola, Madonna del Lume, Sant'Antonio di Padova and Santa Maria della Grotta al Cassaro | The church packages preserve banded masonry, facade setbacks and directed nave walls. |
| Historic gates | Porta Reale, Porta Sant'Agata, Porta dei Greci, Porta Nuova, Porta di Vicari, Porta Mazzara and Porta dei Leoni | The packages supply the original masonry, openings and collision segments. Porta Nuova uses the existing central landmark renderer for its complete model and shares one definition with the separate city passage descriptor. The Round 2 gates reuse authored pylons, arches and relief parts. |
| Arco di Cutò | Palace facade and pedestrian and vehicle passage | The package shares the arch, column, balcony and moulding components. Navigation, wall segments and floor geometry use the same authored passage frame. |
| Towers and pavilions | Torre dell'Addaura, Torre del Rotolo, Torre di Dentro, Torre di Fuori and La Cubula | Terrain samples drive the original tower profiles, ruined walls, rock outcrops and streamed collision solids. La Cubula repeats its recessed arch assembly on all four sides and preserves the original differences between cornices. |
| Monuments | Obelisco di Piazza Indipendenza and Obelisco alle Tredici Vittime | Stone plinths, tapered shafts and four-sided decorations use shared sculptural parts. |
| Historic palaces | Ferrovie, Utveggio, Dato, Ziino, Branciforte, Bonocore, Costantino di Napoli, Lanza Tomasi, Alliata di Pietratagliata and Francavilla | The palace builder uses the footprint catalog, painter-ordered facade groups, architectural components and surveyed roof profiles. |
| Coastal buildings | Hotel La Torre, Mondello harbour and tower, harbour front and Palazzo on Piazza Mondello | Coastal packages retain the separate terrain regions, seeded boat and furnishing placements, and perimeter buildings. |

`src/lmc-batchA.js`, `src/lmc-batchB.js`, `src/lmc-batchC.js`, `src/lmc-batchD.js`, `src/lmc-r2-p1.js`, `src/lmc-r2-p2.js`, `src/lmc-mondello.js`, `src/lmc-gates.js` and `src/lmc-cuto.js` were removed. The landmark registry test compares all 265 descriptor identities, including the unnamed entries and the ordered tree-clear regions. The family geometry tests compare two terrain profiles, including material batches, collisions and canvas drawing commands. The browser test suite exercises Vespa reentry and traverses the historic passages on foot and in a Calessino.

## Landmark migration checkpoint

The landmark phase paused after the Arco di Cutò package. The catalog contains 210 definitions, and 58 of 265 registrations use packages. That count includes the separate Porta Nuova city collision registration. The next landmark phase can resume with the remaining towers and castles, villas, monuments, fountains and compatible church families. The general refactoring phase keeps the landmark registry and its regression fixtures in place.

## General runtime consolidation

The general refactoring baseline is local commit `ffc43d1` with 335 production JavaScript files, 83,715 lines and 7,394,936 bytes. These counts exclude generated JavaScript, diagnostics and tests.

| Family | Authored data and runtime responsibilities | Verification |
|---|---|---|
| Pedestrians | The pedestrian cast profile supplies 90 archetypes and the day and night zone weights. Sprite generation, movement, navigation and collision stay in the existing runtime. | The ordered 174 variants, LPC pose mappings and baked pixels match the baseline. |
| Pub fronts | Eleven definitions supply dimensions, materials, painter IDs and front assemblies. The shared renderer owns texture painting, night lighting, visibility and disposal. | The fixtures cover geometry, material settings, drawing commands, frame yields, visibility and disposal with shared and unshared materials. |
| Runtime configuration and helpers | The relay and play log use one JSON file. The worker pool owns the cached canvas probe. Seven systems use the existing seeded generator, and two road profile validators share one module. | The production page policy and world files match the baseline. The seeded sequences and invalid-road diagnostics match their previous implementations. |
| Special traffic models | Police cars, the police Ape, the standing scooter and the team bus use typed geometry and decal recipes in the existing traffic model builder. | The traffic fixtures cover geometry, bounds, lightbar anchors, decal shading and canvas commands. |
| Public and civilian traffic models | The taxi, the moving and parked vans and the city bus use the same typed part emission as the special traffic models. The city bus destination boards retain their existing drawing path. | Vehicle buffers, bounds, parked variants and all three destination displays match. |
| Trams | The vehicle profile supplies the module body, glazing, skirt, roof, material palette and articulation dimensions. Route, movement and contact resolution remain in the tram runtime. | The fixture compares 12 trams, 36 module poses, time progression, materials and contact outcomes with the baseline. |
| Roadwork ramps | A road profile holds two deck shapes, five surveyed placements, the work-zone dimensions and the material palette. Terrain sampling, traffic queries and barrier release use the existing ramp runtime. | Poses, deck extents, raised surfaces, wall segments, materials, barrier release and geometry buffers match the baseline. |
| Mission profiles | Tekkamancia and the Sicilian Wanderer read their existing dialogue, destinations and job tuning from separate JSON files. Their job modules remain independently loaded. | The extracted values and variant order match the original literals. |
| Street collectibles | Twelve food pickups and the rave leaf share the collectible mesh builder. The definitions include the part order, colours, primitive dimensions and scatter parameters. | Position, normal and colour buffers, bounds and independent geometry ownership match. |
| Spatial segments | Static and streamed wall and street grids share segment insertion and rectangle queries. Tile ownership and removal stay in the streamed grid. | Ordered query traces cover overlap, duplicate visits, short-circuiting and tile removal. |

## Runtime consolidation after `a24f078`

| Family | Data and runtime ownership | Preservation checks |
|---|---|---|
| Vehicle appearance | Wheel and rim recipes, trim palettes, stance, wing lengths and outboard attachment recipes live in `assets/vehicles/`. The player geometry kit, rig builder and painters live in `src/vehicles/`. Garage options and prices still come from the compiled garage catalog. | The 490 player rig cases, eight driving profiles, garage save versions, purchase and preview checks, and vehicle contact cases cover the affected paths. |
| Traffic and transit | `assets/traffic/models.js` owns moving, parked and police body variants. Traffic spawning shares one state initializer. Bus routes and tram patterns are JSON baked by the existing tools. | All 21 presets and the traffic geometry fixtures match. The 132 bus patterns, 2,144 stops and seven tram patterns retain their exact values and order. The production core blob keeps its original digest. |
| Props, buildings and terrain | `assets/props/placement.json` supplies 19 district, roadside, planting and parked-car tables. Building, road and world callers reuse geometric helpers. The terrain worker and fallback share the field and distance operations. Tile ownership stays in the streamer. | Generic building buffers and screenshots match at the Centro and Mondello. Worker terrain parity covers 51 tiles. Infrastructure, fence, placement and resource-release fixtures cover the edited paths. |
| Characters, jobs and runtime data | LPC metrics and stadium atlas regions, event and pub routes, knife-grinder loops and cassette placements use JSON. The mission composition root starts the existing job modules independently. Shared helpers handle compatible raster choices, random draws, transitions and validation. | The 174 LPC variants retain their order and the original 2,880 fallback poses retain their RGBA values. Extracted route records compare exactly with the shipped values. |
| Start locations | `assets/gameplay/start-points.json` supplies quarter coordinates and main start lists to the game and danger-zone baker. The game places the existing pub POIs in their original positions in the list. | All 47 ordered starts and 54 quarter records match `a24f078`. The direct picker still opens before requesting city scenery. |

The compiled catalog remains at 241 definitions, including 34 components and 17 materials. Architectural packages and landmark descriptors stay at the checkpoint above. See [current runtime responsibilities](CURRENT-ARCHITECTURE.md) for the module boundaries.

## Traffic exterior increment

`public-traffic-bodies` now includes additional taxi, van and bus exterior primitives using the existing validated part schema. City and team buses share the same base, as do moving and parked vans. Hatchback exterior details are parameterized in the existing builder and apply to both moving and parked Panda, Punto and Smart. No new vehicle IDs, dedicated constructors, geometry generators or material profiles were added. The 241-definition compiled catalog was regenerated.

The geometry snapshot intentionally changes; independent bounds, color, visibility and shared-variant checks cover the affected bodies, and the original sign and decal fingerprints remain. The increment is not a complete vehicle builder or transparency migration: its current limitations and measured triangle and buffer changes are recorded in [the vehicle inventory](VEHICLE-INVENTORY.md).

## Vehicle authoring and cockpit profiles

| Authoring source | Editable data | Runtime responsibility |
|---|---|---|
| `assets/definitions/vehicles/traffic-car-bodies.json` | Body proportions, door layouts, lid profiles and seams, mirror arms, lamps, hub slots and exhaust | Parametric body faces, placement relative to the shell and wheel mounts, and opaque batching |
| `assets/definitions/vehicles/special-traffic-models.json` | Shared police sedan fittings and lightbar mount, model-specific finishes and markings | Base selection, vertex-color emission and the existing lightbar behavior |
| `assets/definitions/vehicles/public-traffic-bodies.json` | Bus seat and occupant positions, fittings, glazing surfaces, plates and hub details | Repetition and triangulation, one opaque and one transparent body batch, and the existing destination atlas |
| `assets/vehicles/cockpit-cabins.json` and `cockpit-displays.json` | Cabin assemblies, device meshes, materials, screens, support pieces and car/bus placements | Overlay assembly, live canvas updates, steering, camera modes and mirror rendering |

Regenerate the validated traffic catalog with `node tools/build/assets.mjs` after editing definitions. Cabin profiles are imported as JSON directly, like the existing wheel and customization profiles. Player rigs, tuning and Garage options retain their existing authoring sources and save contracts. The hatch loft, wheel primitives, destination painter and live device updates remain JavaScript renderers, not executable JSON.

Body triangles are 1,964 for the city bus and 2,108 for the team bus, plus 12 glazing triangles per instance; Polizia and Carabinieri have 662 and 638 respectively. The bus plate reads `BUS` because no authored registration exists. Occupants are static visual geometry. No dense-traffic GPU benchmark or cross-device transparent-sorting review was performed.

## Three-door bus increment

`public-traffic-bodies.busDetails.doors` supplies the opening ranges, paired panes, dimensions, frame and symbol colors for the shared bus builder. The schema validates ordering, roles and clearance from the existing wheel anchors. `traffic-presets` supplies the stable spawn colors. The Inspector previews the city bus and these colors using the game builders. Current opaque bodies have 2,342 triangles for the city bus and 2,486 for the team bus, plus 24 glazing triangles. Wheel pivots add one four-float attribute only to those bus bodies; wheel spin and steering are instanced attributes. No draw-call or frame-time benchmark was collected for this increment.

# Italian road signage

## Architecture

The signage engine follows the existing 500 m tile lifecycle. Full detail tiles provide
compact source records. Each tile owns its instance buffers and paint geometry. Boards
share procedural shape geometry by artwork and a single 1024 × 1024 sRGB atlas.
Posts use one shared cylinder geometry and one instance batch per tile. The engine
releases tile buffers on drop and shared resources on disposal. Construction happens
on tile events. The optional stats panel is the only periodic signage task.

| Area | Files | Responsibility |
| --- | --- | --- |
| Vertical catalog | `catalog.js`, `graphics.js`, `geometry.js` in `src/signage/` | Figure codes, dimensions, atlas artwork, board front, back and edge |
| Tile rendering | `src/signage/engine.js`, `src/main.js` | Read source records, validate positions, attach and release batches |
| Crossings and street paint | `src/signage/markings.js`, `src/streets.js`, `src/props.js` | Shared terrain projection, clipping and clearance with existing selectors |
| Parking and junction controls | `src/signage/parking.js`, `src/signage/controls.js`, `src/props.js` | Parking geometry and poses, painted STOP and give way controls, existing parked car generation |
| Build and validation | `tools/props.py`, `tools/tiles.py`, `tools/signage.py`, `tools/build/`, `tools/tests/` | Source import, tile refresh, browser checks and benchmarks |

The transition moved the duplicate mapped crossing geometry out of
`roadMarksIter`. The street painter retains its crossing clearances and stop line
locations. The props painter and the preview use the same zebra geometry helper.
The helper measures the carriageway, clips each stripe against the paint mask and
samples terrain at vertices. Existing street layout and traffic signal selectors
still determine centre lines, edge lines, stop lines and gore hatching.
The [official crossing dimensions](https://www.gazzettaufficiale.it/atto/serie_generale/caricaArticolo?art.codiceRedazionale=092G0531&art.dataPubblicazioneGazzetta=1992-12-28&art.flagTipoArticolo=0&art.idArticolo=145&art.idGruppo=19&art.idSottoArticolo=1&art.idSottoArticolo1=10&art.progressivo=0&art.versione=1)
guide stripe width and spacing. Local stripes are 3.2 m long and major road
stripes are 4 m. The parked car generator checks the orientation and dimensions
of each painted crossing against the full vehicle footprint.
Procedural double continuous separators are available on 15 eligible baked
segments. A dashed lane separator is enabled on 11 mapped segments of
two-lane roundabouts at Piazza Simon Bolivar and Piazza Luigi Sturzo.
Both use the same asphalt and junction clearance checks.

## Catalog and sources

The catalog contains 36 renderable descriptors. Two are parametric families for
start and end of speed limits, and two are supplementary panels. The other faces
cover STOP, give way, priority and end of priority, no entry, no vehicles,
parking and stopping prohibitions, no overtaking, mandatory directions,
roundabouts, cycleways, crossings, bumps, roadworks, narrowings, general danger,
parking, accessible parking, bus stops, taxi, one way and dead ends.

Supplementary panel artwork is available for all day and bicycle exceptions.
A panel is attached to a main sign only when its source record carries the
verified panel ID. The preview exercises standalone panel artwork. End of
speed limit needs the original speed because the face includes that value.

Artwork uses original Canvas paths and system fonts. The sources for sign figures
and proportions are [D.P.R. 495/1992](https://www.gazzettaufficiale.it/atto/vediMenuHTML?atto.codiceRedazionale=092G0531&atto.dataPubblicazioneGazzetta=1992-12-28&tipoSerie=serie_generale&tipoVigenza=originario),
the [MIT Roadworks Signage Regulation](https://www.mit.gov.it/sites/default/files/media/normativa/2016-02/Decreto_Ministeriale_10-07-2002_all_1.pdf)
and [D.P.R. 151/2012](https://www.mit.gov.it/sites/default/files/media/normativa/2016-02/Decreto_Presidente_Repubblica_numero_151_30-07-2012_all_1.pdf).
The [OpenStreetMap Italian sign tagging reference](https://wiki.openstreetmap.org/wiki/IT:Road_signs_in_Italy)
documents the tag syntax and ambiguous older codes.

Geographic data comes from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
via the project's existing [Geofabrik Italy Islands extract](https://download.geofabrik.de/europe/italy/isole.html).
Geographic derivatives remain under ODbL. Keep the existing attribution when
redistributing the tiles.

The input replication timestamp is `2026-11-29T21:21:19Z` (sequence `4044`).
The import uses the existing bake bounds, from 38.045 to 38.230 north and
13.235 to 13.455 east. After a general city bake, merge the signage fields
back into the terrain tiles using the same PBF when reproducibility matters.

```text
python tools/signage.py data/city/isole-latest.osm.pbf --write --report <report.json>
```

Omit `--write` for the same census and placement selection without changing
tile files. The tool uses the bake environment's `osmium` dependency.

The focus passes are repeatable after that city import:

```text
python tools/signage_oneway.py data/city/isole-latest.osm.pbf --write --report <oneway.json>
python tools/signage.py data/city/isole-latest.osm.pbf --noce-surface --write
python tools/signage.py data/city/isole-latest.osm.pbf --ungheria-lot --write
python tools/signage_kerb.py --write --report <curb.json>
```

The one way pass verifies raw way endpoints and actual intersecting roads.
It added a one way and a no entry board on Via Folengo by Politeama and three
boards at Noce. Its report records the way and junction nodes used to
infer their placement. Layouts without a clear support and facing are skipped.

The Noce pass admits an OSM lot with explicit asphalt, paid usage and open
access. It clips its verified asphalt footprint into two tiles and feeds that
surface through the existing street geometry and driving masks. The Ungheria
pass adds the mapped surface lot and retains existing hard pavement only.
The park is listed as public paid parking by [AMAT](https://www.amat.pa.it/parcheggio-piazzale-ungheria/).

A separate coordinate audit found 312 signal nodes and all 312 had a baked
signal within 2 m. The current traffic light system therefore keeps the same
source sites. The extract had 3,646 crossing nodes. Of those, 3,204 matched
an existing baked crossing within 2 m and 441 additional nodes had explicit
marking tags. The importer carries the marked points into their owning tiles.

The census counts each qualifying OSM object once per category. Categories
overlap. The original game column instead describes baked records. A long
OSM way can appear in more than one tile, so road counts use different units.

| Category | OSM objects | Original baked records | Scoped import |
| --- | ---: | --- | --- |
| Traffic signs | 351 | 0 physical signs | 14 mapped boards and 221 inferred boards |
| STOP | 330 | 0 explicit records | 162 boards and 293 paint anchors |
| Give way | 163 | 0 explicit records | 54 boards and 149 paint anchors |
| Traffic signals | 312 | 312 signal nodes | Existing sites verified |
| Crossings | 5,281 | 3,205 crossing nodes | 441 additional marked nodes |
| Speed limits | 1,786 | 1,636 road records with a speed limit | 14 mapped boards |
| One way | 4,710 | 6,406 road records with direction | Five inferred boards and existing approach direction |
| Access restrictions | 2,435 | No directly comparable field | Census |
| Parking facilities | 422 | 367 parking areas | 64 explicit tariff lots |
| Individual bays | 195 | 0 mapped individual bay records | 193 outlines |
| Accessible parking | 7 | 0 accessible bay records | 5 individual outlines |
| Parking lanes | 15 | 28 road records with side data | 1,049 additional reconstructed AMAT curb bays |
| Paid parking | 72 | 0 explicitly classified painted bays | 22 paid lots, 42 free lots and 1,049 paid curb bays |
| Bus lanes | 39 | No directly comparable field | 8 BUS anchors |
| Cycleways | 337 | Geometry and routing tags with different units | 4 bicycle anchors |
| Speed bumps | 7 | Generic road wear and map features without a matching field | Census |
| Speed cameras | 9 | No directly comparable field | Census |
| Parking meters | 12 | 0 explicit records | Census |
| Lane and turn tags | 1,184 | 1,881 road records with a lane count | 11 directional arrow anchors |

The final overlay adds 513,082 bytes across 188 tiles, with the original terrain and
other records preserved. The report produced by the import command contains
the counts by tile, source type and broad geographic zone. Of the 349 sign
nodes, 43 had an absolute direction and 5 a relative one. Placement excludes
266 typed signs without usable compass directions, 44 unsupported sign tags,
20 obstructed physical positions, 266 obstructed inferred positions, seven
ambiguous approaches and three cases without a reliable roadway width.
Parking excludes 67 non-public lots, two bays without outlines and one
incomplete polygon. The game makes a further surface and clearance check
before drawing a paint anchor or spawning a parked vehicle.

## Placement and parking

An absolute bearing on a sign records the direction its face points. The engine
converts it to the game's east and south coordinate axes. It puts boards on the
terrain or raised surface as appropriate. Building footprints and multi-level
road surfaces are checked before placement. A source sign and an inferred sign
carry distinct provenance. Only sign types and approaches supported by the data
are used. Existing traffic light simulation is independent of the renderer.

Parking paint and parking cars derive their poses from the same footprint.
White requires explicit `fee=no`, blue requires `fee=yes`, and yellow requires
a known reserved use. Public surface lots with a known tariff may be filled with
inferred rows when the outline has room for an access aisle. An eligible mapped
stall takes precedence over reconstruction. Where fee is unknown the renderer
leaves the outline uncolored. The accessible bay includes a procedural wheelchair
symbol. Random parked cars skip reserved bays and use the existing placement
checks for crossing, bus stop, wall, tram track and vehicle clearance.
Turn arrows and BUS and bicycle markings derive from explicitly tagged layouts.
The renderer clips their inferred positions to valid street surfaces. Nearby
reserved lane markings also keep procedural parked cars clear.
Paint conflicts use the marking footprint: give-way teeth use a 2.2 m clearance
from crossings, while STOP and lane markings retain 3 m. This preserves the
mapped give-way marking at Via Dante that clears its nearby zebra.

### Politeama, Via Libertà and Via Dante

A follow-up toward Piazza Virgilio and Stazione Lolli added 76 blue bays:
10 on Via del Fervore, 13 on Via Giacomo Cusmano, 15 on Via Cantiere
Finocchiaro and 38 on Via Giuseppina Turrisi Colonna. The curb overlay now
contains 1,049 bays. The Piazza Virgilio and Via Francesco Ferrara rows
could not be matched securely to their published endpoints. The repeated
Via Giuseppe Piazzi entry with contradictory sides and the theatre-front
row without a resolvable side were kept out of this pass.

`tools/signage_amat_rows.json` retains the documented street, endpoints, side
capacity and orientation from the [Zone B order](https://www.amat.pa.it/wp-content/uploads/2026/08/1462-Sosta-tariffata-Zona-B.pdf)
and the [Zone C order](https://www.amat.pa.it/wp-content/uploads/2026/08/1463-Sosta-tariffata-Zona-C.pdf).
`tools/signage_kerb.py` matches those rows to the baked OSM roads, keeps their
side and capacity limits, and tests the surface, clear road width, crossings,
junctions, buildings and other obstacles. The tariff comes from the order.
The individual polygons are inferred from the game's road geometry.

The 1,049 blue curb polygons include 204 of 326 documented places on Via
Libertà and 241 of 291 on the six streets approaching or crossing Via Dante.
The remaining reconstructed bays are withheld by surface, clearance, endpoint
or obstruction checks. The Dante area added 98 on
Garzilli, 54 on De Spuches, 43 on Sammartino, 41 on Villafranca, three
on Piazzi and two on XX Settembre. The baker skipped the remaining stalls
where the game geometry could not accommodate them safely.

On Via Dante itself, the route from Castelnuovo to Stazione Lolli has
26 mapped crossing points and two signal sites within 16 m of the sampled
corridor. The first zebra is just west of Piazza Castelnuovo. The next
signals and stop paint are at Via Sammartino and Piazza Virgilio. The
2026 Zone C paid annex lists nearby side streets and uses Via Dante as a
boundary, but does not allocate tariffed stalls to Via Dante itself. A live
OSM check on 2026-11-30 of the four named Via Dante road ways in this corridor
(including [way 683550692](https://www.openstreetmap.org/way/683550692) and
[way 1011293940](https://www.openstreetmap.org/way/1011293940)) found no
`parking:lane`, parking-side, or curb-fee tags. Therefore this bake has no
source-supported blue curb bays on Via Dante; adding them would invent a paid
allocation. The plan's separate non-tariffed rows on Dante do not identify
individual white and yellow bays, so those remain unclassified too.

The Zone C annex separately lists 12 tariffed spaces at Piazza Stazione Lolli
in front of Teatro Dante, but reports 12 on the right and 0 on the left while
describing perpendicular parking on both sides. That inconsistent layout is
not inferred onto the Via Dante carriageway. Existing white paint from an
explicitly free lot is verified near Via Roma. The blue Noce lot and the two
Via Folengo boards were verified in gameplay.
([Palermo deliberation archive, D.G.C. 227/2026](https://servizionline.comune.palermo.it/portcitt/pu/push-tabella-delibere.do?SERCOD=6000&TD=DGC&nomeTabella=FO_SCEDELIBERE))

## Diagnostics and verification

`?signageStats` shows active tile, sign and parking counts. `?signagePreview`
shows the technical gallery. `?debug` also exposes `window.game.signage.stats()`.
The flags `signageVertical=off`, `signageBays=off` and `signageControls=off`
are useful for comparisons. With the default URL the city consumes its tile data
during regular gameplay.

```text
python tools/tests/test_sign_import.py
python tools/tests/test_signage_lanes.py
node tools/tests/signage-markings.mjs
node tools/tests/signage-parking.mjs
node tools/tests/signage-controls.mjs
node tools/build/signage-smoke.mjs
node tools/build/signage-smoke.mjs --city
node tools/build/signage-smoke.mjs --kerbs
node tools/build/build.mjs
```

The preview smoke checks missing fields, repeated tile drop and rebuild and
synthetic construction up to 50,000 signs in 50 tiles. The city smoke checks
published tile ownership and provenance, then invokes normal gameplay and checks
that resident tiles actually attach sign batches.

The binary build passes the city and curb checks in normal gameplay. The
Libertà approach loaded 613 painted AMAT bays and 378 vehicles in bays
across the resident tiles. The separate Via Ernesto Basile run loaded
24 priority boards and 12 control markings. These are resident totals.

Matched daylight captures cover Piazza Castelnuovo to Stazione Lolli,
Politeama, Libertà, Via Roma, Via Maqueda, Teatro Massimo, Notarbartolo,
Malaspina, Viale Regione Siciliana, La Cala, Porto, Ballarò, Noce, Zisa,
Mondello and Sferracavallo. Porto and Mondello were also captured at night
and Porto was checked in rain. Close comparisons at Via Roma, Zisa and Porto
checked parking clearance and clipped stripes. At the sampled Mondello
corner the pavement masks cannot establish two adjacent bars, so paint
is withheld there. Reuse the dimensions, coordinates and time with the
existing `enginebench.mjs look` harness for image comparisons.

Useful gameplay query strings:

```text
?play&at=-638,-971.3,-1.289
?play&at=-914,-888.7,-1.279
?play&at=-598.6,-1237.8,-2.665
```

In order, these open Via Dante from Politeama, the approach to Sammartino,
and Via Libertà next to reconstructed blue bays.

## Benchmark protocol

Repeat with desktop 1280 × 720, the same time and weather, and the same camera
locations. Investigate a repeated frame P95 increase above 10% or 2 ms,
whichever is larger, and any extra frame above 50 ms during the same drive.
Investigate a sustained CPU or GPU pass increase above 10% or 1 ms, whichever
is larger. These thresholds allow for the browser's scheduling variance. Static
geometry should add draw calls per visible batch, with counts returning to the
starting level when the same tiles are released.

```text
node tools/build/enginebench.mjs eval --spots qc,zisa,porto,mondello --desktop --q "p2p=off&time=12&weather=clear" --settle 2500 --file tools/build/signage-sample.js
node tools/build/enginebench.mjs look --spots qc,zisa,porto,mondello --desktop --times 12,23 --q "p2p=off&weather=clear" --out <temporary-folder>
```

Preliminary desktop samples at Quattro Canti used the same clear noon view.
The base came from `dbb2c18`. The no-data check used the base city with the
signage renderer installed. The vertical-only check also loaded the first
signage tile bake. The paint-only check used the migrated zebra and street
paint with the new vertical, control, and parking batches disabled.

| Quattro Canti, 180 frames | Base | No-data engine | Vertical only | Paint only |
| --- | ---: | ---: | ---: | ---: |
| FPS | 57.7 | 60.0 | 57.4 | 60.0 |
| P50 / P95 / P99, ms | 16.7 / 16.8 / 16.8 | 16.7 / 16.8 / 16.8 | 16.7 / 16.9 / 33.5 | 16.7 / 16.8 / 16.8 |
| Draw calls | 251 | 250 | 246 | 248 |
| Triangles | 756,176 | 756,492 | 755,226 | 756,912 |
| JavaScript heap, MiB | 296 | 259 | 258 | 285 |

These are individual runs. The P99 outlier occurred during a concurrent
local extract scan. Crowds and streamed tiles can vary between runs, so
changes in total triangles and heap include more than signage.

The core city integration was then measured with real streamed tiles.
At Quattro Canti it reached 60 FPS with a 16.8 ms P95 and a 16.9 ms P99.
The same static test reached a 16.8 ms P95 at Zisa, Porto and Mondello.
The residential sample near Via Ernesto Basile had 17 resident boards and
three stop or give way paint anchors. The clean-weather camera was active
with traffic and pedestrians enabled throughout.

| 25 s paired drive through the centre | Base | Core city integration |
| --- | ---: | ---: |
| FPS | 59.1 | 59.4 |
| Frame P50 / P95 / P99, ms | 16.7 / 22.2 / 34.9 | 16.6 / 21.7 / 31.0 |
| CPU main task time per frame, ms | 8.95 | 8.92 |
| Frames above 50 ms | 4 | 2 |
| Mean draw calls | 167 | 165 |
| Mean triangles | 571,205 | 562,878 |

Use `enginebench.mjs drive --root <base> --rootb <working-copy> --desktop
--runs 1 --seconds 25 --settle 2500` with the same `--qa` and `--q` values
`p2p=off&time=12&weather=clear`. A separate `attrib` sample at Quattro
Canti recorded GPU main pass 5.66 to 5.93 ms, shadow 0.79 to 0.68 ms,
and estimated GL texture and buffer allocation 340.7 to 340.3 MB. Renderer
process CPU was 8.69 to 9.69 ms per frame in that single sample, near the
investigation threshold. The paired drive did not show a sustained increase
in main task time. These short desktop results leave mobile behaviour and
long memory soaks unverified.

The final production build, including the AMAT curb overlays, grew from
31,048.9 KB to 31,120.7 KB on the simulated gzip wire. Packed world data
grew from 17,628.6 KB to 17,682.9 KB on the same measurement. The atlas
and geometry are generated in the browser, so the build adds neither an
image nor a model download for signs.

One local desktop startup per build using `measure.mjs --startup-only
--profile desktop --net none --vsync` reached gameplay in 15.66 s for
the base and 14.76 s for the final build. These single cold samples
capture the observed startup times.

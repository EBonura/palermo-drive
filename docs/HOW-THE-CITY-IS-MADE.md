# How the city gets from map data to 3D buildings

Palermo Drive ships a baked copy of open map data, and the browser builds every building from its footprint when the tile around it loads: it extrudes the outline, picks a style for the district, lays facade tiles on the walls, and adds balconies and a roof. Heights come from surveys and lidar wherever those exist. The exception is a set of 255 landmark models, written by hand in code from reference photos, that replace the generic building on their footprint. That's why some buildings look individually made and most look like a well-informed interpretation.

```
OpenStreetMap   Comune survey   Regione survey   lidar + DEMs   orthophoto colours
       \              |               |               |              /
        +------------ tools/tiles.py (offline bake) ---------------+
                                  |
              world/manifest.json + world/tiles/i_j.json (500 m)
                                  |
                  src/city/world.js: streams tiles by distance
          +-----------------------+------------------------+
     full detail              low detail               far city
  src/buildings/buildings.js       lowBuildings (world.js)    src/city/context.js
  + landmark models      plain extrusions           boxes from far.bin
```

## 1. Data sources

Licences below are the ones the repo states ([README](../README.md), [assets/CREDITS.md](../assets/CREDITS.md)). The code is MIT; the baked map files are ODbL.

| Source | Used for | Licence |
| --- | --- | --- |
| OpenStreetMap (Geofabrik extract) | footprints, roads, names, building tags | ODbL |
| Comune di Palermo, Carta Tecnica Comunale, Unità Volumetriche (2013) | eave and foot heights, extra footprints, see [sources/comune-ctc-buildings.md](sources/comune-ctc-buildings.md) | CC BY 4.0 IT |
| Regione Siciliana, Carta Tecnica Regionale 1:10,000 | footprints for the towns outside the Comune, walls, trees, see [sources/ctr-sicilia.md](sources/ctr-sicilia.md) | CC BY 4.0 |
| Lidar DTM/DSM, Geoportale Nazionale | roof heights and ground | CC BY 4.0 |
| TINITALY 1.1 DEM (INGV) | the hills | CC BY 4.0 |
| Regione Siciliana orthophotos 2012-13 | roof and ground colours, what the yards are made of and some street kerbs, no imagery stored, see [sources/sitr-orthophoto-colours.md](sources/sitr-orthophoto-colours.md) | CC BY 4.0 |

## 2. Projection and tile grid

Everything is in local metres: origin at the Quattro Canti (`LAT0, LON0 = 38.11572, 13.36126`), x east, z south, one fixed scale (`KX`, `KZ` in [tools/bake.py](../tools/bake.py), mirrored in [src/core/core.js](../src/core/core.js)). The bake box is `BBOX_LL` in [tools/tiles.py](../tools/tiles.py), roughly the whole comune plus Mondello and the coast. Tiles are 500 m squares named `"i_j"`, and a building belongs to the tile that holds its centroid (the average of its vertices). The file format is in [TILES.md](TILES.md). There are 1,122 tile files in `world/tiles/`.

## 3. The offline bake

[tools/tiles.py](../tools/tiles.py) does the work (`parse_buildings`, `tile_payload`). In order:

1. **Footprints.** OSM building ways and multipolygon relations become outlines with courtyard `holes`. Anything under 4 m2 is dropped. [tools/footprints.py](../tools/footprints.py) adds Comune survey buildings OSM lacks (ids start with `x`; 1,526), after dropping units that more than 20 % overlap an OSM building, slivers and sheds, and merging touching units. [tools/ctr_buildings.py](../tools/ctr_buildings.py) does the same from the regional survey around Monreale, Isola delle Femmine, Bellolampo, Belmonte Mezzagno and Capaci (ids start with `c`).
2. **Heights**, first source that has an answer wins:
   - the 2 m lidar rasters ([tools/lidar_raster.py](../tools/lidar_raster.py)): roof is the median of the surface model over samples inside the outline, ground is the terrain model under it (`raster_shape`). Coverage is only the coastal belt, about a fifth of the box, according to that file's header;
   - lidar point queries ([tools/lidar.py](../tools/lidar.py), `lidar_shape` in bake.py);
   - the Comune survey's eave height (`ctc_shape`, flagged `e`);
   - otherwise an estimate (`building_height` in bake.py): the OSM `height` tag, else `building:levels` times 3.4 m plus 1, else a rule by building kind with a per-id hash.
3. **Height sections.** When the roof samples inside one outline spread by more than 5 m (`SPLIT_SPREAD`), the footprint is cut into `parts`, each with its own roof elevation. Without a courtyard the parts partition the footprint (`split: 1`); with one, only the sections more than 3.5 m above the main body are kept, as towers.
4. **Colour.** [tools/colours.py](../tools/colours.py) adds a roof colour `rc` from the orthophotos to the buildings where confidence is high enough (62,494 of the 86,976 baked).
5. **Special cases** after the main bake, for example [tools/zen_portals.py](../tools/zen_portals.py), which cuts passages through the ZEN housing blocks and marks the bridge volumes `yb`.

What a record in a tile's `buildings[]` carries:

| Field | Meaning |
| --- | --- |
| `id` | `w` OSM way, `r` OSM relation (`.k` per outer ring), `x` Comune extra, `c` regional survey |
| `p`, `holes` | outline and courtyards, flat `[x, z, ...]` in metres |
| `h` | height above ground (estimate, or `r - g` when measured) |
| `r`, `g` | absolute roof and foot elevation, only when measured |
| `parts`, `split` | height sections: `[outline, roof elevation]` pairs |
| `e` | `r` is an eave (survey), so a pitched roof stands on top of it |
| `c` | 0 to 999, a hash of the OSM id; the seed for every random choice |
| `rc` | roof colour from the orthophoto |
| `n`, `t`, `lv`, `hi`, `am`, `col`, `rs` | OSM `name`, `building`, `building:levels`, `historic`, `amenity`, `building:colour`, `roof:shape` |
| `k` | `"church"` |
| `yb` | volume starts this many metres above ground (archways) |

Counted over `world/tiles/` with a script: 74,980 of 86,976 buildings have a measured roof (`r`), 49,105 of those from the survey's eaves. The other 11,996 have an estimate. `rs` is baked but nothing in `src/` reads it.

## 4. From one footprint to one building

[src/buildings/buildings.js](../src/buildings/buildings.js), `buildBuildingsIter`, called per tile by [src/city/world.js](../src/city/world.js).

1. **Clean-up.** `buildLookupsIter` indexes buildings and roads. A building whose outline sits inside a larger one of about the same height (within 2 m) is a duplicate and is dropped (`dupIds`).
2. **Storeys.** Where the baked height is only the generic estimate (3 to 6 storeys), `applyDistrictHeights` in [src/city/districts.js](../src/city/districts.js) replaces it with a storey count drawn from the district's table (`fl`, `flA`), keyed on position and footprint. Measured, tagged, named and church buildings are left alone.
3. **District.** `zoneAt` picks one of 46 `ZONES`: street-name rules first (Via della Liberta, Corso Calatafimi and others), then a weighted nearest-seed lookup over hand-placed seeds, then `centro` within 1.5 km of the origin and `periph` beyond. A zone holds palettes, style weights, storey tables, grime and roof habits ([districts.md](districts.md)).
4. **Style.** `chooseStyle` returns one of the `STYLES`: `bar` (baroque palazzo), `n19`, `res`, `pw` (1950s block), `blk`, `pal`, `lib` (Liberty villino), `ins` (ZEN-type insula), `fish`, `ind`, `silo`, `ruin`, `church`, `low`. Churches, historic and grand-named buildings are special-cased; under 5.2 m it's `low` or `fish`; elsewhere zone weights are filtered by what could exist (`ELIG`: a sacco block needs five storeys, an insula needs a big footprint) and by an era ramp (`PWH`, taller means more likely post-war).
5. **Walls.** Each outline edge is classified by `emitSolid`: `court`, `party` (touches a neighbour), `street` (a road within 3.2 m of the point 2.2 m out, or further for set-back fronts) or `back`. Walls start at the ground height under each vertex, so they follow slopes.
6. **Facade.** All wall texture is one 2D-array atlas of 256 px layers painted on canvases ([src/buildings/atlas-layers.js](../src/buildings/atlas-layers.js)), built by `buildAtlasIter` (in the work pool when available) and seeded per layer. Windows, shutters, plaster wear and shop fronts are painted into those tiles; the geometry only repeats them in strips per bay and storey with a per-vertex layer index. Street walls get a ground floor chosen per bay from the style's weighted list (`g_shop_s`, `g_arch`, `g_door`, `g_garage`...), a piano nobile in palazzo styles, and repeated upper floors. In the old town, `oldHouses` cuts one long street wall into 10 to 24 m "houses" with their own colour, bay width and storey count.
7. **Balconies** are real geometry (`balcony`, `obalc` for iron balconies on brackets, `pwBalc` for deep post-war ones), railings in a separate alpha-tested mesh, with a per-style habit.
8. **Roofs.** `emitSolid` gives a convex outline under 520 m2 (no courtyard, at most 14 vertices) a hipped tile roof with a probability that falls with height; everything else is a flat terrace with a parapet. `roofProps` adds stair boxes, water tanks and antennas. The roof tint is the orthophoto `rc` where it exists.
9. **Colour.** First hit wins: a spec's `col`, the OSM `building:colour`, exposed brick, then the zone's plaster or stone palette indexed by `b.c`, darkened and greyed by the zone's `grime`.
10. **Seeding.** Choices come from `rng(b.c * 7919 + 13)` ([src/core/rng.js](../src/core/rng.js)) and from sine hashes of positions (`hh`). `Math.random` appears in neither `buildings.js` nor `districts.js`, so a building is identical on every visit and every device.

The result is merged per 250 m chunk into one opaque mesh and one railing mesh.

## 5. The hand-made buildings

Two things sit on top of the procedural layer.

**Facade specs.** [assets/facades/specs.js](../assets/facades/specs.js) holds 19 entries keyed by building id (Palazzo Galletti, Hotel de France and so on): style, storeys, bay width, window type, balcony pattern, colour. A few carry per-wall overrides with facade tiles drawn in code ([src/buildings/hero-facades.js](../src/buildings/hero-facades.js)). Everything else about those buildings is still the procedural path.

**Landmark models.** `CITY_LANDMARKS` in [src/landmarks/landmarks-city.js](../src/landmarks/landmarks-city.js) has 255 entries (counted by importing the module in node), and [src/landmarks/landmarks.js](../src/landmarks/landmarks.js) adds ten older ones for the centro (`CENTRO_LANDMARKS`). Each is a function, in one of the `src/landmarks/lmc-*.js` files, that builds geometry and paints its own textures on canvases with the primitives in [src/landmarks/lmc-kit.js](../src/landmarks/lmc-kit.js) (`bx`, `cyl`, `extrude`, `prism`, `archBay`, `paintAshlar`, `crag` and others). The file headers list the Wikimedia Commons photos each one was drawn from (looked at, nothing copied) and what wasn't drawn. There are no model files and no scans.

An entry is `{ name, x, z, radius, skipIds, build(ctx), walls?, dropWalls?, pave? }`. `world.js` builds it with the full-detail tile that holds `(x, z)`, after waiting up to eight seconds for the neighbouring ground to load, so it stands on the streamed terrain. `skipIds` lists OSM ids that the generic builder leaves out of that tile (203 of the 255 entries replace at least one footprint; the other 52 are standalone monuments, gates and the like). Some models carry a copy of the OSM outline and are laid out in a local frame anchored to it (the Pieta church, for one). Collision walls of the replaced footprint stay unless `dropWalls` says otherwise. Landmarks appear at full detail only; the low-detail ring still draws the plain extrusion.

## 6. Levels of detail

Each tile has a `lod` in `world.js`: 2 full, 1 low, 0 nothing. `CFG` sets the defaults (changeable with `rfull`, `rlow`, `tricap` in the URL): full detail within 450 m, low detail within 1,400 m, tiles within 150 m always full, and a resident triangle cap of 1.2 million, with the nearest tiles claiming the budget first. Low detail (`lowBuildings`) is a plain extrusion with a palette colour or `rc`. Beyond it, [src/city/context.js](../src/city/context.js) extrudes flat-coloured boxes from `assets/world/far.bin`, baked by [tools/farcity.mjs](../tools/farcity.mjs) from the same tiles. For the rest see [PERF.md](PERF.md) and [PERF-ENGINE.md](PERF-ENGINE.md).

## 7. Doing it for another city

The order, with the commands the tool headers give (the Python tools run in `tools/.venv`, and their data lands in git-ignored `data/`):

1. `tools/.venv/bin/python -I tools/tiles.py --fetch-only` downloads and extracts the OSM data (needs `osmium`; `--overpass` is the alternative).
2. Elevation: `python3 tools/lidar_raster.py fetch dtm dsm`, then `build`; `tools/.venv/bin/python -I tools/lidar_hills.py fetch`; `python3 -I tools/dem.py fetch`.
3. Optional height and footprint sources: `tools/footprints.py PATH/VOLUMETRIE_7792.shp`, `tools/ctr_buildings.py`, and the orthophoto colours (`tools/orthophoto_fetch.py`, then `tools/orthophoto_colours.py sample --cache ...`).
4. `tools/.venv/bin/python -I tools/tiles.py --publish` bakes and installs `world/`. Then `node tools/farcity.mjs` for the far city and `tools/startmap.py` for the start map.

What you'd change: the origin and scale (`LAT0`, `LON0`, `KX`, `KZ` in bake.py, and the copy in core.js and districts.js), `BBOX_LL`, every data source above (the survey and lidar services are Sicilian and Italian), the `ZONES` and seeds in districts.js, the street-name rules and market-street lists in buildings.js, the ground-floor mixes, and the landmark list. Most of the repo's Palermo-specific character is in those last three.

Honest limits. The footprints and heights are real, but the facade of an ordinary building is a plausible reading of its district, not a copy of the real front; shop signs, balcony positions and colours are style draws. The lidar rasters cover about a fifth of the box, and about 12,000 buildings have no measured height at all; most of those take their storeys from the district tables. The survey is from 2013 and its heights are eaves. Roofs follow two rules (hipped or flat), so real pitched and complex roofs are missing. The 255 landmarks and 19 specs took photo-by-photo hand work, and nothing automates that part.

## 8. Which file answers which question

| Question | Open |
| --- | --- |
| Where do heights come from? | `parse_buildings`, `raster_shape` in tools/tiles.py; [sources/comune-ctc-buildings.md](sources/comune-ctc-buildings.md) |
| What's in a tile? | [TILES.md](TILES.md) |
| Why does this street look like this? | [src/city/districts.js](../src/city/districts.js), [districts.md](districts.md) |
| How is a wall drawn? | `emitSolid`, `edge` in [src/buildings/buildings.js](../src/buildings/buildings.js) |
| What do the facade tiles look like? | [src/buildings/atlas-layers.js](../src/buildings/atlas-layers.js) |
| How is a monument modelled? | [src/landmarks/lmc-kit.js](../src/landmarks/lmc-kit.js), then any `src/landmarks/lmc-*.js` |
| How was a district checked against reality? | [docs/faithfulness/](faithfulness/), [palermo-style-guide.md](palermo-style-guide.md) |
| What streams when? | `CFG` and `lowBuildings` in [src/city/world.js](../src/city/world.js), [src/city/context.js](../src/city/context.js) |

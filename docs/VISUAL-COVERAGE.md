# Palermo Drive visual coverage

Run from the checkout with build dependencies installed.

```sh
tools/release/withbrowser.sh node tools/perf/visual-inventory.mjs > /tmp/palermo-inventory.json
node tools/perf/visual-index.mjs /tmp/palermo-inventory.json [BUILD] > /tmp/palermo-inventory.html
```

Omit [BUILD] for the source list or replace it with the compiled directory for packaged image counts and sizes. The report enumerates every registered street model with its triangle counts, the building layer names, leaf UV bounds, source images and candidate procedural painters. It reads the real registries before loading a map. The painter scan is a discovery aid. It includes support code and cannot find every custom geometry builder. Follow each family into its placement, rendering, shader and distant representations. Do not count a file as improved just because it appeared in the report.

## Citywide polish goal

Cover the full playable map in addition to the asset families below. Track street-level, driving and elevated views. Make the neighbourhoods recognisable from the architecture, public space, vegetation and local materials. Preserve the existing driving and walking controls, the 3,000 triangle vehicle cap and the identity of the game. Check interactive props for clipping, collision, scale and changes of detail. Include loading, tile transitions, camera motion and sustained performance in the review. Keep the current test build stable and production untouched until requested.

| Review area | Focus | Pending evidence |
|---|---|---|
| Historic centre, Kalsa and markets | Shopfronts, roofs, stone, signs, pedestrians and clutter | Moving day and night views, interaction checks |
| Foro Italico, port and Sant’Erasmo | Promenade, waterfront, working port and sea | Flight and both driving directions |
| Libertà, Politeama and stadium | Avenue shade, street furniture, apartment blocks | Traffic density, shadows and foliage transitions |
| Mondello, Addaura and Sferracavallo | Lidos, villas, coastal rock and fishing villages | Beach views and shore approaches |
| ZEN, Borgo Nuovo, CEP and Uditore | Postwar housing, retail and open space | Reference-matched street and skyline views |
| Brancaccio, Sperone and southeast | Industrial façades, rail, warehouses, residential streets | Side roads and arterial drives |
| Monte Pellegrino, Bellolampo, Monreale approaches | Hillside vegetation, cliffs, suburban transitions | Distant views, switchbacks and streaming |
| Remaining playable districts and roads | Reconcile sampled views with actual tile and asset registries | Missing-location audit and follow-up tests |

Aim for steady 60 FPS on mobile. Record median and tail latency, frames above 25 and 50 ms, calls and triangles in matched views. Separate desktop proxies and real device results. Identify regressions before advancing a build.

## Current ledger

| Family | Evidence | Remaining work |
|---|---|---|
| Street trees | 22 registered tree and shrub variants, 61 geometry levels. Test for invalid geometry, UV clipping and opaque/cutout material selection. | Distant stand-ins checked at noon and night, including mixed species, flight and fades. Via Emiro Giafar approach and all mapped deck footprints checked. Inspect crown edges on tight flyover bends. |
| Building atlas | 301 named layers in the latest catalogue. 37 changed in the storefront pass and 91 in the following balcony pass, with some overlap. All 8 mip levels matched the reference calculation. | Individual atlas review complete. Check in-world scale, seams and visibility on roof, industrial, coastal, religious, landmark and residential variants. |
| Street furniture | 74 of 107 registered variants use the shared furniture finish. | All 74 isolated, both sides rendered. 22 multi-level designs checked at ten angles. Follow up in streets on weathering and light response. |
| Ballarò, Capo and Vucciria | All five stall bodies, four striped awnings, tarp and crate pile share the existing furniture map. Frame and goods position, tint and UV streams match the intact models. Vucciria fruit and canopy captures at (322.7,-336.7) and (320.6,-355.5). Checked 78 routes and stall clearance. | Fish, cured meat, cheese and signs now use the 64px strip of the shared atlas. Verify moving shots, shadows and closing time on a phone. |
| Other registered props | 11 remaining after excluding furniture and trees. Seven parked vehicles use screen-size LOD. The largest in the parked registry has 2,866 triangles. Both signals, billboard, weeds and parked scooter checked. | Verify moving traffic and transitions on device. |
| Source images | 545 files at the 15 December census, including 302 sky pages, 204 pedestrian images and 31 UI files. | Trace live use, distinguish source art and material data, preserve readability and attribution. |
| Procedural artwork | 96 direct, 100 helper, 31 canvas-context and 68 geometry candidates in the latest census. | Audit roads and markings, signage, walls, bridges, water, weather, terrain, vegetation, stadium, jobs, event spaces, people, vehicles and interiors, effects and UI. |

## Checks for each pass

- Compare identical locations, times and camera poses in the old and new builds. Test close, moving and distant views, including daylight and night.
- Keep mobile composition and legibility. Inspect alpha coverage and mips. Keep vehicle geometry within the 3,000-triangle close budget.
- Run the 22-second Via Maqueda and Foro Italico runs sequentially. Record frame time tails, slow frames, render time, triangle counts and draw calls alongside FPS. Distinguish desktop WebKit tests from phone measurements.
- Compare against the last accepted version. Keep staging stable during phone tests and publish only on request.

```sh
node tools/perf/gpucost.mjs drive --root dist-stg --spots maqueda,foroBack --cam 0 --time 13 --secs 22 --limit 100
node tools/tests/atlas-mips.mjs
node tools/tests/balcony-detail.mjs
node tools/tests/vehicle-screen-lod.mjs
```

## Civic furniture

[Via Volturno's drinking fountain](https://palermo.repubblica.it/cronaca/2019/07/24/foto/palermo_ritornano_le_fontanelle_pubbliche_la_prima_inaugurata_in_via_volturno-231889813/1/) and [the Palazzina Cinese garden](https://www.beniculturalionline.it/location-2602_Palazzina-Cinese.php) informed the cast iron posts and stone basins. An open rim exposes the pool. Baskets now stand on the ground, lamps connect to their brackets and agaves use a dedicated leaf swatch.

Run `node tools/textures/furniture.mjs` to regenerate the 1024 × 768 v6 atlas. Keep v5 available to cached builds. Run `tools/release/withbrowser.sh node tools/build/furniture-atlas-smoke.mjs` to verify 74 variants across 92 mesh levels. Packing after welding reduced unique vertex and index buffers from 1,043,294 to 645,058 bytes, including the extra detailing (13,209 to 13,389 triangles across the library). Ceramic bollards retain full precision palette colors. These totals describe stored meshes, not frame rates.

## Market detail and geometry

The [Vucciria fish counter](https://note.com/alberocooking/n/nc161518e1f35) and [cheese at Ballarò](https://commons.wikimedia.org/wiki/File:Mercante_di_formaggio_del_mercato_storico_di_Ballar%C3%B2_a_Palermo.jpg) informed the original illustrations. Rebuild the common atlas with `node tools/textures/furniture.mjs`. The file grew from 185,576 to 206,116 bytes. At RGBA8 with mipmaps the extra 64 rows cost about 341 KiB on the GPU.

The census counts 491 authored locations. The fountain clearance filter leaves 484 tables. Compared with f5ce7936, these use 101,331 triangles instead of 107,430 and 206,063 indexed vertices instead of 322,290 across all placements. The fish counter falls from 360 to 165 triangles. The meat counter rises from 190 to 256. Geometry is shared by instances. These are neither individual frame counts nor memory savings per placement.

In the 1152×648 Chromium probe, the fish, meat and wider views sustained 60 FPS before and after this change. No frames exceeded 25 ms during 210 sampled frames per view. Median scene calls varied from 80/167/128 to 81/171/130 with moving characters. Market batches stayed at 12 per open market. WebKit on Mac measured 60.27 and 59.97 FPS on the two drive routes, with p99 frame intervals of 19 ms on both. The local measurements predate the change of Newbookclub location. Recheck on mobile.

```sh
node tools/tests/market-models.mjs
node tools/tests/market-routes.mjs
tools/release/withbrowser.sh node tools/perf/market-check.mjs <local-build> /tmp/market-noon 13
tools/release/withbrowser.sh node tools/perf/market-check.mjs <local-build> /tmp/market-evening 19.5
```

## Street waste and discarded furniture

[Palermo photo reference at ZEN 2](https://palermo.repubblica.it/cronaca/2021/03/05/foto/palermo_capre_sui_materassi_abbandonati_le_immagini_del_degrado_allo_zen_2-290511569/1/). Compared matching isolated views of 14 props including burnt piles, mattresses, paper and cardboard. Eight patches share a 64 px row of the existing atlas (+18,498 bytes WebP, about 341 KiB more with RGBA8 mipmaps). No additional texture sampler.

The 24 affected models across 42 geometry levels retain the same triangle counts. After welding, their combined geometry buffers went from 952,162 to 625,782 bytes and 24,375 to 12,948 vertices. These are registry totals, not per-frame savings. Small hard-surface models gained UV bytes. Check sack creases at grazing angles and distant litter on mobile.

Mac WebKit, 1688×780, 22 seconds each, including the daytime club and Sciarra changes. Via Maqueda measured 60.12 FPS, 4 frames over 25 ms, 3.22 ms render time, 278 calls and 549k triangles on average. Foro Italico toward Porta Felice measured 60.07 FPS, 3 frames over 25 ms, 3.75 ms render time, 474 calls and 917k triangles. Both p99 intervals were 20 ms (previously 19 ms), with no frames over 50 ms. Neither route measures the club up close.

## Foro Italico, hedge, lido kiosk and supermarket sign support

References include [Mare verde, Marco Bruni / Divisare](https://divisare.com/projects/122131-italo-rota-marco-bruni-mare-verde) for the glazed seafront posts and [Mondello beach bar photos](https://www.tripadvisor.it/Restaurant_Review-g187890-d4970540-Reviews-Ombelico_Del_Mondo_Mondello-Palermo_Province_of_Palermo_Sicily.html) for timber and shade. The small beach kiosk is a generic design. The shop's actual sign faces are separate from the support.

The 452 post positions still use the 11 original paint layouts. Each cell has one instance group for the posts with a palette offset in its existing colour buffer. Physics retains an individual matrix per position. The map is shared with the furniture atlas. The untextured path uses the former per-colour groups. Use the inventory's sharedWith field to avoid counting the aliases ten times. The combined indexed geometry for the 14 variants changed from 204,558 to 54,286 bytes excluding materials and instance matrices. Posts remain at 175 triangles. Hedge sections are now 38 instead of 12 triangles, kiosks 318 instead of 54. Monitor hedge density on Via Libertà and kiosks at Mondello on a phone.

```sh
tools/release/withbrowser.sh node tools/perf/foro-posts.mjs <build-before> /tmp/foro-before 13 --baseline
tools/release/withbrowser.sh node tools/perf/foro-posts.mjs <build-after> /tmp/foro-after 13
```

Local Chromium at 1152×648, noon light (13:00), 210 measured frames per pose. Close, shoreline and road median calls were 364/396/216 before and 352/378/207 after. Triangle counts were 630759/657288/375797 before and 627237/647296/372186 after. Traffic and pedestrian motion contribute to the variation. All six samples held 60 FPS with zero frames over 25 ms. The test compared every palette index to the position hash and found all 452 unique positions on both builds. An isolated collision tilted the struck post only. A hard edge remains visible where the verge meets the lawn near (1074,-193). The street bake treats cycleways as centrelines only. Investigate the local ground layers and current path photos before changing the surface.

Mac WebKit, 1688×780, 22-second drives. Final Via Maqueda run measured 59.87 FPS, p99 21 ms, 9 frames over 25 ms, max 53 ms, 2.89 ms render, 276 calls and 539k triangles. Foro toward Porta Felice measured 60.00 FPS, p99 20 ms, 1 frame over 25 ms, max 33 ms, 3.63 ms render, 466 calls and 919k triangles. A first run before the plant clearance measured 59.10/59.89 FPS, p99 31/20 ms. The previous build measured 60.12/60.07 FPS, p99 20/20 ms. Variation on Maqueda warrants more runs on a device. The tests establish fewer calls by the posts, but do not establish faster mobile frame times.

The same probe with `13 --plain` verified the detail-off fallback, including 452 positions, 11 separate designs and the single-post collision.


## Foro Italico cycle path

The [Mare Verde project photos](https://divisare.com/projects/122131-italo-rota-marco-bruni-mare-verde) informed the green concrete and white resin detail. The arcs are an interpretation. Covers the roadside section only, stopping at road crossings and the narrow end near Porta Felice. The original horizontal cut at the bottom of the close shot came from the capture camera. Repeated both sides of the comparison with a 20 cm near plane. The underlying mix of verge, paving and grass showed up independently in the triangle survey.

Two streamed meshes, 1,314 triangles combined and one shared 256² map. On a sloping test plane, 89,108 indexed bytes and four matching vertices at the joint. A sweep of 2,160 points checks the visible layer against streets and asphalt. Of 432 centre samples, 256 initially still had the gravel driving response. The finished concrete overrides gravel inside the three paved runs. All 432 now register hard and raised both at 13:00 and at 22:00 with the local mask fallback. All 452 posts retain the right colours and independent collisions.

```sh
tools/release/withbrowser.sh node tools/perf/foro-posts.mjs <build> /tmp/foro-day 13 --surface
tools/release/withbrowser.sh node tools/perf/foro-posts.mjs <build> /tmp/foro-night 22 --surface --local
```

Chromium at 1152×648 held 60 FPS in the three daylight poses before and after. Median calls 352/379/210 before, 350/379/210 after. The route adds one draw per visible tile, within scene variation. WebKit on Mac measured 60.07/60.09 FPS, p99 20/19 ms, maximum 34/30 ms and 3/2 frames over 25 ms. Mean render 3.02/3.39 ms, 277/466 calls, 538k/919k triangles over Via Maqueda and Foro Italico respectively. These figures do not establish a mobile speedup.

## Parked scooters and moving Vespa silhouettes

[Palermo rally photographs](https://palermo.repubblica.it/cronaca/2014/04/06/foto/la_vespa_supestar_a_palermo_raduno_e_sfilata_per_le_vie_del_centro-82876887/1/) informed the shields and bodies. The 76-triangle parked placeholder now uses the fleet Vespa with lights off and six screen tiers of 1440/1440/492/270/126/60 triangles. The three leanest meshes keep the floorboard and both wheels connected. The moving variants retain wheel pivots. The original scooter collision and knockdown rules remain.

Run `tools/release/withbrowser.sh node tools/perf/parked-scooters.mjs <build> /tmp/mondello 13` with `--baseline` for older builds. In the five-scooter Mondello row one tyre floated 15 cm before, all ten now match the ground. Three fixed Chromium views at 1152×648 had 360/388/442 median calls before and 364/391/438 after, with zero frames above 25 ms in each 120-frame sample. The close view adds about 4.7k submitted triangles. These are whole scenes with moving traffic and concurrent visual changes, not isolated model timings.

## Forecourts

The [Viale Regione Siciliana reference](https://palermo.gds.it/articoli/cronaca/2018/06/14/palermo-assalto-ad-un-distributore-di-benzina-impiegati-minacciati-bottino-di-cinquemila-euro-cd7facf3-7661-4794-9007-a2b0e8048e3f/) informed the price column and servicing area. Prices and hours on signs are fictional. Preserved the existing map sites, canopy colours and single draw per occupied tile. Added a shared 512×256 sheet (about 683 KiB RGBA with mipmaps) and one shared material with night emission. No dynamic lights.

Run `node tools/tests/forecourts.mjs` for all 125 stations. Originally 28 sites had pumps crossing pillars. Check both faces of each dispenser and price sign, spacing, collision counts, kiosk and fixture UVs. Geometry fell from 29,334 to 24,582 triangles and 3,168,072 to 2,310,708 bytes across the city. Only nearby tiles are resident, so the shared sheet adds memory locally. Inspect the five views at 13 and 22 with `tools/release/withbrowser.sh node tools/perf/forecourts.mjs <build> /tmp/station-13 13`.

## Telephone kiosks, letter boxes and bus timetables

[Palermo public phone booths](https://palermo.repubblica.it/cronaca/2021/08/09/news/le_ultime_ventotto_cabine_telefoniche_testimoni_di_un_epoca_tramontata-313499643/) and a [Sicilian double-slot letter box](https://castelvetranonews.it/notizie/curiosita/) informed the new shapes. Booths and boxes face away from walls or towards the street. The timetable area now fits the tall sign and shares the remaining pixels with the payphone keypad and postal instructions. Unchanged 1024×768 sheet, 104×224 timetable instead of 224×224. Inspect both on the bus stop and shelter. The inventory verifies all four printed faces. The booth grew from 116 to 130 triangles, the letter box from 34 to 44. No new draws or material slots.

## Outer districts and mobile performance

On Mac WebKit at 1688×780. Local staging-mode builds only. No phone measurement. Test the first stretch of each route with

```sh
node tools/perf/gpucost.mjs drive --root <build> --spots zen,sperone,brancaccio,cep,sferra,arenella,uditore,tn,oreto,villini --time 13 --cam 0 --secs 18 --limit 100
```

First survey of build dfd557a68f, with other visual work and builds on the same machine. Use for finding hotspots, not for comparing versions. The player drove 202–208 m per route.

| Scene | FPS | p99 interval (ms) | Frames over 25 ms | Mean calls | Mean triangles |
|---|---:|---:|---:|---:|---:|
| San Filippo Neri, Via Patti | 59.99 | 19 | 2 | 288 | 619412 |
| Sperone, Via Sperone | 58.78 | 32 | 25 | 177 | 237186 |
| Brancaccio, Via Brancaccio | 59.45 | 27 | 14 | 311 | 630221 |
| Borgo Nuovo, Via Tindari | 58.34 | 36 | 23 | 316 | 742239 |
| Sferracavallo, Via Sferracavallo | 58.44 | 39 | 30 | 276 | 642225 |
| Arenella, Via Papa Sergio Primo | 59.49 | 30 | 16 | 308 | 598602 |
| Uditore, Via Uditore | 58.89 | 37 | 29 | 274 | 531326 |
| Tommaso Natale, Via Partanna Mondello | 59.16 | 28 | 15 | 366 | 845853 |
| Oreto, Via Oreto | 59.79 | 23 | 7 | 227 | 361249 |
| Valdesi, Viale Giunone | 58.91 | 29 | 24 | 376 | 960501 |

The quieter repeat on build 0a26f09748 included one unexplained 1,417 ms interval on Via Tindari with game CPU time at most 15 ms. The 25-second trace with sections, frameprobe, uploads and shadertrace on that road recorded 60 FPS, three intervals over 25 ms, maximum 34 ms, no new links or streaming errors. Keep tracking the outlier.

Integration run on 23b58d0a69 before the vehicle preparation change, same viewport with 22 seconds per route.

| Scene | FPS | p99 interval (ms) | Frames over 25 ms | Mean calls | Mean triangles |
|---|---:|---:|---:|---:|---:|
| Via Maqueda, driving through Quattro Canti | 59.95 | 20 | 3 | 281 | 537294 |
| Foro Italico towards Porta Felice | 59.86 | 21 | 7 | 466 | 912040 |
| Borgo Nuovo, Via Tindari | 59.96 | 19 | 2 | 320 | 753439 |

The 68-layer outer-district pass retained the same atlas footprint. Building worker and main thread results agreed across 300 layers and nine mips. The fence fixture retained 11,666 panels on 12 tiles, 36 to 12 draws and 103,428 to 69,996 triangles. Road paint buffers dropped from 12,992,040 to 7,523,442 bytes across 212 tiles. Distant woodland dropped from 7,832 to 1,896 triangles across three tiles with three draws. All 1,146 woodland samples matched near species, scale and position. All 18 scrub sprites render after the winding correction. Aggregate fixture totals are not single-frame counts.

### Vehicle mesh preparation

```sh
git show 76879e32:src/vehicles/detail.js > /tmp/old-detail.mjs
node tools/perf/vehicle-reductions.mjs /tmp/old-detail.mjs
```

The median of seven alternating runs went from 161.15 to 59.74 ms on Node 22.15.0. This isolates cold-cache level construction for 39 fleet models. Hashes matched across all 234 comparisons including indices, paint, wheel pivots and normals. The selector now counts surviving triangles before generating any geometry. Reusable numeric scratch arrays scale with the largest source. Live traffic updates wheel poses, transforms and paint independently when packing the main camera batches.

### Compact roadside vegetation

Two four-float records per plant hold position and size, then tint and atlas cell. Dried reeds preserve tints above 1. Replaced the matrix, colour and rotation decoding. Each cell owns its quad for disposal. An 18-sprite test image was byte-identical before and after. The full Valdesi daytime probe saw 70,636 tufts in 56 resident cells, nine submitted. 5,368,336 bytes of instance data became 2,260,352 bytes plus 7,840 bytes for the cells' quads. Day and night loaded without shader errors. At the WebKit Viale Giunone pose both versions drew 30,814 scrub triangles in ten draws. No claim of a corresponding FPS gain.

```sh
tools/release/withbrowser.sh node tools/tests/scrub-atlas.mjs /tmp/plants.png
tools/release/withbrowser.sh node tools/perf/scrub-cells.mjs <build> /tmp/valdesi 13
```

### Promenade palms

[Palermo waterfront reference](https://www.italia.it/de/sizilien/erlebnisse-und-sehenswertes/palermo--die-promenade-und-der-hafen). Inspect three fan palms and both date palms at street height and from below. Check the petiole joins the crown, young fans open upwards and retained tips stay in place at distance. The visual inventory guards shared anchors and the 700 / 280 triangle limits. Both levels still use the existing atlas and distance policy.

The 30-frame WebKit census at 13:00, camera 0, recorded the following average solid palm triangles. These are submissions, not frame rates. Each view kept four solid draws. Date palms share a cutout material with broadleaf trees and are excluded here.

| View | Before | After |
|---|---:|---:|
| Valdesi | 13,000 | 11,584 |
| Foro Italico toward Porta Felice | 59,164 | 52,152 |
| Tommaso Natale | 6,965 | 5,856 |

### Windblown paper and leaves

All eight atlas cells now include printed or organic surface detail, including a fictional Magione concert flyer, a local paper, a sweet wrapper and a [Ballarò panelle](https://tour.palermo.it/it/palermo/cosa-vedere/dettagli/piazza-ballaro) paper. No additional sheets or draws. Cell indices take 96 bytes at the default density, down from 384. The 720-step Chromium fixture covers wind, vehicle wake, proximity, fight visibility and crossing a synthetic shore. It checks an exact checksum of the previous transforms and cell IDs, and the atlas boundary of every piece.

Run `tools/release/withbrowser.sh node tools/tests/wind-litter.mjs /tmp/litter.png`.

### Tree visibility at middle and far distances

Individual crown visibility now covers trees with at least 90 triangles. Smaller plants and plane cards retain contiguous cell uploads. At 13:00, 6 positions × 8 headings × 2 heights passed the Chromium same-frame comparison against whole tree cells. Zero changed stable pixels. Two views excluded 816 and 850 pixels respectively that changed between repeated controls. The independent cylinder test passed at 64 headings.

`tools/release/withbrowser.sh node tools/bench/instance-views.mjs <build> --trees`

WebKit on the development Mac, 22 s per route at 13:00, camera 0, one pass per build. All six runs had a 19 ms p99 animation interval. Values below compare the old 200-triangle threshold to 90. Adjacent builds include other ongoing artwork, so treat the route figures as integration checks. They do not establish physical iPhone frame rates.

| Route | Mean triangles | CPU p99 ms | FPS | RAF frames above 25 ms |
|---|---:|---:|---:|---:|
| Valdesi | 934208 → 847769 | 7 → 7 | 60 → 60 | 0 → 0 |
| Foro Italico | 904492 → 895794 | 9 → 8 | 60 → 60 | 2 → 1 |
| Tommaso Natale | 804823 → 775488 | 8 → 7 | 59.92 → 60 | 2 → 1 |

### Crowd sprite loading

The packaged city uses the existing worker pool to convert the LPC sprite sheet into RGB5_A1. Four cold Chromium loads confirmed 14 main-thread pixel reads in each forced fallback and zero on both worker runs. The worker results arrived at 1.50–1.54 s on the page clock, before the loading screen disappeared at 4.57–4.58 s. Isolated completion can take longer due to worker startup. The benefit is freeing the main thread. No additional download or resident texture.

Run `tools/release/withbrowser.sh node tools/bench/sprite-sheets.mjs <build>` to compare all 6,978,510 packed pixels against the PNG on page, worker and failed-transfer paths, including a synthetic restoration event. Run `node tools/tests/pool-transfer.mjs` for immediate and queued rejection with one worker.

### Oreto crossings and tributaries

[Oreto photographs](https://panormus.es/Palermo/Zona-sur/Ponte-del-Ammiraglio.html) and [channel and bridge](https://palermo.gds.it/articoli/cronaca/2024/01/04/palermo-monopattino-lanciato-nel-fiume-oreto-0610859e-ff91-4ced-b0cf-3cf1ba703c60/). Cross sections share indexed vertices, longitudinal UVs follow distance and the two 128 × 64 maps add about 87 KB including mips once. Both surfaces still use one draw each. In the all-spans fixture, 28 crossings retained their 5,948 triangles and used 175,068 bytes of geometry instead of 785,136. Compare original triangle positions on both continuous and interrupted ground with the command below. Via Oreto no longer has a palm in the channel at (785, 1483). Both tree levels exclude channel centres.

```sh
git show 98d8490e:src/roads/bridges.js >/tmp/bridges-original.js
node tools/tests/river-strip.mjs /tmp/bridges-original.js
```

### Driving and flight checks

`node tools/perf/gpucost.mjs drive --root <build> --spots foroFlight --cam 0 --time 13 --secs 26 --limit 100`

Benchmark-only wing preview and regular controls. The test rejects a route missing either location by over 15 m, with less than 85% of samples above 5 m or less than 50% above 5 m and 33 m/s simultaneously. The first valid extended run in WebKit on the Mac drove 1,010 m with 97.7% airborne, 82.1% fast, passing within 1.09 and 3.45 m of the two reports. Average 59.88 FPS, RAF p99 23 ms, peak 58 ms, eight intervals above 25 ms.

The earlier local e646c98b6d integration build averaged 60 FPS by day on Maqueda, Foro Italico and Via Tindari. At 22:00 it averaged 59.82, 59.73 and 56.21 respectively. Via Tindari had a 1,350 ms gap, 14 ms maximum recorded CPU and no refresh skips. A traced 22 s follow-up peaked at 43 ms. Four 12 s repeats with separate animation tick and error counters all reached 60 FPS, every tick rendered, zero script errors, maximum 27 ms. The long gap remains unexplained. Investigate any recurrence before claiming consistent frame pacing.

### Tree transitions

Previously two settled meshes could both stay selected within 8 m of a boundary. A single distance check now updates a whole tree group. Retain the outgoing solid level while the next one fades in and show only one at rest. At five elevated cameras toward the port the earlier build had 72, 9, 9, 24 and 0 extra instances before individual culling. The corrected build has zero at all five. The earlier flight averaged 59.94 FPS, 503 draws and 943,380 triangles. The revised one averaged 60 FPS, 507 draws and 942,774 triangles. Both had 20 ms RAF p99. No clear change in moving performance. The important result is removing persistent overlap.

```sh
tools/release/withbrowser.sh node tools/bench/tree-transitions.mjs <build>
NODE_PATH=$PWD/tools/build/node_modules tools/build/node_modules/.bin/esbuild tools/bench/cell-level.mjs --bundle --platform=node --format=esm --outfile=/tmp/cell-level.mjs
node /tmp/cell-level.mjs
```

## Neighbourhood and landmark passes

These counts come from individual geometry and asset tests. Geometry bytes cover the vertex and index arrays. Texture costs are separate. Do not add the savings together as a prediction of total memory or FPS.

| Locations | Change | Check |
|---|---|---|
| Bellolampo | Gate, equipment and waste cover | Mobile 51,736 → 33,368 triangles. Desktop 90,492 → 57,040. Landing, fences and re-entry in discarica-scene |
| Via delle Scienze and skyline | 33 campus layers, rotated stairs and tanks, 25 church fronts, 151 pylons | Landmark tests include local wire refresh. A sampled pylon change writes 648 bytes instead of 80,640 |
| Garden sculpture | Twelve busts | 36 → 12 draws and 4,368 → 2,848 triangles |
| Mondello and parks | Keep wet and dry paving off lawns. Paint hedge foliage and darker bases | garden-surfaces, 17 streamed tiles, 32 → 16 mask updates. Piazza Valdesi still matches paving |
| City walls | 17 layers at 384² with mipmaps | 22.67 → 12.75 MiB. wall-paint-smoke compares worker and page output at the new resolution |
| Stadio delle Palme and local pitches | Track, lanes, markings and court surfaces | Venue 8,086 → 4,330 triangles. 401 grounds in 150 tiles use 2.87 MB of geometry instead of 4.35 MB. Venue maps add 1.74 MB |
| Tram corridors | 74 stops, 36 shelters, 754 poles in 37 tiles | Geometry 4.01 → 0.64 MB, new texture 1.33 MiB. Check both sloped and flat tracks |
| Foro roadworks | Barricades and equipment | 4,920 → 2,288 triangles. Preserve 39 movable objects and 29 collision segments |
| Harbour, shipyard and marina | Quay edges, boats, industrial cranes | 19 quay tiles, 63,032 → 48,056 triangles, 54 batches. Nine cranes at 620 triangles each |
| Hills, sea and weather | Correct southern corner heights, compact hill data, adapt sky page uploads to view | hills-rock checks five views. sea-surface tests 2,807 shore samples. The fallback renderer may show more objects after sphere correction |
| Sanlorenzo, Lizard and other bars | Slatted chairs, picnic benches, pendant lighting, counters and shelves | terraces renders 13 venues open and closed. 12,914 → 12,238 triangles, 1,394,712 → 489,396 bytes of solid geometry. Draw counts match per view |

Reference material includes [Sanlorenzo interior photographs](https://www.tripadvisor.com.br/Attraction_Review-g187890-d13835761-Reviews-Sanlorenzo_Mercato-Palermo_Province_of_Palermo_Sicily.html), the [pub reference notes](pubs.md), [Bellolampo](https://palermo.gds.it/articoli/politica/2023/06/03/palermo-e-lincubo-rifiuti-vasche-piene-nella-discarica-di-bellolampo-b5f81656-611b-49da-89e8-c6d5fbfbeff2/), [Mura delle Cattive](https://www.palermodavedere.it/mura-delle-cattive.html) and [Giardino Inglese](https://www.giardini-mondo.it/palermo/319/giardino-inglese/). Materials are generated in code.

### Supermarket entrances

- Replaced the gradient panes with two widths of glazed frontage on one extra 1024 × 128 row. One texture fetch as before, +0.67 MiB with mips. The 16 parody sign cells still match their old canvases. For the street glass and entrance treatment see [this Palermo storefront reference](https://palermo.gds.it/articoli/economia/2020/12/09/palermo-possibile-cessione-per-13-supermercati-todis-e-conad-a-rischio-400-posti-di-lavoro-369f522e-01e1-4a5e-a557-7a0c0fd1a070/).
- Matched 13:00 and 22:00 views around (-2630, -3890). Three sampled tile buffers for four fronts fell from 39,864 to 29,704 bytes including the new base and upper cover. No change to sign names or lamp anchors. The wide and narrow doors share one extra texture row.
- Keep generated waste away from each registered entrance in the generating tile. The Fami regression runs with the player near the door so the streamer has loaded its props. A detached camera several hundred metres ahead of the player can see a wall before its sign loads.

```sh
tools/release/withbrowser.sh node tools/tests/storefronts.mjs
tools/release/withbrowser.sh node tools/bench/store-entrance.mjs <build> /tmp/fami.jpg 22
```

Three 30 s Via Tindari drives at 22:00 on the local Mac WebKit build 13ab82f37b with the Fami clearance change had 59.83 / 60 / 59.94 FPS, 20 ms p99, maxima 50 / 33 / 45 ms, and 7 / 2 / 2 intervals above 25 ms. No script errors. The first run overlapped the end of a browser capture. These repeats did not reproduce the earlier 1.35 s stall and do not establish a fix.

### Geometry submission and lighting data

The material coverage probe now works on bundled local builds. GL triangles in this command count submissions after cutting the mesh into visible runs. The pixel column uses an opaque object ID pass and can understate transparent surfaces. In particular, a tiny visible fraction of a ridge can still define a distinctive silhouette.

```sh
node tools/perf/gpucost.mjs waste --root <build> --spots cep,foroBack,zen --top 25
PROFILE_HILLS=1 tools/release/withbrowser.sh node tools/tests/hills-rock.mjs
tools/release/withbrowser.sh node tools/build/fence-detail-smoke.mjs --tiles
```

At the Via Tindari start 19,021 of the 63,030 wall triangles and 73,560 of 108,600 hill triangles reached GL. The next change keeps the heights, UVs, indices and writable positions for destruction. Normal and colour arrays use normalized 16-bit components with float fallback outside range. Across 12 flat-ground fence fixtures wall buffers fell from 9,221,760 to 6,916,320 bytes. The hill fixture fell from 3,404,040 to 2,534,400 bytes. Maximum channel change in six matched software views was 1/255. The isolated Metal test alternates 42 renders of decoded float and packed attributes. The last run measured 0.160 vs 0.162 ms per render, with previous pairs showing up to 0.012 ms extra. Treat this as a memory saving only. Eight streamed terrain comparisons and context restoration passed.

### Newbookclub and the music venues

Newbookclub meets by day in Piazza Magione. All 20 writers use seated artwork. Ten appearances occupy 40 previously unused cells in the existing crowd atlas. Pens move with their hands in the front pose. The 54-triangle ground dressing and sign have no extra per-person draws or dynamic uploads. The optional diagnostic sprite generator still shows generic seated poses. The isolated offline rebuild found 46 existing differences in couple2, swim_w and swim_w2. The incremental writer updater leaves the rest of the shipped bitmap alone.

The [Palermo writing group](https://palermo.repubblica.it/cronaca/2024/01/30/video/il_bookclub_dei_giovani_che_racconta_palermo-422780635/) and [Palermo music scene](https://hotmc.com/2016/01/08/shakalab-lintervista) informed these scenes. At night the new Magione stage has 2,304 triangles in 10 draws, down from 4,338 in 21. The stage geometry costs an extra 9,988 bytes. It uses the same two city point lights. A separate desktop run of the stage before the final buffer compression saw 150–151 frames per 2.5 s checkpoint with 256 crowd members. Verify on an iPhone after staging.

The rave frame fell from 27 draws to 8. Six Manci stops, the shrine and the float together fell from 117 draws to 62. Tests include activation, disposal, night changes, prayer, cooldowns and procession. Some isolated tests use stub actors, audio and kiosk shell.

### Transport and services

- 27 motorway sign sites use 52,360 bytes of geometry instead of 96,888. Fourteen extra triangles close underside gaps. The 1152 × 1296 atlas replaces 2048². Reference photographs include [Villabate](https://palermo.gds.it/articoli/cronaca/2021/08/27/lavori-sullautostrada-palermo-catania-restringimenti-allaltezza-di-villabate-traffico-in-vista-2e3a7aba-77c6-4675-9c84-fbb3c96575fc/). Ten bridge and tunnel tiles retain 22,744 triangles with identical expanded attributes. Geometry buffers fell from 3.56 to 2.51 MB.
- [Barcarello](https://www.booking.com/hotel/it/casa-punta-barcarello-fronte-mare-e-tramonti-da-sogno-a-due-passi-dalla-splendid.en-gb.html) and 30 other coastal meshes retained position and UV hashes. 59.06 → 37.42 MB. [Mondello](https://www.thethinkingtraveller.com/blog/liberty-style-architecture-in-sicily) has revised Liberty fanlights, mouldings, glazing and decking. The three malls save 21,516 triangles after closing the solar panel undersides for low flight.
- 228 school and hospital sites, including five new ambulance bodies. 361,110 → 318,370 triangles. One new 96² door map. The children's hospital gained 94 triangles. References include [Cervello](https://www.nuovosud.it/articoli/224240-politica-palermo/cimo-riaprire-il-pronto-soccorso-pediatrico-del-cervello-di-palermo) and [Meli](https://www.qualitas1998.net/ultimissime/meli_energia_solare.htm).
- Tour della Morte uses a shared atlas for the four stalls. Roadworks at [Ponte Corleone](https://palermo.gds.it/articoli/cronaca/2025/03/15/ponte-corleone-restringimento-per-due-mesi-verso-catania-f4583486-5a68-47bb-b8c9-b67e308aa6e3/) now face outwards. The [Festino cart](https://ilfestinodisantarosalia.it/search/-/search/attrazione/att-storia-del-fistinu) has 5,808 triangles instead of 9,812 and retains two draws. Ten [Mondello](https://palermo.for91days.com/mondello/) pedal boats and five buoys total 6,496 triangles with three draws.

### Cockpit cameras

Use the [Panda interior](https://autozeeland.nl/aanbod/fiat-panda-150287) and [AMAT driver's station](https://palermo.gds.it/foto/cronaca/2019/01/18/palermo-ecco-i-38-nuovi-autobus-pronti-per-il-servizio-altri-51-entro-gennaio-fd051c66-c217-43e7-9388-391964d73289/) as material and layout references. Keep the game's own logos, accent colour and readable bus instruments. The generic car uses a km/h dial. The bus and HUD retain the user's choice of units. The Calessino keeps its native dashboard.

| Isolated cabin | Before | Current |
|---|---|---|
| Car | 57 draws, 1,344 triangles | 5 draws, 843 triangles |
| Bus | 46–47 draws, 1,006–1,018 triangles | 4 draws, 784 triangles |

These numbers exclude the phone, radio and rear-camera pass. Each cabin paints a static inlay map once (512 × 128 car, 256 × 128 bus). The mirrors reuse the same target and 15 Hz cadence with two overlay draws. No runtime mesh changes to the vehicle body. The narrow layout scales the wheel mount separately from steering and sizes the displays to avoid a squeezed view.

```sh
tools/release/withbrowser.sh node tools/tests/cabin-view.mjs
tools/release/withbrowser.sh node tools/bench/cabin-cameras.mjs <build> /tmp/cabin-views
```

### Integrated daytime and nighttime routes

Build 2156a5ab78, before the cabin changes and later planting work. Mac WebKit mobile viewport at 1688 × 780 drawing resolution. Each route ran for 22 seconds per time of day. Every run recorded 20 ms p99, no gaps over 50 ms and zero script errors. Other local tests ran on this machine during parts of the survey. The previous rare long gap remains unexplained.

| Route | Day FPS | Night FPS | Day / night max ms | Day / night over 25 ms |
|---|---:|---:|---:|---:|
| Maqueda | 60 | 60 | 30 / 33 | 2 / 2 |
| Foro toward Porta Felice | 60 | 59.95 | 33 / 27 | 3 / 4 |
| Via Tindari | 60 | 59.95 | 26 / 32 | 2 / 2 |
| Brancaccio | 60 | 60 | 31 / 28 | 2 / 1 |
| San Filippo Neri | 60 | 60 | 34 / 29 | 1 / 1 |
| Tommaso Natale | 60 | 60 | 24 / 31 | 0 / 1 |

A separate 26 s Foro flight averaged 60.02 FPS with 21 ms p99. These are desktop results. They cannot establish 60 FPS on an iPhone.

## 15 December • overnight checks

The census at 94e7801b included 107 prop variants, 300 building layers, 544 image files and 89 candidate texture-painting modules. Source files include inputs, old assets kept for cached clients and shared masks. The inventory changes as art is added. An edited file alone does not establish visual coverage.

### Building façades and street furniture

At 92b696cc, 299 of the 300 building layers have different pixels compared with 49e51738. Keep the weathering mask wxnoise as authored. On the last 17 updated layers, the audit compared 300 alpha channels against the previous build and found no change. All nine mip levels matched in WebKit and software Chromium. In GPU Chromium, deliberately blocking the worker file can produce one different layer. An unmodified control also exhibited this. Keep the normal worker and fallback paths under test. Photo references include [Teatro Biondo](https://panormus.es/Palermo/Via-Roma/Teatro-Biondo.html) and [Villino Florio](https://www.italia.it/it/sicilia/palermo/luoghi-della-cultura/villino-florio).

Checked 74 civic furniture variants and 92 geometry levels. Combined unique buffers fell from 1,043,294 to 645,058 bytes with 180 extra triangles across the library. A 1,122-tile planting audit checked 200,041 roots. A matched Foro Italico bus view found two palms growing in the crossing and confirmed that removing them kept the island intact. At the southeast pitch the near and far counts on the field fell from 4 and 24 to zero.

### Streaming, flight and kerbside vehicles

- The 100 m ground cells now reuse the visibility of each 500 m tile. In a Node 22 microbenchmark with a 40 × 40 cell chunk, a hidden mask every fifth tile diagonal and a fine mask every seventh, 4,000 calls per round took ~22 → ~5 microseconds per call after warmup. The manifest check covers partial edge chunks and the absence of a fine layer. No new culling or reduction in ground coverage.
- Collected wingtip samples at 25 Hz by interpolating between successive live tip positions. Draw only active segments and prevent a zero-width tip when the live row lands on a sample. The signed 16-bit attributes halve the non-position stream. Check 25, 30 and 60 Hz plus irregular updates, landing, takeoff and teleport. Reference for the two white trails in [figure 1.1](https://pure.tue.nl/ws/portalfiles/portal/46931092/757694-1.pdf#page=6).
- Dedicated parked vehicle buffers across 42 variants fell from 4,685,054 to 2,545,728 bytes. Positions and indices are unchanged. The maximum absolute colour difference across 404,462 foreground pixels in a software WebGL comparison was 1/255. Retain full pivots for vehicles with moving wheels.
- The water pass separates swimmers from hulls, retires stationary boat wakes and avoids scanning 380 particle slots on dry frames. Verify at [Mondello](https://www.albaria.com/1pagina/1pagina2010/nuoto_mondello_traversata_2010.htm) and along the Oreto.

### Ground details and effects

The grain texture uses separate channels for asphalt, iron covers and drain slots. Each triangle uses only one pattern. An isolated sunken cover and grate use 38 triangles against 50 before, still one draw. Wheel collision data and road condition seeds are unchanged. The skid ring draws only the unexpired range, with 12 indices for the first pair of marks against a 5,400-index allocation previously drawn in full. Compare [Via Mater Dolorosa](https://www.palermomania.it/news/la-parola-alla-citta/via-mater-dolorosa-tombino-sotto-quota-e-scavo-aperto-allarme-sicurezza-a-pallavicino-135862.html) and [Palermo road repairs](https://palermo.repubblica.it/cronaca/2020/09/17/foto/dal_centro_storico_alla_periferia_il_grand_tour_delle_buche_di_palermo-267545154/1/).

The tape label acknowledges Dario Cascio. The red band and dark shell recall [vintage cassette packaging](https://simple.ripley.cl/cassette-original-fausto-papetti-vintage-nuevo-mpm10001467950). Completed saves skip painting. The beacon fades towards the sky. Venues share music sheets until the last emitter is disposed. Cafuḍḍa and its impact flash use two draws together instead of four, with no changes to timing.

```sh
node tools/bench/coarse-ground.mjs
for name in parked-buffers pub-notes wing-trails; do node "tools/tests/$name.mjs"; done
tools/release/withbrowser.sh node tools/bench/parked-pixels.mjs
for name in sea-wake sea-splashes canotto-wash roadwear tape-face slap-art barbera-details; do
  tools/release/withbrowser.sh node "tools/tests/$name.mjs"
done
```

### Ten district routes

Mac WebKit at the mobile viewport, 22 seconds per drive, daytime then night. Local build 94e7801b with the scrub pass in progress. Other work was running on this computer. These results predate the later road shader and garage changes. No script errors. No physical phone measurements.

| Route | FPS | p99 ms | Peak ms | Frames over 25 ms |
|---|---:|---:|---:|---:|
| ZEN / Via Patti | 60 / 60 | 20 / 20 | 37 / 27 | 3 / 1 |
| Sperone | 59.95 / 60 | 20 / 19 | 31 / 30 | 3 / 1 |
| Brancaccio | 60 / 60.01 | 19 / 20 | 36 / 32 | 2 / 4 |
| Borgo Nuovo / Via Tindari | 60 / 60 | 19 / 20 | 28 / 34 | 2 / 3 |
| Sferracavallo | 59.86 / 60 | 20 / 20 | 80 / 32 | 4 / 3 |
| Arenella | 59.87 / 60 | 20 / 20 | 68 / 32 | 3 / 2 |
| Uditore | 60.02 / 60.01 | 19 / 20 | 33 / 30 | 2 / 2 |
| Tommaso Natale | 60 / 60 | 20 / 20 | 32 / 26 | 3 / 1 |
| Via Oreto | 60 / 60 | 20 / 20 | 29 / 32 | 1 / 2 |
| Valdesi | 60 / 60.01 | 20 / 20 | 29 / 28 | 1 / 2 |

The 80 ms frame at Sferracavallo followed a 72 ms render near (−6990, −8719). The 68 ms gap at Arenella followed a 3 ms render near (819, −4154). Three separate 30-second daytime repeats per route all averaged 60 FPS. Sferracavallo peaks were 34, 32 and 26 ms. Arenella peaks were 25, 31 and 28 ms. Neither spike reproduced. Keep the earlier CEP stall and these two as open observations. The low flight on this build averaged 59.98 FPS with p99 of 21 ms and peak of 30 ms.

```sh
for hour in 13 22; do
  node tools/perf/gpucost.mjs drive --root "$BUILD" --spots zen,sperone,brancaccio,cep,sferra,arenella,uditore,tn,oreto,villini --cam 0 --secs 22 --time "$hour" --limit 100 --json "/tmp/outer-$hour.json"
done
```

### Road texture sampling and lawns

Both asphalt grains have the same projection and scale. They now share one filtered sample. The source image stays intact. The twelve-layer array saves 65,536 bytes before mipmaps. Tests verified every red and blue value, bounded green reconstruction within 2/3 of one step, and compared three camera heights each in normal, bold and disabled modes. Maximum rendered difference was 1/255 with the detail enabled and zero with it disabled. Keep the soil, kerbs and stone paving separate.

In the lawn generator, merge runs of nonempty bytes before splitting at each raster row. Of 448,328 potential samples, the same 298,080 were rejected. On synthetic 500 m tiles at 25% occupancy with 32-byte runs, median preparation fell from 250 to 91 microseconds in Node. An empty tile was unchanged at 39 microseconds. Those timings isolate mask preparation.

```sh
node tools/tests/asphalt-pack.mjs
node tools/bench/mask-candidates.mjs
tools/release/withbrowser.sh node tools/bench/asphalt-views.mjs
# To run the pixel comparison, prepare the old modules in a temporary directory.
baseline=$(mktemp -d)
mkdir -p "$baseline/render" "$baseline/core"
for f in render/city-surface render/detail-tex core/asset-url; do
  git show "68dc6f05^:src/$f.js" > "$baseline/$f.js"
done
tools/release/withbrowser.sh node tools/bench/asphalt-views.mjs "$baseline/render"
```

### Integrated review and overnight handoff

The local build at a3c7ca0c included the pending map changes that became 61ca2631. It passed 77 checks. A 26-second low flight at Foro Italico was airborne for 97.8% of samples, averaged 59.89 FPS and recorded 21 ms p99, 34 ms peak, eight frames over 25 ms and zero over 50 ms in desktop WebKit. This does not predict thermal behaviour or fill rate on an iPhone.

The ten street captures and one low flight use the actual game, a clean browser profile and the same route driver as the benchmark. They are diagnostic shots. The driver can hit pedestrians or scenery, particularly at Valdesi and Sferracavallo. Via Uditore at 22:00 exposed repeated rectangular asphalt repairs under orange streetlights. The underlying road polygons correctly reported asphalt. Compare [Via Uditore street photography](https://www.immobiliare.it/annunci/114080867/). After this review the shader confines high-contrast weathering to smaller patches with one noise evaluation. Realigned the old shader's patch mask in asphalt-views so the numeric threshold tests texture packing independently of that intentional pattern change. Rechecked all nine comparisons and the compiled night drive.

The UI inventory found 30 raster inputs, with 27 shipped and three authoring-only cover sources, plus an SVG icon. Keep app identity, licensed pedestrian artwork, journal art and menu imagery intact. All 203 pedestrian PNGs are referenced. The wardrobe test matched 1,620 frames across 60 looks and reduced retained layer arrays from 72,089,600 to 1,223,768 bytes. The remaining canvas helpers in render/canvas-region.js and workers/worker.js perform uploads or provide canvas compatibility. They own no independent art. Loading item rotation now reuses matrices, stops when hidden and respects reduced motion.

```sh
bash tools/bench/city-review.sh "$BUILD" "$baseline/render"
tools/release/withbrowser.sh node tools/bench/district-views.mjs "$BUILD" /tmp/palermo-districts
```

The second argument of city-review is optional. Without an older renderer it runs asphalt shader smoke tests only. Run driving measurements sequentially and without other GPU workloads. Review the city at street height and above rooftops, including outer districts. Watch close traffic, driveable props, in-flight transitions and the overnight reliability of the worker fallback. Keep current staging and production unchanged.

### Final check of the revised asphalt

Rebuilt with the changes in f4db6dde and ran city-review.sh with the comparison renderer. All 77 checks passed. At 22:00 in the game, Mac WebKit drove Via Uditore and Foro Italico toward Porta Felice at 60 FPS with peaks of 32 and 29 ms. The flight at the same hour averaged 59.74 FPS with a 72 ms frame near (1360,117). The previous renderer invocation took 4 ms. The CPU timing peak was 14 ms. This leaves the cause unresolved. Two 22-second night flight repeats averaged 59.98 and 59.99 FPS with peaks of 29 and 31 ms. No script errors across these five runs. Physical iPhone frame pacing, especially flight and heat after sustained play, remains unverified.

### Elevated terrain and moving submissions

The coarse ground now contracts partial kilometre blocks to the remaining rows and columns when hills or streaming remove cells. Recompute conservative extrema over the remaining rectangle using the uploaded grid's float precision. Fully populated blocks still use cached extrema. No index ordering, surface, clipping distance or level thresholds changed.

- `node tools/bench/coarse-ground.mjs` checked 224,363 cell occurrences under six visibility masks.
- `tools/release/withbrowser.sh node tools/bench/ground-views.mjs "$BUILD"` and the same command with `--air` compare the render against full fallback chunks and wide hill bounds. Zero changed or unstable pixels across 32 street and 32 raised views. The elevated pass counts only coarse ground. Old versus new totals across those raised views were 916,958 versus 900,368 submitted triangles and 542 versus 526 draws. Different page loads can vary in streamed content.
- `node tools/perf/gpucost.mjs waste --root "$BUILD" --spots foroFlight --cam 0 --metres 530 --time 13 --top 110` starts a winged route before sampling the main pass. Omit the distance for the parked test. The colour-ID pass measures coverage at 844×390 and excludes shadows from GL counts. Use drive mode separately for timing.

### Foro Italico pedine

The [municipal description](https://repository.comune.palermo.it/verde-pubblico-dettaglio.php?id=355) highlights the profile and painted stripes. All 11 ceramic palettes retain seven painted sectors, a distinct head colour and the same height across 175, 77 and 35 triangle models. The projected-size selector keeps the original at close range and batches distant posts independently from their collision slots. Extra detail tiers can cost extra calls. The detail-off path stays unchanged.

On the daytime 530 m moving sample near (1092,−163), the posts went from 47,600 triangles in one draw to 10,024 in two. Whole-frame submissions excluding shadows were 663,379 and 635,128 respectively, at positions a metre apart with different streaming and traffic. This is a geometry measurement only. The fixed view test verified all 452 positions, all 11 designs and one post tipping independently between upright neighbours. Run `tools/release/withbrowser.sh node tools/perf/foro-posts.mjs "$BUILD" "$OUT" 13 --levels --surface`.

### Outer workshops, pedestrian variation and errands

- Brancaccio single-bay and repeated workshops, f81ebd05. Compare [Via Michele Utveggio](https://www.immobiliare.it/annunci/125967289/) and [the area’s warehouses](https://www.caasa.it/palermo/palermo-zona-brancaccio/capannone/in-vendita.html). Industrial strips across the city now take 4,311 quads instead of 9,191. Tile 6_4 uses 148 quads for 348 bays. Wall coverage and material count are unchanged.
- Pub errands, de9946e0. The eleven models total 2,748 triangles and 60,302 geometry bytes, down from 4,308 and 465,264. One design active at a time, with a new 128×64 canvas costing about 43 KiB with mips. Marker uploads stop on the return trip. References include the [heritage catalogue](https://catalogo.beniculturali.it/detail/DemoEthnoAnthropologicalHeritage/0900560406) and [bottle profile](https://www.mineralpavani.it/it/birre/9-birra-moretti-cl66-x-15-bottiglie-8001435500013.html).
- Valdesi and ZEN crowd variation, 2634903d. In two 200-person synthetic tests identical nearby pairs fell from 145 to 27 and from 188 to 31. The sprite test covers 630 recoloured sprites and 74,919 skin samples. Shader selection reuses the existing clipping channel, with swimming and seat clipping handled separately. No new sprite sheets, instance attributes or random draws.
- Daytime 24-second Mac WebKit benchmarks after the pedine pass and before the three changes above, 1688×780 canvas. Low flight averaged 59.99 FPS with a 40 ms peak and four frames over 25 ms. Driving toward Porta Felice averaged 60 FPS with a 31 ms peak and three frames over 25 ms. Both had a 20 ms p99 and zero frames above 50 ms. Physical phone performance remains unverified.

### Landmarks, school signs and multiplayer sheets

The inventory now lists helper callers separately. Direct canvas constructors alone missed 95 candidate modules including the landmark batches. To measure actual use, run the following from a clean checkout with the benchmark dependencies.

```sh
LANDMARK_TEXTURES=/tmp/landmark-textures.json tools/release/withbrowser.sh node tools/bench/landmark-build.mjs /tmp/landmarks.json
```

This audit records one entry per bound canvas texture, its dimensions, visible pixels, RGBA hash and owners. It includes generated variants produced by the builders. Its synchronous sample sees the stadium crowd's intentional 1×1 placeholder before the asynchronous artwork arrives. The canvases are cumulative across the whole map, not a simultaneous memory measurement.

Before updating the shared landmark finishes, all 1,033 landmark builds matched the geometry, mosaic, instance and planting baseline. Sharing identical school signs by printed text and emblem reduced the total from 916 to 906 canvas maps. All 221 school sign owner and pixel hash pairs matched, using 211 distinct 512×128 canvases instead of 221. This avoids 2.5 MiB of base RGBA data if all are generated.

The integrated local app 8aafeb1783 passed 83 checks. The subsequent driver-sheet change passed the 60-look compositor checks and local simulated relay tests for walking, slaps and appearance. The 24-cell walking and slap sheet reuses existing clamped buffers, avoiding up to 384 KiB of transient copies per fully composed walker. The transparent quad is single pass. Multiplayer protocol and appearance bytes did not change.

### Terrace silhouettes and reused finishes

The Via Comandante Simone Gulì camera exposed three detached horizontal strips above Acquasanta. Isolating the rendered mesh placed the rooftop mast at (596.34, −3138.58). Both crossed cards faced away from the approaching camera. All terrace masts, bars, tank stands and thin solar, drying and shade supports now use the two-sided detail batch. A second night drive verified the visible upright. The 300-footprint test checks 822 upright mast faces and 1,044 crossbar faces, unchanged 53,520 triangles and 118,372 vertices. Moving faces into the cutout batch can increase fragment processing or activate a second draw in a cell without any prior cutouts.

Seven shared landmark surfaces in 182d3166 use 3,210 canvas operations instead of 4,327 at the same dimensions. The two model checks cover Santa Teresa and the Orto Botanico Gymnasium. Compare [Cathedral roofs](https://www.italy-museum.com/fr/decouvrir-sicile/cathedrale-palerme-toits), [Santa Caterina](https://clairepolders.com/write/things-to-do-in-palermo-visit-the-monastery-of-santa-caterina/) and [Monte Pellegrino](https://panormus.es/Palermo/Litoral-y-Monte-Pellegrino/Santuario-de-Santa-Rosalia.html). Tile direction still follows existing world UVs.

The 12 food pickups in 40e4cd6a use a shared 128² canvas, about 85 KiB with mips on first use. Across the catalogue, geometry dropped from 591,300 to 197,739 bytes and 5,475 to 5,226 triangles. Each hunt uses one dish. The loading art remains separate. Compare [street food](https://www.saporibakery.com/sicilian-street-food) and [Palermo dishes](https://www.palermocityforyou.it/lang/en/city-palermo/typical-dishes-food-palermo).

### Terrain worker and route corrections

The worker caches each terrain part's unique vertex indices. Boundary vertices remain present in both cells, skirts included. The three grid sizes together retain 116,950 additional bytes in a worker that sees all sizes. On an aligned 201² grid the hot bounds pass visits 43,255 vertices instead of 244,800 corners. Median Node 22 timings for gridParts including slicing the output index were 0.475 to 0.125 ms at 201², 0.129 to 0.035 ms at 101² and 0.036 to 0.010 ms at 51², alternating the two implementations after warmup. This excludes cold layout generation and is not an FPS measurement. The independent terrain-parts test covered all indices and bounds over 431,200 triangles including detached worker transfers.

A Via Comandante Simone Gulì test at 22:00 found three parked vehicles in the traffic path. 97f1cbf0 checks the road sweep during generation. A local replay recorded no collision launches in the first 25 metres, down from three, and retained both kerb vehicles. The Via Pietro Novelli diagnostic found sparse vegetation and rubble on an unpaved pedestrian corridor. 2811e257 adds the five verified Monreale gaps in the existing stone pass. Check the generated contours with `tools/.venv/bin/python tools/tests/monreale-paving.py`.

### Second outer route survey

Mac WebKit, simulated mobile 1688×780, 22 seconds each at 13:00 and 22:00. The local app 8aafeb1783 preceded the Acquasanta and Monreale corrections. Some other local diagnostics ran during this survey, so the results are for triage. Use the following to reproduce from the repo.

```sh
spots=favoritaDrive,villabateDrive,monrealeDrive,isolaDrive,bellolampoDrive,belmonteDrive,capaciDrive,acquasantaDrive,cruillasDrive
for hour in 13 22; do
  node tools/perf/gpucost.mjs drive --root "$BUILD" --spots "$spots" --cam 0 --time "$hour" --secs 22 --limit 110 --json "/tmp/drive-$hour.json"
done
```

| Area | Day FPS | Night FPS | Day / night p99 ms | Day / night peak ms |
|---|---:|---:|---:|---:|
| Favorita | 60.00 | 58.95 | 19 / 21 | 28 / 293 |
| Villabate | 59.91 | 60.00 | 20 / 20 | 61 / 31 |
| Monreale | 60.00 | 60.01 | 19 / 20 | 27 / 32 |
| Isola delle Femmine | 60.01 | 60.00 | 19 / 19 | 21 / 27 |
| Bellolampo | 60.00 | 60.01 | 19 / 19 | 29 / 26 |
| Belmonte Mezzagno | 60.00 | 59.96 | 19 / 20 | 24 / 25 |
| Capaci | 60.00 | 60.01 | 20 / 19 | 30 / 25 |
| Acquasanta | 60.01 | 59.99 | 19 / 20 | 38 / 25 |
| Cruillas | 60.01 | 60.00 | 19 / 19 | 28 / 24 |

The driver reversed once at Bellolampo by day and again at night, covering 184 m. All other routes covered 229–354 m without reversing. All 18 runs had zero page errors. At the Favorita the maximum 293 ms gap between render starts followed a 285 ms render near (−2038, −5426), with a 308 ms animation interval. The 61 ms gap at Villabate followed a 3 ms render near (6580, 3774). On 1a312ec4 two 26-second follow-ups for each spot all averaged 60 FPS. Peaks were 29 and 28 ms at night on Viale Ercole and 30 and 29 ms by day on Via Giulio Cesare. Neither anomaly was reproduced or conclusively explained.

The integrated local app 49d45beb54 (1a312ec4) passed the 88 checks available before the Peranni change. Street and flight results above belong to the builds indicated, not a physical phone. The local review gallery includes the corrected Monreale and Acquasanta drives. All 36 review pages decoded their images. The index fit 390 and 1200 px widths.

### Piazza Domenico Peranni

The [mapped pedestrian lane](https://www.openstreetmap.org/way/40631060) between the [market stalls](https://carapalermo.com/2022/06/08/il-mercato-delle-pulci/) receives unmarked asphalt in the existing pass. The survey and source notes in src/roads/peranni-asphalt.js include the regional orthoimagery. Final patch area 513.34 m², minimum clearance from the mapped tree 1.01 m. All six missing surface samples now hit. Tree positions and root opening are unchanged. The street aperture went from 422 asphalt triangles to 484. The Peranni and Monreale browser checks both passed after this change. The first Monreale capture attempt with an extensionless filename failed because Puppeteer does not accept JPEG quality on PNGs. JPEG and PNG captures have since passed.

Do not infer a surface from an absent polygon alone. [Via San Marciano](https://www.openstreetmap.org/way/1242596198) and [Largo Pietro Platania](https://www.openstreetmap.org/way/680547098) remain uncertain at ground level. Bagnasco is an area boundary. Via Milano is already covered across the tile edge. Cortile Pipitone has no confirmed surface.

### Piazza Peranni, outer shops and garden plants

- The layout at [Piazza Peranni](https://carapalermo.com/2022/06/08/il-mercato-delle-pulci/) interprets the [corrugated shops](https://www.minube.com.ar/rincon/mercado-de-pulgas-a128841) as two interrupted rows. Shop labels and exact placements are illustrative. 25 stalls share four furniture displays, one extra streamed 512×256 painted sheet and existing furniture materials. Daytime uses 5,700 triangles across five visible meshes, night uses 844 across two. The shell also casts a shadow. Both hours passed 100 wall checks, 25 blocked stall centres, 84 open path samples and zero tree overlaps.
- Eight suburban shop variants across 25,919 wall sections and a ZEN garage, with references from [Via Serradifalco](https://www.immobiliare.it/annunci/108386137/), [Via Marconi](https://www.immobiliare.it/annunci/100344570/), [Piazzale Ungheria](https://www.immobiliare.it/annunci/110391845/) and [Via Pirandello](https://palermo.gds.it/articoli/cronaca/2025/09/07/palermo-spaccate-e-furti-nei-garage-allarme-sicurezza-in-centro-233505a4-b0a1-40d9-aede-6b1c24407db0/). Nine opaque layers changed, zero alpha differences across all 300 layers. Six layers still paint on the main thread.
- Printed leaf clusters carry oleander flowers and citrus fruit. References include [Addaura](https://palermo.gds.it/video/cronaca/2021/06/21/locali-ristrutturati-lex-roosevelt-di-palermo-diventa-la-nuova-sede-dellarpa-0802f440-a00b-4725-9a7a-e57f1cd60ea8/) and [Via Principe di Belmonte](https://www.tripadvisor.com/Attraction_Review-g187890-d16959118-Reviews-Via_Principe_di_Belmonte-Palermo_Province_of_Palermo_Sicily.html). Oleander near, middle and far meshes went from 268/200/138 to 184/116/70 triangles. Citrus went from 352/162/98 to 348/158/98 including the restored far trunk. Rebaked distant atlas 46,226 → 45,320 bytes. No extra draws.

### Terrain submission and texture delivery

- Dense, fully partitioned grids keep the same 100 m cells, bounds, skirt order, winding and faces. Five-quad strips reduce reuse distance. On the first 201² cell, a simulated 16/32/64-entry LRU counts 3,443 → 2,131 misses in each case. For 101², 16/32 entries give 923 → 587 and 64 entries regress from 524 to 587. Keep 51² unchanged. The cache model cannot predict real device speed. Independent partitions matched 431,200 triangles and 32 elevated views had zero changed pixels.
- Two daytime 24-second Mac WebKit low flights at 1688×780, before and after the strip change, measured 59.93 and 59.99 FPS, p99 22 and 20 ms, peaks 40 and 33 ms, zero intervals above 50 ms. The second local build also contained work in progress at Peranni. These single runs establish neither an FPS gain nor physical phone performance.
- Completed terrain grids transfer compact masks and normalized 16-bit colours from the worker. Clipped terrain keeps full precision through interpolation. Overbright colours and fractional masks keep floats. Packing the normals too caused a peak RGB difference of 20 at (-3033,-10177), so normals stay float. The colour-only comparison peaked at one level in 32 street views. In the synthetic 201² case the worker transfers 618,075 fewer bytes when all masks are integral, of which 247,230 are the colour buffer saving. Mask compaction previously happened after transfer.
- The latest census contains 107 models, 300 building layers, 544 source images, 93 direct and 95 helper painter candidates. The extra image is the current furniture sheet. Keep v5 available to prior clients, v6 is the runtime map. All 302 sky page keys match their files. A packaged boot requested hashed WebP for Palermo detail, grain and basole. These three save 150,270 transferred image bytes. Garage and stadium sheets save another 7,812 when used. Raw and browser-decoded RGBA matched for all 426,548 pixels. Source PNGs stay available for older clients and development, increasing static build storage by the five new WebPs. No change to decoded GPU texture size.

The subsequent bay ordering check covers 66,803 bays and 40,884 adjacent pairs within 25,919 merged walls. In Chromium WebGL2 (SwiftShader), repeated pairs went from 4,004 to zero and repeated triples from 55 to zero. Other groups retained the old selector. Separate strips can still meet on the same variant. The shader tests one group ID and skips the sine hash for that group. No additional geometry or draw calls.

The integrated local build 4e9722d36c passed all 95 checks in the city suite before the new delivery and ordering checks. A rebuilt app 07f7029a35 passed texture delivery and the day and night market checks. The sky verification in tools/textures/cassaro.py --check covered all 1,122 world tiles and matched all 561 neighbouring page edges. The additional 32 packed colour flight comparisons also peaked at one RGB level. No deployment or phone result.

### Garage vehicle cards and narrow screens

All nine vehicle images under assets/ui/menu now show the current default models in the officina, with adjusted camera angles for the two longest models. Their combined size dropped from 156,571 to 146,576 bytes. All retain 270×180 dimensions. Capture from a local build with tools/bench/garage-cards.mjs and a temporary output folder. Review the nine captures before updating the JPEGs. The four other menu pictures and nine journal cards remain separate artwork to review.

The vehicle picker stacks the three unlock branches vertically in a narrow desktop window. It keeps the same buttons across rotations. The turntable camera fits the vehicle inside the remaining area when the workshop wall prevents the camera from moving farther back. Focus checks include the bus and Calessino on portrait desktop. The game still requests landscape on phones. The touch check covers the rotation prompt, 844×390, 568×320 and 932×430. Desktop checks cover 320×568, 390×844, 768×1024, 844×390 and 1440×900. The check verifies thumbnail dimensions, centred hit targets and visibility within the viewport.

For the local 07f7029a35 app, each 24 s Mac WebKit drive at 1688×780 recorded zero page errors. Other local work including garage captures overlapped some samples. On repeated routes the daytime flight ran without captures and the night drive overlapped a local build. These are desktop results and cannot establish an iPhone frame rate.

| Route | Hour | FPS | p99 ms | Peak ms | Frames above 25 ms |
|---|---:|---:|---:|---:|---:|
| Foro low flight | 13 | 59.61 | 25 | 47 | 13 |
| Foro to Porta Felice | 13 | 59.91 | 21 | 34 | 7 |
| Via Maqueda | 13 | 59.84 | 22 | 35 | 8 |
| Foro low flight | 22 | 59.95 | 21 | 32 | 3 |
| Foro to Porta Felice | 22 | 59.96 | 20 | 34 | 3 |
| Via Maqueda | 22 | 59.33 | 30 | 48 | 21 |
| Repeat flight, bf96ec770d | 13 | 60.02 | 20 | 37 | 5 |
| Repeat Maqueda, bf96ec770d | 22 | 59.95 | 20 | 49 | 5 |

### 15 December · Outer districts and the mission journal

- Apartment upper floors. All 24 postwar bays now have recessed shutters, glazed verandas, shade screens or ironwork. References include [Via Centuripe](https://www.immobiliare.it/annunci/119825914/), [Viale Strasburgo](https://www.idealista.it/geo/vendita-case/viale-strasburgo-palermo-palermo/) and [Viale Leonardo da Vinci](https://www.idealista.it/geo/vendita-case/viale-leonardo-da-vinci-palermo-palermo/). The 22 paired day and three simulated night views kept draw and triangle counts. Canvas operations fell from 44,761 to 40,102 across the set. All eight mip levels remain worker-painted.
- AMAT. The stop models serve 1,786 records including 1,323 beyond 2.5 km. Compare [printed timetables](https://palermo.mobilita.org/2016/07/22/arrivano-le-nuove-tabelle-amat-presso-le-fermate/) and [street photos](https://palermo.repubblica.it/cronaca/2024/06/21/news/bus_amat_palermo_ritardi-423267541/). Double-sided flags and raised shelter sign, split bench, folded canopy. Pole and shelter together went from 176 to 170 triangles and 9,806 to 9,570 packed bytes. Same atlas and draws. Three Tommaso Natale placements retained their transforms.
- Trees. Checked 22 species across four views and live detail levels. Eleven distant variants now join crowns to trunks at 466 combined triangles versus 1,072. These are model totals, not per-frame figures. [Local planting references](https://palermo.repubblica.it/cronaca/2019/10/19/news/platani_pini_lecci_un_onda_verde_con_cinquemila_alberi-300896174/).
- Revisited the retained menu art after the fleet refresh. Four menu and nine journal photos still showed old models or embedded controls. The replacements show the current scenes and weigh 353,953 bytes together versus 391,638. The secret category keeps its reward hidden with a CSS keyhole. No change to licensed illustrations or branding. Reproduce with journal-art.mjs and garage-cards.mjs --art. Selected poses are autista 1, amuni 2, missioni 0, work 0, coll 0, food 2, net 0, radio 1, malu 0, race 2, town 0 and the two non-alternate garage crops.
- The driver photo exposed a duplicate occupant on foot. The same external camera returned [onFoot, driver.visible] = [true, true] on 2201a43795 and [true, false] on dba99e86e7. Keep the regression test with the camera capture.
- Waiting areas. Generated weed cards avoid passengers and kerb-snapped stops. The 21-stop sample dropped from ten encroachments to zero. The separate stop-weeds.mjs --all spatial test covers 1,786 records and 55 boundary cases. This change postdates the following route sample.
- Desktop WebKit, 1688 × 780, same gpucost drive settings as above, 13.00, 24 seconds, dba99e86e7. Flight, road approach and Maqueda respectively averaged 60.01, 59.96 and 60.01 FPS. Each p99 was 20 ms, maxima were 34, 31 and 39 ms, and 6, 3 and 3 frames exceeded 25 ms. Flight passed the two markers within 0.43 and 3.76 m. The earlier daytime runs recorded 13, 7 and 8 long frames. Maqueda's maximum increased from 35 ms. Route runs vary and do not isolate individual changes or measure physical phone FPS.

### 15 December · Distant terrain

At 776 m of the Foro flight, the colour-ID pass reached (934, −344). It recorded 571,723 submitted triangles before shadows. Coarse ground accounted for 39,020 of them across 20 objects but only 0.02% of surviving pixels. A single view is insufficient to drop geometry. A 128-angle experiment with alternating rows saved less than 0.2% of coarse triangles overall and regressed one location. Retained the original index order.

The fallback now uses the same normalized 16-bit colour and normal formats as the hills. Positions, skirts, streaming holes and over-range values keep their existing precision. On 49 chunks this reduces raw attribute storage by 855,036 bytes, excluding driver padding. Compare with terrainfloat using ground-views.mjs BUILD --far, with and without --air. All 64 views kept the same submissions. Eight changed pixels across the road tests and 43 across the elevated tests, maximum one channel step out of 255, zero unstable pixels. This measures storage and image accuracy, not a device FPS gain.

A second waiting-area audit counted 45 generated plants rooted in 2.6 m queues before the change and zero after. Only the gutter scatter is limited to low tufts up to 58 cm. See [Via Andrea Cirrincione](https://palermo.gds.it/foto/cronaca/2025/03/06/le-foto-di-via-andrea-cirrincione-a-palermo-5aab8306-c039-432c-92fd-cbdc86b5b4b3/).

### 15 December · Workshops and lighting

- Northern warehouses and sawtooth halls. See [Via Ugo La Malfa](https://case.trovit.it/affitto-palermo-via-ugo-malfa) and [Via Michele Utveggio](https://www.immobiliare.it/annunci/125967289/). Closed the open gables and recessed the glazing. Arched sections no longer intersect generic roof equipment. Across 121 isolated records the count fell from 118,024 to 106,585 triangles. Some individual roofs gained up to 124. All 15 paired views kept their draw counts.
- Street lighting. [Piazza Marina](https://panormus.es/Palermo/Via-Vittorio-Emanuele/Piazza-Marina.html) and [Via Trabucco](https://palermo.gds.it/articoli/cronaca/2024/12/09/amg-a-palermo-nuovi-proiettori-a-led-per-gli-spazi-esterni-di-sette-chiese-e-per-la-villetta-di-via-trabucco-a94dec31-d7dc-40c4-90a8-40c9916f220f/). Anchored suspended lamps and candelabra arms. Wire spans went from 20 to 16 triangles, with the pendant and wire in one tile mesh. Lamp positions, colours and illumination matrices matched across ten refreshes.
- The inventory at this point had 1,139 entries. It counts 107 prop IDs, 300 layers, 544 source images and 188 candidate modules. A model level is a child of its registered ID. The inventory lists candidates separately from visual checks. Dedicated event meshes, world geometry and procedural registrations still need their own tests.

### Outer route verification · local bundle 2818934079

Run gpucost.mjs drive with --spots tn,brancaccio,cep --cam 0 --secs 24 --limit 110 at --time 13 and 22. Desktop WebKit at 1688 × 780, one pass per route and time. Each averaged 60 FPS, median 17 ms. Zero page errors, recoveries or frames over 50 ms in the 8,645 frames. Counts below are renderer counters and include complete meshes before range filtering. These are not physical iPhone or paired speedup measurements.

| Route | Hour | p99 ms | Peak ms | Above 25 ms | Mean calls | Mean triangles |
|---|---|---|---|---|---|---|
| Tommaso Natale | 13 | 19 | 28 | 1 | 354 | 732,223 |
| Brancaccio | 13 | 20 | 24 | 0 | 293 | 534,646 |
| Borgo Nuovo | 13 | 20 | 28 | 1 | 319 | 681,784 |
| Tommaso Natale | 22 | 20 | 35 | 3 | 358 | 733,123 |
| Brancaccio | 22 | 20 | 29 | 2 | 304 | 547,677 |
| Borgo Nuovo | 22 | 20 | 29 | 1 | 326 | 686,163 |

The previous city-review run passed all 105 checks on the earlier compact build and source tests. The four additions for vaults, lighting hardware and both far-ground comparisons passed separately. The current journal and driver re-entry checks also passed on 2818934079. No deployment.

### 15 December · From Cantieri Navali to Mondello

- [Shipyard reference](https://www.adsppalermo.it/fincantieri) and [dry dock photographs](https://www.pazzoperilmare.it/blog/2011/02/26/msc-fantasia-in-dry-dock-a-palermo/). The original white ship was missing all decks under the bridge. Added a continuous superstructure, a closed stern, radar housings and tapered lifeboats. The unbranded ship is illustrative. It now takes 472 rather than 228 triangles and one draw, with a 128² map. Removed 20 duplicate triangles from the double-sided basin. The model test checks support by raycasting up the stack and checks atlas disposal.
- The boat test alternates the original and compacted fleets on a frozen camera, then repeats the original as a stability control. Across eight headings each above two Foro flight locations, at La Cala and at Mondello, 574,744 → 242,070 boat triangles and 89 → 87 draws. Zero changed or unstable pixels on bundle aa990d37a1. The reduction applies to boat submissions only. Whole-fleet arrays remain intact for mirrors. Additional storage on partial views is 92 bytes per capacity slot for transform, colours and original index, plus GPU buffers. Fully visible or completely hidden fleets skip copies.
- The Foro 776 m waste sample at (935, −346) recorded 558,751 total triangles excluding shadows. At (934, −344) before the changes the counter was 571,723. These moving frames are not identical. Both submitted 14 middle-detail [ficus](https://palermo.gds.it/foto/cronaca/2020/08/12/palermo-paura-a-piazza-marina-cade-un-grosso-ramo-del-ficus-secolare-piu-grande-deuropa-ffb5587f-a3f0-420d-b8b8-c9573fb27c50/), now 5,740 versus 12,152 triangles. The independent matched camera had nine such trees, 7,812 → 3,690. Silhouette overlap averaged 98.55% across the 16 model views.
- [Valdesi](https://www.mondelloitalobelga.it/lido-valdesi.html) and [Mondello beach](https://www.3bmeteo.com/community/fotogallery/mondello-lido-valdesi/134687). 260 parasols, 507 sunbeds, 16 kiosks. Lost 13 unsuitable sunbed spots. No centre outside the land polygons. The coarse water raster still puts three umbrellas and one bed within 81 cm on the wet side. Sampled furniture triangles fell from 16,008 to 14,954.
- [Viale Aiace](https://www.immobiliare.it/annunci/124585149/) and [Villa Mallandrino](https://www.booking.com/hotel/it/villa-mallandrino.de.html). Corrected recesses, doors and windows on 1,034 façades across 377 sampled buildings. 109 draws across 24 matched views. Aggregate triangles fell from 351,439 to 351,083. Excludes storefronts and custom buildings.
- Correction to the earlier terrain result. A repeat at the first Foro flight marker changed one channel by seven steps. Kept normals at full precision. The colour-only path saves 427,518 bytes across 49 chunks. Two elevated passes and one street pass kept differences at or below one step. The city suite previously passed 107/109. Both failures passed in separate checks on aa990d37a1 after restoring normal precision and waiting for the completed planting phase. At 2× CPU slowdown the prior test sampled 855 of 949 tree entries. The new test checks the island palm and verifies both the palm collider and the clear lane.
- Lighting pages now retain an independent pending state and retry timer per key. The slow-loader test previously requested the same page twice on a boundary reversal. It now requests once and discards stale completions. No persistent texture cache was added.

### Harbour handoff, lighting data and remote walkers

- The coastal build adds a 94th direct painter for the ship, bringing the searchable census to 1,140 entries. The shipyard screenshot exposed a factory substituting for the floating dock [w1349488887](https://www.openstreetmap.org/way/1349488887). The matching medium and far models add 13 and 30 triangles within the existing draws. Of 29 checked footprints, one separate open-water survey artefact x53617 was removed. The full dock is unchanged.
- On the aa990d37a1 route run, the daylight low flight and drive towards Porta Felice averaged 59.96 and 60.00 FPS. The p99 values were 21 and 20 ms, peaks 33 and 31 ms, frames over 25 ms were 5 and 3, none over 50. Desktop WebKit, 24 s, 1688 × 780. These runs precede the dry dock update and sky recompression.
- Source data. After baking, run node tools/build/sky-compress.mjs --write and python3 tools/textures/cassaro.py --check. Of 302 lighting pages, 277 shrank and 25 stayed unchanged. Total file size fell from 30,327,400 to 28,973,982 bytes. The 1,122-tile overlap test matched at all 561 edges. For independent texture verification use tools/release/withbrowser.sh node tools/bench/sky-pages.mjs PREVIOUS_BUILD CURRENT_BUILD. Chromium WebGL2 read back 367,607,808 identical RGBA channel values on changed pages. A player only downloads pages they visit.
- Multiplayer. The remote walker skips the unused seated pose. A walking player now uploads a 960 × 64 sheet once (245,760 RGBA bytes), with a 576 × 64 sheet first sent on a swing (147,456 more bytes). Previously both animations were packed into a 1536 × 64 sheet marked for upload before composition, after walking frames and again after swing frames. Actual upload count depended on frame timing. The split adds a second texture object per loaded walker. The renderer smoke test checks uploads on idle, swing and recovery, 24 nonempty frames, the 12 walking cells, mirrored headings, both disposals and model replacement during fade.
- The local Riviera build (a2bb0a4d) has 548 packaged images totalling 33.47 MiB. Three source images are absent at their original paths. Seven generated WebPs bring the expanded inventory to 1,147 rows. Their 35,911,688 decoded RGBA values match the seven compatibility PNGs (1,437,634 versus 2,262,596 file bytes). Both sets remain on disk for different clients. This is a measurement of existing compression. Re-encoding the two furniture sheets losslessly would increase their size, so they remain unchanged.
- On an isolated test relay, the two-player appearance and three-player slap checks passed, including the observer seeing the swing. The dock test passed again after the survey correction. Captured three updated shipyard views in the regular local build.
- Costa city review passed 117/117, including the two previous failures. The regular client used for this run preceded the final offshore removal and remote player edits. The new remote-sheet and packaged-art checks passed independently and are included in future runs.

### The shipyard basin, Mondello and Favorita

- [Palermo dry dock photo](https://palermo.gds.it/articoli/economia/2022/06/17/cantiere-navale-di-palermo-50-milioni-per-completare-il-bacino-di-carenaggio-e6692d0f-9e00-4321-956a-327f813b4b84/). The permanent flooded basin next to the passenger ship has joined corners, a cast concrete edge and staining near the tide. The mesh grew from 20 to 40 triangles (2,800 geometry bytes) in the same draw, plus a 128² colour texture. The worker and main-thread terrain grids now agree at all six tested tile and resolution combinations. The first version only fixed the fallback and still showed teeth in game. The freight test now compares both and samples 22,221 wall points. Terrain partition test matched 431,200 triangles.
- The 3 m water texture left dark gaps inside the dock after removing those teeth. The upload now extends just under the lining. Gameplay still reads the unmodified field. The dock-tide test samples half-float interpolation at 66,663 points over all nine raster phases. Minimum 0.735 m, compared with the full opacity threshold of 0.25 m. Three in-game camera angles captured. This correction applies to the near window only. The citywide 32 m field remains approximate.
- Mondello in 83dd84e3. Shifted 27 sets, retained 260 parasols and 16 kiosks, now 512 loungers. All 788 centres passed all nine surf phases, and the previous four blocked locations cleared. Tested again in the Tide build.
- [Favorita](https://www.ansa.it/sicilia/notizie/2024/08/09/ferragosto-lagalla-stop-a-picnic-in-parchi-a-palermo_f3a319b9-2501-4d0c-aafb-8957483e915b.html) in 75f97882. Same 664 pines in 12 draws on Viale Ercole, 206,678 to 149,586 triangles. Estimated unscaled card surface down 7.3%. Across 96 single-tree comparisons the lowest silhouette overlap was 97.60%. This is a geometry comparison. Actual frame savings vary with view and hardware.
- The six [Cantieri Navali halls](https://commons.wikimedia.org/wiki/File:Cantieri_navali_palermo.jpg) now have corrugated walls, glazing at high level, framed roof lights and assembly bays. Individual door positions and colours are illustrative. Their seven meshes fell from 432 to 384 triangles. The middle level reuses existing UV space and applies to 365 candidate footprints across 103 tiles, including [Brancaccio](https://www.immobiliare.it/annunci/125967289/). The far skyline still uses its original envelope. See tools/tests/shipyard-halls.mjs.
- Local c2fe3420f0, Mac WebKit at 1688 × 780, 24 seconds per route, 13:00, camera 0. Viale Ercole measured 60 FPS, p99 19 ms, maximum 29 ms, one frame over 25 ms. Via Comandante Simone Gulì measured 60 FPS, p99 20 ms, maximum 30 ms, two over 25 ms. Foro low flight measured 60.03 FPS, p99 21 ms, maximum 34 ms, six over 25 ms. Zero frames over 50 ms or script errors. These measurements do not establish device frame rates.
- Expanded inventory at this point has 1,238 rows including 95 direct, 95 helper, 24 canvas drawing and 66 geometry candidates. The last two groups fill discovery gaps such as shipyard cladding, tree bark and crane struts. The expression scan can miss indirect calls or include diagnostics, and one module can build many different assets. Each still requires review by family.

### Mondello, western slopes, shopping centres and aerial views

- [Mondello promenade](https://panormus.es/Palermo/Costa-y-playas/Mondello.html). Trimmed five date and fan palm variants. On Viale Regina Elena at (-2682, -9072), looking up into 171 crowns, the same 25 draws used 58,025 triangles instead of 63,437. Unscaled triangle area fell 23.6%. Frame difference above 12 RGB levels was 0.48%. Across 160 isolated views, silhouette overlap by model ranged from 98.09% to 100%, with a minimum of 96.64% for any one view. Check the size of the nearby ficus at street level in the next promenade review.
- [Palermo police flight unit](https://palermo.repubblica.it/cronaca/2019/11/15/foto/palermo_il_reparto_volo_della_polizia_compie_45_anni-241181358/1/) and [helicopter reference](https://www.sicurezzaesoccorso.com/gallery/displayimage.php?pid=18526). Original patrol design with a continuous shell, painted windows and stripe, exposed lamp, skids and exhausts. Six screen tiers use 852, 852, 504, 264, 126 and 58 triangles including both rotors, previously 1,036 close. Body buffers went from 106,704 to 20,714 bytes. The new 256 × 128 map costs about 171 KiB with mipmaps on first use. Behind the camera, three draws fell to zero. A rotor alone on screen still draws once. Checked with heli-smoke and patrol-views, including four controlled in-game views.
- Nine entrances across [Forum](https://www.bed-and-breakfast.it/it/info/centro-commerciale-forum-palermo), [Conca d’Oro](https://www.monnuage.fr/point-d-interet/conca-doro-a113342) and [La Torre](https://www.centrocommercialelatorre.com/). Recessed floating glazing and corrected canopy supports. Interiors and detailing are illustrative. Same 57 meshes and texture footprint, 58,062 to 56,262 triangles and 4,697,728 to 4,574,508 geometry bytes. Checked in mall-entrances.
- Sloping walls and balustrades follow the road at each end. Tested 12 tiles across Monreale, Viale Regione and Brancaccio, including consecutive breaks, streaming and collision reloads. 96,060 to 63,164 triangles, 6,916,320 to 6,142,584 bytes, same 19,335 collision segments. Checked Via Santa Maria di Gesù and a controlled 13.5% gradient with wall-joins-smoke and fence-detail-smoke --tiles. References include Mapillary image 1885681374933185 and [Sferracavallo](https://commons.wikimedia.org/wiki/File%3ASferracavallo_%2841117610721%29.jpg).
- Offshore litter placement skips unreachable ground inside a conservative 17.01 m search bound. In 120 isolated offshore steps ground height queries fell from 69,816 to 120 with no draw or instance upload. All 96 pieces repopulated on the same 301-step return trace, motion hash −536152570. Checked 40,496 land probes including a horizontal upper edge in wind-litter.

### Streamed venue canvas memory

These figures estimate RGBA backing capacity from dimensions. GPU texture resolution stays the same. The totals for isolated fixtures do not represent simultaneous game residency or measured process memory.

- pub-canvas checked 44 painted maps across all 13 venues, including an interrupted build, reconstructed pixels and 26 rendered frames. Combined canvas capacity fell from 29,161,584 to 176 bytes after upload. In pub-restore at (260, −45) at 22:00, seven loaded venues held 23 textures including the shared glow. Backing capacity fell from 13,811,392 to 16,472 bytes. All 23 returned after forced WebGL context loss. Repaint runs through the venue queue.
- venue-recovery checks both Zsa Zsa atlases, three Magione speaker faces and banner, Newbookclub stationery and Peranni enamel. Eight maps fell from 8,847,360 to 32 bytes after upload. All eight repainted identically on reset. Zero early uploads and no repaint after release on a second reset. Magione-stage verified five scheduled uploads including the separate small glow. Newbookclub lifecycle, newbookclub-street, peranni-market and peranni-street passed locally.
- The refreshed inventory contains 1,241 rows including 94 direct texture, 98 helper, 25 drawing and 66 geometry candidates. It tracks venueMap callers. Inventory membership alone does not certify visual coverage.

### Frame pacing and district sampling

The local Tramontana city review passed 126 checks. The later venue changes were tested separately as above. The Festa local build includes those changes and the upper-edge land correction. Each run used Mac WebKit at 1688 × 780 for 24 seconds, camera 0. No script errors or frames over 50 ms. The figures below measure this machine, not an iPhone.

| Scene | Hour | FPS | Median ms | p99 ms | Max ms | Over 25 ms | Mean draws | Mean triangles |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Mondello promenade | 13 | 60 | 17 | 20 | 24 | 0 | 316 | 597,125 |
| Monreale, Via Pietro Novelli | 13 | 60 | 17 | 19 | 32 | 1 | 222 | 565,749 |
| Foro Italico flight, 923 m, airborne 97.7% | 13 | 60.02 | 17 | 21 | 33 | 6 | 512 | 883,020 |
| Magione facing the concert, 320 in the crowd at end | 22 | 60 | 17 | 19 | 32 | 1 | 106 | 105,229 |
| Via Maqueda | 22 | 60 | 17 | 21 | 30 | 3 | 286 | 540,276 |

At Renzo Barbera, a separate 5,400-step replay including a full fruit pool and leaving the stadium submitted 134,866 instances instead of 460,000 across 5,000 visible frames. Hashing every visible transform and colour row in order gave identical results and 242 hits. Same sphere geometry and draw count, plus 1,104 bytes of persistent tint storage. The replay checks instance work, not frame time. This change followed the WebKit measurements.

Run node tools/perf/district-index.mjs > /tmp/districts.html to search all 1,066 tiles with road records out of 1,122 world tiles. The original 38 benchmark scenes intersected 79 road tiles. Adding five from the densest gaps brings this to 90. The index counts intersections of entire test paths or static camera positions. It does not count what a camera can see, guarantee an entire route was driven or include bespoke shots from other tests. Record counts include clipped roads, and some streets are footways. Next candidates include Via Dante, Corso Finocchiaro Aprile, Via Tommaso Aversa and Via Antigone.

All five added routes ran in district-views at 13:00 with zero reported errors over their initial 23 metres. The original Colonna Rotta and Mater Dolorosa captures included airborne people and a tilted vehicle respectively. Two short repeats and an 80 m run with different traffic on each street did not reproduce those frames. No pedestrian lift or tumbling traffic registered during the instrumented repeats. The originals lack collision traces, so their cause remains unconfirmed.

### Corso Finocchiaro Aprile, Via Mater Dolorosa and Mondello

- [Corso Finocchiaro Aprile](https://palermo.repubblica.it/cronaca/2013/12/17/foto/le_immagini_della_protesta-73815953/1/) and a [side-street shop](https://www.immobiliare.it/annunci/111451679/) show rows of separate businesses, inset displays, shutters and signs. Trades are illustrative. The four g_shops layers now show key cutting, a lit deli counter and hanging salami, notebooks in a glazed cabinet, and a sewing shop with a scalloped valance. Kept the 300-layer atlas. The 21-layer shop test checks all four signs, opacity and repeat paint in reverse order.
- The shader test compares 1,024 horizontal cells per group in WebGL2. The previous shader repeated 690 of 4,092 neighbouring pairs in this fixture, including the existing eight-way suburban selector. The earlier 820 count used a hash for all groups and overstated the baseline. The new sequence has no adjacent repeats, no repeats at distance two in the four-way groups, and preserves the suburban sequence and 44 other groups. A first pass prevented direct repeats but a shot on Via Mater Dolorosa showed alternating signs. The final sequence swaps within fixed pairs to prevent that. These guarantees apply inside ordered strips. Separate walls can still start with the same trade.
- Twelve tiles in building-shop-order compared to 0e174318. Repetitions within long strips of the single wine shop or tailor layer fell from 271 to zero. Single businesses and authored fronts are retained. Same 48 meshes, 548,609 triangles, 54,952,239 bytes and hash 1136218525 for all geometry attributes and indices other than layer choice in the base pass.
- [Mondello today](https://sicilialovers.com/en/beach-mondello-spiaggia-palermo/) and [archival avenue photograph](https://iris.unipa.it/retrieve/handle/10447/55336/712688/SESSA%20VOCAZIONE%20LUDICA.pdf#page=9). Verified the compiled street view at (-2682, -9072). All 241 nearby positions match. Three unlabelled trees changed from monumental figs to umbrella pines, 4,002 to 1,356 triangles. The flat-height district survey changed 71 of 44,216 inferences and preserved 7,171 tagged records. It omits some placement constraints. The planting mask check covers 200,041 far roots over 1,122 tiles. The crown-based scale can still differ from measured height.
- Tyre and event smoke in 19c45ecb retains ring order. The 660-step WebGL fixture compared 42 rendered frames. Incremental uploads went from 1,521 to 507 calls and 567,840 to 226,040 bytes. Point submissions fell from 28,448 to 11,303. The extracted module is now the 67th mesh-only inventory candidate, bringing the total to 1,242 entries.
- Five new routes follow Via Dante, Corso Finocchiaro Aprile, Via Tommaso Aversa, Via Antigone and Piazza San Francesco di Paola. There are now 48 benchmark scenes intersecting 100 road tiles. The route index still has 966 tiles without a camera or route. The next dense gaps include Lungomare Cristoforo Colombo, Via Polibio, Via Capo Gallo and Via Marchese di Villabianca.
- Local WebKit, 1688 × 780, camera 0, 13:00, 24 seconds per run. The first shop pass measured Corso Finocchiaro Aprile at 60 FPS, p99 20 ms, max 36 ms, five over 25 ms. Mater Dolorosa recorded 60 FPS, p99 19 ms, max 32 ms, one over 25 ms. Mondello recorded 59.88 FPS, p99 19 ms, max 73 ms and three over 25 ms. The 73 ms gap at (-2785, -9178) included 70 ms between animation frame timestamps and followed a 3 ms render. Cause unconfirmed. After correcting the alternating signs the repeat covered 273 m at Mondello and 234 m on Mater Dolorosa, both 60 FPS with no frames over 50 ms. Mondello p99 19 ms, max 33 ms, two over 25 ms. Mater Dolorosa p99 20 ms, max 27 ms, one over 25 ms. No script errors. The runs differ in traffic and distance and cannot establish device performance or a causal improvement.
- Pass comma-separated tile keys in place of scene IDs to tools/bench/district-views.mjs. The short-route selector found 805 candidate tiles, 707 outside the fixed route list. It uses existing road segments and skips bridges, tunnels, paths and narrow roads. Those are potential samples, not completed drives. First captures covered 22–23 m each on Lungomare Cristoforo Colombo, Via Santocanale, Via Capo Gallo, Via della Libertà and Via Duca della Verdura. Check tall weeds along garden walls at Via Santocanale (-10_-19) and similar villas on Via Capo Gallo (-9_-20). New shot metadata records airborne peds, tumbling traffic and potential parked vehicle overlaps at capture time. On Via Tommaso Aversa, Via Antigone and Corso Finocchiaro Aprile these counts were zero for the sampled instants. The overlap probe uses nearby horizontal boxes, not full vehicle geometry.

### 15 December · Villa gardens, western Mondello and dense traffic

- Local app.9ba8fd3bdf.js. Compare Via Santocanale, Via Capo Gallo and Lungomare Cristoforo Colombo at 13:00 using `tools/bench/district-views.mjs BUILD DIR -10_-19,-9_-20,-5_-18 13` through withbrowser.sh. Moving traffic can differ. A tumbling scooter and an airborne pedestrian in intermediate views had active physics states and did not recur consistently. The capture does not attribute the initial contact.
- [Villa Mallandrino](https://www.booking.com/hotel/it/villa-mallandrino.de.html) and [Villa Calipso](https://lordtravel.rs/smestaj/villa-calipso-mondello) informed upper storeys and shutters. Of 214 newly eligible buildings across the first two tiles, 67 had upper bays below 2.45 m, now zero in that subset. Base geometry fell from 46,977 to 46,041 triangles and 4,736,277 to 4,646,421 bytes. Other footprints can still have squat windows. Checked 1,344 layouts and 204 reverse-order repaints.
- [Casa Iole](https://www.domusicily.com/casa-iole/) and [Casa Tolomea](https://www.booking.com/hotel/it/casa-tolomea-palermo.html) informed low planting around homes and taller evergreen garden boundaries. This is a footprint heuristic. It does not imply exact ownership or a mapped garden. Existing atlas cells only. `tools/bench/garden-plots.mjs BUILD BEFORE` compared 55 m samples against the previous shop build. Santocanale went from 758 to 693 plants, 102 to 33 over 2 m. Capo Gallo went from 476 to 445, 62 to 35 over 2 m. Sum of squared heights fell from 1,675 to 877 and 934 to 638 respectively. This estimates quad area, not pixel cost. All 6,963 records and tint data on control tile 7_7 had the same hash.
- `node tools/tests/building-index.mjs --all` checked 434,835 probes on 1,122 tiles including the 13 m cane radius. An isolated comparison against ec9a145d on 12 tiles matched all 144,000 wall queries including 46,887 hits and normals. Median boolean probe time across seven Node runs fell from 84.80 to 25.43 ms with stamps and early exits.
- The ordered driver grid starts at 40 vehicles. Smaller fleets retained direct scans after a JavaScriptCore regression. Via Dante replay across 128 snapshots reduced candidate comparisons from 200,340 to 23,019. Median time for 5,000 steps including snapshot construction fell from 18.97 to 7.64 ms on Node and 10.66 to 6.21 ms on standalone JavaScriptCore. Checked 136,860 synthetic queries and 384 fleet snapshots.
- Desktop WebKit, 1688 × 780, 13:00, camera 0, 24 seconds per drive. No event errors. No iPhone measurement in this run.

| Drive | metres | FPS | p50 / p99 / max ms | >25 / >50 ms | mean calls | mean triangles |
|---|---:|---:|---|---|---:|---:|
| Via Dante | 234 | 60 | 17 / 20 / 34 | 1 / 0 | 229 | 384,654 |
| Via Antigone | 233 | 60 | 17 / 20 / 31 | 2 / 0 | 326 | 663,998 |
| Mondello | 293 | 60 | 17 / 20 / 27 | 1 / 0 | 311 | 586,601 |

For broader sampling, pass the CSV emitted by `node tools/perf/district-index.mjs --sample 24` to district-views. The list takes the densest candidate per 2 km square before repeating a square. Only starts inside the requested tile qualify. Confirm the final position in shots.json when a road approaches a tile edge.

### Via della Libertà, Sperone and leafy streets

- Surveyed 24 more tiles in the garden build, one per 2 km square, alternating 13:00 and 22:00. All 24 stopped in the requested tile without reversing or logging page or shader errors. The views showed uniform pole-like trunks on Via della Libertà and a stepped ramp on Raccordo per Via Belgio. A pass through a tile is a sample only.
- [Via della Libertà](https://tour.palermo.it/it/palermo/cosa-vedere/dettagli/viale-della-liberta) and [the avenue photo walk](https://panormus.es/Palermo/Zona-norte/Viale-della-Liberta.html) informed the fork height, bark and scale. Retained the original crowns and high forks. Plane and bare plane variants now share a separate 96 × 256 flaking-bark region and a flared foot at close range (+12 or +14 triangles, unchanged distant budgets). The existing groove pattern uses 160 instead of 256 horizontal pixels. No added sampler, map or draw. Tested atlas seam separation at all 61 geometry levels across 22 variants. Checked the street at 13:00 and Viale Leonardo da Vinci at 22:00.
- Two original gables in Sperone show orange blossom and prickly pears. [City lighting project](https://www.comune.palermo.it/novita/amg-energia-luce-ad-effetto-per-il-murale-rusulia-dello-sperone/) and [neighbourhood photos](https://tg24.sky.it/cronaca/2023/11/18/sperone-167-palermo) informed their location and scale. Five tiles held at 53,928 triangles and 5,331,618 geometry bytes. One shared atlas layer costs about 341 KiB with mipmaps. Checked the packaged local build app.290ef18483.js at 13:00 and 22:00 from three cameras. Asset inventory now has 1,245 entries.
- Vegetation subsets in app.206a35a1dd.js. Across 24 paired and repeated views including 26 m altitude and night, 270,548 → 179,123 submitted plant quads, 198 → 190 draws, no changed RGB pixels. Per-route 720-step simulations estimated 309–439 added bytes/frame, 67.9–108.3 kB retained, p99 selection 0.014–0.074 ms in Node. Cold worst 1.52 ms. Caps of 512 KiB typed arrays per renderer and 2,048 plant updates/frame. Run `tools/bench/scrub-views.mjs BUILD` via withbrowser.sh. For matched WebKit driving, add `--q 'weather=clear&wholeScrub'` to disable subsets and compare with `--q weather=clear`.

### Raccordo per Via Belgio, walking surfaces and street furniture

- App a73f9f6d0d. The paired Via Belgio roads were switching between elevations on alternating 5 m grid rows. Re-baked 527 near-grid heights with no edge changes. First trial buried a low roof, so the final bank ends within 8 m of the service road. Minimum corner clearance for w285440983 is now 0.83 m. Over 2 m the peak rise fell from 1.66 to 0.39 m across the motorway samples and from 1.83 to 0.42 m on the retaining walls. Service centre peak 0.29 to 0.28 m. Outer service lanes trade a peak rise of 0.41 for 0.45 m. The motorway centre shifted vertically by at most 7 cm. The service roads move by up to 3.82 m as the coarse grid cannot represent the full height difference. Check with `python3 tools/ground_belgio.py`.
- Raised motorway dividers no longer register as pedestrian paving. The erase runs before explicit footways and crossings and skips bridges and tunnels. The paired motorway-median test at Belgio measured 1,167 → 0 walkable samples between carriageways with 882 → 882 on side strips. Checked both 13:00 and 22:00 in the game.
- Referenced [Via Juvara furniture photos](https://palermo.gds.it/foto/cronaca/2018/02/07/mobili-e-divani-abbandonati-per-strada-il-marciapiede-di-via-juvara-diventa-una-discarica-foto-e636e7da-5c5a-46a1-a0fb-33d17c57adbd/) and the [ZEN 2 mattress photos](https://palermo.repubblica.it/cronaca/2021/03/05/foto/palermo_capre_sui_materassi_abbandonati_le_immagini_del_degrado_allo_zen_2-290511569/1/). Compared identical 3.3 and 8 m views. Sofa 48 → 100 triangles, chair 64 → 94, fridge 32 → 70, mattress 18 → 36. No extra atlas or material, placement and physics unchanged. Registry checks cover 74 variants across 92 levels. The busiest of six sampled 500 m tiles contained a sofa, a chair and a mattress, +100 triangles combined before view culling. This sample is not a citywide maximum.
- The garden suite passed 135 checks, resumed after the running shell script was edited. Tested the later furniture, atlas, pedestrian and road changes separately. Before starting a long suite, copy the script to a temporary file if extending it concurrently.

### Matched plant visibility drives

App 290ef18483, WebKit on Mac at 1688 × 780. 24 seconds of settled driving per run at 13:00 with the debug wholeScrub control and then the default subsets. No 50 ms frames or event errors. Valdesi was repeated in reverse order to check the higher mean render time. The mean moved in opposite directions. The isolated pixel and submission savings hold, with no demonstrated phone FPS improvement.

| Route | FPS whole / subsets | p99 ms | max ms | >25 ms | render ms | mean triangles |
|---|---|---|---|---|---|---|
| Valdesi | 60 / 60 | 20 / 19 | 30 / 39 | 2 / 1 | 2.91 / 3.81 | 777,375 / 768,567 |
| Via Pazienza | 59.96 / 60 | 20 / 19 | 44 / 35 | 2 / 2 | 3.37 / 3.52 | 562,325 / 561,697 |
| Via della Libertà | 59.96 / 59.96 | 20 / 20 | 42 / 41 | 4 / 2 | 3.47 / 3.18 | 511,160 / 508,330 |
| Valdesi reverse order | 59.95 / 60 | 20 / 19 | 47 / 30 | 2 / 2 | 3.53 / 3.21 | 773,391 / 771,419 |

### 15 December · Road survey, outer approaches and obstructions

- Use `node tools/bench/district-sweep.mjs BUILD OUT 96 24` to sample 96 candidate roads after skipping the first 24. The plan and bundle must match on resume. Each six-shot batch releases the headless browser slot. `node tools/perf/district-gallery.mjs DEST OUT/progress.json` builds an offline gallery. Inspect it even when the route records no errors. A bridge support and exposed ground both passed the short movement check.
- The manifest bounds cut across the outer tiles. Clipping roads before ranking them corrected three stationary starts and moved two samples to nearby tiles with a usable continuous road. The census now finds 796 usable short routes, including 698 outside the 100 road tiles intersected by existing fixed scenes. These are potential survey locations, not a count of tested routes.
- Via Altofonte at the Viadotto Oreto. Restored asphalt at both crossings and moved supports off the lower road. The original support was 6 cm from the centreline. Nearest distances are now 6.07 and 9.11 m. Verified with actual bridge geometry and a 151 m local drive.
- Via Francesca Morvillo. `tools/release/withbrowser.sh node tools/check-terrain-over-road.mjs --names 'Francesca Morvillo' --step 1` checked 510 centreline samples across two tiles. Three covered stretches (86, 16 and 1 m, up to 40 cm protrusion) became zero. A trial that reduced protrusion but worsened crossfall was rejected. Peak height difference over 4 m across the road fell from 1.71 to 0.52 m, mean 0.42 to 0.22. Maximum sampled building corner movement 15 cm. No increase in the peak sampled rise on any neighbouring road. Retained tile edges and mesh sizes.
- SS186 near Monreale. Both main-road peak rises per 2 m dropped from 1.72 and 1.19 m to 0.30 and 0.26 m. Four daytime runs cover both directions of interest and side roads. Each lattice node affecting a building and all borders were protected. Vertical displacement up to 1.39 m along the main road and 4.53 m on the switchback. Some bank remains on the steep branch.
- A29 near Galleria Sferracavallo. Tested 9,390 pairs and preserved 272 building footprints. Both sides of the shared seam agree. Six exterior edges unchanged. Peak rise over 2 m within 35 m of the seam fell from 0.975 to 0.122 m. A steeper section remains near the protected tunnel approach (0.565 m peak over the full test). Run the three ground scripts for Monreale, Morvillo and A29 in check mode after any rebake.
- Local app.396f7a92fa.js ran Altofonte, Morvillo and Belgio without reversing or page errors. The earlier motorway mask build passed all 138 city checks. Additional targeted checks cover the later roads. These figures do not measure phone performance.
- Via Cardinale Mariano Rampolla in app.fc30bba432.js. Large lot heaps scaled the attached sack and bottles up to 2.6 times. Sizes now depend on asphalt clearance and stop at 1.18. Two visible examples changed from 2.47 and 2.36 to 1.15 and 0.83. The five large piles within 22 m matched at three geometry levels. The clearance test bounds the heap body, not every loose bottle. Very steep roads can still intersect scattered objects.
- The combined survey reached 124 views across 120 tiles, with all images decoded at 390 and 1200 px. The new 96-shot batch completed without browser errors. One parked car and walker proximity flag at Via Belmonte Chiavelli requires motion checks. These are selected roads and several builds, not exhaustive map coverage.
- Corso dei Mille at 22:00, tile 2_2. Two bins stood 0.70 and 0.72 m from the tram axis. The sampled track corridor within 255 m of the camera contained six bins, two bag groups, seven generated lamps and ten generated bollards inside their respective clearance limits. The same checks after 4742faf8 found zero. A mapped signal remains 1.05 m from the axis. Signal placement and behaviour were left unchanged.
- Desktop WebKit, local app.84e6fb1797, 1688 × 780 at 13:00, 22 seconds per route, camera 0. Via Maqueda / Foro Italico northbound / low flight travelled 254 / 295 / 834 m at 60.01 / 60.00 / 60.02 FPS, p99 20 / 20 / 21 ms, peaks 28 / 28 / 37 ms, 2 / 3 / 5 frames over 25 ms and none over 50 ms. Mean calls 276 / 458 / 521 and triangles 529463 / 796153 / 898901. No reported errors. These are desktop measurements and say little about sustained iPhone GPU or thermal limits.

### Rain and loading · 15 December

- The wet street study used the [Palermo rain photo](https://www.traveler.es/viajes-urbanos/articulos/palermo-no-te-puedo-sacar-de-mi-cabeza/6420) for broken light on wet ground. Rain uses the existing patch and slab patterns, lamp field and fog colour. The sheen is an approximation without reflected vehicles or buildings. No additional textures or reflection passes. Existing road repairs, markings and kerbs retain their own materials.
- Run `tools/release/withbrowser.sh node tools/bench/rain-views.mjs BUILD OUT`. Local 0430f5c6f4, 1688 × 780, same camera and weather, original / new / original in one tick. 610,769 pixels changed at Foro Italico by day, 454,024 at Borgo Nuovo at night and 207,623 on Via Maqueda by day. Zero changed in the dry control, zero unstable pixels, identical draw and triangle counts in each triplet. Also drove all three at both 13 and 22 with `district-views.mjs BUILD OUT foroBack,cep,maqueda 22 rain`. These checks do not measure fragment time on iPhone.
- Decoder 5ff225cc. Compare with `git show 5ff225cc^:tools/build/runtime/decode.js >/tmp/before-decoder.mjs` and `node tools/bench/tile-decode.mjs BUILD /tmp/before-decoder.mjs`. All 1,122 tiles matched before and after including forced yields. Median CPU over nine Node 22 sweeps 249.57 → 206.09 ms immediate and 290.96 → 251.26 ms streamed. This excludes network and disk time.

### Officina, tram shelters and Sant’Oliva

- The [Palermo workshop reference](https://www.appasseggioblog.it/itinerario-florio-1-palermo-lascesa-commerciale-e-sociale-di-paolo-e-ignazio-florio/) informed the worn mixed materials and retained vintage details. The turntable now uses two batched paths for steel relief on six bolted panels. Plaster chips replace the large round wall stains. Stacked tyres turn around their local axle, the leaning tyre aligns with its hub. Use `tools/release/withbrowser.sh node tools/bench/garage-cards.mjs BUILD OUT --room` and repeat with --night. Before and after each room used 10,312 triangles and 5,448 KiB, with 60 calls for the Calessino and 48 for the Motorino. The vehicle card thumbnails are separate stills.
- [AMAT reference](https://www.clamfer.it/10_Tram/TramPalermo/TramPalermo.htm), [Line 1 works](https://palermo.gds.it/articoli/cronaca/2014/11/07/tram-a-palermo-ondata-di-divieti-dal-centro-alla-periferia-linea-1-quasi-completa-f82a5407-ad44-414c-abca-44c525ad4058/). 33 shelters, 71 mapped platforms in 37 tiles, 10 more triangles and 620 bytes per shelter. Same 137 platform and track calls across the tile test, same atlas sizes. Railway ballast updated for 38 cells. Tested the later tram work after correcting a module index error with drives on -6_2, 2_1 and 1_1. Street test tools now explicitly detect world task errors.
- [Sant’Oliva](https://assets.gds.it/2023/10/Oliva-800x800.jpg) faced the alley before 23e7ed25. The entrance now faces Corso Calatafimi, same height and collision, 324 → 389 triangles, 5 → 3 calls, one new 256² map. 27 church model checks passed.
- Parked walker masks at 530c98de. Two runs on three streets cleared 17/17 forced overlaps within 800 ms where previously all remained. Extra storage 6–20 KiB in those scenes. Re-tested vehicle disappearance and return around a Sciarra. No change to player or scripted walking rules.
- Dry road shader b3ef5072 skips 12 unused sine hashes on asphalt and five on paving or pavement per fragment. The film check in asphalt-views matched 96 test frames byte for byte. Isolated dry asphalt plane timings improved 3.1 → 2.1 and 2.3 → 1.7 ms in Chrome with ANGLE Metal. This is an isolated material result.

### Pine bark, tram fleet and Monreale

- [Monte Pellegrino paths](https://www.costacrociere.it/costa-club/magazine/natura/monte-pellegrino.html). The wooded roads in -16_-10, -21_0 and -22_-8 revealed hard colour changes across the trunk rings. Pine normals now follow the trunk and lighting joins across the bark UV seam. Broken plates replace painted blocks of colour in the shared bark cell. The combined packed buffers for the three pine variants across three levels total 178,316 bytes, down from 206,564. No increase in atlas size. Aleppo near / middle / far triangles 238 / 74 / 56, previously 238 / 74 / 100. The tree-lod test compares all Aleppo card positions, UVs, normals and colours across the last transition, and checks 22 species for gaps.
- [Palermo tram](https://commons.wikimedia.org/wiki/File:Bombardier_Flexity_Outlook_Palermo_11.jpg) at Roccella. Two outer cabs and a centre body with gaiters, wheelsets and overhead contact. 756 triangles for the train, two instanced draws for the fleet, one more than before. Atlas sizes unchanged. Verified the bend, roof, platform and profile.
- The Monreale parapet generator previously joined opposite sides of a switchback while sorting points by x. Sorting by road progress and respecting side roads reduced the tile's wall geometry from 30,502 to 3,270 triangles, collision segments from 2,132 to 430. Nearest wall vertex 3.58 m from a 6 m road centreline. The repeated reversal check found no further matches in 62,522 fence lines. Verified tile -17_10 by day and night.

### Outer roads and hillside ground floors

- The street survey reached 248 views across 242 distinct tiles. No automated flags remained in the selected views. This is a sample, with replacement frames for corrected scenes. The flags check travel, placement and capture failures, and do not grade the artwork.
- On Via Baracca, the uphill shopfront now has 2.40 m of clearance instead of 0.70 m. The hillside audit covered 3,477 sections on 17 tiles. Ground floor panels with less than two metres of clearance fell from 3,120 to 232, including hidden and rear walls. The fit preserves roofs and collision dimensions. It skips custom façades, industrial buildings, schools and churches. Full-detail triangles fell 4.1% on the sample and middle detail stayed roughly level.
- Via Pezzingoli at -15_12. Regraded 120 points across two junctions. The quarter-metre matched asphalt sweep found 504 intrusions before and none after across 34,396 samples. All four tile edges stayed fixed. The maximum rise over two metres on the main road fell from 65.5 to 32.4 cm. The two side roads have steeper gradients.
- Western approach to Via Belgio. The original centreline check missed visible terrain breaking through the outer lanes. Sample both sides of every carriageway. The baked correction shares a height grid across the seam. Maximum main road rise over two metres fell from 45.5 to 24.6 cm. Leave the retaining bank at the bridge in place for gameplay and lower only the exposed mesh vertices.
- Roccella. The tram clearance test found no plants on the tracks in the packaged scene. It retained 1,173 verge plants out of 14,884 plant cards in the test. The spatial query measured 0.43 ms for 15,902 points against 5.97 ms for exhaustive checks in Node.
- Traffic and missions. Reuse scratch buffers, skip idle callers and reject distant work zones before testing the radius. The work zone test matched 10,000 seeded queries. The 100,000-query median fell from 23.52 to 8.86 ms in Node and 6.44 to 3.20 ms in JavaScriptCore. These are isolated query timings.

```sh
python3 -B tools/ground_pezzingoli.py
python3 -B tools/ground_belgio_west.py
for tile in -14_-16 -14_-17; do
  tools/release/withbrowser.sh node tools/check-terrain-over-road.mjs \
    --tile "$tile" --names 'Raccordo per Via Belgio' --step .25 \
    --offset 0,3.5,-3.5,5,-5 --cover 0 --out "/tmp/belgio$tile.json"
done
```

In the two Via Belgio scans, 11,563 and 12,664 positions loaded at full detail with no page errors. Exclude 119 and 920 positions without matching asphalt, as well as elevated spans, when checking surface intrusion. Neither tile had soil above the sampled at-grade asphalt. The second tile uses 2.5 m terrain cells because of the tunnel cuts. Its two crests were still visible with a 5 m correction.

### Slip roads, junctions and forecourts

- [Viale Regione Siciliana Sud](https://www.palermomania.it/news/mobilita-palermo/lavori-e-distribuzione-limitazioni-al-traffico-in-viale-regione-siciliana-sud-e-nelle-vie-limitrofe-per-132-giorni-135558.html). Check -5_4 near -2263,2098. The borders and paired chevrons follow the current segment through bends and require a paved surface. In an isolated paint pass on 50 link-road tiles, indexed paint buffers used 7,129,044 bytes instead of 10,444,224 and 91,398 triangles instead of 91,616. This measures geometry memory for the paint alone.
- [Palermo fuel canopy](https://assets.gds.it/2018/06/distributore-rapinato-800x800.jpg). The active set of 125 fuel stations has flush bands and full-height posts. Their combined meshes fell from 24,582 triangles to 23,082. Corrected the underside and post orientation in the opt-in mapped canopy pass separately.
- The latest street gallery spans 284 views on 278 distinct tiles. On Via Linea Ferrata the sparse centre and lane tests missed visible ground near the crossing. At 20 cm spacing in the packaged build, 62 of 23,562 matched at-grade samples had intrusions, the worst 8.95 cm. After grading 165 nodes, the smallest clearance was 9.76 cm. The intended triangular grass island between the roads remains. Across the junction the maximum two-metre rise in the lanes fell from 53 to 26 cm. Peak centre rise on the named road rose from 17.6 to 18.6 cm and on the southern branch from 24.3 to 24.9 cm. Building corner heights are unchanged. The two packed runs used app.1879319d99 and app.e16ad7c526.

```sh
python3 -B tools/ground_ferrata.py
tools/release/withbrowser.sh node tools/check-terrain-over-road.mjs \
  --root "$BUILD" --circle -8439,7618,32 --tile -17_15 \
  --names '.*' --kinds '^unclassified$' --step .2 --cover 0 \
  --offset "$(node -e 'console.log(Array.from({length:31},(_,i)=>(i-15)/5).join(","))')" \
  --out /tmp/ferrata.json
node -e 'const rows=require("/tmp/ferrata.json").rows.filter(r=>!r.lv&&r.asp!=null&&r.ter!=null);console.log(rows.length,rows.filter(r=>r.ter>r.asp).length)'
```

### Guidance and mission pickup draws

- The route guide reuses segment lengths, parsed colours and the walking path. Matrices, phases, fade, colours and instance counts matched across 240 states of 20 baked routes. On a synthetic ground plane the median for 500 updates in Node 22 was 3.22 ms instead of 16.70 ms at 80% of a 130-point drive, 0.43 instead of 0.74 ms after walking 10%, and 0.59 instead of 1.24 ms for an 11-point drive. Real terrain sampling costs extra.
- Scarf and leaf missions pack remaining pickups into the leading instance slots while preserving marker and mission order. Each collected leaf saves 270 triangles plus its beam, and the beams only upload after slot or elevation changes. The scarf job also populates the draw list before the first frame on replay. The hunt-instances test checks both animations, mid-list removal, partial handoff, terrain refinement, two scarf runs and the stationary beam buffer version.

### Building texture inspection

Run `node tools/perf/wall-catalogue.mjs > /tmp/walls.html` to inspect all 301 procedural layers, including their eight smaller mip levels. The standalone page uses the same seeded painters and sRGB filter as the game. The horizontal flip previews lettering in street orientation. Turn it off to see storage orientation. Checkerboard areas show transparency. The generated page is for local review only.

[San Francesco Saverio, Palermo](https://www.loquis.com/it/loquis/245052/Chiesa%2Bdi%2BSan%2BFrancesco%2BSaverio) informed the warmer stone accents against the light walls. The generic church doorway, arched masonry windows and shuttered arches gained recessed glazing, fanlights and moulding joints. Runoff tapers on shared weathered surfaces. No extra texture layers, shader work or geometry. In Chromium, painting with isolated canvas state produced identical pixels to the sequential paint pass on every layer.

### December 15 route checkpoint at 04:46 GMT

Mac WebKit at 1688 × 780, app.995050222f, camera 0, daytime 13:00, 22 seconds per route in sequence. No page errors. The desktop GPU and refresh cap can hide differences on mobile. All builds here are local.

| Route | Distance m | FPS | Median ms | p99 ms | Peak ms | >25 ms | >50 ms | Mean render ms | Draw calls | Triangles |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Via Maqueda | 254 | 60.00 | 17 | 20 | 36 | 2 | 0 | 3.19 | 276 | 528,129 |
| Foro Italico to Porta Felice | 295 | 60.00 | 17 | 20 | 31 | 3 | 0 | 3.62 | 458 | 800,638 |
| Low flight at Palazzo Butera | 834 | 60.01 | 17 | 21 | 35 | 4 | 0 | 3.95 | 522 | 906,234 |

One earlier app.60ff0ee9e8 flight had a 126 ms interval at (983,-289) and a 124 ms animation callback gap, near the original phone capture. The repeat peaked at 29 ms, the instrumented flight at 36 ms. The latest flight's worst interval was at (976,-297). Cause remains unresolved. Preserve that flight path and test on physical iOS hardware before concluding the issue has cleared. Compared with the earlier local route pass, mean render time rose by about 0.2 to 0.6 ms, so the capped FPS alone is insufficient evidence of a speedup.

The city review run using app.1879319d99 passed 153 checks. Subsequent focused checks covered pickup compaction and scarf replay, Via Linea Ferrata, portal and shop art, mipmaps, the 1,246-entry inventory, and all nine catalogue scales at 390 and 1,200 pixel widths. Run the expanded city review on the final candidate before release.

### Mondello and sound equipment

- [Fishing pier](https://panormus.es/Palermo/Costa-y-playas/Mondello-imagenes/muelle-pescadores.jpg) and [aerial reference](https://www.marinareservation.com/timthumb.php?h=605&src=%2Fupload%2Fmarina%2F481%2FMondello_Marina_1.jpg&w=910). Painted fishing hulls, glazed launches, concrete pier and timber decks. Quay furniture skips submerged spots. In the game captures the pontoon and boat batch has 4,884 triangles in two draws. The flat seabed test deliberately fills the shoreward berths too, 137 boats at 5,001 triangles. It checks hull separation, stern clearance and repeatability on reload. The shared 256² sheet costs about 341 KiB including mips.
- [Palermo sound equipment](https://www.musiqua.it/band/lux-eventi-service-27776). The new Magione rig has grips, transport cases, grille patterns and straps. One draw and 116 triangles replace ten draws and 264 triangles. Geometry drops from 15,920 to 8,632 bytes. The 128² colour sheet adds about 85 KiB with mips while the job is active. The smaller Karcere variant shares that painter and keeps just the cabinets, 48 triangles in one mesh. Tested rotated placement, bounds and disposal for both, and payment at a stub destination for Magione. The isolated night view omits street lamps.

### Flight transfers

The desktop trace originally recorded 1,662,840 bytes of new buffer storage at (982,-291), near the phone capture. This was a 36,952-vertex façade. Three batches now transfer 775,992, 443,424 and 443,424 bytes while landmark work continues. Attribute formats and index order are unchanged. The proxy remains outside the visible draw list. If a tile attaches early, normal projection uploads the rest. The test exercises early attachment, cancellation, near and far terrain, walls and landmarks, and verifies unchanged visible calls and triangle counts during staging.

The large 51,501-vertex cut terrain mesh at the port now stages its masks with its other attributes. Distant grids over 43,690 vertices can take two extra upload steps. Low walls and large landmark groups can wait one extra frame when over 150 metres away. The former detail level remains in place during the transition. Real phone testing should check the timing of detail changes during high speed turns.

```sh
node tools/perf/gpucost.mjs drive --root "$BUILD" --spots foroFlight --cam 0 --time 13 \
  --secs 24 --q 'sections&tricap=1350000&uploads&meshtrace&shadertrace&frameprobe' \
  --limit 150 --json /tmp/flight.json
node tools/perf/flight-transfers.mjs /tmp/flight.json
```

Use multiple JSON arguments to require matching sampled full-detail tile sets. The tracer walks the scene each frame. Do not use it for FPS. The test override allows more full tiles into view. The game still defaults to 1.2 million estimated triangles for the streaming budget.

- At the higher test budget, app.995050222f versus app.3ab2d9c53e with identical 13-tile sets showed 13 versus 6 frames above 1 MiB of new buffer storage across 923 and 924 m. Total uploads were 65.04 and 64.60 MB. The largest frame actually increased from 2.10 to 2.32 MB with the landmark burst at Villa Garibaldi.
- With landmark and low-wall staging included, app.0101b09c74 recorded 4 and 3 frames above 1 MiB and peaks of 2.03 and 2.06 MB. Both runs included one more starting tile, 1_1. No frame on either flight dropped the tile under the vehicle below full detail. These are separate observations. The evidence does not establish the cause of the earlier 126 ms animation gap.

The ordinary 22-second runs on app.c6c73949c7 (default triangle budget, no diagnostic tracing, 13:00, camera 0, 1688 × 780 desktop WebKit) gave these results. No runtime errors, all medians 17 ms and no frame over 50 ms. These do not resolve phone performance. The two Foro p99 values were one millisecond higher than the preceding ordinary run, so the evidence supports smaller individual transfers but no clear frame time gain.

| Route | Distance m | FPS | p99 ms | Peak ms | >25 ms | Mean render ms | Draw calls | Triangles |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Via Maqueda | 254 | 60.00 | 20 | 31 | 2 | 2.51 | 282 | 538,884 |
| Foro Italico northbound | 295 | 59.95 | 21 | 34 | 4 | 3.53 | 457 | 802,277 |
| Low flight | 836 | 59.98 | 22 | 34 | 6 | 3.83 | 520 | 901,029 |

The full review on app.995050222f passed 155 checks. The three additional checks on the newer work cover GPU staging, both sound loads and Mondello. The searchable inventory now contains 1,247 entries including generated and source variants.

### Street catalogue and south coast

- Run `tools/release/withbrowser.sh node tools/bench/propsheet.mjs --models all --phone --fit --out /tmp/street-catalogue` to see all 107 registered models. Fitted shots use the highest detail by default. Omit `--fit` for a driver-eye comparison at fixed distances. Street meshes use first-sight projected tiers. A moving camera also has hysteresis. These isolated views sample one tint and one scrub card and leave site-specific lettering to the street survey.
- The source inventory now separately records projected mesh counts and shared storage after preparation. All 107 model counts agree with the sheet. Seven parked vehicles and eleven glazed posts expose 108 slots backed by 42 distinct geometries, 2,570,545 attribute and index bytes. This total overlaps the source census. No parked vehicle exceeds 3,000 triangles.
- [Palermo roadside dumping](https://ilsicilia.it/palermo-vecchi-motorini-e-salotti-abbandonati-tra-cumuli-di-rifiuti-le-vostre-segnalazioni-clicca-per-foto-e-video/) includes discarded scooters. The broken scooter now has an exposed fork and rear wheel, 226 triangles nearby and 53 at distance. The switch uses the existing 45 m cell threshold mechanism. No new texture. Furniture smoke covers 74 variants and 93 levels, 667,559 bytes total.
- [Bandita](https://www.robertolabarbera.it/images/articoli/porticciolo-bandita-palermo-2024.webp) and [Sant’Erasmo](https://palermo.italiani.it/il-nuovo-look-del-porticciolo-di-santerasmo/) share the marina sheet. Outboards and pontoons sit clear of adjacent hulls. Combined geometry fell from 1,496 to 1,044 triangles in two draws. The harbour check covers both and Mondello.
- Traffic pool updates now touch occupied batches. 301 seeded and captured frames matched slots, counts, dirty ranges and versions. Isolated CPU savings were around 1–2.5 microseconds per update, too small to infer an FPS change. Local integration build app.dbc6e5feba contains these changes.

### Via Messina Marine and wider driving survey

- The next 60 daytime and evening routes completed with zero capture failures on app.c6c73949c7. All were reviewed. Added to the previous survey, this gives 344 images of 338 different road tiles, with the Via Messina Marine shot refreshed from app.4c9a1f2f82. A sample in a tile covers one road and heading. It does not cover every street in that tile.
- Local Mapillary references [461218134939582](https://www.mapillary.com/app/?pKey=461218134939582), [757332014982753](https://www.mapillary.com/app/?pKey=757332014982753), [160681389408519](https://www.mapillary.com/app/?pKey=160681389408519) and [480027223082106](https://www.mapillary.com/app/?pKey=480027223082106) show tall, dry stands and gaps around the shoulder. The stand positions are procedural. The shader uses the same texture and draw count. Three cane cards have new paint, 15 other plant cells remain byte-identical after decoding. The compressed atlas grows from 497,434 to 504,620 bytes. Above-threshold texels across the sheet fall from 304,834 to 289,569. This is a coverage metric, not a frame-time measurement.
- The two loose sacks no longer occupy the same space. Removed two temporary models overwritten at startup. All 107 prop buffer sizes and triangle counts matched the preceding build.
- The 158-check suite finished successfully against app.c6c73949c7 and source checks. After the gallery work the standalone scrub test needed a duplicate export removed. Rechecked the actual 18 cells, mirrored vegetation, tile visibility and the captured road on the new version. The separate traffic test on app.43f93ef6df read back 72 each of paint, matrix and wheel transfers in two mobile-layout scenes. The next full suite includes the GPU and active pool tests.
- Repeated the 22 s normal WebKit routes at 1688×780, 13:00, app.4c9a1f2f82. Maqueda, Foro towards Porta Felice and low flight respectively averaged 60.00, 60.01 and 59.90 FPS. p99 was 20, 20 and 21 ms. Maxima were 29, 33 and 40 ms. Frames over 25 ms numbered 3, 2 and 7 with zero over 50 ms or reported errors. The earlier flight had six over 25 ms with a maximum of 34 ms. Similar average, no confirmed improvement. These are desktop measurements and cannot establish physical phone performance.

### Mission cargo, portraits and Piazza Cappuccini

- Cutò. The mirrored horn formerly had reversed winding. A continuous indexed sweep around the same axis removes hidden internal disks. The clear span stays at 4.372 m. Construction waits until the first mission and the same mesh survives restarts. The browser test inspects outward faces on both sides, starts and ends twice, and measures 944 triangles and 26,472 geometry bytes instead of 1,296 and 139,968. Still one draw.
- Tekkamancia. The case picks up the orange and white mark from poster 13, a wraparound strip, folded edges and shading. All 12 item palettes render in one draw each. The 0.94 × 0.825 × 0.84 m envelope stays unchanged. One active box grows from 60 to 162 triangles while its geometry falls from 4,320 to 3,072 bytes. No external texture.
- Santa Maria della Pace. [Capuchin façade](https://www.cappuccinisicilia.it/conventi/immagini_categorie/Palermo_314279704.jpg) and [side reference](https://life-globe.com/image/cache/catalog/italia/catacombe-cappuccini/parrocchia-santa-maria-della-pace-915x610.jpg). Removed the second overlapping model at the convent. The revised footprint and three entrances use 1,372 triangles in seven draws for both buildings together, formerly 1,702 in ten. Roof slope estimated.
- LPC portraits. A 756 × 189 lossless sheet fetched at first mission ring keeps all 179 head crops identical in the tested 54 and 44 px layouts at DPR 1 and 3. Estimated decoded CSS bitmap falls from 27,914,040 to 571,536 bytes. This is not a process memory reading. Costs 28,226 extra transfer bytes if the full atlas is cached. The moving crowd keeps its own atlas. A single removable row in that atlas did not justify remapping the 3,337 frame references. The local app.cc5336936c contains an identical copy of the portrait sheet.
- Tile preparation. Replayed 1,122 source and binary tiles with 86,967 buildings, 28,475 parts and 1,698 tint grids. Duplicate checks and tint decode together took 26.8 ms against 135.6 ms across the whole binary corpus, summed medians of 11 paired Node replays. The check compares full output against the earlier sorted method. This excludes networking, rendering and the rest of loading.
- Fence clearance. In the Via Lucerna sample 77 of 498 prickly pear cards could turn through a fence. The placement pass sets pads back and omits plants without clearance. Local app.57390e945f had zero such candidates among 437 cards there and 172 on Via Barcarello. The test excludes a 3 m border at tile edges.
- All 60 routes from offset 336 completed on app.4c9a1f2f82 and were visually checked. The survey now contains 404 views across 398 tiles with Lucerna and Barcarello refreshed from app.57390e945f. Notes distinguish nearby airborne pedestrians or tumbling vehicles from route, boundary and possible parked overlap flags.
- The original traffic upload check intermittently saw zero transfers even with two occupied source pools. An occupied batch can be off-camera or replaced by a compacted view. The check now tracks every potential source attribute and follows the nearest active wheel mesh. Three paired-location runs on the previous and current builds gave 648 validated transfers. This checks direct source transfers, not every reordered view buffer.

### Building texture transfers and cold start checks

- The arundo run passed 159 of 160 checks. The one failure was the traffic sampling gap described above. Recheck on the integrated build.
- Cold timing now waits for the overlay to disappear. The old start-of-fade signal could report 16 ms. In four localhost Chrome mobile-layout runs in ABBA order, arundo reached reveal in 4,145 and 4,213 ms and lucerna in 4,313 and 4,261 ms. No demonstrated launch speedup. The optional readback instrumentation includes any pending canvas work.
- Graffiti. The paired tag-atlas benchmark matched all 40 images, including collected variants. Five reads replace 20. Median build times across repeated comparisons were 23.7–23.8 ms versus 24.3–24.5 ms. Each temporary read grows from 204,800 to 819,200 bytes.
- Building array. Skip leading layers assigned to the main thread and copy only completed runs. Chrome GPU and software canvas each matched their own main thread across 301 layers × nine levels and 17 wall kinds, including disabled and blocked worker cases. Worker output allocations summed across chunks fell from 105,206,724 to 91,924,812 bytes. Destination copies fell to 67,458,132 bytes. WebKit selected its existing main-thread fallback and matched its reference. No claim of iPhone improvement. Sparse, empty and mip-free cases covered by atlas-mips. Shop bays and upper detail checks also passed.

### Barbera and the waterfront drive

- Local app.169c208cf0, desktop WebKit 1688 × 780, 13:00, camera 0, 22 s each. Via Maqueda 256 m, 60 FPS, median / p99 / worst 17 / 20 / 33 ms, three frames above 25 ms, 277 calls, 537,502 triangles, render 2.59 ms. Foro towards Porta Felice 295 m, 60 FPS, 17 / 20 / 28 ms, two above 25, 455 calls, 799,232 triangles, render 3.21 ms. Low flight past Palazzo Butera 834 m, 60.05 FPS, 17 / 21 / 31 ms, four above 25, 521 calls, 904,153 triangles, render 3.68 ms. No frames over 50 ms or page errors. Phone results still needed.
- Subsequent far-city candidate cache passed 2,751 checks on 69 chunks. Isolated Node 22 readiness cost for 10,000 queries went from 7.52 to 0.75 ms, a small absolute saving.
- [Rosanero scarf reference](https://store.palermofc.com/it/prodotto/sciarpa-righe/). Original two-sided knit with readable letters, bands and tapered fringe. The shared 128 × 24 pattern occupies 12,288 bytes before mips and loads only when starting the hunt. Both faces rendered in Chrome. Pickup geometry fell from 480 to 236 triangles, one instanced draw for the group. The hunt-instances test covers span, UV orientation, collection and reuse. This work follows the above drive.

### Signals, Villabate and bare slopes

- [Via Libertà](https://assets.gds.it/2024/04/Semaforo-970x485.jpg) and [Leonardo da Vinci](https://assets.gds.it/2016/02/samafori_lettori-800x800.jpg). Curved green hoods and backplates on both signal types. 443 single and 28 mast approach candidates on 86 tiles before exclusions, 332 beyond 2.5 km. One isolated draw per model. 176 → 158 and 148 → 148 triangles. The signal head test covers 45 lit sight lines and dark states.
- [Sant’Agata, Villabate](https://www.geoplan.it/mappa/5760-villabate/monumento/3477-parrocchia-di-santagata). Corrected roof intersections and cleared the steps. Painted angels, shallow stairs to fit existing collisions. 5 → 4 draws, 442 → 439 triangles, roughly 171 KiB more for the façade including mips. Run the sant-agata test.
- [Municipal study of the rural slopes](https://docs.comune.palermo.it/js/server/uploads/trasparenza_all/_25012014161441.pdf#page=67). Ground seen on tile 3_8 had circular stains and rectangular stones. Replace only the land detail with deterministic, continuous 512² grain. The existing second sample now covers 8.23 m. No extra sampler or geometry. In 18 Chrome CPU canvas runs including readback the median fell from 10.2 to 7.1 ms. Each mean RGB channel stayed within one level. The slope test checks seam gradients, contrast and regeneration. Four day views across 3_8, Albano, Monte Erta and Torre della Vittoria compared app.169c208cf0 with app.61bf7a41bf. Moving objects differ.
- The hills-rock pan through eight 1/8 px steps over a 432 × 216 crop of Pellegrino recorded mean absolute green-channel change 1.019 → 0.994. Changes over 12 levels increased slightly from 240 to 253 out of 746,496 comparisons. This includes silhouette edges. Check on a moving phone before drawing conclusions about shimmer. The near terrain remained 45,280 triangles in eight draws.

### Street coverage map

- The gallery now plots the captured position on the 500 m road grid. Choose a 2 km block to restrict the gallery. Verified area selection, reset, street search, night filter and image decoding at 390 and 1,200 px.
- The 60 samples starting at offset 396 finished and were checked. The atlas holds 464 views across 458 of 1,066 tiles with road records. The road count includes footways and segments outside the driving bounds. On the current scene list, 698 gaps qualify for a standard drive starting inside the tile.
- A short drive may roll away from its start during scene settlement. New shots store distance from the intended polyline and the build name. Flag distances above 5 m for review. Tile 3_8 had a 15 m offset in both builds. The original matched views remain in the terrain comparison. Starting at the third waypoint on the same road yielded a 19 m run ending 0.5 m from the route. That retest appears in the map. Four more hillside comparisons cover Via Pietro Bonanno, San Martino delle Scale, Palermo–Sciacca and the western approach.

### 05:57 GMT checkpoint

The city review on local app.169c208cf0 passed 166 checks, including traffic transfers. The later scarf, slope, church, signal and candidate-list changes had focused checks. The following driving tests use app.61bf7a41bf including those changes. WebKit on Mac, 1688 × 780, daytime, 22 s each. No page errors or frames over 50 ms. The Bellolampo driver reversed once. These are desktop measurements and cannot establish iPhone results.

| Route | Metres | FPS | Median, p99, max ms | Frames >25 ms | Mean calls | Mean triangles | Render ms |
|---|---:|---:|---|---:|---:|---:|---:|
| Maqueda | 254 | 60 | 17, 20, 35 | 1 | 278 | 536394 | 2.58 |
| Foro towards Porta Felice | 293 | 60 | 17, 20, 30 | 2 | 460 | 800371 | 3.27 |
| Low flight | 835 | 60.02 | 17, 21, 31 | 3 | 521 | 902314 | 3.67 |
| Bellolampo | 185 | 60 | 17, 19, 27 | 1 | 331 | 681499 | 2.13 |

### Night race, pedestrian decisions and outer streets

- Day races now request just the one carriage mesh. The race-coach test matches every attribute and index against the traffic model. Retained geometry 4,326,816 → 528,480 bytes. Node 22 isolated median over 20 trials 56.56 → 5.82 ms. The Regione staging check passed the approach, cancellation, direct, partial and fallback cases.
- The night race used two always-visible instanced meshes for 46 plain figures, 6,440 triangles and 5,888 bytes of matrix uploads per frame. The new group shares the city's standing people and shadows. The separate reservation adds 2,024 attribute bytes and 1,472 bytes for change tracking. The 33 start spectators need 132 triangles including shadows and 396 position bytes in the shared prefix. The 13 finish spectators are outside the start visibility range. Alternatives still share the existing atlas and can trigger normal pose uploads. No extra mission slots. Chrome mobile layout on app.cfe433f0a9 showed 24 variants, all 33 near the grid, zero parked intersections after pavement adjustment, both replay cycles and 13 after moving the test camera and vehicle to the finish, then zero after cleanup. These checks exercise staging and both groups separately, not a complete timed race.
- Walker heading selection skipped futile probes. Replay of 38,585 probes from three crowds reduced mask reads from 395,803 to 349,130 with identical decisions and RNG. Another 30,000 synthetic cases passed. No claim of device frame rate uplift.
- [Via Ragusa Moleti](https://assets.gds.it/2023/06/via_ragusa_moleti2.jpeg) and [bin detail](https://assets.gds.it/2023/06/received_9456051057769833.jpeg). Closed refuse bins retain 106 triangles nearby, 42 below 2% of screen height. Corrected pedal, wheel supports and diagonal panels. Synthetic 32-bin view including tier reassignment fell from 4 draws and 3,392 triangles to 2 and 1,856. Overflow and large mid models lose 10 and 20 triangles.
- Roccella depot. [Aerial](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=13.40110802598011,38.088670967975396,13.407045267673421,38.093375147457934&bboxSR=4326&imageSR=3857&size=1040,1040&format=jpg&f=image) and [street reference](https://www.mapillary.com/app/?pKey=923870241793612). 31 separate tank shells with aligned lids and collisions replace 30 with six overlapping pairs. Minimum separation 3.04 m. Three draws and 1,654 → 1,454 triangles. Added around 96 KiB of texture memory and 90 collision segments. Depot and harbour checks passed.

### Reusing traffic geometry

- app.f66084f429. Both active grids with a carrozza (Scienze and Olimpo) reused the exact traffic coach geometry. Neither cleanup disposed it. The daytime Regione sprint has no coach. Coach paint and depth materials keep their own motion uniforms. When traffic is missing the single-model fallback remains available. The test compares the traffic source with cabins and street finishing enabled against the original and fallback, including indices and every attribute. No duplicate 528,480-byte coach geometry is needed on the normal path.
- Reviewed the first 54 of the next 242 captures. The interactive survey reached 518 frames and 512 distinct road tiles. Manual review found terrain breaking through Via Luparello and a pole at the asphalt edge on Via Cavallacci. Automated route checks alone missed both.

### Valdesi, Baida and Cavallacci
- Viale Margherita di Savoia, Mapillary [300342348349115](https://www.mapillary.com/app/?pKey=300342348349115) and [410100540587070](https://www.mapillary.com/app/?pKey=410100540587070). Extended the observed canopy along the approach using holms. Fit the breakable median only between near-parallel mapped ways. The drive surface is still continuous underneath. Crossing the median can now break hedges. Three 13h shots, tiles -5_-15 / -5_-16 / -5_-14. Browser check savoia.mjs counted 172 / 169 / 62 hedge sections with ≥34 cm sampled clearance. First snapshots added 3 / 0 / 1 calls and 17,908 / 12,709 / 15,866 triangles. Traffic varies between frames. No device FPS estimate.
- Via Luparello, -11_0, 13h and 22h. Updated 222 existing heights. 518 of 5,431 asphalt samples intercepted terrain before and zero after. Maximum building footprint shift 17 cm. Run python3 tools/ground_luparello.py without --apply to check the grades.
- Via Cavallacci, -9_9. Pole shifted 60 cm, wire now within 2.5 cm of centre. Check pole-setback.mjs. Survey driver still cuts the bend with 10 m lookahead. Separate same-speed steering control clears it with 3–4.4 m lookahead. No wall or player handling change.

### Tracks and service roads
The tile-drive test currently reports 796 drive candidates and 263 stationary sightlines. Seven more road tiles lack a usable in-bounds sightline at this margin. These counts describe coverage opportunities. A stationary view uses the regular spawn camera without scripted throttle and cannot validate handling. The first six Savoia captures stayed in their tiles with zero measured route offset. The gallery labels stationary views separately. Its route flags cannot identify clipping, so inspect images as well. Via Regione Siciliana -14_6 needs a grade check despite a successful drive.
- List candidates with `node tools/perf/district-index.mjs --static`.
- Capture with `PD_SURVEY_STATIC=1 node tools/bench/district-sweep.mjs BUILD OUT 263 0`. Use a separate output directory from the driving samples.

### Small foliage culling trial
Retain the existing 90 triangle threshold. Six sites × eight directions × two elevations. Extending depth rejection to 24–89 triangle trees removed 1.88% of scene triangles but changed 59 pixels at (-5747,-8105). Plane-only rejection preserved all sampled pixels and saved 1.08% of scene triangles, but CPU culling rose from 0.416 to 0.460 ms on average, increasing at all six sites. Both experiments reverted.

### Port aprons and interchange
- Palermo harbour. [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/19/201994/281622), z19 x281621–2 y201994–5, shows hard surfaces on both sides of the service road. Pave the strips between the existing quay decks and the road. The paving approximates the blockwork and does not model individual wave breakers. Four matched 13h static cameras, 2_-3 through 2_-6. Strongest change on the first two. The asphalt stays clear. Repainted deck joints and salt edges at 128×128. 19 tiles retain 54 calls, 48,056 triangles and 3,155,040 geometry bytes in marina-smoke. Build app.2993d5de31 adds 0.3 KB gzip compared with app.396cce3cd3.
- Bound paving to the current terrain tile before serialisation and per-vertex tests. quay-paving.mjs observed zero unrelated polygons in 29 port and 33 Mondello jobs, with local polygons at both grid sizes. Terraincheck at (1158,-1448) matched all 30 fields and grids, 138,830 vertices. No phone timing inferred.
- Palermo–Sciacca -6_6. bridge-caps-smoke confirms removal of eight orphan end caps while six connected ends stay. Near the merge, overlapping ramp floors still interrupt lane paint. Keep both floors until the trench can be proven sealed without them.

### Rural tracks, Via Regione Siciliana, breakwaters
- [Esri agricultural track reference](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/19/202121/281624). Dust follows the arc of each track in 6 m repeats, with two lighter tyre paths and rougher margins. Asphalt at junctions retains its original projection. 13h matched samples at 2_12, -19_2, -8_-24 and -4_14. One lazy shared 128² RGBA texture (~85 KiB including mipmaps), same geometry. On 6_8 and neighbours, track-dust.mjs measured six dirt and four asphalt meshes, 9,408 indices using 37,632 → 18,816 bytes. The index saving depends on loaded tiles. Large meshes retain 32-bit indices.
- Via Regione Siciliana -14_6. Across 8,885 samples on three roads, terrain penetrations dropped from 540 to zero. The peak crossfall over four metres fell from 2.50 to 0.40 m on the main stretch. One branch increased by 8 mm. 535 grid heights changed, up to 7.1 m on the bank, building footprint shift ≤2 cm. Run python3 tools/ground_regione.py.
- 1_-3 and 3_-2. Removed 37 erroneous tree detections on concrete and rock. A strip of water still shows inside the outer wall of 3_-2 beyond the quay bake extent.

### Diga Foranea extension
- [Esri imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/101002/140814) and the retaining lines in 2_-3, 2_-2, 3_-2. Continue the deck from the x=1300 limit of the old commercial-port bake. Preserve the original sea mask, road polygons, fences and collision edges. Grade now 1.6 m. Survey the outer service road with breakwater.mjs. Previously 2,393 of 2,585 ground samples were at or below sea level despite being classified as land. Now zero. All 929 open-water samples still clear.
- A 5 m height-only trial left jagged shoulders. The adopted version shares the quay materials, with concrete 35 mm below asphalt and skirts only on the exposed sides. Remove soil below the deck on the detailed render grid and reveal the deck before switching grids. Verified both faces, tip, vertical view, road views and high → low → high streaming on 3_-2. Terrain worker matched fallback for 24 tiles and 108,024 vertices before the streaming order change. Rechecked actual near and coarse swaps on app.d2d9302c24.
- The lighthouse landmark is at the landward end of the extension. The outer tip remains an open platform. Existing 19 quay tiles plus a twentieth at 3_-2, 54 → 56 batches across the set, 48,056 → 48,097 triangles, 3,155,040 → 3,157,686 geometry bytes. No extra texture. The offshore terrain fallback at long distances is still approximate.

### Via Ciraulo and Via Giuseppe Pitrè
- -9_11, 73 m around (-4065,5805). Reused the constrained Baida grade solver on Via Ciraulo, Via Papa Giovanni XXIII and the connecting lane. Lifted or lowered 99 existing nodes by ≤1 m, no boundary movement, maximum building footprint change 7.1 cm. Across 3,238 samples at offsets 0, ±1, ±2 m, 67 terrain penetrations before, zero after, every probe on asphalt. At ±3 m, some probes fall outside the paved width. Across all 4,534 samples 83 intrusions became zero and 771 misses became 770. Check with tools/ground_ciraulo.py and tools/check-terrain-over-road.mjs --tile -9_11 --names 'Ciraulo|Papa Giovanni XXIII|^$' --kinds . --step .5 --offset 0,-1,1,-2,2,-3,3 --cover 0 --circle -4065,5805,73 --root BUILD. Verified on app.241d835dc9 and the preceding app.d2d9302c24. No runtime geometry added.
- -8_1, Via Giuseppe Pitrè and Altarello. Crossing cleanup erased most of the tile's road polygons. Restored the geometry and guarded tools/road_cross.py. All 3,528 probes hit asphalt, previously none. Only this tile lost over 5% in the 279-tile comparison. +2,982 packed bytes. Day and night views verified.

### Road edges and grades outside the centre
- SS Palermo–Sciacca (-5_6), inferred parking now tests for continuing asphalt beyond the 9 m search range. Packed build parking-kerb finds 14 parked vehicle centres in the carriageway before and zero after, with 17 nearby outside it in both. Explicit bay geometry unchanged. Natural drives found no pedestrian overlaps. Forced late parking on Via Belmonte Chiavelli, Via Barcarello and Corso dei Mille cleared 7/7, 8/8 and 4/4 cases. The last forced test now checks a fixed location behind spawn because fewer cars overlap pedestrian cells near the drive endpoint.
- Via San Martino (-12_2) recovered 45.8 m through the eastern hairpin. Streetlamp light pools follow the road grade, tested at 8%, 15% and 24%. Flat matrices and colours matched. Forced full lamp batch refresh up to 0.052 ms extra on this desktop, no extra triangles or per-frame uploads. Steep banks can still clip the edge.
- Via Conte Federico (8_7) corrected the verge and asphalt beside a retaining wall. 2,770 to 2,837 of 2,837 samples within 1 m of the centreline on asphalt. Street still narrows by the walls.

### Farm track margins
- The same agricultural aerial reference above shows darker vegetation between the tyre paths. The shared track painter now varies the strip along the road and breaks up the two margins independently. No extra triangles, texture storage, uniforms or work each frame. Local packed comparison at 13:00, -3_-15, -14_-12, 2_12, -19_2 and 4_12. Other planting and paper changes are visible too. Checked 9,408 indices in 18,816 bytes with zero misaligned UV pairs, six earth meshes and four paved on two maps.
- Full city review on app.d2d9302c24 passed 185 checks. This build includes the breakwater and predates the subsequent road, planting, lighting and margin work. The street survey spans builds, including static viewpoints that cannot be driven. Passing its capture checks does not guarantee visual quality.

### Woodland and wind-blown paper
- A shared tile-local planting mask keeps distant crowns, near trunks and props clear of mapped ground tracks. 800 far placements inside the clearance before and zero after on the 1,122-tile scan. On -19_-11, -17_-15 and 4_12 a browser check found 20 near/far overlaps before and zero after. The new index costs memory while loaded. It does no per-frame searching. Footpaths and elevated routes are excluded.
- Bare hillside debris follows the rendered triangle rather than the bilinear terrain height, with four corner elevations cached per moving card. Median paper corner gaps on -8_-22 and 4_12 fell from 21.7 and 22.7 cm to 2.1 and 2.2 cm. Ground queries in a synthetic 7,560-frame test fell from 1,186,935 to 493,195. Rotation added about 0.0025 ms per frame in that test. Does not fit elevated road surfaces.
- Nine rolled-back static views were recaptured with a post-load vehicle hold in the benchmark only. Same bundle, hour and weather, 0–0.1 m drift. The 978-view mixed-build survey covers 964 road tiles. Zero automatic flags. Known exceptions include submerged pier spawns in Mondello (-6_-20), possible shoreline terrain protrusions around 2_-7 and faint or missing pedestrian paths on hillsides.

### Mac WebKit retest, 13:00
- Local app.1ad1758d05 compared with the earlier grifone build on the same Mac, 22 s each, 844×390 at 2×, camera 0. One sample per route per build. No errors or frames over 50 ms in either pass. Bellolampo reversed once again. The 99th percentiles match. Counts above 25 ms rose from seven to twelve in aggregate. This does not establish a performance improvement on the phone.

| Route | Metres | FPS before → after | p99 ms both | Max ms before → after | >25 ms before → after |
|---|---:|---:|---:|---:|---:|
| Via Maqueda | 254 | 60 → 59.95 | 20 | 35 → 39 | 1 → 4 |
| Foro toward port | 295 | 60 → 60 | 20 | 30 → 35 | 2 → 4 |
| Foro low flight | 835 | 60.02 → 60.02 | 21 | 31 → 33 | 3 → 4 |
| Bellolampo | 184 | 60 → 60 | 19 | 27 → 22 | 1 → 0 |

### Mondello outer berths and survey coverage
- [Satellite reference](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/100925/140776) and the mapped pier lines in -6_-20 and -6_-21. Extended the missing floating arm and its return with ten illustrative moored boats. Fresh local app.15a667e019 checked from above and near the water. This is scenery, so teleporting a vehicle onto the water here can still submerge it. In the flat seabed test the harbour has 147 boats and 5,363 triangles (previously 137 and 5,001), two draws, one shared 256² sheet, with hull separation, clearance, outer deck locations and repeatability checked.
- Final mixed-build gallery 1,073 captures from 1,059 of 1,066 tiles containing mapped roads. No further drive or stationary samples inside the survey limits. Seven edge tiles have no qualifying route. The last 95 daytime and night routes ran on app.1ad1758d05. Viale Venere covered only 11 m twice on the 2.8 s run but continued to 31 m at 4.8 s with no reversals. Used the longer capture. All views load at 390 and 1200 px. Automatic flags apply only to the spatial and motion tests, not all art, lighting, surfaces or geometry.

### Arenella mole and jetty
- [Aerial shoreline](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/17/50490/70404) and the adjoining [outer section](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/17/50491/70404). Matched water-level, reverse, aerial, landward and outer-end views on 1_-7 and 2_-7. Kept the mapped pier outlines and existing gameplay heights. Render the inner apron beneath the paving and lower only the detailed terrain grid in the affected area.
- Local app.15a667e019 → app.d7a1576b3d. On 1,187 samples 35 cm beyond mapped edges, 319 terrain points above water fell to zero. On 16,814 dry samples no remaining points with both a missing solid deck and low terrain. This probes the deck and terrain only, not other layers of paving. Two tiles together went from 324 to 353 deck triangles in the same six quay draws. No new materials or textures.
- tools/bench/arenella.mjs observes the detailed → coarse → detailed transition on the outer tile. Move 810 m away to clear the 450 m full radius plus 120 m hysteresis. Coarse terrain stays in place while the pier batch is absent.

### Mapped footpaths on the outer hills

- The [aerial at the hillside crossing](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/100938/140734) shows a single pale walked strip. Share one worn channel of the farm track texture. Clip to both cell boundaries and the triangulation diagonal before the terrain goes to the GPU. Near and far tree placement now share the trail selection.
- The source inventory found 255 eligible paths across 106 unpaved tiles. The generated surface totals 65,759 triangles and 66,270 vertices over the map. The largest tile has 2,596 additional triangles. Twenty-nine tiles have no mapped tracks to batch with. No additional texture. Paved, sandy, wet and structured tiles are excluded, along with ways approaching buildings, tunnel cuts, bridges and tunnels. These are visual paths only. The car in the comparisons is a fixed camera reference.
- tools/tests/hill-paths.mjs checks the centroids of the generated triangles against synthetic irregular heights. They clear the surface by 28 mm before GPU quantisation. The first 89-tile pass emitted 117,448 vertices, reduced to 56,960 by reusing split vertices before including the extra 17 tiles with isolated buildings. The full planting test checked 1,122 tiles.
- Compared local app.d7a1576b3d and app.8e1703772c from identical locations at 13:00 and 22:00 on -17_-17, -19_-16, -8_-22 and -10_-23. Packed Chrome track-dust checks found one additional earth mesh in the first hillside scene and two in the second. At the unchanged road control there were 3,238 vertices, six earth meshes and four paved. Four aligned bytes per up normal reduced the normal buffer from 38,856 to 12,952 bytes. Both surfaces kept their original texture coordinates.
- Mac WebKit, 1688×780, 10 s per held view at 13:00. With gpucost.mjs drive --spots hillTrail,cliffTrail --cam 0 --time 13 --secs 10 the hillside averaged 60.01 → 60.02 FPS, 285 → 286 draws and 462,604 → 462,988 triangles. The cliff averaged 60 → 60 FPS, 137 → 138 draws and 280,472 → 280,571 triangles. All four runs measured 17 ms median and 19 ms p99, zero frames over 25 or 50 ms and no errors. The longest cliff frame rose from 21 to 24 ms. One run per pose cannot establish phone timing or a speedup.

### Terrain worker memory and transfer

The two street passes consume the wall-density grid after terrain generation. Distance maps are only read during terrain construction and by the independent diagnostic comparison. The normal worker now keeps the two seed grids, two paving distance fields, road field and summed area table in a per-worker workspace, up to 257,022 bytes retained per active terrain worker on 500 m tiles. Freshly allocated density and geometry buffers still transfer to the main thread. Where a field is absent, the corresponding mask starts as a byte array, except when slopes are being clipped or diagnostic floats are requested. Float normals and all shader inputs are unchanged.

- Compared local app.8e1703772c with app.389eb59763. Replaying 87 recorded jobs against both source versions gave byte-identical positions, normals, colours, UVs, indices, masks, partition data and wall density. The 31 harbour, 20 centre and 36 hillside jobs returned 42,702,749 → 30,889,689 transferable bytes combined (−27.7%). These are buffer ownership transfers inside the browser, not download sizes or GPU memory. The new terrain-fields check replays both field modes and detaches the returned buffers after each job.
- The independent terrcheck run at Quattro Canti matched 24 completed grids and 106,099 vertices. The four tunnel comparisons retained identical ordered triangle attributes and street masks. Terrain partitions passed on 431,200 triangles.
- Eight fresh Chrome mobile-layout contexts at 1688×780 on localhost, cache disabled, timed to the first frame with the game world available and the overlay gone. ABBA then BAAB. Old 4757, 4790, 4998, 4791 ms. New 4923, 4773, 4841, 4790 ms. Median 4790 → 4815 ms. No clear improvement in launch time. Kept for the measurable reduction in allocation and returned payload, with the retained workspace cost above.

### Via Giafar billboard streaming
- Kept the 13 approved designs and 512 × 3328 atlas. The street generator checks its deadline after each poster. Interleaved jobs share progress and the warm shader uses a 1 px placeholder.
- Local desktop Chrome, two cold launches per build at (6744, 3528), clear 13:00. The longest frame span from observed text to canvas restore fell from 5.0/4.8 ms to 2.6/2.8 ms across three painting frames. 199 text calls and one full upload per run. This measures CPU submission only. Texture storage and asynchronous GPU cost remain.
- Run tools/bench/billboard-stream.mjs with a debug build via tools/release/withbrowser.sh node. The signage detail fixture also compares all 6,815,744 RGBA bytes before upload and after disposal/repaint and exercises cancelled generation.
- Both directions at Via Giafar checked in the Cartelloni gallery. Based on the [Viale Regione 6 × 3 format](https://app.spotmap.it/affissione/85501/viale-regione-siciliana/6-x-3/600-x-300/palermo/sicilia) and project survey su07/su09/nw30. The support detailing is interpretive. Six joined zinc sheets, horizontal rails, uprights and exposed concrete feet replace the blank reverse. Shared buffer 8,460 → 18,988 bytes, 90 → 202 triangles per instance, same material, batching and collision centres. Signage shader fixture and 390/1200 gallery checks passed.

### Outlying residential blocks, water, sky and Magione
- [Uditore reference](https://pic.trovacasa.it/image/1900577098/m-c.jpg) and Via Nino Geraci matched cameras. Pale balcony plinths wrap the ends, panel seams carry around corners. 134,074 → 129,130 detail triangles in three loaded tiles with 95 meshes. Parapet, mip and villa tests passed. A forced view at 5_15 still intersects a balcony and needs camera review.
- The packed cloud flag reduced transfers by 10%. Sea wake updates use one buffer upload instead of three. Swimming 4,104 → 1,440 bytes, full vehicle wake 4,104 → 4,032. The eight weather and two water fixture comparisons were identical.
- Magione's supplied gold nib appears as a nearby minimap marker only with at least 15 seated writers. Checked crowd rollback, daylight, distance, map views and the 932 × 430 touch layout. All four packed street poses showed 20 writers, 54 stationery triangles and no recurring position writes. The tiny mark at phone scale reads mainly by colour.

### Via Don Pino Puglisi high chase correction
- A real driving replay confirmed the 5_15 clip. At 23 m, lens-to-wall segment distance rose from 1.30 to 3.27 m. The high chase view eases sideways along high near-parallel walls, checks the shifted sightline, and keeps the car and original spring unchanged. The side check uses footprint heights, so a tall plain wall can get the same allowance as a balcony.
- Desktop Chrome, tools/bench/chase-wall.mjs. Fixed pose high/close/high perpendicular distances 1.02/1.30/1.02 → 3.00/1.29/3.00 m. Near plane unchanged at 1.5 m. Median high camera-only time per update across nine 1,000-update batches was 1.3 → 1.8 µs. Wall ends and reversed winding checks passed. Tascia and bus camera fixtures each passed four modes. BalconiEst comparisons checked at 390 and 1200 px.

### Catalogue refresh
- Re-rendered 107 fitted models and checked every reported triangle count against the live registry. The billboard inspector drains the same generator as the game. All 19 models with six projected slots now include buffer ownership in the searchable index, including bin_big and its two distinct meshes.
- 1,255 index rows across props, building layers, source images, build variants and candidate modules. 549 packaged images, 33.51 MiB on disk including fallbacks. Gallery image decoding and index search passed at 390 and 1200 px.

### Square terrace parasols
- [Via Maqueda terrace photos](https://palermo.repubblica.it/cronaca/2024/07/22/news/palermo_via_maqueda_dehors_nuove_regole-423408246/) informed the hanging canvas profile. A continuous mast and open underside replace two stacked caps. The main café scale retains over 1.85 m under the low hem. Existing street colours and beach parasols are unchanged.
- Same shared material and batch. 51 → 46 triangles, 3,281 → 3,076 packed bytes. Fitted views in Dehors. The census verifies four high corners, centre peak, clearance, UVs and budget.

### Fleet face audit
- Of the 107 base models, four parked car bodies had collapsed faces where wheel arch returns meet the belt and odd tyre fans close. Replaced the last quad with a triangle at those two construction sites. Kept the paired reverse faces that shade both sides of the overhead traffic signal hoods.
- Against the preceding emitters, 328 collapsed triangles removed across 30 affected geometry builds. Every attribute of the other 248,970 vertices matched in order. Independent wheel motion checks passed 39 moving models. The 60 street body checks peaked at 2,932 triangles. Across 42 parked frames the compact versus uncompressed pixel difference peaked at one channel step.
- Nearest parked Panda 2,834, Punto 2,706, Smart 2,866, van 2,758. Their five further triangle counts stayed the same. All 107 catalogue cards were rechecked against the registry after refreshing these four renders.

### Morning route validation

Local app.8a01bf764b, Mac WebKit, 1688 × 780. One 22-second run per route at 13:00. These desktop timings do not predict iPhone FPS.

| Route | FPS | p99 ms | Max ms | Frames over 25 ms |
|---|---:|---:|---:|---:|
| Foro Italico, driving | 60 | 20 | 31 | 3 |
| Foro Italico, flying | 59.98 | 21 | 36 | 4 |
| Brancaccio | 60 | 19 | 31 | 1 |
| San Filippo Neri | 60 | 20 | 26 | 1 |

The 5,280 measured frames had nine intervals over 25 ms and none over 50 ms. No page errors. Reproduce with `node tools/perf/gpucost.mjs drive --root BUILD --spots foroBack,foroFlight,brancaccio,zen --cam 0 --time 13 --secs 22`.

The city suite passed 195 checks with app.f6831ecee9 and source fixtures during development. The subsequent high chase, canopy and arch work was checked separately. On app.8a01bf764b the packed chase-wall, billboard-stream, traffic-uploads and cabin-cameras checks passed, as did the updated geometry census, street body, wheel motion, vehicle surface, projected LOD and detail tests. No physical handset results for this revision.

### Building atlas scheduling and visual audit
- `tools/release/withbrowser.sh node tools/bench/building-sheet.mjs OUTPUT_DIR` renders all 301 layers, checks fresh versus reused page canvases pixel by pixel, and writes a searchable full-size gallery, opacity data and the observed list of text/clip layers. Reviewed all four contact sheets. Lettering is reversed in source for the wall UV direction. This does not establish which layers appear on the map.
- Schedule those 108 page layers alongside worker painting. Runtime text and clip detection is retained for new or changed layers. The plan tests check disjoint writes, reordered registries and eight-layer limits. Chrome worker mode submitted 193 layers in 46 tasks versus 301 in 38. No duplicate painting in the packed two-worker runs. Transfer size 91,924,812 → 67,458,132 bytes. The page fallback remains available.
- Atlasworker matched the original hashes on Chrome GPU, software canvas and desktop WebKit for all nine levels. WebKit still chooses page-only painting on this machine. Rejected a noise-grid self-copy because WebKit regressed and one GPU-worker layer differed. Direct alpha bytes also failed exact reproduction.
- `tools/bench/atlas-launch.mjs`, two ABBA cycles, 844 × 390 at 2×, Chrome, fresh profile each run. Median overlay removal 4,370 ms (8a01bf764b) → 4,429 ms (d36b5a130e). No demonstrated loading speedup. The scheduling change removes 26.6% of worker transfer bytes without reducing the final GPU allocation.

### Piazza Croce dei Vespri and impact debris

- [Piazza view](https://upload.wikimedia.org/wikipedia/commons/5/5d/Piazza_Croce_dei_Vespri_Palazzo_Valguarnera_Gangi_Palermo.jpg) and [Palazzo Valguarnera-Gangi](https://en.advisor.travel/poi/Palazzo-Valguarnera-Gangi-10778) informed the alternating window crowns and projecting iron balconies. The door furniture is an interpretation. Four bare balconies in existing batches cost 80 detail triangles. The centre bay remains open. No new material or atlas layer.
- Matched 13:00 mobile-sized Chrome views across Piazza Croce dei Vespri, along the wall and at the portal. Packed d36b5a130e → 9b140126bf. The initial capture caught a front facing a square classified as a back. Explicit designs now work there without enabling generic balconies. Only three of 301 PNGs changed. Atlas worker checks in Chrome and WebKit matched the reference painter, mip and parapet checks passed. Tested the catalogue filters, decoding and all three pairs at 390 and 1200 CSS pixels.
- Fence detail smoke test across 13 tiles (ade5272c). For a single wall hit, 2,280 → 124 debris triangles, 24,960 → 1,088 matrix bytes in motion. After expiry, two draws → zero. Full pool still supports 390 pieces. These are isolated workload counts.

### Zisa courtyard near Via Cipressi

Across 1,122 tiles, one ruin-style shell qualified (w279328620.7, tile -4_0). Three sides shared walls with neighbours. Its only exposed edge drew ordinary plaster because the courtyard faced away from the street. Use the existing ruin_wall slot for irregular stonework, with [Palermo tufo at Fossa della Garofala](https://www.ioamolasicilia.com/wp-content/uploads/2022/03/IMG_20211002_105938-01.jpg) as a material reference, not a survey of this building. Omit full-height false windows on this 2.03 m shell.

Packed 9b140126bf → be96c6ae5c, 13:00, 844 × 390 at 2×. Camera (-1643.74, ground + 1.6, 242.26) towards (-1645.55, ground + 1.1, 237.60), plus an elevated check from (-1641, ground + 15, 248). No extra layers or geometry. Compared with the atlas before the Gangi pass, 297 of 301 PNGs stayed byte-identical. All mip levels passed, Chrome and WebKit painter checks passed.

### Packed WebKit route check · be96c6ae5c

Desktop Apple GPU, 13:00, camera 0, 22 seconds each. Local WebKit, no phone inference. The 12-second trial stopped before the markers and is excluded.

| Build | Route | FPS | p50 / p99 / max ms | >25 / >50 ms | Errors |
|---|---|---:|---|---|---:|
| 8a01bf764b | foroFlight | 59.98 | 17 / 21 / 36 | 4 / 0 | 0 |
| 8a01bf764b | brancaccio | 60 | 17 / 19 / 31 | 1 / 0 | 0 |
| 8a01bf764b | zen | 60 | 17 / 20 / 26 | 1 / 0 | 0 |
| be96c6ae5c | foroFlight | 60.02 | 17 / 21 / 32 | 4 / 0 | 0 |
| be96c6ae5c | brancaccio | 60 | 17 / 20 / 37 | 3 / 0 | 0 |
| be96c6ae5c | zen | 60.01 | 17 / 20 / 26 | 2 / 0 | 0 |

### Distant grove uploads and visibility

- A portrait needs one root, two dimensions, three linear tint channels and a slot. Keeping all floats at full precision takes 33 bytes per instance instead of 77. The quad costs 128 vertex bytes per stand in both versions. First-draw WebGL ARRAY_BUFFER measurements in tools/tests/far-vegetation.mjs for -5_-11, -7_-18 and -2_-12 totalled 73,149 → 31,569 bytes for 945 trees. Seven PNGs identical (three tile views, nine-species row under two light levels, overhead and half fade). The renderer still submits one draw per stand.
- tools/tests/planting-mask.mjs --all checked 199,109 roots in 1,069 nonempty stands across 1,122 tiles with flat test terrain. Both culling volumes enclose all camera-facing orientations. Five tree transition stops had zero missing or duplicated cells. The packed distant-groves probe at (-2220,-5260) compares identical frames with and without portraits in four directions at 13:00 and 22:00. Counts depend on streaming, so the check requires a visible contribution in every direction.
- Desktop WebKit, 1688 × 780, 13:00, cam 0, 22 seconds per route. One run each. The new geometry uses Three's regular instanced path instead of the lean renderer's cached matrix path. No clear change to cadence, no evidence of an iPhone FPS increase. Rerun before drawing conclusions about individual spikes.

| Build | Route | FPS | p50 / p99 / max ms | >25 / >50 ms | Render ms | Calls | Triangles |
|---|---|---:|---|---|---:|---:|---:|
| be96c6ae5c | Maqueda | 60 | 17 / 20 / 35 | 3 / 0 | 2.57 | 272 | 522336 |
| b4570007ce | Maqueda | 60 | 17 / 20 / 30 | 5 / 0 | 2.54 | 271 | 529447 |
| be96c6ae5c | Foro flight | 60.01 | 17 / 21 / 29 | 3 / 0 | 3.73 | 522 | 905530 |
| b4570007ce | Foro flight | 60.02 | 17 / 20 / 32 | 3 / 0 | 3.59 | 519 | 901312 |

### Brancaccio · Via Emiro Giafar overpass

The [Brancaccio aerial](https://www.dieci.media/2024/03/palermo-lavori-svincolo-brancaccio/) is regional context. Widths come from the actual game structures. Decks are absent from the terrain asphalt mask. Insert bridge polylines at half deck width plus 0.6 m in the existing cached planting grid. Leave tunnels and paving-only checks untouched. No per-frame queries added.

- Source survey across 1,122 tiles, 179 with 147 distinct bridges. 37 distant roots inside eight deck footprints and five additional roots within the margin. 199,109 → 199,067 roots across 1,069 populated tiles. No intrusions on the updated independent segment check in tools/tests/planting-mask.mjs --all. This checks roots, not every branch.
- Packed b4570007ce → 7d4098174d, b41711975 at 13:00. Nine approach poses with ordinary trees followed by nine with the distant layer deliberately held on, to isolate streaming overlap. Four distant intrusions → zero, 143 → 139 distant trees. Near intrusions remained zero. Added tools/tests/giafar-deck.mjs to the city suite. Checked the comparison gallery at 390 and 1200 px.
- Separate planting-street and far-vegetation fixtures passed. The former checked 352 far and 449 near trees for pitch overlap as well as the Foro crossing and median palm.

### Roadside furniture across distances

[Palermo household refuse](https://www.repstatic.it/content/localirep/img/rep-palermo/2026/01/08/082202555-e27c9457-9ef5-472e-b1ff-690a5d14bd26.jpg) and [ZEN 2](https://www.repstatic.it/content/localirep/img/rep-palermo/2021/03/05/175939066-2381e5d0-1c82-4f1a-9948-287118ac45f5.jpg) informed the separation of identifiable large objects from small bags and rubble. In the original five large piles a shared distant wedge erased the refrigerator, mattress, sofa, raised lids and scorch marks. The smaller piles changed positions, colours and footprint. Reuse settled bounds during model construction, with no new render materials, runtime work per frame or change to collisions. Distant bags are folded faces, intentionally simplified at 110 to 160 m.

- `tools/release/withbrowser.sh node tools/bench/furniture-tiers.mjs OUTPUT_DIR` renders the loaded atlas on all 74 finished variants. For each of the 22 with multiple geometries, compare 64 × 64 binary silhouettes at eight compass directions plus two oblique angles, holding the near camera framing. Gallery enlarges each model. Site-specific supermarket sign faces are separate.
- Baseline c46fe350 and current source, same harness. 66 sheets unchanged. On the eight revised designs, 80 comparisons per switch. Mean close-to-mid intersection over union 75.8% → 79.1%, mid-to-far 47.7% → 77.7%. Worst mid-to-far 11.4% → 38.9% (remaining weakness on low stones). These ratios only measure coverage, not colour or texture quality. One copy of each totals 4,960 → 4,958 close triangles, 2,076 → 2,008 mid, 300 → 272 far. All levels at or below the previous individual counts.
- Packed f86ce62430. Five Via Rampolla clusters kept matching transforms across tiers. Searchable catalogue, comparison buttons and asset inventory tested at 390 and 1200 CSS px. Desktop WebKit 13:00, camera 0, 22 seconds per route. No mobile timing inference.

| Route | FPS | p50 / p99 / max ms | >25 / >50 ms | Render ms | Calls | Triangles |
|---|---:|---|---|---:|---:|---:|
| Maqueda | 60 | 17 / 20 / 29 | 3 / 0 | 2.54 | 275 | 533084 |
| Foro flight | 60.01 | 17 / 21 / 34 | 5 / 0 | 3.53 | 517 | 898597 |
| ZEN | 60 | 17 / 20 / 35 | 2 / 0 | 2.75 | 293 | 540698 |

Packed prop visibility passed 364 transitions on Foro Italico and 592 on Viale, including the tile boundary. Standalone discarded furniture budgets and footprints passed.

### Lighting page re-entry

- Local packed f86ce62430 → 0d27e41b2a, Chrome WebGL2, 844 × 390 at 2×. tools/bench/lighting-reentry.mjs uses x = 430, 570, 430, 570, 430, 570, 900, 430 at z = 100. Shader origins stayed identical. Seven 576² RGBA8 uploads became three, avoiding 5,308,416 bytes of texture uploads. These are GPU transfers. Resource timing varied with the browser cache.
- Keep at most one prior page in the 220 m overlap for up to 20 seconds between updates. This costs an extra 1,327,104 GPU bytes plus any retained decoded browser image. The WebGL probe saw one texture at spawn, two at the boundary, one again after exiting. Delayed loads, retries, corners, expiry and teleport disposal passed in tools/tests/sky-stream.mjs. All 302 page names and 426,548 browser-decoded pixels across the five separate surface and sprite pairs passed texture-delivery.
- Desktop WebKit 22 s at 13:00, camera 0. Maqueda 60 FPS, p50/p99/max 17/20/30 ms, one frame above 25 ms, render 2.44 ms, 271 calls and 522,998 triangles. Foro flight 60.05 FPS, 17/21/32 ms, five above 25 ms, render 3.60 ms, 515 calls and 894,901 triangles. Neither had frames over 50 ms. No device FPS claim.

### Driver layers, local 308337a172
All 200 decoded layers and 60 composed looks matched source hashes in Chrome, including the PNG fallback portrait after an unavailable hashed page. 18 pages total 97,126 bytes vs 539,512 original image bytes. Originals stay deployed for compatibility. Default portrait image bytes 8,080 → 5,848 across six → two images, manifest +2,196 bytes before HTTP compression. No timing claim. Retained sparse arrays 1,223,768 bytes. Packaged art and garage friends passed.

### Release candidate foliage retouch
Production-mode builds 2f5b9571e2 → b6c1bf90ca. Five matched camera views around Foro Italico (1092, -163) and two model sheets. Crown lighting now interpolates across shared corners, and the existing 256² red channel contains clustered leaf impressions. No additional textures or shader samples. 22 tree variants passed tree-lod before and after, same 466 triangles in the far budget sum and 2152.86 surface area, no reported gaps. Citrus and oleander geometry and area matched. Far vegetation day and night and packaged art passed. Both builds passed tools/release/smoke.mjs. Final driven distances 127 / 80 / 63 m (centre / phone viewport / coast). Chrome phone emulation does not measure actual phone performance.

### Structural vegetation pass, 56a20f21 → local app.39cd795188
- Separate main limb sectors and unequal reach, steeper taper, umbrella pine shelves, cypress spires, palm frond tiers, and a new forked citrus trunk. Crossed leaf masks share the existing atlas and replace exposed geometric centres on scrub, orange, oleander, jacaranda and the second oak. Street planting uses a coordinate-based warm/cool variation.
- Re-rendered both candidates using tools/tests/tree-lod.mjs including the formerly skipped far palms. 22 variants × three tiers × four angles. No reported trunk gaps. One of each model totals 9164/4269/1446 → 8908/3993/1326 triangles. No individual tier exceeds its previous count. These are model statistics, not a scene benchmark. Citrus and oleander area checks, packaged art and far vegetation tests passed.
- Matched 11 daytime cameras on Foro Italico and checked the packed transition test at five positions including (1092,-163) and (932,-344). No missing or duplicated trees. Trees and camera placement are deterministic in the captures, traffic and wind can differ.
- Mac WebKit, 1688 × 780, tools/perf/gpucost.mjs drive --spots foroBack,foroFlight --time 13 --secs 22. Single runs. Driving 60.26 → 60.24 FPS, p99 20 → 21 ms, max 38 → 37 ms. Low flight 60.05 → 60.15 FPS, p99 21 → 21 ms, max 36 → 33 ms. Both routes 3 → 5 frames above 25 ms, none above 50 ms. No measured FPS improvement or physical phone validation.

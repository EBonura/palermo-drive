# Palermo Drive visual coverage

Run from the checkout with build dependencies installed.

```sh
tools/release/withbrowser.sh node tools/perf/visual-inventory.mjs > /tmp/palermo-inventory.json
```

The report enumerates every registered street model with its triangle counts, the building layer names, leaf UV bounds, source images and candidate procedural painters. It reads the real registries before loading a map. The painter scan is a discovery aid. It includes support code and cannot find every custom geometry builder. Follow each family into its placement, rendering, shader and distant representations. Do not count a file as improved just because it appeared in the report.

## Current ledger

| Family | Evidence | Remaining work |
|---|---|---|
| Street trees | 22 registered tree and shrub variants, 61 geometry levels. Test for invalid geometry, UV clipping and opaque/cutout material selection. | Check distant tile stand-ins, mixed stands, overpasses and night views. |
| Building atlas | 300 named layers. 37 changed in the storefront pass and 91 in the following balcony pass, with some overlap. All 8 mip levels matched the reference calculation. | Review roof tiles, industrial, coastal, religious, landmark and residential variants individually. |
| Street furniture | 74 of 107 registered variants use the shared furniture finish. | Inspect finish scale and wear on each family, including low-detail switches. |
| Ballarò, Capo and Vucciria | All five stall bodies, four striped awnings, tarp and crate pile share the existing furniture map. Frame and goods position, tint and UV streams match the intact models. Vucciria fruit and canopy captures at (322.7,-336.7) and (320.6,-355.5). Checked 78 routes and stall clearance. | Fish, cured meat, cheese and signs now use the 64px strip of the shared atlas. Verify moving shots, shadows and closing time on a phone. |
| Other registered props | 11 remaining after excluding furniture and trees. Includes 6 parked vehicles with screen-size LOD. | Inspect both signals, billboard, weeds and parked scooter. |
| Source images | 542 files at census, including 302 sky pages, 203 pedestrian images and 31 UI files. | Trace live use, distinguish source art and material data, preserve readability and attribution. |
| Procedural artwork | 75 candidate source modules at census. | Audit roads and markings, signage, walls, bridges, water, weather, terrain, vegetation, stadium, jobs, event spaces, people, vehicles and interiors, effects and UI. |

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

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
| Street furniture | 37 of 107 street models use the shared furniture finish. | Inspect finish scale and wear on each family, including low-detail switches. |
| Ballarò, Capo and Vucciria | All five stall bodies, four striped awnings, tarp and crate pile share the existing furniture map. Frame and goods position, tint and UV streams match the intact models. Vucciria fruit and canopy captures at (322.7,-336.7) and (320.6,-355.5). Checked 78 routes and stall clearance. | Fish and meat still need dedicated illustrations. Check moving and distant views and dusk transitions on device. |
| Other registered props | 48 remaining after excluding furniture and trees. Includes 6 parked vehicles with screen-size LOD. | Inspect refuse, rubble and abandoned items, signals, signs, posts, hedge, weeds, kiosk and parked scooter. |
| Source images | 542 files at census, including 302 sky pages, 203 pedestrian images and 31 UI files. | Trace live use, distinguish source art and material data, preserve readability and attribution. |
| Procedural artwork | 74 candidate source modules at census. | Audit roads and markings, signage, walls, bridges, water, weather, terrain, vegetation, stadium, jobs, event spaces, people, vehicles and interiors, effects and UI. |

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

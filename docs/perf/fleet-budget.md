# Palermo Drive mobile scene budget

Working targets for a stylised city. Keep the graphic silhouettes, strong paint colours and pixel-art drivers. Add depth where the shape changes from the chase camera. Bake subpixel seams and grilles into shared textures. No wider art rollout until measured on a phone.

## Reference measurements

Local fleet study on top of b12c3aa7. Desktop Chromium, mobile viewport, 1688 × 780 backing pixels, daytime chase camera, 30 frames at each stationary spawn. Counts are mean renderer submissions including auxiliary passes. Category figures cover the main camera. Batch instances include repeats and may be occluded. These are ground views, including two locations taken from the flight reports.

| Spawn | Total triangles | Total draws | Buildings | Trees | Player | Parked | Moving |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Foro towards port | 957,648 | 450 | 163,363 | 63,147 | 10,955 | 34,472 | 5,579 |
| Quattro Canti | 479,095 | 257 | 150,030 | 1,086 | 10,955 | 3,192 | 1,184 |
| 1092, −163 | 721,400 | 391 | 83,093 | 2,527 | 10,955 | 10,202 | 4,622 |
| 932, −344 | 732,305 | 409 | 100,662 | 6,739 | 10,955 | 28,790 | 4,248 |

Run `tools/release/withbrowser.sh node tools/perf/fleet-budget.mjs dist-stg` on a local release build. Use the same build for separate drive timings with `node tools/perf/gpucost.mjs drive --root dist-stg --spots maqueda,foroBack --cam 0 --time 13 --secs 22`. Separate runs can differ in traffic and streaming.

## Work backwards from the heavy view

Foro submitted 90 parked instances and 13 moving ones. The three vehicle categories cost 51,006 triangles and 41 draws. Everything else used 906,642 triangles and 409 draws. Hold the total approximately flat. Before using the proposed 60,000 and 48 fleet allowance, reclaim at least 9,000 triangles and 7 calls elsewhere in that view or stay at the measured fleet cost. Preserve cheaper views at their own baselines.

Use the same exterior for the same model at the same projected size, regardless of ownership or motion. Keep full dashboard geometry for cockpit and inspection views. Start with the following provisional mix of 141 vehicles. These are averages across models. They are neither hard instance limits nor a requirement to build six meshes per vehicle.

| Apparent size | Instances | Mean triangles per instance | Total |
| --- | ---: | ---: | ---: |
| Large foreground, including player | 5 | 3,600 | 18,000 |
| Nearby | 10 | 1,600 | 16,000 |
| Mid-range | 16 | 625 | 10,000 |
| Small | 30 | 280 | 8,400 |
| Distant | 40 | 130 | 5,200 |
| Skyline | 40 | 60 | 2,400 |
| Total | 141 | | 60,000 |

The mix is a design exercise. The current 3,199-triangle reduced Calessino is a starting point for a foreground exterior. Check its silhouette, wheels and trim next to the 10,953-triangle model before adopting it. Bake small fittings and preserve the outlines. Share meshes and material batches across traffic and parked vehicles. Include hysteresis around screen-size transitions. If many vehicles fill the view, reduce distant detail first. Test side-by-side matching with parked, remote and player examples of the same vehicle. Measure material batches separately, with a first goal of 16 player draws versus 25 today.

Hold Foro buildings around 163k triangles and 112 draws. Trade distant relief for near reveals and balcony silhouettes. Measure other views independently. The remaining geometry still needs a breakdown before assigning the next optimisation.

## Acceptance

Target 60 Hz (16.7 ms). Compare at least three paired runs with the same phone, resolution, route, weather and temperature conditions. Include flight towards Porta Felice, dense multiplayer, day and night, and a cold spawn. Record p95 and p99 frame intervals, frames above 25 ms, draws and GPU time where available. Reject repeatable regressions or visible switching. Triangle counts alone cannot certify performance.

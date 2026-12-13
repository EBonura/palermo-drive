# Mobile rendering and loading pass

Baseline commit `8616f486`. Measurements use headless Chrome at 844 × 390, DPR 3. The CPU profiles use 3× CPU slowdown. This does not model iOS GPU memory limits or Safari.

## Cold downloads and memory

| Resource | Shipped PNG bytes | Lossless WebP bytes |
| --- | ---: | ---: |
| Pedestrians and caller portraits | 986,869 | 556,578 |
| Vegetation | 1,163,263 | 822,998 |
| Combined | 2,150,132 | 1,379,576 |

The production load trace fetched the two hashed WebPs. The PNGs stay available to old clients and source builds, so the deploy directory grows. Sharp's exact mode preserves RGB under fully transparent pixels for filtered texture edges. The regression test checks every decoded channel and compares the browser's packed 16-bit crowd texture with the original full-size canvas result.

The pedestrian sheet is 2014 × 3465 pixels. A 256-row strip limits the canvas and one readback together to 3.93 MiB, down from 53.24 MiB. This excludes the decoded bitmap, packed texture, GPU copies and any readbacks awaiting garbage collection. The largest auxiliary canvas observed across the whole game fell from 6,978,510 to 2,097,152 pixels.

## Driving and scene checks

- The visibility test reuses axis projections and postpones distance calculations until a box is in view. A seeded comparison of one million boxes gave identical visibility decisions, ray ranges and height slopes. In the readable build at Quattro Canti, the projection test consumed 0.45 ms per frame versus 0.76 ms previously. Both runs held 60 fps.
- The bus planner scans the baked route and city coordinates directly, saving 2,144 temporary coordinate pairs per route fragment. On a graph built from the baked routes, four tile extents returned identical plans and stop positions. The largest contained 132 plans and 5,751 stops.
- Desktop and mobile release screens, the garage, and three driving scenes passed. The Magione night test entered the concert twice with 256 people and two global lights. Those checks preceded the final switch to exact transparent RGB. The final production build passed the pixel test and cold-load check.

## Via Maqueda

An initial readable-build profile during other tests showed 52.4 fps before and 46.4 after. To check this, the production builds ran sequentially in reverse pairs using the timing pass of the CPU profiler. Each drove 94–96 metres over eight seconds in clear weather. No page errors occurred on those drives.

| Run | FPS | Main thread ms/frame | 95th percentile frame work in ms |
| --- | ---: | ---: | ---: |
| Shipped | 55.2 | 17.12 | 21.3 |
| Edited | 55.4 | 16.87 | 21.4 |
| Edited | 55.0 | 17.21 | 21.6 |
| Shipped | 52.6 | 18.29 | 23.7 |

The earlier slowdown did not repeat. With two samples per build and visible run-to-run variation, the driving results are inconclusive.

## Limits and reproduction

Both Quattro Canti profiles logged one HTTP 429 response. The harness did not capture its URL. The isolated driving tests disabled multiplayer. The two cold traces each fetched 49 resources, about 7,581 and 6,830 KiB including fonts. The loading-screen marker fired at zero in both traces, so these measurements do not establish a time-to-play improvement. Landmark construction during streaming remains a source of long frames.

Run the following from the project root with the build dependencies installed. Compare the same scene with the same CPU setting and alternate build order on a quiet machine. For CPU function names, build a separate copy with `--minify=false`.

```sh
node tools/build/build.mjs --out=dist
tools/release/withbrowser.sh node tools/bench/sprite-sheets.mjs dist
tools/release/withbrowser.sh node tools/release/smoke.mjs dist
tools/release/withbrowser.sh node tools/bench/magione.mjs 23 dist
tools/release/withbrowser.sh node tools/perf/loadtime.mjs --root dist --cpu 1 --max 60 --out /tmp/pd-load
tools/release/withbrowser.sh node tools/perf/cpuprofile.mjs --root dist --scenes maqueda,qc --secs 8 --cpu 3 --query 'p2p=off&weather=clear' --out /tmp/pd-drive
```

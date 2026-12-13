# Mobile rendering measurements

Compared with production 0.5.500 (e929871e). The renderer rejects boxes outside the camera side planes before testing for occlusion. Hills and far buildings publish one range per active tile whenever the streamer rewrites their index. Long walls keep separate vertex ranges so breaking a wall can still move its vertices independently. Repeated props share exactly equal vertices.

## Local results

Headless Chrome on Metal, 844 × 390 CSS pixels, DPR 3, 1688 × 780 drawing buffer, 6× CPU slowdown, clear weather at 13:00, multiplayer disabled. Two browsers ran concurrently. The production and candidate builds swapped browsers on the second drive. A phone GPU and mobile thermal behaviour are outside this test.

| 26-second city drive | Production | Candidate |
| --- | ---: | ---: |
| First run frames | 939 | 1060 |
| Second run frames | 1000 | 1043 |
| Overall frames per second | 37.3 | 40.4 |
| Median render time, first run | 13.3 ms | 11.2 ms |
| Median render time, second run | 13.0 ms | 11.3 ms |
| 95th percentile frame interval, first run | 39.7 ms | 33.5 ms |
| 95th percentile frame interval, second run | 35.9 ms | 37.9 ms |

One fixed-view pair per scene measured 45.0 to 48.2 FPS at Quattro Canti, 37.3 to 40.7 at Mondello and 49.8 to 50.7 at Piazza Zisa. Traffic and streaming vary between runs.

The visibility check found no falsely hidden objects at eight positions each in Quattro Canti and Mondello. Comparing eight directions per scene with and without the new partial draws at the three fixed views found 36 changed pixels total, none differing by more than 8 levels on any RGB channel.

## Reproduction

Use separate build directories and the same query on both sides. Swap the two roots for the second drive. The drive benchmark now honours --rootb, which previously applied only to the fixed-view comparison.

```sh
node tools/bench/tile-runs.mjs
query='p2p=off&time=13&weather=clear'
tools/release/withbrowser.sh node tools/build/enginebench.mjs drive --root "$BASE" --rootb "$CANDIDATE" --qa "$query" --q "$query" --cpu 6 --seconds 26 --runs 1
tools/release/withbrowser.sh node tools/build/enginebench.mjs pair --root "$BASE" --rootb "$CANDIDATE" --qa "$query" --q "$query" --cpu 6 --spots mondello,qc,zisa --runs 1
tools/release/withbrowser.sh node tools/build/enginebench.mjs check --points 8 --spots qc,mondello --q "$query"
```

## Instance and shading pass

The baseline here is a82b1b3b, which already includes the first pass above. These are two 24-second drives per time of day with browser order reversed, using the same mobile settings. Each cell is an average across the two runs. Local disk maintenance overlapped some runs.

| Time | FPS before → after | Calls before → after | Triangles before → after | Render p95 before → after |
| --- | --- | --- | --- | --- |
| 13:00 | 40.50 → 41.13 | 152 → 138.5 | 265,304 → 230,413 | 16.60 → 16.20 ms |
| 23:00 | 37.54 → 38.04 | 162.5 → 151 | 270,993 → 241,445 | 17.75 → 18.05 ms |

Draw calls and triangle counts fell in every run. FPS moved in both directions, so the small mean improvement needs confirmation on a phone.

Only opaque world-space instance groups with an explicitly marked material can share draws. Set game.lean.wholeInstances to true in a debug build to compare the unfiltered main view. Shadows and mirrors keep the original arrays. The shader skips direct lights outside their cutoff distance. Integer attribute packing falls back to floats if any value cannot round-trip through a byte. Three monochrome textures retain their original resolution and filtering with only the sampled red channel stored.

Run the instance tests from the repository root after installing tools/build dependencies.

```sh
NODE_PATH="$PWD/tools/build/node_modules" tools/build/node_modules/.bin/esbuild tools/bench/view-batches.mjs --bundle --platform=node --outfile=/tmp/pd-instances.cjs
node /tmp/pd-instances.cjs
```

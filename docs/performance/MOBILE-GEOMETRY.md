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

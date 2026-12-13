# Streaming landmarks within the frame budget

Baseline `1bb8cb82` includes the sprite and visibility changes. The measurements below are from headless Chrome on a Mac with 3× CPU slowdown. Real iPhone memory pressure, GPU work and Safari scheduling can differ.

## What changed

The two landmark builders now transform vertices directly into temporary float arrays and create Three.js geometry only for merged meshes. Both keep their existing triangle order, material grouping, distance thresholds and UV rounding. The city kit still reverses winding for mirrored pieces. Small meshes no longer need a 256 KiB minimum hash table to deduplicate their vertices.

The world can suspend construction of heavy models between sections and resume it in a later frame. The coast computes its lattice and colours privately before touching shared material bins. The stadium, harbour boats and garden save their partial geometry and trees at each suspension. The centre uses its existing single task, which checks that the anchor tile still exists before publishing a finished model. Large vertex merges yield in batches and publish their attributes together.

## Results

Using baked terrain, all 1,033 entries matched baseline mesh counts, triangle counts and hashes of indices and vertex attributes. Four overlapping builders also matched their sequential outputs under forced suspension. The benchmark excludes rendering and network time. Summed model construction and finishing time was 4.78 seconds, versus 5.67 and 5.92 seconds in two baseline runs. This is a synthetic whole-catalogue measurement. Players load the surrounding tiles only.

| Model | Original uninterrupted build, ms | Longest revised step, ms |
| --- | ---: | ---: |
| Quattro Canti | 164.6 | 24.6 |
| Fontana Pretoria | 79.1 | 12.0 |
| Barcarello east shore, tile -15_-20 | 208.3 | 41.3 |
| Sferracavallo harbour boats | 23.8 | 2.9 |
| Giardino Inglese | 59.4 | 17.6 |
| Stadio Renzo Barbera | 62.3 | 37.1 |

The original column measures the synchronous build alone. The revised maximum also includes finishing steps. A shorter step can help even if a model takes the same total CPU time. The large Barcarello tile took 279 ms including finishing, within the original 276–285 ms range.

## Full game

The stress test starts in the centre, teleports to Barcarello and returns to the centre. It samples frame gaps until the world queue drains, for at least eight seconds per stop. Runs use a mobile viewport of 844 × 390 at DPR 3, clear weather, fixed resolution and multiplayer off. A separate smoke test shared the machine. Timing varies with competing work.

| Barcarello arrival | Worst frame, ms | 99th percentile gap, ms | Frames over 50 ms | Longest recorded landmark step, ms |
| --- | ---: | ---: | ---: | ---: |
| Baseline, first pair | 138 | 46 | 5 of 630 | 128.0 |
| Intermediate build | 76 | 38 | 2 of 700 | 27.0 |
| Final build | 77 | 38 | 2 of 720 | 27.6 |
| Baseline, reversed order | 146 | 49 | 6 of 650 | 133.6 |
| Final build, repeat | 80 | 35 | 2 of 710 | 27.9 |

On returning to the centre, the final build recorded maximum frame gaps of 38 and 42 ms versus 44 and 52 ms on the baseline. Both final runs ended with no work queued. All ten release smoke checks passed. The Magione concert loaded twice with 256 people at night. A concurrent test saw one 83 ms frame on entry. The isolated rerun measured 26 and 25 ms on the two entries.

The remaining spikes include material finishing and renderer work. A frame budget is cooperative, so an expensive operation between checkpoints can still overrun. These runs measure streaming stalls and do not establish a sustained FPS gain.

## Reproduction

Run the build benchmark in the baseline checkout with a copy of the same benchmark script, then use its JSON to check the revised buffers. The baseline script works with synchronous builders. For the full game, supply production build directories in the desired order.

```sh
tools/release/withbrowser.sh node tools/bench/landmark-build.mjs /tmp/after.json 3 /tmp/before.json
tools/release/withbrowser.sh node tools/bench/landmark-stream.mjs /tmp/after-site /tmp/before-site
```

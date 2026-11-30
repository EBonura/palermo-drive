# Desktop Startup Study

This was a study of how to lift the loading screen sooner on desktop. It started from the baseline in [BASELINE.md](BASELINE.md) (11.98 s median to `readyWallMs`, a stand-in for removing the loading element, on a Windows desktop with Chrome 158, an i7-8700K and an RTX 3060). The goal was 30% less. Loading removal does not prove a presented or playable frame.

## What happened after the study

- The two promise waits (the wall atlas and the terrain work pool) were adopted as the default behaviour in commit 5fc97013. They have no address switches: `pd4atlaswait` and `pd4terrainwait` only existed in the study's candidate build and are not in the game.
- The asynchronous shader compile (`renderer.compileAsync`) was measured on its own and gave nothing on a Mac (4.75 s against 4.68 s on main). It was left out.
- Drawing less often during loading (`loaddraw=3000`) gave about 6% more, but props showed up about 0.2 s later. It was left out until there's a better way to do it.
- Measured on an Apple Silicon Mac, the adopted change lifts the loading screen about 26% sooner (4.65 s to 3.42 s, 4 rounds), and about 10% sooner with the CPU slowed four times (10.63 s to 9.60 s, 4 pairs).
- The geometry differences the study saw (below) came from a build-order dependence in main that was fixed separately in 823c8b33. They were not caused by the waits.

The rest of this page is the study as it was run, on the Windows desktop above. Its candidate combined all four changes (async compile, both waits and `loaddraw=3000`), which is why its numbers are higher than the adopted change alone.

## Study setup

Baseline and candidate used the same route (`debug&fixres`) and production build settings. A/B arms used fresh Chrome processes in alternating order, no CPU or network throttling, and the startup-only measure runner (`--settle 0 --startup-only`). Browser and filesystem/GPU caches were not cleared.

## Study results

Pooling the final 5-pair run and the preceding 10-pair run (same builds, queries, browser and machine):

| Metric | Baseline A | Candidate B | Change |
|---|---:|---:|---:|
| Median `readyWallMs` | 11,439 ms | 7,993 ms | -30.13% |
| Median paired absolute delta (B-A) | | | -3,255 ms |
| Median of paired percentage changes | | | -28.54% |

All 15 candidate samples were faster than their paired baselines. With the earlier 5-pair screen added (20 pairs), the median of arms went from 11.369 s to 8.018 s (-29.48%), so the 30% target was borderline and not robustly shown. See the [pooled 20-pair summary](../perf/desktop-startup-30pct/pooled-20-pairs-summary.json), the [initial 5-pair set](../perf/desktop-startup-30pct/ab-initial-5pairs/summary.json), the [final 5-pair set](../perf/desktop-startup-30pct/ab-final-5pairs/summary.json) and the [10-pair set](../perf/desktop-startup-30pct/ab-final-10pairs/summary.json). The per-run JSON files and the large diagnostics traces were removed from the repository to keep it small; the summaries are what's left.

## Checks the study made

- Screenshot comparison at `qc_street`: 3 pixels above an 8/255 RGB threshold out of 921,600, and 0 for same-build controls. At the close-up `lapa_qc`, A/B had 463 differing pixels, candidate against candidate 543 and baseline against baseline 312.
- Full terrain-wait tile hashes were not byte-identical: 13 differing parts on Quattro Canti against 4 baseline A/A and 5 candidate A/A. The cause turned out to be the build-order dependence fixed in 823c8b33. The hash files are in [diagnostics](../perf/desktop-startup-30pct/diagnostics/).
- A low-detail-only terrain wait stayed within the baseline hash-control count, but improved only 21.85% over 5 pairs. Its summary is in [lowterrain-ab-5pairs](../perf/desktop-startup-30pct/lowterrain-ab-5pairs/summary.json).
- The study found that a worker failure after transferring `lat.buffer` could leave the main-thread fallback reading an empty lattice. That was fixed in the game (the terrain task is made again), see commit 74837b29.

## Reproduction

`tools/build/desktop-startup-ab.mjs` launches a fresh Chrome for each arm and writes a summary:

```
node tools/build/desktop-startup-ab.mjs --a <dist-a> --b <dist-b> --query-a "debug&fixres" --query-b "debug&fixres" --pairs 5 --out-dir <dir>
```

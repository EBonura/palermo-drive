# Windows desktop baseline

Reference commit `f29de8e2f82058768e08787eeba8d7745f035862`; production build made with `node tools/build/build.mjs`. Five fresh headless Chrome launches, fixed graphics (`?debug&fixres`), viewport 1280×720 at DPR 1, no network emulation, no CPU throttling. Chrome 158.0.8127.37, Three.js 0.187.0, Windows 11 build 26200, i7-8700K, 32 GB RAM, RTX 3060. WebGL reported an NVIDIA D3D11 renderer. These numbers describe this workstation and this scene setup; they do not predict phone GPU performance.

## Start-up and frame summary

| Metric | Median | Range / note |
| --- | ---: | --- |
| First draw / loading milestone | 11.98 s | 10.72–12.76 s across five launches |
| Transfer, whole measurement | 6.10 MB | 5.98–6.12 MB |
| Transfer by loading milestone | 4.63 MB | 4.61–4.65 MB across five launches |
| JavaScript heap at report time | 105.6 MB | 86.2–132.3 MB; high variability, treat as a rough snapshot |
| Browser console errors | 0 | all five runs |

| Spot | Draw calls / frame | Triangles / frame | CPU render median | Frame interval median / P95 |
| --- | ---: | ---: | ---: | ---: |
| Quattro Canti | 232 | 764,722 | 3.2 ms | 16.7 / 16.8 ms |
| Teatro Massimo | 228 | 686,925 | 2.8 ms | 16.7 / 16.8 ms |
| La Cala | 319 | 1,010,196 | 3.7 ms | 16.7 / 16.8 ms |
| Stazione Centrale | 223 | 448,690 | 2.9 ms | 16.7 / 16.8 ms |

Spot render and frame values are medians across five launches. The frame interval is paced by the headless browser's 60 Hz refresh emulation; CPU render time is the measured main-thread `renderer.render()` duration. The benchmark does not expose a trustworthy GPU time here, and the 60 Hz interval does not establish that every phone maintains 60 FPS.

Run records: `docs/perf/baseline-win-desktop.json` and `docs/perf/baseline-win-desktop-02.json` through `-05.json`. The first frame across runs varied by about 17% from min to max, likely reflecting host load and runtime variation. Heap varied more; avoid claiming a memory change without a repeated comparison and stable sampling point.

## Repeat the baseline

```powershell
node tools/build/build.mjs
node tools/build/measure.mjs --root dist --profile desktop --net none --cpu 1 --label baseline-win-desktop --out docs/perf/baseline-win-desktop.json
```

The measurement runner now discovers Chrome/Edge on Windows, macOS, and Linux. Set `PD_CHROME` or `CHROME` to select a non-standard executable. It records OS, CPU, RAM, browser, Three.js version, commit, viewport, DPR, WebGL vendor/renderer, and whether the renderer appears software-backed. It leaves frame pacing enabled and uses Three.js r187 `renderer.info` for render-call and triangle counts, since WebGL methods captured after renderer construction can miss Three.js's cached function references.

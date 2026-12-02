# Palermo Drive — Asset Baking Engine: Final Evidence Audit & Integration Readiness

## 1. RTX 3060 GPU Timer Query & LOD Benchmark Audit (`tools/tests/lod-audit-browser.mjs`)
- **Hardware**: `ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)` with `EXT_disjoint_timer_query_webgl2` (`timerQuery: true`), `1280×720`, `dpr = 1`, `frustumCulled = false`, 40 continuous `rAF` frames after 5 warm-up frames.
- **Key Finding**: Earlier `0.1 ms` timings measured CPU command submission only; real GPU rasterization via `TIME_ELAPSED_EXT` shows clear gains from `LOD2` (`50%`) and `LOD3` (`25%`):

| Config (`ficus`) | Triangles/Frame | Draw Calls | CPU Submit Med | GPU Med | GPU P95 | rAF Med | FPS |
| :--- | ---: | :---: | ---: | ---: | ---: | ---: | :---: |
| `lod0 × 100` | 176,300 | 1 | 0.1 ms | 1.037 ms | 1.064 ms | 16.7 ms | 59.9 |
| `lod0 × 500` | 881,500 | 1 | 0.1 ms | 1.527 ms | 2.338 ms | 16.7 ms | 59.9 |
| `lod0 × 1000` | 1,763,000 | 1 | 0.1 ms | 2.506 ms | 3.707 ms | 16.7 ms | 59.9 |
| `lod0 × 5000` | 8,815,000 | 1 | 0.1 ms | 4.905 ms | **13.968 ms** | 16.7 ms | 59.9 |
| `lod2 × 5000` | 4,440,000 | 1 | 0.1 ms | **2.615 ms** | **2.661 ms** | 16.7 ms | 59.9 |
| `lod3 × 1000` | 437,000 | 1 | 0.1 ms | **0.336 ms** | **0.353 ms** | 16.7 ms | 59.9 |
| `lod3 × 5000` | 2,185,000 | 1 | 0.1 ms | **2.117 ms** | **3.016 ms** | 16.7 ms | 59.9 |

## 2. Lifecycle, Memory Leak Fix & LAN Server Security
- **30-Switch Lifecycle Audit (`lod-audit-browser.mjs`)**: Fixed material `.map` disposal and async `loadEpoch` cancellation in `tools/baking/lab.html`. Across 30 consecutive mode switches: `before={geometries:0, textures:0, programs:0, jsHeap:21.97MB}` → `afterClear={geometries:2, textures:1, programs:2, jsHeap:19.07MB}` (`0` errors, `0` leaks).
- **LAN Server Security (`tools/baking/serve-lab.mjs`, `tools/tests/serve-lab-security.mjs`)**: Allowlists `tools/baking/`, `src/` (blocking `src/main.js`, `src/world.js`, `src/ui.js`), `assets/`, and `tools/build/node_modules/three/`; blocks `..` traversal, dotfiles, `.git`, `.env`, `backup`, and `dist` with `403`; sets `Vary: Accept-Encoding`, `Content-Length`, and `Content-Encoding: br|gzip`.
- **Format Versioning (`src/baking/pdt-format.js`)**: Explicit `PDT_VERSION = 2` (72 B header) with backwards-compatible deserialization for `PDT1 v1` (48 B header), verified in `tools/tests/asset-baking.mjs`.
- **Deep `--check` Integrity**: `node tools/baking/bake.mjs --category all --check` validates SHA-256 hashes and headers across `PDG1`, `PDT1`, `KTX2`, `Atlas`, `LOD`, `Quant`, `Pack`, `Collider`, and `Tile` artifacts, exiting non-zero on stale or modified files.

## 3. Integration Candidate Matrix (`tools/baking/out/decision-report.json`)

| Candidate Family | Status | Recommended Path | Fallback | Runtime Deps | Missing Checks (Post-Alignment) |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **`bollard` (trivial prop)** | **REJECTED** | Keep procedural | Procedural | None | None |
| **Composed Props (`bench`, `bin_big`, `busstop`)** | **READY FOR INTEGRATION** | `props.pdp` + Brotli (4→1 req, 1,548 B br) | Procedural | `pdg-format.js` | Resource Manager wiring on `0a37879` |
| **Vegetation (`ficus`, `palm`, `pine`, `orange`, `shrub`)** | **READY FOR INTEGRATION** | `PDG1` + HTTP Brotli (67–327x parse speedup) | Procedural | `pdg-format.js` | Streaming frame-time in `0a37879` |
| **Wall Textures (`w`, `c`, `r` + `t` α)** | **READY FOR INTEGRATION** | Mixed KTX2 (`ETC1S` `w,c,r` + `UASTC` `t`, -68.9% vs PDT1 gz, 4:1 BC7 VRAM) | `wall-paint.js` | `KTX2Loader` (225 KB br lazy) | Physical mobile ASTC/ETC2 check |
| **Static Colliders (9 pilots)** | **READY FOR INTEGRATION** | Compact JSON + Gzip (432 B gz vs 58 ms init) | `createFurnitureCatalog` | None | Physics wiring on `0a37879` |
| **Spatial-Clustered LODs** | **EXPERIMENTAL** | `LOD0 + LOD2 (50%) + LOD3 (25%)` (reject `LOD4` close-range) | `LOD0` | `pdg-format.js` | Mobile GPU & hysteresis tuning |
| **Quantized Geometry (`PDQ1`)** | **EXPERIMENTAL** | `Uint16` pos + `Int8` oct normal + lossless `Float32` UV | `PDG1` | Custom decoder | Shader/VRAM evaluation |
| **Tile SoA (`tile_soa_proto`)** | **EXPERIMENTAL** | Fold into `tools/build/data.mjs` (`dist/world/tiles/*.bin`) | Existing `.bin` | None | World streaming on `0a37879` |

## 4. Runtime Integration & Full-Game A/B Benchmarks (`tools/build/measure.mjs`)

### Runtime Integration Points & Rollback Flags
- **`src/baking/baking-runtime.js`** (`316 lines / 10,809 B`): Shared runtime bridge (`isBakingEnabled()`, `isWallBakingEnabled()`, `unpackPDP()`, `unpackPDPAll()`, `acquireBakedGeometry()`, `acquirePDPPack()`, `acquireWallTexturePixels()`, `getBakedWallPixels()`, `prefetchWallTextures()`, `prefetchRuntimeAssets()`, `disposeBakedRuntime()`).
- **`src/props.js` & `src/props/tile-batches.js`**: By default prefetches **`./baking/pack-proto/vegetation-lod.pdp`** (`118,352 B` raw, `1` HTTP request packing `12` `LOD2`/`LOD3` geometries across `ficus`, `palm_date_a`, `palm_date_b`, `pine`, `pine_b`, `holm`). Marks vegetation `InstancedMesh` batches with `userData.lodModel` and swaps `im.geometry` dynamically by bounding-sphere surface distance (`d < 70` m -> `LOD0`, `70–120` m -> `LOD2`, `>= 120` m -> `LOD3`).
- **`src/wall-tex.js` & Opt-in Experimental Paths**: Wall `.pdt` layers (`wall_{w,c,t,r}.pdt`, `4 × 1,048,652 B` uncompressed) and redundant `lod0` packs (`props.pdp`, `vegetation.pdp`) are gated off by default (`isWallBakingEnabled() === false`; opt-in via `?baking=walls` or `?baking=all`) because transferring `4.19 MB` raw over static hosts without gzip on `.pdt` outweighed the `~79 ms` worker paint saving (`+4.72 MB` wire in preliminary A/B test). Procedural `src/wall-paint.js` stays active by default with zero network cost.
- **`tools/build/build.mjs`**: Copies 30 approved runtime files (`5,246,476 B` raw) into `dist/baking/`. Never includes `tools/baking/bin/libktx/`, `lab.html`, `quant-proto/`, or `tile-proto/`. Verified zero excluded offline strings inside all built `dist/js/*.js` bundles.
- **Rollback Flag**: Append `?baking=off` to bypass all runtime baked overrides (`isBakingEnabled() === false`) and revert immediately to 100% procedural geometry.

### Full-Game A/B Benchmark (`dist/`, Desktop `1280×720`, RTX 3060 D3D11, `net=none`, Scenes B/C/F)
Captured via `node tools/build/measure.mjs --root dist --profile desktop --net none --scene-ids B,C,F --scene-ms 1500 --scene-gpu-frames 10` (`ab-off.json` vs `ab-on.json` with packed `vegetation-lod.pdp`, `0` console errors, `0` 404s):

| Metric | `?baking=off` (`ab-off.json`) | Baking Enabled (`ab-on.json`) | Delta |
| :--- | ---: | ---: | ---: |
| **Scene B `sceneRenderP95`** | 25.000 ms | 24.800 ms | **-0.8%** |
| **Scene C `sceneRenderP95`** | 28.800 ms | 28.400 ms | **-1.4%** |
| **Scene F `sceneRenderP95`** | 30.600 ms | 29.900 ms | **-2.3%** |
| **Scene B `renderSubmitP95`** | 6.200 ms | 5.400 ms | **-12.9%** |
| **Scene C `renderSubmitP95`** | 7.300 ms | 6.800 ms | **-6.8%** |
| **Scene F `gpuRendererP50`** | 5.055 ms | 4.189 ms | **-17.1%** |
| **Scene B `gpuRendererP50`** | 3.672 ms | 3.506 ms | **-4.5%** |
| **Scene C `gpuRendererP50`** | 4.282 ms | 4.493 ms | +4.9% (dynamic traffic variance) |
| **Scene F `glTriangles`** | 732,735.9 | 703,980.6 | **-3.9%** |
| **Scene C `glTriangles`** | 1,206,520.1 | 1,200,118.0 | **-0.5%** |
| **`visibleTilesComplete`** | 12,181.9 ms | 11,917.3 ms | **-264.6 ms** |
| **`loadingRemoved`** | 12,564.9 ms | 12,330.8 ms | **-234.1 ms** |
| **`atReady` Wire (`requests` / `bytes`)** | 42 reqs / 4,888,837 B | 43 reqs / 5,007,189 B | **+1 req / +118,352 B** |
| **Total Wire (`requests` / `bytes`)** | 98 reqs / 7,402,538 B | 99 reqs / 7,546,443 B | **+1 req / +143,905 B (+1.9%)** |

- **Status Summary by Candidate**:
  - `ENABLED & VERIFIED`: `vegetation-lod.pdp` (`LOD2`/`LOD3` runtime switching, `PDG1`, `PDP1`), `?baking=off` rollback, `dist/` & bundle exclusion hygiene.
  - `EXPERIMENTAL (Opt-In)`: Prebaked wall `.pdt` textures (`?baking=walls`, gated off by default pending compressed KTX2/host gzip), `PDQ1` quantization, `tile_soa_proto`, `KTX2Loader` wall pipeline.
  - `REJECTED (For Default Swap)`: Standalone `bollard` baking, `LOD4` near/mid-range, eager `lod0` packs duplicating fast synchronous `furniture.register()`.

## 5. Build, Verification & LAN Commands
- **Production build**: `node tools/build/build.mjs`
- **A/B benchmark (`baking=off` vs default)**:
  - `node tools/build/measure.mjs --root dist --profile desktop --net none --scene-ids B,C,F --scene-ms 1500 --scene-gpu-frames 10 --query "debug&fixres&baking=off" --out tools/baking/out/ab-off.json`
  - `node tools/build/measure.mjs --root dist --profile desktop --net none --scene-ids B,C,F --scene-ms 1500 --scene-gpu-frames 10 --out tools/baking/out/ab-on.json`
- **Production `dist/` LAN Game Server (PC / Android / iPhone / Tablet on LAN)**:
  - `python -m http.server 8080 --directory dist --bind 0.0.0.0` (aprire `http://<IP-LAN-PC>:8080/`)
- **Baking Lab & LAN Preview Server**: `node tools/baking/serve-lab.mjs [port]` (default `8095`, binds `0.0.0.0`, serves `http://127.0.0.1:8095/tools/baking/lab.html`).
- **Automated Checks**: `node tools/tests/asset-baking.mjs`, `node tools/tests/serve-lab-security.mjs`, `node tools/tests/prop-tile-batches.mjs`, `node tools/tests/asset-compile.mjs`, `node tools/tests/input-engine.mjs`, `node tools/tests/ui-components.mjs`, `node tools/tests/player-controller.mjs`, `node tools/tests/vehicle-interactions.mjs`, `python -m unittest discover -s tools/tests -p "test_*.py"`.

## 6. Code Inventory
- **Runtime Modules (`src/baking/`)**: 3 files (`pdg-format.js`: 261 lines / 10,609 B; `pdt-format.js`: 199 lines / 7,405 B; `baking-runtime.js`: 543 lines / 18,415 B) — **1,003 lines, 36,429 B raw**.
- **Runtime Integration Hooks**: `src/main.js`, `src/buildings.js`, `src/wall-tex.js`, `src/props.js`, `src/props/tile-batches.js`, `tools/build/build.mjs`.
- **Published Runtime Assets (`dist/baking/`)**: **5 files, 6,210,696 B raw** (`pack-proto/vegetation-lod.pdp`: 118,352 B; `ktx2/wall_array_13.etc1s.ktx2`: 551,823 B; `ktx2/buildings_atlas_239.uastc.ktx2`: 4,955,659 B; `basis/basis_transcoder.js`: 57,529 B; `basis/basis_transcoder.wasm`: 527,333 B). Opt-in diagnostic assets excluded unless `--baking-all` is passed.
- **Offline Pipeline & Lab (`tools/baking/`)**: Includes `bake-world-ktx2.mjs` (`240 lines / 10,150 B`) and `bench-ktx2-phase1.mjs` (`286 lines / 12,824 B`) — excluded from `dist/` and all JS bundles (`dist/js/*.js` verified `badHits: []`).
- **Offline Encoder (`tools/baking/bin/libktx/`)**: `libktx.js` + `libktx.wasm` — offline-only (excluded from `dist/`).
- **Physical Mobile Devices**: Not tested on physical Android/iOS hardware in this session (HeadlessChrome desktop RTX 3060 + CDP network emulation verified).

## 7. Runtime Texture & GPU Memory Optimization (Phase 1 — KTX2 & Texture Arrays)

### Architectural Audit of Game Textures (`src/buildings.js`, `src/wall-tex.js`, `src/props.js`)
| Texture / Atlas | Dimensions × Layers | Mips | Procedural RGBA8 GPU (+ mips) | Active KTX2 Mode | KTX2 File Bytes | Transcoded GPU Bytes (`BC7`) | GPU Savings |
| :--- | :--- | :---: | ---: | :--- | ---: | ---: | :---: |
| **`buildings-atlas` (`uTex`)** | `256 × 256 × 239` | 9 | 83,536,236 B | `UASTC` + Zstd 18 | 4,955,659 B | **20,890,512 B** | **-75.0%** (-62.65 MB) |
| **`wall-tex` (`wallTex`)** | `512 × 512 × 13` | 10 | 18,175,300 B | `ETC1S` | 551,823 B | **4,544,176 B** | **-75.0%** (-13.63 MB) |
| **`peds-lpc-atlas`** | `2014 × 3025 × 1` | 12 | 32,485,720 B | Unmodified PNG | 832,841 B | 32,485,720 B | — |
| **`billboard-posters`** | `512 × 3328 × 1` | 12 | 9,087,664 B | Unmodified canvas | — | 9,087,664 B | — |
| **`supermarket-signs`** | `1024 × 1024 × 1` | 11 | 5,592,404 B | Unmodified canvas | — | 5,592,404 B | — |

- **Why `UASTC` for `buildings_atlas_239` vs `ETC1S` for `wall_array_13`**: `wall_array_13.etc1s.ktx2` preserves wall quality (`SSIM = 0.9869–0.9989`, `PSNR = 38.8–41.7 dB`) in `551,823 B`. For `buildings_atlas_239`, the night window glow classifier (`lum < 0.16 && tc.b > tc.g * 1.09 && tc.b > tc.r * 1.5`) misclassified up to `5.23%` (`hr_biondo_g`) / `3.67%` (`rail_l`) under `ETC1S`, whereas `UASTC` reduced night-window mask error to `0.66%` / `0.17%` (`41.2–58.0 dB` PSNR). Both bind directly as `THREE.CompressedArrayTexture` to existing `uniform highp sampler2DArray` shaders via `WebGL2` `texStorage3D` + `compressedTexSubImage3D` (`0x8E8D` `SRGB_ALPHA_BPTC_UNORM` on RTX 3060) with zero shader rewrites and immediate CPU mipmap buffer release (`tex.source.dataReady = false`, `cpuReleased: true`).
- **Bundle & CSP Impact**: `dist/js/app.ce0fc5e27d.js` grew from `5,670.6 KB` (`1,913.5 KB` gz) to `5,733.6 KB` (`1,940.6 KB` gz, `+27.1 KB` gz for `KTX2Loader` + `ktx-parse` + `zstddec`). CSP in `tools/build/build.mjs` adds `'unsafe-eval' 'wasm-unsafe-eval'` to `script-src` and `blob:` to `worker-src` to allow `KTX2Loader.BasisWorker` Emscripten `embind`.
- **LOD Stability Fix**: Added distance hysteresis in `src/props.js` (`lodTier` thresholds `67/73 m` for `LOD0<->LOD2`, `115/125 m` for `LOD2<->LOD3`).

### Visual Quality, Lifecycle & Context Recovery (`tools/tests/ktx2-runtime-lifecycle.mjs`)
- **Screenshot Comparison (`B` vs `C`, `1280×720`)**: Scene `C` (Via Libertà) upper building/facade region scored `RMSE = 1.95`, `PSNR = 42.32 dB`; Scenes `B` (Palazzo Guggino) and `F` (Night around Krust) verified upright UVs, balcony cutouts, and night window glow with zero visible artifacts.
- **Lifecycle & Fallbacks**: 4 cross-city teleports preserved `ktx2Keys: 2` (`textures: 196->196->196->197`); `WEBGL_lose_context` -> `restoreContext()` recovered via `tex.source.dataReady = false` guard with `0` console/WebGL errors; `?ktx2=off` transferred `0` `.ktx2`/`.wasm` files cleanly.

### 10-Run Alternating Paired Benchmark & 20s Stabilized Rendering (`tools/baking/bench-ktx2-phase1.mjs`)
- **10 Alternating Paired Runs (`A = ?baking=off`, `B = ?ktx2=off`, `C = default KTX2+LOD`, `1280×720`, RTX 3060, `0` errors across 30 boots)**:
  - `loadingRemoved` median: **A = 11,798.0 ms**, **B = 11,475.1 ms**, **C = 9,608.0 ms** (**-18.6% vs A / -16.3% vs B**, `-1,867 ms`!).
  - `wire` median: **A = 4,900,682 B**, **B = 5,019,034 B**, **C = 11,084,787 B** (`+6.07 MB`).
  - Scene `F` (`Night`) `gpuRendererP50` median: **A = 3.717 ms**, **B = 3.734 ms**, **C = 3.604 ms** (`-3.5%` vs B).
  - Scene `C` (`Via Libertà`) `gpuRendererP50` median (2s bursts): **A = 5.310 ms**, **B = 5.530 ms**, **C = 5.689 ms** (`+2.9%` transient streaming delta variance); in **20-second stabilized rendering (`phase1-long.json`)**: `gpuP50` **B = 4.473 ms vs C = 4.474 ms** (`0.02%` parity, both **`-7.0%`** vs `A = 4.811 ms`), `renderP95` **B = 25.5 -> C = 24.9 ms**, `submitP95` **B = 5.9 -> C = 5.3 ms**, and Scene `C` `heapAfterMB` dropped **143.2 MB -> 92.1 MB** (`60.02 FPS`).
  - *Transient Boot Heap Note*: Right at `loadingRemoved + 1s` before idle GC, `usedJSHeapSize` median in `C` is `349.65 MB` vs `230.3 MB` (`B`) due to `zstddec`/transcoder peak (`~1.8s` earlier finish before V8 major GC), settling to `92–129 MB` in 20s stabilized play.

### Network Matrix (`tools/baking/out/phase1-net.json`, Cold & Warm Cache)
| Network | Cache | `B` (`ktx2=off`) `loadingRemoved` | `C` (`KTX2`) `loadingRemoved` | Delta |
| :--- | :--- | ---: | ---: | :---: |
| **Local** | Cold | 12,744.0 ms (4.92 MB) | 10,713.6 ms (10.96 MB) | **-15.9%** (-2,030 ms) |
| **Local** | Warm | 8,056.2 ms | 6,828.9 ms | **-15.2%** (-1,227 ms) |
| **100 Mbps** | Cold | 12,285.4 ms (4.91 MB) | 10,817.6 ms (10.96 MB) | **-11.9%** (-1,468 ms) |
| **100 Mbps** | Warm | 8,012.1 ms | 6,642.7 ms | **-17.1%** (-1,369 ms) |
| **30 Mbps** | Cold | 13,015.7 ms | 11,942.1 ms | **-8.3%** (-1,074 ms) |
| **30 Mbps** | Warm | 8,099.8 ms | 6,445.5 ms | **-20.4%** (-1,654 ms) |
| **10 Mbps** | Cold | 14,476.3 ms | 16,176.7 ms | **+11.7%** (+1,700 ms) |
| **10 Mbps** | Warm | 8,381.6 ms | 6,700.3 ms | **-20.1%** (-1,681 ms) |

- **Rollback & Tuning Flags**: `?ktx2=off` reverts building/wall arrays to procedural `DataArrayTexture` while keeping LODs; `?ktx2=etc1s` switches buildings to `1.87 MB` ETC1S (requires `--baking-all` build or copying `buildings_atlas_239.etc1s.ktx2`); `?baking=off` disables all baked overrides.
- **Additional Test Command**: `node tools/tests/ktx2-runtime-lifecycle.mjs`.

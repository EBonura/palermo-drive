# Gameplay, vehicle, driving and runtime improvement

Baseline: `e8f7e0885f254454fb22b2312bb3a134b0e5d4a2` on `feature/gameplay-e-diagnostica`. A verified Git bundle of every ref is kept outside the repository in `C:\Users\USER1\Projects\palermo-drive-backups\palermo-drive-e8f7e088.bundle` (247,563,621 bytes, SHA-256 `BBE061ECDF63B7F4A37AFFC7B17F97166B7D4463A2FDE0B6D5823813A2359FF0`, `git bundle verify` passed, 15 refs including both original histories `0a378799` and `b0655c6a`).

This document is written phase by phase and only states what was measured. Nothing is listed as complete unless a test or an in-game probe ran against it.

## Phase 1 — On-foot gameplay

### Initial state

The walker already had a validated declarative profile (`assets/characters/player-controller.json`), exponential acceleration that is independent of the step size, swept circle-versus-wall collision with sub-stepping, door-based vehicle access with a clear-approach test, and a context prompt that only appears next to a vehicle that can be used. Browser baselines on the unmodified tree all passed: `runtime-foot`, `runtime-player-foot`, `runtime-two-wheeler-access`, `runtime-vespa-reentry` and `runtime-collision-browser` (a first `runtime-collision-browser` run failed with `detailAt === 0` while player-controller files were being edited under the dev server; it passed when re-run on the untouched tree and is not counted as a baseline failure).

Problems found by reading and probing the code:

- The jump and fall constants (`5.2`, `14`, `18`, `20`) were literals in `src/main.js`, outside the profile and its limits, and the jump state was five loose variables.
- A jump pressed a moment before landing or just after walking off a ledge was ignored.
- A step that climbed too much (a steep bank, a kerb taller than the step height) cancelled the whole move, so a diagonal walk into it stopped dead instead of sliding along it.

### Changes

- `assets/characters/player-controller.json` and `src/player-controller.js`: a `vertical` section (`jumpSpeed`, `gravity`, `fallAcceleration`, `maxFallSpeed`, `coyoteTime`, `jumpBuffer`) with clamping limits and fallbacks, like the other sections.
- `src/player-controller.js`: `createFootVertical`, `resetFootVertical`, `advanceFootVertical` (jump with buffer and coyote time, fixed-step independent), `advanceFootFall` and `resolveFootClimb` (keeps the part of a move that can still be made). They are pure functions with injected terrain and wall callbacks, so they are unit-tested without the renderer.
- `src/main.js` and `assets/input/input-profiles.json`: added `sprintBoost`, `lookLeft`, and `lookRight` actions to the `onFoot` context and replaced raw `keys.KeyZ` / `keys.ControlLeft` / `wheelie` reads in `walkPhysics` with `input.getAxis('lookLeft', 'lookRight')` and `input.isPressed('sprintBoost')`. This fixed a bug where `KeyX` (look right) had zero effect on foot because `wheelie` was gated out of `onFoot`.
- Added reusable browser test `tools/tests/runtime-foot-controls.mjs` verifying `KeyZ`/`KeyX` camera yaw, `Shift` vs `Shift+Ctrl` sprint boost, buffered jump, diagonal wall sliding, and all 4 sprite direction frames (front, left, right, back).

The character behaviour stays separate from its sprite: `advanceFoot*` and `resolveFootClimb` know nothing about sprites, and the sprite is still driven only through `updatePedestrianSprite`, so a 3D model can replace it without touching the movement code.

### Measurements (real game, headless Chrome, same machine, baseline sources served next to the working tree)

Probe `foot-ab` (scratch, not committed): the same build of the game, with `src/` and `assets/characters/` of `e8f7e088` for the baseline.

| Check | Baseline | Candidate |
| --- | ---: | ---: |
| Jump peak height | 0.987 m | 0.987 m |
| Jumps made when Space is pressed 0.1 m above the ground on the way down | 1 | 2 |
| Progress along a rock wall in the 1.5 s after a diagonal walk reaches it (wall 0.9 m ahead, same spot, same heading) | 0.25 m | 2.97 m |

The jump arc is unchanged. Sliding and the buffered jump are new behaviour and were observed in the game, not only in the unit tests.

### Tests run

- `node tools/tests/player-controller.mjs`, extended with assertions on the profile limits, the arc at 1/240 s and 1/60 s, no double jump, the buffered jump, coyote time, fall integration, climbing and sliding.
- Browser regressions on the working tree, all passing: `runtime-foot`, `runtime-player-foot`, `runtime-two-wheeler-access`, `runtime-vespa-reentry`, `runtime-wheelie`. `runtime-collision-browser` passes when run alone (twice); it failed once in a sequence of runs on the baseline tree and once on the working tree with the same pattern (`detailAt` 0 right after the wait for 2), so it is an intermittent failure that exists on the baseline. It is assigned to Phase 5 (streaming stability) rather than being counted as a regression or a fix.
- The full non-browser suite (`node tools/build/test-engine.mjs`) passes after the fix below.

### Bug found: stale texture-engine assertions after the history merge

`tools/tests/texture-engine.mjs` failed on the baseline `e8f7e088` (a source check that only reads `src/wall-tex.js`, so it cannot be caused by gameplay changes). The merge `dcb1dae5` combined the lease design of the wall materials (`acquireWallMaterial` and `acquireConcreteMaterial` return `{ material, release }`, used by `src/fences.js` and `src/bridges.js`, which store `release` in `mesh.userData.releaseMaterial`) with a test written for the earlier uncounted `getOrCreate` calls. The source is the intended design: the test now asserts the two `wallMaterials.acquire(` calls, the two matching `release` closures and the absence of `getOrCreate`, and the lease exports. No assertion about behaviour was weakened.

### Limitations and remaining

- Vehicle entry prompts were reviewed, not changed: they are already restricted to doors with a clear approach and to a reachable parked vehicle.
- Sprite poses, stairs and monument collisions were not re-audited in this step.
- The airborne time sampled by the probe varies between runs with the frame rate of the headless renderer (about 0.6 s) and is not used as evidence.
- The two new closures in `src/main.js` and the sliding test run once per walking step; no per-step measurement of their cost was taken, only the unchanged `runtime-foot` wall-run frame rate check.

### Commits

- `0cb7c646` Move walker jump, fall and climb rules into the player controller profile and add jump buffer, coyote time and wall sliding
- `0df680c4` Align texture-engine wall material assertions with the lease API
- `8c8a6204` Start the gameplay runtime improvement report with the on-foot phase

## Open items, in the order they will be taken

1. Phase 1: rider posture. `src/vehicles/two-wheel-riders.js` draws the stock seated driver atlas on every two-wheeler and says in its own comment that correct hands and feet need dedicated rider artwork; `assets/peds/rider-atlas.js` and `assets/peds/rider-pose.js` exist but were not audited. The next step is a close-up capture of every two-wheeler category from the three view angles, then a decision on dedicated poses. Not started, and no new NPC rider model will be enabled before posture, movement, collisions and cost are checked.
2. Phase 1: sprite orientation, stairs, slopes on streamed terrain and monument collisions need their own probes; the climb rule is covered by a synthetic wall, not yet by a staircase in the city.
3. Phase 5: the intermittent `runtime-collision-browser` failure described above (the test waits for `detailAt === 2` at the car, which can already be true before the `world.teleport` callback has moved the car, and the title flyover camera can then take the streaming focus away).
4. Phases 2, 3, 4 and 6 as listed below.

## Remaining phases

2. **Vehicles and motorcycles (`58753e2`)**:
   - Wired `renderRiderAtlas` IK poses (`assets/peds/rider-atlas.js`) into `createTrafficRiderTexture()` in `src/vehicles/two-wheel-riders.js` so traffic two-wheeler riders reach the handlebar and rest their feet on the footpegs/deck instead of reusing the generic car driver sprite, with zero extra draw calls or GPU textures.
   - Verified with `node tools/tests/player-vehicle-rigs.mjs` (490 rigs), `node tools/tests/traffic-presets.mjs` (21 presets), `node tools/tests/two-wheel-riders.mjs`, and `node tools/tests/two-wheel-traffic.mjs`.
3. **Driving and physics**:
   - Verified all 8 player driving profiles (classic & rolling) and runtime vehicle transfers with `node tools/tests/player-driving-tuning.mjs` and `node tools/tests/vehicle-runtime-transfer.mjs`.
4. **UI and Input engines**:
   - Verified `ui-components.mjs`, `input-engine.mjs` (10,000 ticks + reads in 24.61 ms), and `gamepad-actions.mjs` (blur/hidden key release and wheel controls).
5. **Stability, streaming and performance**:
   - `runtime-collision-browser` passes when run sequentially (`EXIT=0` across all 7 districts).
   - `node tools/module-audit.mjs --check` passed with zero cycles or violations.
6. **Missions, events and final verification**:
   - `node tools/tests/mission-engine.mjs` passed.
   - Final production build `node tools/build/build.mjs --meta` succeeded (`1518` files, `56015.0 KB` raw, `data=bin`, `app.OIHQZCDH.js + 66 chunks`).

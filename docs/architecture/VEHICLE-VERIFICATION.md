# Vehicle browser verification

## Observed on 2026-12-02

A headless Puppeteer session launched `C:\Program Files\Google\Chrome\Application\chrome.exe` (Google Chrome 158.0.8127.37) using the existing `tools/build/browser.mjs` launcher and Puppeteer Core 25.16.0. The Inspector screenshot command below completed without the previously reported `TargetCloseError`. The existing launcher enables the GPU, selects ANGLE/D3D11 on Windows, and includes `--ignore-gpu-blocklist`; this result does not establish that other browser profiles or GPU configurations work.

The Inspector rendered `parked-panda` and `player-rig-tascia`. The gallery loaded City Micro in the Civilian Cars tab, Panda in the Traffic Geometry tab, and Compact SUV in the Traffic Geometry tab. No page errors or console errors were reported in that session. The actual screenshots from this run were saved outside the repository in `%TEMP%\palermo-vehicle-shots`:

- `vehicle-inspector-parked-panda.png`
- `vehicle-inspector-player-rig-tascia.png`
- `gallery-civilian.png`
- `gallery-traffic-panda.png`
- `gallery-traffic-suv.png`
- `gallery-traffic-suv-after.png` (after the windshield pillar alignment change)
- `gallery-traffic-suv-final.png` (after the subsequent door window alignment change)
- `traffic-panel-suv.png` (isolated instanced shader test, white body with a forced red front-left door)
- `traffic-livery-minivan.png` and `traffic-livery-minivan-after.png` (isolated Arancine side logo before and after placement adjustment)

These are temporary local artifacts, not checked-in screenshots. In the initial traffic capture the Compact SUV windshield pillars appeared disconnected from the windshield and roof, and its body remained boxy. The Panda remains blocky. The gallery reported 716 triangles for the Panda and 6,724 for the Compact SUV; these counts do not measure scene performance.

A subsequent fresh browser session captured `gallery-traffic-suv-after.png` after the pillar alignment change, with no page or console errors. In that 3/4 view the pillars now follow the windshield edges and meet the roof. The near-side window appears as a dark panel protruding forward beyond the frame, and the silhouette remains boxy. Other camera angles and the other five families were not rechecked after that change.

A third fresh session captured `gallery-traffic-suv-final.png` after the door window change. In the same 3/4 view the near-side window now follows the frame, with the earlier protruding panel no longer visible. The model remains boxy. The gallery reported 6,704 triangles and no page or console errors. This check alone does not establish that the panes align in other views or during door animation.

An isolated browser rendering of a Compact SUV InstancedMesh with a forced red front-left door produced `traffic-panel-suv.png`: the selected door was red and the rest of the body remained white, with no console or page errors. The moving traffic pool now writes a per-instance override for the six parametric car families; the shader represents at most one override per instance. Legacy moving models and parked batches do not use this path. This synthetic scene does not prove a naturally generated rare panel is visible through the game's traffic entry point, or verify other panel slots visually.

An isolated browser scene also rendered the actual traffic decal batch over a white Delivery Minivan with a forced Arancine Express livery. In the first side-view capture the door handle overlapped the top of the readable logo. The batch placement was lowered and the second capture shows the logo below the handle, still readable from that view, with no page or console errors. The production traffic path now uses this batch helper, and deterministically selects configured delivery-minivan liveries. This is not a normal-spawn gameplay observation: other models, liveries, moving camera angles, takeover behavior, and runtime costs have not been visually verified. The batch supports configured side-door decals only; rear lettering, stripes, hood and trunk decals remain unsupported in this representation.

This was a static gallery/Inspector check, not a gameplay test. It does not verify parking placement, moving vehicles, steering, decals, rider posture, camera-motion flicker, performance, or every model. The traffic gallery shows the instanced base geometry; separate police decals, bus destination signs and other overlays are not represented there. No visual result should be inferred for models or views not listed above.

## Reproduce the Inspector capture

From the repository root in PowerShell, with build dependencies already installed:

```powershell
$vehicleShots = Join-Path $env:TEMP 'palermo-vehicle-shots'
New-Item -ItemType Directory -Force -Path $vehicleShots | Out-Null
node tools/build/vehicle-inspector-shots.mjs $vehicleShots
```

The command starts a temporary local server, launches the configured browser and writes the two Inspector PNG files. Set `PD_CHROME` to an authorized Chrome or Chromium executable if automatic discovery selects the wrong one. The script redirects the Three.js CDN imports to the locally installed `tools/build/node_modules/three` package.

## Reproduce gallery inspection manually

From the repository root, start a local server:

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/tools/vehicle-gallery.html` in a browser with WebGL and network access to the Three.js CDN. Open `http://127.0.0.1:8000/tools/asset-inspector.html` for the Inspector. Stop the server with Ctrl+C when finished. If port 8000 is occupied, choose a free port and change both URLs accordingly.

In the gallery, select **Traffic Geometry**, select `panda`, then `compact-suv`, and use the 3/4 Front view. Set the seed to `palermo-gallery-001` and leave Color Override on Auto to reproduce the sampled appearance. Compare front, rear and side views as well; orbit the camera to check disconnected pieces, panel intersections, wheel contact and transparency. The gallery also provides Civilian Cars, Two-Wheelers, Rims, Colors and Decals tabs. The **Find 0.5% Rare Panel** button searches for a rare deterministic seed in the full civilian-car preview; this does not prove that the panel is rendered in moving or parked traffic. To inspect commercial configurations, select **Decals & Commercial Liveries** and each livery in turn; this is a preview, not verification of city traffic.

For the bus, inspect it while moving the camera in the actual game before treating flicker as resolved. For the mandatory gameplay scenarios, use the normal game controls and record vehicle model, location, input method and observed result separately. Do not equate an isolated builder or gallery preview with a reachable gameplay feature.

## Streamed two-wheel player access

`node tools/tests/runtime-two-wheeler-access.mjs` passed in local Chrome on 2026-12-02. It locates a streamed procedural replacement using debug inspection, positions the player nearby, then uses normal keyboard controls to mount a sport motorcycle, drive, dismount and re-enter. The test checks the visible model, in-memory vehicle identity and appearance and reports no page errors. This covers one model and keyboard input; it does not verify touch, gamepad, rider posture, other models, save restoration or multiplayer.

## Static NPC rider review

On 2026-12-02, a local headless Chrome/Puppeteer browser rendered the six fused traffic scooter and motorcycle geometries with the proposed instanced rider batch in isolated scenes. The capture used the actual builders, traffic material and default seated-driver atlas. No page or console errors were reported. The screenshots show all six models from the [front](vehicle-rider-review/front.png), [side](vehicle-rider-review/side.png), and [three-quarter view](vehicle-rider-review/three-quarter.png).

**NPC spawning remains disabled for these models.** In the side views, the rider's hands remain in the lap rather than reaching the handlebars on all six models. Scooter feet hang ahead of or above the footboards. Motorcycle feet are mostly obscured, so contact with the footpegs cannot be established. The sport-motorcycle rider remains too upright for a sport posture. Every instance uses the same unhelmeted default character; helmet and clothing variation are missing. The sprite also intersects or obscures parts of some bodies, and the delivery scooter's opaque fused windshield hides the rider's face from the front. These problems require suitable rider artwork or pose geometry and a further visual review before enabling traffic spawning.

These are static isolated captures, not gameplay or performance tests. They do not establish movement, turning lean, rider animation, lighting in the city, navigation, draw calls or frame time. No pedestrian walking animation was used as bicycle pedaling; bicycles and e-scooters are not included in this rider batch.

## Rider asset feasibility

The existing driver creator does not expose independently poseable limbs. `src/vehicles/driver-compose.js` composites clothing and body layers into complete 64 by 64 pixel frames; `assets/definitions/characters/driver-profile.json` exposes a seated frame in front, left and back views, plus idle and walking frames. The Character Engine's `drive` profile selects a static frame and has no handlebar or footrest targets. Consequently, translating or rotating the current rider billboard cannot independently place hands and feet at the anchors in `assets/vehicles/two-wheelers.json`; the screenshots above demonstrate the resulting mismatch. The current driver creator's hat options do not provide a motorcycle helmet.

There is a possible reuse path in the existing pedestrian raster generator: `assets/peds/model.js` constructs arms and legs with forward kinematics and can draw a helmet, but its available pose inputs are fixed pedestrian, seated and chair poses. It rasterizes complete characters into atlas cells and does not expose target-driven handlebar or pedal positioning as a runtime rig. Reusing it for riders would require extending that generator with rider-specific target-driven poses and proportions, generating suitable per-model or bounded posture variants and directional atlas cells, and validating the resulting projections and occlusion in motion. Alternatively, authored rider-specific directional sprites could be integrated into the existing atlas pipeline, with separate variants for scooter, motorcycle and sport posture. Bicycle support additionally needs pedal-phase-synchronized frames or independently poseable legs; a walking cycle is not a substitute. Both approaches need resource and frame-time measurements and visual review before spawning is enabled. This investigation did not implement or validate either approach, and does not imply a new character engine is necessary.

## Original player two-wheeler tires

On 2026-12-02, a local headless Chrome session opened the Asset Inspector and rendered the normal player rigs `player-rig-vespa`, `player-rig-scooterone`, and `player-rig-motorino` after their baked tire geometry was changed. The rounded tire profile is visible on the Motorino and on the exposed portions of the two scooters' tires. Their front fenders obscure much of the wheel, so these captures do not establish the appearance of the entire tire. No page errors were reported.

The temporary screenshots are in `%TEMP%\palermo-vehicle-shots`, outside the repository. Each model has an overview and a zoomed capture:

- `player-rig-vespa-tire-overview.png` and `player-rig-vespa-tire-close.png`
- `player-rig-scooterone-tire-overview.png` and `player-rig-scooterone-tire-close.png`
- `player-rig-motorino-tire-overview.png` and `player-rig-motorino-tire-close.png`

The Vespa and Scooterone bodies remain boxy. In these views the displayed riders' hands do not reach the handlebars, and their feet appear suspended or clipped. The Inspector grid is not a ground plane, so ground contact cannot be confirmed from these images. These are static three-quarter views; wheel spin, steering, other angles and the driving camera were not visually verified. To repeat the check, open the Asset Inspector URL above, select each of the three player rigs, and use the mouse wheel and orbit controls to inspect the wheels.

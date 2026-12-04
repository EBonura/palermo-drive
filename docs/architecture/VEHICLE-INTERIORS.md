# Vehicle Cockpit and Display Architecture

## Scope and provenance

This is a source audit of the current working tree, inspected 2026-12-02. It describes the camera-space player cockpit and its live displays, not the physical vehicle interior meshes used by exterior or traffic views. The tree is concurrently modified; this is not a clean-release inventory, a per-model certification or a performance comparison. Historical observations retain the revisions and limits recorded in their original documents.

Main entry points are `src/vehicles/vehicle.js`, `src/cockpit-display.js`, `assets/vehicles/cockpit-cabins.json` and `assets/vehicles/cockpit-displays.json`. The camera/view path owns activation and layout. The display module builds overlays and their canvas/render-target textures. `src/minimap.js` supplies the navigation map drawing function and the radio supplies the current tablet view.

## Views and eligibility

For a vehicle with a cockpit anchor, the driving camera cycles through exterior, cockpit, bonnet/front, distant, cockpit with tablet, cockpit with mirrors and overhead. Modes 1, 4 and 5 use the camera-space cabin. Mode 1 shows the navigation phone; mode 4 adds the radio tablet; mode 5 shows phone, tablet and mirrors. A bus selects its bus cabin and bus display positions. Walking, title/pause flyover, free camera and film camera hide the cockpit.

The camera anchor is a gate, not a claim that every vehicle has a complete modeled cabin. A player rig uses its `cockpitEye` unless `capabilities.hasCockpit` is explicitly false. A street takeover uses an explicit anchor in `streetCockpitEyes`: `panda`, `punto`, `smart`, `taxi`, `polizia`, `carab`, `bus` and `teamBus`. A street model absent from that map has no camera-space cockpit through this path. The two-wheel profiles currently declare `hasCockpit: false`.

| Resource | Creation and visibility | Current content / update rule |
| --- | --- | --- |
| Cockpit group | Created on the first eligible interior view; moved and oriented with the camera. Retained and hidden when another view is selected. | Camera-space overlay, separate from the exterior rig. |
| Car cabin | Created lazily for an eligible non-bus interior. | Profiled dash, floor, pedals, glass, steering column/wheel, door armrests/pulls/pockets and center tunnel; the wheel follows steering. |
| Bus cabin | Created lazily for an eligible bus interior. | Dedicated cabin and steering wheel; the profile's `352 x 112` instrument canvas shows speed, units and D/R. The canvas updates only when those values change and is capped at 8 Hz. |
| Navigation phone | Created on entering an eligible cockpit and retained hidden with the cockpit. | `448 x 832` portrait canvas. It draws the minimap's portrait view, route guidance and street label. Repaint is limited to 12 Hz and requires a changed map revision, street label or language. |
| Radio tablet | Created only when mode 4 or 5 is first entered; retained thereafter. | `768 x 432` canvas for current radio title, artist, station and status. Radio and language events mark it dirty; the canvas is repainted and uploaded only while the tablet is visible and dirty. |
| Rear-view mirrors | Created only when mode 5 is first entered; then toggled with that view. | One `512 x 160` render target supplies three UV windows for a car or two for a bus. A rear perspective camera renders at most 15 times per second. This is an extra scene pass; it hides its own cockpit and reuses the main shadow map. |

`composeOverlay` uses module-level geometry and material caches across overlay compositions. Geometry is keyed by primitive and dimensions; materials by tone mapping, profile properties and texture identity. Each acquisition holds a reference-counted lease; the cache removes and disposes an entry on its final release. The mirror feed planes opt out of geometry sharing because each uses different UV ranges. This is resource sharing, not a cockpit texture atlas. The mirror texture is shared among that cockpit's mirror surfaces; the phone, tablet and bus instrument display are separate canvas textures. The navigation painter reuses the shared `drawRoundedRect` primitive from `src/texture-engine.js`.

## Rendering and update boundaries

`updateCamera` creates the group and view-specific resources only when an eligible interior mode is active. Subsequent mode changes mostly change visibility and placement rather than reconstructing the overlays. `drawCockpitDisplays` returns when the group is hidden, updates only visible displays, and invokes the mirror render only while the mirrors are visible and their 15 Hz interval is due. In the main frame path, pedestrians and traffic are prepared for the selected camera; the mirror pass requests traffic updates when its next feed is due.

The radio tablet uses radio/language dirty events; the phone is limited to 12 Hz and checks map revision, street and language; the bus instrument is limited to 8 Hz and skips unchanged speed, direction and units. All three canvas profiles use linear filtering without mipmaps, and texture uploads are requested only after a repaint. This is source evidence of avoided redundant canvas uploads; it is not a measured allocation or GPU-time profile. The phone constructs small display-local lookup objects when it repaints, so do not describe the entire cockpit update path as allocation-free without profiling it.

The display constructors now expose `dispose()` methods that release their shared geometry/material leases, dispose screen textures and zero their canvases; the mirror owner also disposes its render target. The camera path hides and retains these resources when switching views. No call from the current `vehicle.js` camera owner to the component `dispose()` methods was found in this inspection, so release at vehicle-owner teardown remains a lifecycle integration gap to verify. The reference-count caches release correctly when their leases are returned; a cache's implementation alone does not prove all callers return them.

## Verification and measurement scope

| Evidence | What it covers | What it does not establish |
| --- | --- | --- |
| `tools/tests/cockpit-geometry.mjs` | Profile dimensions, overlay geometry, wheel steering, device positions, texture settings, dirty/refresh gates, cross-composition cache sharing, reference-counted final release, component disposal and mirror UV variants using a lightweight Three.js/DOM stub. | Browser compositing, visual fidelity, frame time or real GPU uploads. The test file is modified in the concurrent worktree; this documentation task did not rerun it. |
| `tools/build/camera-audit.mjs` | Headless Chrome at `1280 x 720`, DPR 1; exercises camera modes, radio texture revision, a sample navigation route, entry/exit and selected street-vehicle anchors. It writes mode/driving/cockpit screenshots to `TEMP` when set, otherwise the current directory. | It is a functional smoke audit, not a before/after image diff or a frame-time benchmark. The script does not record hardware/driver metadata or retain a checked-in screenshot baseline. The gameplay audit reports a successful run; this task did not rerun it. |
| `tools/tests/runtime-cockpit-projection.mjs` | Headless browser checks for bus cockpit composition in `1280 x 720` and portrait `390 x 844`, DPR 1, across interior modes 1, 4 and 5; checks projected bounds and page errors. | No FPS, GPU pass time, sustained run or image-difference threshold. This documentation task did not rerun it. |
| `docs/gameplay-piedi/AUDIT.md`, `measure-modes.json` report | A historical three-second Quattro Canti sample on build `app.b31f494c7d.js`: walking reported 56.9 FPS and 279 WebGL calls; cockpit reported 60 FPS and 192 calls. | The note gives no repetitions or hardware for this sample. These are whole-frame observations, not a cockpit cost delta, and the build predates the current worktree. |
| `docs/architecture/PERFORMANCE-BASELINE.md`, settled scenes | Repeated whole-scene desktop samples with their stated Intel host, Chrome, viewport, settings and 180-frame sample procedure. | The table does not isolate cockpit modes or identify an interior/exterior pair. It cannot attribute a row's counts or timing to the cockpit. |

No controlled cockpit-specific CPU/GPU timing, real-phone GPU measurement, low-end-phone rendering comparison, long-session memory-retention test, thermal soak or matched current-worktree before/after result is recorded here. The cited smoke scripts do not supply a committed image-diff baseline for cockpit parity across supported models, cameras, aspect ratios or graphics tiers.

The current display profile sets the mirror target to `512 x 160`. The `384 x 128` figure in `docs/gameplay-piedi/AUDIT.md` is stale against the current source profile and should not be copied as the present configuration. That gameplay document is outside this assignment's edit scope.

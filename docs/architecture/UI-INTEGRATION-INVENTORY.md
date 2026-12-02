# UI integration inventory (automated baseline)

This lexical inventory scans all tracked JavaScript and module files. Counts are potential call sites, not proof of UI ownership or independent implementations: game input, Canvas, tests, build tools, comments and strings may match. A zero count does not prove a file has no UI behavior. Manual caller and lifecycle review is still required.

Tracked JavaScript files scanned: 582. Files with at least one potential UI-related match: 248.

| File | DOM | Events | State/styles | Animation | UI Engine |
| --- | ---: | ---: | ---: | ---: | ---: |
| assets/peds/atlas.js | 2 | 1 | 0 | 0 | 0 |
| assets/peds/model.js | 0 | 0 | 3 | 0 | 0 |
| assets/peds/raster.js | 0 | 0 | 1 | 0 | 0 |
| assets/traffic/carretto-art.js | 1 | 0 | 0 | 0 | 0 |
| assets/traffic/models.js | 1 | 0 | 0 | 0 | 0 |
| relay-worker/test/lib.mjs | 0 | 0 | 0 | 3 | 0 |
| relay-worker/test/load.mjs | 0 | 0 | 0 | 2 | 0 |
| relay-worker/test/save-e2e.mjs | 0 | 0 | 0 | 1 | 0 |
| relay-worker/test/tables-load.mjs | 0 | 0 | 0 | 2 | 0 |
| relay-worker/test/tlib.mjs | 0 | 0 | 0 | 3 | 0 |
| relay-worker/test/v3-e2e.mjs | 0 | 1 | 0 | 0 | 0 |
| src/achievements.js | 3 | 2 | 0 | 3 | 0 |
| src/architecture/schema.js | 0 | 0 | 9 | 0 | 0 |
| src/atlas-layers.js | 4 | 0 | 0 | 0 | 0 |
| src/atlas-task.js | 1 | 0 | 0 | 0 | 0 |
| src/audio-recover.js | 0 | 3 | 4 | 2 | 0 |
| src/buildings.js | 4 | 1 | 2 | 0 | 0 |
| src/call-card.js | 5 | 2 | 19 | 0 | 0 |
| src/city-audio.js | 0 | 0 | 1 | 0 | 0 |
| src/cloud-save.js | 0 | 2 | 0 | 1 | 0 |
| src/cockpit-display.js | 1 | 2 | 0 | 0 | 0 |
| src/core.js | 2 | 0 | 0 | 0 | 0 |
| src/danger-hud.js | 4 | 0 | 14 | 0 | 0 |
| src/danger.js | 2 | 3 | 1 | 0 | 0 |
| src/daynight.js | 8 | 5 | 1 | 0 | 0 |
| src/diagnostics/bench.js | 6 | 10 | 18 | 4 | 0 |
| src/diagnostics/coords.js | 2 | 0 | 4 | 0 | 0 |
| src/diagnostics/gl-recorder.js | 0 | 2 | 1 | 1 | 0 |
| src/diagnostics/rec.js | 4 | 8 | 26 | 3 | 0 |
| src/direction-signs.js | 1 | 0 | 0 | 0 | 0 |
| src/discarica.js | 1 | 0 | 0 | 0 | 0 |
| src/drunk.js | 2 | 4 | 4 | 0 | 0 |
| src/engine-lean.js | 0 | 1 | 1 | 0 | 0 |
| src/event-hud.js | 7 | 1 | 31 | 3 | 0 |
| src/fence-profile.js | 1 | 0 | 0 | 0 | 0 |
| src/food-vendors.js | 1 | 0 | 0 | 0 | 0 |
| src/foot-debug.js | 1 | 0 | 2 | 0 | 0 |
| src/friend-stops.js | 0 | 1 | 0 | 0 | 0 |
| src/gags.js | 0 | 1 | 0 | 0 | 0 |
| src/gamepad.js | 17 | 5 | 16 | 5 | 0 |
| src/gardens.js | 1 | 0 | 0 | 0 | 0 |
| src/glcontext.js | 9 | 4 | 5 | 1 | 0 |
| src/hero-facades.js | 2 | 0 | 0 | 0 | 0 |
| src/horn.js | 0 | 0 | 0 | 1 | 0 |
| src/hud.js | 5 | 0 | 11 | 1 | 0 |
| src/job-delivery.js | 0 | 1 | 0 | 0 | 0 |
| src/job-hit.js | 0 | 1 | 0 | 0 | 0 |
| src/job-quiet.js | 0 | 2 | 0 | 0 | 0 |
| src/job-roadworks.js | 1 | 0 | 0 | 0 | 0 |
| src/job-wanderer.js | 0 | 1 | 0 | 0 | 0 |
| src/landmarks.js | 1 | 0 | 0 | 1 | 0 |
| src/landmarks/painted-church-schema.js | 0 | 0 | 4 | 0 | 0 |
| src/landmarks/painted-church.js | 0 | 0 | 3 | 0 | 0 |
| src/lang.js | 0 | 1 | 0 | 0 | 0 |
| src/lmc-kit.js | 1 | 0 | 0 | 0 | 0 |
| src/lmc-piazza.js | 0 | 0 | 0 | 1 | 0 |
| src/loading-tips.js | 6 | 0 | 3 | 3 | 0 |
| src/main.js | 14 | 20 | 28 | 11 | 0 |
| src/minimap.js | 1 | 3 | 0 | 0 | 0 |
| src/missions-night.js | 2 | 1 | 0 | 0 | 0 |
| src/missions.js | 0 | 1 | 0 | 2 | 0 |
| src/mobile.js | 3 | 16 | 9 | 1 | 0 |
| src/online/online.js | 23 | 18 | 32 | 2 | 3 |
| src/online/panel.js | 9 | 2 | 26 | 2 | 0 |
| src/online/wheel.js | 2 | 2 | 13 | 0 | 0 |
| src/pedestrians.js | 1 | 1 | 0 | 0 | 0 |
| src/perf.js | 1 | 2 | 1 | 0 | 0 |
| src/playlog.js | 1 | 6 | 2 | 1 | 0 |
| src/police.js | 6 | 3 | 11 | 1 | 0 |
| src/props.js | 3 | 0 | 0 | 2 | 0 |
| src/props/physics.js | 0 | 0 | 5 | 0 | 0 |
| src/props/tile-batches.js | 1 | 0 | 0 | 0 | 0 |
| src/props/vegetation-geometry.js | 0 | 0 | 8 | 0 | 0 |
| src/pub-fronts.js | 1 | 0 | 0 | 0 | 0 |
| src/pub-notes.js | 1 | 0 | 0 | 0 | 0 |
| src/pubs.js | 0 | 0 | 1 | 1 | 0 |
| src/quays.js | 1 | 0 | 0 | 0 | 0 |
| src/radio.js | 0 | 12 | 5 | 1 | 0 |
| src/ramps.js | 5 | 0 | 0 | 0 | 0 |
| src/rave.js | 0 | 0 | 0 | 1 | 0 |
| src/remotes.js | 2 | 0 | 0 | 0 | 0 |
| src/resource-manager.js | 2 | 2 | 0 | 0 | 0 |
| src/roadwear.js | 2 | 1 | 0 | 0 | 0 |
| src/sea.js | 3 | 2 | 10 | 2 | 0 |
| src/shouts.js | 2 | 3 | 7 | 0 | 0 |
| src/signage/engine.js | 1 | 0 | 2 | 1 | 0 |
| src/signage/graphics.js | 1 | 0 | 0 | 0 | 0 |
| src/stadium-audio.js | 0 | 0 | 1 | 1 | 0 |
| src/stadium-ball.js | 5 | 0 | 5 | 0 | 0 |
| src/stadium-crowd.js | 1 | 0 | 0 | 0 | 0 |
| src/stadium-fruit.js | 1 | 0 | 8 | 0 | 0 |
| src/startmap.js | 6 | 9 | 25 | 5 | 0 |
| src/suca.js | 1 | 0 | 0 | 0 | 0 |
| src/tapes.js | 1 | 0 | 0 | 0 | 0 |
| src/tasks.js | 1 | 0 | 0 | 0 | 0 |
| src/texture-engine.js | 0 | 3 | 0 | 2 | 0 |
| src/traffic.js | 1 | 5 | 0 | 0 | 0 |
| src/trams.js | 1 | 0 | 0 | 0 | 0 |
| src/transition.js | 4 | 0 | 6 | 3 | 0 |
| src/tree-detail.js | 1 | 0 | 0 | 0 | 0 |
| src/ui.js | 14 | 53 | 79 | 24 | 4 |
| src/ui/components.js | 1 | 4 | 50 | 5 | 40 |
| src/ui/menu.js | 0 | 2 | 4 | 0 | 0 |
| src/ui/settings.js | 0 | 0 | 2 | 0 | 0 |
| src/ui/startup-drive.js | 6 | 8 | 22 | 2 | 0 |
| src/ui/startup-menu.js | 7 | 4 | 11 | 0 | 0 |
| src/ui/startup-options.js | 2 | 0 | 2 | 0 | 2 |
| src/ui/theme.js | 0 | 0 | 3 | 0 | 0 |
| src/vehicles/appearance-engine.js | 2 | 0 | 0 | 0 | 0 |
| src/vehicles/driver-compose.js | 1 | 0 | 0 | 0 | 0 |
| src/vehicles/driver.js | 2 | 0 | 0 | 0 | 0 |
| src/vehicles/garage-entry.js | 3 | 3 | 16 | 0 | 0 |
| src/vehicles/garage-scene.js | 0 | 10 | 0 | 0 | 0 |
| src/vehicles/garage-ui.js | 11 | 0 | 21 | 1 | 7 |
| src/vehicles/garage.js | 0 | 1 | 0 | 0 | 0 |
| src/vehicles/parametric-vehicles.js | 0 | 0 | 13 | 0 | 0 |
| src/vehicles/plate-generator.js | 1 | 0 | 0 | 0 | 0 |
| src/vehicles/vehicle-art.js | 2 | 0 | 0 | 0 | 0 |
| src/vehicles/vehicle-audio.js | 0 | 2 | 2 | 2 | 0 |
| src/vehicles/vehicle-events.js | 3 | 3 | 5 | 0 | 0 |
| src/vehicles/vehicle-models.js | 0 | 0 | 2 | 0 | 0 |
| src/vehicles/vehicle-prompt.js | 2 | 0 | 3 | 0 | 3 |
| src/vehicles/vehicle-rig-data.js | 0 | 0 | 1 | 0 | 0 |
| src/vehicles/vehicle.js | 4 | 1 | 11 | 0 | 0 |
| src/version.js | 14 | 8 | 14 | 3 | 2 |
| src/viewport.js | 1 | 5 | 2 | 2 | 0 |
| src/wall-paint.js | 1 | 0 | 0 | 0 | 0 |
| src/wall-tex.js | 1 | 1 | 0 | 0 | 0 |
| src/wallet-hud.js | 7 | 1 | 8 | 1 | 0 |
| src/wanderer.js | 1 | 0 | 0 | 0 | 0 |
| src/work-pool.js | 0 | 2 | 0 | 1 | 0 |
| src/worker.js | 1 | 0 | 0 | 0 | 0 |
| src/world.js | 2 | 2 | 8 | 3 | 0 |
| tools/asset-inspector-composition.js | 0 | 1 | 2 | 0 | 0 |
| tools/asset-inspector.js | 4 | 14 | 20 | 3 | 0 |
| tools/bridge-steps.mjs | 1 | 0 | 0 | 0 | 0 |
| tools/build/camera-audit.mjs | 1 | 0 | 0 | 1 | 0 |
| tools/build/enginebench.mjs | 4 | 0 | 4 | 17 | 0 |
| tools/build/measure.mjs | 3 | 2 | 0 | 7 | 0 |
| tools/build/pedestrian-smoke.mjs | 1 | 0 | 3 | 1 | 0 |
| tools/build/perfsim.mjs | 0 | 1 | 0 | 0 | 0 |
| tools/build/playlogcheck.mjs | 8 | 0 | 2 | 2 | 0 |
| tools/build/profile.mjs | 2 | 0 | 0 | 2 | 0 |
| tools/build/racebot.mjs | 4 | 1 | 2 | 4 | 0 |
| tools/build/runtime/loader.js | 0 | 0 | 0 | 2 | 0 |
| tools/build/scene-probe.mjs | 0 | 0 | 0 | 12 | 0 |
| tools/build/scenestats.mjs | 0 | 0 | 0 | 2 | 0 |
| tools/build/shots.mjs | 3 | 0 | 0 | 1 | 0 |
| tools/build/signage-sample.js | 0 | 0 | 0 | 2 | 0 |
| tools/build/signage-smoke.mjs | 4 | 0 | 0 | 3 | 0 |
| tools/build/signage-survey.mjs | 1 | 0 | 0 | 1 | 0 |
| tools/build/spotbench.mjs | 1 | 0 | 0 | 5 | 0 |
| tools/build/vehicle-inspector-shots.mjs | 1 | 0 | 2 | 0 | 0 |
| tools/build/vehicle-lifecycle-smoke.mjs | 3 | 1 | 1 | 1 | 0 |
| tools/build/waterfall.mjs | 11 | 0 | 1 | 0 | 0 |
| tools/cassette-ui-stations.mjs | 4 | 0 | 1 | 1 | 0 |
| tools/cassette-ui-test.mjs | 6 | 2 | 1 | 1 | 0 |
| tools/devicefarm/pkg/bench.js | 4 | 3 | 7 | 4 | 0 |
| tools/faith_shoot.mjs | 1 | 0 | 0 | 3 | 0 |
| tools/film/shoot.mjs | 4 | 0 | 0 | 1 | 0 |
| tools/film/titles.mjs | 2 | 0 | 0 | 0 | 0 |
| tools/lpc/cast.mjs | 0 | 0 | 2 | 0 | 0 |
| tools/online/bot.mjs | 0 | 0 | 0 | 2 | 0 |
| tools/online/bump.mjs | 0 | 0 | 0 | 2 | 0 |
| tools/online/bytes.mjs | 0 | 0 | 0 | 4 | 0 |
| tools/online/cap.mjs | 0 | 0 | 0 | 1 | 0 |
| tools/online/consent.mjs | 2 | 0 | 0 | 0 | 0 |
| tools/online/crowd.mjs | 0 | 0 | 0 | 9 | 0 |
| tools/online/extensions.mjs | 0 | 0 | 0 | 1 | 0 |
| tools/online/held.mjs | 4 | 0 | 3 | 0 | 0 |
| tools/online/hello.mjs | 5 | 0 | 3 | 0 | 0 |
| tools/online/lib.mjs | 1 | 1 | 0 | 3 | 0 |
| tools/online/listshot.mjs | 2 | 0 | 0 | 0 | 0 |
| tools/online/maps.mjs | 2 | 0 | 0 | 0 | 0 |
| tools/online/netcompare.mjs | 0 | 0 | 0 | 2 | 0 |
| tools/online/offer.mjs | 7 | 0 | 3 | 0 | 0 |
| tools/online/pagecrowd.mjs | 0 | 0 | 0 | 2 | 0 |
| tools/online/relay-rules.mjs | 0 | 0 | 0 | 1 | 0 |
| tools/online/relaydown.mjs | 2 | 0 | 1 | 4 | 0 |
| tools/online/relaysim.mjs | 0 | 0 | 0 | 2 | 0 |
| tools/online/sayfar.mjs | 1 | 0 | 1 | 0 | 0 |
| tools/online/states.mjs | 3 | 0 | 4 | 1 | 0 |
| tools/online/switch.mjs | 2 | 0 | 1 | 0 | 0 |
| tools/online/wheel.mjs | 4 | 0 | 1 | 0 | 0 |
| tools/perf/atlasworker.mjs | 1 | 1 | 0 | 0 | 0 |
| tools/perf/benchrun.mjs | 0 | 2 | 2 | 2 | 0 |
| tools/perf/bob.mjs | 1 | 0 | 0 | 3 | 0 |
| tools/perf/cpuprofile.mjs | 1 | 1 | 0 | 2 | 0 |
| tools/perf/crowdcheck.mjs | 1 | 0 | 0 | 3 | 0 |
| tools/perf/drawcpu.mjs | 1 | 0 | 1 | 4 | 0 |
| tools/perf/gamecheck.mjs | 1 | 0 | 0 | 5 | 0 |
| tools/perf/gridlock.mjs | 1 | 0 | 0 | 2 | 0 |
| tools/perf/hudlayers.mjs | 2 | 0 | 6 | 3 | 0 |
| tools/perf/loadtime.mjs | 3 | 2 | 3 | 2 | 0 |
| tools/perf/matdiff.mjs | 3 | 0 | 0 | 3 | 0 |
| tools/perf/memory.mjs | 7 | 0 | 1 | 4 | 0 |
| tools/perf/pausecheck.mjs | 1 | 0 | 0 | 3 | 0 |
| tools/perf/probe.js | 1 | 3 | 0 | 1 | 0 |
| tools/perf/pubfront.mjs | 1 | 0 | 0 | 4 | 0 |
| tools/perf/recrun.mjs | 2 | 0 | 1 | 4 | 0 |
| tools/perf/shaders.mjs | 6 | 0 | 0 | 4 | 0 |
| tools/perf/shotdiff.mjs | 4 | 0 | 1 | 4 | 0 |
| tools/perf/switchcost.mjs | 1 | 0 | 0 | 5 | 0 |
| tools/perf/terraincheck.mjs | 0 | 0 | 0 | 1 | 0 |
| tools/perf/tilehash.mjs | 1 | 0 | 0 | 1 | 0 |
| tools/radio-picker-shots.mjs | 5 | 0 | 3 | 1 | 0 |
| tools/release/smoke.mjs | 2 | 0 | 0 | 2 | 0 |
| tools/route-check/bot.js | 0 | 0 | 0 | 1 | 0 |
| tools/route-check/check.mjs | 1 | 0 | 0 | 2 | 0 |
| tools/route-check/drive.mjs | 0 | 0 | 0 | 2 | 0 |
| tools/route-check/page.js | 1 | 0 | 0 | 1 | 0 |
| tools/tape-icon-shots.mjs | 7 | 0 | 7 | 2 | 0 |
| tools/tapes-test.mjs | 11 | 0 | 6 | 2 | 0 |
| tools/tests/architecture-landmarks.mjs | 0 | 1 | 0 | 0 | 0 |
| tools/tests/driver-profile.mjs | 0 | 3 | 0 | 0 | 0 |
| tools/tests/gamepad-actions.mjs | 0 | 0 | 4 | 0 | 0 |
| tools/tests/infrastructure-profiles.mjs | 0 | 2 | 0 | 0 | 0 |
| tools/tests/landfill-fixtures.mjs | 0 | 2 | 0 | 0 | 0 |
| tools/tests/mission-hud.mjs | 0 | 0 | 3 | 0 | 0 |
| tools/tests/parametric-vehicles.mjs | 0 | 2 | 1 | 0 | 0 |
| tools/tests/player-vehicle-rigs.mjs | 0 | 3 | 0 | 0 | 0 |
| tools/tests/prop-tile-batches.mjs | 0 | 1 | 0 | 0 | 0 |
| tools/tests/pub-fronts.mjs | 0 | 1 | 0 | 0 | 0 |
| tools/tests/resource-manager.mjs | 0 | 2 | 0 | 0 | 0 |
| tools/tests/runtime-asset-inspector.mjs | 16 | 0 | 58 | 0 | 0 |
| tools/tests/runtime-bridge.mjs | 1 | 0 | 0 | 0 | 0 |
| tools/tests/runtime-bus-appearance.mjs | 1 | 0 | 0 | 9 | 0 |
| tools/tests/runtime-cockpit-projection.mjs | 1 | 0 | 0 | 0 | 0 |
| tools/tests/runtime-cuto-passage.mjs | 4 | 0 | 0 | 2 | 0 |
| tools/tests/runtime-diagnostics.mjs | 2 | 0 | 1 | 0 | 0 |
| tools/tests/runtime-foot.mjs | 0 | 0 | 0 | 4 | 0 |
| tools/tests/runtime-gameplay-data.mjs | 1 | 4 | 0 | 0 | 0 |
| tools/tests/runtime-menu-first-flow.mjs | 12 | 0 | 2 | 0 | 0 |
| tools/tests/runtime-startmap.mjs | 14 | 2 | 8 | 2 | 0 |
| tools/tests/runtime-startup-options.mjs | 1 | 0 | 2 | 0 | 0 |
| tools/tests/runtime-two-wheeler-access.mjs | 0 | 0 | 0 | 1 | 0 |
| tools/tests/runtime-vespa-reentry.mjs | 8 | 0 | 7 | 0 | 0 |
| tools/tests/runtime-wheelie.mjs | 1 | 0 | 0 | 0 | 0 |
| tools/tests/texture-engine.mjs | 0 | 2 | 0 | 0 | 0 |
| tools/tests/two-wheel-riders.mjs | 0 | 3 | 0 | 0 | 0 |
| tools/tests/two-wheel-traffic.mjs | 0 | 1 | 0 | 0 | 0 |
| tools/tests/ui-components.mjs | 0 | 0 | 18 | 0 | 15 |
| tools/tests/ui-settings.mjs | 0 | 2 | 1 | 0 | 0 |
| tools/tests/vehicle-runtime-transfer.mjs | 0 | 1 | 0 | 0 | 0 |
| tools/tree_cost.mjs | 1 | 0 | 0 | 5 | 0 |
| tools/wanderer-mission-test.mjs | 2 | 0 | 0 | 1 | 0 |
| tools/wanderer-promo-test.mjs | 8 | 0 | 3 | 1 | 0 |
| tools/wanderer-shot.mjs | 0 | 0 | 0 | 2 | 0 |

## Known constraints and remaining work

- `src/loading-tips.js` is intentionally a standalone classic script, active before the game bundle; importing the engine there would compromise the existing loading path.
- Review each match and its callers before migrating: canvas textures and world input are not necessarily UI components.
- No migration, deletion, bundle comparison, browser interaction benchmark, or reduction target is established by this inventory.
- Measure production startup and first playable frame separately, and verify desktop, touch, keyboard and gamepad behavior before calling the integration complete.
## Baseline measurements

On 2026-12-02, the production build reported 5,427.7 KB raw and 1,850.5 KB gzip across the app bundle and 68 chunks. Critical CSS was 85.8 KB inline; lazy CSS was 11.5 KB garage, 49.7 KB runtime and 10.4 KB online. These are build outputs, not a before/after comparison. Menu interaction, first playable frame, DOM writes, layout, repaint and listener counts have not been measured in this inventory.

## Candidate classification in progress

The original list above is a lexical scan. The table below records a first classification, not a claim that every caller or every UI implementation has been migrated. Partial candidates still require a detailed review; specialized classifications do not imply their surrounding controls are complete.

| Candidate | Classification | Reason |
| --- | --- | --- |
| assets/peds/atlas.js | Not UI | Asset generation or relay tests; not a game UI component. |
| assets/peds/model.js | Not UI | Asset generation or relay tests; not a game UI component. |
| assets/peds/raster.js | Not UI | Asset generation or relay tests; not a game UI component. |
| assets/traffic/carretto-art.js | Not UI | Asset generation or relay tests; not a game UI component. |
| assets/traffic/models.js | Not UI | Asset generation or relay tests; not a game UI component. |
| relay-worker/test/lib.mjs | Not UI | Asset generation or relay tests; not a game UI component. |
| relay-worker/test/load.mjs | Not UI | Asset generation or relay tests; not a game UI component. |
| relay-worker/test/save-e2e.mjs | Not UI | Asset generation or relay tests; not a game UI component. |
| relay-worker/test/tables-load.mjs | Not UI | Asset generation or relay tests; not a game UI component. |
| relay-worker/test/tlib.mjs | Not UI | Asset generation or relay tests; not a game UI component. |
| relay-worker/test/v3-e2e.mjs | Not UI | Asset generation or relay tests; not a game UI component. |
| src/achievements.js | Integrated | Uses shared UI primitives for the UI work reviewed in this phase. |
| src/architecture/schema.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/atlas-layers.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/atlas-task.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/audio-recover.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/buildings.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/call-card.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/city-audio.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/cloud-save.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/cockpit-display.js | Specialized | Startup-independent or specialized graphics, diagnostics, viewport or lifecycle. |
| src/core.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/danger-hud.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/danger.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/daynight.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/diagnostics/bench.js | Specialized | Startup-independent or specialized graphics, diagnostics, viewport or lifecycle. |
| src/diagnostics/coords.js | Integrated | Uses shared UI primitives for the UI work reviewed in this phase. |
| src/diagnostics/gl-recorder.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/diagnostics/rec.js | Specialized | Startup-independent or specialized graphics, diagnostics, viewport or lifecycle. |
| src/direction-signs.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/discarica.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/drunk.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/engine-lean.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/event-hud.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/fence-profile.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/food-vendors.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/foot-debug.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/friend-stops.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/gags.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/gamepad.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/gardens.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/glcontext.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/hero-facades.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/horn.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/hud.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/job-delivery.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/job-hit.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/job-quiet.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/job-roadworks.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/job-wanderer.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/landmarks.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/landmarks/painted-church-schema.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/landmarks/painted-church.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/lang.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/lmc-kit.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/lmc-piazza.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/loading-tips.js | Specialized | Startup-independent or specialized graphics, diagnostics, viewport or lifecycle. |
| src/main.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/minimap.js | Specialized | Startup-independent or specialized graphics, diagnostics, viewport or lifecycle. |
| src/missions-night.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/missions.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/mobile.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/online/online.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/online/panel.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/online/wheel.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/pedestrians.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/perf.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/playlog.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/police.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/props.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/props/physics.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/props/tile-batches.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/props/vegetation-geometry.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/pub-fronts.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/pub-notes.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/pubs.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/quays.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/radio.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/ramps.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/rave.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/remotes.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/resource-manager.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/roadwear.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/sea.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/shouts.js | Specialized | Startup-independent or specialized graphics, diagnostics, viewport or lifecycle. |
| src/signage/engine.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/signage/graphics.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/stadium-audio.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/stadium-ball.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/stadium-crowd.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/stadium-fruit.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/startmap.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/suca.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/tapes.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/tasks.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/texture-engine.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/traffic.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/trams.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/transition.js | Specialized | Startup-independent or specialized graphics, diagnostics, viewport or lifecycle. |
| src/tree-detail.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/ui.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/ui/components.js | Integrated | Shared UI Engine implementation. |
| src/ui/menu.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/ui/settings.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/ui/startup-drive.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/ui/startup-menu.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/ui/startup-options.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/ui/theme.js | Integrated | Shared UI Engine implementation. |
| src/vehicles/appearance-engine.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/vehicles/driver-compose.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/vehicles/driver.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/vehicles/garage-entry.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/vehicles/garage-scene.js | Specialized | Startup-independent or specialized graphics, diagnostics, viewport or lifecycle. |
| src/vehicles/garage-ui.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/vehicles/garage.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/vehicles/parametric-vehicles.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/vehicles/plate-generator.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/vehicles/vehicle-art.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/vehicles/vehicle-audio.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/vehicles/vehicle-events.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/vehicles/vehicle-models.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/vehicles/vehicle-prompt.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/vehicles/vehicle-rig-data.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/vehicles/vehicle.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/version.js | Integrated | Uses shared UI primitives for the UI work reviewed in this phase. |
| src/viewport.js | Specialized | Startup-independent or specialized graphics, diagnostics, viewport or lifecycle. |
| src/wall-paint.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/wall-tex.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/wallet-hud.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| src/wanderer.js | Not UI | Canvas textures or world rendering; review any embedded diagnostics separately. |
| src/work-pool.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/worker.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| src/world.js | Not UI | Gameplay, input, resource, audio or data behavior rather than a UI component. |
| tools/asset-inspector-composition.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| tools/asset-inspector.js | Partial / candidate | UI present; see subsystem notes and remaining callers before considering complete. |
| tools/bridge-steps.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/camera-audit.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/enginebench.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/measure.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/pedestrian-smoke.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/perfsim.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/playlogcheck.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/profile.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/racebot.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/runtime/loader.js | Specialized | Startup-independent or specialized graphics, diagnostics, viewport or lifecycle. |
| tools/build/scene-probe.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/scenestats.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/shots.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/signage-sample.js | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/signage-smoke.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/signage-survey.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/spotbench.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/vehicle-inspector-shots.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/vehicle-lifecycle-smoke.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/build/waterfall.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/cassette-ui-stations.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/cassette-ui-test.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/devicefarm/pkg/bench.js | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/faith_shoot.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/film/shoot.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/film/titles.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/lpc/cast.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/bot.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/bump.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/bytes.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/cap.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/consent.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/crowd.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/extensions.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/held.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/hello.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/lib.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/listshot.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/maps.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/netcompare.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/offer.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/pagecrowd.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/relay-rules.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/relaydown.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/relaysim.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/sayfar.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/states.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/switch.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/online/wheel.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/atlasworker.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/benchrun.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/bob.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/cpuprofile.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/crowdcheck.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/drawcpu.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/gamecheck.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/gridlock.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/hudlayers.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/loadtime.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/matdiff.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/memory.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/pausecheck.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/probe.js | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/pubfront.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/recrun.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/shaders.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/shotdiff.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/switchcost.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/terraincheck.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/perf/tilehash.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/radio-picker-shots.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/release/smoke.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/route-check/bot.js | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/route-check/check.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/route-check/drive.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/route-check/page.js | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tape-icon-shots.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tapes-test.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/architecture-landmarks.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/driver-profile.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/gamepad-actions.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/infrastructure-profiles.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/landfill-fixtures.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/mission-hud.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/parametric-vehicles.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/player-vehicle-rigs.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/prop-tile-batches.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/pub-fronts.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/resource-manager.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/runtime-asset-inspector.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/runtime-bridge.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/runtime-bus-appearance.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/runtime-cockpit-projection.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/runtime-cuto-passage.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/runtime-diagnostics.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/runtime-foot.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/runtime-gameplay-data.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/runtime-menu-first-flow.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/runtime-startmap.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/runtime-startup-options.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/runtime-two-wheeler-access.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/runtime-vespa-reentry.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/runtime-wheelie.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/texture-engine.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/two-wheel-riders.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/two-wheel-traffic.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/ui-components.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/ui-settings.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tests/vehicle-runtime-transfer.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/tree_cost.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/wanderer-mission-test.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/wanderer-promo-test.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |
| tools/wanderer-shot.mjs | Not UI | Test, benchmark, capture or automation harness; not a game UI component. |

Classification counts: Not UI: 202, Integrated: 5, Partial / candidate: 31, Specialized: 10.
## Integration progress at 50dcef8

This is an intermediate audit, not completion of the adoption mandate. The classification above is a first pass: 31 UI candidates remain partial or require detailed review, and remaining compatible callers have not all been migrated. The dependency `ws` is a development-only transitive dependency of `puppeteer-core`; its locked version was updated from 8.22.1 to 8.23.1 within Puppeteer's existing `^8.22.0` range, and npm audit then reported zero vulnerabilities. The vulnerable WebSocket path was used by browser automation rather than the shipped game bundle.

The table compares Git blob bytes at `da67886` and `50dcef8` for the named files, excluding tests and the shared engine. Negative reduction means growth. It does not claim that whole features were reduced by the stated percentages.

| Area and changed files | Shared UI usage and replaced code | Bytes before → after | Reduction | Verification so far |
| --- | --- | ---: | ---: | --- |
| Menu, settings, start map and garage: `ui.js`, `ui/menu.js`, `ui/settings.js`, `ui/startup-drive.js`, `startmap.js`, `vehicles/garage-ui.js` | Shared localization, welcome and lightweight element helpers; removed duplicated localization and five Welcome listeners; close releases map listeners and its own subscription | 206,562 → 208,267 | -0.83% | Menu/settings Node tests; Chrome Menu First, keyboard and emulated touch on the updated build |
| HUD and missions: `achievements.js`, `call-card.js`, `drunk.js`, `event-hud.js`, `hud.js`, `job-wanderer.js`, `police.js`, `stadium-ball.js`, `vehicles/vehicle.js`, `vehicles/vehicle-prompt.js`, `wallet-hud.js` | Shared lightweight primitives and structured result data replace dynamic result HTML; notification, call, stadium and police nodes are reused; nitro writes only on state changes | 204,232 → 205,921 | -0.83% | Mission reference traces, 490 rig tests, and targeted Chrome event/controls tests |
| Multiplayer, recovery and controls: `gamepad.js`, `glcontext.js`, `mobile.js`, `online/panel.js`, `online/wheel.js`, `version.js` | Shared primitives and delegated wheel listener; touch state writes only for changed pads | 53,032 → 53,253 | -0.42% | Chrome multiplayer, recovery, controller and emulated multi-touch tests; gamepad Node tests |
| Diagnostics: `diagnostics/coords.js` | Shared element/text operations and stylesheet replace inline static styling | 2,845 → 2,658 | 6.57% | Chrome computed styles match at desktop, compact landscape and portrait |
| Resource lifecycle: `resource-manager.js` | Fix cancelled request reacquisition and stale cache race | 5,604 → 5,727 | -2.19% | Resource manager Node tests |
| Asset Inspector: `tools/asset-inspector.js`, `tools/asset-inspector-composition.js`, `tools/asset-inspector.html` | Shared text and two delegated listeners replace twelve control listeners; fixed styling moved to CSS | 40,461 → 40,583 | -0.30% | Targeted Chrome inspector and model-composition tests |

Across the 25 changed application JavaScript files under `src`, Git blob bytes increased from 472,275 to 475,826 and lines from 7,076 to 7,125. The shared engine (`components.js` and `theme.js`) increased from 35,021 to 35,737 bytes and from 857 to 879 lines. Two changed CSS files increased from 52,883 to 53,136 bytes and 574 to 576 lines. No JSON source files changed. These totals include lifecycle and safety fixes; they do not achieve the requested net application JavaScript reduction or the 20–30% target. No obsolete application file was removed in these groups. Tests are excluded from those area totals.

Across all tracked `.js`/`.mjs` files including tests and build tools, the count/bytes/lines changed from 582 / 18,674,822 / 121,753 to 587 / 18,715,523 / 122,348. Tracked CSS changed from 14 / 211,127 / 2,255 to 14 / 211,380 / 2,257; tracked JSON remained 1,418 / 151,063,381 / 105,417. Git blob bytes avoid checkout line-ending differences. Generated catalogs and production bundles must be assessed separately; the asset compiler verified deterministic catalog output, and this work did not intentionally change catalog data.

Targeted mutation evidence is narrower than a full performance audit: the nitro test avoids three unchanged class writes per frame (360 over 120 idle frames); the touch test observes zero attribute writes for an unchanged move and two when moving between pads; the event HUD test observes no ledger or progress mutations when only the clock changes. The inspector changes twelve control listeners to two. Layout, repaint, heap, private memory, CPU and frame-time P95/P99 have not yet been measured as paired HUD workloads. Physical mobile devices have not been tested.

Remaining work includes complete caller-by-caller review and UI migrations, net code reduction, the full Chrome suite against the final build, direct in-game visual review of all migrated interfaces, and the missing paired performance measurements. Specialized Canvas/Three.js rendering, simulated input, world-projected balloons and the standalone early loading tips should remain independent where there is no shared UI benefit.

## Closing snapshot at 5291e75

This snapshot includes the later Garage, mission, radio, vehicle and engine work. It remains an incomplete adoption: the outstanding UI candidates and final performance acceptance criteria have not all been resolved. All percentages below compare the exact listed changed source-file groups at `da67886` and `5291e75`; a negative reduction denotes growth. The shared engine and tests are excluded from the application groups and counted separately.

| Subsystem and changed files | Consolidation and removed code | Git bytes before → after | Reduction | Evidence |
| --- | --- | ---: | ---: | --- |
| Menu and Garage: `startmap.js`, `ui.js`, `ui/menu.js`, `ui/settings.js`, `ui/startup-drive.js`, `ui/startup-menu.js`, `vehicles/garage-entry.js`, `vehicles/garage-ui.js` | Shared localization, Welcome, tabs and keyboard navigation; duplicate listeners/repaints removed; Garage header, statistics and tabs reused | 217,383 → 220,089 | -1.24% | Node menu/settings tests; Chrome Menu First, keyboard, touch emulation and three-viewport Garage comparisons |
| HUD and missions: `achievements.js`, `call-card.js`, `drunk.js`, `event-dump.js`, `event-fares.js`, `event-horns.js`, `event-hud.js`, `event-hunts.js`, `event-penna.js`, `event-rave.js`, `hud.js`, `job-delivery.js`, `job-festino.js`, `job-hit.js`, `job-pedalo.js`, `job-quiet.js`, `job-wanderer.js`, `mission-director.js`, `missions.js`, `police.js`, `stadium-ball.js`, `vehicles/vehicle-events.js`, `vehicles/vehicle-prompt.js`, `vehicles/vehicle.js`, `wallet-hud.js` | Shared text/element primitives; result-card wrapper and repeated defaults removed; common distance formatter; persistent notifications and partial indicator updates | 471,203 → 472,062 | -0.18% | Historical mission traces, HUD and rig tests; targeted Chrome notification, result, vehicle and reopening tests |
| Controls and system: `gamepad.js`, `glcontext.js`, `main.js`, `mobile.js`, `online/online.js`, `online/panel.js`, `online/wheel.js`, `version.js` | Shared controls and delegated events; repeated action visibility writes removed; local test coverage retained for previously completed online work | 208,478 → 208,024 | 0.22% | Gamepad/vehicle Node tests, Chrome foot/touch/recovery tests; online work stopped at user request |
| Diagnostics and resources: `diagnostics/coords.js`, `resource-manager.js` | Shared text/element and stylesheet; cancellation/reacquisition race corrected | 8,449 → 8,385 | 0.76% | Resource-manager Node tests; coordinate CSS compared on desktop, landscape and portrait |

Across all 43 changed application JS files above, source increased from **905,513 to 908,560 bytes** and from 12,969 to 13,036 lines. The shared `components.js` and `theme.js` together changed from 35,021 to 35,012 bytes and 857 to 866 lines; the duplicate layout helper was removed and seven layout properties are written once instead of twice. The five changed CSS files fell from 86,718 to 86,631 bytes and from 902 to 899 lines. No JSON source changed and no application file became obsolete. The net JS-reduction and 20–30% goals were **not reached**.

All tracked `.js`/`.mjs` files including tests and build tools changed from 582 files / 18,674,822 bytes / 121,753 lines to 592 / 18,740,342 / 122,743. Tracked CSS changed from 14 / 211,127 / 2,255 to 14 / 211,040 / 2,252; tracked JSON stayed at 1,418 / 151,063,381 / 105,417. Git blob bytes are used throughout to avoid checkout line-ending differences. Generated catalogs stayed current under `assets.mjs --check`.

The `5291e75` production build reported 5,425.7 KB raw and 1,851.2 KB summed per-file gzip for the application and 68 chunks, versus the separately rebuilt `da67886` baseline's 5,427.7 KB and 1,850.6 KB. Critical CSS was 85.6 KB versus 85.8 KB; lazy Garage 11.5 KB in both, runtime 49.8 versus 49.7 KB, and online 10.4 KB in both. The earlier paired HUD, startup, memory and frame-time measurements in [PERFORMANCE-BASELINE.md](PERFORMANCE-BASELINE.md) used an intermediate worktree snapshot, not this exact final revision.

The Garage test observed 15 → 1 header rebuilds for random customization after batching, and later retained the header and statistic nodes across unchanged repaint operations. The radio test preserved icon nodes across unchanged events. The hidden nitro test observed 121 → 0 writes over 120 hidden frames and checked the latest value on reopening. These are targeted observations, not comprehensive CPU or paint guarantees. Existing specialized Canvas textures, map rendering, projected world balloons, gesture handling and pre-bundle loading tips remain because their rendering or lifecycle differs from generic UI; other partial UI callers and dynamic templates still need review and migration.

Validation on the `5291e75` source/build: production build, complete non-browser JavaScript suite, `assets.mjs --check`, and npm audit passed; Python ran 88 tests successfully, including one skipped and optional NumPy unavailable. Chrome targeted tests passed for achievements, coordinate style, event HUD and notices, vehicle fade, radio, startup options and the full Menu First route including keyboard, Garage, repeated map open/close and emulated touch. Garage before/after screenshots were also inspected at 1280×720, 844×390 and 390×844; physical mobile devices were not tested. The aggregate `test-engine.mjs --browser` was deliberately stopped before additional multiplayer checks after the user requested leaving multiplayer alone; it must not be reported as a complete pass. A previous `runtime-foot` run failed intermittently on a palm collision, and two later reruns passed without establishing the cause. The UI migration and performance acceptance remain incomplete.

#!/usr/bin/env bash
# From the project root, pass a local debug-enabled build and optionally
# the pre-packing render source directory for the asphalt pixel comparison.
set -eu
build=${1:?Usage: bash tools/bench/city-review.sh BUILD [OLD_RENDER_DIR]}
test -f "$build/index.html" || { echo "No build at $build" >&2; exit 2; }
shift
logs=$(mktemp -d "${TMPDIR:-/tmp}/palermo-checks.XXXXXXXX")
printf 'Logs in %s\n' "$logs"
passed=0
failed=0
check() {
  local name="$1"
  shift
  if "$@" >"$logs/$name.log" 2>&1; then
    passed=$((passed+1))
    echo "pass $name"
  else
    failed=$((failed+1))
    echo "fail $name ($logs/$name.log)" >&2
  fi
}
for n in camera-sides pedestrian-heading race-coach race-verge slope far-pending hunt-instances canopies ground-guide signage-markings harbour-dock dock-tide boat-view sky-stream building-villas building-index scrub-view district-sample driver-grid event-proximity work-zone-query stop-weeds building-vaults building-coast building-roof-kit forecourts market-models market-routes pool-transfer river-strip vehicle-detail vehicle-screen-lod vehicle-surface street-body wheel-motion atlas-mips balcony-detail newbookclub newbookclub-atlas; do
 check "$n" node tools/tests/$n.mjs
done
check crowd-wardrobe node tools/tests/crowd-wardrobe.mjs
check tag-atlas tools/release/withbrowser.sh node tools/bench/tag-atlas.mjs
check tile-prep node tools/tests/tile-prep.mjs "$build"
for n in roccella-depot sant-agata mission-cargo piazza-cappuccini mondello-harbour ficus tree-lod building-upper-details building-shop-order building-shop-bays tree-accent crowd-dyes building-workshops landmark-base-materials food-pickups pub-pickups building-estates building-parapets cloud-weather far-vegetation hills-rock landmark-skyline scrub-atlas sea-surface sports-grounds wind-litter discarica-scene garden-surfaces terraces storefronts magione-stage rave-stops peripheral-landmarks; do
 check "$n" tools/release/withbrowser.sh node tools/tests/$n.mjs
done
for n in pedestrian-portrait sound-cargo freight marina ramps tram wall-paint bridge-index bridge-caps expressway roadworks tour-shops; do
 check "$n" tools/release/withbrowser.sh node tools/build/$n-smoke.mjs
done
check texture-delivery tools/release/withbrowser.sh node tools/bench/texture-delivery.mjs "$build"
check lighting-reentry tools/release/withbrowser.sh node tools/bench/lighting-reentry.mjs "$build"
check inventory tools/release/withbrowser.sh node tools/perf/visual-inventory.mjs
check sprites tools/release/withbrowser.sh node tools/bench/sprite-sheets.mjs "$build"
check wall-joins tools/release/withbrowser.sh node tools/build/wall-joins-smoke.mjs
check mall-entrances tools/release/withbrowser.sh node tools/tests/mall-entrances.mjs
check fences tools/release/withbrowser.sh node tools/build/fence-detail-smoke.mjs --tiles
check store-door tools/release/withbrowser.sh node tools/bench/store-entrance.mjs "$build"
check signage-detail tools/release/withbrowser.sh node tools/build/signage-detail-smoke.mjs
check billboard-stream tools/release/withbrowser.sh node tools/bench/billboard-stream.mjs "$build"
check chase-wall tools/release/withbrowser.sh node tools/bench/chase-wall.mjs "$build"
check newbookclub-street tools/release/withbrowser.sh node tools/tests/newbookclub-street.mjs "$build"
check trees tools/release/withbrowser.sh node tools/bench/tree-transitions.mjs "$build"
check distant-groves tools/release/withbrowser.sh node tools/bench/distant-groves.mjs "$build"
check giafar-deck tools/release/withbrowser.sh node tools/tests/giafar-deck.mjs "$build" "$logs/giafar-deck"
check peranni-market tools/release/withbrowser.sh node tools/tests/peranni-market.mjs "$build" "$logs/market"
check peranni-street tools/release/withbrowser.sh node tools/tests/peranni-street.mjs "$build"
check monreale-street tools/release/withbrowser.sh node tools/tests/monreale-street.mjs "$build"
check parking-clearance node tools/tests/parking-clearance.mjs
check terrain-parts node tools/bench/terrain-parts.mjs
check terrain-fields tools/release/withbrowser.sh node tools/bench/terrain-fields.mjs "$build"
check ground node tools/bench/coarse-ground.mjs
check facade-uploads tools/release/withbrowser.sh node tools/bench/facade-uploads.mjs "$build"
check ground-air tools/release/withbrowser.sh node tools/bench/ground-views.mjs "$build" --air
check far-packing tools/release/withbrowser.sh node tools/bench/ground-views.mjs "$build" --far
check far-air-packing tools/release/withbrowser.sh node tools/bench/ground-views.mjs "$build" --air --far
check ground-strips tools/release/withbrowser.sh node tools/bench/ground-views.mjs "$build" --air --strips
check ground-street-packing tools/release/withbrowser.sh node tools/bench/ground-views.mjs "$build" --packing
check ground-packing tools/release/withbrowser.sh node tools/bench/ground-views.mjs "$build" --air --packing
check pedine tools/release/withbrowser.sh node tools/perf/foro-posts.mjs "$build" "$logs/pedine" 13 --levels --surface
check boats tools/release/withbrowser.sh node tools/bench/boat-views.mjs "$build"
check palm-fronds tools/release/withbrowser.sh node tools/tests/palm-fronds.mjs
check shipyard-halls tools/release/withbrowser.sh node tools/tests/shipyard-halls.mjs
check beach-shore tools/release/withbrowser.sh node tools/build/beach-shore-smoke.mjs "$build"
check planting-mask node tools/tests/planting-mask.mjs
check rubble-scale tools/release/withbrowser.sh node tools/bench/rubble-scale.mjs "$build"
check furniture-tiers tools/release/withbrowser.sh node tools/bench/furniture-tiers.mjs "$logs/furniture"
check motorway-median tools/release/withbrowser.sh node tools/bench/motorway-median.mjs "$build"
check ferrata python3 -B tools/ground_ferrata.py
check pezzingoli python3 -B tools/ground_pezzingoli.py
check belgio-west python3 -B tools/ground_belgio_west.py
check tram-clearance tools/release/withbrowser.sh node tools/tests/tram-clearance.mjs "$build"
check parked-walkers tools/release/withbrowser.sh node tools/bench/parked-walkers.mjs "$build"
check hillside-floors tools/release/withbrowser.sh node tools/bench/hillside-floors.mjs
check belgio python3 tools/ground_belgio.py
check monreale python3 -B tools/ground_monreale.py
check morvillo python3 -B tools/ground_morvillo.py
check a29 python3 -B tools/ground_a29.py
check prickly-pear tools/release/withbrowser.sh node tools/bench/prickly-pear.mjs "$build"
check planting-street tools/release/withbrowser.sh node tools/tests/planting-street.mjs "$build"
check cabin-view tools/release/withbrowser.sh node tools/tests/cabin-view.mjs
check cabin-cameras tools/release/withbrowser.sh node tools/bench/cabin-cameras.mjs "$build"
for n in remote-sheet heli ship beach-furniture lamp-hardware pedalo-geometry festino-cart furniture-atlas signal-head collection-bin; do
 check "$n" tools/release/withbrowser.sh node tools/build/$n-smoke.mjs
done
check race-staging tools/release/withbrowser.sh node tools/bench/race-staging.mjs "$build"
check night-spectators tools/release/withbrowser.sh node tools/bench/night-spectators.mjs "$build"
check traffic-pools node tools/tests/traffic-pools.mjs
check traffic-uploads tools/release/withbrowser.sh node tools/bench/traffic-uploads.mjs "$build"
check parked-buffers node tools/tests/parked-buffers.mjs
check parked-pixels tools/release/withbrowser.sh node tools/bench/parked-pixels.mjs
check wing-trails node tools/tests/wing-trails.mjs
check tyre-smoke tools/release/withbrowser.sh node tools/tests/tyre-smoke.mjs
for n in discarded-props roadwear sea-splashes sea-wake barbera-details canotto-wash night-props; do
 check "$n" tools/release/withbrowser.sh node tools/tests/$n.mjs
done
check bus-stop tools/release/withbrowser.sh node tools/build/bus-furniture-smoke.mjs
check journal tools/release/withbrowser.sh node tools/bench/journal-check.mjs "$build" "$logs/journal"
check driver-out tools/release/withbrowser.sh node tools/bench/journal-art.mjs "$build" "$logs/driver-out" autista
check garage-cards tools/release/withbrowser.sh node tools/bench/garage-cards.mjs "$build" "$logs/cards" --check
check garage-touch tools/release/withbrowser.sh node tools/bench/garage-cards.mjs "$build" "$logs/touch" --check --touch
check tape-face tools/release/withbrowser.sh node tools/tests/tape-face.mjs
check pub-notes node tools/tests/pub-notes.mjs
check stadium-fruit node tools/tests/stadium-fruit.mjs
check tile-drive node tools/tests/tile-drive.mjs
check pub-canvas tools/release/withbrowser.sh node tools/tests/pub-canvas.mjs
check venue-recovery tools/release/withbrowser.sh node tools/tests/venue-recovery.mjs
check slap-art tools/release/withbrowser.sh node tools/tests/slap-art.mjs
check sciarra-reply tools/release/withbrowser.sh node tools/tests/sciarra-reply.mjs "$build"
for n in driver-compose garage-friends; do check "$n" tools/release/withbrowser.sh node tools/tests/$n.mjs; done
check parking-kerb tools/release/withbrowser.sh node tools/bench/parking-kerb.mjs "$build"
check breakwater tools/release/withbrowser.sh node tools/bench/breakwater.mjs "$build"
check litter-ground node tools/tests/litter-ground.mjs
check litter-slopes tools/release/withbrowser.sh node tools/bench/litter-slopes.mjs "$build" "$logs/litter"
check hill-paths node tools/tests/hill-paths.mjs
check track-dust tools/release/withbrowser.sh node tools/bench/track-dust.mjs "$build"
check ciraulo-grade python3 tools/ground_ciraulo.py
check regione-grade python3 tools/ground_regione.py
check arenella tools/release/withbrowser.sh node tools/bench/arenella.mjs "$build"
check quay-paving tools/release/withbrowser.sh node tools/bench/quay-paving.mjs "$build"
check savoia tools/release/withbrowser.sh node tools/bench/savoia.mjs "$build"
check pole-setback tools/release/withbrowser.sh node tools/tests/pole-setback.mjs "$build"
check luparello python3 tools/ground_luparello.py
check mask-candidates node tools/bench/mask-candidates.mjs
check vehicle-art tools/release/withbrowser.sh node tools/tests/vehicle-art-generators.mjs
check tape-collection tools/release/withbrowser.sh node tools/bench/tape-collection.mjs "$build"
check packed-wardrobe tools/release/withbrowser.sh node tools/tests/driver-compose.mjs --packed "$build"
check packaged-art node tools/tests/packaged-art.mjs "$build"
check rain-views tools/release/withbrowser.sh node tools/bench/rain-views.mjs "$build"
check asphalt-pack node tools/tests/asphalt-pack.mjs
check asphalt-views tools/release/withbrowser.sh node tools/bench/asphalt-views.mjs "$@"
check loading-preview tools/release/withbrowser.sh node tools/tests/loading-preview.mjs
check map-views tools/release/withbrowser.sh node tools/tests/map-views.mjs
echo "$passed passed, $failed failed"
test "$failed" -eq 0

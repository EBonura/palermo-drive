# Palermo reconstruction

From the repository root, with the world tiles present, run
`node tools/reconstruction/run.mjs --write` to regenerate and
`node tools/reconstruction/run.mjs` to validate. Both refresh the ignored
review list in data/reconstruction/geometry.json. The height scan counts
city records. The façade scan deduplicates building IDs, filters by type
and area, and uses existing roof minus ground estimates. Its eligible count
is an upper bound. The renderer excludes special materials and landmarks.

* Review a flagged low wing against a street view. For a confirmed shared
  roof add evidence and both survey hashes to geometry-reviews.json. The
  generator refuses ambiguous edges, changed surveys and chained corrections.
* Add exceptions for individual façades in src/buildings/viale-specs.js.
  Check the actual wall direction, side streets, both detail levels and
  height from pavement before accepting an edit. Existing authored façades
  take priority over the 256 m profile. The profile cannot infer a storefront.
* The binary build assigns nearby shop points to walls before encoding.
  Source builds match on demand. The shop tests cover orientation and packing.

## Local visual review

Keep photographs, access tokens and camera manifests outside Git and game
assets. See docs/sources/mapillary.md. Use a local JSON array in
data/reconstruction/refs.json. Each entry needs a unique id, file (relative
to repo root), name, author, date, Mapillary image URL (app/?pKey=digits),
game x and z in metres and yaw in radians from +Z toward +X. Optional fields
are h (eye height), pitch (radians), fov (horizontal degrees) note and focus (type of intervention).
Repeat **both** shots after editing any camera. The reference lens can differ.
Use two separate packaged sites and install the existing build dependencies.

```sh
q=data/reconstruction
out="$q/gallery"
GITHUB_RUN_NUMBER=local-city node tools/build/build.mjs --env=stg --out="$q/site"
for side in before after; do
  root=dist-stg
  if [ "$side" = after ]; then root="$q/site"; fi
  tools/release/withbrowser.sh node tools/reconstruction/capture.mjs "$q/refs.json" "$root" "$out" "$side" || exit 1
done
for tag in staging candidate; do
  root=dist-stg
  if [ "$tag" = candidate ]; then root="$q/site"; fi
  tools/release/withbrowser.sh node tools/perf/benchrun.mjs --q 'bs=maqueda,foro,scalea,regione,roma&bd=maqueda,foro,scalea,regione,roma&benchaa=0&bv=sh0&p2p=off' --out "$q" --cpu 3 --v --root "$root" --tag "$tag" || exit 1
done
node tools/reconstruction/report.mjs "$q/refs.json" "$out"
tools/release/withbrowser.sh node tools/reconstruction/report.test-browser.mjs "$out/index.html"
```

Run benchmarks sequentially on an otherwise idle machine. The comparison
flags a drop over 1 FPS, a p95 increase over 2 ms, an increase over 1 ms of mean JS time, or more than five extra
long frames. Repeat flagged routes and verify on real hardware before release.
Do not compare reports from different resolutions or mismatched endpoints.

For a second control run use the staging command with tag baseline2. The
report includes it after the candidate, without discarding the first run.
Keep all three files from the same test session. For a slow-loading frame
set PD_CAPTURE_SETTLE_MS=6500 and capture both sides again with the same
optional trailing comma-separated list of camera IDs.

## Frontage and roof comparison

The two reviewed manifests in this folder contain only public credits and
game coordinates. Photos remain local. Keep any new raw surveys outside Git.
Run the following after capturing the 26 palermo-views.json pairs.
Use the same capture commands with roof-views.json for the six aerial pairs.
The extra panels appear when their inputs are present.

```sh
node tools/reconstruction/coverage.mjs > "$q/coverage.json"
tools/release/withbrowser.sh node tools/reconstruction/compare-shops.mjs "$out" 7f0f6dda
```

Use the results directory containing coverage.json as the third report argument.
The pavement layer shows touched 500 m tiles. Each gold roof square is the
centre of a footprint with a new estimate. No extra data is requested in play.

Use train-views.json with capture.mjs on both builds. In debug mode a
train camera sets the timetable for the shot. Run train-audit.mjs and
node --test tools/reconstruction/train-motion.test.mjs to verify routes.
Use tools/release/withbrowser.sh with node tools/reconstruction/train-perf.mjs
and the packaged game folder to compare stationary cameras with moving
trains hidden and visible. Use the same wrapper with train-clip.mjs BUILD
and an output path ending in arrival.mp4 inside the report directory.
The clip uses fixed steps and must never be used to estimate frame rates.

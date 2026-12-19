#!/bin/bash
# bash tools/bench/hotspots.sh OUTPUT [NUMBER_OF_CELLS]
# Only anonymous cell totals leave BigQuery. Keep the same paths across builds.
set -euo pipefail
cd "$(dirname "$0")/../.."
out=${1:?Specify a new run directory}
mkdir -p "$out"
export CLOUDSDK_ACTIVE_CONFIG_NAME=palermo-drive
if [[ ! -s "$out/routes.json" ]]; then
  bq --project_id=palermo-drive-bonnie --location=europe-west8 --format=json query --use_legacy_sql=false --maximum_bytes_billed=200000000 --quiet <tools/bench/hotspots.sql > "$out/cells.json"
  python3 -B tools/bench/hotspots.py "$out/cells.json" > "$out/routes.json"
fi
keys=()
i=0
failed=0
for route in $(node -e 'console.log(Object.keys(JSON.parse(require("fs").readFileSync(process.argv[1]))).slice(0,Number(process.argv[2])).join(" "))' "$out/routes.json" "${2:-6}"); do
  keys+=("$route")
  sites="production staging"
  if ((i%2)); then sites="staging production"; fi
  i=$((i+1))
  for site in $sites; do
    tools/release/withbrowser.sh node tools/bench/stream-bench.mjs --pace --phone --dpr 2 --cpu 4 --routes "$out/routes.json" --route "$route" --"$site" --out "$out/$site-$route" || failed=1
  done
done
((i>0)) || exit 1
((failed==0)) || exit 1
python3 tools/bench/hotspot-report.py "$out" "${keys[@]}" | tee "$out/comparison.csv"

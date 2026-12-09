#!/bin/zsh
# the baseline matrix: routes x speed x (desktop real clock | desktop fixed clock | phone cpu x4 + 4G). usage: suite.sh <tag> [root]
TAG=${1:-base}; ROOT=${2:-$(cd "$(dirname "$0")/../.." && pwd)}
cd "$(dirname $0)"
W=~/.cache/palermo-drive/stg-wt/tools/release/withbrowser.sh
for route in ${=ROUTES:-regione_sud_est liberta regione_nord_ovest}; do
 for sp in lapa fast; do
  if [ $sp = lapa ]; then S=""; else S="--speed 1.75 --nitro"; fi
  for mode in desktop phone; do
   if [ $mode = desktop ]; then M="--clock real"; else M="--phone --cpu 4 --net 4g --clock real"; fi
   out=runs/$TAG/$route-$sp-$mode
   [ -f $out/timeline.json ] || $W node stream-bench.mjs --route $route --len 3500 --root $ROOT --tag "$TAG" ${=S} ${=M} --out $out > /tmp/sb-$TAG-$route-$sp-$mode.log 2>&1
   node analyse.mjs $out > /dev/null 2>&1
   echo "$out: $(tail -1 /tmp/sb-$TAG-$route-$sp-$mode.log)"
  done
 done
done
# fixed-clock comparison on one route
for sp in lapa; do $W node stream-bench.mjs --route regione_sud_est --len 3500 --root $ROOT --tag "$TAG" --clock fixed --out runs/$TAG/regione_sud_est-$sp-desktop-fixed > /tmp/sb-fixed.log 2>&1; node analyse.mjs runs/$TAG/regione_sud_est-$sp-desktop-fixed >/dev/null 2>&1; done
echo SUITE DONE

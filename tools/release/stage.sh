#!/bin/zsh
# stage.sh [branch]   put a branch (default big-update) on the staging site, https://stg.palermo-drive.it (docs/STAGING.md). Never touches the live site or the live relay.
# Builds origin/<branch> in its own worktree (~/.cache/palermo-drive/stg-build) with --env=stg, then deploys it as the Worker palermo-drive-stg (tools/stg/wrangler.toml).
# The game shows its version as <VERSION>.stg-<commit>, so a phone can tell which build it has.
C=$HOME/.cache/palermo-drive; W=$C/stg-build; M=$HOME/Desktop/repos/palermo-drive; B=${1:-big-update}
export PATH=$HOME/.nvm/versions/node/v22.15.0/bin:$PATH; setopt pipefail
git -C $M fetch -q origin $B || { echo "HOLD: cannot fetch $B"; exit 1; }
[ -d $W ] || git -C $M worktree add -q --detach $W origin/$B || { echo "HOLD: no worktree"; exit 1; }
git -C $W checkout -q --detach origin/$B && git -C $W reset -q --hard && git -C $W clean -qfd -e dist-stg || { echo "HOLD: checkout failed"; exit 1; }
grep -q "flag('env'" $W/tools/build/build.mjs || { echo "HOLD: $B has no staging build (merge branch staging-setup into it first)"; exit 1; }
ln -sfn $M/tools/build/node_modules $W/tools/build/node_modules
if [[ -d "$C/stg-music" ]]; then export PD_STG_MUSIC_DIR="$C/stg-music"; fi
SHA=$(git -C $W rev-parse --short=8 HEAD)
(cd $W/tools/build && GITHUB_RUN_NUMBER=stg-$SHA node build.mjs --env=stg --out=dist-stg | tail -1) || { echo "HOLD: build failed"; exit 1; }
rm -f $W/tools/build/node_modules
(cd $W/tools/stg && $M/relay-worker/node_modules/.bin/wrangler deploy --message "$B $SHA" 2>&1 | tail -4) || { echo "HOLD: deploy failed"; exit 1; }
echo "staged $B $SHA at https://stg.palermo-drive.it"

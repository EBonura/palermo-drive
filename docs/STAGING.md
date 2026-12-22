# Staging

The staging site is https://stg.palermo-drive.it: the game as it is on a branch (big-update by default), online, before it goes live.
The live site (GitHub Pages, built from main by .github/workflows/pages.yml) and the live relay are not touched by anything here.

- Put a branch on it: `tools/release/stage.sh [branch]`. It builds origin/<branch> with `tools/build/build.mjs --env=stg` and deploys the
  Cloudflare Worker `palermo-drive-stg` (tools/stg/wrangler.toml), which only serves files. The version in the game reads `<VERSION>.stg-<commit>`.
- What `--env=stg` changes: the page talks to the staging relay, wss://relay-stg.palermo-drive.it/r, instead of the live one; no play log is sent;
  robots.txt disallows everything, every file carries `X-Robots-Tag: noindex, nofollow` (dist-stg/_headers) and there is no sitemap; the title starts with STG.
- The staging relay is the Worker `pd-relay-stg`, the `[env.stg]` section of relay-worker/wrangler.toml: `cd relay-worker && npx wrangler deploy --env stg`.
  Its Durable Objects are its own, so staging has its own rooms and its own cloud saves, and it accepts only pages from https://stg.palermo-drive.it.
  A plain `npx wrangler deploy` still deploys the live relay.
- Saves on staging live in the browser under stg.palermo-drive.it and in the staging relay: a live player's progress is not there, and a live cloud-save code does not work on staging.
- Music comes from the same bucket as the live site (music.palermo-drive.it), read only. For unreleased tracks, put just the preview masters named `<track-id>.m4a` in
  `~/.cache/palermo-drive/stg-music/` before running stage.sh. Those tracks are served directly by staging. Remove the files from this directory after publishing
  the approved tracks to the bucket. A manual staging build can set `PD_STG_MUSIC_DIR`. Production builds ignore the directory.
- Cloudflare Access (Zero Trust, free plan) asks for an email code before the site opens; the allowed emails are set in the Cloudflare dashboard.

## Staging performance measurements
The staging build automatically measures all active sessions, online or solo, except where the browser signals Do Not Track or Global Privacy Control. Only stg.palermo-drive.it submits to joinlog-stg. The production play log stays separate. The staging service expires records within 30 days.

Each foreground minute, cell budget or page exit flushes a histogram and up to 24 unordered 500 m virtual cells, grouped by movement and play age. Every drawn gameplay frame contributes. Timings use the unclamped game clock. Baseline and hitch examples renew throughout play with a one-minute cooldown per kind. Asynchronous GPU readings remain optional. The v2 sample flag is always 1 for compatibility. No name, exact route, raw GPU string or physical location is included. There is no player-facing telemetry UI or local recording.

The companion stats server aggregates the last seven days privately at /field.html?shared. Automated browser tests intercept beacons before they reach shared statistics.

## Traffic shared between players

Every phone simulates the traffic from the same timetable. Players within 225 m of each other also tell each other where the vehicles around them are on it (up to 64 each, every 750 ms, inside a position that was due anyway when there is one), and the player nearest to a vehicle decides for it. A phone within 40 m of another that already sends does not send. A player who has just connected or jumped only listens for 4 s. A vehicle in view that is elsewhere for the other player drives there. Buses and carriages are included; the knife-grinder and collisions keep their own rules. A relay that does not advertise CAPS bit 6 gets nothing and the timetable alone is used, as before.

For a comparison without it, open staging with `?pilot=off` on **both** devices. The cost is at most 1.33 frames a second from each sender, and only when it is not already sending its position that often; nobody sends anything for this while alone.

The following commands use isolated, muted Chrome sessions and require an empty staging room. They check the installed staging build. The control can fail the original distance limits, which apply to both modes.

```sh
node tools/bench/staging-pair.mjs --live-stg --pilot --long
node tools/bench/staging-pair.mjs --live-stg --pilot --long --stagger=5000 --cpu=4
node tools/bench/staging-pair.mjs --live-stg --pilot-off --long --stagger=5000 --cpu=4
node tools/bench/staging-pair.mjs --live-stg --pilot --handoff
node tools/bench/staging-pair.mjs --live-stg --pilot --stagger=5000 --cpu=4 --ab
node tools/bench/staging-pair.mjs --live-stg --pilot --stagger=5000 --cpu=4 --ba
```

The handoff test disconnects the first of three players and verifies that the remaining two agree, the room count catches up and traffic uploads stop when only one remains. The last two commands compare applying snapshots with local fallback on the late joiner in opposite orders. Only the receiving browser skips traffic snapshots. Both peers keep their connections and continue to exchange all other messages. Frame timing includes the host machine's workload. A throttled browser cannot measure phone GPU performance.

Inspect vehicle p95 and peak distance in both directions alongside unmatched observations, model mismatches and the counts of applied records. Compare total physical WebSocket uploads and bytes per second for both browsers combined. Count the stationary sender's extra messages when estimating usage.

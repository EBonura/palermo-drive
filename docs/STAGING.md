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
- Music comes from the same bucket as the live site (music.palermo-drive.it), read only.
- Cloudflare Access (Zero Trust, free plan) asks for an email code before the site opens; the allowed emails are set in the Cloudflare dashboard.

## Staging performance measurements
Staging still disables the production play log. It sends separate version 2 events to joinlog-stg, with a 30-day limit. Add ?field=off to disable or use Do Not Track / Global Privacy Control. WebDriver, localhost and debug sessions never upload. Use ?field=sample for detailed diagnostics or ?field=normal for counter-only tests. Both test links also keep a bounded local preview (last 48 events, replaced on the next test). Drive for a minute or switch tabs to flush the batch, then open /field.html in the same browser.

The game sends lifecycle events and, per active minute or foreground exit, a histogram and at most 24 unordered 500 m game cells. Counts separate mode and active play age. No names, real location, exact routes or raw GPU strings. A random 1% also time frame phases and sample asynchronous GPU queries when supported. One ordinary window and up to two hitch windows are diagnostic examples only. Unknown GPU time is missing, never zero. The skipped counter counts deliberate display-refresh skips. Physics still clamps its own timestep.

The local companion stats app has a private /field.html?shared view of the last seven days. Keep tools/stg/field synchronized with public/field.html, field.js, field-data.js and perf-map.svg from palermo-drive-stats. Those four files only are bundled into staging. No API secrets or shared data go in the build.

# joinlog: the play log

A small Rust service on Cloud Run that appends anonymous play and performance reports from the game to a BigQuery table. The game side is `src/playlog.js`; it sends nothing while `src/playlog-url.js` is empty.

## What is saved

One row per report. A player sends one report after a few seconds of driving (`join`), one about every 3 minutes of driving (`alive`, a batch of what happened since the last), and one when the page goes away (`leave`, through `sendBeacon`). When the browser takes the GL context away or gives it back, a `ctxlost` or `ctxrestored` report goes too (at most 3 of each a visit, only after the player has been driving), with the same settings fields as an `alive` row and nothing else. Solo players send them too, without a name. Players online by their own yes on the name card send the name they chose. The switch is Options > Game stats; it stops all sending at once.

Columns (`ts` is server time): `event`, `visit` (random per page load, never stored on the device), `name`, `device` (phone or desktop), `lang`, `version`, `secs` (since the visit began), `players` (most other players drawn at once, online only), `play_s` (driving seconds in the batch), `fps`, `fps_slow_ms` (the slowest 1 percent of frames took at least this long), `auto_lvl`, `fps_mode`, `shadow`, `res_pct`, `mem_mb`, `gpu` (maker only), `gfx` (graphics level: auto, low, medium or high), `iab` (1 when the game runs inside another app's web view, worked out on the page from the user agent, which is never sent), `hidden` (`ctxlost` and `ctxrestored` only: 1 when the page was in the background), `vehicle`, `dist_m`, `cash`, `busts`, `missions` (`id=started.done.failed;...`).

Since 24 Nov 2026 a `join` row also says what the game runs on: `gpu_model`, `model` (the phone, where the browser gives it), `os`, `os_ver`, `browser`, `browser_ver`, `screen_w`, `screen_h`, `dpr_pct`, `canvas_w`, `canvas_h`, `cores`, `ram_mb`, `webgl`, `max_tex`. The view `devices` joins them to how the visit ran.

Never saved: address, the user agent text, location, position, route, chat phrases, neighbourhood, any id that lasts. Partitions older than 12 months are deleted by BigQuery itself (`partition_expiration_days = 365`).

## Volume

A visit makes 2 rows plus one per 3 minutes of driving: a 15 minute visit is 7 rows, a 60 minute one 22. The request is about 300 to 600 bytes, a stored row about 150 to 250 bytes (an estimate from the schema, not measured at scale). The daily cap of 20 000 rows (3 000 until 1 Dec 2026) is therefore about 2 850 visits of 15 minutes a day, and at the cap the table grows by under 5 MB a day (a year of full days is under 2 GB, and the free 10 GiB is nowhere near). Past the cap the service refuses until the next UTC day and the data for the rest of that day is lost; raise `DAILY_ROWS` (a redeploy of the same revision with a new variable) if the game gets there.

## Reading it

BigQuery console, project `palermo-drive-bonnie`, dataset `joinlog`. Two views are ready:

```sql
-- one row per visit
SELECT * FROM `palermo-drive-bonnie.joinlog.visits` ORDER BY first_seen DESC LIMIT 100;

-- a count per day
SELECT * FROM `palermo-drive-bonnie.joinlog.daily` ORDER BY day DESC;

-- who played online lately, for how long
SELECT name, first_seen, ROUND(seconds_since_join / 60) AS minutes, device FROM `palermo-drive-bonnie.joinlog.visits` WHERE name IS NOT NULL ORDER BY first_seen DESC LIMIT 50;

-- frame rate by GPU maker and Auto level
SELECT gpu, auto_lvl, fps_mode, COUNT(*) AS reports, ROUND(AVG(fps), 1) AS avg_fps, ROUND(AVG(fps_slow_ms), 1) AS slow_ms FROM `palermo-drive-bonnie.joinlog.events` WHERE event = 'alive' GROUP BY 1, 2, 3 ORDER BY reports DESC;

-- missions started, done and failed (the column is text: split it)
SELECT SPLIT(m, '=')[OFFSET(0)] AS mission, SUM(CAST(SPLIT(SPLIT(m, '=')[OFFSET(1)], '.')[OFFSET(0)] AS INT64)) AS started, SUM(CAST(SPLIT(SPLIT(m, '=')[OFFSET(1)], '.')[OFFSET(1)] AS INT64)) AS done, SUM(CAST(SPLIT(SPLIT(m, '=')[OFFSET(1)], '.')[OFFSET(2)] AS INT64)) AS failed
FROM `palermo-drive-bonnie.joinlog.events`, UNNEST(SPLIT(missions, ';')) AS m WHERE missions IS NOT NULL GROUP BY 1 ORDER BY started DESC;
```

Every query costs at least 10 MB of the 1 TiB a month that BigQuery gives for free, so ad hoc reading is free in practice.

## The service

`POST /e` is the only route; everything else, every other method, `OPTIONS` included, is a bare 404 (a no-cors `fetch` and `sendBeacon` with a text body need no preflight). Nothing ever returns rows. Refusals are empty bodies: 403 wrong or missing `Origin`, 413 body over 2048 bytes, 400 not a valid report, 429 limits, 503 the table could not be reached.

In order:

1. `Origin` must equal one of `ORIGINS` exactly (default `https://ebonura.github.io`). A script outside a browser can send any `Origin`, so this stops other websites using the endpoint from a visitor's browser, not a determined person.
2. Body at most 2048 bytes (`Content-Length` first, then a hard limit while reading).
3. Rate limits per network (/24, or /48 for IPv6: 30 burst, 1 every 2 s) and per address (6 burst, 1 every 10 s), then a daily request cap (`DAILY_REQS`, 60 000). The address comes from the last `X-Forwarded-For` entry, which Cloud Run's front end appends, so a client cannot forge it; it is hashed with a random salt that exists only in memory, kept only in memory, and never written or logged.
4. Strict parse (`src/report.rs`): exact fields (unknown field = refused), exact types, known values for event, device, language, GPU maker, mode and shadow size, ranges for every number, ids matched against a tight pattern, name cleaned (invisible characters removed, spaces collapsed) and refused above 16 characters.
5. A global write limit (burst 10, 2 a second) and a daily row cap (`DAILY_ROWS`, 20 000). The row count is read from the table when an instance starts, so a restart cannot start a fresh allowance. After the cap the service answers 429 and writes nothing. Each row takes its place in the day's allowance before it is written, so a batch only ever holds rows that fit under the cap, and a row that could not be stored gives its place back.
6. The row waits for the writer (below), which inserts it together with the other waiting rows in one statement whose values are query parameters. No value is ever part of the SQL text. Each query is capped at 20 MB billed. The answer is 204 only after the statement stored the row, 503 if it did not.

The service prints nothing, and its Cloud Run logs are excluded (below).

### Batches (group commit)

One writer task (`src/batch.rs`) takes every row that is waiting, at most 100 (4 000 query parameters, BigQuery allows 10 000), and writes them with one `INSERT ... VALUES (...), (...)`. A row that arrives while a write is running waits for it and goes in the next batch; a row that arrives at an idle service is written at once, there is no timer and no waiting for company. All requests of a batch are answered together after that one statement: 204 if it stored them, 503 if it failed (a DML statement stores all its rows or none). Nothing is answered before it is stored, so a restart or an instance stopped by Cloud Run loses only rows that were still waiting and whose senders were never told they were stored (the game ignores the answer anyway). The row count after a restart is read from the table as before.

This needs Cloud Run concurrency above 1 (80 now): requests have to be inside the instance together to share a write. The instance is billed for the time at least one request is inside it, and a write takes about as long for 1 row as for 100, so the cost of a row falls as rows arrive closer together: alone, a row still costs a whole write; with k rows in a batch, 1/k of it.

Written rows are visible to queries at once (a DML insert has no streaming buffer), so the views and the stats dashboard see them as before. BigQuery's limits that matter here (read on docs.cloud.google.com/bigquery/quotas, 2 Dec 2026): inserts to one table run at once for the first 1 500 statements of a day and 10 at a time after that, up to 100 queued; at most 25 DML statements per table every 10 seconds; at most 10 000 parameters and 1 MB of statement text. One writer sends one statement at a time, so none of them is near.

### Why a DML insert

The cheaper-looking ways are not free: legacy streaming inserts and the Storage Write API over REST are billed per 200 MB, and the free gRPC write API needs a much larger client. An `INSERT ... VALUES (@param, ...)` query counts against the free 1 TiB of query processing a month (about 10 MB per statement), and a daily cap of 3 000 rows was about 600 GiB a month at the very most, so it stayed free. At 20 000 rows the arithmetic at 10 MB a statement is 20 000 x 30 x 10 MB, about 5 700 GiB a month (the old figure of 600 GiB does not match 3 000 x 30 x 10 MB either, which is about 880 GiB: the sum was never redone), over the free 1 TiB, so it no longer proves the queries are free: what keeps them free is the measurement under Cost below (the insert statements were billed 0 bytes), and it was repeated on 1 December 2026, the first day at the new caps: 4 317 insert statements, billed 0 bytes in all (`region-europe-west8.INFORMATION_SCHEMA.JOBS`). The reading queries are what is billed (1.2 GiB that day, from the stats dashboard).

## Cloud setup (what `deploy.sh` makes)

Project `palermo-drive-bonnie`, region `europe-west8`, always through the gcloud configuration `palermo-drive` and `--account bonniestudiosdev@gmail.com`.

- Service account `joinlog-run`, no keys. The service gets its token from the metadata server.
- Custom role `joinlogWriter` (`bigquery.tables.get`, `getData`, `updateData`) granted on the one table, plus `roles/bigquery.jobUser` on the project (it can run a query job; it has no data access with it).
- BigQuery dataset `joinlog` with no public access, table `events` (`events_test` for tests), views `visits`, `daily`, `perf`, `missions`, `activity` (players per minute, for charts) and `players` (one row per chosen name).
- Cloud Run service `joinlog`: 1 vCPU, 128 MiB, concurrency 80, `--min-instances=0 --max-instances=1`, 15 s timeout, request-based billing, first generation environment.
- A log exclusion `joinlog` on the `_Default` sink: no request logs, no container logs for this service.
- A budget (GBP 5) on the existing `billing-budget-alerts` topic, whose function (`relay/killswitch/`) detaches billing from the project when cost passes the budget.

Deploy: `./deploy.sh palermo-drive-bonnie europe-west8 bonniestudiosdev@gmail.com events 5`. To start sending, put the service URL plus `/e` in `src/playlog-url.js`; the next build adds its host to the Content-Security-Policy and switches the wording on the name card. Local test: `cargo build`, then `tools/build/playlogcheck.mjs` (see its header).

## Threat summary

Reachable by anyone on the internet: `POST /e`. A script can post well formed fake rows, within the limits above: per address and network, a daily cap of 20 000 rows, so the table cannot be flooded or filled. A public endpoint cannot prove a request came from the game; App Check or a bot check would narrow that and are not built.

Reachable by nobody but the owner: the table and the views (BigQuery IAM, project owner). The service account can append to and read that one table and run jobs; it has no key, so there is nothing to leak. The page and the repository hold only the public URL.

Cost: expected 0 at moderate traffic, not guaranteed at the cap (prices read on 2026-11-03 from cloud.google.com/run/pricing and cloud.google.com/bigquery/pricing). Cloud Run with request-based billing gives 180 000 vCPU-seconds, 360 000 GiB-seconds and 2 million requests a month free, then $0.000024 per vCPU-second, $0.0000025 per GiB-second and $0.40 per million requests; europe-west8 is a Tier 1 region and the free tier is applied to every region as a Tier 1 discount. BigQuery gives 10 GiB of storage and 1 TiB of query processing a month free. One write held the instance about 1.5 s when it was first measured, and 0.95 s on average over the 24 hours to 2 Dec 2026 09:00 UTC (23 750 busy seconds for 25 095 rows, from the Cloud Run metric `billable_instance_time`; BigQuery's own job time for an insert was 0.82 s on average, 0.11 s of it before the job starts). That was one write per row. With batches a write is shared by the rows that wait together, so the busy time of a row is about 0.85 s divided by the size of its batch. How big batches get depends on how close together the rows arrive, and that is only an estimate: using the hour by hour counts of the same 24 hours (which come from a service that could only do one row at a time, so they hide the real bursts) a day of 20 000 rows would keep the instance busy about 11 600 s instead of 19 000 s, and with rows arriving at the global write limit of 2 a second about 6 300 s. The free 180 000 vCPU-seconds a month are then used up after about 9 days at the cap (one row at a time) against about 15 (the estimate with batches) or more. A month of days at the cap would be 570 000 s one row at a time (390 000 over the free tier, about $9 at $0.000024 a vCPU-second) and about 350 000 s with batches (170 000 over, about $4), so one row at a time passes the GBP 5 budget and its kill switch would detach billing, while with batches the estimate stays under it (before the request fees, below). That is the worst case, not what is expected: it takes about 2 850 visits of 15 minutes every day for a month. Memory stays inside its free tier (128 MiB for 19 000 s a day is about 71 000 GiB-seconds a month against 360 000), and 60 000 requests a day is 1.8 million a month, inside the free 2 million only if every one of them is a real report or refusal reaching the container. The measured insert statements are billed 0 bytes.

Abuse cannot fill the table, but a public endpoint cannot refuse requests before Cloud Run bills them: every request that reaches the container counts after the free 2 million, and nothing in Google Cloud turns that into a hard limit. What bounds it: one instance, and about 1.7 ms of service time for a refused request (read from a request log, with concurrency 1), so its one vCPU can take roughly 500 to 600 requests a second, and a flat-out flood costs at most about $0.8 to $0.95 an hour (requests at $0.72 per 500 a second, plus $0.09 for the busy instance; the concurrency of 80 lets the vCPU run flat out where concurrency 1 may have left gaps, so the upper figure is the one to remember, an estimate and not measured). The busy instance costs the same an hour whatever the concurrency, and a flood cannot push more than 2 rows a second towards the table (the global write limit), so the batches stay small and the table stays under the cap. The budget kill switch ends it, with the delay of Google's cost reporting (hours, per `relay/killswitch.sh`); that makes the worst case one flood of a few hours, in the order of a few dollars, followed by billing detached from the project until the owner re-links it. Concurrency 1 used to be the trade here: real players' reports waited or were dropped under a flood, in exchange for a worst case that was about the same size. With concurrency 80 a flood no longer keeps real reports waiting for each other one at a time; what it can still do is use up the CPU, and the daily request cap then refuses everything for the rest of the day.

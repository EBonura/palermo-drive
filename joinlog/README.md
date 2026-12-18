# joinlog: the play log

A small Rust service on Cloud Run that appends play and performance reports from the game to a BigQuery table. The game side is `src/services/playlog.js`; it sends nothing while `src/services/playlog-url.js` is empty.

## What is saved

One row per report. A player sends one report after a few seconds of driving (`join`), one every 1–5 minutes of driving (`alive`, a batch of what happened since the last), and one when the page goes away (`leave`, through `sendBeacon`). When the browser takes the GL context away or gives it back, a `ctxlost` or `ctxrestored` report goes too (at most 3 of each a visit, only after the player has been driving), with the same settings fields as an `alive` row and nothing else. Solo players send them too, without a name. Players online by their own yes on the name card send the name they chose. The switch is Options > Game stats; it stops all sending at once.

Columns (`ts` is server time): `event`, `visit` (random per page load, never stored on the device), `name`, `device` (phone or desktop), `lang`, `version`, `secs` (since the visit began), `players` (most other players drawn at once, online only), `play_s` (driving seconds in the batch), `fps`, `fps_slow_ms` (the slowest 1 percent of frames took at least this long), `auto_lvl`, `fps_mode`, `shadow`, `res_pct`, `mem_mb`, `gpu` (maker only), `gfx` (graphics level: auto, low, medium or high), `iab` (1 when the game runs inside another app's web view, worked out on the page from the user agent, which is never sent), `hidden` (`ctxlost` and `ctxrestored` only: 1 when the page was in the background), `vehicle`, `dist_m`, `cash`, `busts`, `missions` (`id=started.done.failed;...`).

Since 24 Nov 2026 a `join` row also says what the game runs on: `gpu_model`, `model` (the phone, where the browser gives it), `os`, `os_ver`, `browser`, `browser_ver`, `screen_w`, `screen_h`, `dpr_pct`, `canvas_w`, `canvas_h`, `cores`, `ram_mb`, `webgl`, `max_tex`. The view `devices` joins them to how the visit ran.

The optional `perf` STRING contains a JSON array of up to 16 validated v2 measurements (12 KiB per array). These include 500 m in-game cells, activity, frame histograms and sparse CPU and GPU timings. They share a row with the play report, including the chosen name for players who enabled online play. Keep this table private. Never saved: IP address, user agent text, real location, exact game position, chat phrases, persistent identifiers. Partitions older than 12 months are deleted by BigQuery itself (`partition_expiration_days = 365`).

## Volume

Production attaches performance data to regular reports. The server returns `X-Report-Seconds` with an interval of 60, 180 or 300 seconds based on the projected UTC day’s rows and attached bytes. A simple POST with a text body needs no preflight. Only accepted origins can read this header.

The collector budgets 16 MiB of performance JSON per UTC day, roughly 5.7 GiB per year if full every day, in addition to the base rows. It prioritises batch summaries when space runs low and can drop optional details. At the byte limit it continues storing the original play report. At the row limit all reports are refused. Each cold start seeds both counters in one query. As with the original row budget, this assumes one active revision with one instance. Overlapping instances and reporting delays can overshoot, so monitor the account.

For existing deployments, add `perf STRING` as a nullable column on `joinlog.events` **before** updating the server. The startup query references that column even for old clients. Enable the BigQuery Storage API and use `STORAGE_WRITE=1` for Storage Write API ingestion on `events`. Preserve the deployed row, request and origin settings. The standalone staging protocol remains separate.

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

`POST /e` is the only route; everything else, every other method, `OPTIONS` included, is a bare 404 (a simple `fetch` and `sendBeacon` with a text body need no preflight). Nothing ever returns rows. Refusals are empty bodies: 403 wrong or missing `Origin`, 413 body over 16 KiB, 400 not a valid report, 429 limits, 503 the table could not be reached.

In order:

1. `Origin` must equal one of `ORIGINS` exactly (default `https://ebonura.github.io`). A script outside a browser can send any `Origin`, so this stops other websites using the endpoint from a visitor's browser, not a determined person.
2. Base report at most 2048 bytes. Body including optional telemetry at most 16 KiB (`Content-Length` first, then a hard limit while reading).
3. Rate limits per network (/24, or /48 for IPv6: 30 burst, 1 every 2 s) and per address (6 burst, 1 every 10 s), then a daily request cap (`DAILY_REQS`, 60 000). The address comes from the last `X-Forwarded-For` entry, which Cloud Run's front end appends, so a client cannot forge it; it is hashed with a random salt that exists only in memory, kept only in memory, and never written or logged.
4. Strict parse (`src/report.rs`): exact fields (unknown field = refused), exact types, known values for event, device, language, GPU maker, mode and shadow size, ranges for every number, ids matched against a tight pattern, name cleaned (invisible characters removed, spaces collapsed) and refused above 16 characters.
5. A global write limit (burst 10, 2 a second) and a daily row cap (`DAILY_ROWS`, 20 000). The row count is read from the table when an instance starts, so a restart cannot start a fresh allowance. After the cap the service answers 429 and writes nothing. Each row takes its place in the day's allowance before it is written, so a batch only ever holds rows that fit under the cap, and a row that could not be stored gives its place back.
6. The writer submits pending rows in a batch and returns 204 on success or 503 on failure. The daily quota query has a 32 MiB billing limit.

The service prints nothing, and its Cloud Run logs are excluded (below).

### Batches (group commit)

One writer batches up to 100 waiting reports into a single BigQuery Storage Write API append on the default stream. The service requires an explicit successful response and does not retry ambiguous writes. The legacy REST writer is only used for other tables or when STORAGE_WRITE=0.

This needs Cloud Run concurrency above 1 (80 now): requests have to be inside the instance together to share a write. The instance is billed for the time at least one request is inside it, and a write takes about as long for 1 row as for 100, so the cost of a row falls as rows arrive closer together: alone, a row still costs a whole write; with k rows in a batch, 1/k of it.

Streamed rows are visible to queries within seconds, so the views and the stats dashboard see them as before; they sit in the streaming buffer for a while, where DML cannot change them (nothing here updates or deletes rows), and the daily count (`count_today`) includes them.

### Why a streaming insert

Until 2 Dec 2026 the rows went in with a DML `INSERT ... VALUES (@param, ...)`, chosen because it counted against the free 1 TiB of query processing while streaming inserts are billed. That compared BigQuery's bill only. The cost that mattered was Cloud Run's: the instance is billed while a request is open, and a DML statement kept it open for most of a second. Measured on 2 Dec 2026, two test services on the test table with the same traffic (144 reports over 4 minutes, one about every 2 s, as the game sends them): DML 0.76 s of billable instance time a row and 1.10 s median response, streaming 0.10 s a row and 0.15 s median. On the live service that day DML cost about 18,500 s for 20,000 rows, and grouping rows into one statement saved only about 8% of the statements, because reports rarely arrive close enough together to share one.

Legacy insertAll streaming is billed at USD 0.01 per 200 MB with each row counted as at least 1 KB: 20,000 rows a day is about 600 MB a month, a few cents. At 0.10 s a row, 60,000 rows a day is about 180,000 s a month, about Cloud Run's free allowance of vCPU time.

## Cloud setup (what `deploy.sh` makes)

Project `palermo-drive-bonnie`, region `europe-west8`, always through the gcloud configuration `palermo-drive` and `--account bonniestudiosdev@gmail.com`.

- Service account `joinlog-run`, no keys. The service gets its token from the metadata server.
- Custom role `joinlogWriter` (`bigquery.tables.get`, `getData`, `updateData`) granted on the one table, plus `roles/bigquery.jobUser` on the project (it can run a query job; it has no data access with it).
- BigQuery dataset `joinlog` with no public access, table `events` (`events_test` for tests), views `visits`, `daily`, `perf`, `missions`, `activity` (players per minute, for charts) and `players` (one row per chosen name).
- Cloud Run service `joinlog`: 1 vCPU, 128 MiB, concurrency 80, `--min-instances=0 --max-instances=1`, 15 s timeout, request-based billing, first generation environment.
- A log exclusion `joinlog` on the `_Default` sink: no request logs, no container logs for this service.
- A budget (GBP 5) on the existing `billing-budget-alerts` topic, whose function (`relay/killswitch/`) detaches billing from the project when cost passes the budget.

Deploy: `./deploy.sh palermo-drive-bonnie europe-west8 bonniestudiosdev@gmail.com events 5`. To start sending, put the service URL plus `/e` in `src/services/playlog-url.js`; the next build adds its host to the Content-Security-Policy and switches the wording on the name card. Local test: `cargo build`, then `tools/build/playlogcheck.mjs` (see its header).

## Threat summary

Reachable by anyone on the internet: `POST /e`. A script can post well formed fake rows, within the limits above: per address and network, a daily cap of 20 000 rows, so the table cannot be flooded or filled. A public endpoint cannot prove a request came from the game; App Check or a bot check would narrow that and are not built.

Reachable by nobody but the owner: the table and the views (BigQuery IAM, project owner). The service account can append to and read that one table and run jobs; it has no key, so there is nothing to leak. The page and the repository hold only the public URL.

Cost: expected 0 at moderate traffic, not guaranteed at the cap (prices read on 2026-11-03 from cloud.google.com/run/pricing and cloud.google.com/bigquery/pricing). Cloud Run with request-based billing gives 180 000 vCPU-seconds, 360 000 GiB-seconds and 2 million requests a month free, then $0.000024 per vCPU-second, $0.0000025 per GiB-second and $0.40 per million requests; europe-west8 is a Tier 1 region and the free tier is applied to every region as a Tier 1 discount. BigQuery gives 10 GiB of storage and 1 TiB of query processing a month free. One write held the instance about 1.5 s when it was first measured, and 0.95 s on average over the 24 hours to 2 Dec 2026 09:00 UTC (23 750 busy seconds for 25 095 rows, from the Cloud Run metric `billable_instance_time`; BigQuery's own job time for an insert was 0.82 s on average, 0.11 s of it before the job starts). That was one write per row. With batches a write is shared by the rows that wait together, so the busy time of a row is about 0.85 s divided by the size of its batch. How big batches get depends on how close together the rows arrive, and that is only an estimate: using the hour by hour counts of the same 24 hours (which come from a service that could only do one row at a time, so they hide the real bursts) a day of 20 000 rows would keep the instance busy about 11 600 s instead of 19 000 s, and with rows arriving at the global write limit of 2 a second about 6 300 s. The free 180 000 vCPU-seconds a month are then used up after about 9 days at the cap (one row at a time) against about 15 (the estimate with batches) or more. A month of days at the cap would be 570 000 s one row at a time (390 000 over the free tier, about $9 at $0.000024 a vCPU-second) and about 350 000 s with batches (170 000 over, about $4), so one row at a time passes the GBP 5 budget and its kill switch would detach billing, while with batches the estimate stays under it (before the request fees, below). That is the worst case, not what is expected: it takes about 2 850 visits of 15 minutes every day for a month. Memory stays inside its free tier (128 MiB for 19 000 s a day is about 71 000 GiB-seconds a month against 360 000), and 60 000 requests a day is 1.8 million a month, inside the free 2 million only if every one of them is a real report or refusal reaching the container. The measured insert statements are billed 0 bytes.

Abuse cannot fill the table, but a public endpoint cannot refuse requests before Cloud Run bills them: every request that reaches the container counts after the free 2 million, and nothing in Google Cloud turns that into a hard limit. What bounds it: one instance, and about 1.7 ms of service time for a refused request (read from a request log, with concurrency 1), so its one vCPU can take roughly 500 to 600 requests a second, and a flat-out flood costs at most about $0.8 to $0.95 an hour (requests at $0.72 per 500 a second, plus $0.09 for the busy instance; the concurrency of 80 lets the vCPU run flat out where concurrency 1 may have left gaps, so the upper figure is the one to remember, an estimate and not measured). The busy instance costs the same an hour whatever the concurrency, and a flood cannot push more than 2 rows a second towards the table (the global write limit), so the batches stay small and the table stays under the cap. The budget kill switch ends it, with the delay of Google's cost reporting (hours, per `relay/killswitch.sh`); that makes the worst case one flood of a few hours, in the order of a few dollars, followed by billing detached from the project until the owner re-links it. Concurrency 1 used to be the trade here: real players' reports waited or were dropped under a flood, in exchange for a worst case that was about the same size. With concurrency 80 a flood no longer keeps real reports waiting for each other one at a time; what it can still do is use up the CPU, and the daily request cap then refuses everything for the rest of the day.

## Isolated staging diagnostics

`./deploy-perf-stg.sh` uses the project's dedicated gcloud configuration. It deploys the independent `joinlog-stg` service, whose writer role is scoped to `joinlog.perf_stg`. The table expires partitions after 30 days. Do not use `deploy.sh` for this receiver, even with the test table, because that script targets the production service.

The staging origin sends text/plain JSON to POST /e. Setting TABLE=perf_stg selects the v2 validator instead of the play log protocol. This endpoint accepts only the performance schema, with a 12 KiB array limit (4096 bytes for legacy single events) and 3000 rows per UTC day. It accepts coarse 500-unit game map cells aggregated within a batch. It rejects player names, exact positions, raw device labels, URLs and unknown fields. The anonymized visit token only links reports from one page load. The table has server `ts` and canonical JSON `payload` (array for batched clients, object for older clients). Consumers should deduplicate by `vid` and `seq`.

For a local sink, use `TABLE=perf_stg ORIGINS=http://localhost:8081 JOINLOG_DEV_SINK=/tmp/perf-stg.ndjson cargo run --locked`. Run `cargo test --locked` for both protocols. Existing deployments with TABLE=events or TABLE=events_test accept v1 play logs with optional v2 measurements.

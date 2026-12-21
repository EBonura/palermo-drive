# Palermo Drive · Street playtest

## 21 December · Queue recovery on staging 1eaa77c9

**2/4 live traffic checks and 4/4 pedestrian checks passed. Two of six controlled replays passed. Both three-second late joins exceeded the 8 m limit. Production stays on 0.5.516.**

When drivers joined three seconds apart in the Marina replay, the biggest gap in the final six seconds fell from 33.9 to 18.9 m with frequent updates.

With parked updates it rose from 46.6 to 51.7 m. Both are above the 8 m limit.

In the first Marina run, 12 vehicles came back together for a second and six split again. At Francia, the same scooter stood still on one screen and moved on the other for 13.6 seconds despite two follow-up sends.

The next test should share which car blocks a lane and when it moves again. At the parked cadence, only six of 31 drifting vehicles got a follow-up in three snapshots. Keep the same packet size.

<details>
<summary>How the receiver retries a correction</summary>

One player sends the order of nearby traffic on regular position updates. A second player can request a correction. The request now flags a stop or restart in one previously unused byte. The owner can prioritise the requested car even if both route clocks still match. Each message has room for up to seven vehicles in Marina and four elsewhere.

A blocked correction can wait up to 1.2 seconds. The receiver keeps at most fourteen entries and checks at most two placements per physics tick. An instant correction requires both locations out of sight, a clear space, the same trip and a valid owner. Visible cars adjust their speed while respecting local collisions. A single unexpected stop can ease a moving car off the accelerator for a quarter second.

</details>

<details>
<summary>Live checks</summary>

Marina received 6 of 6 snapshots. Across both locations, the receiver made 36 additional checks and completed 8 delayed placements. A send alone does not prove that the car caught up.

Two independent Chromium sessions, five metres apart, connected to the staging relay for 24 seconds per site per run. Each check uses the worse direction. Cars need p95 at most 3 m and peak below 8 m. Walkers need p95 at most 1.5 m. Both require matching models and at most one missing sample per three paired. Fixed objects and parked cars matched in all four checks. Live runs sample different traffic. The initial clock offsets differed by 0.4 ms in the failed Francia run. At peak separation the two clients placed the same scooter on route 5118 with a 19.8 second difference in its progress.

| Site and run | Car p95 | Peak | Walker p95 | Walker peak | Unpaired / paired cars | Unpaired / paired walkers | Cars sent again / split | Worst car follow-ups |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Marina 1 | 18.017 | 61.70 | 0.036 | 1.30 | 385 / 20296 | 0 / 37054 | 9 / 20 | 0 |
| Francia 1 | 0.209 | 0.27 | 0.054 | 3.88 | 17 / 9402 | 1 / 33254 | 0 / 0 | 0 |
| Marina 2 | 0.839 | 7.34 | 0.037 | 0.17 | 68 / 21078 | 0 / 37070 | 1 / 5 | 0 |
| Francia 2 | 1.737 | 130.81 | 0.054 | 1.16 | 152 / 10524 | 0 / 32601 | 1 / 2 | 2 |

Counts of vehicles use the direction with the biggest peak. A vehicle has split once it is more than 3 m apart on the two screens. Recovery requires a continuous second within 1.5 m after that split. A vehicle that goes missing earns no recovery from that absence. Distances are in metres. The last six seconds are diagnostic only. The Francia scooter was already split when recording started. It left the paired sample after 13.6 seconds. Its recovery is unconfirmed. The pass criteria cover all 24 seconds.

| Run | Split | Within 1.5 m for 1 s | Split again | Last 6 s p95 | Last 6 s peak |
| --- | --- | --- | --- | --- | --- |
| Marina 1 | 20 | 12 | 6 | 46.66 | 61.70 |
| Francia 1 | 0 | 0 | 0 | 0.17 | 0.24 |
| Marina 2 | 5 | 1 | 0 | 4.15 | 7.34 |
| Francia 2 | 2 | 1 | 0 | 1.02 | 1.02 |

Marina 1 · commuter-e-scooter on route 7148, ID 1816518528.

Marina 2 · panda on route 7121, ID 1428731433.

Francia 2 · sport-scooter on route 5118, ID 648846701.

</details>

<details>
<summary>Local replay and performance</summary>

285 automated checks passed. The HTML, version, three scripts and four music files on staging matched the build. No production or relay deployment.

Previous staging dfe33fd0 → current staging. The two browsers run at 30 and 24 Hz and exchange encoded updates. The ordinary and rush starts are 744 ms apart. In the new test the first client simulates traffic alone for three seconds before the second client joins. In this late join test, scoring begins 4.65 seconds later and lasts 24 seconds. The ordinary test scores nine seconds. The players remain still. Moving and parked refer to send cadence.

| Send cadence | Build | Vehicles sent again / split | Retry placements | Last 6 s p95 | Last 6 s peak |
| --- | --- | --- | --- | --- | --- |
| moving | Previous | 22 / 25 | 0 | 15.36 | 33.89 |
| moving | Staging | 21 / 22 | 6 | 13.29 | 18.86 |
| parked | Previous | 6 / 29 | 0 | 39.78 | 46.58 |
| parked | Staging | 6 / 31 | 1 | 34.02 | 51.66 |

| Window | Send cadence | p95 metres | Peak metres | Bytes sent | Traffic p95 ms |
| --- | --- | --- | --- | --- | --- |
| Ordinary | parked | 0.51 → 0.51 | 0.77 → 0.77 | 72 → 72 | 0.70 → 0.70 |
| Ordinary | moving | 0.51 → 0.51 | 0.77 → 0.77 | 672 → 672 | 0.70 → 0.80 |
| Rush | parked | 1.92 → 2.07 | 11.78 → 11.78 | 152 → 152 | 0.70 → 0.80 |
| Rush | moving | 2.20 → 2.47 | 11.77 → 11.07 | 1312 → 1312 | 0.70 → 0.80 |
| 3 s late | parked | 37.59 → 34.35 | 60.33 → 60.41 | 112 → 112 | 0.80 → 0.70 |
| 3 s late | moving | 19.50 → 15.66 | 42.25 → 42.39 | 1208 → 1208 | 0.90 → 0.80 |

The Marina camera sweep measured 59.6 and 58.2 FPS, up from 51.3 and 55.0. No measured frame exceeded 50 ms. Traffic simulation p95 varied by up to 0.1 ms in either direction across replays. Two phone-sized offline graphics runs per build. The order was reversed for the second pair. Each started at 70% CPU idle or more. Chrome ran at 844 × 390, double pixel density and fourfold CPU slowdown. Paired traffic CPU costs appear in the replay table. This is a desktop proxy, and physical phone performance remains unverified.

| Site | Camera | Old FPS | Staging FPS | Old p95 ms | Staging p95 ms | Over 50 ms, old / new |
| --- | --- | --- | --- | --- | --- | --- |
| Francia | fixed 1 | 60.0 | 60.0 | 19.0 | 18.9 | 0 / 0 |
| Francia | sweep 1 | 59.7 | 59.9 | 18.8 | 18.8 | 0 / 0 |
| Marina | fixed 1 | 58.5 | 60.0 | 20.1 | 19.9 | 0 / 0 |
| Marina | sweep 1 | 51.3 | 59.6 | 26.8 | 19.3 | 0 / 0 |
| Francia | fixed 2 | 60.0 | 60.0 | 19.1 | 18.9 | 0 / 0 |
| Francia | sweep 2 | 60.0 | 60.0 | 19.1 | 19.1 | 0 / 0 |
| Marina | fixed 2 | 60.0 | 59.8 | 19.7 | 19.0 | 0 / 0 |
| Marina | sweep 2 | 55.0 | 58.2 | 21.7 | 19.8 | 0 / 0 |

Run `node tools/bench/marina-queue.mjs dist-stg 30 24 --rush --diverged --exchange=parked` and repeat with `--exchange=moving`. For the live pair run `node tools/bench/staging-pair.mjs --live-stg --long` when staging is empty. Both commands return a failure status when drift exceeds the limits.

</details>

<details>
<summary>Relay use</summary>

32 players and seven cars at Marina used 192 B parked and 1,216 B moving in one minute before forwarding. The queue uses at most 32 B per existing message and added no messages. The eight additional stress cases matched the previous build byte for byte. The highest estimated forwarding load was 66.94 B/s per player for queue data.

The stress test generates twelve delayed route clocks per player. It covers a dense crowd, a group with a central sender, a 155 m street and a 1.55 km chain. The estimate assumes every peer within 55 m receives every queue record. It excludes transport and unrelated events. The maximum average was 66.9 B/s per player.

| Layout | Cadence | Owners | Upload B/min | Est. forwarded B/min | Est. B/s per player |
| --- | --- | --- | --- | --- | --- |
| cluster | parked | 1 → 1 | 240 → 240 | 7440 → 7440 | 3.88 |
| cluster | moving | 1 → 1 | 2520 → 2520 | 78120 → 78120 | 40.69 |
| bridge | parked | 1 → 1 | 240 → 240 | 6960 → 6960 | 3.62 |
| bridge | moving | 1 → 1 | 2520 → 2520 | 76920 → 76920 | 40.06 |
| street | parked | 3 → 3 | 720 → 720 | 12240 → 12240 | 6.38 |
| street | moving | 3 → 3 | 7560 → 7560 | 128520 → 128520 | 66.94 |
| spread | parked | 16 → 16 | 3840 → 3840 | 7440 → 7440 | 3.88 |
| spread | moving | 16 → 16 | 40320 → 40320 | 78120 → 78120 | 40.69 |

Run `node tools/bench/queue-budget.mjs` from the repository root.

</details>

## 21 December · Queue ownership on staging dfe33fd0

**2/4 live traffic checks and 4/4 pedestrian checks passed. Two of four controlled traffic replays passed. Production stays on 0.5.516.**

At Piazza Marina a taxi moved around a parked car. One client let a small car appear beside it. The other kept that car behind it. The same two starts, 744 ms apart, now produce a much closer queue.

On the harder replay, the largest gap fell from 107.1 to 11.8 m with parked updates and from 125.8 to 11.8 m with moving updates. The remaining peak is above the 8 m limit.

Francia also saw a 95.3 m gap for a cargo Ape on route 5117, with no follow-up for any of the three drifting vehicles in the first sample. The next step is to prioritise follow-ups for the front of a split queue within the existing byte limit. In the first live Marina run, only four of the fourteen vehicles that split by more than 3 m got a later update. The worst vehicle had none before recording ended.

<details>
<summary>How players share a queue</summary>

Nearby players choose one sender who can reach the group within 55 m. Long streets split into reachable groups. Each can have one player requesting a second reading. The election assumes the same fresh player positions. Joining, disconnecting and crossing the range boundary can temporarily change those views.

The owner sends the order along a lane, with a route clock and speed for each included car. Marina can fit seven departures and other streets can fit four. The receiver checks the sender and the route, holds back a follower while a missing leader needs space, and lets local collisions take priority. Reservations expire in 1.2 seconds. Players joining within the same second start from a common tick, catching up at up to three steps per frame for at most a second. Different start windows can still leave different histories.

</details>

<details>
<summary>Live checks</summary>

Marina received 6 of 6 snapshots. The receiver identified 2 queue groups and constrained vehicle movement on 5 simulation steps across cars.

Two isolated Chromium clients stood five metres apart on the real staging relay for 24 seconds per site per run. Each result uses the worse direction. The largest individual pedestrian gap was 12.55 m at Marina despite the low p95. Cars need p95 at most 3 m and every gap under 8 m. Walkers need p95 at most 1.5 m. Both need matching models and at most one missing sample per three paired. Fixed objects and parked cars matched in every run. Live runs see different traffic. The app restarted after the first Marina sample. The first Francia sample ran separately after the restart.

| Site and run | Car p95 | Peak | Walker p95 | Walker peak | Unpaired / paired cars | Unpaired / paired walkers | Cars sent again / split | Worst car follow-ups |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Marina 1 | 7.376 | 22.44 | 0.045 | 12.55 | 181 / 19803 | 42 / 132916 | 4 / 14 | 0 |
| Francia 1 | 4.933 | 95.32 | 0.050 | 3.10 | 26 / 9458 | 318 / 45409 | 0 / 3 | 0 |
| Marina 2 | 0.519 | 6.29 | 0.036 | 0.28 | 52 / 19194 | 0 / 43355 | 1 / 2 | 0 |
| Francia 2 | 0.272 | 2.08 | 0.051 | 1.19 | 18 / 10181 | 0 / 32999 | 0 / 0 | 0 |

Marina 1 · apeBummuli on route 7122, ID 3616368374.

Francia 1 · apeCrate on route 5117, ID 1040612283.

Marina 2 · delivery-minivan on route 6127, ID 3557862100.

Francia 2 · vespa on route 5135, ID 2647648517.

</details>

<details>
<summary>Local replay and performance</summary>

276 automated checks passed. Nine staging files matched the local build, including the version, page, scripts and music. The relay and production game were unchanged.

The two local browsers ran at 30 and 24 Hz using real encoded queue data. Both stayed in place. Moving and parked refer to the update cadence. The ordinary window lasts nine seconds and the harder one 24 seconds. The replay estimates the join history of an earlier live failure.

| Window | Send cadence | p95 metres | Peak metres | Bytes sent | Traffic p95 ms |
| --- | --- | --- | --- | --- | --- |
| Ordinary | parked | 0.70 → 0.51 | 6.93 → 0.77 | 72 → 72 | 0.80 → 0.70 |
| Ordinary | moving | 0.69 → 0.51 | 6.93 → 0.77 | 672 → 672 | 1.00 → 0.70 |
| Rush | parked | 67.65 → 1.92 | 107.12 → 11.78 | 152 → 152 | 0.80 → 0.70 |
| Rush | moving | 69.28 → 2.20 | 125.77 → 11.77 | 1312 → 1312 | 0.80 → 0.70 |

Previous staging d5ed2259 → current staging. Two runs per build in reverse order on the repeat, each starting at 70% CPU idle or more. Chromium at 844 × 390, 2× pixel density and 4× CPU slowdown. This isolated graphics check runs offline. The paired replays measure online traffic CPU work separately. Other builds consumed CPU during the first staging pass. With lower contention, staging ran at 58.8 to 60 FPS in both areas and saw no frames over 50 ms. These offline runs measure rendering under variable load. They cannot isolate the effect of online queue ownership. Physical phone performance remains unverified.

| Site | Camera | Old FPS | Staging FPS | Old p95 ms | Staging p95 ms | Over 50 ms, old / new |
| --- | --- | --- | --- | --- | --- | --- |
| Francia | fixed 1 | 59.8 | 30.5 | 19.1 | 38.9 | 0 / 0 |
| Francia | sweep 1 | 53.1 | 29.9 | 21.2 | 42.4 | 0 / 1 |
| Marina | fixed 1 | 54.2 | 41.0 | 21.8 | 43.1 | 0 / 3 |
| Marina | sweep 1 | 49.3 | 31.3 | 24.4 | 40.4 | 0 / 0 |
| Francia | fixed 2 | 60.0 | 60.0 | 19.2 | 19.3 | 0 / 0 |
| Francia | sweep 2 | 60.0 | 60.0 | 19.2 | 18.8 | 0 / 0 |
| Marina | fixed 2 | 58.3 | 60.0 | 20.6 | 19.6 | 0 / 0 |
| Marina | sweep 2 | 50.7 | 58.8 | 25.2 | 20.1 | 0 / 0 |

</details>

<details>
<summary>Relay use</summary>

In the 32-player Marina test, seven delayed cars used 192 B parked or 1,216 B moving per minute before forwarding, unchanged. Queue updates ride existing poses with a 32 B cap. There were zero additional messages.

A separate stress test keeps twelve full-ID clocks delayed by four seconds, including requests for a second reading, per player for one minute. Moving players send ten poses per second, parked players one every ten seconds. Each layout uses 32 players. A longer street now serves previously uncovered players, so more bytes travel. On the 155 m street the estimate increased from 14.5 to 66.9 B/s per player. Estimates assume every peer within 55 m receives every suffix. This measures queue bytes, excluding transport, other events and billing.

| Layout | Cadence | Owners | Upload B/min | Est. forwarded B/min | Est. B/s per player |
| --- | --- | --- | --- | --- | --- |
| cluster | parked | 1 → 1 | 240 → 240 | 7440 → 7440 | 3.88 |
| cluster | moving | 1 → 1 | 2520 → 2520 | 78120 → 78120 | 40.69 |
| bridge | parked | 1 → 1 | 288 → 240 | 6480 → 6960 | 3.62 |
| bridge | moving | 1 → 1 | 2640 → 2520 | 56520 → 76920 | 40.06 |
| street | parked | 1 → 3 | 240 → 720 | 2688 → 12240 | 6.38 |
| street | moving | 1 → 3 | 2520 → 7560 | 27840 → 128520 | 66.94 |
| spread | parked | 1 → 16 | 1680 → 3840 | 3120 → 7440 | 3.88 |
| spread | moving | 1 → 16 | 6120 → 40320 | 9720 → 78120 | 40.69 |

Run `node tools/bench/queue-budget.mjs` from the repository root.

</details>

## 21 December · Traffic on staging d5ed2259

**3/4 live traffic checks passed. Both Francia checks passed. At Marina the worst gap went from 0.63 m in the first run to 114.75 m in the second. Production stays on 0.5.516.**

Both players start with the same route and timetable. On production, ordinary braking can put a car roughly 1.25 m behind schedule. On staging a car can wait for a blocked road to clear. A late joiner can miss that stop, so the whole queue can form differently.

All six Marina snapshots arrived. Of 42 vehicle records, 32 already matched, one had left the simulation, two needed confirmation and seven triggered corrections. Two of those seven repositioned an unseen vehicle. On the second run, only 8 of 32 vehicles over 3 m apart had a recorded follow-up. The worst car on route 7306 had one copy stopped and the other moving for 11.82 seconds. The route clocks were 20.14 seconds apart at peak drift. Walkers passed 4/4 checks.

Next, have one nearby player share the order of the queue and the stop or release time at the front. Test late joins and blocked approaches before release.

<details>
<summary>Live checks and architecture</summary>

The sender sees its own delays. It can miss a car blocked only on the other screen. The online switch also controls pedestrians, so disabling it would change both systems. Within 55 m the lowest eligible handle sends the queue on ordinary position updates. Marina packs up to seven departures using the shared tile dictionary. Outside the trial, the same space holds four full IDs. The receiver validates the owner, tick and road data before checking the berth. A correction can change timing, never the car’s identity.

The sender reserves up to two existing records for follow-ups. The receiving player can also request a second reading for a car still moving freely. Both ends must be hidden and the space clear for an immediate move. A visible gap of at least 8 m can trigger a gradual response. Local braking still wins. Francia uses individual clocks. New arrivals across town check the rear of the vehicle for obstructions.

Two independent Chromium sessions, five metres apart on the staging relay, 24 seconds per site per run. Measurements in metres use matching IDs at common times and the worse direction. Cars need p95 ≤ 3 m and peak < 8 m. Walkers need p95 ≤ 1.5 m. Each direction needs matching models and at most one missing sample per three paired. At Francia the same walker (2058254639) reached 11.58 m apart on the first build and 12.06 m on the revised build, each time with one copy at the same spot. That outlier still needs work. Fixed objects and parked cars matched in every run. Client clock offsets differed by 2 to 52 ms. Each post-split send counts a new queue timestamp observed during the trace after the first gap over 3 m. Snapshot totals include the join.

| Site and run | Car p95 | Peak | Walker p95 | Walker peak | Unpaired / paired cars | Unpaired / paired walkers | Cars sent again / split | Worst car follow-ups |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Marina 1 | 0.137 | 0.63 | 0.038 | 0.24 | 55 / 20662 | 72 / 105233 | 0 / 0 | 0 |
| Francia 1 | 0.135 | 1.94 | 0.056 | 12.06 | 13 / 9773 | 26 / 84802 | 0 / 0 | 0 |
| Marina 2 | 70.923 | 114.75 | 0.038 | 2.28 | 1598 / 19735 | 53 / 129360 | 8 / 32 | 1 |
| Francia 2 | 0.205 | 1.02 | 0.055 | 4.26 | 17 / 8665 | 19 / 99047 | 0 / 0 | 0 |

- Marina 2 · city-micro on route 7306, ID 3934851970.

Before deployment, one live pair on ee0756b8 measured 21.13 m p95 and 50.83 m peak at Marina, 0.18 m and 2.49 m at Francia. Each live run sees a different shared time and traffic history. The live results therefore vary between runs.

All four live traffic checks failed on the first trial build 5d10b4dc. Both Marina runs received every snapshot. Of 42 vehicle records, 34 were already close, two were below 3 m, four needed another reading and two corrected an unseen car. No packets failed validation. Across both sites, only 8 of 48 vehicles observed over 3 m apart got another recorded send after the split. Counts are per run. None of the four worst vehicles got one.

</details>

<details>
<summary>Local validation and performance</summary>

256 automated checks passed. The deployed version, HTML, three scripts and four music files matched the local build.

32 simulated players in one minute, seven cars at Marina. The group sent 192 B parked and 1,216 B moving in extra queue data before relay fan-out, identical to the previous build. No queue-only messages. Existing 32 B cap and 55 m audience. No relay deployment.

Two stationary players, 744 ms join difference at 30 and 24 Hz. With parked updates, p95 went from 0.704 to 0.698 m and peak stayed at 6.93 m. With frequent updates, p95 fell from 0.765 to 0.692 m and peak fell from 8.55 to 6.93 m. The pair used 72 B and 672 B respectively, unchanged. The traffic update took 0.8 to 1.0 ms at p95 with frequent updates during high host load.

On the first trial build the frequent-update peak rose to 8.82 m. A hatchback on route 7468 had its position corrected four times and lost its speed after each correction. The scheduler treated a pending clearance check as a stop. The revised build holds position until the check runs and preserves rolling speed on a clear road. At 4.9 seconds the owner was driving at 9.12 m/s. The first receiver recorded 0 m/s and the revised one recorded 8.91 m/s.

Local Chromium, 844 × 390 at DPR 2 and 4× CPU slowdown. Multiplayer off. Old is ee0756b8 and staging is d5ed2259. Each camera was sampled for six seconds per pass. The last four rows show the repeat. The repeat started at 73% CPU idle for the old version and about 30% for staging. The host was busier on staging, which limits the comparison. The first pair started at 72% and 74% idle. Physical phone performance remains unverified.

| Site | Camera | Old FPS | Staging FPS | Old p95 ms | Staging p95 ms | Over 50 ms, old / new |
| --- | --- | --- | --- | --- | --- | --- |
| Francia | fixed | 59.8 | 59.4 | 18.7 | 18.9 | 0 / 1 |
| Francia | sweep | 59.8 | 59.8 | 18.7 | 18.7 | 0 / 0 |
| Marina | fixed | 59.2 | 59.5 | 19.5 | 19.5 | 0 / 0 |
| Marina | sweep | 55.7 | 52.5 | 21.8 | 23.5 | 0 / 0 |
| Francia | fixed 2 | 60.0 | 59.2 | 18.7 | 19.3 | 0 / 0 |
| Francia | sweep 2 | 58.6 | 58.0 | 19.9 | 19.6 | 0 / 0 |
| Marina | fixed 2 | 60.0 | 49.9 | 18.6 | 27.1 | 0 / 0 |
| Marina | sweep 2 | 57.5 | 39.6 | 20.2 | 30.0 | 1 / 0 |

Use node tools/bench/staging-pair.mjs --live-stg --long in an empty staging room. For the local pair use node tools/bench/marina-queue.mjs dist-stg 30 24 --exchange=moving and repeat with --exchange=parked. Add --inspect=998458172 to record the hatchback on both clients. Run node tools/bench/marina-francia.mjs dist-stg new for the frame tests.

</details>

## 21 December · Borgo Vecchio and Marina on staging ee0756b8

**Production stays on 0.5.516.** Passed 246 local checks, 1/6 live traffic checks and 6/6 live pedestrian checks. Late join queue disagreement still blocks production.

The first fix stopped the moving glow, but two lights still switched on as you approached. The city now bakes every lamp’s wider glow into its local light map as the area loads. The car still has working headlights.

In Borgo Vecchio at 23:00 we kept the camera, scenery and sky fixed, switched off the headlights and moved the player 55 m. The first fix changed up to 361,294 pixels by more than two colour levels. With the baked field all 22 samples matched the starting frame exactly. Reproduce with `node tools/bench/borgo-lights.mjs dist-stg` and add `--timing` to measure frame times.

Piazza Marina is the first trial. One nearby player sends up to seven departures in 32 spare bytes. Only players within 55 m can receive them. A joining player checks the road version and owner, then uses the next traffic tick to place missing cars where there is room. The trial uses two readings before adjusting a visible car. Elsewhere, each update carries up to four separate car clocks.

Marina passed the latest drive. Francia still showed an 82.85 m gap. In the first two Marina tests all 15 snapshots arrived, yet none corrected a vehicle. Two players can still see different queues. Next, trace which departures are missing from the snapshots and which corrections the receiving client declines.

Distances include matched IDs only. Runs 1 and 2 tested the first fix. Run 3 tested the baked lighting. Each pair joined five metres apart and ran for 24 seconds. Distances in metres show the worse direction. Traffic needs p95 ≤ 3 m and peak < 8 m. Walkers need p95 ≤ 1.5 m. Both require matching models and no more than one unmatched sample per three paired samples.

| Live | Cars p95 | Peak | Walk p95 | Cars missing / paired | Walk missing / paired | Snapshots applied / sent |
|---|---:|---:|---:|---:|---:|---:|
| Marina · 24f0e21d · 1 | 11.61 | 15.90 | 0.06 | 214 / 18014 | 176 / 79691 | 12 / 12 |
| Francia · 24f0e21d · 1 | 4.38 | 18.66 | 0.06 | 14 / 10105 | 121 / 74533 | 0 / 0 |
| Marina · 24f0e21d · 2 | 65.04 | 105.43 | 0.04 | 713 / 20317 | 40 / 130438 | 3 / 3 |
| Francia · 24f0e21d · 2 | 14.63 | 49.69 | 0.09 | 113 / 9369 | 33 / 99220 | 0 / 0 |
| Marina · ee0756b8 · 3 | 0.78 | 2.74 | 0.04 | 84 / 20546 | 773 / 69714 | 3 / 3 |
| Francia · ee0756b8 · 3 | 31.90 | 82.85 | 0.06 | 18 / 10534 | 28 / 72284 | 0 / 0 |

Marina · 24f0e21d · 1 · 0 queued for admission, 0 motion corrections, fixed 1984/1984 match, parking 483/483 match.

Francia · 24f0e21d · 1 · 0 queued for admission, 0 motion corrections, fixed 805/805 match, parking 522/522 match.

Marina · 24f0e21d · 2 · 0 queued for admission, 0 motion corrections, fixed 1984/1984 match, parking 483/483 match.

Francia · 24f0e21d · 2 · 0 queued for admission, 0 motion corrections, fixed 805/805 match, parking 522/522 match.

Marina · ee0756b8 · 3 · 0 queued for admission, 0 motion corrections, fixed 1984/1984 match, parking 483/483 match.

Francia · ee0756b8 · 3 · 0 queued for admission, 0 motion corrections, fixed 805/805 match, parking 522/522 match.

Local replay with 744 ms stagger, 30 and 24 FPS, two update cadences at the same fixed position.

Parked · 0.70 m at p95, 6.93 m peak, 2 of 2 batches applied, 72 B across both players.

Moving · 0.77 m at p95, 8.55 m peak, 20 of 20 batches applied, 672 B across both players.

In a simulated minute with 32 nearby players and seven queued cars, queue data used 192 bytes parked and 1,216 bytes moving across all senders. These are added payload bytes before relay fan-out. No queue-only sends. No change to the relay.

Same local Chrome test with a mobile viewport, pixel ratio 2 and 4× CPU slowdown. Fixed camera and slow pan, multiplayer off. Old is 24f0e21d. New is ee0756b8. Two earlier runs failed the camera sweep check on a busy host. Only valid reruns are shown. Each Borgo sample lasted six seconds. This does not measure a physical phone.

| Build | Place | Camera | FPS | p95 ms | Frames over 50 ms |
|---|---|---|---:|---:|---:|
| new | Francia | fixed | 60.1 | 18.8 | 0 |
| new | Francia | sweep | 58.7 | 19.9 | 0 |
| new | Marina | fixed | 59.7 | 19.0 | 0 |
| new | Marina | sweep | 54.8 | 22.2 | 0 |
| old | Francia | fixed | 60.0 | 18.7 | 0 |
| old | Francia | sweep | 59.8 | 19.1 | 0 |
| old | Marina | fixed | 58.0 | 20.9 | 1 |
| old | Marina | sweep | 52.6 | 23.0 | 0 |
| old | Borgo 23:00 | Fixed 1 | 60.0 | 19.2 | 0 |
| old | Borgo 23:00 | Fixed 2 | 59.9 | 18.9 | 0 |
| new | Borgo 23:00 | Fixed 1 | 60.0 | 19.4 | 0 |
| new | Borgo 23:00 | Fixed 2 | 60.1 | 19.6 | 0 |

## 21 December · Shared queues on staging 853bb0c6

**Production held** · 0 / 4 live traffic tests passed. Staging 853bb0c6 passed 234 automated checks. Production remains on 0.5.516. Four radio previews passed byte checks on staging and still return 404 on the production music host.

Nearby players now use the same road density rules, position precision and 30 Hz traffic clock from the start. Slowing behind a scooter preserves priority at a crossing. Drivers leave room for the rear of a turning car and catch up only within braking distance. The staging build also includes the revised 3D faces.

Traffic started 6.4 seconds apart at Marina even though the clients’ clocks agreed within 0.5 ms. The two queues had different histories by the time both streets were ready. A normal player update has room for up to four corrections. At Marina, 18 vehicles were over 3 m apart at once in the first 853bb0c6 run. Correcting them individually at that instant would take at least five full payloads. A change at the front of a queue can affect many followers.

**Next** · Give a joining phone the order of the queue, the driver with right of way and the tick they belong to. Test whether it can replay just the nearby junction without adding relay messages.

<details><summary>Live comparison at Piazza Marina and Francia</summary>

Two clients joined staging five metres apart. Each test lasted 24 seconds. Results show the worse direction. Traffic must stay within 3 m at p95 and below 8 m at peak. Walking must stay within 1.5 m at p95. Unpaired samples are reported separately.

| Live test | Traffic p95 m | Peak m | Walking p95 m | Peak cars over 3 m | Unpaired / paired | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Marina · 1 | 24.063 | 57.865 | 0.053 | 18 | 1051 / 19352 | Hold |
| Francia · 1 | 0.666 | 11.33 | 0.061 | 2 | 20 / 9212 | Hold |
| Marina · 2 | 0.752 | 20.409 | 0.037 | 4 | 596 / 19754 | Hold |
| Francia · 2 | 7.434 | 48.623 | 0.137 | 2 | 109 / 8456 | Hold |

| Run | Worst vehicle | Vehicle IDs missing | Walker IDs missing | Walking peak m |
| --- | --- | --- | --- | --- |
| Marina · 1 | urban-e-scooter | 5 | 5 | 6.81 |
| Francia · 1 | commuter-e-scooter | 1 | 0 | 2.86 |
| Marina · 2 | station-wagon | 2 | 8 | 0.29 |
| Francia · 2 | vespa | 0 | 0 | 2.08 |

Missing IDs had no match during the comparison window. Counts include both directions. They can include vehicles entering or leaving the area. All matched models agreed.

Both clients agreed on all 2,789 fixed obstacles and 1,005 parked vehicles across the two locations on each run. Walking passed the p95 threshold, though a single pedestrian reached 6.81 m apart. In the first Marina run, the largest traffic separation was an e-scooter. The desktop saw more than four vehicles over 3 m apart in all 307 sampled frames.

</details>

<details><summary>Controlled queue replay and relay budget</summary>

Same road and camera positions with no relay. The second player starts 744 ms later except in the two control runs. The final app bundle matches the file served on staging. A matched start at 60 Hz nearly eliminates drift, but at mixed frame rates it still reaches 3.85 m.

| Marina replay | Hz | p95 m | Peak m | Unpaired samples |
| --- | --- | --- | --- | --- |
| Previous staging | 30 / 24 | 5.0318 | 10.1483 | 62 |
| Keep priority | 30 / 24 | 4.1495 | 9.2233 | 122 |
| Also protect turns | 30 / 24 | 4.2484 | 7.2805 | 65 |
| Also recover speed | 30 / 24 | 3.4742 | 6.9325 | 46 |
| Same changes | 60 / 60 | 0.6625 | 6.9299 | 90 |
| Simultaneous start | 30 / 24 | 2.8212 | 3.8479 | 38 |
| Simultaneous start | 60 / 60 | 0.0 | 0.0044 | 24 |

Run `node tools/bench/marina-queue.mjs dist-stg 30 24` and repeat with `--same-start` for the control. Repeat both at 60 60. Use `node tools/bench/staging-pair.mjs --live-stg --long` with an empty staging room for the live checks. The first live pass also recorded extra startup samples. The second used the stock script.

In a one-minute test with 32 simulated peers, the leader added 192 bytes while parked and 2,400 bytes while moving. No queue-only messages were sent. These are extra outgoing bytes before fan-out, excluding requests from followers.

Test a change in one junction before widening it to the city. Keep player impacts and confrontations first. Use a stable junction ID, a common tick and one nearby owner. Compare queue order and the head vehicle before sending changes. On a mismatch, send the smallest changed part with a sequence number. Confirm the receiver can rebuild it across tile boundaries, missing packets and owner changes. Check cost against the current 32-player trace before enabling it.

</details>

<details><summary>Rendering comparison</summary>

Chrome at 844 × 390, pixel ratio 2, with 4× CPU slowdown. Fixed and sweeping cameras tested using the previous staging build and the new one. This is a rendering comparison with multiplayer off. It does not measure a physical phone. Previous staging averaged 55.71 FPS across eight samples, with 0 frames over 50 ms. New staging averaged 52.90 FPS across eight samples, with 1 frames over 50 ms. One initial sweep failed its camera motion assertion and was excluded before repeating the full run. Separate pixel comparisons with static culling cached versus recomputed passed at six poses per site. The host reported 88% CPU idle at the initial baseline and 28%, 68% and 9% before the three repeats. The different loads prevent a reliable speed comparison.

| Scene | Build | FPS | p95 ms | Frames over 50 ms |
| --- | --- | --- | --- | --- |
| Francia fixed | before1 | 59.99 | 19 | 0 |
| Francia sweep | before1 | 60.01 | 18.8 | 0 |
| Marina fixed | before1 | 59.68 | 19.9 | 0 |
| Marina sweep | before1 | 58.98 | 20.1 | 0 |
| Francia fixed | after1 | 59.67 | 19.1 | 0 |
| Francia sweep | after1 | 59.69 | 19.4 | 0 |
| Marina fixed | after1 | 57.5 | 21.1 | 0 |
| Marina sweep | after1 | 53.82 | 22.2 | 0 |
| Francia fixed | before2 | 55.16 | 22 | 0 |
| Francia sweep | before2 | 52.99 | 22.6 | 0 |
| Marina fixed | before2 | 50.76 | 24.5 | 0 |
| Marina sweep | before2 | 48.14 | 25.4 | 0 |
| Francia fixed | after2 | 56.87 | 20.9 | 1 |
| Francia sweep | after2 | 48.1 | 24.6 | 0 |
| Marina fixed | after2 | 48.15 | 25.9 | 0 |
| Marina sweep | after2 | 39.38 | 31.1 | 0 |

</details>

## 21 December · Right of way on staging 701ace9c

**Release held** · Staging passed 217 automated checks. All six live traffic checks failed across three runs. Production remains at 0.5.516. The release also needs four Radio Palifornia files on the production music host.

For recognised crossings, both players use the scheduled arrival at the same junction to decide who goes first. A stable vehicle ID breaks ties. Approaching traffic now yields before a left turn and protects the scooter’s place even if it pauses. Nearby shared cars use a 30 Hz clock, with visual movement between ticks.

At Piazza Marina a Panda pulled into a scooter’s path as it paused. This trapped a queue on one screen. The recorded pair now clears in 1.4 seconds at all three reaction timings in isolation. On the latest build, a Vespa started 36 m apart and the gap grew to almost 80 m before the two copies caught up. In the second Francia test a single monopattino stopped three metres from one player and continued on the other screen. It ended 130 m apart.

Next, compare the queue that each client admits before it sees the other player. In the second Piazza Marina run, the bicycle was already 19.5 m apart at the first comparable sample. At 18 seconds it was waiting behind a hatchback on one screen and moving through the junction on the other. The next test needs identical starting traffic and staggered joins, with the same relay budget. On a third live test both sites met the 3 m p95 threshold, but individual vehicles separated by 9.37 m at Piazza Marina and 75.16 m at Francia. Both exceeded the 8 m limit.

<details><summary>Live staging results</summary>

Two separate Chrome sessions joined the staging relay five metres apart for 24 seconds at each site. We compared matching IDs at the same instant in both directions. Traffic must stay at or below 3 m at the 95th percentile and below 8 m at the worst point. The walking target is 1.5 m at the 95th percentile. Walking checks passed at both sites on each run. In each run, clients agreed on all 2,789 fixed obstacles and 1,005 parked cars. No matched model differed. The two clients observed the same staging build. Clock estimates differed by 0.20 to 31.95 ms. The second Marina run grew from 7.1 m p95 in the first six seconds to 32.4 m in the last six. In the first two Marina runs one side sent 12 queue corrections and the other received all 12.

| Location | Traffic p95 (m) | Peak (m) | Walkers p95 (m) | Peak (m) | Unmatched vehicles / walkers |
| --- | --- | --- | --- | --- | --- |
| Marina · First | 49.719 | 79.629 | 0.041 | 2.209 | 2 / 0 |
| Francia · First | 0.152 | 8.717 | 0.05 | 0.281 | 0 / 0 |
| Marina · Repeat | 26.19 | 52.864 | 0.043 | 1.996 | 4 / 0 |
| Francia · Repeat | 0.305 | 130.093 | 0.055 | 1.192 | 0 / 0 |
| Marina · Third | 2.505 | 9.374 | 0.04 | 2.302 | 0 / 0 |
| Francia · Third | 0.934 | 75.161 | 0.054 | 1.192 | 0 / 0 |

Run `node tools/bench/staging-pair.mjs --live-stg --long` with the staging room empty. The table shows the larger error in either direction. Unmatched counts are actors never paired in that direction.

The earlier 8a2852e8 build produced a browser exception during one live pair and invalid vehicle speeds during another. These captures are excluded from the final comparison. The live tool now checks all active street vehicle speeds and retains stack traces by site and client.

Run `node tools/bench/marina-queue.mjs dist-stg 60 60` for the shorter local cold-start case. The shared traffic clock is stepped, while tile streaming still runs on the browser clock. In the 60/60 Hz replay, traffic p95 fell from 50.34 m to 5.05 m and peak drift from 63.62 m to 10.17 m. The two directions combined had 477 unpaired samples, up from 32. Both builds missed the release target. The same vehicles could still be absent on one client for part of the recording. A separate focused test reproduced the Panda and scooter encounter on all three phases of the 10 Hz decision clock. All three cleared in 42 physics steps with no overlap. With 30 and 24 Hz peers, the same local replay still failed at 5.03 m p95 and a 10.15 m peak. The station wagon was already out of position in the first comparable frame.

</details>

<details><summary>Frame times and relay traffic</summary>

Before is staging c4ba3962. After is staging 701ace9c. Values follow the two runs in order. We reversed build order on the repeat. Local Chrome simulated touch at 844 × 390, pixel ratio 2, with a 4× CPU slowdown. We measured frame rate and slow frames offline. Every offline camera run started with at least 70% reported CPU idle. Traffic updates in a separate two-browser simulation at 60 Hz averaged 0.32 ms per frame on the old build and 0.23–0.25 ms on this one. Both had a 0.50 ms p95. The real staging pairs finished without browser errors or invalid speeds. In the Piazza Marina sweep the first run was 2.68 FPS slower and the repeat was 0.57 FPS faster. The two runs do not establish a speedup. This does not establish performance on an iPhone or Mali GPU.

| Camera | Before FPS | After FPS | Before p95 (ms) | After p95 (ms) |
| --- | --- | --- | --- | --- |
| Francia · fixed | 57.67 / 60.04 | 59.84 / 60.02 | 20.5 / 19.8 | 19 / 18.5 |
| Francia · sweep | 52.08 / 59.87 | 57.33 / 60.01 | 22.8 / 19.1 | 20.8 / 18.5 |
| Marina · fixed | 58.63 / 60 | 59.17 / 58.97 | 19.9 / 19.5 | 20.1 / 19.9 |
| Marina · sweep | 57.48 / 56.76 | 54.8 / 57.33 | 20.4 / 20.9 | 22 / 20.5 |

The wire format and the relay worker are unchanged. The 32-client stress test with 64 severe holds added 240 bytes per minute across the whole group while parked and 2,520 while moving. No new sends were required. This covers simulated uploads only. It excludes server fan-out and billing.

</details>

## 21 December · Junctions on staging c4ba3962

**Release held** · 204 automated checks passed. Only the first Francia session met all live thresholds. Staging is ready for testing. Production stays on 0.5.516. In Piazza Marina a queue stopped on one screen and kept moving on the other. At Francia the largest gap exceeded the limit by 88 cm.

Street vendors and traffic now use the same shared centre. Up to four spare slots inside the existing fleet limit protect nearby cars from disappearing and rejoining across a junction. Drivers leave room for turning cars and scooters.

At Piazza Marina, a Panda and a Punto stopped near (590, −242). The station wagon behind them waited through the entire second recording on one client. The other copy drove away. In 18.8 of 21.1 comparable seconds one copy was stationary and the other exceeded 2 m/s. The two street clocks differed by only 4 ms.

The next fix needs to preserve the order of vehicles already entering a junction when another player arrives. In a local replay, fixed 30 Hz traffic ticks cut the 95th-percentile gap from 10.19 m to 0.19 m, but a Punto still stopped for a pedestrian on just one client. The night queue also split again. That experiment is off staging.

<details><summary>Live staging results</summary>

Two separate Chrome sessions joined the staging relay five metres apart for 24 seconds at each site. We compared matching IDs at the same instant in both directions. Traffic must stay at or below 3 m at the 95th percentile and below 8 m at the worst point. The equivalent walking target is 1.5 m at the 95th percentile. Both clients agreed on all 2,789 fixed obstacles and 1,005 parked cars in each pass. No matched model differed.

| Location | Cars p95 (m) | Peak (m) | Walkers p95 (m) | Peak (m) | Unmatched cars / walkers |
| --- | --- | --- | --- | --- | --- |
| Marina · Dusk | 9.352 | 23.141 | 0.042 | 2.491 | 0 / 1 |
| Francia · Dusk | 0.09 | 4.221 | 0.062 | 3.974 | 0 / 2 |
| Marina · Night | 69.341 | 113.212 | 0.038 | 1.966 | 3 / 0 |
| Francia · Night | 1.392 | 8.876 | 0.052 | 2.038 | 1 / 0 |

Run `node tools/bench/staging-pair.mjs --live-stg --long` with the staging room empty. The table shows the larger error in either direction. Unmatched counts are actors never paired in that direction.

To reproduce the night queue locally, run `node tools/bench/marina-queue.mjs dist-stg 30 30` on a local staging build. The two estimated cold starts are 744 ms apart and use simulated nearby peers. The nine-second test steps the shared clock while streaming and pedestrian updates still depend on the browser. On c4ba3962 it returned a failing exit code with a 50.32 m p95 gap and a 63.46 m peak. A change to braking alone did not release the queue. Combining it with a new right-of-way rule moved the standstill to the other client. Both experiments stayed local.

</details>

<details><summary>Frame times and relay cost</summary>

Each benchmark started after the host reported at least 70% idle CPU. The offline Chrome run used an 844 × 390 touch viewport at 2× pixel density and 4× CPU slowdown. Before is staging a8fa2295. After is c4ba3962. These runs measure rendering on a Mac. Both live views delivered 60 browser callbacks per second, with no intervals over 50 ms. Physical phone performance remains unverified.

| Camera | Before FPS | After FPS | Before p95 (ms) | After p95 (ms) |
| --- | --- | --- | --- | --- |
| Francia · fixed | 60.05 / 60.03 | 60.01 / 60 | 19.1 / 18.6 | 18.7 / 18.8 |
| Francia · sweep | 59.36 / 60.02 | 59.73 / 60.02 | 19.4 / 18.5 | 18.9 / 18.9 |
| Marina · fixed | 59.33 / 59.76 | 59.64 / 56.41 | 19.7 / 19.3 | 19.2 / 21.4 |
| Marina · sweep | 55.78 / 49.06 | 54.36 / 54.13 | 21.4 / 27.9 | 21.9 / 23.1 |

The 32-client stress test with 64 severe holds added 240 bytes per minute across the whole group while parked and 2,520 while moving. No new sends were required. This covers simulated uploads only. It excludes server fan-out and billing.

</details>

## 21 December · Multiplayer on staging a8fa2295

**Production held at 0.5.516** · 196 automated checks passed. Live traffic failed in both locations during the night run. The next fix is to make both players choose the same car to pass first at a blocked junction. A clock correction alone cannot release a car behind a physical obstacle.

Drivers now leave enough room to pass a parked car without braking again. Pedestrians check buildings across map boundaries, including the 114 m overhang at Piazza Marina. A late map tile can now correct a walking route.

<details><summary>Two-player verification</summary>

Two Chrome sessions joined the live staging relay five metres apart. Each 24-second trace compares matching IDs on a shared clock in both directions. Vehicles must stay within 3 m at the 95th percentile and below 8 m at the worst point. Walkers must stay within 1.5 m at the 95th percentile. Unmatched IDs are counted separately.

| Location | Traffic p95 (m) | Max (m) | Walkers p95 (m) | Max (m) | Unmatched cars / walkers |
|---|---:|---:|---:|---:|---:|
| Marina · night | 42.226 | 108.159 | 0.04 | 0.957 | 7 / 1 |
| Francia · night | 0.164 | 8.743 | 0.051 | 1.193 | 1 / 0 |
| Marina · morning run | 20.808 | 84.475 | 0.041 | 2.344 | 2 / 1 |
| Francia · morning run | 0.468 | 1.089 | 0.052 | 1.502 | 0 / 0 |

Both night samples matched all 2,789 fixed obstacles and 1,005 parked vehicles. A hatchback in Marina stopped near (673, −116) on one screen while the other copy drove on. First shared departures were observed after the local parking grid was ready on all four night cold starts. One earlier test on c5030275 disagreed on parking records despite equal totals.

Run `node tools/bench/staging-pair.mjs --live-stg --long` with the staging room empty. It reports frame pacing and first differences. No game packets were added for measurement.

</details>

<details><summary>Frame time and relay evidence</summary>

The two live views each delivered 60 browser callbacks per second at night on the Mac. The separate offline benchmark used a touch viewport at 844 × 390, 2× pixel density and 4× CPU slowdown. Host load changed during the reverse run, particularly at Francia. These measurements cannot confirm phone performance. Before is 9de545c1 and after is a8fa2295.

| Camera and run | FPS | p95 frame (ms) | Render (ms) |
|---|---:|---:|---:|
| Francia · fixed · after3 | 50.76 | 23.4 | 12.64 |
| Francia · sweep · after3 | 45.05 | 27.1 | 15.16 |
| Marina · fixed · after3 | 59.54 | 20.1 | 9.74 |
| Marina · sweep · after3 | 55.96 | 20.7 | 11.44 |
| Francia · fixed · before3 | 59.86 | 19.5 | 8.72 |
| Francia · sweep · before3 | 60.04 | 19.1 | 10.85 |
| Marina · fixed · before3 | 52.69 | 23.7 | 11.73 |
| Marina · sweep · before3 | 42.07 | 29.6 | 15.26 |
| Francia · fixed · after4 | 57.77 | 20.8 | 10.98 |
| Francia · sweep · after4 | 49.22 | 23.6 | 13.81 |
| Marina · fixed · after4 | 54.77 | 22.4 | 11.28 |
| Marina · sweep · after4 | 43.4 | 32.6 | 14.48 |

In a 32-player stress test with 64 severe holds, corrections added 240 bytes per minute across all 32 clients while parked or 2,520 bytes while moving. They used existing sends within the 32-byte limit. This measures test uploads only. Actual relay fan-out and billing were not measured.

</details>

## 21 December · [Piazza Marina](https://stg.palermo-drive.it/?play&help=0&at=609,-185,-.62) and [Francia](https://stg.palermo-drive.it/?play&help=0&at=-3398.31,-4376.20,-1.178)

**Earlier staging build 9de545c1** · The building beside Palazzo Fatta now has one façade. Two live clients agreed on all 2,789 fixed obstacles and 1,005 parked vehicles across the two test blocks. Moving traffic and some pedestrians at dusk still fall out of sync. The 60 FPS target needs an on-device check. Production stays on 0.5.516. The relay is unchanged.

<details><summary>Graphics and performance evidence</summary>

The two copies had the same 64-edge outline but differed in height by one metre. We kept all six courtyards. Across five views a 2 mm camera move changed 2,113–8,034 pixels before and 2–6 after, counting RGB shifts over 28 in an 84,460-pixel area. Screenshots compare local captures of the two façades.

The renderer reuses visibility decisions for still scenery only when the camera, projection and surrounding occlusion data match. Moving actors still update. At Francia the new terrain groups submitted 8,877 fewer triangles per view on average for the dense tunnel tile across 28 views. No resolution, distance or detail settings changed.

In an isolated on/off comparison, the still-view visibility check fell from 3.51 to 2.49 ms at Marina and from 2.42 to 1.60 ms at Francia. All 12 full-resolution comparisons with the cache enabled and disabled matched pixel for pixel.

Local Chrome on a Mac, 844 × 390 at 2× pixel density and 4× CPU slowdown. Each sample covers six seconds after warm-up. The older build alone ranged from 39.8 to 59.3 FPS on the Francia sweep under changing machine load. These runs cannot establish a phone FPS gain.

Staging package 9de545c1, local check

| Local view | FPS | Frame p95 (ms) | Render (ms) |
| --- | --- | --- | --- |
| Francia · fixed | 60.0 | 18.9 | 8.68 |
| Francia · sweep | 59.9 | 19 | 10.67 |
| Marina · fixed | 59.7 | 19.4 | 10.01 |
| Marina · sweep | 56.5 | 20.4 | 11.32 |

3c1bbaa2 → 51d6cfdd, newer build ran first

| Local view | FPS | Frame p95 (ms) | Render (ms) |
| --- | --- | --- | --- |
| Marina · fixed | 55.8 → 60.0 | 21.5 → 19.3 | 11.5 → 9.7 |
| Marina · sweep | 55.9 → 57.1 | 21.4 → 20.6 | 11.6 → 11.1 |
| Francia · fixed | 60.0 → 60.0 | 18.7 → 18.9 | 9.5 → 8.6 |
| Francia · sweep | 60.0 → 60.0 | 18.7 → 18.7 | 10.6 → 10.5 |

3c1bbaa2 → 79e8b10b before the queue follow-up, mean of two runs per build in A–B–B–A order

| Local view | FPS | Frame p95 (ms) | Render (ms) |
| --- | --- | --- | --- |
| Marina · fixed | 49.8 → 56.0 | 24.4 → 21.6 | 13.3 → 10.9 |
| Marina · sweep | 51.3 → 51.4 | 25.0 → 22.9 | 12.8 → 12.7 |
| Francia · fixed | 52.0 → 59.5 | 22.7 → 19.5 | 12.2 → 10.2 |
| Francia · sweep | 49.6 → 54.2 | 23.9 → 22.4 | 13.7 → 12.5 |

</details>

<details><summary>Multiplayer, relay and deployment evidence</summary>

The two staging clients stood five metres apart on the real relay. Comparisons match street IDs at common simulation times within 60 m for pedestrians and 115 m for vehicles. Unpaired samples count both directions. For distances and appearances we report the worse direction. Each p95 is the distance within which 95% of matched samples fell. Traffic fails above 3 m at p95 or at 8 m maximum. The follow-up keeps confirmed stops for up to 4.2 seconds after a signal. Local collisions still take priority. A client stuck more than two seconds behind schedule can now ask for a correction even when there are no other events to report. In a previous trace one Vespa moved 99 m away from its counterpart waiting behind a Panda. On the final 24-second runs, the largest differences involved a hatchback on route 7137 and a small car on route 5118. For both, one client was using the queue clock and the other was running the normal schedule. At Francia the car was 4 m from the test point on one screen and 131 m from its counterpart. The two clocks for this route were 19.3 seconds apart. The two client world clocks were within 1 ms at the initial Francia check.

After the earlier dusk test showed nine appearance differences, a walker now stays while either nearby player is within 20 metres. The same check covers drivers. A blocked walker uses 35 metres. The latest Marina capture did not span the full dusk change. These checks cover two clients at a time, and occasional pedestrian outliers remain.

| Live pair | Walk p95 (m) | Walk max (m) | Traffic p95 (m) | Traffic max (m) | Unpaired traffic samples | Paired traffic samples | Walker appearance mismatches |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Marina · 5 s | 0.047 | 12.631 | 0.031 | 0.853 | 229 | 3187 | 0 |
| Francia · 5 s | 0.06 | 1.192 | 13.513 | 13.702 | 39 | 1431 | 0 |
| Marina · 24 s | 0.042 | 12.944 | 7.476 | 83.979 | 741 | 16093 | 5 |
| Francia · 24 s | 0.062 | 2.124 | 15.916 | 131.434 | 576 | 7684 | 0 |

94 online, 68 traffic and 17 street life tests passed. The 32-client simulation added 192 bytes parked or 2,400 bytes moving across a minute of existing uploads, with no extra sends. With long stops, a separate 32-client test capped requests from the second player at 120 bytes per minute on existing updates. The same 3,421 obstacles and 280 parking slots appeared across four local loads near Fatta. The staging page, version, game, two workers and four radio tracks matched the release files.

Cloudflare staging deployment 8ded684b-61f7-4611-89d1-b5095a706617, asset key 6bcdfc8816. Recheck with `node tools/bench/staging-pair.mjs --live-stg --long` in an empty room. Omit `--long` for five seconds per location. Next isolate the first local braking difference around the same departure before increasing traffic correction frequency.

</details>

## Previous staging pass · seven new stops

**3c1bbaa2** · Three station entrances, two museums and two Kalsa buildings are ready to walk. The four test blocks generated the same obstacles and parking across independent loads. Production stays on the 0.5.516 Mali experiment.

| Area | What to look for | Open check |
| --- | --- | --- |
| [Piazza Marina](https://stg.palermo-drive.it/?play&help=0&p2p=off&cloud=off&time=13&at=606,-195,-1.929) | The extra building covering Palazzo Fatta is gone. Four arches support the terrace with its railing, plants and canopy. | Render cost across the square |
| [Santa Cecilia](https://stg.palermo-drive.it/?play&help=0&p2p=off&cloud=off&time=13&at=369,170,1.165) | Walk up three treads to all three walnut doors. Look up at the fanlights and the five upper windows. | The roof ornament is an approximation. Both Kalsa visits are exterior only. |
| [Döderlein](https://stg.palermo-drive.it/?play&help=0&p2p=off&cloud=off&time=13&at=908.58,406.85,2.13) and [Gemmellaro](https://stg.palermo-drive.it/?play&help=0&p2p=off&cloud=off&time=13&at=-143.66,760.52,-2.933) | Walk to the doors from both sides. The walls and parking leave room for the approaches. | Check the exact door design on Via Archirafi. |
| [Francia](https://stg.palermo-drive.it/?play&help=0&p2p=off&cloud=off&time=13&at=-3398.31,-4376.2,-1.178), De Gasperi and San Lorenzo Colli | Cross the open forecourt, check the clear landing and look for the roofs over the stairs. | More of the street is visible through Francia. Check sustained frame time there. |

<details><summary>Street generation, playtest coverage and reference photographs</summary>

The city renderer uses the same 384 × 512 texture for each civic building’s front and sides. The automated check now paints both parts of all ten civic buildings. A missing variable had left a black wall even though the geometry passed. Palazzo Fatta uses 464 triangles in four meshes. Santa Cecilia uses 644 in two. [Fatta street](https://www.palermodavedere.it/gallery/IMG_8212.jpg) · [Terrace](https://panormus.es/Palermo/Via-Vittorio-Emanuele/Piazza-Marina/Palazzo-Fatta/terraza-Palazzo-Fatta.jpg) · [Theatre](https://www.palermodavedere.it/gallery/DSCN4294.jpg) · [Theatre detail](https://cdn-media.italiani.it/site-palermo/2019/04/20190424_102156-1024x890.jpg)

The street generator previously read the kerb of a neighbouring tile that might still be loading. One Ape taxi outside its block shifted later random choices. After fixing the taxi, the test exposed a café bench across the same boundary. All procedural kerb checks now stay within the generating tile, and both ends of the taxi must fit. A consistent raster readback path also keeps the road masks stable. These changes run during generation, with no new relay messages.

The release passed 26 walks across four buildings, seven station sites, the landmark clearance and foot tests, peripheral landmarks, parking clearance and photo revisions. Of 1,288 landmark registrations scanned, 924 had indexed surfaces, 330 had no faces and 34 were empty. Zero indexing errors. The city catalogue has 1,567 entries and 446 linked photo records.

Run `PD_REPLAY_MODES=1 PD_REPLAY_STRICT=1 node tools/bench/street-replay.mjs dist-stg 4` with the release directory. Each block loads four times, using default workers, local masks, workers off and default workers again. The check compares parking keys, models and ordered fixed collision objects. It does not test live traffic, shared impacts or cross-device drift.

| Replay area | Unique fixed collision objects | Parking spaces | Differences over four loads |
| --- | ---: | ---: | ---: |
| Gemmellaro | 764 | 322 | 0 |
| Döderlein | 1,188 | 546 | 0 |
| Piazza Marina | 1,984 | 483 | 0 |
| Santa Cecilia | 2,701 | 314 | 0 |

All four cold asphalt checks and worker comparisons on eight tiles passed. Public staging version, page, game, two worker scripts and four preview tracks matched the package byte for byte. Cloudflare staging version `9b148c73-3ce1-4b78-a8f0-194e0b0e9417`, game version `0.5.stg-3c1bbaa2`, asset key `fef288fb27`. No production or relay deployment.

</details>

<details><summary>Frame times and limits of the comparison</summary>

Previous staging `bdc24a2c` → visual candidate `f9825bed`, measured before the final taxi and café seam fix. Mobile viewport 844 × 390, DPR 2, Chrome with 4× CPU slowdown, clear daylight, offline. Two six-second samples per build and view in A–B–B–A order. Mean FPS and mean per-run p95, with unrelated background activity on the host. These are directional results.

| View | FPS | p95 frame ms | Render ms | Calls | Triangles | Frames above 50 ms |
| --- | --- | --- | --- | --- | --- | --- |
| Francia | 60.0 → 60.0 | 19.2 → 19.1 | 7.11 → 9.05 | 160 → 392 | 97,894 → 440,935 | 0 → 0 |
| Palazzo Fatta | 49.2 → 47.5 | 28.4 → 29.2 | 11.60 → 11.90 | 359 → 363 | 384,000 → 392,538 | 2 → 3 |
| Santa Cecilia | 60.0 → 60.0 | 20.1 → 20.2 | 8.25 → 7.96 | 194 → 191 | 164,691 → 167,731 | 0 → 0 |
| Döderlein | 60.0 → 59.7 | 19.6 → 19.6 | 8.59 → 9.13 | 236 → 237 | 341,979 → 342,130 | 0 → 0 |
| Gemmellaro | 59.7 → 60.0 | 19.8 → 19.4 | 9.62 → 9.55 | 334 → 333 | 287,381 → 278,096 | 0 → 0 |

Palazzo Fatta ranged from 47.44 to 50.92 FPS before and 45.60 to 49.45 FPS after. Both runs miss the target and the ranges overlap. Removing the obstructing building at Francia exposes more geometry and raises render time even though FPS holds at 60. Prioritise both locations for phone profiling.

</details>

## Earlier checks by date

The entries below record what was local or deployed at the time of each check. The current staging status is above.


## Via Archirafi and Corso Tukory · two museum walks · 20 December · local

**You can reach both museum doors on foot.** The local build passed 12 walks on each of three fresh runs. The next check is street consistency. Loading the same build twice produced different parking spaces on the same block. This also happens in the earlier build. Staging remains at `bdc24a2c` and production retains the 0.5.516 Mali experiment.

| Place | What changed | Evidence and limits |
| --- | --- | --- |
| Museo di Zoologia Döderlein | A missing corner left the visible front behind its collision wall. Restored the corner, put a gap in the parked cars and added a step, green shutters and number 16. | [Via Archirafi](https://commons.wikimedia.org/wiki/File:Via_archirafi.jpg) · [University address](https://www.unipa.it/strutture/museozoologia/) · [Collection](https://www.musei.unipa.it/it/musei/museo-di-zoologia-p-doderlein). The door and heron sign are estimates. A clear picture of number 16 is still needed. |
| Museo di Geologia Gemmellaro | Cleared the large bin and bags from the entrance. A red panel, projecting sign, metal grille and stone step mark the doorway. | [Entrance photo](https://www.palermofelicissima.it/2021/07/30/il-museo-gemmellaro-di-palermo-un-gioiello-da-tutelare-marcello-mussolin/). The upper windows follow the ground-floor spacing by eye. |

The city review has ten pairs of game views under **Museums**. Both doors stay closed. The pictures cover the approaches, threshold, wider façade and roof at each site.

<details>
<summary>Walking checks, model cost and frame timing</summary>

Local build `app.20bd74bb19.js` includes the three northern stations. The comparison uses the previous local build at `648b6866`. Use `node tools/tests/museum-approaches.mjs <build-directory>` to replay the walks. The earlier build failed the Gemmellaro step check.

* Walk straight in and back at the centre and 80 cm to either side. The centre walk at Döderlein originally stopped 1.68 m from the visible door. The return from that doorway got stuck. All six approaches now stop 32.5 cm from the doors. All six returns reach 8.52 m. The measured rise is 20 cm at Döderlein and 22 cm at Gemmellaro.
* The two buildings still use two meshes and one 384 × 512 texture each. Combined geometry went from 730 to 908 triangles. Both signs share the wall texture. There is no new frame loop or network message.
* Landmark clearance, foot, peripheral landmarks, photo revisions and parking clearance passed. The walk index checked 1,288 registrations with zero errors. The catalogue includes 1,567 entries with 446 photo links. The local gallery decoded all 286 images at 390 and 1,280 pixels wide. The museum panel fits both widths.

In throttled desktop Chrome the new Gemmellaro views ran at 59.7–60.0 FPS. Döderlein ran at 51.6–52.9 FPS with three frames over 50 ms. The earlier build varied from 45.4 to 53.6 FPS there. Another build was using the CPU, so these samples cannot establish a speed change.

Desktop Chrome ran offline at 844 × 390, pixel ratio two, with 4× CPU throttling. Each fixed view ran for six seconds after warm-up in the order earlier, local, local, earlier. Traffic and streamed street objects can vary. Test the Döderlein view on a phone and repeat the benchmark with a quiet CPU.

| Camera | Earlier FPS | Local FPS | Earlier p95 gap in ms | Local p95 gap in ms |
| --- | --- | --- | --- | --- |
| Döderlein entrance | 53.63 / 45.42 | 51.64 / 52.92 | 24.7 / 29.6 | 28.5 / 28.7 |
| Gemmellaro entrance | 60.01 / 53.61 | 59.74 / 59.86 | 19.8 / 23.2 | 19.7 / 20.1 |
| Along Corso Tukory | 59.78 / 44.84 | 59.89 / 60.03 | 20.1 / 27.6 | 20.1 / 20.5 |

</details>

<details>
<summary>Open issue · fresh loads can generate different parking layouts</summary>

Run `node tools/bench/street-replay.mjs <build-directory> 3`. The probe opens independent contexts with multiplayer and cloud saves off. It waits for the target tile to complete. It compares model and initial pose for fixed objects and the shared slot key and model for parked vehicles. Every run compares against the first load. The parking counters cover the page at capture time.

* On the earlier build, tile `-1_1` varied between 318 and 322 parking slots. One load lost 22 keys and gained 26. The museum build reproduced the same discrepancy.
* On tile `1_0`, two museum runs matched. The third lost 56 parking keys, gained 49 and changed three models in shared slots. Independent captures of the earlier build also showed this variation.
* In a pair of earlier and new loads with the same surrounding layout, the collision grid differed by exactly one bin near Gemmellaro and one parked Panda at `201200:915,402`. The doorway exclusions run after choosing the objects and keep the rest of the random sequence intact.

On both blocks the first observed difference in placement order was a bollard, before the parking changes. In a separate test, setting `PD_MASK_READBACK=1` asked Chrome to favour frequent reads on 1024 × 128 canvases. All three loads matched at each museum in that small sample. This is a lead for further testing. The game still uses its existing renderer. Compare asphalt masks, wall checks and existing obstacles near the first differing bollard. Check two simultaneous clients before relying on shared parking IDs. These offline results do not establish how often online players see different streets.

</details>

## North Palermo · three station entrances · 20 December · local

**Francia is open from the street.** The player can cross the forecourt and descend the steps. I checked three new approaches and repeated four earlier ones. All 34 walks and three roof checks passed. Staging still has bdc24a2c and production retains the 0.5.516 Mali experiment.

| Entrance | Change | Photo used |
| --- | --- | --- |
| Francia | Removed the solid building that stopped the player 3.74 m short of the old stair centre. The stair now sits under the hall, clear of the tracks. | [Street](https://commons.wikimedia.org/wiki/File:Palermo_Francia_train_station.06.jpg) · [Corner](https://commons.wikimedia.org/wiki/File:Palermo_Francia_train_station.07.jpg) |
| De Gasperi | Raised the landing 13.5 cm above the garden and installed a grey marker with a red M. | [Mobilita Palermo](https://palermo.mobilita.org/2024/07/05/foto-apre-de-gasperi-sul-passante-ferroviario-di-palermo/) |
| San Lorenzo Colli | Opened the centre between two metal screens. The canopy fits the strip between the road and the tracks. | [Entrance](https://commons.wikimedia.org/wiki/File:Palermo_San_Lorenzo_train_station.05.jpg) |

**Next check** · Measure the street facing Francia on a phone. The open roof reveals more of the city. The stairways stop at the rear wall. The game has no underground platforms at these entrances.

<details>
<summary>Local checks, frame times and remaining limits</summary>

The screenshots and timing tests used `app.1523437753.js`. The final local build `app.d8082af4b3.js` uses a compatible array lookup for older browsers. Both builds passed the station tests. Run `node tools/tests/station-approaches.mjs path/to/build` against this version. The test uses the real walking code, with networking off. It checks entry, exit and both rails at six stops, three arches at the closed Lolli façade, six columns, the De Gasperi sign and three roof heights. At Francia the test starts 17 m from the new centre. I moved the spawn beyond the forecourt because the first long walk hit the player's own parked car. The collision rules stayed active.

The walk scan completed all 1,288 registrations with no errors. It indexed 924 models. The other 364 have no eligible faces or use empty or shared geometry. Clearance, foot contacts, the peripheral landmark suite and 417 photo revisions passed. All 446 photo records link to the inventory, including Francia at its new coordinates.

The three models went from 1,250 triangles across six meshes to 2,286 across seven, excluding the removed generic block. The screens reuse the existing sign textures. Geometry and collision positions are fixed, with no new network messages. Multiplayer and device performance need a separate check.

I measured five views twice per build, alternating the test order. Desktop Chrome ran at 844 × 390 with a pixel ratio of two and 4× CPU throttling. The local build ran at 59.7 to 60.0 FPS with 0 frames over 50 ms. Looking straight at Francia, draw calls rose from 161 to 392. Removing the solid building exposes the city behind it. This is the first view to test on a phone. Each value below is the mean of two six-second samples. The left value uses the earlier staging code built locally. The right uses the new entrances. Traffic can vary between runs.

| View | p95 frame gap (ms) | Render (ms) | Draw calls | Triangles |
| --- | --- | --- | --- | --- |
| Colli | 19.30 → 19.30 | 8.99 → 8.62 | 319 → 314 | 285,700 → 277,544 |
| De Gasperi | 19.65 → 19.55 | 8.88 → 9.90 | 348 → 347 | 390,757 → 393,642 |
| Francia across the street | 19.95 → 19.45 | 7.70 → 10.36 | 161 → 392 | 104,865 → 456,140 |
| Francia along the pavement | 19.65 → 19.25 | 9.87 → 9.97 | 359 → 408 | 261,509 → 339,415 |
| Francia looking out from inside | 20.70 → 19.40 | 10.87 → 10.43 | 399 → 455 | 418,595 → 539,612 |

</details>

## City and Sacchiatta on staging · 20 December · 20:58 GMT

**[Play build bdc24a2c](https://stg.palermo-drive.it/)** · All nine historic gates, the station and school approaches, the harbour, both towers, the Sacchiatta fan and Krust are together on staging. Production remains on 0.5.516. Earlier entries below describe each change at the time of its review.

| Start on staging | What to try | Result |
| --- | --- | --- |
| [Sferracavallo](https://stg.palermo-drive.it/?play&help=0&p2p=off&cloud=off&time=13&at=-7463,-9405,-1.571) | Walk west on the breakwater, then head back | 10,528 samples dry. Both walks stayed above water. Six Tonnara approaches passed. |
| [Isola](https://stg.palermo-drive.it/?play&help=0&p2p=off&cloud=off&time=13&at=-10169,-9528,-1.03) | Climb to the lookout door | Five stair round trips and four island approaches passed. |
| [Porta Nuova](https://stg.palermo-drive.it/?play&help=0&p2p=off&cloud=off&time=13&at=-740.82,390.98,-1.14) and [Fiera](https://stg.palermo-drive.it/?play&help=0&p2p=off&cloud=off&time=13&at=-634.49,-2805.24,-2.749) | Cross the arch and descend the station steps | 57 gate checks and 15 station checks passed. |
| [San Francesco](https://stg.palermo-drive.it/?play&help=0&p2p=off&cloud=off&time=13&at=-2827.18,-3197.33,.444) | Return along the side lane | One return stopped short. All 14 school checks passed on retry and 20 additional lane round trips passed across four browser loads. The cause remains open. |
| [Krust](https://stg.palermo-drive.it/?play&help=0&p2p=off&cloud=off&time=23&at=-730,-945,-2.858) | Walk in, order, recover at the WC and leave | Staging passed the pub walkthrough, including keyboard, touch and simulated controller. Radio Lamiera played two tracks before the previous track resumed. |

<details><summary>Release evidence and test limits</summary>

Cloudflare deployed the static staging site under version 3e03c363-b24a-4e58-8e1d-8a359eba3867. The public staging page, version manifest, app.913f71718a.js and worker.9646494e06.js matched the packaged files byte for byte. The game reports 0.5.stg-bdc24a2c. The relay and production were left unchanged.

A fresh staging session with test inventory wrapped from the first item to the last and back. Swiping left all 30 items intact. Eight store tests, the panel suite and the two-item battle cap passed locally. These browser tests do not measure physical phone performance. The next station pass should check the obstruction directly across the Francia entrance and the grass at De Gasperi.

</details>

## School railings · 20 December · 20:50 GMT

**Local only** · Four gate comparisons in the school review show the result of removing 9,820 triangles hidden by pillars. The 14 school walks and the city clearance test passed again.

<details><summary>Campus budgets and collision checks</summary>

The [peripheral landmark check](../tools/tests/peripheral-landmarks.mjs) distinguishes railing walls from the plaster on the entrance piers by their texture coordinates. It checks all 274 campus boundaries against the collision segments. The 228 original registrations stay inside their original limits at 316,252 triangles, 29,070,104 bytes and 1,822 meshes. The 46 additional schools have their own budget and use 7,500 triangles, 630,328 bytes and 286 meshes. Overall geometry fell by 903,080 bytes. Only a fraction of it is visible at once. No walking boundaries, networking or texture sizes changed.

</details>

## Sferracavallo harbour · 20 December · 20:39 GMT

**Local only** · The player can now walk across the breakwater in either direction. The old ground dipped below the concrete and part of the pier triggered swimming. See Sferracavallo in the local review for 14 paired views. Staging remains at 83ef93e1. Production remains on the 0.5.516 Mali trial.

| Site | What changed | Evidence and limits |
| --- | --- | --- |
| Breakwater | The rendered deck, sea mask and ground agree on one L-shaped footprint. Walk west from `-7463,-9405` and return. | All 10,528 deck samples agree with dry land. The open basin remains water. Floating pontoon boarding still needs a separate check. |
| Tonnara | Walk up the stone steps to both gables. The building has timber doors, paired shutters and a tiled ridge. | The [harbour photo](https://palermo.repubblica.it/cronaca/2023/10/19/news/sferracavallo_un_mese_dopo_nulla_e_cambiato-418198247/) and [terrace view](https://www.fewo-direkt.de/ferienwohnung-ferienhaus/p6684085) show the different elevations. The north face and steps are estimated. |
| Boats | Four stored hulls sit on cradles with space between them. The moored row stops farther from shore. | Five long hulls used to overlap along a 25.5 m frontage. Counts and colours are illustrative. |

<details><summary>Walking checks and performance</summary>

Run `node tools/tests/sferracavallo.mjs <local-build>`. In the previous build 3,323 deck points failed at least one land or shore check. The two 42-second walks spent 879 and 572 simulation ticks swimming. The local build recorded zero failed points and zero swimming ticks in both directions. All six door approaches ended on the landing, about 31 cm from the timber. The three sites total 10,070 triangles and nine meshes, up 914 triangles and one mesh. No new relay messages.

A desktop test with fourfold CPU throttling held 59.86–60.03 FPS locally and 60.01–60.03 FPS previously across the harbour and breakwater. The slowest p95 was 19.3 ms across both builds. No frame took more than 50 ms. This is a desktop comparison only. A quieter reverse-order retest at Torre di Dentro also held 60 FPS on both builds. Rendering took 7.11–7.68 ms locally and 6.67–6.90 ms previously.

The dock tide, harbour dock, sea surface, foot index and clearance checks passed. The city geometry scan completed all 1,288 registrations without errors. Physical phone performance and multiplayer sessions were not tested.

</details>

## Isola delle Femmine · 20 December · 20:19 GMT

**Two towers changed locally.** The west stair now takes the player all the way from the grass to the closed door. The island ruin has a broken crest and two clearer arches. See nine comparisons and two walking views under Coastal towers in the local review. Staging remains at 83ef93e1 and production at 0.5.516.

| Site | What to try | Reference and limits |
| --- | --- | --- |
| Torre di Dentro | Walk east from `-10201,-9519.8`. Climb 36 treads without jumping. Turn around on the landing and descend. | The [tower close-up](https://commons.wikimedia.org/wiki/File:Torre_in_Terra_di_Isola_delle_Femmine.jpg) shows the high arched door and steel stair. The game extends it to the path. Its west alignment is estimated. |
| Torre di Fuori | Approach the bank from all four sides and check both openings against the sky. | Compare the [1977 photo](https://commons.wikimedia.org/wiki/File:Torre_di_fuori_di_Isola_delle_Femmine.jpg) with the [2023 view](https://commons.wikimedia.org/wiki/File:Isola_delle_Femmine_%28Palermo%29_22_10_2023_04.jpg). The rear remains approximate. |
| Tonnara di Sferracavallo | Two game views checked. No changes yet. | A street reference and an approach test are next. |

<details><summary>Walking, geometry and performance evidence</summary>

Run `node tools/tests/isola-towers.mjs <local-build>`. Five round trips passed at 30, 60 and 120 simulation steps per second, including two off-centre paths at 60. Earlier, the player could slide past the top door into the hollow tower. The full-width stone surround now stops both approaches. The landing is about 8.47 metres above the local terrain. All four routes to the island bank stopped at the existing footprint on both builds, so it needs no extra wall.

The site inventory, clearance check and walking index passed. The index scanned 1,288 registrations with zero errors. Torre di Dentro went from 924 to 1,351 triangles and Torre di Fuori from 564 to 720. The two models still total five meshes. The changes reuse materials and add no relay events or simulation loops.

| West approach, in run order | FPS | p95 frame | Mean scene triangles |
| --- | ---: | ---: | ---: |
| Previous | 58.73 | 20.6 ms | 406,094 |
| Local | 57.63 | 20.6 ms | 412,920 |
| Local | 55.30 | 21.8 ms | 411,542 |
| Previous | 59.09 | 19.9 ms | 399,150 |

Both local runs were slower. Desktop Chrome used an 844 × 390 touch viewport at 2× density with fourfold CPU throttling. No frame took over 50 ms. The host was under heavy load and scene triangle counts varied by far more than the stair itself. Repeat under lower load and on a phone before release. These measurements cannot establish mobile performance.

</details>

## Four school approaches · 20 December · 20:01 GMT

**Local only** · Fourteen walking checks passed across four campuses. The city review has 15 matched views. Staging remains on Krust and the 12-minute clock. Production stays on the 0.5.516 Mali trial.

| Site | Playtest | Evidence and remaining work |
| --- | --- | --- |
| San Francesco d’Assisi | Cross the court to the deep canopy and potted plants. | The [school photograph](https://www.scuolasanfrancescodassisi.it/wp-content/uploads/2025/10/IMG_1075-scaled.jpg) confirms the sheltered entrance. The outer gate position is estimated. |
| G. A. Cesareo | Read the lettering on the end wall and walk from Largo Beppe Alfano to the classroom wing. | See the top right photo on the [school plan cover](https://www.icscesareosalgari.edu.it/images/allegati/2024-25/varie/PTOF_PAIC8BJ00V-202528-202425-20241229.pdf#page=1). The gate location is approximate. |
| M. Gandhi | Approach from Via Sardegna and walk between the trees. | The [school address](https://www.icsmontiiblei-veo.edu.it/luogo/plesso-gandhi/) fixes the street and spelling. [Playground photos](https://www.icsmontiiblei-veo.edu.it/wp-content/uploads/2026/01/PTOF-2025-26-PAIC8BS00P.pdf#page=21) give context. A front photo is still needed. |
| Nino Bixio | Walk through both fence openings to the main building on Via Cassaro. | The [primary school pin](https://www.icspuglisi.edu.it/luogo/plesso-primaria-n-bixio/) confirms the site. The precise entrance needs a street photo. |

**Remaining** · Of 254 school records, 123 have verified photos, 70 have candidates and 61 still lack a usable photo. The doors remain closed. Next, review public spaces beyond the centre.

<details><summary>Geometry, walking and performance</summary>

- The [packaged walking test](../tools/tests/school-approaches.mjs) starts five metres outside each gate, checks the route back out, and approaches each door from 1.7 m. The player steps up 32–33 cm and stops at the closed entrance. Two extra paths checked the side lane by San Francesco in both directions. The link from the mouth of the lane to Viale Regione still needs a separate check.
- [School fronts](../tools/tests/school-fronts.mjs) checked 250 clear centres and three points on each new host wall. The barrier audit checked 83 gates. Wall clearance checked 9,614 rail segments across 82 sites. The landmark scan processed 1,288 records with zero errors.
- Together the four sites grew from 6,696 to 7,726 triangles across the same 38 meshes. All 250 other school geometry hashes matched. The change uses existing material batches and local placement rules. No new relay events.
- Four six-second runs facing San Francesco held 60 FPS in desktop Chrome with a touch viewport of 844 × 390, DPR 2 and 4× CPU slowdown. The 95th percentile frame gap was 20.0 and 20.5 ms before, 20.2 and 20.6 ms after. No gap exceeded 50 ms. These runs do not measure phone hardware.

</details>

## Station entrances · 20 December · 19:40 GMT

**Local only** · Four sites changed, 15 walking checks passed, ten camera angles compared. Staging stays on the Krust build. Production stays on the 0.5.516 Mali experiment.

| Place | What changed | What remains |
| --- | --- | --- |
| Fiera | Signs face both approaches. Overhead wires clear the entrance. | Find a street photo to verify the exterior. |
| Lolli | Shallow stone steps, a tactile strip and two rails on each side | The visible steps end at the wall. |
| Imperatore Federico | An enclosed cream entrance with a ribbed fascia and red M signs | The game fits a single entrance into the existing pavement footprint. |
| Former Lolli station | Roman clock face, stone trim and raised window pediments | The clock is decorative and the entrance stays closed. |

**Next** · Check these views on a phone. Continue the school photo review across the remaining districts.

<details><summary>References, walking tests and rendering cost</summary>

- The [modern Lolli entrance](https://commons.wikimedia.org/wiki/File:Palermo_Lolli_%282016%29_train_station.07.jpg) guided the lining and side walls. The [2025 view](https://commons.wikimedia.org/wiki/File:Stazione_Palermo_Lolli_%281891-1974%29,_19_Aprile_2025_-_01.jpg) and [older façade](https://commons.wikimedia.org/wiki/File:Stazione_di_Palermo_Lolli.jpg) informed the historic building.
- The [Imperatore Federico photograph](https://www.metroitalia.info/img/stop/stazione-imperatore-federico-palermo.jpg) shows the enclosed hall. The [Fiera reference](https://www.metroitalia.info/img/stop/stazione-di-fiera-palermo.jpg) shows the platform only. The side signs are a gameplay choice.
- The [walking suite](../tools/tests/station-approaches.mjs) checked entry, return and both sides at each modern entrance, then three stops along the former Lolli façade. The maximum rise on each approach was 41–43 cm. Landmark clearance passed. The walking scan processed 1,288 registrations with no errors.
- Fiera grew from 464 to 582 triangles, Imperatore Federico from 380 to 532, Lolli from 248 to 358 and the old station from 336 to 792. All four together still use nine meshes. Street cables check terrain, sag and roof clearance during generation. No new multiplayer data.
- At Fiera, four six-second runs in desktop Chrome at 844 × 390, DPR 2 and 4× CPU slowdown held about 60 FPS. The order was earlier, local, local, earlier. The 95th percentile frame gaps were 19.0, 19.0, 19.4 and 19.2 ms. No gap exceeded 50 ms. Average render time reached 10.0 ms on the second local run, above the earlier 7.9–8.4 ms. A phone check is still needed.

</details>

## Historic gates · 20 December · 19:14 GMT

**Local review** · Checked and changed all nine gate fronts. The gallery now has 35 paired views. Staging remains on the Krust build and production stays on the 0.5.516 Mali trial.

| Place | What to look for | Walking check |
| --- | --- | --- |
| Porta di Vicari | A sculpted mask above each double basin and a raised stone frame around the niche | Walk down Via Maqueda in both directions. Both fountains stop the walker. |
| Porta Mazzara | Light through the crest, stair fragments, patches of lime render and pots behind the ironwork | Follow the pavement both ways. The railing stops the walker in three places. |
| Porta dei Leoni | Existing paired lions and pylons | Three lines both ways and four stops against the piers. |

**Next** · Check the new details on a phone. Station approaches are next in the local city review. The interiors and backs of the neighbouring buildings remain outside this gate pass.

<details><summary>Reference photos, test coverage and geometry budget</summary>

- The [two Via Maqueda façades](https://commons.wikimedia.org/wiki/File:Porta_di_Vicari_(Palermo)_20_06_2026_01.jpg) and [Piazza Sant’Antonino view](https://panormus.es/Palermo/Via-Maqueda/Porta-Vicari.html) guided the mouldings and spouts. The [Via dei Benedettini photograph](https://panormus.es/Palermo/Albergheria/Imagenes/Porta-Mazzara.jpg) guided the stair, aperture and plants. Small carvings and wear are stylised.
- The [gate suite](../tools/tests/historic-gates.mjs) passed 57 paths and stops in a packaged local build. The clearance check passed. The walking index scan processed 1,288 registrations without errors. The gallery opened both states for all 35 angles at phone width.
- Vicari grew from 3,372 to 4,170 triangles at five draws. Mazzara grew from 882 to 1,417 at four draws. Both reuse existing materials, texture sizes and wall paths. No extra multiplayer data. Phone FPS remains unmeasured.

</details>

## Krust and Porta Nuova · 20 December 2026

| Build | What works | Next check |
| --- | --- | --- |
| [Krust on staging · 83ef93e1](https://stg.palermo-drive.it/?play&time=23&help=0&p2p=off&at=-730,-945,-2.858) | Radio Lamiera temporarily takes over on Via Dante. The WC straight ahead restores full health for free. | Check the music transition and the prompt on a physical phone. |
| Porta Nuova · local | The figures, mouldings, lantern and vault are in place. The passage is clear from both directions. | Review phone frame pacing before a staging release. Vicari and Mazzara remain in the gate review. |

<details><summary>Staging and local evidence</summary>

- On staging Chrome recovered from 20/40 to 40/40 with unchanged cash. The walkthrough exercised touch, keyboard and simulated controller input. The playlist test switched from Aura to 24 Luglio and The Court of Guilty Ones, then back to Aura with the saved station unchanged. See [interior tests](../tools/tests/krust.mjs) and [radio tests](../tools/tests/krust-radio.mjs).
- The [local walk test](../tools/tests/historic-gates.mjs) passed all 38 checks across six gates. The ten at Porta Nuova cover three paths each way and four pier stops. Splitting the span above the supports fixed a false collision near one edge. The gate grew from 8,972 to 10,260 triangles and kept ten draw calls. The landmark clearance test passed and the geometry scan completed 1,288 registrations without errors. These checks do not measure phone FPS.
- The [Piazza Indipendenza view](https://burlaki.com/pics/Italy2021/Palermo-27.jpg) and [Corso reliefs](https://panormus.es/Palermo/Via-Vittorio-Emanuele/Porta-Nuova-imagenes/alegorias.jpg) guided the two façades. The lantern and rib spacing are artistic choices.

</details>

## Krust and the shared day · 20 December · 18:46 GMT

| Scope | Ready to try | Next check |
| --- | --- | --- |
| [Staging 75a54dec](https://stg.palermo-drive.it/?play&time=23&help=0&p2p=off&at=-730,-945,-2.858) | Step sideways outside Krust. The bar and shelves move in perspective. Go inside and turn toward the passing car. Slap a guest and all four people hit back before you wake up outside. | Check framing and frame pacing on a physical phone. |
| [Normal clock](https://stg.palermo-drive.it/?play&help=0) | A day lasts 12 minutes. Night events run for 4½ minutes and Krust opens for four. | Check how the short music window feels. The fallback set lasts 2½ minutes. |
| Local gallery | The six improved gates have 18 matched comparisons in <code>Monumenti/index.html</code>. | Nuova, Vicari and Mazzara still need the same review. Production and the relay are unchanged. |

<details><summary>Validation, scope and remaining limits</summary>

- Staging builds from the prior 5e5fe1af plus e2cbfc25 and 75a54dec. The equivalent development commits are faf5f4e4 and 015fe2d8. The staged version and default clock speed were read back from the published site.
- [Krust walkthrough](../tools/tests/krust.mjs) passed locally and on the published build. Touch, keyboard and simulated gamepad covered service, closing, exit, re-entry, a forced blackout after four distinct swings and passing out from drinks. This private room uses a small animated street set. Other players see you at the door.
- [Shared clock](../tools/online/shared-day.mjs) tested two isolated clients with conflicting local hours on a local relay. Both saw 256 spectators at night and zero by day. [DJ delivery](../tools/tests/sound-dawn.mjs) started at 21:00 and paid after 04:00 using a simulated clock jump and arrival.
- The corridor stays in the door draw. The [terrace test](../tools/tests/terraces.mjs) counted 444 triangles for Krust and 12,890 across 13 fronts. One canvas replay comparison at WD Magione differed. Three paired reruns of the original and updated builds passed. The intermittent difference is unresolved.

</details>

## Porta Felice · 20 December · 18:24 GMT

| Scope | Result | Next check |
| --- | --- | --- |
| Local only | Both fountains have clear approaches and four walkable steps. The figures hold shells overhead. The Corso doors now reach their thresholds. | Check the climb on a phone. Production remains on the 0.5.516 Mali experiment. |
| Historic gates | Six checked and changed. Felice joins Greci, Reale, Leoni, Carini and Sant’Agata. | Nuova, Vicari and Mazzara still need matched views. |

<details><summary>Porta Felice references and validation</summary>

Four before and after pairs are in <code>Local-review/index.html#felice20</code>. Compare the [statues and fountains](https://commons.wikimedia.org/wiki/File:Porta_Felice_(Palermo)_21_06_2026_06.jpg), [city approach](https://commons.wikimedia.org/wiki/File:Porta_Felice_(Palermo)_21_06_2026_02.jpg) and [side window](https://commons.wikimedia.org/wiki/File:Harvey_Porta_Felice.jpg). The door panels and stair dimensions are approximate. Temporary awnings are omitted.

- All 28 packaged walking routes passed. At Felice the player crossed both ways, climbed each staircase to the basin and stopped at each outer trough. The north curb accounts for 15 cm of the 65 cm climb.
- All 10 prop tests and 26,756 clearance samples passed. The walk scan processed 1,288 registrations without errors. The review loaded eight images at 390 and 1,280 px without horizontal overflow.
- Both pylons together went from 7,340 to 7,990 triangles in nine meshes. The finer collision shapes add 16 wall segments. Street generation filters bins, bags and weeds after drawing their positions. No new textures or relay messages. Phone frame times and live multiplayer remain unmeasured.

</details>

## Porta dei Greci · 20 December · 18:08 GMT

| Scope | Result | Next check |
| --- | --- | --- |
| Local only | Walk from Piazza della Kalsa to the Foro Italico through the arch. The façades differ and the paving stays visible. | Check on a phone before release. |
| Historic gates | Five checked and changed. Greci joins Reale, Leoni, Carini and Sant’Agata. | Felice next, then Nuova, Vicari and Mazzara. |

<details><summary>Photo comparisons and collision checks</summary>

See the three before and after pairs in <code>Local-review/index.html#grec20</code>. The [square](https://commons.wikimedia.org/wiki/File:Porta_dei_Greci_(Palermo)_14_07_2024_01.jpg) has pointed windows with red and green glass. The [sea side](https://commons.wikimedia.org/wiki/File:Foro_Italico_9.jpg) has seven round arches above a row of small windows. Spacing follows the [wider view](https://commons.wikimedia.org/wiki/File:Foro_Italico_Palermo_BDSC5615.jpg). Colours and dimensions are estimates.

The earlier build stopped walkers 7.43 m from the centre at both entrances. The new model separates the overhead arch from the piers, aligns the collision edges with the stone and removes the duplicate façade across the street. The two façades share one 512 × 512 texture. The wall map gained four segments. No new multiplayer messages. Live multiplayer and phone frame time remain untested.

- All 22 packaged browser walks passed in <code>tools/tests/historic-gates.mjs</code>. At Greci the centre and both 2 m offsets cleared in each direction with no step up. All four approaches to the piers stopped 7.43 m from the centre.
- The clearance suite passed 26,756 samples on 171 models. Only the Greci height profile changed. The walk scan read 1,288 registrations without errors.
- The gallery loaded all six images at 390 and 1,280 px without horizontal overflow.

</details>

## Krust doors and shared time · 20 December · 17:54 GMT

| Where | Result | Next check |
| --- | --- | --- |
| [Staging 5e5fe1af](https://stg.palermo-drive.it/?play&time=23&help=0&p2p=off&at=-730,-945,-2.858) | The entrance opens both ways. The street beyond the exit is a static set. | Check on a phone. Production is unchanged. |
| Local clock study | The shared cycle at 5e5fe1af lasted 48 minutes. Try [12 minutes](https://stg.palermo-drive.it/?play&p2p=off&cloud=off&time=18&timespeed=12&at=-730,-945,-2.858) or [24 minutes](https://stg.palermo-drive.it/?play&p2p=off&cloud=off&time=18&timespeed=24&at=-730,-945,-2.858) offline. | Keep the DJ delivery playable across daybreak before shortening the cycle. |

<details><summary>Walkthrough and timing evidence</summary>

Staging passed the touch, keyboard and simulated controller walkthrough at 896 × 414. The 03:00 closing test simulated the hour while inside. Service stopped, exit worked, re-entry was blocked and walking in worked again at 19:00. Street draw counts are unchanged across 13 pub fronts.

The local Krust/cycle.html comparison uses 3,281 online phone visits from 13–20 December with recorded play time. The median was 6:08. Treating active time as continuous from estimated entry, 35% would cross 04:00 or 19:00 at 48 minutes, 56% at 24 and 76% at 12. This models event hours. It cannot measure whether somebody saw the sunset.

</details>

## Kalsa · 20 December · 17:31 GMT

| Scope | Result | Next check |
| --- | --- | --- |
| Local only | Porta Reale now has two unobstructed stone fronts. Walk through in either direction and try each base. | Compare both sides of Porta dei Greci. |
| Historic gates | Four of nine checked and changed. Leoni, Carini, Sant’Agata and Reale have photo comparisons. | Greci, Felice, Nuova, Vicari and Mazzara remain. |

<details><summary>Porta Reale evidence and checks</summary>

The local city review at <code>Local-review/index.html#reale20</code> compares three matched views. See the [piazza](https://commons.wikimedia.org/wiki/File:Porta_Reale_(Palermo)_24_05_2026_01.jpg) and [east plaque](https://commons.wikimedia.org/wiki/File:Porta_Reale.jpg). Side elevations remain approximate.

The two building faces behind the gate no longer generate shops or balconies. The bases and their collision edges moved out 31 cm to clear the roof. The model reuses the plaster material. No relay changes. Mobile frame time remains unmeasured.

- The packaged local build passed all 12 walks in <code>tools/tests/historic-gates.mjs</code>, including both passages and both stops at Reale.
- The clearance suite passed 26,639 samples after regenerating only Reale’s wall profile. The walkability scan processed 1,288 registrations without errors.
- All six images opened at 390 and 1,280 px with no horizontal overflow.

</details>

## Via Dante · 20 December · 17:21 GMT

| Where | What to try | Next check |
| --- | --- | --- |
| [Staging cadf0d52](https://stg.palermo-drive.it/?play&time=23&help=0&p2p=off&at=-730,-945,-2.858) | Walk into Krust, drink at the bar, slap a guest and return. | Check the doorway and camera on a phone. |
| Local 3448df34 | Swipe through all 30 items in Sacchiatta. The selected model turns and each category remembers its selection. | Review Ventaglio before staging. |

<details><summary>Playtest evidence</summary>

- Krust passed the staging walkthrough with touch, keyboard and simulated gamepad input, including a sixth drink. The room is private. Remote players still see you at the entrance.
- The local full-length test measured 4.75 seconds to a steady camera and 29.76 seconds to an empty glass from the first reading. Run with `PD_FULL_GLASS=1 node tools/tests/krust.mjs dist /tmp/krust` using a packaged build and PD_CHROME.
- All 13 pub fronts fit the existing geometry budget. The terrace test measured 12,890 triangles and 496,794 bytes in the coloured meshes.
- Local inventory checks covered wraparound, drag cancellation, item expiry, category changes, purchases and the separate combat menu.

</details>

## City review · 20 December · 14:20 GMT

**Live** · Production 0.5.516 splits Mali phone visits between the current renderer, depth discard alone and matrix reuse alone. No Mali visits reported by 14:20. Staging remains at 0d88a355.

**Local** · The next build restores the offline Magione show, moves the ramp to audience right, and follows steps on foot. It also updates Dario, theft passengers, the drink timer, 15 school and university sites, and seven surface stations.

**Next** · Check more entrances on foot and gather real Mali measurements. The Resuttana visibility experiment stays parked. Two runs per build averaged 50.91 FPS for staging and 48.86 for the candidate on a throttled desktop. The observed variation is too large to call a win.

<details><summary>City scan and playtest evidence</summary>

- Run `node tools/bench/city-inventory.mjs /tmp/city.json` to list 1,568 records, including overlapping pins and 33 fence removals.
- Run `node tools/bench/landmark-walk.mjs /tmp/geometry.json` to check 1,288 registrations. The automated scan found usable faces in 924 models. It cannot establish whether every entrance works or looks accurate.
- Walk up and back down Teatro Massimo. The local test climbed 3.59 m and the pedestal stayed solid. Change the offline clock from noon to 23:30 at Magione and look for four singers, the DJ and the audience.
- School tests checked 250 entrance centres across 254 records. At Roccella, follow both rails through the repaired 55.6 m gap.
- Steal a vehicle with passengers. Up to six people pursue and one starts the fight. Clients replay the existing event and local paths can differ. The current glass counts down over 30 seconds.

</details>

<details><summary>La Favorita · 20 December · local</summary>

**Checked** · Eleven registrations cover nine gates. Ten returned walkable geometry. Porta Nuova has a separate collision record. At this point eight gates still needed photo checks.

**Changed** · Both lions at Porta dei Leoni now face the square. The inscriptions and their garlands follow the [frontal view](https://www.torreata.it/images/articoli/torreata-residence-box-favorita.jpg) and [view across Piazza Leoni](https://panormus.es/Palermo/Piana-dei-Colli-lugares/Imagenes/Piazza-Leoni.jpg). The back of the lodge remains unverified.

**Validation** · Run `node tools/tests/leoni-walk.mjs dist-stg` against a local build. Three passes cleared the road in both directions and stopped at both piers. The model retains 1,406 triangles, four meshes and its original texture dimensions. Hardware frame times remain untested.

</details>

<details><summary>Ballarò and Capo · 20 December · local · three of nine gates reviewed</summary>

**Changed** · At Porta Sant’Agata the [pointed entrance](https://www.romanreisen.de/uploads/6/6/9/0/6690897/porta-santagata-1470676_orig.jpg) and [recessed vault](https://turismo.comune.palermo.it/js/server/uploads/luoghi/photos/_12072023084840.jpg) now meet without daylight in the gap. The wall extends below grade. [Porta Carini](https://www.dissapore.com/wp-content/uploads/2019/07/capo-porta-carini.jpg) has three projecting pilasters and four urns per street face. Heights are estimates. Wall heights were measured again for Sant’Agata and Leoni.

**Checked** · Run `node tools/tests/historic-gates.mjs dist-stg` to walk through each opening in both directions and into each base. The two sites together use 1,300 triangles, down from 1,344 with no change in mesh count. Phone performance is unmeasured.

**Remaining** · Porta Nuova, Felice, Greci, Vicari, Mazzara and Reale await a photo check in this pass. Market stall placement needs a separate review.

</details>

## Magione and Vucciria · 20 December · staging 0d88a355

[Play staging](https://stg.palermo-drive.it/) · [Interaction inventory](STREET-INTERACTIONS.md) · app.4e393a1e94.js · Production unchanged

**What to try** · Walk up the striped ramp at Piazza Magione after 19:00. The borrowed sound system arrives at 23:00 if nobody is making the delivery. At Piazza Garraffello look for the Wanderer filming beside the fountain. The two shop centres are now 11.6 m apart.

**Shared time** · Open Opzioni → Tiempu online. One day now lasts 12 minutes on staging, with night from 19:00 to 04:00. The clock keeps running through pause and reconnection. Timed missions show the wait. Choose Offline in Avutru for Ura and time speed. New offline games start on Palermo time.

**Next checks** · Test a late arrival during a DJ delivery. The schedule is shared, while the rig, crowd response to the mission and music playback still depend on the player. Congested traffic and phone frame times remain open.

<details><summary>Evidence and implementation</summary>

- The [clock](../src/core/world-hour.js) reads the street time estimate. The [two-client test](../tools/online/shared-day.mjs) used private sessions and a local relay with conflicting time overrides. Each client saw four performers and 256 dancers at 23:08, and zero at midday. The remote walker was within 4 mm vertically on the lower ramp and level on the deck. This pair of samples does not establish a maximum error.
- The [stage](../src/streetlife/stage-floor.js) is walkable while the scene is present. The [published build test](../tools/tests/magione-walk.mjs) covered the front edge, jumping on and off, both ramp directions and removal. Its [rig test](../tools/tests/magione-stage.mjs) measured 2,348 triangles and ten draws for the lit set without performers. The four microphones share one additional instanced draw.
- 142 automated checks passed locally. Separate browser checks covered the English staging clock through a simulated disconnect, the offline Palermo clock, the Italian online panel on the local relay and returning to manual controls.
- **Local comparison · ef75431d → 0d88a355 · FPS** · Magione crowd 60.0 → 60.0 · Vucciria 59.9 → 54.6 · Via Libertà 49.9 → 47.0 · Resuttana 55.0 → 51.4. Chrome at 844 × 390 with 2× pixel density and 4× CPU slowdown. One seven-second sample per scene on each build. Background CPU load varied during compilation, so these results cannot isolate the cost of the changes.
- The automatic camera showed more buildings after the carts moved. Draw calls rose from 136 to 244 per frame. With the camera fixed across the fountain, the earlier build averaged 60.0 FPS and staging averaged 58.2 FPS (205 → 209 draws). This second test controls the view and still includes all other build differences.
- The [Garraffello check](../tools/tests/garraffello.mjs) passed on staging with both outfits. His phone was visible at 1.32 m and the shops were 11.63 m apart.
- The Wanderer previously stood behind a wall about 24 m from the fountain. The new location and both counters share their physical and interaction coordinates. No extra relay messages were added for these changes.

</details>

## Street controls and queues · 20 December · staging d27f269c

[Play staging](https://stg.palermo-drive.it/) · [Interaction inventory](STREET-INTERACTIONS.md) · app.02a65b6a52.js

**Earlier build** · A more precise touch stick, low-wall jumps, street prop slaps and Palermo time at entry. Queue corrections are available to test. The remaining risk is vehicle positions after a late join.

**Local only** · Two browsers six metres apart saw zero and 256 dancers at Magione. On a shared 48-minute clock, both saw 256 at night and zero at midday. The shared clock shipped to staging in the next build.

<details><summary>Validation and limits</summary>

- 136 automated checks passed. Live staging checks covered steering, flight brake, descent, gamepad inputs, time override, a 1.36 m wall, its 2.36 m control, a chair, a table, both bins and a cone.
- Traffic tests covered three join times on eleven saved street graphs. Within 25 m the same vehicle was within 3 m on both sides in 48.1% of observations, up from 40.5%. The fixed-step replay omits walkers and terrain. Two-browser checks include them.
- A 32-player mixed local relay replay added 0.53% outbound bytes at the same message count. Extreme simultaneous timing faults hit receiver limits in both versions.
- Mobile emulation, mean FPS in both orders. Via Libertà 49.5 → 47.5, Resuttana 54.3 → 49.4, Vucciria 60.0 → 60.1. Background CPU varied. Phone validation is still open.

</details>

## Flight and street interactions · 20 December · staging ef75431d

[Play staging](https://stg.palermo-drive.it/) · [Open the interaction inventory](STREET-INTERACTIONS.md) · app.cc52814475.js · Production unchanged.

The saved joystick, independent flight brake, horn reactions, movable café furniture and the driver catching a thief passed browser checks on staging. A version prompt interrupted the first controls check during rollout. The published page and version file then agreed and the complete retest passed.

114 automated checks passed locally. The bummularu crossing had zero overlaps in 18 sampled frames in each clock mode. Two local browsers matched 20 café anchors, with up to 2.8 cm difference on moved pieces. Traffic queues still diverge for late arrivals. Physical phones and controllers remain to be checked.

## Earlier player feedback · 20 December · 395a99b4

[Open staging](https://stg.palermo-drive.it/) · app.22a8d65c3d.js · Production unchanged. Four fixes are ready for phone testing. The next checks are a two-phone theft and the exact square from the report.

| Priority | System | Finding and outcome | Next check |
| --- | --- | --- | --- |
| High | Mission scoring | The job used police alerts. Multiple contacts within 120 ms could merge and grace periods could block scoring. It now counts local vehicle knockdowns directly. | Check the reported square for decorative or protected crowds. Slow nudges and slaps do not count. |
| High | Garage | All 62 purchases produced 10 under the old rules. Count paid upgrades once across compatible vehicles, including wings and floats. | Existing saves should show 62/62 without buying anything again. |
| High | Vehicle controls | A call or tape blocked Scinni. E exits or steals and Q re-enters. Comma accepts and period declines. Pad and touch keep independent controls. | Check simultaneous steering and tapping on a phone. |
| High | Drivers | The same driver gets out, shouts and pursues for up to seven seconds. Nearby clients use the existing theft event. | Compare two devices and crowded kerbs. |
| Staging | Flight | Freno slows horizontal motion in the horn position. Scinni descends. | Keep descent independent and test landing with both held. |
| Staging | Touch steering | Choose buttons or a saved analogue stick. | Check dead zone, thumb cancellation, simultaneous throttle and steering. |
| Parked | Aviation | Helicopter, airport and hangar changes are on hold. | Preserve earned wings and mission flight restrictions. |

<details><summary>Validation and remaining uncertainty</summary>

101 automated tests passed locally. Mobile viewport Chrome on staging counted four contacts in one tick with one police alert. It also exercised exit during the offer, re-entry, refusal, acceptance and exit during the job. A stolen Punto lost its driver from the cabin and the same character followed on foot. In an isolated browser, a completed garage save received €150 once and stayed at €250 through reload. The previous parked theft and driver fight tests passed locally. The original zero-count location, physical devices and peer-to-peer chase alignment remain unverified.

</details>

## Morning handover · 20 December, London

[Open staging](https://stg.palermo-drive.it/) · 8aac8329 · Published at 08:36 GMT and verified against app.dea11e28e0.js. Production is unchanged.

| What to try | Verification | What still needs attention |
| --- | --- | --- |
| Block a driver, slap the bonnet and face the driver in Sciarra | Staging passed. The same Smart driver exited, challenged the player and entered the fight. | Keep the door clear. |
| Walk through Krust, then drink or shop | Crowd movement and both prices passed on staging. A walker passed the player at 75 cm. | Crowd clocks matter when another player joins. |
| Borrow a car, travel on foot and drive again | Vehicle theft passed on staging. Six local travel checks kept the player on foot or in the vehicle as expected. | Test the controls on a physical phone. |
| Walk the Galleria, pass under Vucciria cloth and drive at night | All eight review links loaded staging, including the pitch at Barbera. Local tests walked all four arcade entrances in both directions. | Check first-load pauses on the phone. |
| Watch stopped traffic and moving shops | Five of six final local routes were clear. The staging queue check failed. | A mobile fruit shop crossed four cars at Viale del Fante. |
| Meet another player | In nine local two-browser runs, 143/144 walker checks and 15/144 traffic checks passed. | Hold promotion until queue histories agree. |

<details><summary>How to reproduce the remaining problems</summary>

- Traffic owns the space in a queue. Viale del Fante at 13:00, shared street mode, street epoch 1797725715000, 75 seconds. The captured fruit vendor was 1000233. One 4.2 m/s Ape crossed two Pandas, a hatchback and a microcar between seconds 53 and 58 of the browser test. None of the private coach observations returned. Via Oreto at the same time also caught a spinciuni vendor overlapping a taxi for 1.2 seconds locally. Results depend on load and frame cadence. The browser test still fails on any sustained contact.
- Mobile shops take their position from a shared timetable. Private-mode braking already accounts for a slower car. Enabling that local delay online would give each player a different shop location. The next experiment should test whether ordinary traffic can reserve room for an approaching vendor using its known route, with both directions and staggered joins in the test.
- Multiplayer owns handover between the common clock and a car's local delay. Across Centre, Resuttana and Krust, the two views sampled cars and walkers 16 times each for simultaneous, 12.5 and 36 second launches. Of 3,823 car observations on the first screen, 2,112 matched within three metres on the other. The largest gap was 204.6 metres. All 633 matched gaps over eight metres involved at least one delayed car. No rate drops in 473 local relay frames. This does not establish production capacity. A separate strict shared-street test also failed with a maximum 80.26 metre gap.
- Performance owns first-load work. Check Via Libertà, Viale del Fante, Barbera and Piazza Garraffello on a phone after a cold start. Local browser timing and real iPhone timing are separate measurements.

</details>

**Baseline** · Staging 193a12eb. Production is separate. The first priority is keeping a person recognisable from the street to the fight.

| ID | Owner area | What the player should see | Baseline finding |
| --- | --- | --- | --- |
| 01 | Traffic and Sciarra | Block an occupied car and slap the bonnet. A driver with a clear door should confront you. | Reproduced on Via Libertà. Both doors failed the pavement test. Hitting the car only rocked it. |
| 02 | Street crowd | Follow a hit pedestrian through landing, curse, recovery and departure. | A shared walker more than six metres off schedule fades out. Local walkers outside the pavement can be deleted. |
| 03 | Sciarra | The same face, clothes and build carry through retaliation and into the ring. | The chase allocated a new appearance seed and could cancel after removing the original. |
| 04 | Locomotion | Walking, fleeing and chasing have individual speeds that survive a pause. | Walkers already varied a little. Recovery reset the pace and all pursuers shared a speed. |
| 05 | Vehicle physics | A van, two cars and a scooter should queue with clear space between their bodies. | Player screenshot. The traffic deadlock code explicitly allows ghosting. Check parked and moving traffic separately. |
| 06 | Pedestrian physics | A walker should stand next to a stationary car without entering the body or getting launched. | Check player, walkers and riders next to doors and corners. |
| 07 | Landmarks | Walk the Galleria delle Vittorie and see pedestrians use the arcade. | Local branch 55106a9e. Maqueda, Bari and Napoli passed in both directions. Check Borzì. |
| 08 | Fast travel | Walking or driving, keep the active mode and vehicle through map, hotkey and player jumps. | Map and shortcuts both called the garage reset. |
| 09 | Camera | Fade cloth that hides a Vucciria stall while leaving goods, people and shadows visible. | Piazza Garraffello screenshot. Check daylight and night. |
| 10 | Food | No drive-by nitro at Manci or the grill. Only consuming the actual food applies its benefits. | Keep the passenger stop and visit objectives. |
| 11 | Multiplayer | A crowd should yield to bodies in motion and two players should see consistent reactions. | Test stable identities, frame rates, late joins, contacts and existing relay packets. |
| 12 | Performance | Investigate iPhone stutter including cold loads and streaming. | Warm desktop Chrome in a mobile viewport hit the refresh ceiling. It cannot establish phone performance. |
| 13 | Street lighting | Improve dark gaps along streets and the pool of light under lamps. | Check matched night views, added triangles, draw calls and stalls. |

<details><summary>How the systems connect</summary>

Street simulation → contact → reaction → chase → Sciarra → recovery. The street owns the appearance and pace. Sciarra needs those details when it takes control. Traffic owns braking and clearance. Multiplayer uses the shared street clock and driver phase changes.

Check offline and online play separately. Keep an eye on frame time in a queue, visible jumps when a shared path resumes, duplicate actors, extra relay events and the difference between emulation and a real phone.

</details>

## Overnight review · 19–20 December 2026 · through 09:00 UK

[Staging](https://stg.palermo-drive.it/) is the only release target. Keep production unchanged. The morning check is a real phone session through Via Libertà and Resuttana, the stadium, Maqueda and the Vucciria market. Chrome measurements on a Mac only establish a repeatable comparison.

<details><summary>Local checks before midnight</summary>

- A real bonnet slap on Via Libertà triggered an exit, warning, swing and Sciarra even with neither door on a pavement cell. The two-browser staging relay test sent five scripted driver updates with zero echoes. This separates the gameplay check from the transport check.
- Via Maqueda, forced recovery and retaliation each kept a single identity. 522 identities had distinct, reproducible walk and run speeds.
- The two original short street samples were quiet. In a deliberately compressed six-vehicle queue on Via Resuttana, 42–120 cm of overlap became 8–9 cm of clear space in 2.1 seconds. The separate simulation passed four angles at 12, 30 and 60 Hz. Watch for gradual drift near other players and at joins.
- Six map, hotkey and Raggiungi checks passed on foot and driving. The parked vehicle stayed behind. A separate boarding test confirmed stolen vehicles kept their own dimensions and upgrades stayed off.
- Manci Malaspina and the Carmine grill left the nitro bar empty through purchase. Eating the arancina added 8 Panza. The sticca added 80% nitro, once.
- The four Galleria entrances passed eight walks. Market cloth cleared the camera. Near Via Libertà the number of fixtures within 120 m went from 2 to 11, Via Roma from 30 to 43, Resuttana from 9 to 18.
- The first CPU profiles also caught GC, HUD layout and long tile builds. The car collision solver now reuses its working arrays. The radio observes the canvas instead of reading layout every frame. Check under low background load before claiming a speedup.

</details>

<details><summary>20 December · 00:02–00:20 UK · driver verified on staging, traffic drift open</summary>

- Staging serves 96fc1bc3. The deployed driver stepped out and entered Sciarra after a bonnet slap. Production was left alone.
- The same car appeared up to 63.25 m apart in an isolated two-browser run with this code. The previous build also failed the 8 m guard, at 22.59 m. These samples used different traffic, so they do not measure a regression. A delayed departure carried 7.52 seconds of unreported waiting time.
- Local experiments reuse the existing timing slots. Six clock readings fit into the previous 24 bytes. The tests for packet size, authority and tile crossings pass. Late join and long queues still need work. Do not promote the experiment on the strength of unit tests.
- One shared walk ran through a parked vehicle. Two clients stopped at opposite sides. A local candidate checks the parking mask during planning and keeps recovering actors through a reconnect. Validation in progress.
- The matched mobile comparison waits for background CPU use to fall. Staging remains available for phone testing.

</details>

<details><summary>20 December · 00:39 GMT · Local street checks</summary>

- At Krust a standing guest moved 62 cm, let me walk 3.66 m through the group and went back to the same spot. The guest kept ID 4151977935. The game uses positions it already receives for nearby players.
- Maqueda recovery and retaliation both passed again. A shared walker stuck behind a parked vehicle now found a way out in the recorded case. The last six samples were within 14 cm of each other. There was still a brief disagreement after joining.
- A borrowed Panda kept its model and paint on fast travel. It still had no wings or floats. The player opened the door and left it at the new location.
- The Barbera and Palme stadium test replayed 602 frames. The centre samples dropped from 45,006 terrain reads to 78. Every litter transform and texture cell matched the original sequence.
- In eight paired runs with 80 traffic candidates, median heap growth per update fell from 27,160 to 10,423 bytes with the same vehicle positions. This is a Node measurement. The phone test is outstanding.
- All 65 traffic and relay tests passed with the stable network code. The more invasive clock experiment remains separate.

</details>

<details><summary>20 December · 00:42 GMT · 789f9d1b on staging</summary>

- Verified app.4b7c5335b0.js on the staging domain. Production remains unchanged.
- Live playthroughs passed for a Panda driver entering Sciarra, stepping through a pub crowd at Krust, both drink and shopping controls on two phone widths and travelling in a borrowed car.
- Direct purchases charged exactly €2 for Moretti and €3 for Zibibbu. A separate visit reward could previously confuse the test.
- The next release decision depends on late-join vehicle drift and mobile frame pacing.

</details>

<details><summary>20 December · 00:59 GMT · Traffic experiments on the local build</summary>

- A longer test at Krust revealed that traffic could enter at a position already occupied by the tail of a queue. The new departure now checks for room along the earlier part of its own route. An 85-second check saw sustained overlaps drop from 15 to zero. It counted 132 vehicles compared with 135 earlier.
- Another 85 seconds at Resuttana sampled 79 vehicles and saw no overlaps. This was a street observation without manipulating vehicle positions.
- The moving food shops went through cars stopped in front. In solo mode a vendor now slows down, waits in line and resumes the circuit. One minute in the centre went from 10 sustained overlaps to zero. With the shared timetable there were still 10 over 85 seconds. The shared vendor position remains a function of time.
- A stopped bus now occupies its crossing even at zero speed. The check includes diagonal vehicles and ignores a separate bridge deck.
- In a later local variant, a collision sweep over 60 mixed vehicles took 8.7 µs compared with 33.4 µs in an isolated Node test. Positions were identical. The denser queue case was close in time. All 74 traffic, relay and crowd checks passed. The full mobile comparison is running.
- Two-player agreement remains open. The latest local relay test showed a median 0.47 m gap for 19 matching vehicles, zero model mismatches and a worst gap of 70.22 m. Keep the network candidate local.

</details>

<details><summary>01:20 UK · Five departures on the same green</summary>

- Traffic scheduling, local only. In the city centre five drivers on route 6175 left the red light at the same instant. The timetable now gives each driver a separate slot and carries the queue across loaded road sections. This changes no network messages.
- All 76 targeted tests passed, including new checks for late arrival and a queue over a tile boundary. A separate local scan checked 17,257,000 departure and signal combinations over 1,748 fragments. All slots were on green and retained their order.
- At the same starting time in the 85-second centre replay, the earlier build had ten overlaps that lasted at least half a second. The latest local run had none over 104 vehicles. Two Puntos briefly overlapped by 37 cm. A repeat run is needed before generalising to the whole city.
- The two-browser test still failed. 29 of 33 vehicles matched, with the same models. The median error was 1.10 m and the largest was 107.46 m. These tests used different times on the shared street clock, so they are separate failures, not a measure of change.
- Next check the junctions where two turning cars can block one another and replay the same late arrival at fixed times. Staging remains on 789f9d1b.

</details>

<details><summary>01:54 UK · Street occupancy and late arrivals</summary>

- Staging remains at 789f9d1b. The next local changes check space around parked vehicles when a car first appears and spread out overlapping return journeys. Nine routes use the same lane near Krust.
- The first trial saw no sustained overlaps across 61 vehicles at Krust or 75 at Resuttana in separate 85-second runs. In the centre, two moving vendors crossed through stopped traffic. Keep the vendor collision case open.
- I checked the generated data for all 809 tiles containing traffic. The first schedule lengthened gaps past 30 seconds along another 21 km of quiet streets. The revision in 137f87cd protects those streets. It adjusts spacing on 2,564 of 9,006 routes and leaves all buses and trams alone. All 80 targeted checks passed.
- The two-player replay now has an interactive map in the morning review. Across 96 matched-time snapshots on the first trial, the vehicle positions never passed the full tolerance check. Walkers passed in 92 snapshots. The local simulator also failed on an individual car with 91.88 m of disagreement. No new relay messages were introduced.
- On Via Libertà the slowest recorded change to a lower detail level took 11.2 ms in throttled Chrome. Of that, 7.5 ms went to notifying systems that the old block was leaving. Another block took 7.9 ms in those listeners alone. Next measure which listener took that time. The phone result is still unknown.

</details>

<details><summary>02:36 UK · Measuring street cleanup and queue behaviour</summary>

- Staging remained on 789f9d1b. Nine local gameplay checks passed at 128d6b26. I could provoke a driver, recognise a walker after the hit, travel in the right mode, test food and walk the arcade. The separate two-browser traffic test failed. Of 23 street vehicles, 13 appeared on both screens. The matching vehicles had the same models.
- Vehicle owners now supply the width and length from the garage to local and remote traffic. The old 4.7 m fallback treated a scooter like a car.
- The 85-second drives in the centre with 13410e38 recorded six, two and five sustained overlaps at different start times. The first had 20 before separating the vending lane. Twelve of the remaining 13 involved a vendor. I ruled out wider turns that clipped parked cars.
- A replay near Krust found a taxi and a station wagon waiting on one another for more than a minute. A trial that gave the straight road priority moved the queue to a parked obstruction. Check where the tail of the queue ends before adopting any priority change.
- The collision grid now releases empty cells. Unloading 220 blocks in a stress test left zero empty cells, down from 22,389. Contact queries still matched. This is a memory result. Mobile frame pacing requires a separate drive.
- Multiplayer still uses the existing packet budget. Replaying a perfectly known 12.5 seconds of previous traffic on the second device matched the first device in the simulator. A real late join lacks that history. Replay from an arbitrary starting point still left cars out of place.

</details>

<details><summary>02:48 UK · Pavement and frame pacing</summary>

- Four shared walkers on Maqueda passed a stationary player at centre distances of 75–79 cm. Player displacement was zero. The routine checks the shoulder before it starts moving. An initial test placed the player in front of a van, which moved the player 1.15 m. The pavement test now rejects a starting point next to traffic.
- All 94 targeted tests and nine single-client gameplay checks passed. On two browsers, 19 vehicles matched out of 23, with no change of model. The median position error was 32 cm. One car differed by 145.46 m, which failed the test.
- In 18 throttled Chrome drives, the ten blocks present across all three versions took 3.16 ms, 2.46 ms and 2.02 ms on average to unload their props. The middle version had only the visibility change. The last version also released the collision grid in reverse order. Other rendering and loading costs remain separate.

</details>

<details><summary>02:55 UK · Tested on staging</summary>

- Published 924856fa to https://stg.palermo-drive.it/ only. The served version and app.19105e1614.js matched. The live Panda driver, pub crowd, pub controls, stolen vehicle and passing walker checks all passed. The walker gave 79 cm of space.
- Each of the five links in the morning review opened its expected place in mobile Chrome. The first Maqueda link initially snapped to Discesa dei Giovenchi. The replacement places the player outside the arcade.
- The traffic experiments with changed priority, crossing prediction or a small reverse sometimes let one pair move but started another queue elsewhere. They remain outside the game. The next traffic check compares a simultaneous start, a 12.5-second delay and a 36-second delay on two clients.
- Phone testing is still needed. The local benchmark runner pauses between drives under heavy background load.

</details>

<details><summary>03:15 UK · Does the second player have to join late?</summary>

- The local replay now launches both browsers concurrently for a zero-delay test. Previously it waited for the desktop to finish starting. The other trials delay the second launch by 12.5 or 36 seconds. All nine pairs used the same street clock as each other and 924856fa game code.
- The walkers passed 143 of 144 snapshots. The remaining Krust sample matched all 29 pedestrians and their models but its 95th-percentile distance was 2.30 m. The limit is 1.5 m.
- Vehicle checks passed in only 11 of 144 snapshots, all at Resuttana with simultaneous launches. The worst gap was 202.2 m. All 584 matched observations over 8 m apart involved a car that had departed from the shared timetable on at least one screen. The route ID always matched. That directs the investigation to queue history.
- No simulator packets were dropped, malformed or rate limited out of 485 frames. The additional observations are read inside the browser by the local test. No new game packets or production diagnostics were added.

</details>

<details><summary>03:50 UK · Rejected queue retention experiment</summary>

- I kept stopped cars behind the camera for 150 metres when two players were together. A simulation with opposite views improved, so I ran the same nine two-browser launches against this version.
- The local replay got worse. Traffic passed 9 of 144 checks, down from 11. Among cars seen on the first screen, 2,187 of 4,605 were within three metres on the second screen (47%). The staging build scored 2,224 of 3,894 (57%). Walkers held at 143 of 144. No rate drops in 473 local relay frames.
- I removed the experiment. Queue history still differs between clients. Keeping stale cars longer increases the time it takes to recover. There was no staging release for this experiment.
- The CPU profiler could fail when inspecting minified game files and still exit successfully. I corrected its module lookup and error status. The minified Fante and Maqueda probes then both produced profiles. This only affects local tools.

</details>

<details><summary>04:43 UK · Stadium coach and Vucciria on staging</summary>

- Staging is now be5ec9a8, script app.8ce7840c22.js. Production has not changed. I exercised all five links against the published script and read the location and clock in the HUD. The live driver, pub crowd, pub controls, borrowed vehicle, walker and queue tests passed. The walker passed at 75 cm. All 94 local street checks and the wind test passed.
- At Viale del Fante, one tour coach spawned through a generic private spawner and stayed on the road after handover to shared traffic. It overlapped a stationary scooter for 7.5 seconds. The background coach now leaves on handover. This leaves the mission spawner alone. Four local runs across day and night passed, each lasting 75 seconds, including three with the same clocks that previously had two, four and two sustained overlaps. The staging run followed 45 vehicles with no private coach and no overlaps above 30 cm lasting half a second.
- A Vucciria benchmark standing inside a market stall exhausted every placement attempt for windblown paper. The fixed version retests any blocking wall already found in the same frame before looking for others. Four instrumented Chrome runs at 4× CPU slowdown gave mean self time of 1.22 → 0.30 ms per frame for wind litter and estimated allocations for clearLine of 37.7 → 3.7 MB/s. Mean FPS stayed around 58. The test hashes matched in the open and after leaving the stadium. The new market test removes one side of a stall between frames and verifies pieces reappear only through that opening.
- These are local browser measurements. A physical iPhone run remains necessary. Wider checks still find moving vendors crossing traffic on Via Oreto and Via Libertà. Long traffic queues on two devices can still diverge.

</details>

<details><summary>08:09 UK · Local monument and queue tests before release</summary>

- Rendering, 7b604030. Seven monument builders can stop between sections and resume on another frame. The full 1,288-model geometry comparison passed, including interrupted builds. The 1,033 texture checks matched across three repeats after the Sant’Anna lamp received a fixed seed for the stone finish. That lamp was the only texture that differed from the old build.
- Browser tests used an 844 × 390 viewport, DPR 2, Chrome, 4× CPU slowdown and a fixed start clock. In the first four runs per version, mean FPS dropped from 41.8 to 36.6 on Via Libertà and from 36.9 to 36.0 on Viale del Fante. The later runs cycled through all six orders of the control, three monuments and seven monuments. Control versus seven gave 39.2 → 40.9 and 36.5 → 37.4 FPS. Frames over 50 ms totalled 23 → 8 and 29 → 20 respectively in this second comparison. CPU load varied. Only the shorter individual build steps are clear. Check the cold drive on the phone.
- Traffic, 8aac8329. A stopped vehicle overtaking a parked car could reject tiny corrections because it measured back to the lane centre. The fix compares the actual offset body positions. The test places a stationary van 1.65 m off centre and half a metre into a stationary scooter. At 15, 30 and 60 Hz, in either insertion order, the van leaves 9 cm of clearance in under 0.27 seconds, without sliding.
- The first attempt also loosened the check for oncoming traffic. At 24 Hz this worsened sustained contacts from 956 to 980 over 264 matched starts. The revised version keeps the original limit for opposing traffic. Across the same starts the count fell to 942. Another 84 starts per rate at 15, 30 and 60 Hz gave 201 → 197, 203 → 202 and 212 → 211. These are offline simulations on 12 street layouts. The test counts a pair requiring more than 16 cm of clearance in both directions for at least half a second. Browser checks use a separate 30 cm penetration threshold. No new relay messages.
- Do not ship the separate wide-road vendor experiment. It improved the offline vendor count but the browser test worsened on Via Oreto. A long scooter contact in the control at Mondello also skewed the total. The visual review includes all 24 browser pairs.
- All 96 unit tests passed, plus the pedestrian, footprint, shop, combat, economy and wind checks. Movement and queue history can still differ for late joiners.

</details>

<details><summary>08:58 UK · Staging handover and final checks</summary>

- The published app.dea11e28e0.js file matched the tested local script byte for byte. The driver confrontation, pub crowd, pub controls, vehicle theft, pedestrian clearance and five-stop route checks passed on staging. The queue check failed on Viale del Fante. Three additional links now open Fante, Via Oreto and the pitch at Barbera. All eight links were exercised on staging.
- The final 38-second staging retest at Resuttana sampled 45 vehicles with no overlaps. The published game is still 8aac8329. No new packets or production promotion. Keep the two-screen vehicle gap and the moving-vendor failure visible in the review.
- The first Barbera test included a 45 FPS outlier with different machine load. Repeating in reverse order on the final code gave means of 59.7 FPS in the crowd view and 59.4 FPS in the stands, compared with 59.5 and 59.4 on be5ec9a8. These are short Chrome tests with two runs per build, without a physical iPhone.
- The visual review includes eight phone stops, thirteen tracked issues, the vendor overlap timing, 516 matched starts and 27 two-screen replays. All 432 replay frames rendered at both 390 and 1280 CSS pixels. The graph uses local recordings, with no live telemetry connection.

</details>

# Mission and event consolidation progress

## Phase closeout against e672bc2

The Mission Engine now owns objective sequencing, deadlines, idempotent rewards, scoped subscriptions, passenger boarding and timed route progression. The dispatcher uses a single controller registry, with independent lazy job activation and stable offer order. The shared collection behavior is used by Food, Pub and Leaf. Fare and Festino share the passenger ride lifecycle. Horns and Dump share roadside preparation and results. Hit and Quiet share one lazy module. Scene teardown clears owned actors, audio, graphics, listeners and markers, with protections for pending builds, late callbacks and resources shared between props.

The two replaced entry points are `src/job-hit.js` and `src/job-quiet.js`. Their implementation is now in `src/job-instant.js`. JSON defines reusable objective profiles and five fixed encounter registrations, including their bilingual descriptions and leash boundaries. Controller code still owns event-specific behavior, dialogue timing, rendering and world effects. The universal mission catalog remains future work.

| Activities and facilities | Preservation evidence and coverage |
| --- | --- |
| Taxi, tourist, urgent and night fares | Chromium verifies the public slot inventory, quote calculation, caller acceptance, actor transfer, boarding, stopped arrival, payout, cooldown and cleanup for a representative fare. The individual dialogue and tipping variants have partial gameplay coverage. |
| Festino | Chromium drives the registered controller through boarding, a stopped arrival at the hospital, payout and actor cleanup on source and production. Actor positions and the vehicle are placed by the fixture. The separate disposal test checks the procession's scene, slots, pins, actors and walls. |
| Hit, Quiet, Delivery and Wanderer | Production-controller tests cover offer preparation, ordering, activation, outcomes, timer and payout rules, cancellation and scoped listeners. The Director tests also cover expiration, displacement and late registration. |
| Food, Pub, Rave and Leaf | All 14 independent collection traces match. The same fixture checks Rave success, deadline and broken speakers. Separate tests check all 11 pub fronts and release of audio, actor and scene resources during complete and partial construction. |
| Horns, Dump and Penna | The controller tests cover ordered objectives, payout and cancellation. Horns checks directional crossing, Dump checks pit entry and recovery, and Penna checks session restart and terminal cleanup. Fixed encounter registration and boundaries are exercised by the browser race fixture. |
| Land races and Pedalo | Catalog and placement checks cover all four land route boundaries. The browser fixture drives Olimpo and Pedalo through countdown, checkpoint traversal, finish, return and cleanup. |
| Roadworks, night and ambient activities | Node tests cover Roadworks placement, walls, vehicle interaction and GPU cleanup, plus night activity lifecycle, food vendors and friend stops. The fixture checks representative paths and ownership. |
| HUD, notifications, achievements and progress | HUD clock and result formatting, literal DOM text and duplicate achievement protection pass. Chromium checks the runtime entry point and mission lifecycle. Exhaustive save migration and every achievement trigger remain unverified. |
| World data, characters and assets | The comparison of 368 tracked asset paths and 1,123 world files finds only additive mission objective schema changes. The preservation fixtures cover 490 vehicle rigs, 21 traffic presets, 174 pedestrian variants and 2,910 fallback poses. The original catalogs preserve route coordinates, actor and object definitions, and the dialogue and audio asset references. Playback of every dialogue and effect remains unverified. |
| Multiplayer | The two-context browser smoke passed rejection, acceptance, animation and offline cleanup with the isolated local relay simulator. The Rust Worker end-to-end pass belongs to the integrated baseline and is recorded in `docs/architecture/INTEGRATION-REPORT.md`. |

| Runtime scope | Modules | Physical lines | SLOC | Source bytes | Functions | Classes | Exports |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mission core | 20 / 19 | 5,562 / 6,377 | 4,790 / 5,577 | 389,353 / 407,876 | 779 / 972 | 1 / 1 | 46 / 70 |
| Including mission consumers | 29 / 28 | 8,168 / 9,104 | 7,083 / 7,989 | 557,855 / 580,682 | 1,151 / 1,359 | 7 / 7 | 105 / 131 |
| Including ambient scene owners | 34 / 33 | 9,660 / 10,740 | 8,359 / 9,409 | 686,730 / 714,460 | 1,385 / 1,625 | 8 / 8 | 114 / 141 |

The columns compare the baseline and final runtime using normalized LF bytes and Acorn token-bearing lines. JSON, tests, generated output and documentation are excluded. The core gained 787 SLOC (16.4%) and 18,523 bytes (4.8%) and has one fewer module. Total code reduction remains open.

The standard production build emitted 1,516 files and 66 additional chunks with 1,926.5 KB of app JavaScript gzip. The simulator used a separate relay-enabled build with the same app bundle hash.

The earlier nine-pair synthetic caller benchmark reduced median loop time from 102.72 to 39.45 ms, with 36,600 to 510 distance evaluations over 600 frames. Three matched short Chromium Hit samples per version measured median p50/p95/p99 of 16.7/33.4/50.0 ms at baseline and 16.7/33.3/50.3 ms at the measured checkpoint. Those results cover the caller loop and one short gameplay condition. The closeout build was not subjected to another whole-game benchmark.

The phase fixed stale offer data after displacement, cleanup after partial start or scene construction, late recovery callbacks, collision bucket order after removal, and release of scripted actors and audio subscriptions. The final targeted Node pass covered 24 scripts. Python ran 88 tests with one optional skip. Architecture gates passed across 365 runtime modules with zero cycles. A comparison of modified runtime modules found all 180 sampled bilingual literal pairs in the final tree. A recursive comparison confirmed every original mission schema value and array entry.

### Deferred backlog

- Universal JSON mission catalog and further controller consolidation.
- Net source and module reduction, and additional performance optimization.
- Prolonged stress sessions and deeper comparative benchmarks.
- Physical mobile input and device coverage.
- Exhaustive gameplay variants, including authored dialogue and audio triggers, save migration and broader multiplayer coverage.

## Mission-owned prop teardown

Horns, Rave, Delivery and the dispatcher now use the same scene removal and GPU resource disposal path for exclusively owned props. It deduplicates geometry and materials across roots and continues cleanup after a failing dispose. Rave and Delivery clear their run references before teardown, and release actors, route guidance and pickup state even when a prop cleanup fails. Delivery no longer stores redundant geometry and material references alongside its mesh.

The changes add ten physical lines across existing runtime modules. The Mission Engine fixture verifies single disposal across two roots and cleanup after a thrown error. Mission Engine, Horns, the 14 Collection baseline traces, architecture gates and production build passed. Python ran 88 tests with one skip. Next, measure controller code by responsibility and identify obsolete paths that can be removed entirely.

## Passenger boarding across mission families

Fare, Festino, Leaf and Wanderer now use the same Mission Engine boarding operation from approaching a door through attachment to the seat. The group controller retains its departure rules. Leaf retains its four-second and pull-away fallbacks. Wanderer retains the missing-actor failure and reboards for the return leg. Distinct disembarkation paths remain because Leaf can walk off with another actor, Wanderer can return to the ambient system, and Fare and Festino release groups at the destination.

The change adds nine physical runtime lines across existing modules and removes duplicate seat attachment from three boarding paths. Mission Engine, all 14 Collection baseline traces, Festino disposal, architecture and production build passed. Python ran 88 tests with one skip. Next, inspect the repeated disposal logic in the dispatcher and mission actors, with particular attention to ambient ownership transfers.

## Passenger route lifecycle

Fare and Festino now use one passenger route controller for objective startup, guidance, remaining time, stopped arrival and cancellation. The existing boarding and passenger release behaviors remain shared. Fare retains its published ride phase, moving tips and passenger reactions. Festino retains its own phase publication, dialogue and scene lifecycle. Arrival keeps priority on the deadline frame, and the per-frame path reuses callbacks without allocating a result object.

The two consumers dropped three physical lines net, while the shared module gained 29, for a net increase of 26 with no new module. Mission Engine, Festino disposal, architecture and production build passed. Python ran 88 tests with one skip. Full Festino gameplay in Chromium remains unverified for this checkpoint. The next comparison is Wanderer and Leaf passenger custody, whose boarding and multiple destinations differ from Fare and Festino.

## Route guidance ownership

Fare, Festino, Delivery, Wanderer, Rave, Leaf, Horns and Dump now share the route guidance activation path for a destination marker and beacon. The caller still supplies a baked route when available. Dynamically targeted legs retain guide routing to the current destination. Wanderer now uses the existing guide-first teardown at boarding and its local marker adapters are gone. Leaf handoff retains its pickup-owned marker and Pedalo retains its fixed checkpoint guide.

The six changed runtime files gained one physical line net, with no module added. Mission Engine, Collection parity, Festino disposal, Horns, Dump, architecture gates and production build passed. Python ran 88 tests with one skip. Next, inspect the data and progression boundaries of Festino and the remaining passenger activities for a consolidation that removes controller code.

## Rave and Leaf route progression

The speaker delivery, drive to the Leaf collection area and Leaf handoff now delegate objective startup, countdown and arrival to one Mission Engine behavior. Speaker damage remains ahead of the timer and the speaker timer remains ahead of arrival. Each Leaf route checks arrival before expiry. All three keep the same engine instance across phases and preserve the original objective IDs.

The two runtime files gained 24 physical lines net, with no module added. The Mission Engine fixture confirms both deadline orders on the same frame. The Collection fixture matched all 14 baseline traces and exercised Rave delivery success, expiry and cargo damage. Architecture gates passed across 365 modules. Python ran 88 tests with one skip. The production build passed with 1,516 files and 66 additional chunks. Compare the remaining waypoint placement and guide ownership across fares, Festino and route encounters before migrating further consumers.

## Roadside route encounter outcomes

Horns and Dump now share the result phase, route teardown, result hold, payout channel and timed bonus calculation. The controllers still choose their own result cards and bonus eligibility. Horns dispatches its achievement after credit and Dump keeps the jump supplement and vehicle recovery after the card. The runtime changes add 23 physical lines across three existing modules. The production build emitted 1,516 files and 66 additional chunks. Horns, Dump, Mission Engine, architecture and diff checks passed. Python ran 88 tests with one skip.

The next group is route completion in the remaining event controllers. Compare cargo failure, destination arrival and passenger handoff before sharing outcome behavior, since the controllers intentionally process those conditions in different orders.

## Roadside route encounter introductions

Horns and Dump now share the roadside introduction sequence in `route-guide.js`. It claims or spawns the caller, initializes the approach state and deadline, runs the introduction presentation and hands off to the existing Mission Engine route and map marker. Each encounter supplies its own timing, path, target and dialogue. Directional crossing and pit recovery remain in their respective controllers. Rave starts driving immediately, and Leaf boards a passenger before starting its route, so the roadside introduction does not apply to either.

The two consumers dropped 13 physical lines net, and the shared module added 34, for a net increase of 21. The change removes the duplicated phase sequence and adds no runtime modules. Horns, Dump, Mission Engine and architecture checks passed. The Python suite ran 88 tests with one skip. The production build emitted 1,517 files and 67 additional chunks. Compare the remaining outcome and resource ownership paths before extending the route abstraction.

## Instant job module consolidation

Hit and Quiet now load from `src/job-instant.js` and share the same call slot constructor and Mission Engine controller registration. The two setup functions run independently and retain their offer order and availability, localized text, objectives, outcomes and rewards. The runtime entry points `job-hit.js` and `job-quiet.js` were removed. The two job sources went from 200 to 180 physical lines and from two modules to one. The dispatcher gained one physical line to resolve the named setups alongside the existing job modules.

The Mission Engine and instant-offer fixtures passed. Architecture gates passed across 365 runtime modules with zero cycles. Python ran 88 tests with one skip. The isolated production build emitted 1,517 files and 67 additional chunks, with 1,926.4 KB of app JavaScript gzip. The gameplay-data Chromium fixture passed against source and production. The next group to evaluate is the remaining encounter route and scene controllers, where the engine already owns progression and the remaining overlap must be measured separately from distinct actor and environment behavior.

## Fixed encounters, instant jobs and scene ownership

Five fixed encounters now use the same registration path. Their profiles in `assets/gameplay/mission-objectives.json` bind the existing place, road anchor, bilingual menu description, availability and boundary rules. Rave, Leaf, Horns and Dump cache their route boundaries on first use. Penna retains its 300-second cooldown and three vendor actors. The four land races cache the original track boundary. The Chromium fixture compares all four race boundaries to the original two-pass computation and exercises all five fixed encounter slots, including the opt-in Leaf mission.

Hit and Quiet register their offer and timed controller in a single declaration through `createInstantTimedJob`. A stale dropped offer cannot clear the prepared data of its successor. Penna uses the session lifecycle for the conversation and chase, with terminal cleanup for the brothers walking home. Food, Pub and Leaf share collection mechanics. Passenger boarding and release are shared by Fare and Festino. The separate fare dialogue and tipping rules, Festino procession, Rave cargo damage, road placement, and Pedalo vehicle handling still have distinct implementations. The extension guide includes both a data-only food hunt and a timed job declaration in `docs/missions-director.md`.

The caller update now samples location only when eligibility, spawn cadence or live actors require it. A synthetic benchmark with 60 distant slots, 45 unoffered fare slots, 15 encounters and a 60 Hz update measured 36,600 distance evaluations at baseline and 510 after the change in 600 frames. Nine measured alternating pairs of 100,000 updates after three warmup pairs took median 102.72 ms and 39.45 ms. These are isolated caller-loop timings on this machine. A regression fixture also verifies collision bucket insertion order after removing a mission's walls while other geometry remains in the same cell.

### Catalog and history checks

Git compared 368 tracked asset paths and 1,123 world files to `e672bc2`. Only the mission objective schema differs. A recursive comparison found all baseline schema values and array entries in the same order. The 41 food places, 21 hunt sites, 12 food types, 18 taxi destinations, 23 fixed fares, 4 urgent variants, 11 pubs, 4 land races, 111 baked anchors, 31 route groups and 42 hunt layouts are in the original catalogs. The unchanged dialogue catalog includes 17 stories and three night clients. Across the 347 baseline JavaScript modules in `src`, an AST scan found all 227 distinct bilingual `T(...)` text patterns in the worktree. The scan preserves literal text and substitutes a placeholder for computed expressions. It establishes text coverage, not whether each line plays at the same instant. The five moved menu description pairs were also compared separately.

Vehicle and pedestrian preservation tests confirmed 490 rig configurations, 21 traffic presets, 174 pedestrian variants and 2,910 fallback poses, including matching RGBA for all 2,880 original poses. The two-browser local relay simulator passed offer rejection and acceptance, the recipient's drink effect and offline cleanup in separate Chromium contexts. The actual Rust Worker end-to-end results for the integrated base are recorded in `docs/architecture/INTEGRATION-REPORT.md`.

### Verification and remaining scope

The isolated production build produced 69 chunks. The gameplay-data browser fixture passed against source and production. Chromium completed Olimpo and Pedalo through placement, countdown, checkpoints, finish, return and cleanup. The Hit mission completed at 844×390 and 390×844 in mobile emulation. The two-context local simulator passed on the final relay-enabled build. Architecture gates found zero cycles across 366 runtime modules. The Python suite ran 88 tests with one skip.

The runtime comparison uses the same file boundaries and Acorn counting method on both revisions. Tests, documentation, JSON and generated artifacts are excluded. The baseline is the published integration at `e672bc2`.

| Runtime scope | Files, before / after | Physical lines | SLOC | Source bytes | Functions | Classes | Exports |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mission core | 20 / 20 | 5,562 / 6,282 | 4,790 / 5,472 | 389,353 / 410,163 | 779 / 923 | 1 / 1 | 46 / 62 |
| Including mission consumers | 29 / 29 | 8,168 / 9,009 | 7,083 / 7,884 | 557,855 / 582,969 | 1,151 / 1,310 | 7 / 7 | 105 / 123 |
| Including ambient scene owners | 34 / 34 | 9,660 / 10,645 | 8,359 / 9,304 | 686,730 / 716,747 | 1,385 / 1,576 | 8 / 8 | 114 / 133 |

The core grew by 682 SLOC (14.2%) and 20,810 bytes (5.3%). The shared registrations and controller migrations have removed duplicated paths within modules. Overall code and module reduction remains open. Fare dialogue and tips, Festino procession, vehicle handling and encounter-specific graphics still require specialized behavior.

Three alternating Chromium pairs measured the active Hit mission at spawn at 1280×720 and DPR 1. Median p50/p95/p99 frame times were 16.7/33.4/50.0 ms at baseline and 16.7/33.3/50.3 ms after migration. Three seconds per sample and six error-free samples establish short-run behavior only. Physical-device input, prolonged play, repeated reinitialization and full comparative performance testing remain open.

## Verified checkpoint at 9ad4a536

A terminal mission shutdown now runs when the page leaves permanently. A cached page and the ordinary return to menu retain a playable session. The dispatcher stops late job setup, cancels pending event placement, and releases job controllers, registered beacons, map markers, call UI, mission HUD, achievement banners and their subscriptions. The actual production dispatcher passed a Chromium test for both pagehide variants and repeated disposal. Mission lifetime ownership for every static world prop has yet to be verified.

Festino releases its actors, cart, effects and route collision registrations. Roadworks reference-counts graph edge closures shared by overlapping sites, releases keyed barriers on removal, migrates a closure after tile replacement and preserves pending vehicle despawn requests. Pedalo cancels a pending debug teleport and releases its marker, checkpoint, boats and course resources. Focused fixtures cover repeated disposal for all three activities. The race smoke covers Olimpo and Pedalo through checkpoints and return. The production build emitted 1,519 files and 1,924.8 KB of aggregate app gzip. Mission, data, collision, architecture, HUD, achievement and Python checks passed (88 Python tests including one skip).

| Scope | Revision | Modules | Physical lines | Token-bearing lines | UTF-8 bytes | Functions | Classes | Exports |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Fixed mission boundary | e672bc2 | 20 | 5,562 | 4,790 | 389,353 | 779 | 1 | 46 |
| Fixed mission boundary | 9ad4a536 | 20 | 6,161 | 5,351 | 409,036 | 896 | 1 | 65 |
| Expanded runtime | e672bc2 | 29 | 8,168 | 7,083 | 557,855 | 1,151 | 7 | 105 |
| Expanded runtime | 9ad4a536 | 29 | 8,820 | 7,696 | 579,490 | 1,276 | 7 | 125 |

The expanded boundary adds missions-night, friend-stops, call-card, wallet-hud, main, core, food-vendors, achievements and hud. Counts use LF-normalized sources. Acorn counts lines occupied by JavaScript tokens, including multiline literals, function and arrow expressions and declarations, class expressions and declarations, and top-level exports. The table excludes JSON, tests and documentation. No runtime files have been removed. The fixed boundary grew by 599 physical lines, including teardown and gameplay-preservation code. The goal of a net reduction and equivalent performance across all activities remains open.

One correction to the historical registry entries below: Git baseline e672bc2 already called each module setup as its import resolved. The verified changes concern offer ordering, controller dispatch, tick registration and terminal cancellation.

The next architectural comparison is the definition-to-controller wiring for instant jobs, covering offered state, dropped and replaced offers, fallback starts, phases and result payout. Whole-game performance parity and a two-client relay session remain unverified.


## Shared vendor interaction lifecycle

`createVendorStopUpdater()` in the existing food vendor module now owns the common cooldown, ring opacity, marker color, stopped-at-counter interaction, and ambient-cry cadence for the grill/kiosk and friend-stop vendors. `missions.js` and `friend-stops.js` route their vendor updates through prebound updaters; they allocate no profile objects or callbacks per vendor per frame. Rewards, voice lines, anchors, movement speed sampling, and charcoal animation remain activity-owned. The focused fixture checks cooldown and distance/speed boundaries, marker/ring states, ambient line timing, and that distant stops do not sample speed. The fixture, Mission Engine suite, all 14 Collection parity traces, architecture gates, diff check, and production build passed. No vendor data, coordinates, dialogue, reward rules, or cooldowns changed.

This extraction centralizes behavior but does not reduce source size: configuration callbacks offset the removed duplication. It is not counted as a quantitative reduction or a measured frame-time improvement. The next group remains the missing broader inventory (`missions-night.js`, `friend-stops.js`, `call-card.js`, `wallet-hud.js`, their `main.js` wiring, relevant catalogs/assets and tests), followed by an evidence-based choice of complete controller migrations. The current Director and Calls eligibility overlap alone is too small to justify another helper; job offer predicates differ materially and include RNG-sensitive preparation.

## Expanded ambient activity and UI inventory

The audit now includes `missions-night.js`, `friend-stops.js`, `call-card.js`, `wallet-hud.js`, their `missions.js`/`main.js` wiring, and the referenced mission line/place data. `missions-night.js` owns two ambient world simulations (the five-zone Spaccia encounter and six lazily built Appartati scenes). Neither has the objective/reward/offer semantics of a mission, so routing them through `createMissionEngine()` would add an artificial lifecycle. A deterministic fixture now checks caller gating, approach/conversation/departure and cooldown, plus Appartati lazy construction, four collision edges, night horn response and disturbance cooldown. `friend-stops.js` owns six Ganci sites, two Cornetto kiosks, two prayer points, queues and time windows; its vendor interaction and drawing already use shared food-vendor infrastructure. `call-card.js` already uses shared UI components for dynamic text; `wallet-hud.js` is the singleton wallet observer and exact-cent popup layer. Their visually similar currency formatters are intentionally different (exact cents versus half-euro fare display). None of these reviews justified a whole-module merge or deletion.

The ambient fixture passes. This inventory expansion supplies preservation evidence but does not reduce code or complete the remaining mission/event audit. Continue with the remaining controllers and data consumers, and only migrate a group when the shared lifecycle removes maintained behavior rather than relocating it.

## Unified controller registry and progressive lazy-job setup

Built-in events and lazily loaded jobs now share `X.kinds`; the parallel `Map` used only for built-ins was removed. Active dispatch resolves one controller through that registry, while a Set tracks only lazy controllers with ambient `tick()` hooks, keeping those hooks single-call and out of built-in aliases. Job modules now set up as each concurrent import resolves instead of waiting for the slowest chunk. Explicit offer order values retain the original catalog order. Late offers are batched by catalog order before joining the current shuffled cycle, so import completion order cannot reverse or duplicate them. The Mission Engine fixture verifies deterministic shuffled order, reverse registration, and three late offers. Mission Engine, Collection parity, night-life, vendor, architecture gates and diff check passed. The current production build also passed. The browser checks are being rerun after the latest Director change; earlier source and production runs passed before this late-offer batching change.

This removes a dispatch registry but adds explicit order/tick bookkeeping; no total LOC or file-count reduction is claimed. A new review found Passenger/Collection and the examined encounter events already use Mission Engine lifecycle helpers. The remaining substantive candidate is the private timed-job engine in Delivery; work is underway to consolidate it into a shared Mission Engine session and migrate its listener ownership. Broader preservation and quantitative inventories remain incomplete.

## Collection handoff ownership

The shared pickup subsystem now owns the return beacon, destination marker and distance/speed handoff gate for Food, Pub and Rave Leaf. Each controller still places its dialogue, route changes and result calls in the original order. All 14 independent Collection traces pass, including the handoff speed boundary. Architecture gates, diff check, production build and Chromium production gameplay passed.

The latest normalized source count is 5,940 lines and 401,705 bytes in the original 20-file boundary, up 378 lines and 12,352 bytes from Git baseline `e672bc2`. The two Collection controller files account for 532 lines and 29,517 bytes versus 464 lines and 27,473 bytes at baseline, excluding shared engine code. The current consolidation therefore has not reduced total source or module count. The next intervention should focus on a larger replacement using the existing activity catalogs, starting with common offer and availability policies rather than extracting more handoff helpers.

## Collection pickup rendering and navigation

Food, Pub and Rave Leaf now share the pickup update and next-target aiming in their existing pickup subsystem. The Food and Pub return phases no longer scan or rewrite hidden pickups every frame: each removed pass wrote two instance matrices per pickup and marked both buffers dirty. The transition still hides all pickups once. The existing fixtures now also assert that instance buffer versions remain unchanged on return.

All 14 independent Collection traces remain identical, including the Food fallback target shape. The Mission Engine suite, architecture gates, diff check, production build and Chromium production gameplay passed. This removes a specific source of redundant buffer updates. The effect on whole-game frame time has not been measured. Next, inspect the remaining duplicated handoff presentation and verify the full scope against the baseline inventory.

## Mission system shutdown

Event teardown and full mission shutdown now share ordered cleanup that attempts every step before reporting failures. The Chromium production test injects a throwing controller and verifies that shutdown still clears caller state, returns to idle and exposes the original error. Production build, architecture gates and diff check passed.

## Independent teardown steps

Dispatcher teardown now attempts teleport cancellation, seek reset, active controller stop and both applicable ambient resets independently. It preserves the original error for a single failure and aggregates multiple failures. The Chromium production fixture confirms that Pedalo's ambient reset still runs when the active controller throws during stop. Production build, architecture gates and diff check passed.

## Dispatcher recovery after controller errors

Failed synchronous starts now use the normal abort path. A cleanup exception still publishes a failed outcome and resets the dispatcher. When both start and cleanup throw, the caller receives both causes. The Chromium production fixture confirms a single stop call, busy-state notification and reset, and both original errors. Remaining controller resources after a throwing stop still depend on that controller's own cleanup. Production build, Mission Engine and architecture gates passed.

## Completion persistence

The dispatcher now saves non-race completion once after updating all relevant progress fields. Food and Pub previously saved twice on success. The Chromium production test verifies that successful food collection and an aborted pub errand produce a single event progress write in total. The saved completion and reward fields match existing expectations. Architecture gates and production build passed.

## Mission clock source of truth

The engine now reads remaining time from its active or terminal run. It no longer mirrors the clock on every update. Cancellation continues to expose a null clock while retaining objective progress. Mission Engine, Collection, Dump, Horns, architecture gates and production build passed.

## Active Collection browser comparison

Chromium ran the Benny collection stage at the same position, viewport (1280 Ã— 720), noon, clear weather, low graphics and fixed resolution. A fresh context was used for each trial. The order was baseline, current, current, baseline, baseline, current. Baseline served the `e672bc2` blobs for modified runtime and asset paths. The actual dispatcher started the hunt. After two seconds of settling, each sample tracked at least six seconds of animation frame intervals and confirmed the hunt was still active at the end.

| Version | Frames per sample | Median p50 / p95 / p99 (ms) | Renderer task time / elapsed, median | Final JS heap, median |
| --- | ---: | ---: | ---: | ---: |
| Baseline | 315â€“335 | 16.7 / 33.3 / 49.7 | 85.2% | 130.6 MiB |
| Current | 323â€“332 | 16.7 / 33.2 / 49.9 | 82.1% | 134.3 MiB |

Task fractions ranged from 80.3â€“88.5% and 81.4â€“86.2%, respectively. Final heap ranged from 121.7â€“139.7 MiB and 113.6â€“138.8 MiB. The overlap and small trial count do not establish a performance change. This workload holds the vehicle stationary during the active hunt. Driving, pickup transitions, production snapshots and long-session memory remain outside this comparison.

## Pedalo traversal in Chromium

The browser race suite now runs Olimpo and Pedalo through their real controllers. Pedalo waits for streaming placement, completes the countdown, advances all five buoys, reaches the finish through route projection, waits for return and restores the original floating state. Chromium passed. The fixture samples player positions directly and leaves manual driving physics outside its scope. The next verification gap is a matched active-mission browser performance comparison.

## Shared checkpoint progression

Road races and Pedalo now advance their checkpoint cursor through the same route behavior. Each still owns its markers, notifications and finish conditions. The callback is created once per controller. The focused test covers crossing multiple checkpoints in a frame, excluding the finish and backtracking. The Chromium Olimpo scenario, architecture gates and production build passed. Full Pedalo traversal in Chromium remains open, alongside longer active-mission performance comparisons.

## Mission mesh dependency footprint

The owned mesh disposal operation now lives in the Mission Engine, which both Rave and Festino already import. The geometry module returns to its baseline contents and the extra build chunk is gone. Production build emitted 1,519 files and 69 additional chunks, with 1,922.7 KB total app gzip. Mission Engine, Collection and Rave controller scenarios, architecture gates and diff check passed. Next, inspect the race and Pedalo shared checkpoint lifecycle for remaining duplicate implementations and close the benchmark coverage gap for active missions.

## Owned mesh teardown

Rave cargo and the Festino cart now use the same mesh tree disposal operation. It releases each owned geometry and material once per tree, including material arrays. Texture and registry ownership remain with their existing owners. Collection and Rave controller scenarios, Mission Engine, architecture gates and production build passed. The build emitted 70 additional chunks instead of 69, with about 0.2 KB more gzip for the full app bundle. The helper adds source lines when the supporting geometry module is included.

## Rave delivery outcomes and cleanup

The production controller fixture now covers successful delivery, arrival on the deadline frame and cargo destruction on arrival. It checks payout, stage power and failure messages, then verifies that each shared cargo material emits exactly one disposal event. Rave previously disposed those materials once per mesh. Teardown now collects unique materials before disposing them. All three delivery cases and the 14 independent Collection traces passed. Architecture gates, diff check and production build passed.

## Rave route registration

Rave delivery, the approach to Leaf collection and the Leaf handoff now register their objectives through the same Mission Engine route builder used by the four existing route encounter clients. Rave keeps its existing engine instance across all phases. The delivery still checks cargo damage and then expiry before arrival. The two Leaf legs retain their arrival-first order. All 14 Collection traces, Mission Engine, Dump, Horns, architecture gates and production build passed. The bundle is 5,621.5 KB raw and 1,922.6 KB gzip. Next, exercise the Rave delivery deadline and cargo branches directly, since the Collection golden traces cover Leaf only.

## Unified timed route progression

Fares, Festino, Dump and Horns use the same timed route behavior. The separate timed ride implementation was removed. All four declare a timed arrival objective, and Dump and Horns also declare an untimed follow-up action. Controllers apply their own arrival conditions and publish HUD and dialogue in their original order. Mission Engine, Dump, Horns, architecture gates and production build passed.

The normalized 20-file boundary is 5,872 lines and 400,682 bytes, down 26 lines and 665 bytes from the last recorded boundary count. It remains 310 lines and 11,329 bytes above the Git baseline. The next comparison is whether Rave's timed delivery and Leaf route can share this behavior without changing their timeout-first semantics.

## Browser frame pacing pilot

Chromium loaded the same local source scene at 1280 Ã— 720, noon, clear weather, low graphics, and fixed resolution. Baseline trials served Git blobs from `e672bc2` for the modified runtime and asset paths. Each trial used a fresh browser context, waited for gameplay readiness and 1.5 seconds of settling, then recorded 90 animation frame intervals. Trial order was baseline, current, current, baseline.

| Version | Frame p50 / p95 / p99 (ms) | Renderer task time (ms) | JS heap (bytes) |
| --- | ---: | ---: | ---: |
| Baseline 1 | 16.7 / 16.9 / 283.0 | 1340.4 | 133280736 |
| Current 1 | 16.7 / 33.2 / 49.9 | 1185.8 | 137211480 |
| Current 2 | 16.7 / 16.9 / 33.3 | 922.6 | 132681156 |
| Baseline 2 | 16.7 / 33.4 / 49.8 | 810.0 | 126574184 |

Two short samples per version are insufficient to establish a performance difference. At this sample size p99 is the maximum interval. Each sample covers the same number of frames but can span a different duration, so task time is descriptive only. The scene was idle. Active missions, longer matched windows and production snapshots remain to be measured.

## Race checkpoint coverage

The Chromium Olimpo scenario now samples player positions along the actual course. The production race controller projects the positions, advances every checkpoint, enters the result phase naturally, and performs the return teleport after the result hold. The previous fixture forced the finish phase. The updated scenario passed. It verifies race progression and cleanup at the controller boundary. Driving physics and input are outside this fixture.

## Production and preservation verification

The production build after terminal-state consolidation succeeded with 1,519 output files, including 1,123 world files. The app bundle is 5,621.9 KB raw and 1,922.6 KB gzip. The generated core filename remains `core.8eb33aa227.bin`. Chromium production gameplay and source race lifecycle passed. The race fixture covers placement, countdown, cleanup and return but drives the finish phase directly.

The preservation suites passed for 490 player vehicle rigs, all 21 traffic presets, 174 pedestrian variants, 2,910 fallback poses including 2,880 pixel-exact originals, and 265 landmark descriptors. Gameplay data validation passed. The tracked asset and world diff against `e672bc2` contains only the mission objective schema change. Whole-game performance and complete controller parity remain open. Next, exercise actual checkpoint traversal and collect matching browser performance samples.

## Mission lifecycle benchmark and terminal state

The Mission Engine now retains its private terminal run to answer progress reads instead of cloning an entire snapshot at every outcome. Callback snapshots are still isolated. Mission Engine, all 14 Collection traces, architecture gates and gameplay data validation passed. The only asset path changed relative to the baseline is the objective schema.

An isolated Node benchmark compared Git baseline `e672bc2` with the current engine. Each trial ran 20,000 registrations of a run (start, ten 0.1-second updates and completion), with one mission definition registered per trial. All trials checked the same total payout. Ten measured pairs alternated order after three warmup pairs. Before removing the terminal copy, medians were 11.46 ms baseline and 13.05 ms current. After removing it, medians were 10.88 ms baseline and 10.72 ms current, with ranges of 9.39â€“15.17 ms and 9.44â€“19.44 ms respectively. The ranges overlap and this measures only the engine lifecycle. Full-game frame time, CPU and memory comparisons remain open.

## Delivery clock ownership

Delivery's HUD and speed bonus now read the Mission Engine clock directly. The controller no longer stores a second countdown and still reuses its HUD card object. Delivery and Wanderer keep separate arrival rules because Delivery accepts a parcel handoff before decrementing the deadline, while Wanderer advances untimed location objectives across two legs.

The Mission Engine controller suite, architecture gates and production build passed. No runtime module was removed. Next, inspect the remaining controller paths for genuinely interchangeable behavior and complete the broader parity and performance audit.

## Timed job state ownership

Hit and Quiet now use the shared mission result hold and the engine clock instead of maintaining a parallel elapsed clock through both phases. Hit reads the engine objective for live and final counts. Quiet still owns its noise and stationary delivery rules. The production controller suite and architecture gates passed, and the production build succeeded. The next group to evaluate is the equivalent destination completion wiring used by delivery activities with additional stages.

## Shared timed passenger ride

Fares and Festino now share objective setup, clock preview, arrival validation, timeout and cancellation through the Mission Engine. Controllers retain their dialogue, HUD and payout ordering. The Fares production-controller test verifies that arrival on the deadline frame still pays once. Mission Engine, Collection traces, architecture gates and production build passed.

The normalized runtime boundary is 5,898 lines and 401,347 bytes across 20 files, a change of +9 lines and -220 bytes from the preceding checkpoint. It remains 336 lines and 11,994 bytes above the Git baseline. Delivery's parcel pickup and Wanderer's multi-leg objectives use distinct progression and stay separate from the single-leg ride behavior.

## Shared Collection progression

Food, Pub and Rave Leaf now use one Mission Engine behavior for objective setup, pickup accounting, deadline handling and completion. The controllers still process pickup effects before advancing the stage. Rave Leaf retains its collected count when the handoff run starts. Both duplicated completion flags and clock branches were removed.

All 14 independent Collection traces, Mission Engine tests, architecture gates and the production build passed. The normalized 20-file boundary is 5,889 lines and 401,567 bytes. Compared with the prior checkpoint it gained 6 lines and shed 544 bytes. Compared with the Git baseline it is still 327 lines and 12,214 bytes larger. No runtime files were removed. Next, compare the equivalent arrival and deadline rules in Fares and Festino while accounting for their different HUD ordering.

## Shared route encounter progression

Dump and Horns now use a single Mission Engine behavior for a timed approach and an untimed action. The behavior owns objective registration, arrival, the bonus clock and cancellation. The controllers retain their physical arrival checks and effects. The Dump test now covers arrival in a frame that exceeds the deadline, followed by completion and a single payout. Dump, Horns, Mission Engine, architecture gates and production build passed.

The 20-file boundary contains 5,883 lines and 402,111 bytes after CRLF normalization, compared with 5,562 lines and 389,353 bytes in baseline Git blobs. Counts use Python splitlines and normalize CRLF to LF for byte comparison. This supersedes older byte measurements that used a different convention. The net increase is 321 lines and 12,758 bytes with the same file set. Three reviews identified the repeated collection objective setup, completion latch and clock update in Food, Pub and Rave Leaf as the next replacement candidate.

## Objective clock reads

Dump, Horns and Penna now read the active objective clock directly. Their HUD updates previously copied the entire mission and every objective to obtain one number. In a local Node microbenchmark with a two-objective mission, seven measured rounds of 250,000 reads after two warmup rounds had medians of 19.61 ms for the previous snapshot path and 1.42 ms for the direct read. This measures the accessor only. Whole-game performance and net source reduction remain open.

The Mission Engine, Dump, Horns and architecture suites passed. Next, compare related controller state machines for duplicated progression that can be removed while maintaining event-specific outcome rules.

## Browser verification of caller transfer

The gameplay browser suite now drives the actual caller hold-to-accept rule and hands its returned slot to the production dispatcher. With the Quattro Canti slot isolated in the fixture, it verifies quote continuity, ownership transfer, pedestrian removal on abort, return to idle and suppression of caller respawn during cooldown. Chromium passed in source and production. The fixture injects the accepted offer slot and does not exercise the ringing UI or the automatic frame dispatcher.

## Caller ownership transfer

Fares, Festino, Delivery, Penna, Dump, Horns and Rave Leaf now take caller ownership through the Mission Engine. The transfer detaches the existing actor list from the slot without copying it. Controller cleanup still determines whether each actor leaves, returns home or is removed. Leash failure now calls the active controller through its existing hook instead of broadcasting the failure to three independent controllers.

The Fares fixture checks that the slot has released the actor while boarding still owns it. Mission Engine, 14 Collection traces, Dump, Horns, architecture gates and the production build passed. Python ran 88 tests with one skip. Seven transfer implementations were replaced, with no runtime module deletion. The browser check of caller acceptance and cooldown, the remaining inventory and the comparative performance audit are still open.

## Active controller ownership

The active event now stores its controller for start, updates and teardown. This removes the parallel controller reference and the implicit fallback from unknown activity kinds to racing. Race registration supplies an explicit adapter because the encounter loop already advances races and successful races clean up before notifying the dispatcher. Pub and Pedalo retain their ambient reset paths.

The Mission Engine suite, architecture gates, diff check and production build passed. Chromium initially failed while waiting for race preparation. The test allowed five seconds while production streaming allows nine before fallback. With twelve seconds allowed for placement and return, Chromium passed the race lifecycle scenario. The scenario drives the finish phase directly and does not verify checkpoint traversal. No runtime module was removed. Next, verify caller ownership and cooldown across offer acceptance, abort and completion using the production dispatcher.

## Offer ownership

The Director now clears the selected actor and discards stale quotes for all abandoned offers. Delivery, Festino and the built-in offers no longer implement those resets individually. Accepted offers retain their quote for the active controller. Hit and Quiet retain their domain callbacks to discard pending job parameters. The Director fixture now verifies cancellation cleanup without relying on the offer callback to clear the quote.

Mission Engine, the 14 independent Collection traces, architecture gates and production build passed. The build produced 1,519 files and an app bundle of 5,623.3 KB raw and 1,923.1 KB gzip. Three cleanup implementations were removed. The runtime file count is unchanged. The next ownership boundary is the handoff from the accepted offer to the caller and active controller, including ambient reset and cooldown behavior.

## Declarative timed-stage support and Penna conversation migration â€” 2026-12-03

The Mission Engine now supports an objective-level `completeOnTimeout` policy, declared in `assets/gameplay/mission-objectives.json`. Timed objectives can advance a sequence when their duration expires instead of always failing. Penna now configures stop, ask and choice as one ordered mission sequence; this removes those local phase deadline checks. The existing choice-to-chase replacement, chase timeout, caught charge and escape completion are still handled as distinct engine outcomes. A first browser run caught a leftover choice-only mission restart from the earlier partial migration; removing it restored the intended single sequence.

Final verification after the fix: Mission Engine, all 14 collection golden traces, Dump, Horns, architecture gates (366 runtime modules) and `git diff --check` pass. Production build passes at 1,519 files; bundle 5,623.4 KB raw / 1,923.2 KB gzip. Chromium source and production gameplay checks pass, including Penna pay/caught/escaped outcomes and an assertion that the choice HUD displays its objective countdown; race lifecycle also passes. An independent review caught the HUD's null global-clock read; it now reads the active objective clock.

The fixed 20-file source boundary now measures 5,860 physical lines / 404,103 UTF-8 bytes versus the recorded baseline 5,562 / 389,180 (+298 lines, +14,923 bytes; +5.36% lines and +3.83% bytes). The boundary has not shrunk and no runtime module has been removed. The migration adds declarative sequencing, but does not yet satisfy code/module reduction or comparative performance criteria. Next concrete group: trace offer â†’ caller â†’ acceptance â†’ active controller â†’ teardown across `mission-director.js`, `event-calls.js` and `missions.js`, including persistent actors and cooldowns. Identify and test a controller-lifecycle replacement that removes caller code; current reviews found Pedalo's checkpoint race and Roadworks' persistent world renderer are separate subsystems, while Hit/Quiet, Delivery/Wanderer and the migrated activities already use the Mission Engine.

## Passenger and Rave lifecycle completion â€” 2026-12-03

Festino's timed ride now starts a Mission Engine destination objective after boarding; the engine owns its deadline, arrival and timeout outcome while the controller retains passenger boarding, parade simulation, dialogue and payout rules.

Rave Leaf's existing Mission Engine route and handoff objectives are now actually advanced by the controller. Their former local countdown/arrival branches no longer decide completion. Valid arrival and handoff keep same-frame precedence over timeout. Collection completion remains an engine objective; its count is snapshotted before the handoff run replaces the collection run, preserving final payout and HUD data.

Latest measured 20-file boundary: 5,847 lines / 403,658 bytes versus 5,562 / 389,180 at baseline (+285 lines, +14,478 bytes, +3.72%). No runtime module was removed. The migration is materially broader, but has not achieved code or module reduction. Prior measurements above are checkpoints and this is the latest boundary total.

After the Festino and Rave changes, the production build passes at 1,519 files; bundle 5,623.0 KB raw / 1,923.0 KB gzip. The Mission Engine controller suite, all 14 collection golden traces, Dump and Horns controller suites, architecture gates and `git diff --check` pass. Chromium gameplay checks pass on source and production; race lifecycle passes on its isolated rerun. Three parallel architecture reviews found no responsible module deletion: Festino's parade, Rave's leaf handoff, passenger dialogue/world behavior, and the remaining timed jobs each retain live unique behavior.

## Passenger and Penna timer migration â€” 2026-12-03

Fares now starts a Mission Engine timed destination objective after boarding. The engine owns ride expiry, arrival completion and drowning failure while the controller retains passenger dialogue, ambient tip logic, passenger release and the fare formula. Its controller test now drives successful arrival and timeout; arrival pays once, timeout does not. This caught and fixed a pre-existing out-of-scope destination reference in the result card.

Penna's decision window and chase outcome timer now use Mission Engine objective clocks. A decision timeout follows the existing pay path; driving away replaces that mission with the chase run. Touch fails the chase run with a caught reason, while exceeding escape distance completes the escape objective and the chase time limit follows the existing escaped path. Controller-specific movement, crumbs, dialogue, charges, holds and result effects remain in Penna. The browser fixture now leaves chase timing to the engine instead of mutating the local chase timer.

At that checkpoint, the fixed 20-file boundary was 5,815 lines / 401,375 UTF-8 bytes versus the recorded baseline 5,562 / 389,180 (+253 lines / +12,195 bytes, +3.13%). The later Passenger and Rave checkpoint above supersedes that count. No runtime file was removed. These migrations improve lifecycle ownership and declare objective flow, but they have not reduced total source size or module count.

The latest build after Fares, Dump, Horns and Penna passes: 1,519 output files; app bundle 5,621.4 KB raw / 1,922.7 KB gzip. Chromium gameplay data checks pass in both source (20 gameplay JSON requests) and production (0 JSON requests); the browser path includes Penna payment, caught and escaped scenarios. Mission Engine, collection goldens (14 cases), Dump, Horns, architecture gates (366 modules) and `git diff --check` all pass.

## Mission Engine controller migrations â€” 2026-12-03

### Dump encounter

The existing Mission Engine now owns Dump's timed route objective and the ordered `enter-pit` â†’ `survive-fall` completion sequence. The controller still owns the landfill's physical pit detection, camera motion, result presentation and asynchronous vehicle recovery. The route timer begins after the existing give phase; pit entry still takes precedence over a same-frame timeout, and the remaining time used for the bonus is preserved. Stop cancels the mission run.

### Horns encounter

The Mission Engine now owns Horns' timed route objective and ordered `cross-arch` â†’ `clear-arch` sequence. The controller retains the passage direction/arming test, speed classification, horns physics, audio, sparks, crowd reactions, achievement event and payout presentation. Valid crossing still takes precedence over a same-frame deadline, and the fare is awarded only after the squeeze-through animation objective completes. Stop cancels the run.

### Passenger fare rides

Fares now starts a Mission Engine run after boarding, with a timed destination interaction. The engine owns the ride countdown, valid arrival completion and drowning failure; the controller keeps passenger dialogue, ambient scoring/tips, arrival rules, drop-off and fare calculation. A direct arrival test exposed an out-of-scope `d` reference in the result card; it now reads the active passenger destination. Arrival pays exactly once; timeout and drowning do not pay.

### Verification

- `node tools/tests/mission-engine.mjs`: pass, including Fares boarding, arrival, timeout and drowning wiring.
- `node tools/tests/mission-collect-hunts.mjs`: pass, all 14 independent collection traces.
- `node tools/tests/mission-dump-engine.mjs`: pass, post-introduction timeout, pit/fall progression, single payout and cancellation.
- `node tools/tests/mission-horns-engine.mjs`: pass, post-introduction timeout, directional crossing, ordered completion, single payout and cancellation.
- `node tools/tests/architecture-gates.mjs`: pass, 366 modules, no cycles, boundary violations or unused imports.
- `git diff --check`: pass; only line-ending notices.
- `node tools/build/build.mjs`: pass after the Dump/Horns migration, 1,519 output files; app bundle 5,620.1 KB raw / 1,922.2 KB gzip. Rebuild again after the Fares change.
- Chromium `runtime-gameplay-data.mjs` passed in source and production modes. `runtime-race-lifecycle.mjs` initially missed its countdown in a combined browser run, then passed when run alone; record this as a transient test failure followed by a successful isolated rerun, not as an unconditional clean first run.

### Net result and remaining work

At that checkpoint, the fixed 20-file runtime boundary was 5,783 physical lines and 399,494 UTF-8 bytes versus the recorded baseline of 5,562 lines and 389,180 bytes (+221 lines, +10,314 bytes, about +2.65%). The later Passenger and Rave checkpoint above supersedes that measurement. No runtime module has been eliminated, so the requested net code reduction and module consolidation targets remain unmet. Do not equate state-machine migration with source reduction.

## Whole-group migration checkpoint â€” Collection and controller review â€” 2026-12-03

Food, Pub and Rave Leaf collection progression now runs through the existing Mission Engine. Their item objectives own count, countdown, completion and timeout; controller getters expose the objective count to existing HUD/result flows. Independent controller traces were retained and pass all 14 cases. Mission Engine tests cover partial progress, completion, restart, cancellation and disposal. A delayed food/pub dialogue closure was corrected after the browser path exposed a stale controller reference.

This is a full progression-state migration, but it does not reduce source size: `event-hunts.js` and `event-rave.js` together grew by 47 physical lines against the baseline. The established 20-file boundary currently measures 5,757 lines and 397,534 UTF-8 bytes against 5,562 lines and 389,180 bytes at baseline (+195 lines, +8,354 bytes). No runtime module has been removed. This supersedes earlier boundary figures in this log; measurements exclude tests, documentation, JSON and generated artifacts. Do not treat controller-only reductions or moved code as net reduction.

### Whole-controller review

- **Timed Jobs:** Hit and Quiet already use `createTimedJob` and the Mission Engine for lifecycle, timer, objective events, result hold, cancellation and reward. Their offer selection and gameplay rules are materially different. Combining their modules would only hide a file boundary and would add no feature migration or code reduction.
- **Passenger activities:** Fares and Festino already share passenger boarding; Fares, Festino, Wanderer and Rave retain distinct multi-passenger, parade, persistence/two-leg, or pickup-handoff behavior. A generalized controller would need to reproduce those unique states and currently offers no verified net deletion.
- **Encounters and events:** Dump owns pit physics and asynchronous recovery; Horns owns passage geometry, audio and achievement events; Penna owns debt and chase outcomes; Pedalo owns checkpoint traversal; Roadworks owns persistent world rendering and exports `closeRoadAt`. Their imports and dynamic registrations remain live, so no controller can safely be deleted based on this review.

These reviews prevent an artificial file-count reduction. They do not complete the mandate: the 20-file boundary remains larger than baseline, and controller/data/functionality inventory and quantitative performance comparisons remain incomplete. The next candidate must replace a complete behavior group and demonstrate its total source impact before proceeding; do not merge unrelated domains solely to reduce file count.

### Checks for this checkpoint

- `node tools/tests/mission-collect-hunts.mjs`: pass, 14 independent food/pub/rave-leaf scenarios.
- `node tools/tests/mission-engine.mjs`: pass.
- `node tools/tests/architecture-gates.mjs`: pass, 366 runtime modules, no cycles, boundary violations or unused imports.
- `node tools/tests/runtime-gameplay-data.mjs source` and `production`: pass in Chromium after rebuilding.
- `node tools/build/build.mjs`: pass, 1,519 output files; app bundle 5,618.6 KB raw / 1,921.9 KB gzip.
- `git diff --check`: pass; Git reports line-ending notices only.

Baseline: `e672bc2b6faac4367de0d6755c482bc30495d61a`, branch `feature/gameplay-e-diagnostica`. Verified complete-history bundle: `%TEMP%/palermo-mission-baseline-e672bc2.bundle`, SHA-256 `D482C8FE3EF62131B2CBD3CA80A0060B6FAFD35B3C93E19EECAB5669B0727CE4`.

## Completed

- Baseline mission engine and collect-hunt tests passed. The existing engine owns objective transitions and payouts; quiet and hit already share `createTimedJob`, while delivery and wanderer use the mission engine directly.
- Objective completion now checks that its original mission is still active after the completion callback. A callback that cancels or starts another mission no longer advances the replacement or dereferences a cleared mission. Deterministic cancellation and replacement scenarios pass in `tools/tests/mission-engine.mjs`.

## Remaining

Inventory every mission, event, dialogue, reward and linked asset; establish quantitative and behavioral baselines; consolidate and migrate complete groups of callers; verify browser, performance, save and multiplayer behavior; run build and architecture gates; report net source changes. The small callback fix does not satisfy the architectural consolidation objective.

## First scope measurement and dependency review

The named mission/event source group currently contains 24 JavaScript files, 6,119 physical lines and 432,474 UTF-8 bytes, including the initial engine fix. This is a preliminary source inventory, not SLOC and not the full feature boundary: supporting modules and JSON assets still need classification. The initial tracked diff is 8 additions and 6 deletions in the engine, plus 19 test lines; no runtime files have been eliminated.

`missions.js` starts one event via a shared controller map, but ends an event by stopping every built-in controller and every job. The aliases share controller instances; race has separate abort behavior. Several controllers also own state outside their active phase, so changing this to stop only one controller without tracing their cleanup contracts would change behavior. The director independently manages offered and accepted calls, their cleanup, cooldown and random deck. Existing `mission-engine.mjs` exercises the four production controllers for hit, quiet, delivery and wanderer, including cancellation, and is the starting point for deterministic comparisons.

Cleanup review: pub stop hides every venue ring even when its errand is inactive; pedalo stop resets the encounter's `stopT` even without an active ride; Festino stop clears `busy` even without an active event. Penna keeps a separate `home` list that continues after its event. Therefore replacing the current broadcast stop with a single active-controller stop would change environmental state. Any consolidation must separate these explicit cross-event resets from activity-owned disposal and test both paths before removing the broadcast.

Offer ownership review: fare and delivery store the selected destination in `slot.quoted` until the corresponding activity starts; rejecting or losing the offer must clear it, while accepting the same slot must retain it. Festino only clears the caller face; hit and quiet hold separate pending job data. The director's immediate offers transfer control to `X.start` directly, while ordinary calls enter the `go` state. A trial factoring the director's release paths was rejected because existing tests do not exercise these distinct ownership transfers and the reduction was marginal. Add deterministic director tests for declined, expired, displaced, accepted and instant offers before restructuring these paths. Mission engine, collect-hunt and architecture gates passed in this review.

Follow-up: deterministic tests now exercise actual director transitions for accepted, displaced, expired, distance-lost and instant offers, checking destination retention, drop counts, caller identity and guide cleanup. They passed on the original code and after consolidating the two release paths in the director. Mission engine, collect-hunt and architecture gates pass. This small consolidation adds code overall and does not meet the substantive reduction target; declined/cancelled offers and broader mission groups still need coverage and migration.

Route ownership review: `stopMissionRoute` owns `X.destMarker`, whereas delivery and wanderer own markers on their individual run records. Quiet uses only the shared beacon. Calls differ in ordering between guide activation, beacon display and marker teardown. Converting these to one helper without transferring marker ownership would either leak markers or remove another activity's marker; this requires a lifecycle migration and tests, not a mechanical substitution.

Route cleanup follow-up: `stopMissionRoute` now accepts an explicit owner and marker key, retaining the original shared-marker default. Delivery and Wanderer use it for their run-owned markers; the boarding path that switches the guide off before removing its marker remains in its original order. A deterministic ownership test checks that the shared marker is untouched, that the local marker is dropped once, and that repeated cleanup is safe. Mission-engine and collect-hunt tests and architecture gates passed. This is a limited cleanup, not a complete migration of all route behaviors; no module was eliminated and no performance improvement is claimed.

Timed-job listener ownership: Quiet and Hit previously registered three permanent global listeners during setup, even while inactive. Their existing shared controller now owns the event subscriptions, installs them at start and removes them on completion, failure or stop; the two jobs provide only their event behavior. Production-controller tests check installation and removal alongside the existing payout, timeout, failure and cancellation scenarios. Mission-engine, collect-hunt and architecture gates passed. No runtime benchmark has been run for this change.

Follow-up: an explicit engine cancellation also releases timed-job listeners and clears the controller's run state, including when cancellation occurs outside `stop()`. A replacement cancels the old run before installing the new state. Production Hit tests verify no HUD updates after external cancellation and exactly one listener after replacement; mission engine, collectible and architecture tests pass.

Pedestrian-knock subscriptions in fare, rave and Wanderer now use the same idempotent mission subscription owner, retaining each activity's existing counter or flag and subscription timing. The production fare and Wanderer tests, collectible tests and a repeated start/stop subscription test pass; architecture gates pass. This consolidates a lifecycle responsibility but does not reduce file count, and full browser coverage and quantitative comparison remain outstanding.

Shared pickup cleanup now clears marker and mesh references before releasing their resources, so repeated cleanup of a food, pub or rave pickup state cannot drop a marker or dispose geometry twice. A real Three.js pickup fixture verifies repeated disposal and the fourteen existing independent legacy scenarios still match. Mission engine and architecture gates passed; production build completed with 1,519 files. This is a robustness fix within the already shared pickup component, not a completed migration of the mission system.

Food, pub and rave-leaf transitions now call the shared pickup owner's marker cleanup instead of maintaining separate loops. The fourteen legacy traces continue to match, as do the mission-engine and architecture tests. Existing collected-item paths clear their marker at pickup; the shared cleanup also clears any remaining marker consistently. File count is unchanged and no benchmark claim is made.

Starting a replacement food, pub or rave activity now stops the previous instance before replacing its state. Deterministic production-controller scenarios check that repeated starts followed by repeated stops leave no markers, meshes or knock listeners. The fourteen independent legacy traces, mission-engine suite and architecture gates pass. This adds interruption safety; other controllers still require a complete lifecycle audit.

Replacement during the pickup phase also clears the old seek list before cleanup, so a new activity cannot inherit a route to disposed pickup objects. The three replacement scenarios assert the ordering; all fourteen legacy traces and the mission-engine and architecture tests pass.

Reentrant lifecycle correction: a wallet reward or penalty callback can replace the active mission before the old mission finishes; the old completion no longer clears the replacement. Likewise, a `starting` transition callback that replaces or cancels an activity cannot cause the original start to activate the wrong activity. Deterministic replacement cases pass with the mission-engine, collect-hunt and architecture-gate suites. This prevents inconsistent state but is not a substitute for the remaining activity migrations.

## Next intervention

Boarding consolidation: taxi, Festino, Wanderer and rave-leaf now share the vehicle-door approach, walking cadence and arrival threshold through the existing mission engine. Each caller retains its own boarding, missing-person and departure behavior. Mission engine production controller tests, fourteen collection/rave golden scenarios and architecture gates pass. Festino browser coverage and dedicated comparative boarding traces remain to be run. Current tracked diff is 244 insertions and 64 deletions across 13 files including tests; no runtime file has been removed. This is not a reduction against the requested target.

Boarding comparison now covers both vehicle sides, three headings, both timer fields, exact door coordinates, arrival threshold and walking cadence against the former calculation. Mission-engine, collection golden and architecture tests pass. Missing actors, early departure and Festino browser coverage remain to be verified.

The production taxi controller now has a deterministic test for a missing passenger followed by departure: it remains in boarding while stationary, aborts with the original failure arguments once the vehicle leaves, and releases its knock subscription. Mission-engine, collection golden and architecture tests pass. A comparable Festino scenario and partial boarding with multiple passengers remain outstanding.

Taxi and Festino now share the logic that retains seated passengers and removes those left behind on early departure. A deterministic test verifies mixed and empty boarding without removing anyone in the empty case; existing mission-engine, collection golden and architecture tests pass. Controller-level multi-passenger and Festino browser tests remain outstanding.

The production taxi controller is now also exercised with two passengers: one boards, the car departs, the unseated passenger is removed and the seated passenger continues the ride. Its subscription is released on stop. Mission-engine, collection golden and architecture tests pass. Festino controller/browser coverage remains outstanding.

Production build rerun after the passenger-controller changes passed, producing 1,519 files. Festino creates an additional scripted passenger at boarding, and its test must cover both this spawn and partial departure; existing taxi coverage cannot establish that behavior.

The production Festino controller now has a deterministic fixture covering its second passenger spawn, one passenger boarding, departure with the second still outside, removal of only that passenger and transition to the ride. The mission-engine test passes with this fixture, as do the collection golden tests and architecture gates. Browser verification of Festino remains outstanding.

Taxi and Festino now share passenger exit positioning and detach/walk behavior on both success and failure, retaining the original per-passenger offsets and speeds. Deterministic tests cover both outcomes and production controller tests continue to pass. Browser behavior and performance comparisons remain open; the shared helper adds code to the engine and its net effect must be measured with the final group.

The production Festino fixture now continues from partial boarding to hospital arrival and verifies its drop phase and single payout. Mission-engine, collection golden and architecture tests pass. This does not yet cover Festino timeout or a browser session.

After the passenger exit consolidation, the production build passed (1,519 files). Chromium event HUD and notification tests passed, including repeated updates, safe text and toast lifecycle. These tests exercise UI components in isolation; they do not exercise Festino or a complete mission in the game browser.

Festino's production-controller fixture also covers timeout after partial boarding, zero additional payout, failure completion and repeated stop. Mission-engine, collection golden and architecture tests pass. Browser coverage is still outstanding.

Next: capture controller-level traces for missing actors, early departure and Festino; then continue migration of common passenger lifecycle responsibilities while retaining their distinct rules.

Taxi and Festino now share their entire boarding phase, including seat attachment, door delay, partial departure and abort. Both production-controller fixtures and architecture gates pass. Their dialogue and HUD calls remain in the respective controllers. Festino gameplay in Chromium and the broader consolidation remain open.

Taxi and Festino share the transition into passenger drop-off, including result duration, route teardown and passenger release. The original published phase and Festino aim reset are preserved. Mission engine tests, 14 collection traces, architecture gates and diff checks passed. Full browser gameplay verification remains open.

Taxi and Festino share the drop-off countdown. Expiry emits event completion once even when the caller leaves the ride state in place for another update. The Festino controller test verifies this behavior. Mission engine tests, architecture gates and diff checks passed.

Lazy job modules still load concurrently. Registration now follows catalog order after imports settle, with isolated import and setup failures. This removes network-dependent registration order, while a slow import can delay availability of the entire lazy-job group. Production browser validation remains open.

Mission dispatch now updates the controller selected at event start directly. The horns effect update keeps its background call and races keep their encounter update. The existing broadcast cleanup remains because some inactive controllers reset ambient state. Mission engine tests, fourteen collection traces, architecture gates and diff checks pass. Browser dispatch verification remains open.

Dispatch now checks live event state after the race update, which can finish synchronously after the frame captured its idle flag. Event teardown also rejects recursive completion and startup checks that its event survived the busy notification. Mission engine tests, architecture gates and diff checks pass. An end-to-end race finish remains to be verified in Chromium.

Mission teardown now stops the active controller directly. Pub rings and pedalo join progress still reset at every event end. Race abort keeps its existing conditional stop. Festino busy is owned by Festino start and stop. Mission engine, 14 collection comparisons and architecture gates passed. The dispatch and teardown changes still need full gameplay coverage.

Chromium source gameplay test passed with the full mission update loop driving a food hunt through reward, save and cleanup, then starting and cancelling a pub errand. This exercises controller dispatch and teardown in the running game. Race and Festino browser coverage remains open.

Production build and Chromium production gameplay passed on the updated dispatch and teardown. The test completed a food hunt with reward and save, cancelled a pub errand and confirmed zero separate gameplay JSON requests in production. The build emitted 1,519 files. This covers food/pub dispatch and lazy-job availability. Race finish and Festino browser coverage, the broader consolidation and comparative benchmarks remain open.

Race entry and exit transitions now check their original race identity across awaits, avoiding stale countdowns, vehicle holds and cooldown writes after cancellation. Inspection confirmed that the normal race exit finishes asynchronously. Architecture and mission engine suites passed. Interrupted Chromium transitions and cancellation of an already-started teleport still need verification.

Race teleport now owns its streaming cancellation and timeout through the active event. Event termination resolves the pending wait without moving the player, and timeout clears the streaming request before the existing fallback move. Pedalo transitions now validate the race instance across awaits. Mission engine and architecture tests passed. Browser interruption coverage remains open.

Chromium verified the shared race teleport cancellation on source and production using a controlled late streaming callback: the active event terminated once, the streaming request was cancelled once, and the vehicle did not move. The production build passed. This exercises the shared helper from an active pub event, so a full race countdown and finish remain to be verified.

Food and pub hunts, both rave activities, taxi, Festino, Delivery and Wanderer now use the Mission Engine for result expiry. Their original durations, payouts and exit ordering remain in the activity controllers. The passenger-only countdown was removed from route guidance. Mission-engine tests, 14 independent collection traces, architecture gates and diff checks passed.

The production build passed after the timer migration, emitting 1,519 files. Chromium source and production both passed the full food hunt, pub cancellation and delayed streaming callback checks. The Python suite ran 88 tests with one skip. Both original development tips remain ancestors of the branch through merge `dcb1dae5`.

The original runtime delta before these latest migrations was 259 additions and 149 removals across 14 files. The race placement helper and Horns/Penna timer migrations add 17 net runtime lines in the current delta, across 16 modified runtime files. No module has yet been removed, so the requested overall reduction target and performance comparison remain open.

Race placement now uses one Mission Engine streaming-request helper for race start, race return and event test-link placement. Race waits retain the 9-second timeout and test links retain 15 seconds. Cancellation resolves false and prevents a cancelled race from moving the vehicle. Unit tests cover cancellation, late callbacks and one-time cleanup.

Horns and Penna result cards now share Mission Engine result expiry with food/pub hunts, rave, taxi, Festino, Delivery and Wanderer. Their original wait durations remain activity configuration. Chromium race lifecycle verification passed through the real mission dispatcher, streaming start placement, countdown, finish-phase transition, asynchronous return placement and event cleanup. The test drives finish at the controller boundary and does not simulate traversal of all checkpoints.

Next intervention: audit the remaining event controllers (`event-dump`, `event-horns` non-result behavior, `event-penna` encounter and `event-pedalo`) for a substantive shared lifecycle group. Recalculate source deltas after each group and prioritize consolidation that removes duplicate runtime code while retaining separate gameplay rules.

Discarica result expiry now uses `updateMissionResult` with an expiry callback so vehicle recovery still completes before event teardown. Repeated expiry calls are ignored while recovery is pending. This removes its local timer/decrement branch while preserving the success and timeout result windows and the pit recovery behavior. Mission Engine tests and architecture gates passed; production build passed at 1,519 files; collection golden traces and source Chromium gameplay passed. Runtime race lifecycle Chromium also passed.

Current tracked runtime delta against `e672bc2` is 266 additions and 155 removals across 17 files, net +111 lines. The earlier saved measurement omitted Horns/Penna and race helper; current count supersedes it. The shared lifecycle gains have not reduced the overall runtime line count because current changes also contain dispatch hardening, tests and cancellation behavior. Continue toward larger duplicate groups and measure by responsibility as well as total lines.

Phase-transition checkpoint: `setMissionPhase` now replaces 20 paired local/published phase assignments across eight activity controllers, including the Penna and Wanderer cases where published phase differs. The deterministic helper test, mission-engine suite, 14 hunt golden comparisons, architecture gates and diff check pass. Across the broader 20-file source boundary the current snapshot measures 5,702 lines and 394,673 bytes versus 5,562 lines and 389,180 bytes at baseline, a total delta of +140 lines and +5,493 bytes. The latest transition helper itself is a net addition and therefore does not reduce source size. Larger engine migrations and any deleted legacy implementations remain necessary.

Delivery and Wanderer now scope `pd-drowned` subscriptions to the active mission through `createMissionSubscription`. Their phase-specific failure conditions remain unchanged. The production controller suite exercises drowned failure and cleanup for both, and passes with architecture gates and `git diff --check`. This removes two permanent global listeners and their duplicated inline guards, with no change to the result path.

Quantitative checkpoint, measured over `src/event-*.js`, `src/job-*.js`, `src/mission-engine.js`, `src/mission-director.js`, `src/missions.js`, `src/races.js` and `src/route-guide.js` at baseline `e672bc2b6faac4367de0d6755c482bc30495d61a`: baseline 20 files, 5,562 physical lines and 389,180 bytes; current 20 files, 5,697 physical lines and 394,520 bytes. The in-progress source delta is +135 lines and +5,340 bytes. This confirms lifecycle reuse has not yet reduced the combined scope. The measurement excludes JSON content, tests and docs and is not SLOC.

## Resumable checkpoint â€” 2026-12-03

The currently measured 20-file runtime source boundary remains 5,702 physical lines and 394,673 UTF-8 bytes, compared with 5,562 lines and 389,180 bytes at baseline `e672bc2b6faac4367de0d6755c482bc30495d61a`: +140 lines and +5,493 bytes. These are physical source measurements, not SLOC, and exclude tests, documentation, JSON data/assets, generated output and supporting modules outside the named boundary. The runtime file count is unchanged; no replaced mission/event runtime module has been deleted. This means the requested net code reduction has not yet been achieved.

### Verified work represented in this snapshot

- Shared mission lifecycle helpers are in use for route requests, result expiry, phase transitions, subscriptions, passenger boarding/drop-off and pickup cleanup across migrated event/job controllers.
- Mission dispatch and teardown now target the active event while preserving the explicit ambient resets required by pub, pedalo and race behavior.
- Deterministic production-controller and Chromium checks cover food/pub gameplay, race streaming cancellation and race finish-phase/return placement. The race browser scenario drives the controller boundary; it does not traverse all checkpoints.
- Previously recorded checks include mission-engine, collect/hunt golden scenarios, architecture gates, production build and the Python suite (88 tests, one skipped). Re-run relevant suites after subsequent edits before treating these as final results.

### Remaining concrete work

1. Complete the responsibility inventory for every mission, event, dialogue, reward, configuration and linked asset; map each runtime controller to its actual entry points and owned cleanup.
2. Select the next high-duplication, behavior-complete controller group and establish before/after behavior traces before migration. Preserve each activity's distinct timing, payouts, persistence and cancellation rules.
3. Find a substantial consolidation that removes duplicate runtime code and obsolete modules. The current helpers improve reuse and lifecycle safety but increase the measured total; do not claim the reduction target until the same boundary shows a net decrease.
4. Add or complete production-controller/browser coverage for Festino and the remaining event/race paths; verify repeated start/stop, interrupted async transitions, save/reward behavior and the full event cleanup contract.
5. Re-run affected targeted tests, architecture gates and production build after the next migration; then recalculate the same 20-file boundary and report module deletions, changed behavior traces and any performance evidence. No comparative performance benchmark currently substantiates a performance improvement.

## Latest implementation and verification â€” 2026-12-03

- Added `beginMissionResult` to the existing Mission Engine and migrated the food/pub hunt, both rave activities and Delivery result entry. The shared helper now owns the paired result duration and published-phase update; activity cleanup and payout remain local. The Mission Engine test suite, all 14 independent food/pub/rave-leaf traces and architecture gates pass after this change.
- Added a direct `updateMissionResult` test for overrun expiry, one-shot completion and custom expiry callback. `node tools/tests/mission-engine.mjs` passes.
- Re-ran `node tools/build/build.mjs` with workspace access required by esbuild: pass, 1,519 output files; app bundle 5,617.4 KB raw / 1,921.2 KB gzip.
- Chromium runs initially timed out in the sandbox while launching. Rerun with browser access succeeded: `runtime-race-lifecycle.mjs` passed streaming placement, countdown, finish-phase return placement and cleanup; `runtime-gameplay-data.mjs` passed in source and production modes and requested all 20 gameplay JSON assets.
- The failed sandbox-only build/browser attempts were environment access failures; the corresponding authorized runs above passed. `git diff --check` passes (Git reports only its existing LF-to-CRLF notices).
- The shared result helper is a small responsibility consolidation, not a module migration or file deletion. It does not satisfy the requested code reduction by itself. Recounting the exact 20-file boundary after this change gives 5,707 physical lines and 394,844 bytes versus baseline 5,562 lines and 389,180 bytes: +145 lines and +5,664 bytes. No runtime files have been removed. No comparative frame-time, CPU or memory benchmark is available, so performance gains are not claimed.

### Next concrete work

1. Finish controller ownership inventory for Dump, Horns, Penna and Pedalo; identify a complete behavior group with repeated start/stop and payout traces before moving code.
2. Add direct production-controller tests for Horns and Dump, and Penna's caught/escaped/cancel paths; the browser test now covers the ordinary Penna stop/ask/choice/payment path. The race browser test still does not traverse checkpoints.
3. Seek an actual controller/module migration with net removals; keep distinct async recovery, ambient resets and passenger/encounter rules explicit. Do not remove any module until all imports, dynamic registrations and data dependencies are accounted for.
4. Recalculate the identical 20-file source boundary and record migration-specific behavior/performance evidence after that group.

## Route teardown migration â€” 2026-12-03

Rave Leaf's two route shutdowns (when pickup begins and when the activity ends) now use `stopMissionRoute`, replacing local guide/marker teardown. The helper accepts an explicit `guideFirst` setting because the golden trace showed that Rave's prior guide-before-beacon ordering is observable in the controller trace. That ordering is preserved and asserted in `mission-engine.mjs`; the independent 14-case food/pub/rave-leaf suite matches exactly. Mission Engine tests and architecture gates pass, and the production build passes (1,519 files; bundle 5,617.4 KB raw / 1,921.2 KB gzip).

Penna's paid, caught and escaped result timers also now start through `beginMissionResult` with the original internal and published phases/durations. The helper runs before synchronous dialogue and HUD work; no update frame can elapse during that stack. Mission Engine, 14-case golden, architecture and production build checks pass after the change. The build remains 1,519 files; app bundle 5,617.3 KB raw / 1,921.2 KB gzip.

This is lifecycle ownership consolidation, not a module deletion. The same 20-file physical source boundary now measures 5,705 lines and 394,824 bytes against 5,562 / 389,180 at baseline: +143 lines / +5,644 bytes, with no runtime file removed. The three recent result timer assignments were removed, but overall scope remains above baseline. The requested 20â€“35% group reduction and module elimination remain unmet; next intervention must migrate a complete behavior group and produce actual net removal rather than adding another isolated helper.

## Async dialogue ownership and Penna verification â€” 2026-12-03

The runtime gameplay browser test now drives Penna through the actual mission dispatcher, transitions the controller to its payment outcome, and asserts its internal/published result phases and active result timer. That exposed delayed food/pub dialogue callbacks retaining `callerHead` while the shared controller state was later cleared. `event-hunts.js` now captures the state object per scheduled line and resolves the caller position from that object, avoiding reads from the cleared/replaced global activity. Chromium passes this scenario in both source and freshly rebuilt production mode; source requests all 20 gameplay JSON assets and production correctly requests none. Mission Engine, the 14 independent collection traces, architecture gates and `git diff --check` pass. The production build passes at 1,519 files and 5,617.4 KB raw / 1,921.2 KB gzip.

After the callback fix, the unchanged 20-file source boundary measures 5,708 physical lines and 394,943 bytes: +146 lines / +5,763 bytes against baseline (5,562 / 389,180). This specific lifecycle fix adds a captured state parameter and closures; it is justified by the observed browser failure, but it does not reduce total code or remove modules. Remaining work includes the full controller/data inventory, direct coverage for Horns/Dump/Pedalo, complete mission/event migration analysis, substantive net reduction and performance comparisons. No performance gain is claimed.

The Penna browser path now reaches `choice` through the controller's real `stop`/`ask` transitions and then advances to `paid` through its configured choice timeout; it no longer mutates the phase to force the outcome. Both source and production browser runs pass. The Python suite also passes (88 tests, one skipped); its optional NumPy/LiDAR and hill DEM paths report unavailable and use the documented fallback. The race lifecycle browser test passes again after the route teardown extension.

### Current 20-file boundary map

| Group | Modules | Existing shared engine use |
| --- | --- | --- |
| Orchestration and shared UI/runtime | `missions.js`, `mission-director.js`, `event-calls.js`, `event-hud.js`, `route-guide.js`, `mission-engine.js` | Director owns offers; calls own callers/acceptance; shared engine owns objectives and migrated lifecycle helpers. |
| Free-roam event controllers | `event-fares.js`, `event-hunts.js`, `event-rave.js`, `event-dump.js`, `event-horns.js`, `event-penna.js`, `races.js` | The activity controllers remain largely imperative and phase-driven. They use shared lifecycle primitives for selected concerns; race uses shared streaming and phase helpers. None is yet a full declarative Mission Engine migration. |
| Jobs and encounters | `job-delivery.js`, `job-wanderer.js`, `job-hit.js`, `job-quiet.js`, `job-festino.js`, `job-pedalo.js`, `job-roadworks.js` | Delivery uses the shared Mission Engine session; Wanderer uses `createMissionEngine`; Hit/Quiet use `createTimedJob`; Festino shares passenger lifecycle helpers. Pedalo and Roadworks are world encounters with separate persistence/ambient ownership. |

Key external data dependencies in the inspected controllers include `assets/gameplay/mission-objectives.json`, `economy.json`, `assets/missions/event-places.json`, `event-routes.json`, `lines.json`, `collect-hunts.json`, `hunt-geometry.json`, `pub-places.json`, `pub-routes.json`, `job-delivery.json`, and `job-wanderer.json`; baked start points, terrain, roads and world data are consumed through the shared world/route APIs. This is a boundary-level map, not yet a complete dialogue-by-dialogue and asset-by-asset parity audit. All 20 listed runtime modules remain; no replaced file has been deleted.

### Controller-only reduction checks

Using the same baseline commit and PowerShell line-count method, the four passenger-activity controllers (`event-fares`, `job-festino`, `job-wanderer`, `event-rave`) measure 1,136 lines at baseline and 1,104 now (-32 / -2.8%). The nine result-lifecycle controllers (`event-hunts`, fares, dump, horns, Penna, Rave, Festino, Delivery, Wanderer) measure 2,080 and 2,065 (-15 / -0.7%). These controller-only cuts confirm code removed from callers, but omit the new shared engine/helper code and must not be presented as a net reduction. Whole-boundary source remains +146 lines / +5,763 bytes. A separate static/dynamic import review found every module in the boundary has active runtime consumers or a unique runtime responsibility; no safe obsolete module is currently identified. Hit+Quiet could be put in one file, but would only reduce file count by one while merging unrelated domain behavior; this is excluded unless a measured implementation removes meaningful code without coupling those rules.

## Timed job session ownership migration â€” 2026-12-03

The existing Mission Engine now exposes `createMissionSession()` to own one engine run and its temporary event subscriptions. `createTimedJob()` uses this session, and Delivery has migrated from a private `createMissionEngine()` plus a permanently registered `pd-drowned` callback to a scoped session subscription. Listener cleanup occurs on cancellation and terminal outcomes; Delivery's listener is now checked for active, completed, drowned and cancelled states. The session carries active run data into callbacks so event handlers do not depend on stale module state. Passenger/Collection and the inspected Horns, Dump, Rave and Penna controllers already use shared Mission Engine primitives; no forced relocation was justified for those groups.

After the session migration, `mission-engine.mjs`, `mission-collect-hunts.mjs` (14 parity traces), `mission-night-life.mjs`, `mission-food-vendors.mjs`, and `architecture-gates.mjs` passed. `runtime-gameplay-data.mjs` passed in source mode (20 gameplay JSON requests) and production mode (zero gameplay JSON requests). Chromium `runtime-race-lifecycle.mjs` passed Olimpo/Pedalo streaming, countdown, checkpoints, finish, return and cleanup. The final production build passed at 1,519 files; app bundle 5,622.8 KB raw / 1,923.1 KB gzip. `git diff --check` passes with CRLF conversion notices only.

The browser tests timed out when launched concurrently inside the restricted sandbox; sequential runs with workspace/browser access succeeded. This is an environment limit, not a functional failure. No comparative performance or total-code-reduction claim is made: the shared session adds infrastructure while eliminating Delivery's standalone listener wiring, and a complete net size recount is still pending. All current runtime modules remain in use; no data or asset deletion was made by this group.

### Deferred backlog

- 30-minute play sessions, extended stress runs and ten full reinitialization cycles.
- Comparative benchmarks across the two original commits and integrated build, with repeat trials for CPU, memory, GPU estimates, draw calls, network, frame-time percentiles and stability.
- Full back/forward navigation lifecycle audit and broader WebGL context-loss recovery testing.
- Complete browser coverage for every mission, event, garage/visual configuration, device size, input method, collision boundary and streaming transition.
- Dialogue-by-dialogue and asset-by-asset parity, extended quantitative architecture/data inventory.

These are not represented as completed verification. The earlier checkpoints have been superseded by the reproducible counts below.


### Reproducible scope and preservation audit (supersedes earlier checkpoint counts)

The 20-file runtime boundary, normalized from CRLF/CR to LF and counted as UTF-8 bytes, is 5,986 lines / 403,435 bytes in the current worktree versus 5,562 / 389,353 at baseline `e672bc2`: +424 lines and +14,082 bytes (+7.6% lines, +3.6% bytes). The same boundary by group is orchestration 2,100 / 134,364 → 2,443 / 146,885 (+343 / +12,521), event controllers 1,613 / 110,220 → 1,704 / 113,449 (+91 / +3,229), and jobs 1,849 / 144,769 → 1,839 / 143,101 (-10 / -1,668). This replaces the earlier inconsistent checkpoint figures above; net source reduction has not been achieved.

Against `e672bc2`, 24 tracked paths changed and none were deleted; six additional files are untracked at audit time (progress report plus five fixtures). The source tree remains 362 files. Assets remain 368 files: the sole change is the additive `completeOnTimeout: false` property in `mission-objectives.json`; no asset/data values were deleted and the other 367 assets (including 167 binary assets) are unchanged. No configuration or generated build artifact changed in Git. These structural counts establish preservation of paths and data inventory, not semantic parity for every gameplay branch.


## Wanderer session ownership — 2026-12-03

Wanderer now starts and cancels its Mission Engine through the same shared session lifecycle as Delivery. Its temporary `pd-drowned` listener is owned by that session and removed on completion, failure or cancellation. The pedestrian knock listener remains separately controlled because its active window changes by gameplay phase. The Wanderer regression fixture asserts the drowning listener count for all three teardown paths as well as its existing multi-leg and payout behavior. Mission Engine and architecture gates passed after this change.

The 20-file normalized count after the Wanderer change is 5,981 lines / 403,224 bytes versus 5,562 / 389,353 at `e672bc2`, or +419 lines / +13,871 bytes. This is the latest count and supersedes the immediately preceding audit snapshot. The recent session migrations remove some controller-specific lifecycle wiring, but the net boundary remains larger and no module has been deleted.


After the Wanderer session change, the final build passed with 1,519 output files and app bundle 5,622.6 KB raw / 1,923.0 KB gzip. Browser smoke checks passed on the updated build in source and production modes (20 source JSON requests / zero production JSON requests) and the Chromium Olimpo/Pedalo streaming and race lifecycle. The final targeted Mission Engine, 14-trace Collection, night activity, vendor, Dump, Horns, HUD, architecture-gate suites and `git diff --check` all passed.

## Declarative mission objective profiles — 2026-12-03

Delivery, Wanderer and Penna now compose their objective arrays from four named profiles in `mission-objectives.json`; only run-specific coordinates, item IDs, labels and durations remain in controller code. `createMissionObjectives()` makes fresh objective objects for each run, validates profile names and rejects invalid override containers. The focused test checks objective IDs/types, dynamic overrides, immutable shared profile data and error handling. The migrated games pass `mission-engine.mjs`, `gameplay-data.mjs`, architecture gates, and Chromium gameplay in both source (20 JSON requests) and production (zero JSON requests).

The rebuilt production output contains 1,519 files; bundle is 5,623.1 KB raw / 1,923.2 KB gzip. The latest 20-file source boundary remains 5,984 lines / 403,232 bytes versus 5,562 / 389,353 at baseline: +422 lines / +13,879 bytes. The objective-profile move improves declaration and tuning ownership; it does not produce a net source reduction. No runtime files or assets were removed.

## Timed job ownership and update cost

Hit and Quiet now load their static objective declarations from the same catalog as Delivery, Wanderer and Penna. Their runtime count and destination overrides and their offer behavior are unchanged. Timed jobs take their current run from the session, eliminating the second mutable owner. The replacement regression test now checks the new run actually renders after the previous run is cancelled. Delivery's delayed pickup voice uses the original actor ID and resolves a safe position after cancellation. Delivery and Wanderer use the session's event arguments for drowning.

Session subscriptions use internal state notifications, avoiding transition snapshots for listener cleanup. Timed jobs reuse the position context. Once a start position is known, the engine reads coordinates only for objectives that evaluate distance. The short Node benchmark used the original engine and schema from e672bc2 and the current worktree with identical scripted job success traces. Twelve alternating pairs each simulated 16,000 jobs, with 60 steps and one payout and outcome per job. Two final batches gave paired medians of -1.4% and +5.5% for elapsed CPU-path time. The sign varied, so the benchmark does not establish a speedup or equivalent whole-game performance.

Food/Pub Collection now uses one timer limit field and omits unused pickup state. All 14 independent Collection traces pass. Horns and Dump already share route timing and outcome lifecycle. Their activities retain specific directional crossing, audio, pit physics and recovery logic. The dedicated tests pass.

The documented 20-file source boundary now has 5,990 lines / 403,355 LF-normalized UTF-8 bytes versus 5,562 / 389,353 at e672bc2 (+428 lines / +14,002 bytes). The objective catalog separately has 104 lines / 3,053 bytes versus 78 / 1,902. No runtime module was removed. The next verification group is Festino and Roadworks lifecycle parity before consolidating their existing spatial activation and teardown, including repeated transitions and owned scene resources. A larger reduction and complete gameplay and performance parity remain outstanding.

Verification for this checkpoint passed on the updated worktree. Mission Engine and the Hit/Quiet profile fixture, 14 Collection traces, Horns, Dump, mission HUD, night activities, vendors, gameplay data and architecture gates passed. Python reported 88 tests with one skip and the documented optional NumPy terrain fallbacks. Chromium gameplay smoke passed in source and production. Achievement and online UI smoke also passed, covering those interfaces without a two-player relay session. The build produced 1,519 files and an app bundle of 5,623.1 KB uncompressed / 1,923.3 KB gzip. Git verified the baseline bundle and that both original development commits are ancestors of local HEAD.

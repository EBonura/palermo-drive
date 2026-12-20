# Street interactions · 20 December 2026

[Play staging](https://stg.palermo-drive.it/) · bdc24a2c · Production unchanged

[City and inventory release checks](STREET-QA.md) · One return along the San Francesco side lane stopped short. Twenty more round trips passed.

**Phone test** · Choose Joystick in Guida e camera, nudge the stick, jump into a low wall and use Cafudda in a café. Staging players share a 12-minute day online. New offline games start at Palermo time.

**Multiplayer** · Nearby furniture landed within 3 cm on two local clients. Congested traffic still diverges after late joins. The shared day is on staging. Two clients agreed on the show schedule in a local relay test. Sound system delivery remains personal.

## What interacts with what

Staging means exercised in a browser on the published build. Local means exercised on the development machine. Prior means covered by a previous pass. Open rows include limits, missing interactions and tests still needed.

| System | Interaction | Status | What happens or what to test next |
| --- | --- | --- | --- |
| Controls | Touch → joystick | Staging | Select Opzioni → Guida e camera → Comandi touch → Joystick. Arrows remain the default. The choice survives reload. |
| Controls | Stick → player | Staging | Steer, walk forward or back and hold Curri to run. Pausing releases the stick. |
| Controls | Stick → vehicle | Staging | NippleJS handles the grip and pointer tracking. A centred grab starts neutral. Steer while accelerating or braking and try moving the thumb vertically. |
| Controls | Flight → brake | Staging | Freno takes the horn slot. H or B on Xbox and Circle on PlayStation slows forward motion even under throttle. |
| Controls | Flight → altitude | Staging | Scinni or LT descends. Acchiana or LB climbs. Hold the brake through landing without sounding the horn. |
| Controls | Landing → ground | Local | Road and rooftop landings keep descent from engaging reverse until release. Test the transitions on physical hardware. |
| Controls | Mission call → vehicle | Local | Accepting or declining the call stays separate from getting out. Check touch with an incoming multiplayer invite. |
| Controls | Fast travel → player | Prior | Walking stays on foot. Drivers arrive in their vehicle. Check borrowed vehicles after teleporting. |
| Street life | Horn → pedestrians | Staging | Nearby witnesses react. Look for gestures, shouting and sidesteps, with up to six witnesses per honk. |
| Street life | Horn → drivers | Local | A nearby driver can respond. Holding the horn sends one event. Check overlapping honks from two players. |
| Street life | Horn → café guests | Local | Standing guests can respond too. Check tightly packed terraces and doorways. |
| Street life | Player → pedestrian | Prior | Walkers yield. A slap can trigger a fall, recovery, a shout and a fight with the same character. |
| Street life | Pedestrian → pedestrian | Prior | Walkers separate and vary their pace. Compare both sides of a blocked narrow passage. |
| Street life | Traffic → pedestrian | Local | Walkers anticipate traffic and try to step clear. The forced bummularu crossing went from 4 overlapping frames in 18 to zero in both clock modes. |
| Street life | Player vehicle → crowd | Local | A knockdown counts directly toward the mission. A light nudge or slap does not. Check the original reported square. |
| Street life | Player → blocked driver | Prior | Blocking and slapping a car can prompt the driver to exit and challenge you. Check kerbs with no space to exit. |
| Street life | Theft → original driver | Staging | The same driver leaves the vehicle, shouts and pursues for up to seven seconds. |
| Street life | Driver → stopped thief | Staging | Wait for the knock. After about a second the driver can pull you out and start Sciarra if there is space and the game allows it. Drive away to escape. |
| Street life | Driver → remote thief | Open | Nearby clients receive the theft event. Compare the door, pursuit and fight transition on two phones. |
| Traffic | Moving car → parked car | Prior | Local clearance exists. Retest corners, vans, buses and long queues on both clients. |
| Traffic | Scheduled vendor → queue | Open | A moving shop can cross stopped traffic on Viale del Fante. Its timetable and the queue delay need to agree across clients. |
| Traffic | Late player → queue | Open | The nearest group shares corrections on spare state slots. Two local browsers passed 8 of 10 strict traffic samples in Resuttana and none of 20 late samples in the centre and at Krust. Check different arrival times on phones. |
| Traffic | Player → traffic impact | Prior | Check knockback on narrow streets and compare remote recovery. This is separate from avoiding a pedestrian. |
| Controls | Sauta → muretto | Staging | Walk into a low wall and jump. An approach up to 1.60 m gets a boost. Tall walls and posts still block. |
| Controls | Start → Palermo clock | Staging | Offline, a New York browser opened at Palermo time. Ura allows manual changes. |
| Krust | Approach the door → leave Via Dante | Staging | Radio Lamiera takes over and advances through the playlist. Your previous track resumes as you walk away. |
| Krust | Walk straight to WC → Va caca u scuru | Staging | Tap, press Enter or use A to restore full health for free. Step away to reset the prompt. |
| Krust | Walk through door → turn around | Staging | Lit street set and passing car. Street peers see you at the door. Service ends at 03:00 and you can still leave. |
| Krust | Slap a guest → wake up outside | Staging | Three patrons and Vicé retaliate. The fourth hit leads to a blackout. Escape cannot interrupt it. |
| Controls | Online → Tiempu | Staging | Time and speed stay locked even during a reconnect. Avutru opens the mode selector. Timed missions show a countdown. |
| Street life | Magione → shared night | Local | A two-client test of the staging changes aligned stage and crowd counts. Mission outcomes and song position remain personal. |
| Street life | Magione → stage | Staging | Walk up the ramp on the right or jump onto the deck. Walk down, jump off or wait for the set to disappear at dawn. |
| Street life | Singers → microphones | Staging | Four singers use hand anchors from their baked poses. Check grip, head nods and alternating gestures. |
| Street life | Wanderer → square | Staging | Look beside the Garraffello fountain for the labelled character filming on his phone. In a simulated drop-off he walked back to his spot and resumed filming in both outfits. |
| Street life | Garraffello → shops | Staging | The grill and market cart are on separate sides of the square. Walk up to each and check the selected counter. |
| Props | Cafudda → furniture | Staging | F moved a chair in Piazza Bologni. A separate contact slid a table. Players, pedestrians and vehicles still have priority. |
| Props | Cafudda → bins and cones | Staging | A large bin tipped, a litter bin flew and a roadwork cone launched. Solid architecture blocks props. |
| Props | Cafudda → structures | Open | Breakable edge handlers support contact. Market assemblies, roadwork boards and wall panels still have local effects. Audit decorative scenery without a collision shape. |
| Props | Walker → chair or table | Staging | Walking into the furniture moved a chair 83 cm and a table 82 cm. They can settle separately. |
| Props | Car → furniture | Local | A vehicle imparts a stronger shove. Verify a high speed impact beside a wall. |
| Props | Jump → furniture | Local | Clearing the top skips contact. Test landing in a dense group of chairs. |
| Props | Furniture → furniture | Local | A moving seat can nudge its neighbour. Settled pieces sleep. |
| Props | NPC → furniture | Open | Passive pedestrians do not initiate shoves. Test avoidance and agree on who owns an NPC shove before enabling it. |
| Props | Furniture → walls and kerbs | Open | Verify corners, narrow alleys and slopes. The existing displacement cap alone cannot prove clearance. |
| Props | Props → nearby peer | Local | Two nearby browsers exchanged final furniture positions in both directions. Check simultaneous pushes and packet loss. |
| Props | Props → distant or returning player | Open | Only recent nearby moves can catch up. No persistent citywide furniture state. |
| Props | Vehicle → destructible scenery | Prior | Existing breakable props have an impact path. Audit scenery baked into tiles separately. |
| Props | Camera → awning | Prior | Market cloth fades when blocking the camera. Visibility and collision are independent. |
| Multiplayer | Player → player | Open | Retest body contact, slap acceptance, co-op and PvP after switching from a vehicle. |
| Multiplayer | World → reconnect | Open | Compare independent clocks, suspended tabs, tile eviction and late arrivals on two real devices. |
| Aviation | Airport → helicopter | Parked | Helicopter and hangar work remains on hold. |

<details><summary>Implementation, ownership and limits</summary>

- Input routes [touch](../src/ui/mobile.js) and [controller](../src/ui/gamepad.js) into [vehicle physics](../src/player/vehicle.js). Test with [flight controls](../tools/tests/flight-controls.mjs) and [landing replay](../tools/tests/flight-brake.mjs).
- Street life owns [walker clearance](../src/streetlife/traffic-clearance.js) and [pedestrian reactions](../src/streetlife/pedestrians.js). Use [traffic crossings](../tools/tests/traffic-walkers.mjs) and [street contacts](../tools/tests/street-contact.mjs).
- Traffic owns the [displaced driver](../src/traffic/displaced-driver.js). Run [theft](../tools/tests/driver-theft.mjs) with CAUGHT=1. A catch requires the same car, a speed under 1.1 m/s, room to stand and no conflicting fight or blocking mission.
- Props owns [café motion](../src/props/cafe-motion.js). Each chair or table has a separate instanced slot and a bounded displacement of 7.8125 m per axis. Active pieces reuse the local collision grid.
- Multiplayer owns [street events](../src/online/street-events.js). Nearby traffic and impact messages share the existing send budget. Furniture uses offsets from stable starting positions within 55 m and retains up to 16 recent local moves for catch-up. No relay deployment. The [two-client test](../tools/online/cafe-scene.mjs) measured 2.31, 2.80 and 2.45 cm on arrival, then 2.25 cm after a return push. These are sample errors, not a guaranteed bound.

</details>

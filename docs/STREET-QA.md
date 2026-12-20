# Palermo Drive · Street playtest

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

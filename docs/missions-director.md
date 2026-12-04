# The mission director

Since 22 Nov 2026 the jobs reach the lapa as calls while it drives (`src/mission-director.js`, `src/call-card.js`). The encounters (pen sellers, races, rave, landfill, horns, pubs, the pedalò, the Tour della Morte of `src/job-tour.js`) stay at their places and never ring.

## How a call goes

1. After 40 s of free driving (15 s for the first call, 25 s after a job) the director draws a type from a shuffled deck, one card per type.
2. The type's `find(far)` returns an offer for where the lapa is now, or null. Null gives the turn to the next card.
3. The call card shows who, the line, where, and the pay. Q, a tap, or X on a pad answers. Ignoring it costs nothing.
4. An offer with a caller: the route leads to the slot, the caller stands on the kerb, stopping next to them starts the event. An `instant` offer starts at once.

## Adding a food hunt

For another location using an existing collectible, add a unique place to `FOOD_PLACES` in `assets/missions/event-places.json`, following the fields of Benny's entry. Add its ID to `HUNT_PLACES`. The item must exist in the same catalog's `ITEMS`. Run `node assets/missions/snap-places.mjs` to bake the road point and pickup tour, and review the generated changes. The dispatcher creates the slot and the Director can offer it. The Food controller supplies the timer, pickups, return trip, payment and completion record. Test the location through `?debug&event=food:<id>&auto`. Adding a place to the hunt list also affects its availability as a Tekkamancia pickup. Use the existing `additionalShops` list if the same shop should offer both activities.

## Adding a job type

List the job setup module in the lazy catalog in `src/missions.js`. For an instant, single-objective timed job, follow Hit or Quiet. Put the objective ID and type in `missionProfiles` in `assets/gameplay/mission-objectives.json`. Supply per-run values when creating its objectives. For example, Hit sets the count from the accepted offer:

```js
let controller;
controller = createInstantTimedJob(X, 'job-hit', {
  kind: 'hit', order: 3, slot, render, result,
  find() {
    const run = prepareRun();
    return run && { data: run, offer: { ped, col, pay: run.pay, who, line } };
  },
  start(slot, run) {
    const [objective] = createMissionObjectives('hit', [{ count: run.n }]);
    controller.start(run, { titleIt, titleEn, objective });
  },
});
```

`createInstantTimedJob(X, id, options)` composes the existing `createTimedJob` lifecycle with Director and `X.kinds` registration; `options` takes `kind`, stable `order`, `slot`, `find`, `start` and the timed controller options (`advance`, `render`, `result`, `afterResult`, `events`). `find()` returns `null` or `{ data, offer }`; the helper positions the shared slot, marks the offer instant, and scopes its prepared data to that offer so stale drops cannot clear a newer one. `start(slot, data)` receives the accepted prepared run. The controller returned by `createInstantTimedJob` retains the `createTimedJob` API. A direct start with no prepared offer still reaches the job's start callback, which can retain its test-link fallback behavior.

- The dispatcher calls `start(slot)` on acceptance and `update(dt)` on the active controller. Supply `tick(dt, idle)` only for ambient work. Use `stop()` for ending a run and `dispose()` for releasing controller-owned lifetime resources.
- Use `X.hud.set({ label, title, sub, time, frac, target })` for progress, `X.hud.result(title, rows, seconds)` for results and `X.hud.toast(text, sub)` for short lines. For a manually settled job, publish the payout once with `X.addFare(euro)` and the outcome with `X.endEvent(ok)`. Timed jobs already perform both operations.

- The leash: an event is failed when the lapa strays 520 m from `slot.x, slot.z`. A job that moves gives its slot `leash: () => ({ a: [x, z], b: [x, z], r })`.
- A job with a caller pushes a slot into `X.slots` shaped like the ones `mkSlot` makes in `src/missions.js` (`id, kind, sub, name, x, z, dx, dz, w, callers: [], coolUntil: 0, shoutT: 0, holdT: 0, kerb: null, marker: null`, plus `ped` for the look and `callLine` for what they shout), adds its kind to `JOBS` and a colour to `KIND_COLOR` (both from `src/event-calls.js`), and uses `X.director.place(kind, far)` and `X.director.face(slot)` in its `find`.
- Useful on `X`: `car, vehicle, pedestrians, traffic, scene, camera, game, params, groundAt, now, isNight, speed, say, driverPos, seatPos, seatFn, guide, aim, makeBeacon, addMarker, dropMarker, destBeacon, snapRoad, sideSpot, findSpot, walls2d, proj(lat, lon), T, lang, eur, hud, toast`.
- Test link: `?debug&call=<type>` rings that type three seconds into the drive; `window.__missions` holds the director and `X`.

## Rules

- Phones first: the hardest target is an old Mali-G72 Android. Build things when the lapa is near and remove them when it is far, one InstancedMesh for many alike, no allocation per frame, nothing that changes the picture when the job is not running.
- Text in the owner's Palermitan is never corrected. New Palermitan is a draft.
- Tests run muted through `tools/release/withbrowser.sh`.

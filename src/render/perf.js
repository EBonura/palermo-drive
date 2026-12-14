// Frame pacing and resolution. One look for everyone (the owner, 4 Nov 2026, again 10 Dec: "one single graphic setting for EVERYTHING"): the pixel ratio is
// fixed by applySettings (src/main.js) and nothing adapts. The automatic graphics that moved resolution, draw distance, shadows and crowd down a ladder
// on a slow device (?gfx=auto, never shown to players) was taken out on 10 Dec 2026 with the other test tiers.
//
// What is left: the refresh rate, measured from the raw animation frame deltas and snapped to a real display rate, and the 60 fps ceiling on displays
// above 60 Hz (a frame is drawn when it is due, so the average is 60 and a 90, 120 or 144 Hz phone saves battery and heat); the frame rate estimate
// and the coordinates box readout.
//
//   const perf = createPerf({ renderer });
//   perf.configure({ ratio });                            // from applySettings(): the pixel ratio
//   if (perf.frame(now)) return;                          // once per animation frame; true means "skip this one" (the 60 fps ceiling)
//   window.game.perf (with ?debug) / perf.stats()  perf.hud() -> text for src/diag/coords.js

const STEP = 0.125;                              // pixel ratio is quantised: fewer distinct buffer sizes
const FRAME60 = 1000 / 60;
const TICK120 = FRAME60 / 2;
const BLOCK120 = 12 * TICK120;
const RATES = [30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 180, 200, 240];
const snapRefresh = ms => { const hz = 1000 / ms; let best = hz, bd = 0.04; for (const r of RATES) { const d = Math.abs(hz - r) / r; if (d < bd) { bd = d; best = r; } } return 1000 / best; };

export function createPerf({ renderer }) {
  let blockSum = 0, phase = 0, steady120 = false, pulse = 0, block1, block2, block3;
  let R = 0, earlier, prior, rawLast, rawStart, rawCount = 0;
  let recoverUntil = 0, fastUntil = 0, lastExec = 0, due = 0, applied = 0, meanGap = FRAME60;
  const ratioNow = () => renderer.getPixelRatio();
  function setRatio(r) {
    const v = Math.max(0.25, Math.round(r / STEP) * STEP);
    if (Math.abs(v - applied) < 1e-3) return;
    applied = v; renderer.setPixelRatio(v);
  }
  return {
    configure({ ratio }) { setRatio(ratio); },
    frame(now) {
      // Measure consecutive callbacks, including skipped ones. A late tick
      // usually has a short neighbour. Picking only short intervals could
      // misclassify a jittery 60 Hz stream as 75 Hz for the whole session.
      // Twelve intervals span whole cadence cycles at 60, 90 and 120 Hz.
      if (rawLast === undefined || now < rawLast || now - rawLast >= 60) {
        rawStart = now; blockSum = 0;
        rawCount = 0;
        steady120 = false;
        block1 = block2 = block3 = undefined;
        recoverUntil = fastUntil = 0; earlier = prior = undefined;
        due = pulse = 0;
      } else if (++rawCount === 12) {
        // The centre of the last 12 samples is 5.5 ticks behind the
        // latest one. Average out rounding before choosing odd/even ticks.
        phase = (blockSum + now) / 12 + 5.5 * TICK120;
        // Require both 48 and 12 intervals near 120 Hz. The long window
        // rejects nearby rates, the short one catches refresh changes.
        // Allow one callback of jitter across the two endpoints.
        steady120 = block3 !== undefined && Math.abs(now - block3 - 4 * BLOCK120) <= 9
          && Math.abs(now - rawStart - BLOCK120) <= 9;
        block3 = block2; block2 = block1; block1 = rawStart;
        R = snapRefresh((now - rawStart) / rawCount);
        rawStart = now; blockSum = 0;
        rawCount = 0;
        if (R >= FRAME60 * 0.92) pulse = 0;
      } else blockSum += now;
      const measuredFast = R > 0 && R < FRAME60 * 0.92;
      // WebKit can deliver several catch-up callbacks after one late
      // refresh. Keep drawing through recovery on a 60 Hz display.
      const interval = now - rawLast;
      if (!measuredFast && interval >= FRAME60 * 1.5 && interval < 60) recoverUntil = now + 4 * FRAME60;
      const recovering = now < recoverUntil;
      const pair = now - prior, triple = now - earlier;
      earlier = prior;
      prior = rawLast;
      rawLast = now;
      // A single short interval can follow a late 60 Hz callback.
      // Use two or three intervals to react before the 12-tick estimate.
      const fast = !recovering && (pair < 20 || triple < 36);
      if (fast) fastUntil = now + 1500;
      const backAt60 = triple > 48 && pair > 31;
      const r = backAt60 || recovering ? FRAME60 : measuredFast ? R : (fast ? TICK120 : FRAME60);
      if (r < FRAME60 * 0.92) {   // the 60 fps ceiling: on a display above 60 Hz a frame is drawn when it is due, so the average is 60 and the battery and heat of a 90, 120 or 144 Hz phone are spared
        if (steady120) {
          // Estimate refresh times only for the skip decision. A noisy
          // timestamp shouldn't swap the odd/even frames we draw.
          if (!pulse) {
            pulse = Math.abs(phase - now) > 5 ? now : phase;
            due = pulse - lastExec < TICK120 * 1.5 ? pulse + TICK120 : pulse;
          } else {
            // Count a missed callback after 1.65 ticks. Follow slow drift
            // by folding in only 8% of each timestamp's error.
            const slots = Math.max(1, Math.floor((now - pulse) / TICK120 + 0.35));
            const expected = pulse + slots * TICK120;
            pulse = slots > 6 ? now : expected + (now - expected) * 0.08;
          }
          if (pulse < due - TICK120 * 0.45) return true;
          if (pulse - due > TICK120 * 0.65) due = pulse;
        } else {
          // Forget missed refreshes while preserving fractional cadence at 90 Hz etc.
          pulse = 0;
          if (!due || now - due >= r * 0.98) due = now;
          if (now < due - r * 0.42) return true;
        }
        due += FRAME60;
      } else {
        // Keep the deadline through refresh changes. Only suppress a
        // very early tick if we recently saw a faster display cadence.
        const drift = now - due;
        if (!recovering && now < fastUntil && due && drift < -6.5 && now - lastExec < 10) return true;
        due = (due && Math.abs(drift) < 8 ? due + drift * 0.1 : now) + FRAME60;
      }
      // Average durations before converting to fps. Averaging reciprocal
      // durations overstates throughput when fast and slow frames alternate.
      const e = lastExec ? now - lastExec : 0;
      lastExec = now;
      if (e > 0 && e < 250) meanGap += (e - meanGap) * 0.05;
      return false;
    },
    // text for the coordinates box (src/diag/coords.js)
    hud() { const px = renderer.domElement; return `fps ${(1000 / meanGap).toFixed(0)}\nres ${ratioNow().toFixed(2)} ${px.width}x${px.height}`; },
    stats: () => ({ ratio: applied, refreshMs: R }),
  };
}

// ?framecheck: local only. Count intervals between completed game draws,
// without GPU fences or collecting the full diagnostic recording.
// ?framecheck=trip keeps the worst gap, time spent in that frame's
// game loop, and in-game coordinates across the uninterrupted drive.
export function frameCheck(trip = false) {
  const out = document.createElement('div');
  out.id = 'framecheck';
  out.style.cssText = 'position:fixed;top:calc(env(safe-area-inset-top,0px) + 5px);left:50%;transform:translateX(-50%);z-index:2147483000;pointer-events:none;white-space:pre;text-align:center;padding:4px 8px;border-radius:6px;background:#071822de;color:white;font:600 11px/1.2 monospace';
  document.body.appendChild(out);
  let last, count = 0, elapsed = 0, worst = 0, slow = 0;
  let total, draws, peak, peakWork, peakX, peakZ, stalls;
  // Compare overlapping windows of three completed readout intervals.
  // Keep the position at the end of the middle interval for each low.
  const recent = [];
  let low, lowX, lowZ, lowLoop, lowHeight, work;
  function reset() {
    recent.length = 0;
    low = Infinity;
    work = 0;
    total = draws = peak = peakWork = peakX = peakZ = stalls = 0;
    last = undefined;
    count = elapsed = worst = slow = 0;
    out.textContent = '';
    out.hidden = true;
  }
  document.addEventListener('visibilitychange', reset);
  reset();
  return (active, began, car) => {
    if (!active || document.hidden) { if (last !== undefined) reset(); return; }
    const now = performance.now(), gap = now - last;
    last = now;
    if (!(gap > 0)) return;
    count++;
    elapsed += gap;
    worst = Math.max(worst, gap);
    if (gap > 25) slow++;
    if (trip) {
      work += now - began;
      draws++;
      total += gap;
      if (gap > 25) stalls++;
      if (gap > peak) {
        peak = gap;
        peakWork = now - began;
        peakX = Math.round(car.x);
        peakZ = Math.round(car.z);
      }
    }
    if (elapsed >= 1000) {
      out.textContent = `${(1000 * count / elapsed).toFixed(1)} FPS · max ${Math.round(worst)} ms · >25 ms ×${slow}`;
      if (trip) out.textContent += `\n${Math.floor(total / 1000)}s · ${(1000 * draws / total).toFixed(1)} FPS · >25 ×${stalls}\nmax ${Math.round(peak)} ms · loop ${Math.round(peakWork)} ms · (${peakX},${peakZ})`;
      if (trip) {
        recent.push({ count, elapsed, work, x: car.x, z: car.z, height: car.flying ? car.agl : 0 });
        work = 0;
        if (recent.length === 3) {
          const [a, b, c] = recent;
          const fps = 1000 * (a.count + b.count + c.count) / (a.elapsed + b.elapsed + c.elapsed);
          if (fps < low) {
            low = fps;
            lowLoop = (a.work + b.work + c.work) / (a.count + b.count + c.count);
            lowHeight = Math.round(b.height);
            lowX = Math.round(b.x);
            lowZ = Math.round(b.z);
          }
          out.textContent += `\n3s low ${low.toFixed(1)} FPS · (${lowX},${lowZ})\nloop ${lowLoop.toFixed(1)} ms · ${lowHeight} m AGL`;
          recent.shift();
        }
      }
      out.hidden = false;
      count = elapsed = worst = slow = 0;
    }
  };
}

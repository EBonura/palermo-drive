import assert from 'node:assert/strict';
import { createPerf } from '../../src/render/perf.js';

function simulate(hz, missed = 0) {
  const perf = createPerf({ renderer: {} });
  const draw = tick => !perf.frame(tick * 1000 / hz);
  for (let i = 1; i <= 3 * hz; i++) draw(i);
  const frames = [];
  for (let i = 3 * hz + 1; i <= 8 * hz; i++) {
    if (frames.length === 1 && i <= frames[0] + missed) continue;
    if (draw(i)) frames.push(i);
  }
  return frames;
}
for (const hz of [30, 60, 72, 75, 90, 100, 120, 144, 165, 180, 200, 240]) {
  assert.ok(Math.abs(simulate(hz).length - 5 * Math.min(60, hz)) <= 1, 'steady cadence at ' + hz);
}
for (const missed of [2, 3, 5, 9, 20]) {
  const frames = simulate(120, missed);
  assert.equal(frames[1] - frames[0], missed + 1);
  for (let i = 2; i < frames.length; i++) assert.equal(frames[i] - frames[i-1], 2, 'burst after ' + missed + ' skipped refreshes');
}
for (const jitter of [0, 2, 4, 6]) {
  const perf = createPerf({ renderer: {} });
  let now = 0;
  for (const hz of [60, 120, 60]) {
    let accepted = 0;
    for (let i = 0; i < 24 + hz * 5; i++) {
      now += 1000 / hz;
      const tick = Math.round(now) + (hz === 60 && i % 2 ? jitter : 0);
      if (!perf.frame(tick) && i >= 24) accepted++;
    }
    assert.ok(Math.abs(accepted - 300) <= 1, hz + ' Hz with ' + jitter + ' ms jitter drew ' + accepted);
  }
}
// Quantised callbacks can fall on either side of a deadline. Check the
// spacing as well as throughput so a burst cannot hide a skipped frame.
for (const jitter of [2, 3, 4]) {
  let draws = 0, uneven = 0;
  for (let run = 1; run <= 20; run++) {
    const perf = createPerf({ renderer: {} });
    let seed = run * 123456, previous;
    for (let i = 0; i < 31 * 120; i++) {
      seed = seed * 16807 % 2147483647;
      const offset = (2 * seed / 2147483647 - 1) * jitter;
      if (perf.frame(Math.round(i * 1000 / 120 + offset)) || i < 120) continue;
      if (previous !== undefined && i - previous !== 2) uneven++;
      previous = i;
      draws++;
    }
  }
  const fps = draws / (20 * 30);
  assert.ok(Math.abs(fps - 60) < (jitter === 4 ? 0.2 : 0.05), jitter + ' ms jitter drew ' + fps + ' fps');
  assert.ok(uneven < draws * 0.01, uneven + ' uneven intervals at ' + jitter + ' ms jitter');
}


const noisy = createPerf({ renderer: { domElement: {}, getPixelRatio: () => 2 } });
let now = 1;
for (let i = 0; i < 600; i++) {
  now += i % 2 ? 24 : 10;
  assert.equal(noisy.frame(now), false);
}
const rate = Number(noisy.hud().match(/fps (\d+)/)[1]);
assert.ok(Math.abs(rate - 1000 / 17) < 1, 'alternating intervals displayed ' + rate);

// Short changes can alias with the refresh estimator's 12-tick window.
// Check physical intervals, including the boundaries between rates.
for (const length of [6, 12, 24, 48]) {
  const perf = createPerf({ renderer: {} });
  let tick = 0, previous;
  for (let cycle = 0; cycle < 60; cycle++) {
    for (const step of [2, 1]) {
      for (let i = 0; i < length; i++) {
        tick += step;
        if (perf.frame(Math.round(tick * 1000 / 120)) || cycle < 2) continue;
        if (previous !== undefined) assert.equal(tick - previous, 2, 'switch every ' + length + ' ticks');
        previous = tick;
      }
    }
  }
  assert.equal(previous, tick);
}
for (const jitter of [2, 4, 6]) {
  const perf = createPerf({ renderer: {} });
  let seed = 132;
  for (let i = 0; i < 3600; i++) {
    seed = seed * 16807 % 2147483647;
    const offset = (2 * seed / 2147483647 - 1) * jitter;
    assert.equal(perf.frame(Math.round(i * 1000 / 60 + offset)), false, 'skipped 60 Hz callback');
  }
}
// Recorded 60 Hz WebKit catch-up bursts on Ballaro and Foro Italico.
// Vary the alignment of the 12-callback refresh estimator.
for (const gaps of [[36, 11, 7, 12, 16, 17], [32, 13, 9, 12, 17, 18], [33, 18, 11, 10, 13, 16]]) {
  for (let phase = 0; phase < 12; phase++) {
    const perf = createPerf({ renderer: {} });
    let t = 0;
    for (let j = 0; j < 24 + phase; j++) perf.frame(t = Math.round(j * 1000 / 60));
    for (const gap of gaps) assert.equal(perf.frame(t += gap), false, 'skipped recovery at ' + t);
  }
}
console.log('Passed steady refresh, jitter, refresh changes and post-stall frame pacing checks.');

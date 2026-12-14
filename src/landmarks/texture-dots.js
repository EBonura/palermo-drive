import { rng } from '../core/core.js';
import { sliceOver } from '../core/slice.js';

// Preserve the random sequence and draw order across frame boundaries.
export function noiseDots(g, w, h, n, r, seed, cols) {
  noiseSteps(g, w, h, n, r, seed, cols, false).next();
}
export function* noiseSteps(g, w, h, n, r, seed, cols, sliced = true) {
  const random = rng(seed);
  for (let i = 0; i < n; i++) {
    if (sliced && !(i & 127) && sliceOver()) yield;
    g.fillStyle = cols[i % cols.length];
    const s = r * (0.4 + random());
    g.fillRect(random() * w, random() * h, s, s);
  }
}

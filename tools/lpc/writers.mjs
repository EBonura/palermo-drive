// Newbookclub's seated sprites. Author in LPC's 64-unit frame, before the
// regular atlas crop. One back view and two writing beats for front and side.
// Opposite profile is mirrored by the existing pedestrian shader.
import { ramp } from './lib.mjs';
import { stackOf } from './cast.mjs';
import { personFrames } from './frames.mjs';
import { VARIANTS } from '../../assets/peds/sprites.js';

const writers = ['nightgirl2', 'nightboy', 'metal_f', 'metal_bald', 'nightgirl3', 'metal_long', 'nightgirl', 'metal_vest'];
export const writerCells = writers.length * 5;

function write(base, skin, side, beat, cover) {
  const f = base.slice();
  const dark = [33, 24, 34], white = [255, 248, 222], paper = [219, 205, 182], ink = [74, 86, 105];
  function rect(x, y, w, h, colour) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      const n = (64 * j + i) * 4;
      f[n] = colour[0]; f[n + 1] = colour[1]; f[n + 2] = colour[2]; f[n + 3] = 255;
    }
  }
  // Knees support a folded notebook. Keep enough of its cover visible
  // below the paper that it reads against a white shirt.
  const x = side ? 15 : 24, w = side ? 11 : 17;
  rect(x, 49, w, 8, dark);
  rect(x + 1, 50, w - 2, 6, cover);
  rect(x + 1, 50, w - 2, 4, white);
  rect(x + 1, 54, w - 2, 1, paper);
  if (!side) rect(x + 8, 50, 1, 5, paper);
  for (let i = 0; i < (side ? 1 : 2); i++) {
    rect(x + 2 + 8 * i, 51, 5, 1, ink);
    rect(x + 2 + 8 * i, 53, 3, 1, ink);
  }
  // The pen tip and fingers move together. The sleeve already supplies
  // the elbow in front view. The foreshortened far arm reaches past the knee.
  const tx = (side ? 19 : 31) + beat * 2, ty = 52 - beat;
  const start = side ? 25 : 23;
  rect(Math.min(start, tx - 3), 46, Math.abs(start - (tx - 3)) + 4, 4, dark);
  rect(Math.min(start, tx - 3) + 1, 47, Math.abs(start - (tx - 3)) + 2, 2, skin[3]);
  for (let j = 0; j < 10; j++) {
    const px = tx - Math.floor(j * .5);
    rect(px - 1, ty - j, 3, 1, dark);
    if (j) rect(px, ty - j, 1, 1, j === 9 ? [243, 87, 58] : [250, 184, 54]);
  }
  rect(tx - 4, ty - 5, 5, 4, dark);
  rect(tx - 3, ty - 5, 3, 3, skin[3]); rect(tx - 3, ty - 5, 2, 1, skin[4]);
  return f;
}

export async function paintWriters(index, pixels, next, cx, cy) {
  const [w, h] = index.cell, [width, height] = index.atlas;
  if ((next + writerCells) * w * h > width * height) throw Error('No room for writer poses');
  if (index.entries.some(e => Object.values(e.cells).some(n => n >= next && n < next + writerCells))) {
    throw Error('Writer poses overlap existing cast');
  }
  index.writers = {};
  for (const [i, id] of writers.entries()) {
    const e = VARIANTS.findIndex(v => v.id === id);
    const body = stackOf({ ...VARIANTS[e], drink: null }, e);
    const { frames } = await personFrames(body, { sit: true });
    const skin = ramp('body', body.skinName);
    const poses = index.writers[id] = [], cover = i % 2 ? [187, 66, 42] : [11, 109, 129];
    for (const dir of ['front', 'back', 'left']) {
      const frame = frames[dir + 6];
      for (let beat = 0; beat < (dir === 'back' ? 1 : 2); beat++) {
        const f = dir === 'back' ? frame : write(frame, skin, dir === 'left', beat, cover);
        const n = next++, x0 = n % index.cols * w, y0 = Math.floor(n / index.cols) * h;
        poses.push(n);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const j = ((cy + y) * 64 + cx + x) * 4, k = ((y0 + y) * width + x0 + x) * 4;
          if (f[j + 3]) pixels.set(f.subarray(j, j + 4), k);
          else pixels.set([22, 16, 26, 0], k);
        }
      }
    }
  }
}

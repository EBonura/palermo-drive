// A 3 m square of park grass. Build on periodic lattices and wrap every
// blade, so mowing and dry areas can cross either side of the repeat.
// References: Giardino Inglese and the sun-exposed paths at La Favorita.
import { rng } from '../core/rng.js';

export function paintLawn(g, size) {
  const rnd = rng(7468), img = g.createImageData(size, size);
  // Interpolate two scales of turf cover before adding fine straw.
  for (const cells of [5, 19]) {
    const grid = Float32Array.from({ length: cells * cells }, rnd);
    for (let y = 0; y < size; y++) {
      const fy = y * cells / size, v = fy | 0, t = fy - v;
      const a = v * cells, b = ((v + 1) % cells) * cells;
      for (let x = 0; x < size; x++) {
        const fx = x * cells / size, u = fx | 0, s = fx - u, next = (u + 1) % cells;
        const k = (y * size + x) * 4;
        const lo = grid[a + u] * (1 - s) + grid[a + next] * s;
        const hi = grid[b + u] * (1 - s) + grid[b + next] * s;
        const f = lo * (1 - t) + hi * t;
        if (cells === 5) img.data[k] = f * 100;
        else {
          const cover = img.data[k] * .006 + .4 * f;
          const light = (rnd() + rnd() - 1) * 36;
          img.data[k] = 64 + 78 * cover + light;
          img.data[k + 1] = 82 + 47 * cover + light;
          img.data[k + 2] = 39 + 32 * cover + light * .7;
          img.data[k + 3] = 255;
        }
      }
    }
  }
  g.putImageData(img, 0, 0);
  // Batch by colour instead of changing the fill for every speck.
  for (const colour of ['#39382588', '#454f2aac', '#9b955fbb', '#caba79aa']) {
    g.strokeStyle = colour;
    for (let batch = 0; batch < 8; batch++) {
      g.beginPath();
      for (let i = 0; i < 72; i++) {
        const x = rnd() * size, y = rnd() * size;
        const dx = (rnd() - .45) * 6, dy = (rnd() - .6) * 7;
        g.moveTo(x, y); g.lineTo(x + dx, y + dy);
        const u = x < 5 ? size : x > size - 5 ? -size : 0;
        const v = y < 5 ? size : y > size - 5 ? -size : 0;
        if (u) { g.moveTo(x + u, y); g.lineTo(x + dx + u, y + dy); }
        if (v) { g.moveTo(x, y + v); g.lineTo(x + dx, y + dy + v); }
        if (u && v) { g.moveTo(x + u, y + v); g.lineTo(x + dx + u, y + dy + v); }
      }
      g.stroke();
    }
  }
}

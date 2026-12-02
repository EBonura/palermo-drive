// Builds the stadium crowd's pictures (src/stadium-crowd.js): assets/peds/lpc/tifosi.png + tifosi.json (its layout). One cell per fan of the cast (the tifosi in rosanero, and the two friends in their rosanero
// outfit) and pose, seen from the front (the stands face the pitch): pose 0 standing, pose 1 both arms up with a pink and black scarf stretched between the hands.
// node tools/lpc/tifosi.mjs   (the layers of tools/lpc/layers are enough)
import fs from 'fs'; import path from 'path'; import { sharp, ROOT } from './lib.mjs';
import { stackOf } from './cast.mjs'; import { personFrames } from './frames.mjs';
const { VARIANTS } = await import(path.join(ROOT, 'assets/peds/sprites.js'));
const OUT = process.argv[2] || path.join(ROOT, 'assets/peds/lpc');
const fans = VARIANTS.map((v, i) => [v, i]).filter(([v]) => /^(tifo|amico\d_rosanero)/.test(v.id)), cells = [];
for (const [sp, i] of fans) {
  const P = stackOf(sp, i), a = await personFrames(P, {}), b = await personFrames({ ...P, extras: [...P.extras, ['cheer']] }, {});
  cells.push(a.frames.front0, b.frames.front0);
}
let x0 = 64, y0 = 64, x1 = 0, y1 = 0;
for (const f of cells) for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (f[(y * 64 + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
const CW = x1 - x0 + 3, CH = 62 - (y0 - 1), CX0 = x0 - 1, CY0 = y0 - 1, COLS = 8, rows = Math.ceil(cells.length / COLS), W = COLS * CW, H = rows * CH, atlas = Buffer.alloc(W * H * 4);
cells.forEach((f, n) => { const cx = (n % COLS) * CW, cy = Math.floor(n / COLS) * CH; for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) { const sx = CX0 + x, sy = CY0 + y; if (sx > 63 || sy > 63) continue; const i = (sy * 64 + sx) * 4, o = ((cy + y) * W + cx + x) * 4; if (f[i + 3]) { atlas[o] = f[i]; atlas[o + 1] = f[i + 1]; atlas[o + 2] = f[i + 2]; atlas[o + 3] = 255; } } });
await sharp(atlas, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(OUT, 'tifosi.png'));
const metrics = { cell: [CW, CH], cols: COLS, rows, fans: fans.length, px: 0.0348, ground: 2 };
fs.writeFileSync(path.join(OUT, 'tifosi.json'), JSON.stringify(metrics) + '\n');
console.log('tifosi atlas', W, 'x', H, 'cell', CW, 'x', CH, fans.length, 'fans,', cells.length, 'cells');

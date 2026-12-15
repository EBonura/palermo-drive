// Run node tools/lpc/portraits.mjs to refresh just the call portraits from
// the shipped atlas. Also called by build.mjs and append.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FACE_PX, FACE_TOP, FACE_WIDTH, FACE_COLS } from '../../assets/peds/lpc/portraits.js';
import { sharp, ROOT } from './lib.mjs';

export async function writePortraits(dir, index, rgba) {
  const width = FACE_COLS * FACE_WIDTH, height = Math.ceil(index.entries.length / FACE_COLS) * FACE_PX;
  const out = Buffer.alloc(width * height * 4);
  const [cw, ch] = index.cell, stride = index.atlas[0];
  index.entries.forEach(({ cells }, i) => {
    const n = cells[0];
    if (n == null) return; // partial builds (ONLY) skip the other entries
    const sx = n % index.cols * cw + Math.floor((cw - FACE_WIDTH) / 2);
    const sy = Math.floor(n / index.cols) * ch + FACE_TOP;
    const dx = i % FACE_COLS * FACE_WIDTH, dy = Math.floor(i / FACE_COLS) * FACE_PX;
    for (let y = 0; y < FACE_PX; y++) {
      const from = ((sy + y) * stride + sx) * 4;
      rgba.copy(out, ((dy + y) * width + dx) * 4, from, from + FACE_WIDTH * 4);
    }
  });
  await sharp(out, { raw: { width, height, channels: 4 } }).webp({ lossless: true }).toFile(path.join(dir, 'portraits.webp'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] || path.join(ROOT, 'assets/peds/lpc');
  const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json')));
  await writePortraits(dir, index, await sharp(path.join(dir, 'atlas.png')).raw().toBuffer());
}

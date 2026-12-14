// node tools/tests/pedestrian-rebuild.mjs
// Compare cast positions and writer art in a scratch directory. The shipped
// couple2, swim_w and swim_w2 frames already differ from the full generator.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { sharp, ROOT } from '../lpc/lib.mjs';

const out = mkdtempSync(path.join(tmpdir(), 'pd-peds-'));
const src = path.join(ROOT, 'assets/peds/lpc');
const json = (dir, name) => JSON.parse(readFileSync(path.join(dir, name)));
const run = (script, env = {}) => execFileSync(process.execPath, ['--no-experimental-fetch', path.join(ROOT, 'tools/lpc', script), out], {
  env: { ...process.env, LPC_CLONE: '', ONLY: '', ...env }
});
try {
  run('build.mjs');
  const shipped = json(src, 'index.json'), fresh = json(out, 'index.json');
  for (const key of ['cell', 'cols', 'ground', 'atlas', 'entries', 'writers']) assert.deepEqual(fresh[key], shipped[key], key);
  assert.deepEqual(json(out, 'CREDITS.json'), json(src, 'CREDITS.json'));
  const [w, h] = shipped.cell;
  const [a, b] = await Promise.all([src, out].map(dir => sharp(path.join(dir, 'atlas.png')).raw().toBuffer()));
  for (const n of Object.values(fresh.writers).flat()) {
    const x = n % fresh.cols * w, y = Math.floor(n / fresh.cols) * h;
    for (let j = y; j < y + h; j++) {
      const offset = (j * fresh.atlas[0] + x) * 4;
      assert.ok(a.subarray(offset, offset + w * 4).equals(b.subarray(offset, offset + w * 4)), 'writer cell ' + n);
    }
  }
  run('update-writers.mjs');
  run('append.mjs', { ONLY: 'nightboy', REDO: '1' });
  const refreshed = await sharp(path.join(out, 'atlas.png')).raw().toBuffer();
  assert.ok(b.equals(refreshed), 'append or writer refresh moved pixels');
  console.log('Offline pedestrian rebuild preserved all IDs, writer cells and credits');
} finally { rmSync(out, { recursive: true, force: true }); }

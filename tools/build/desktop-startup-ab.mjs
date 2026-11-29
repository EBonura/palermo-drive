// Alternating, fresh-Chrome startup A/B using the shared measure harness.
// Example:
// node tools/build/desktop-startup-ab.mjs --a dist --b dist-candidate --query-a "debug&fixres" --query-b "debug&fixres&loaddraw=1000" --out-dir %TEMP%/opencode/startup-ab-01
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const MEASURE = path.join(ROOT, 'tools/build/measure.mjs');
const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const aRoot = path.resolve(ROOT, arg('a', 'dist'));
const bRoot = path.resolve(ROOT, arg('b', 'dist'));
const aQuery = arg('query-a', 'debug&fixres');
const bQuery = arg('query-b', 'debug&fixres');
const pairs = Number(arg('pairs', '5'));
const outArg = arg('out-dir', '');
assert(fs.existsSync(path.join(aRoot, 'index.html')), `Missing A build: ${aRoot}`);
assert(fs.existsSync(path.join(bRoot, 'index.html')), `Missing B build: ${bRoot}`);
assert(Number.isInteger(pairs) && pairs >= 1 && pairs <= 10, '--pairs must be an integer from 1 to 10');
assert(outArg, '--out-dir must name a new output directory');
const outDir = path.resolve(outArg);
assert(fs.existsSync(path.dirname(outDir)), 'Output parent directory must already exist');
assert(!fs.existsSync(outDir), `Refusing to overwrite output directory: ${outDir}`);
fs.mkdirSync(outDir);

const runs = { A: [], B: [] };
for (let pair = 1; pair <= pairs; pair++) {
  const order = pair % 2 ? ['A', 'B'] : ['B', 'A'];
  for (const arm of order) {
    const root = arm === 'A' ? aRoot : bRoot;
    const query = arm === 'A' ? aQuery : bQuery;
    const label = `desktop-startup-ab-${String(pair).padStart(2, '0')}-${arm}`;
    const out = path.join(outDir, `${label}.json`);
    const result = spawnSync(process.execPath, [
      MEASURE, '--root', root, '--profile', 'desktop', '--net', 'none', '--cpu', '1',
      '--query', query, '--settle', '0', '--startup-only', '--label', label, '--out', out,
    ], { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, `${label} failed:\n${result.stderr || result.stdout}`);
    const report = JSON.parse(fs.readFileSync(out, 'utf8'));
    assert(Number.isFinite(report.timing?.readyWallMs), `${label} did not record readyWallMs`);
    assert.equal(report.errors?.length || 0, 0, `${label} had browser errors: ${report.errors?.join('; ')}`);
    assert.equal(report.notFound?.length || 0, 0, `${label} had missing assets: ${report.notFound?.join(', ')}`);
    const sample = {
      label, readyWallMs: report.timing.readyWallMs,
      loadingRemovedMs: report.timing.navigation.loadingRemoved,
      firstDrawAfterLoadingMs: report.timing.navigation.firstWebGLDrawCommandAfterLoading,
      errors: report.errors || [],
    };
    runs[arm].push(sample);
    console.log(`${label}: ${sample.readyWallMs} ms ready, loading removed ${sample.loadingRemovedMs} ms`);
  }
}

const median = values => {
  const sorted = [...values].sort((x, y) => x - y);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const paired = Array.from({ length: pairs }, (_, i) => runs.B[i].readyWallMs - runs.A[i].readyWallMs);
const pairedPercent = Array.from({ length: pairs }, (_, i) => 100 * paired[i] / runs.A[i].readyWallMs);
const medianA = median(runs.A.map(x => x.readyWallMs)), medianB = median(runs.B.map(x => x.readyWallMs));
const summary = {
  format: 'pdpe-desktop-startup-ab-v1',
  generatedAt: new Date().toISOString(),
  metric: 'measure.mjs timing.readyWallMs; loading-cover removal proxy, not presented/playable frame',
  environment: runs.A[0] && JSON.parse(fs.readFileSync(path.join(outDir, `${runs.A[0].label}.json`), 'utf8')).environment,
  setup: { aRoot, bRoot, aQuery, bQuery, profile: 'desktop', cpu: 1, network: 'none', settleMs: 0, pairs, order: 'AB, BA alternating' },
  samples: runs,
  pairedDeltaBMinusA_ms: paired,
  medianReadyWallMs: { A: medianA, B: medianB },
  medianPairedDeltaBMinusA_ms: median(paired),
  candidatePercentChange: +(100 * (medianB - medianA) / medianA).toFixed(2),
  medianPairedPercentChange: +median(pairedPercent).toFixed(2),
  caveats: ['Fresh Chrome process per arm; filesystem/GPU caches are not forcibly cleared.', 'Use identical build settings and the same source except for the candidate change.', 'A loading-removal proxy does not prove first presentation or playability; inspect first-draw and frame behavior separately.'],
};
fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ output: outDir, medianReadyWallMs: summary.medianReadyWallMs, pairedDeltaMs: summary.medianPairedDeltaBMinusA_ms, candidatePercentChange: summary.candidatePercentChange }, null, 2));

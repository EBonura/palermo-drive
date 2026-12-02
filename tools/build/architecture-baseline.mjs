// Run the existing game probes sequentially so the browser arms do not compete.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const [output, build = 'dist'] = process.argv.slice(2);
if (!output) throw new Error('Usage: node tools/build/architecture-baseline.mjs <output-directory> [build-directory]');
fs.mkdirSync(output, { recursive: true });
const query = 'p2p=off&time=12&weather=clear&gfx=high';
const cases = {
  dante: ['Via Dante', -638, -971.3, -1.289],
  liberta: ['Via della Libertà', -598.6, -1237.8, -2.665],
  sferracavallo: ['Sferracavallo', -6889.5, -10330.8, 2.4],
};
const places = path.join(output, 'places.json');
fs.writeFileSync(places, JSON.stringify(cases));
const results = [];
const metadata = {
  commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  build: JSON.parse(fs.readFileSync(path.join(build, 'version.json'), 'utf8')),
  node: process.version, query, results,
};
function run(name, script, args) {
  const command = [script, ...args, '--root', build];
  const fd = fs.openSync(path.join(output, name + '.log'), 'w');
  const result = spawnSync(process.execPath, command, { stdio: ['ignore', fd, fd], timeout: 900000 });
  fs.closeSync(fd);
  results.push({ name, command, exitCode: result.status, error: result.error?.message });
  fs.writeFileSync(path.join(output, 'runs.json'), JSON.stringify(metadata, null, 2));
  console.log(name, result.status);
}
const measure = (name, args) => run(name, 'tools/build/measure.mjs', [
  '--profile', 'desktop', '--net', 'none', '--vsync', '--settle', '2500',
  '--out', path.join(output, name + '.json'), ...args,
]);
const engine = (name, mode, args) => run(name, 'tools/build/enginebench.mjs', [
  mode, '--desktop', '--settle', '2500', '--q', query, ...args,
]);
for (let runNumber = 1; runNumber <= 3; runNumber++) {
  const cacheArms = runNumber % 2 ? ['cold', 'warm'] : ['warm', 'cold'];
  for (const arm of cacheArms) measure(`startup-${arm}-${runNumber}`, [
    '--startup-only', '--query', 'debug&fixres&play&' + query, ...(arm === 'warm' ? ['--warm-cache'] : []),
  ]);
  engine(`spots-${runNumber}`, 'eval', ['--places', places, '--spots', 'qc,ballaro,porto,dante,liberta,mondello,sferracavallo',
    '--file', 'tools/build/signage-sample.js']);
}
for (let runNumber = 1; runNumber <= 2; runNumber++) measure(`gameplay-${runNumber}`, [
  '--query', 'debug&fixres&play&' + query, '--gameplay-modes',
]);
for (const mode of ['off', 'light', 'light', 'off', 'off', 'light']) {
  const args = ['drive-solo', '--desktop', '--settle', '2500', '--runs', '1', '--seconds', '25',
    '--q', query + (mode === 'light' ? '&rec' : '')];
  run(`drive-${mode}-${results.length}`, 'tools/build/enginebench.mjs', args);
}
engine('drive-deep', 'drive-solo', ['--runs', '2', '--seconds', '25', '--cpu-profile']);
engine('streaming-long', 'drive-solo', ['--runs', '2', '--seconds', '150']);
for (let runNumber = 1; runNumber <= 2; runNumber++) run(`memory-${runNumber}`, 'tools/perf/memory.mjs',
  ['--snap', 'none', '--no-drive', '--starts', '6', '--json', path.join(output, `memory-${runNumber}.json`), '--q', query]);
if (results.some(result => result.exitCode !== 0)) process.exitCode = 1;

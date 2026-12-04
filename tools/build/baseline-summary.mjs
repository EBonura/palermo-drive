import fs from 'node:fs';
import path from 'node:path';

const [directory, ...flags] = process.argv.slice(2);
const reference = flags.find(flag => !flag.startsWith('--'));
const output = flags.find(flag => flag.startsWith('--out='))?.slice(6);
if (!directory) throw new Error('Usage: node tools/build/baseline-summary.mjs <run-directory> [reference-summary.json] [--out=summary.json]');
const read = file => fs.readFileSync(path.join(directory, file), 'utf8');
const manifest = JSON.parse(read('runs.json'));
const groups = {};
let environment;
const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
};
function sample(group, key, value) {
  if (!Number.isFinite(value)) return;
  ((groups[group] ??= {})[key] ??= []).push(value);
}
for (const run of manifest.results) {
  if (run.exitCode !== 0) continue;
  const name = run.name;
  if (/^(startup|gameplay)/.test(name)) {
    const report = JSON.parse(read(name + '.json'));
    if (name.startsWith('startup')) {
      const { os, cpu, chrome, device } = report.environment;
      environment ??= { os, cpu, chrome, viewport: device.viewport, dpr: device.devicePixelRatio, renderer: device.renderer };
      const group = name.replace(/-\d+$/, '');
      sample(group, 'readyWallMs', report.timing.readyWallMs);
      for (const key of ['firstWebGLDrawCommand', 'firstDrawCommandInPlayState', 'visibleTilesComplete', 'streamingStable2s']) {
        sample(group, key, report.timing.navigation[key]);
      }
      sample(group, 'startupWireBytes', report.wire.atReady.bytes);
    }
    for (const row of report.samples ?? []) for (const [key, value] of Object.entries(row)) sample(row.spot, key, value);
    continue;
  }
  if (name.startsWith('memory-')) {
    const report = JSON.parse(read(name + '.json'));
    for (const phase of report.phases) {
      for (const key of ['peak', 'heap', 'arrayBuffers']) sample('memory-' + phase.label, key, phase[key]);
    }
    continue;
  }
  if (/^(spots|drive|streaming)/.test(name)) {
    for (const line of read(name + '.log').split(/\r?\n/)) {
      const match = /^(\w+) (\{.*\})$/.exec(line);
      if (!match) continue;
      const data = JSON.parse(match[2]);
      const group = name.startsWith('spots') ? match[1] : name.replace(/-\d+$/, '');
      for (const key of ['fps', 'calls', 'triangles', 'geometries', 'textures', 'materials', 'jsHeapMiB',
        'longTasks', 'longestTaskMs', 'main', 'gapP50', 'gapP95', 'gapP99', 'renderP50', 'renderP95', 'over50']) sample(group, key, data[key]);
      for (const [index, percentile] of [50, 95, 99].entries()) sample(group, 'frameP' + percentile, data.frameMs?.[index]);
      const stream = data.streaming ?? data.tile;
      sample(group, 'tileFrameWorkMaximumMs', stream?.workMax);
      sample(group, 'tileFetchBytes', stream?.bytes);
      sample(group, 'tileFullEvents', data.tileEvents?.filter(event => event.kind === 'full').length);
      sample(group, 'tileDropEvents', data.tileEvents?.filter(event => event.kind === 'drop').length);
    }
  }
}
const metrics = Object.fromEntries(Object.entries(groups).map(([group, values]) => [group,
  Object.fromEntries(Object.entries(values).map(([key, samples]) => [key, {
    n: samples.length, median: median(samples), min: Math.min(...samples), max: Math.max(...samples),
  }]))]));
const comparisons = [];
if (reference) {
  const before = JSON.parse(fs.readFileSync(reference, 'utf8'));
  if (!environment || before.query !== manifest.query || before.node !== manifest.node ||
      JSON.stringify(before.environment) !== JSON.stringify(environment)) {
    throw new Error('Benchmark query, Node version or browser environment differs');
  }
  for (const [group, values] of Object.entries(metrics)) for (const [key, threshold] of Object.entries({
    gapP95: 0.03, frameP95: 0.03, readyWallMs: 0.03, jsHeapMiB: 0.05,
  })) {
    const a = before.metrics[group]?.[key], b = values[key];
    if (!a || !b || a.n < 2 || b.n < 2 || a.median <= 0) continue;
    const change = b.median / a.median - 1;
    comparisons.push({ group, key, change, investigate: change > threshold && b.min > a.max });
  }
}
const payload = JSON.stringify({ ...manifest, environment, metrics, comparisons }, null, 2) + '\n';
if (output) fs.writeFileSync(output, payload);
else process.stdout.write(payload);

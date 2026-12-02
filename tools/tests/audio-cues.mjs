import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { bed, setSfxSource, sfx } from '../../src/sfx.js';

const trace = [];
let nodeId = 0;
const context = {
  sampleRate: 50, currentTime: 0, state: 'running', destination: { id: 'output' },
  createGain: () => createNode('gain', ['gain']),
  createOscillator: () => createNode('oscillator', ['frequency']),
  createBiquadFilter: () => createNode('filter', ['frequency', 'Q']),
  createBufferSource: () => createNode('sample', ['playbackRate']),
  createStereoPanner: () => createNode('pan', ['pan']),
  createBuffer(channels, size, rate) {
    const data = new Float32Array(size);
    trace.push(['noise', channels, size, rate]);
    return { key: 'noise', duration: size / rate, getChannelData: () => data };
  },
  decodeAudioData(data, resolve) { resolve({ key: data, duration: 12 }); },
};

function createNode(type, params) {
  const id = ++nodeId;
  trace.push(['node', type, id]);
  const node = { id, connect: target => trace.push(['connect', id, target.id]),
    start: (...args) => trace.push(['start', id, ...args]), stop: (...args) => trace.push(['stop', id, ...args]),
    disconnect: () => trace.push(['disconnect', id]) };
  const logged = (target, key, label, normalize = value => value) => {
    let value;
    Object.defineProperty(target, key, {
      get: () => value,
      set: next => { value = next; trace.push([label, id, normalize(next)]); },
    });
  };
  for (const property of ['type', 'loop', 'loopStart', 'loopEnd']) logged(node, property, property);
  logged(node, 'buffer', 'buffer', buffer => buffer.key);
  for (const name of params) {
    const p = node[name] = {};
    for (const method of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues']) {
      p[method] = (...args) => trace.push([method, id, name, ...args]);
    }
    logged(p, 'value', name);
  }
  return node;
}

globalThis.fetch = async url => {
  const file = new URL(url).pathname.split('/').at(-1);
  trace.push(['fetch', file]);
  return { arrayBuffer: async () => file };
};
globalThis.__sfxTap = (name, level) => trace.push(['tap', name, level]);
let seed = 41, rolls = 0;
Math.random = () => {
  rolls++;
  seed = Math.imul(1664525, seed) + 1013904223 | 0;
  return (seed >>> 0) / 4294967296;
};
const radio = { context, sfxVolume: 0.83, duck: 0.35 };
setSfxSource(() => radio);
const ready = () => new Promise(resolve => setImmediate(resolve));
const cues = [
  'tick', 'back', 'open', 'close', 'whoosh', 'buy', 'no',
  'ring', 'toast', 'warn', 'count', 'go', 'start', 'cash', 'win', 'fail', 'treat',
  'heat', 'cool', 'bust', 'metal-bin', 'metal-sign', 'metal-pole', 'metal-rail',
  'tock', 'rustle', 'crunch', 'splash', 'bonk', 'thump', 'scatter', 'clop', 'tram', 'bell', 'gull',
];
for (const name of cues) {
  for (const level of [0.35, 1.15]) {
    context.currentTime += 10;
    sfx(name, level, level < 1 ? 0 : -0.5);
    sfx(name, level, 0.5);
    await ready();
  }
}
bed('rain', 0.6, 0, -1);
await ready();
bed('rain', 0.6, 0, -1);
const digest = createHash('sha256').update(JSON.stringify({ trace, rolls })).digest('hex');
if (process.argv.includes('--capture')) console.log(digest, rolls);
else {
  assert.equal(rolls, 164);
  const firstFetch = trace.findIndex(([op]) => op === 'fetch');
  const firstSampleCue = trace.findIndex(([op, name]) => op === 'tap' && name === 'start');
  assert.ok(firstSampleCue >= 0 && firstFetch > firstSampleCue);
  assert.deepEqual(trace[firstFetch], ['fetch', 'jingle-start.m4a']);
  // The trace includes the cold sample's asynchronous start and the warm replay.
  assert.equal(digest, '55f78c03d1c10d28b27567cdede3d9662831c129953d5cbb17d84b1b52d71918');
  console.log('All 35 SFX cues match the Web Audio node, envelope, on-demand sample and RNG trace.');
}

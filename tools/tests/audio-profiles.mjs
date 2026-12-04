import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import {
  AUDIO_PROFILES,
  getAudioProfile,
  listAudioProfiles,
  createScopedAudioHandle,
} from '../../src/audio-profiles.js';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'three') {
      return { url: 'mock:three', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === 'mock:three') {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          export const SRGBColorSpace = 'srgb';
          export const DoubleSide = 2;
          export class CanvasTexture { constructor() {} dispose() {} }
          export class BufferAttribute { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; } }
          export class InstancedBufferAttribute extends BufferAttribute {}
          export class InstancedBufferGeometry {
            constructor() { this.attributes = {}; this.instanceCount = 0; }
            setAttribute(k, v) { this.attributes[k] = v; }
            setIndex() {}
            dispose() {}
          }
          export class ShaderMaterial { constructor() {} dispose() {} }
          export class Mesh {
            constructor(g, m) { this.geometry = g; this.material = m; this.frustumCulled = true; this.visible = true; this.renderOrder = 0; }
          }
        `,
      };
    }
    return nextLoad(url, context);
  },
});

// 1. Verify top-level categories and required profile IDs
const EXPECTED = {
  horns: ['compact', 'van', 'bus', 'police', 'scooter', 'lapa'],
  sirens: ['polizia', 'carab'],
  interactions: ['doorOpen', 'doorClose', 'pickup', 'prompt'],
  missions: ['start', 'success', 'fail', 'notification'],
  ambient: ['street', 'market', 'sea', 'churchBell', 'stadium'],
};

assert.deepEqual(listAudioProfiles().sort(), Object.keys(EXPECTED).sort());

for (const [category, ids] of Object.entries(EXPECTED)) {
  assert.ok(category in AUDIO_PROFILES, `Missing category: ${category}`);
  assert.deepEqual(listAudioProfiles(category).sort(), [...ids].sort());

  for (const id of ids) {
    const profile = getAudioProfile(category, id);
    assert.ok(profile, `Missing profile: ${category}.${id}`);
    assert.equal(Object.isFrozen(profile), true, `Profile should be frozen: ${category}.${id}`);
    assert.notEqual(profile, AUDIO_PROFILES[category][id], `Profile should be a safe copy: ${category}.${id}`);

    // Common bounds
    assert.equal(typeof profile.volume, 'number');
    assert.ok(Number.isFinite(profile.volume) && profile.volume >= 0 && profile.volume <= 1,
      `Volume out of [0, 1] for ${category}.${id}: ${profile.volume}`);
    assert.equal(typeof profile.loop, 'boolean');
    assert.equal(typeof profile.spatial, 'boolean');

    // Category-specific checks
    if (category === 'horns') {
      assert.equal(profile.loop, false);
      assert.equal(typeof profile.maxDuration, 'number');
      assert.ok(Number.isFinite(profile.maxDuration) && profile.maxDuration > 0);
      assert.equal(typeof profile.pitch, 'number');
      assert.ok(Number.isFinite(profile.pitch) && profile.pitch > 0);
    } else if (category === 'sirens') {
      assert.equal(profile.loop, true);
      assert.equal(typeof profile.dualTone, 'boolean');
    } else if (category === 'ambient') {
      assert.equal(profile.loop, id !== 'churchBell');
    } else {
      assert.equal(profile.loop, false);
    }
  }
}

// 2. Verify immutability and unknown/invalid lookups
const compactHorn = getAudioProfile('horns', 'compact');
assert.throws(() => { compactHorn.volume = 0.1; }, TypeError);
assert.equal(getAudioProfile('horns', 'nonexistent'), null);
assert.equal(getAudioProfile('unknown', 'compact'), null);
assert.equal(getAudioProfile('horns', 'toString'), null);
assert.equal(getAudioProfile('constructor', 'compact'), null);
assert.equal(getAudioProfile(null, 'compact'), null);
assert.equal(getAudioProfile('horns', 123), null);
assert.deepEqual(listAudioProfiles('unknown'), []);
assert.deepEqual(listAudioProfiles('toString'), []);
assert.deepEqual(listAudioProfiles(null), []);

// 3. Verify createScopedAudioHandle start/stop/dispose idempotency
let stopCount = 0;
const handle = createScopedAudioHandle(() => { stopCount++; });

assert.equal(handle.isPlaying(), false);
assert.equal(handle.stop(), false);
assert.equal(stopCount, 0);

assert.equal(handle.start(), true);
assert.equal(handle.isPlaying(), true);
assert.equal(handle.stop(), true);
assert.equal(handle.isPlaying(), false);
assert.equal(stopCount, 1);

// Idempotent stop
assert.equal(handle.stop(), false);
assert.equal(stopCount, 1);

// Restart after stop, then dispose while playing
assert.equal(handle.start(), true);
assert.equal(handle.isPlaying(), true);
assert.equal(handle.dispose(), true);
assert.equal(handle.isPlaying(), false);
assert.equal(stopCount, 2);

// Idempotent dispose and no restart after dispose
assert.equal(handle.dispose(), false);
assert.equal(handle.stop(), false);
assert.equal(handle.start(), false);
assert.equal(handle.isPlaying(), false);
assert.equal(stopCount, 2);

// Dispose while idle does not trigger onStop
let idleStopCount = 0;
const idleHandle = createScopedAudioHandle(() => { idleStopCount++; });
assert.equal(idleHandle.dispose(), true);
assert.equal(idleHandle.dispose(), false);
assert.equal(idleStopCount, 0);

// Works safely without onStop callback
const noCallback = createScopedAudioHandle();
assert.equal(noCallback.start(), true);
assert.equal(noCallback.dispose(), true);
assert.equal(noCallback.isPlaying(), false);

// 4. Production wiring: src/horn.js and src/vehicles/vehicle-audio.js
function createMockAudioContext() {
  const createdOscs = [];
  const createdGains = [];
  const createdFilters = [];
  const makeParam = (initial = 0) => {
    const param = {
      value: initial,
      ramps: [],
      targets: [],
      cancelled: 0,
      setValueAtTime(v, t) { param.value = v; param.ramps.push({ op: 'set', v, t }); },
      linearRampToValueAtTime(v, t) { param.value = v; param.ramps.push({ op: 'linear', v, t }); },
      exponentialRampToValueAtTime(v, t) { param.value = v; param.ramps.push({ op: 'exp', v, t }); },
      setTargetAtTime(v, t, tc) { param.value = v; param.targets.push({ v, t, tc }); },
      cancelScheduledValues() { param.cancelled++; },
    };
    return param;
  };

  class MockAudioContext {
    constructor() {
      this.currentTime = 0;
      this.state = 'running';
      this.destination = { kind: 'destination' };
      this.sampleRate = 44100;
    }
    resume() { this.state = 'running'; }
    suspend() { this.state = 'suspended'; }
    createGain() {
      const node = { gain: makeParam(1), connected: [], disconnected: false, connect(d) { this.connected.push(d); }, disconnect() { this.disconnected = true; } };
      createdGains.push(node);
      return node;
    }
    createBiquadFilter() {
      const node = { type: 'lowpass', frequency: makeParam(1000), Q: makeParam(1), gain: makeParam(0), connected: [], connect(d) { this.connected.push(d); } };
      createdFilters.push(node);
      return node;
    }
    createOscillator() {
      const node = { type: 'sine', frequency: makeParam(440), started: false, stopped: false, connected: [], connect(d) { this.connected.push(d); }, start() { this.started = true; }, stop() { this.stopped = true; } };
      createdOscs.push(node);
      return node;
    }
  }

  return { MockAudioContext, createdOscs, createdGains, createdFilters };
}

{
  const { MockAudioContext, createdOscs, createdGains, createdFilters } = createMockAudioContext();
  const dispatched = [];
  globalThis.window = { AudioContext: MockAudioContext };
  globalThis.CustomEvent = class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
  globalThis.dispatchEvent = ev => { dispatched.push(ev); };

  const { createHorn } = await import('../../src/horn.js');
  const busProfile = getAudioProfile('horns', 'bus');
  const lapaProfile = getAudioProfile('horns', 'lapa');

  const keys = { KeyH: true };
  const car = { x: 10, z: 20 };
  const horn = createHorn({ keys, car, getVolume: () => 1, profileId: 'bus' });

  horn.update(0.1, true);
  assert.deepEqual(horn.getProfile(), busProfile);
  assert.equal(createdOscs.length, 2);
  assert.ok(Math.abs(createdOscs[0].frequency.value - 415 * busProfile.pitch) < 1e-6);
  assert.ok(Math.abs(createdOscs[1].frequency.value - 520 * busProfile.pitch) < 1e-6);
  assert.ok(Math.abs(createdFilters[0].frequency.value - 1150 * busProfile.pitch) < 1e-6);
  const rampTo = createdGains[0].gain.ramps.find(r => r.op === 'linear');
  assert.ok(Math.abs(rampTo.v - 0.16 * busProfile.volume) < 1e-6);
  assert.equal(dispatched.length, 1);

  // Exceeding maxDuration stops the horn cleanly via scoped handle
  horn.update(busProfile.maxDuration + 0.1, true);
  assert.ok(createdGains[0].gain.cancelled >= 1, 'Horn should silence when maxDuration is reached');

  // Releasing and pressing again works until dispose()
  keys.KeyH = false;
  horn.update(0.05, true);
  keys.KeyH = true;
  horn.update(0.05, true);
  assert.equal(createdOscs.length, 4);
  assert.equal(horn.dispose(), true);
  assert.equal(horn.dispose(), false, 'dispose() must be idempotent');
  assert.ok(createdGains[1].gain.cancelled >= 1, 'dispose() must silence active horn');

  // Cannot restart after dispose()
  keys.KeyH = false;
  horn.update(0.05, true);
  keys.KeyH = true;
  horn.update(0.05, true);
  assert.equal(createdOscs.length, 4, 'Disposed horn must not restart');

  // Unknown profileId falls back safely to lapa
  const fallbackHorn = createHorn({ keys: { KeyH: false }, car, getVolume: () => 1, profileId: 'nonexistent-horn' });
  assert.deepEqual(fallbackHorn.getProfile(), lapaProfile);
}

{
  const { MockAudioContext, createdOscs, createdGains } = createMockAudioContext();
  globalThis.window = { AudioContext: MockAudioContext };
  const { createVehicleAudio } = await import('../../src/vehicles/vehicle-audio.js');
  const va = createVehicleAudio({});
  const ctx = new MockAudioContext();
  va.a.ctx = ctx;
  va.a.master = ctx.createGain();
  va.a.ready = true;

  const busProfile = getAudioProfile('horns', 'bus');
  const policeProfile = getAudioProfile('horns', 'police');
  assert.deepEqual(va.getHornProfile('camion'), busProfile);
  assert.deepEqual(va.getHornProfile('unknown-id'), getAudioProfile('horns', 'lapa'));

  // honk() uses profile pitch & volume
  const oscStart = createdOscs.length;
  va.honk(0.5, 1, 'police');
  assert.equal(createdOscs.length, oscStart + 2);
  assert.ok(Math.abs(createdOscs[oscStart].frequency.value - 415 * policeProfile.pitch) < 1e-6);

  // hornUpdate() uses profile pitch/volume/maxDuration and scoped handle dispose
  const gainStart = createdGains.length;
  assert.equal(va.hornUpdate('camion', true, 0.05, 0, 0), true);
  const chordGain = createdGains[gainStart];
  const chordRamp = chordGain.gain.ramps.find(r => r.op === 'linear');
  assert.ok(Math.abs(chordRamp.v - 0.3 * va.vol * busProfile.volume) < 1e-6);
  assert.equal(va.dispose(), true);
  assert.equal(va.dispose(), false);
  assert.ok(chordGain.gain.cancelled >= 1, 'vehicleAudio.dispose() must silence active horn');

  // Disposed vehicle horn does not restart
  const oscAfterDispose = createdOscs.length;
  va.hornUpdate('camion', false, 0.05, 0, 0);
  va.hornUpdate('camion', true, 0.05, 0, 0);
  assert.equal(createdOscs.length, oscAfterDispose, 'Disposed vehicle horn must not restart');
}

// 5. Production wiring: src/city-audio.js ambient profiles & scoped disposal
{
  const { MockAudioContext, createdGains } = createMockAudioContext();
  const createdBufferSources = [];
  MockAudioContext.prototype.createBuffer = function (_ch, len) {
    const data = new Float32Array(len);
    return { duration: len / this.sampleRate, getChannelData: () => data };
  };
  MockAudioContext.prototype.createBufferSource = function () {
    const node = {
      buffer: null,
      loop: false,
      playbackRate: { value: 1, setTargetAtTime() {} },
      started: false,
      stopped: false,
      disconnected: false,
      connected: [],
      connect(d) { this.connected.push(d); },
      disconnect() { this.disconnected = true; },
      start() { this.started = true; },
      stop() { this.stopped = true; },
    };
    createdBufferSources.push(node);
    return node;
  };
  MockAudioContext.prototype.createDynamicsCompressor = function () {
    return {
      threshold: { value: 0 },
      knee: { value: 0 },
      ratio: { value: 1 },
      attack: { value: 0 },
      release: { value: 0 },
      disconnected: false,
      connected: [],
      connect(d) { this.connected.push(d); },
      disconnect() { this.disconnected = true; },
    };
  };
  MockAudioContext.prototype.createWaveShaper = function () {
    return { curve: null, connected: [], connect(d) { this.connected.push(d); } };
  };
  MockAudioContext.prototype.createStereoPanner = function () {
    return { pan: { value: 0, cancelScheduledValues() {}, setValueAtTime() {}, setTargetAtTime() {} }, connected: [], connect(d) { this.connected.push(d); } };
  };
  MockAudioContext.prototype.decodeAudioData = function (_buf, ok) {
    ok({ duration: 4 });
  };

  globalThis.location = { search: '' };
  globalThis.document = {
    hidden: false,
    createElement: () => ({
      width: 64,
      height: 64,
      getContext: () => ({
        save() {},
        restore() {},
        translate() {},
        clearRect() {},
        beginPath() {},
        closePath() {},
        arc() {},
        ellipse() {},
        fill() {},
        stroke() {},
        moveTo() {},
        lineTo() {},
        quadraticCurveTo() {},
        fillText() {},
      }),
    }),
  };
  const { setSfxSource, sfx } = await import('../../src/sfx.js');
  const recordings = [];
  globalThis.fetch = url => {
    recordings.push(url);
    return Promise.resolve({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });
  };
  const effectsContext = new MockAudioContext();
  setSfxSource(() => ({ context: effectsContext, sfxVolume: 1 }));
  sfx('tick');
  assert.deepEqual(recordings, [], 'Synthesized menu cues must leave recordings unloaded');
  sfx('start');
  effectsContext.currentTime = 1;
  sfx('start');
  assert.deepEqual(recordings.map(url => new URL(url).pathname.split('/').pop()), ['jingle-start.m4a']);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(createdBufferSources.filter(node => node.started).length, 2, 'The first cue and its repeat share one recording load');
  setSfxSource(() => null);
  createdBufferSources.length = 0;
  createdGains.length = 0;

  const { createCityAudio } = await import('../../src/city-audio.js');
  const ctx = new MockAudioContext();
  const radio = { context: ctx, sfxVolume: 1, duck: 1, duckAmbient() {} };
  const mapMarkers = [];
  const cityAudio = createCityAudio({
    scene: { add() {}, remove() {} },
    camera: { position: { x: 0, y: 2, z: 0 }, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } },
    car: { x: 0, z: 0 },
    game: { time: { night: 0, hour: 12 } },
    traffic: {
      vehicles: Array.from({ length: 10 }, (_, i) => ({ id: i, x: 5 + i, z: 5, v: 4, h: 0, fly: false, dead: false, ty: {} })),
      arrotini: [],
    },
    getRadio: () => radio,
    mapMarkers,
    groundY: () => 0,
  });

  const streetProfile = getAudioProfile('ambient', 'street');
  const marketProfile = getAudioProfile('ambient', 'market');
  assert.deepEqual(cityAudio.getProfile('street'), streetProfile);
  assert.deepEqual(cityAudio.getProfile('market'), marketProfile);
  assert.deepEqual(cityAudio.getProfile('sea'), getAudioProfile('ambient', 'sea'));
  assert.deepEqual(cityAudio.getProfile('churchBell'), getAudioProfile('ambient', 'churchBell'));

  cityAudio.update(0.15, false);
  assert.equal(cityAudio.debug().built, true);
  assert.ok(createdBufferSources.length >= 2, 'Street noise sources created');
  assert.equal(createdBufferSources[0].loop, streetProfile.loop, 'Noise sources respect street ambient loop profile');

  // Traffic rumble gain reflects street profile volume scaling (0.14 * streetProfile.volume * tf^0.8)
  const expectedTf = cityAudio.state().L.traffic;
  const expectedRumble = 0.14 * streetProfile.volume * Math.pow(expectedTf, 0.8);
  assert.ok(Math.abs(cityAudio.debug().rumble - expectedRumble) < 1e-3,
    `Expected rumble ~${expectedRumble}, got ${cityAudio.debug().rumble}`);

  // Clean idempotent disposal via scoped handle
  const sourcesBeforeDispose = createdBufferSources.length;
  assert.equal(cityAudio.dispose(), true);
  assert.equal(cityAudio.dispose(), false, 'cityAudio.dispose() must be idempotent');
  assert.equal(cityAudio.debug().built, false);
  assert.equal(createdBufferSources[0].stopped, true, 'Noise buffer sources stopped on dispose');
  assert.ok(createdGains[0].disconnected, 'Master bus disconnected on dispose');

  // Update after dispose does not rebuild audio
  cityAudio.update(0.2, false);
  assert.equal(cityAudio.debug().built, false);
  assert.equal(createdBufferSources.length, sourcesBeforeDispose);

  // 6. Production wiring: src/stadium-audio.js ambient profile & scoped disposal
  {
    MockAudioContext.prototype.createAnalyser = function () {
      return {
        fftSize: 256,
        smoothingTimeConstant: 0.6,
        connected: [],
        connect(d) { this.connected.push(d); },
        getFloatTimeDomainData(buf) { buf.fill(0); },
      };
    };

    const { createStadiumAudio } = await import('../../src/stadium-audio.js');
    const stadiumProfile = getAudioProfile('ambient', 'stadium');
    const stCtx = new MockAudioContext();
    const stRadio = { context: stCtx, sfxVolume: 1, volume: 0.5, enabled: true, duck: 1 };
    const stadiumAudio = createStadiumAudio({ getRadio: () => stRadio });

    assert.deepEqual(stadiumAudio.getProfile(), stadiumProfile);
    assert.equal(stadiumAudio.active, false);

    const sourcesStart = createdBufferSources.length;
    stadiumAudio.update(0.1, 0.8, 0.5, 0.2, true);
    assert.equal(stadiumAudio.active, true);
    assert.equal(stadiumAudio.debug().built, true);
    assert.equal(createdBufferSources.length, sourcesStart + 2, 'Stadium noise beds created');
    assert.equal(createdBufferSources[sourcesStart].loop, stadiumProfile.loop, 'Stadium noise sources respect profile loop');

    // World and radio gains reflect stadium profile volume
    const expectedWorld = 1 * 1 * 1 * stadiumProfile.volume * 0.8;
    const expectedRadio = 1 * 1 * 0.5 * stadiumProfile.volume * 0.9 * 0.25;   // 0.25: the level of the crowd on the radio channel
    assert.ok(Math.abs(stadiumAudio.debug().world - expectedWorld) < 1e-3,
      `Expected stadium world gain ~${expectedWorld}, got ${stadiumAudio.debug().world}`);
    assert.ok(Math.abs(stadiumAudio.debug().radio - expectedRadio) < 1e-3,
      `Expected stadium radio gain ~${expectedRadio}, got ${stadiumAudio.debug().radio}`);

    // Idempotent disposal via scoped handle
    const sourcesBeforeStadiumDispose = createdBufferSources.length;
    assert.equal(stadiumAudio.dispose(), true);
    assert.equal(stadiumAudio.dispose(), false, 'stadiumAudio.dispose() must be idempotent');
    assert.equal(stadiumAudio.active, false);
    assert.equal(stadiumAudio.debug().built, false);
    assert.equal(createdBufferSources[sourcesStart].stopped, true, 'Stadium noise buffer sources stopped on dispose');

    // Update after dispose does not rebuild audio
    stadiumAudio.update(0.1, 0.9, 0.8, 0.5, true);
    assert.equal(stadiumAudio.active, false);
    assert.equal(stadiumAudio.debug().built, false);
    assert.equal(createdBufferSources.length, sourcesBeforeStadiumDispose);
  }
}

console.log('All audio profile, scoped handle, and production horn/city/stadium audio wiring tests passed.');

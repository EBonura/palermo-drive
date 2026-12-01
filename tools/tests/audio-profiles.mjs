import assert from 'node:assert/strict';
import {
  AUDIO_PROFILES,
  getAudioProfile,
  listAudioProfiles,
  createScopedAudioHandle,
} from '../../src/audio-profiles.js';

// 1. Verify top-level categories and required profile IDs
const EXPECTED = {
  horns: ['compact', 'van', 'bus', 'police', 'scooter', 'lapa'],
  sirens: ['polizia', 'carab'],
  interactions: ['doorOpen', 'doorClose', 'pickup', 'prompt'],
  missions: ['start', 'success', 'fail', 'notification'],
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

console.log('All audio profile and scoped handle tests passed.');

// The lapa's horn: a nasal two-tone beep, synthesised. Owned by the core.
// Held on KeyH (keyboard) or the touch pad that writes keys.KeyH. While it sounds, a 'pd-horn' event
// fires every 0.25 s with { x, z, r } so pedestrians and traffic can react (step aside, shout back).
import { getAudioProfile, createScopedAudioHandle } from './audio-profiles.js';

function resolveHornProfile(profileId) {
  return getAudioProfile('horns', profileId)
    || getAudioProfile('horns', 'lapa')
    || getAudioProfile('horns', 'compact');
}

export function createHorn({ keys, input, car, getVolume, profileId = 'lapa' }) {
  let ctx = null, gain = null, oscs = [], pulse = 0, held = 0, latched = false;
  let activeProfile = resolveHornProfile(car?.hornProfile || profileId);

  function silence() {
    if (!gain) return;
    const t = ctx ? ctx.currentTime : 0, g = gain, os = oscs;
    gain = null;
    oscs = [];
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0, t + 0.04);
    setTimeout(() => {
      for (const o of os) {
        try { o.stop(); } catch (_) { /* stopped */ }
      }
      try { g.disconnect(); } catch (_) { /* disconnected */ }
    }, 80);
  }

  const handle = createScopedAudioHandle(silence);

  // The audio context must be made, and resumed, inside a user gesture (iPhone Safari keeps one that was made later in a frame silent for good): src/main.js calls unlock() from the shell's
  // 'pd-gesture' (the title tap, Drive, Resume) and the first touch or key press, so the first honk is not the first time the context exists.
  function unlock() {
    if (!ctx) {
      const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  function start() {
    unlock(); if (!ctx) return;
    if (!handle.start()) return;
    activeProfile = resolveHornProfile(car?.hornProfile || profileId);
    const pitch = activeProfile ? activeProfile.pitch : 1;
    const profileVol = activeProfile ? activeProfile.volume : 1;
    gain = ctx.createGain();
    gain.gain.value = 0;
    // Small scooter horns are two slightly detuned square-ish tones through a nasal band-pass.
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 1150 * pitch; band.Q.value = 1.4;
    band.connect(gain); gain.connect(ctx.destination);
    oscs = [415, 520].map(f => {
      const o = ctx.createOscillator();
      o.type = 'square'; o.frequency.value = f * pitch;
      o.connect(band); o.start();
      return o;
    });
    const t = ctx.currentTime, v = 0.16 * profileVol * getVolume();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(v, t + 0.015);
    pulse = 0; held = 0;
  }

  function stop() {
    handle.stop();
  }

  function dispose() {
    latched = false;
    return handle.dispose();
  }

  function update(dt, playing) {
    const want = playing && (input ? input.isPressed('horn') : !!keys.KeyH);
    if (!want) {
      latched = false;
      if (handle.isPlaying()) stop();
      return;
    }
    if (!handle.isPlaying() && !latched) start();
    if (handle.isPlaying()) {
      held += dt;
      if (activeProfile && activeProfile.maxDuration > 0 && held >= activeProfile.maxDuration) {
        latched = true;
        stop();
        return;
      }
      if ((pulse -= dt) <= 0) {
        pulse = 0.25;
        dispatchEvent(new CustomEvent('pd-horn', { detail: { x: car.x, z: car.z, r: 28 } }));
      }
    }
  }

  return { update, unlock, stop, dispose, getProfile: () => activeProfile };
}

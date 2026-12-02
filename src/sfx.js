// Short game sounds and ambient beds, synthesised but for ten recordings, on the car radio's AudioContext (src/radio.js: it exists from the game's first tap, and
// src/audio-recover.js brings it back after the page was in the background). One place for the cues that tell the player something happened, so a
// module wanting a sound makes no context of its own:
//
//   import { sfx, bed } from './sfx.js';
//   sfx('cash');                    // a named one-shot (assets/audio/one-shots.json); sfx(name, k, pan): k 0..1 its strength, pan -1..1
//   bed('rain', level, pan, tone);  // a looped bed (BEDS below) held at level 0..1; call it as often as you like, it only writes what changed
//
// main.js calls setSfxSource(() => radio) once. Before the first tap, or with no Web Audio, every call is a no-op. Two buses: 'ui' follows the Options
// volume only (menus sound the same paused), 'world' also follows the radio's duck (quieter under the pause menu and the title).
// No node is made per frame: a one-shot makes its few nodes when it plays and they end by themselves, a bed makes its nodes once and is unplugged
// after two seconds at zero. Each cue has a minimum gap, so a pile of bins is a few clangs and not forty.
import { clamp } from './math.js';
import { createNoiseBuffer, fetchAudioBuffer } from './audio-profiles.js';
import oneShots from '../assets/audio/one-shots.json' with { type: 'json' };
let getRadio = () => null, ctx = null, ui = null, world = null, noiseBuf = null, vol0 = -1, duck0 = -1;
const lastAt = {}, beds = {};

export function setSfxSource(fn) { getRadio = fn; }

// Pan against the camera's right vector projected onto the ground.
export function cameraPan(camera, x, z) {
  const dx = x - camera.position.x, dz = z - camera.position.z;
  const distance = Math.sqrt(dx * dx + dz * dz) || 1, axes = camera.matrixWorld.elements;
  return clamp((dx * axes[0] + dz * axes[2]) / distance, -1, 1);
}

export function audioGain(context, value) {
  const node = context.createGain();
  node.gain.value = value;
  return node;
}

export function audioFilter(context, type, frequency, q = 0.7) {
  const node = context.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  return node;
}

function ready() {
  const r = getRadio(), c = r && r.context; if (!c) return false;
  if (c !== ctx) {
    ctx = c; ui = c.createGain(); world = c.createGain(); ui.connect(c.destination); world.connect(c.destination);
    noiseBuf = createNoiseBuffer(c, c.sampleRate * 2);
    for (const k in beds) delete beds[k];
    for (const k in bufs) delete bufs[k]; for (const k in loads) delete loads[k];
    for (const k of ['crash-light', 'crash-heavy1', 'crash-heavy2', 'glass1', 'glass2', 'wood-break', 'bags1', 'bags2', 'bonk1', 'bonk2', 'bin-metal', 'sign-metal', 'pole-metal', 'rail-metal', 'jingle-start', 'jingle-win', 'jingle-fail']) load(k);   // the short ones are wanted the moment something happens
    vol0 = duck0 = -1;
  }
  if (c.state !== 'running') return false;   // a suspended context would queue the sound and play it late
  const v = clamp(+r.sfxVolume || 0, 0, 1), dk = Number.isFinite(r.duck) ? clamp(r.duck, 0, 1) : 1;
  if (v !== vol0 || dk !== duck0) { vol0 = v; duck0 = dk; ui.gain.value = v * 0.9; world.gain.setTargetAtTime(v * 0.9 * dk, c.currentTime, 0.08); }
  return v > 0.001;
}

// ---- the two voices every cue is made of ----
function env(e, t, dur, g, at) { e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + at); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
function tone(out, t, f, dur, g, type = 'sine', f1 = 0, at = 0.005) {
  const o = ctx.createOscillator(), e = ctx.createGain(); o.type = type;
  o.frequency.setValueAtTime(f, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(e, t, dur, g, at); o.connect(e); e.connect(out); o.start(t); o.stop(t + dur + 0.03);
}
function hiss(out, t, dur, g, type, f, q = 0.8, f1 = 0, at = 0.005) {
  const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), e = ctx.createGain(); s.buffer = noiseBuf; s.loop = true;
  fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(e, t, dur, g, at); s.connect(fl); fl.connect(e); e.connect(out); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.03);
}

// One-shot recipes keep the owner-selected timings and clip levels together.
// The three cues with simulation logic still compose the same audio voices.
const dynamicCues = {
  bust(o, t) {   // the whistle, then the hand on the roof
    for (const [dt, len] of [[0, 0.16], [0.22, 0.5]]) { tone(o, t + dt, 2850, len, 0.16, 'sine', 2700, 0.01); tone(o, t + dt, 2920, len, 0.1, 'square', 2780, 0.01); hiss(o, t + dt, len, 0.06, 'bandpass', 2900, 6); }
    tone(o, t + 0.8, 110, 0.25, 0.5, 'sine', 48); hiss(o, t + 0.8, 0.1, 0.3, 'lowpass', 900);
  },
  crunch(o, t, k) { if (k < 0.75) { sample(o, t, 'crash-light', 0.35 + 0.45 * k, 0.94 + Math.random() * 0.14); return; }   // a car: a clank for a tap or a shunt,
    sample(o, t, any('crash-heavy1', 'crash-heavy2'), Math.min(0.85, 0.55 * k + 0.15), 0.95 + Math.random() * 0.1); sample(o, t + 0.04, any('glass1', 'glass2'), 0.28 * k, 0.95 + Math.random() * 0.15); },   // a crash with breaking glass for a real hit
  gull(o, t, k) { let a = t; const f0 = 1200 + Math.random() * 250; for (let i = 0; i < 5; i++) { const len = i < 2 ? 0.34 : 0.2; tone(o, a, f0, len, 0.12 * k, 'sawtooth', f0 * 0.73, 0.05); tone(o, a, f0 * 2, len * 0.8, 0.06 * k, 'sine', f0 * 1.46, 0.05); a += len + 0.05; } },   // a run of sharp cries
};

function playVoices(out, time, level, { voices, count = 1, step = 0 }) {
  for (let group = 0; group < count; group++) {
    const start = time + group * step;
    for (const voice of voices) {
      const { kind, pitch, pitchVariance, duration, wave, filter, q, sweep, attack, clip } = voice;
      const at = start + (voice.delay || 0), gain = voice.scaled ? voice.gain * level : voice.gain;
      const spacing = voice.step || 0;
      if (kind === 'clip') {
        const recording = Array.isArray(clip) ? any(...clip) : clip;
        sample(out, at, recording, gain, (pitch ?? 1) + (pitchVariance ? Math.random() * pitchVariance : 0));
      } else if (kind === 'noise') {
        for (let i = 0, count = voice.count ?? 1; i < count; i++) {
          hiss(out, at + i * spacing, duration, gain, filter, pitch, q, sweep, attack);
        }
      } else if (Array.isArray(pitch)) {
        for (let i = 0; i < pitch.length; i++) tone(out, at + i * spacing, pitch[i], duration, gain, wave, sweep, attack);
      } else {
        const frequency = pitch + (pitchVariance ? Math.random() * pitchVariance : 0);
        tone(out, at, frequency, duration, gain, wave, sweep, attack);
      }
    }
  }
}

// ---- recordings (assets/audio, credits in assets/CREDITS.md): fetched and decoded when first wanted; a one-shot asked for before its file is in plays as soon as it is, if that is within a second ----
const any = (...a) => a[(Math.random() * a.length) | 0];
const urlOf = file => new URL('../assets/audio/' + file, import.meta.url).href;
const bufs = {}, loads = {};
function load(key) {
  if (bufs[key]) return Promise.resolve(bufs[key]);
  if (loads[key]) return loads[key];
  const c = ctx;
  const file = key + '.m4a';
  return loads[key] = fetchAudioBuffer(c, urlOf(file))
    .then(d => { if (c === ctx) bufs[key] = d; return d; }).catch(e => { console.warn('sfx: ' + file + ' did not load', e); return null; });   // (a failed file is not asked for again)
}
function sample(out, t, key, g, rate) {
  const go = (b, at) => { const s = ctx.createBufferSource(), e = ctx.createGain(); s.buffer = b; s.playbackRate.value = rate; e.gain.value = g; s.connect(e); e.connect(out); s.start(at); };
  if (bufs[key]) go(bufs[key], t);
  else { const c = ctx, asked = performance.now(); load(key).then(b => { if (b && c === ctx && performance.now() - asked < 1000) go(b, 0); }); }
}

function busOf(name, pan) {
  const b = name === 'ui' ? ui : world;
  if (!pan || !ctx.createStereoPanner) return b;
  const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); p.connect(b); return p;
}

export function sfx(name, k = 1, pan = 0) {
  globalThis.__sfxTap?.(name, k);   // tools/film listens: its clips are filmed without sound, and the edit puts a sound where the game made one
  if (!Object.hasOwn(oneShots, name) || !(k > 0.02) || !ready()) return;
  const cue = oneShots[name];
  const t = ctx.currentTime; if (t - (lastAt[name] ?? -9) < cue.minimumGap) return;
  lastAt[name] = t;
  try {
    const output = busOf(cue.bus, pan), level = clamp(k, 0, 1.5);
    if (cue.voices) playVoices(output, t + 0.005, level, cue);
    else dynamicCues[name](output, t + 0.005, level);
  } catch (e) { /* a sound is never worth an error */ }
}

// ---- beds: name -> (out) => tone setter or null. Each ends in a gain the caller's level drives ----
const loopNoise = () => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(0, Math.random() * 1.5); return s; };
const lfo = (f, depth, param, type = 'sine') => { const o = ctx.createOscillator(), g = audioGain(ctx, depth); o.type = type; o.frequency.value = f; o.connect(g); g.connect(param); o.start(); return o; };
const chain = (...n) => { for (let i = 1; i < n.length; i++) n[i - 1].connect(n[i]); return n[n.length - 1]; };
const looped = key => out => { const s = ctx.createBufferSource(), b = bufs[key]; s.buffer = b; s.loop = true; s.loopStart = 0.06; s.loopEnd = b.duration - 0.06; s.connect(out); s.start(0, Math.random() * (b.duration - 1)); return null; };   // (the ends of an AAC file are padding: the loop stays inside them)
const BEDS = {
  rain: looped('rain'),       // a recording of heavy rain
  sea: looped('sea'),         // a recording of waves on a beach
  cicada: looped('cicadas'),  // a recording of cicadas
  wind(out) {   // the scirocco: a low, heavy push
    const g = audioGain(ctx, 1.4); chain(loopNoise(), audioFilter(ctx, 'lowpass', 190), g, out); lfo(0.19, 0.5, g.gain);
    return null;
  },
  cricket(out) {   // the night out of town: two crickets answering
    for (const [f, p, c, g] of [[4350, 27, 1.9, 0.2], [3980, 31, 1.3, 0.12]]) { const a = audioGain(ctx, 0.5), b = audioGain(ctx, 0.5), o = ctx.createOscillator(); o.frequency.value = f; o.start(); chain(o, a, b, audioGain(ctx, g), out); lfo(p, 0.5, a.gain, 'square'); lfo(c, 0.5, b.gain, 'square'); }
    return null;
  },
  air(out) {   // flying: wind and a propeller drone (tone 0..1 with the speed)
    const wg = audioGain(ctx, 0.25), dg = audioGain(ctx, 0.16), o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 92; o.start();
    chain(loopNoise(), audioFilter(ctx, 'highpass', 1800), wg, out); chain(o, audioFilter(ctx, 'lowpass', 500), dg, out); lfo(23, 0.08, dg.gain);
    return k => { const t = ctx.currentTime; o.frequency.setTargetAtTime(80 + 40 * k, t, 0.3); wg.gain.setTargetAtTime(0.12 + 0.3 * k, t, 0.3); };
  },
  rails(out) {   // a tram going by: a rumble with a faint ring (tone 0..1 with its speed)
    const lp = audioFilter(ctx, 'lowpass', 200), g = audioGain(ctx, 0.9), g2 = audioGain(ctx, 0.12);
    chain(loopNoise(), lp, g, out); chain(loopNoise(), audioFilter(ctx, 'bandpass', 1900, 9), g2, out); lfo(6.5, 0.25, g.gain);
    return k => { const t = ctx.currentTime; lp.frequency.setTargetAtTime(140 + 120 * k, t, 0.2); g2.gain.setTargetAtTime(0.05 + 0.12 * k, t, 0.2); };
  },
};
const BED_FILE = { rain: 'rain', sea: 'sea', cicada: 'cicadas' };

export function bed(name, level, pan = 0, k = -1) {
  let b = beds[name]; level = clamp(+level || 0, 0, 1);
  if (!b && level < 0.01) return;
  if (!ready()) { if (b && ctx && b.lv > 0) { b.lv = 0; b.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); } return; }
  const t = ctx.currentTime;
  if (!b) {
    if (!BEDS[name]) return;
    if (BED_FILE[name] && !bufs[BED_FILE[name]]) { load(BED_FILE[name]); return; }
    try {
      const g = audioGain(ctx, 0), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      b = { g, p, set: BEDS[name](g), lv: 0, pan: 0, k: -1, on: false, zeroAt: t };
      if (p) g.connect(p);
      beds[name] = b;
    } catch (e) { return; }
  }
  if (level > 0.001 && !b.on) { (b.p || b.g).connect(world); b.on = true; }
  if (Math.abs(level - b.lv) > 0.008 || (level === 0) !== (b.lv === 0)) { b.lv = level; b.g.gain.setTargetAtTime(level, t, 0.25); if (level === 0) b.zeroAt = t; }
  if (b.p && Math.abs(pan - b.pan) > 0.03) { b.pan = pan; b.p.pan.setTargetAtTime(clamp(pan, -1, 1), t, 0.15); }
  if (b.set && k >= 0 && Math.abs(k - b.k) > 0.03) { b.k = k; b.set(clamp(k, 0, 1)); }
  if (b.on && b.lv === 0 && t - b.zeroAt > 2) { (b.p || b.g).disconnect(); b.on = false; }   // unplugged while silent: nothing downstream to compute
}

export const sfxDebug = () => ({ ctx: ctx && ctx.state, vol: vol0, duck: duck0, beds: Object.fromEntries(Object.entries(beds).map(([k, b]) => [k, +b.lv.toFixed(2)])), last: { ...lastAt }, files: Object.keys(bufs) });

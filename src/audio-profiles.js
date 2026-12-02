import rawProfiles from '../assets/audio/profiles.json' with { type: 'json' };
import collectionChimes from '../assets/audio/collection-chimes.json' with { type: 'json' };

function deepFreeze(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  for (const key of Object.keys(obj)) {
    deepFreeze(obj[key]);
  }
  return Object.freeze(obj);
}

export const AUDIO_PROFILES = deepFreeze(rawProfiles);

export function getAudioProfile(category, id) {
  if (typeof category !== 'string' || typeof id !== 'string') return null;
  if (!Object.prototype.hasOwnProperty.call(AUDIO_PROFILES, category)) return null;
  const group = AUDIO_PROFILES[category];
  if (!group || !Object.prototype.hasOwnProperty.call(group, id)) return null;
  return Object.freeze({ ...group[id] });
}

export function listAudioProfiles(category) {
  if (category === undefined) return Object.keys(AUDIO_PROFILES);
  if (typeof category !== 'string' || !Object.prototype.hasOwnProperty.call(AUDIO_PROFILES, category)) {
    return [];
  }
  return Object.keys(AUDIO_PROFILES[category]);
}

export function createNoiseBuffer(context, frames, taper = false) {
  const buffer = context.createBuffer(1, frames, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.random() * 2 - 1;
    samples[i] = taper ? sample * (1 - i / samples.length) : sample;
  }
  return buffer;
}

export function fetchAudioBuffer(context, url) {
  return fetch(url).then(response => response.arrayBuffer())
    .then(bytes => new Promise((resolve, reject) => context.decodeAudioData(bytes, resolve, reject)));
}

export function createCollectionChime(id, getVolume) {
  const { notes, noteDecay, noteDuration, noiseDuration, taperNoise,
    bandFrequency, bandQ, bandSweep, noiseGain, noiseEnvelope } = collectionChimes[id];
  // Each collectible keeps its own lazy context and noise buffer. Generate the
  // noise before checking the volume to preserve the order of game RNG calls.
  let context, noise;
  return function play() {
    try {
      if (!context) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        context = new AudioContext();
        noise = createNoiseBuffer(context, context.sampleRate * noiseDuration, taperNoise);
      }
      const volume = getVolume();
      if (!(volume > 0)) return;
      if (context.state === 'suspended') {
        context.resume().then(play, () => {});
        return;
      }
      const time = context.currentTime;
      const output = context.createGain();
      output.gain.value = 0.2 * volume;
      output.connect(context.destination);
      const source = context.createBufferSource(), band = context.createBiquadFilter(), envelope = context.createGain();
      source.buffer = noise;
      band.type = 'bandpass';
      band.Q.value = bandQ;
      if (bandSweep) {
        band.frequency.setValueAtTime(bandFrequency, time);
        band.frequency.exponentialRampToValueAtTime(bandSweep[0], time + bandSweep[1]);
      } else {
        band.frequency.value = bandFrequency;
      }
      if (noiseEnvelope) {
        envelope.gain.setValueAtTime(0, time);
        envelope.gain.linearRampToValueAtTime(noiseGain, time + noiseEnvelope[0]);
        envelope.gain.exponentialRampToValueAtTime(0.001, time + noiseEnvelope[1]);
      } else {
        envelope.gain.value = noiseGain;
      }
      source.connect(band);
      band.connect(envelope);
      envelope.connect(output);
      source.start(time);
      for (const [frequency, delay] of notes) {
        const oscillator = context.createOscillator(), gain = context.createGain(), start = time + delay;
        oscillator.type = 'triangle';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.7, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, start + noteDecay);
        oscillator.connect(gain);
        gain.connect(output);
        oscillator.start(start);
        oscillator.stop(start + noteDuration);
      }
    } catch { /* The collectible still works without audio. */ }
  };
}

export function createScopedAudioHandle(onStop) {
  let playing = false;
  let disposed = false;

  const stopPlayback = () => {
    if (!playing) return false;
    playing = false;
    if (typeof onStop === 'function') onStop();
    return true;
  };

  return {
    start() {
      if (disposed) return false;
      playing = true;
      return true;
    },
    stop() {
      return stopPlayback();
    },
    isPlaying() {
      return playing;
    },
    dispose() {
      if (disposed) return false;
      disposed = true;
      stopPlayback();
      return true;
    },
  };
}

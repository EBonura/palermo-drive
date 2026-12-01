import rawProfiles from '../assets/audio/profiles.json' with { type: 'json' };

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

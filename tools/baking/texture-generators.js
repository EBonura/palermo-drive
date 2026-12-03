// Deterministic procedural pixel generators for Phase 3 pilot textures.
// Runs identically in Node.js and browser without Canvas 2D driver differences.

export const PILOT_TEXTURES = {
  rock_noise: {
    id: 'rock_noise',
    category: 'terrain',
    width: 64,
    height: 64,
    channels: 4,
    colorSpace: 'linear',
    seed: 12345,
    generate(seed = 12345) {
      const w = 64, h = 64;
      const d = new Uint8Array(w * h * 4);
      let q = seed >>> 0;
      for (let i = 0; i < d.length; i++) {
        q = (q * 1664525 + 1013904223) >>> 0;
        d[i] = q >>> 24;
      }
      return d;
    },
  },
  asphalt_grain: {
    id: 'asphalt_grain',
    category: 'road',
    width: 128,
    height: 128,
    channels: 4,
    colorSpace: 'srgb',
    seed: 44101,
    generate(seed = 44101) {
      const w = 128, h = 128;
      const d = new Uint8Array(w * h * 4);
      let q = seed >>> 0;
      for (let i = 0; i < w * h; i++) {
        q = (q * 1664525 + 1013904223) >>> 0;
        const n = (q >>> 24) & 0x1f;
        const v = 54 + n;
        const o = i * 4;
        d[o] = v;
        d[o + 1] = v;
        d[o + 2] = v + 2;
        d[o + 3] = 255;
      }
      return d;
    },
  },
  paving_basalt: {
    id: 'paving_basalt',
    category: 'paving',
    width: 256,
    height: 256,
    channels: 4,
    colorSpace: 'srgb',
    seed: 77219,
    generate(seed = 77219) {
      const w = 256, h = 256;
      const d = new Uint8Array(w * h * 4);
      let q = seed >>> 0;
      for (let y = 0; y < h; y++) {
        const row = (y >> 5);
        const yIn = y & 31;
        for (let x = 0; x < w; x++) {
          const xOff = (row & 1) ? 16 : 0;
          const xIn = (x + xOff) & 31;
          const seam = xIn < 2 || yIn < 2;
          q = (q * 1664525 + 1013904223) >>> 0;
          const jitter = ((q >>> 24) & 15) - 8;
          const base = seam ? 42 : 96 + (((row * 7 + ((x + xOff) >> 5) * 13) & 7) * 3);
          const v = Math.max(0, Math.min(255, base + jitter));
          const o = (y * w + x) * 4;
          d[o] = v;
          d[o + 1] = v - 1;
          d[o + 2] = v + 2;
          d[o + 3] = 255;
        }
      }
      return d;
    },
  },
  plaster_aged: {
    id: 'plaster_aged',
    category: 'wall',
    width: 256,
    height: 256,
    channels: 4,
    colorSpace: 'srgb',
    seed: 91033,
    generate(seed = 91033) {
      const w = 256, h = 256;
      const d = new Uint8Array(w * h * 4);
      let q = seed >>> 0;
      for (let y = 0; y < h; y++) {
        const stain = Math.sin(y * 0.049) * 8 + Math.cos(y * 0.098) * 5;
        for (let x = 0; x < w; x++) {
          q = (q * 1664525 + 1013904223) >>> 0;
          const g = ((q >>> 24) & 15) - 7;
          const wave = Math.sin(x * 0.049 + y * 0.024) * 6 + stain;
          const o = (y * w + x) * 4;
          d[o] = Math.max(0, Math.min(255, Math.round(226 + wave + g)));
          d[o + 1] = Math.max(0, Math.min(255, Math.round(216 + wave + g)));
          d[o + 2] = Math.max(0, Math.min(255, Math.round(196 + wave + g)));
          d[o + 3] = 255;
        }
      }
      return d;
    },
  },
  tufo_blocks: {
    id: 'tufo_blocks',
    category: 'wall',
    width: 256,
    height: 256,
    channels: 4,
    colorSpace: 'srgb',
    seed: 55109,
    generate(seed = 55109) {
      const w = 256, h = 256;
      const d = new Uint8Array(w * h * 4);
      let q = seed >>> 0;
      for (let y = 0; y < h; y++) {
        const row = y >> 5;
        const yIn = y & 31;
        for (let x = 0; x < w; x++) {
          const xOff = (row & 1) ? 32 : 0;
          const xIn = (x + xOff) & 63;
          const mortar = xIn < 3 || yIn < 3;
          q = (q * 1664525 + 1013904223) >>> 0;
          const pit = ((q >>> 24) < 18) ? -22 : (((q >>> 24) & 15) - 8);
          const o = (y * w + x) * 4;
          if (mortar) {
            d[o] = 148 + pit; d[o + 1] = 138 + pit; d[o + 2] = 118 + pit;
          } else {
            const shade = (((row * 11 + ((x + xOff) >> 6) * 5) & 7) - 3) * 4;
            d[o] = Math.max(0, Math.min(255, 208 + shade + pit));
            d[o + 1] = Math.max(0, Math.min(255, 184 + shade + pit));
            d[o + 2] = Math.max(0, Math.min(255, 134 + shade + pit));
          }
          d[o + 3] = 255;
        }
      }
      return d;
    },
  },
  concrete_streak_alpha: {
    id: 'concrete_streak_alpha',
    category: 'wall',
    width: 256,
    height: 256,
    channels: 4,
    colorSpace: 'srgb',
    seed: 31337,
    generate(seed = 31337) {
      const w = 256, h = 256;
      const d = new Uint8Array(w * h * 4);
      let q = seed >>> 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          q = (q * 1664525 + 1013904223) >>> 0;
          const noise = ((q >>> 24) & 15) - 7;
          const seam = (y & 63) < 2;
          const base = seam ? 110 : 168 + noise;
          const streak = Math.max(0, Math.sin(x * 0.147) * 0.5 + 0.5) * (1 - y / h);
          const alpha = Math.max(40, Math.min(255, Math.round(255 - streak * 150)));
          const o = (y * w + x) * 4;
          d[o] = base; d[o + 1] = base; d[o + 2] = base + 2; d[o + 3] = alpha;
        }
      }
      return d;
    },
  },
};

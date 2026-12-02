// The seeded random generator of the game (mulberry32): the same seed gives the same run everywhere. Apart from core.js so that a worker can use it without the game data.
export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// FNV-1a over UTF-16 code units, preserving the existing asset seed format.
export function hashString(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return hash >>> 0;
}

export function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

export function randomChoice(values) {
  return values[(Math.random() * values.length) | 0];
}

// Ordered weighted choice. The first entry is the historical fallback.
export function weightedChoice(items, fraction) {
  let total = 0;
  for (const [, weight] of items) total += weight;
  let remaining = fraction * total;
  for (const [value, weight] of items) if ((remaining -= weight) <= 0) return value;
  return items[0][0];
}

import { hash3 } from '../geometry/mesh-builder.js';
import { validatePrimitiveRecipe } from '../geometry/primitive-model.js';

const TAU = Math.PI * 2;
const finite = Number.isFinite;
const count = value => Number.isSafeInteger(value) && value > 0 && value <= 128;
const seed = Number.isSafeInteger;
const positive = value => finite(value) && value > 0;
const hex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const pair = check => value => Array.isArray(value) && value.length === 2 && value.every(check);
const baked = value => Array.isArray(value) && value.length > 0;

const hues = {
  paper: ['#e6e3d8', '#cfd6dc', '#d9c9a0'],
  bottle: ['#9ec4d4', '#3f7a5a', '#d8d8d0'],
  can: ['#b8b8b2', '#b3262a', '#2f5f93'],
  butt: ['#e9e5d8'],
  leaf: ['#5f8a3a', '#7aa04a', '#4c7a34'],
  crate: ['#b79a63', '#4f8a4a', '#c0472f'],
  peel: ['#d98a2a', '#e0c13a', '#8a3a2a'],
};

const layerFields = {
  primitives: { parts: baked },
  mound: { count, center: pair(finite), spread: pair(positive), height: positive, base: finite,
    seed, radius: value => pair(positive)(value) && value[0] <= value[1] },
  bottles: { count, center: pair(finite), spread: positive, seed },
  scorch: { seed },
};

function fields(value, checks, path, fail) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(path, 'expected an object');
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(checks, key)) fail(path + '.' + key, 'unknown field');
  }
  for (const [key, valid] of Object.entries(checks)) {
    if (!valid(value[key])) fail(path + '.' + key, 'invalid seeded waste parameter');
  }
}

export function validateSeededWaste(definition, fail) {
  const { geometry } = definition;
  for (const key of ['parameters', 'anchors', 'components']) {
    if (definition[key] !== undefined) fail(key, 'expected a seeded waste profile');
  }
  if (geometry?.kind === 'litter') {
    fields(geometry, { kind: value => value === 'litter', count, seed,
      items: value => baked(value) && value.length <= 128 && value.every(item => Object.hasOwn(hues, item)),
    }, 'geometry', fail);
    return;
  }
  fields(geometry, { kind: value => value === 'heap', layers: value => baked(value) && value.length <= 24,
    palette: value => baked(value) && value.length <= 32 && value.every(entry => Array.isArray(entry) &&
      entry.length === 2 && hex(entry[0]) && positive(entry[1])),
  }, 'geometry', fail);
  for (const [index, layer] of geometry.layers.entries()) {
    const path = 'geometry.layers.' + index;
    if (!Object.hasOwn(layerFields, layer?.kind)) fail(path + '.kind', 'unknown waste layer');
    fields(layer, { kind: value => value === layer.kind, ...layerFields[layer.kind] }, path, fail);
    if (layer.kind === 'primitives') {
      try { validatePrimitiveRecipe(definition.id, layer.parts); }
      catch (error) { fail(path + '.parts', error.message); }
    }
  }
}

function pick(palette, roll) {
  let total = 0;
  for (const [, weight] of palette) total += weight;
  let left = roll * total;
  for (const [color, weight] of palette) if ((left -= weight) <= 0) return color;
  return palette[0][0];
}

function mound(parts, layer, palette) {
  const { seed, center: [ox, oz], spread: [rx, rz], height, base, radius: [low, high] } = layer;
  for (let i = 0; i < layer.count; i++) {
    const a = hash3(seed, i, 1) * TAU, rr = Math.sqrt(hash3(seed, i, 2)) * 0.95;
    const r = low + hash3(seed, i, 3) * (high - low);
    const x = ox + Math.cos(a) * rx * rr, z = oz + Math.sin(a) * rz * rr;
    const y = base + r * 0.65 + height * Math.pow(1 - rr * rr, 0.9);
    parts.push(['lump', x, y, z, r * 1.25, r * 0.72, r * (0.85 + hash3(seed, i, 5) * 0.3),
      pick(palette, hash3(seed, i, 4)), 0, 0.34, 0.55, seed + i]);
  }
}

function bottles(parts, layer) {
  const { center: [ox, oz], spread, seed } = layer;
  const colors = ['#9ec4d4', '#3f7a5a', '#d8d8d0', '#7a4a22'];
  for (let i = 0; i < layer.count; i++) {
    const x = ox + (hash3(seed, i, 7) - 0.5) * spread * 2;
    const z = oz + (hash3(seed, i, 8) - 0.5) * spread, a = hash3(seed, i, 9) * 3;
    const c = Math.cos(a) * 0.1, sn = Math.sin(a) * 0.1;
    parts.push(['face', colors[i % 4],
      [[x - c, 0.05, z - sn - 0.03], [x + c, 0.05, z + sn - 0.03],
        [x + c, 0.05, z + sn + 0.03], [x - c, 0.05, z - sn + 0.03]], 1]);
  }
}

function scorch(parts, { seed }) {
  const rim = [];
  for (let i = 0; i < 10; i++) {
    const a = i * TAU / 10, rr = 2.4 + hash3(seed, i, 3) * 1.0;
    rim.push([Math.cos(a) * rr * 1.15 - 0.1, 0.013, 1.5 + Math.sin(a) * rr * 0.7]);
  }
  parts.push(['face', '#0c0b0a', rim.reverse(), 1]);
}

function quad(x, z, w, d, rotation, color) {
  const c = Math.cos(rotation), s = Math.sin(rotation);
  return ['face', color, [[-w, -d], [w, -d], [w, d], [-w, d]]
    .map(([a, b]) => [x + a * c - b * s, 0.015, z + a * s + b * c]), 1];
}

function litter({ count, items, seed }) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const x = (hash3(i, seed, 5) - 0.5) * 1.6, z = (hash3(i, seed, 6) - 0.5) * 0.9;
    const rotation = hash3(i, seed, 7) * TAU, kind = items[i % items.length];
    const palette = hues[kind], color = palette[i % palette.length];
    switch (kind) {
      case 'paper': parts.push(quad(x, z, 0.1 + hash3(i, 1, 9) * 0.1, 0.07, rotation, color)); break;
      case 'bottle': parts.push(['box', x - 0.1, 0, z - 0.03, x + 0.1, 0.06, z + 0.03, color, 0.8, 1, false]); break;
      case 'can': parts.push(['box', x - 0.04, 0, z - 0.04, x + 0.04, 0.12, z + 0.04, color, 0.8, 1, false]); break;
      case 'butt': parts.push(quad(x, z, 0.022, 0.008, rotation, color)); break;
      case 'leaf': parts.push(quad(x, z, 0.14, 0.1, rotation, color)); break;
      case 'crate': parts.push(['box', x - 0.25, 0, z - 0.17, x + 0.25, 0.2, z + 0.17, color, 0.7, 1]); break;
      case 'peel': parts.push(['lump', x, 0.04, z, 0.1, 0.05, 0.08, color, 0, 0.2, 0.8, i]); break;
    }
  }
  return parts;
}

/** Expand bounded, seeded descriptors into the existing primitive geometry pipeline. */
export function wasteRecipe(profile) {
  if (profile.kind === 'litter') return litter(profile);
  const parts = [];
  for (const layer of profile.layers) {
    switch (layer.kind) {
      case 'primitives': parts.push(...layer.parts); break;
      case 'mound': mound(parts, layer, profile.palette); break;
      case 'bottles': bottles(parts, layer); break;
      case 'scorch': scorch(parts, layer); break;
    }
  }
  return parts;
}

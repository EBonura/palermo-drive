import { isArchitectureGenerator, MAX_ARCHITECTURE_SUPPORTS } from './generators.js';

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const measure = value => Number.isFinite(value) && Math.abs(value) <= 100000;
const positive = value => measure(value) && value > 0;
const nonnegative = value => measure(value) && value >= 0;
const hex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const integer = (min, max) => value => Number.isInteger(value) && value >= min && value <= max;
const optional = valid => value => value === undefined || valid(value);
const range = value => Array.isArray(value) && value.length === 2 && value.every(measure) && value[0] < value[1];
const vector = value => Array.isArray(value) && value.length === 3 && value.every(measure);

function fields(value, checks, path, fail) {
  if (!record(value)) fail(path, 'expected an object');
  for (const key of Object.keys(value)) {
    if (!Object.prototype.hasOwnProperty.call(checks, key)) fail(path + '.' + key, 'unknown field');
  }
  for (const [key, valid] of Object.entries(checks)) {
    if (!valid(value[key])) fail(path + '.' + key, 'invalid architectural dimension or value');
  }
}

const style = { material: value => typeof value === 'string', tint: optional(hex),
  noAo: optional(value => typeof value === 'boolean') };

function sections(profile, fail) {
  for (const part of ['base', 'shaft', 'capital']) {
    const list = part === 'shaft' ? [profile.shaft] : profile[part];
    if (!Array.isArray(list) || list.length > 32) fail('profile.' + part, 'expected at most 32 sections');
    for (const [i, section] of list.entries()) {
      const path = 'profile.' + part + (part === 'shaft' ? '' : '.' + i);
      if (section?.kind === 'box') {
        fields(section, { ...style, kind: value => value === 'box', width: positive,
          bottom: measure, top: measure, depth: range }, path, fail);
        if (section.bottom >= section.top) fail(path + '.top', 'expected a height above the bottom');
      } else {
        fields(section, { ...style, kind: value => value === 'round', lowerRadius: nonnegative,
          upperRadius: nonnegative, bottom: measure, height: positive, segments: integer(3, 256),
          yaw: optional(measure) }, path, fail);
        if (section.upperRadius === 0 && section.lowerRadius === 0) fail(path, 'expected at least one positive radius');
      }
    }
  }
}

function column(profile, fail) {
  fields(profile, { axisDepth: measure, base: Array.isArray, shaft: record, capital: Array.isArray,
    collision: optional(record) }, 'profile', fail);
  sections(profile, fail);
  if (profile.collision) {
    fields(profile.collision, { baseSection: integer(0, profile.base.length - 1) }, 'profile.collision', fail);
    if (profile.base[profile.collision.baseSection].kind !== 'box') {
      fail('profile.collision.baseSection', 'expected a rectangular plinth');
    }
  }
}

function arch(p, fail) {
  fields(p, { radius: positive, spring: measure, bottom: optional(nonnegative),
    wall: value => Array.isArray(value) && value.length === 3 && value.every(measure),
    material: style.material, depth: optional(nonnegative), pointed: optional(value => typeof value === 'boolean'),
    segments: optional(integer(3, 128)) }, 'profile', fail);
  const [left, right, height] = p.wall;
  const crown = p.spring + p.radius * (p.pointed ? 1.45 : 1);
  if (left >= -p.radius || right <= p.radius || p.spring < (p.bottom ?? 0) || height <= crown) {
    fail('profile.wall', 'expected an opening that fits inside the wall');
  }
}

function archedInfill(profile, fail) {
  fields(profile, { layers: value => Array.isArray(value) && value.length > 0 && value.length <= 8 }, 'profile', fail);
  for (const [index, layer] of profile.layers.entries()) {
    const path = 'profile.layers.' + index;
    fields(layer, { ...style, width: positive, height: positive, depth: positive, offset: optional(vector),
      segments: optional(integer(3, 128)) }, path, fail);
    if (layer.height < layer.width / 2) fail(path + '.height', 'expected room for the arch crown');
  }
}

function gableRoof(profile, fail) {
  fields(profile, { width: positive, depth: positive, eave: measure, rise: positive, overhang: nonnegative,
    thickness: positive, endThickness: positive, roof: record, wall: record }, 'profile', fail);
  fields(profile.roof, style, 'profile.roof', fail);
  fields(profile.wall, style, 'profile.wall', fail);
  if (profile.endThickness * 2 >= profile.depth) fail('profile.endThickness', 'expected distinct gable ends');
}

function balcony(p, fail) {
  fields(p, { width: positive, depth: positive, railHeight: positive, slab: record,
    moulding: optional(record), corbels: optional(record), brackets: optional(record), rail: record }, 'profile', fail);
  fields(p.slab, { ...style, thickness: positive }, 'profile.slab', fail);
  if (p.moulding) {
    fields(p.moulding, { ...style, drop: positive, inset: nonnegative, frontInset: nonnegative }, 'profile.moulding', fail);
    if (p.moulding.drop <= p.slab.thickness || p.moulding.inset * 2 >= p.width || p.moulding.frontInset >= p.depth) {
      fail('profile.moulding', 'expected moulding under and within the slab');
    }
  }
  fields(p.rail, { material: style.material, inset: nonnegative, sideInset: optional(nonnegative),
    repeatLength: positive }, 'profile.rail', fail);
  if (p.rail.inset >= p.depth || (p.rail.sideInset ?? p.rail.inset) >= p.width / 2) {
    fail('profile.rail.inset', 'expected rails within the slab');
  }
  if (p.corbels) {
    const c = p.corbels;
    fields(c, { ...style, spacing: positive, edgeInset: nonnegative, halfWidth: positive,
      drop: positive, depthRatio: value => positive(value) && value <= 1 }, 'profile.corbels', fail);
    if (c.drop <= (p.moulding?.drop ?? p.slab.thickness) || c.edgeInset < c.halfWidth || c.edgeInset * 2 >= p.width ||
      Math.round(p.width / c.spacing) > MAX_ARCHITECTURE_SUPPORTS) fail('profile.corbels', 'expected supports to fit below the moulding');
  }
  if (p.brackets) {
    const b = p.brackets;
    fields(b, { ...style, width: positive, height: positive, edgeInset: nonnegative,
      depthRatio: value => positive(value) && value <= 1,
      innerPair: optional(value => nonnegative(value) && value < 1) }, 'profile.brackets', fail);
    if (b.edgeInset < b.width / 2 || b.edgeInset >= p.width / 2) {
      fail('profile.brackets.edgeInset', 'expected brackets to fit within the span');
    }
  }
}

function stairs(p, fail) {
  fields(p, { material: style.material, base: measure,
    flights: optional(value => Array.isArray(value) && value.length > 0 && value.length <= 8),
    layered: optional(record), landing: optional(record), noAo: style.noAo,
    tints: value => Array.isArray(value) && (value.length === 1 || value.length === 2) && value.every(hex) }, 'profile', fail);
  if (!p.flights && !p.layered) fail('profile.flights', 'expected a stair flight');
  const nonzero = value => measure(value) && value !== 0;
  for (const [i, flight] of (p.flights ?? []).entries()) {
    const path = 'profile.flights.' + i;
    fields(flight, { left: measure, right: measure, startY: measure, startZ: measure,
      rise: nonzero, run: nonzero, count: integer(1, 256) }, path, fail);
    const endY = flight.startY + flight.rise * flight.count;
    if (flight.left >= flight.right || Math.min(flight.startY + flight.rise, endY) <= p.base ||
      !measure(endY) || !measure(flight.startZ - flight.run * flight.count)) {
      fail(path, 'expected a flight with nonzero step volumes within the dimension limits');
    }
  }
  if (p.layered) {
    const layer = p.layered;
    fields(layer, { left: measure, right: measure, top: positive, lip: nonnegative, startZ: measure,
      run: positive, spread: nonnegative, count: integer(1, 256) }, 'profile.layered', fail);
    if (layer.left >= layer.right || layer.top * (1 - layer.count / (layer.count + 1)) + layer.lip <= p.base ||
      !measure(layer.startZ + layer.run * layer.count) || !measure(layer.left - layer.spread) || !measure(layer.right + layer.spread)) {
      fail('profile.layered', 'expected overlapping steps within the dimension limits');
    }
  }
  if (p.landing) {
    const l = p.landing;
    fields(l, { left: measure, right: measure, top: measure, near: measure, far: measure }, 'profile.landing', fail);
    if (l.left >= l.right || l.near >= l.far || l.top <= p.base) fail('profile.landing', 'expected a nonzero landing volume');
  }
}

function moulding(profile, fail) {
  const follow = optional(value => typeof value === 'boolean');
  fields(profile, { width: positive, sections: value => Array.isArray(value) && value.length > 0 && value.length <= 32,
    brackets: optional(record) }, 'profile', fail);
  for (const [i, section] of profile.sections.entries()) {
    const path = 'profile.sections.' + i;
    fields(section, { ...style, extend: optional(nonnegative), bottom: measure, top: measure,
      back: measure, front: measure, followFacade: follow }, path, fail);
    if (section.bottom >= section.top || section.back >= section.front) fail(path, 'expected a solid horizontal section');
  }
  if (!profile.brackets) return;
  const bracket = profile.brackets;
  fields(bracket, { ...style, start: nonnegative, endInset: nonnegative, spacing: positive,
    bottom: measure, width: positive, height: positive, depth: positive, followFacade: follow }, 'profile.brackets', fail);
  const span = profile.width - bracket.start - bracket.endInset;
  if (span <= 0 || span / bracket.spacing > MAX_ARCHITECTURE_SUPPORTS) fail('profile.brackets', 'expected a bounded row of supports');
}

const profiles = { column, arch, balcony, stairs, moulding, 'arched-infill': archedInfill, 'gable-roof': gableRoof };

function materialReferences(definition) {
  const p = definition.profile;
  switch (definition.generator) {
    case 'column': return [...p.base.map((s, i) => ['base.' + i, s.material]), ['shaft', p.shaft.material],
      ...p.capital.map((s, i) => ['capital.' + i, s.material])];
    case 'balcony': return ['slab', 'moulding', 'corbels', 'brackets', 'rail'].filter(key => p[key]).map(key => [key, p[key].material]);
    case 'moulding': return [...p.sections.map((section, i) => ['sections.' + i, section.material]),
      ...(p.brackets ? [['brackets', p.brackets.material]] : [])];
    case 'arched-infill': return p.layers.map((layer, index) => ['layers.' + index, layer.material]);
    case 'gable-roof': return [['roof', p.roof.material], ['wall', p.wall.material]];
    default: return [['', p.material]];
  }
}

export function validateArchitecture(definition, fail) {
  if (!isArchitectureGenerator(definition.generator)) fail('generator', 'unknown architecture generator');
  profiles[definition.generator](definition.profile, fail);
  for (const [part, material] of materialReferences(definition)) {
    const field = 'profile.' + (part ? part + '.' : '') + 'material';
    if (!definition.dependencies?.includes(material)) fail(field, 'expected a declared material dependency');
  }
}

export function linkArchitectureMaterials(definition, get, fail) {
  for (const [part, material] of materialReferences(definition)) {
    const target = get(material);
    if (target.category !== 'material' || target.generator !== 'architectural-material') {
      fail('profile.' + (part ? part + '.' : '') + 'material', 'expected an architectural material');
    }
  }
}

export function validateArchitectureMaterial(definition, fail) {
  if (typeof definition.key !== 'string' || !/^[a-z][a-z0-9_-]*$/i.test(definition.key)) {
    fail('key', 'expected the renderer material key');
  }
  if (!hex(definition.color)) fail('color', 'expected a hex RGB preview color');
  if (definition.doubleSided !== undefined && typeof definition.doubleSided !== 'boolean') {
    fail('doubleSided', 'expected a boolean');
  }
}

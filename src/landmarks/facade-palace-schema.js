import { isFiniteTuple, isHexColor, isPositive, validateFields } from '../engine/assets/validation.js';

const painters = new Set(['feTex', 'utTex', 'daTex', 'ziTex', 'brTex']);
const streetPainters = new Set(['boPaint', 'naPaint', 'ltPaint', 'apPaint', 'frPaint']);
const dimensions = new Map([
  ['moveTo', 2], ['lineTo', 2], ['quadraticCurveTo', 4], ['absarc', 5], ['closePath', 0],
]);
const partFields = {
  foundation: ['span', 'top', 'z'],
  panel: ['size', 'at', 'yaw', 'uvScale', 'uvOffset'],
  bounds: ['bounds'],
  box: ['at', 'size', 'pitch'],
  sphere: ['at', 'radius', 'segments'],
  cylinder: ['at', 'upper', 'lower', 'height', 'segments', 'open'],
  balcony: ['asset', 'at'],
  moulding: ['asset', 'span', 'z'],
  extrude: ['at', 'depth', 'path', 'bracket', 'scale', 'yaw', 'curveSegments', 'uv', 'uvScale', 'uvOffset'],
  'fluted-shaft': ['at', 'upper', 'lower', 'height', 'segments', 'uv', 'uvScale', 'uvOffset'],
  'diamond-boss': ['at', 'radius', 'depth', 'scale', 'pitch'],
  'survey-wall': ['edge', 'bottom', 'top', 'uv'],
  'roof-cap': ['outline', 'top', 'offset'],
  'iron-balcony': ['span', 'y', 'depth', 'sideLength', 'spacing', 'drop', 'railHeight', 'corbelTint'],
};
const bounded = value => Number.isFinite(value) && Math.abs(value) <= 100000;
const tuple = (value, length) => isFiniteTuple(value, length) && value.every(bounded);
const positive = value => isPositive(value) && value <= 10000;
const range = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const polygon = value => Array.isArray(value) && value.length >= 6 && value.length <= 512 &&
  value.length % 2 === 0 && value.every(bounded);

function validPath(path) {
  return Array.isArray(path) && path.length >= 2 && path.length <= 128 && path.every(row => {
    if (!Array.isArray(row)) return false;
    const [command, ...args] = row;
    return command === 'absarc' ? tuple(args.slice(0, -1), 5) && args[2] > 0 && typeof args.at(-1) === 'boolean'
      : tuple(args, dimensions.get(command));
  });
}

function validatePart(item, materials, field, fail) {
  const { kind } = item ?? {};
  if (!Object.hasOwn(partFields, kind)) fail(field + '.kind', 'unknown palace part');
  if (kind === 'balcony' || kind === 'moulding') {
    validateFields(item, ['kind', ...partFields[kind]], field, fail);
    validateFields(item.asset, ['id', 'variant'], field + '.asset', fail);
    if (typeof item.asset.id !== 'string' || (item.asset.variant !== undefined && typeof item.asset.variant !== 'string')) {
      fail(field + '.asset', 'expected an architectural asset reference');
    }
  } else {
    validateFields(item, ['kind', 'material', 'tint', 'noAo', ...partFields[kind]], field, fail);
    if (!['foundation', 'roof-cap', 'iron-balcony'].includes(kind) && !materials.has(item.material)) fail(field + '.material', 'unknown palace material');
    if (item.tint !== undefined && !isHexColor(item.tint)) fail(field + '.tint', 'expected an RGB tint');
    if (item.noAo !== undefined && typeof item.noAo !== 'boolean') fail(field + '.noAo', 'expected a boolean');
  }
  for (const [key, count] of [['at', 3], ['uvScale', 2], ['uvOffset', 2], ['span', 2]]) {
    if (partFields[kind].includes(key) && (item[key] !== undefined || key === 'at' || key === 'span') && !tuple(item[key], count)) {
      fail(field + '.' + key, 'expected a bounded tuple');
    }
  }
  for (const key of ['yaw', 'pitch', 'top', 'z']) {
    if ((item[key] !== undefined || kind === 'foundation' && (key === 'top' || key === 'z')) && !bounded(item[key])) {
      fail(field + '.' + key, 'expected a bounded number');
    }
  }
  for (const key of ['radius', 'depth', 'height', 'upper', 'lower']) {
    if (partFields[kind].includes(key) && !positive(item[key])) fail(field + '.' + key, 'expected a positive dimension');
  }
  if (partFields[kind].includes('segments') && !range(item.segments, 3, 128)) fail(field + '.segments', 'expected a bounded segment count');
  if (item.open !== undefined && typeof item.open !== 'boolean') fail(field + '.open', 'expected a boolean');
  if (kind !== 'survey-wall' && item.uv !== undefined && item.uv !== 'keep') fail(field + '.uv', 'unknown UV projection');
  if (item.scale !== undefined && (!tuple(item.scale, 3) || !item.scale.every(positive))) fail(field + '.scale', 'expected a positive scale');
  if (kind === 'bounds') {
    const b = item.bounds;
    if (!tuple(b, 6) || b[0] === b[1] || b[2] === b[3] || b[4] === b[5]) fail(field + '.bounds', 'expected nondegenerate directed bounds');
  }
  if (kind === 'box' || kind === 'panel') {
    if (!tuple(item.size, kind === 'box' ? 3 : 2) || !item.size.every(positive)) fail(field + '.size', 'expected positive dimensions');
  }
  if (kind === 'extrude') {
    if ((item.bracket === undefined) === (item.path === undefined) ||
      (item.path !== undefined && !validPath(item.path)) ||
      (item.bracket !== undefined && (!tuple(item.bracket, 2) || !item.bracket.every(positive)))) {
      fail(field, 'expected one valid shape profile');
    }
    if (item.curveSegments !== undefined && !range(item.curveSegments, 1, 128)) fail(field + '.curveSegments', 'expected bounded curve segments');
  }
  if (kind === 'survey-wall' && (!tuple(item.edge, 4) || (item.edge[0] === item.edge[2] && item.edge[1] === item.edge[3]) ||
    (!bounded(item.bottom) && !['foundation', 'ground-foundation'].includes(item.bottom)) || !bounded(item.top) ||
    (!tuple(item.uv, 2) && !tuple(item.uv, 4)))) fail(field, 'invalid surveyed wall or UV rectangle');
  if (kind === 'roof-cap' && (typeof item.outline !== 'string' || !bounded(item.top) ||
    (item.offset !== undefined && !bounded(item.offset)))) fail(field, 'invalid roof cap');
  if (kind === 'iron-balcony' && (!bounded(item.y) || !positive(item.sideLength) || item.depth <= 0.06 ||
    item.span[1] - item.span[0] <= 0.04 || (item.span[1] - item.span[0]) / (item.spacing ?? 1.2) > 160 ||
    ['spacing', 'drop', 'railHeight'].some(key => item[key] !== undefined && !positive(item[key])) ||
    (item.corbelTint !== undefined && !isHexColor(item.corbelTint)))) fail(field, 'invalid balcony spans or supports');
}

export function validateFacadePalace(palace, fail) {
  validateFields(palace, ['ground', 'height', 'material', 'roof', 'solids', 'frames', 'groups'], 'palace', fail);
  const { ground, height, material, roof, solids, frames, groups } = palace;
  validateFields(ground, ['sample', 'samples', 'offset', 'foundation'], 'palace.ground', fail);
  validateFields(ground.foundation, ['reference', 'offset'], 'palace.ground.foundation', fail);
  if ((ground.sample === undefined) === (ground.samples === undefined) ||
    (ground.sample !== undefined && !tuple(ground.sample, 2)) ||
    (ground.samples !== undefined && ground.samples !== null && (!Array.isArray(ground.samples) ||
      !range(ground.samples.length, 1, 32) || !ground.samples.every(point => tuple(point, 2)))) ||
    !bounded(ground.offset) || !bounded(ground.foundation.offset) ||
    !['base', 'lowest'].includes(ground.foundation.reference)) fail('palace.ground', 'invalid terrain profile');
  validateFields(material, ['key', 'size', 'texture', 'painter', 'drawingScale'], 'palace.material', fail);
  const painted = material.drawingScale === undefined ? painters.has(material.painter)
    : streetPainters.has(material.painter) && positive(material.drawingScale) && material.drawingScale >= 0.25;
  if (typeof material.key !== 'string' || !/^(?:r2p1|p2r)[a-zA-Z0-9]{2,5}$/.test(material.key) || !painted ||
    !tuple(material.size, 2) || !material.size.every(positive) || !tuple(material.texture, 2) ||
    !material.texture.every(value => range(value, 1, 2048))) fail('palace.material', 'invalid palette or facade painter');
  if (roof !== undefined) {
    if (!positive(height) || solids !== undefined) fail('palace.height', 'expected one positive roof height');
    validateFields(roof, ['plan', 'under', 'over', 'tint'], 'palace.roof', fail);
    if ((roof.plan !== undefined && !polygon(roof.plan)) || !bounded(roof.under) || !bounded(roof.over) ||
      roof.under >= roof.over || !isHexColor(roof.tint)) fail('palace.roof', 'invalid roof profile');
  } else {
    if (height !== undefined || !Array.isArray(solids) || !range(solids.length, 1, 8)) fail('palace.solids', 'expected roofed footprint volumes');
    solids.forEach((solid, i) => {
      const field = 'palace.solids.' + i;
      validateFields(solid, ['outline', 'height'], field, fail);
      if (typeof solid.outline !== 'string' || !positive(solid.height)) fail(field, 'invalid roofed footprint volume');
    });
  }
  validateFields(frames, Object.keys(frames ?? {}), 'palace.frames', fail);
  const frameEntries = Object.entries(frames);
  if (!range(frameEntries.length, 1, 64)) fail('palace.frames', 'expected a bounded frame collection');
  for (const [name, spec] of frameEntries) {
    const field = 'palace.frames.' + name;
    validateFields(spec, ['origin', 'normal'], field, fail);
    if (name === 'world' || !/^[a-z][a-z0-9-]*$/.test(name) || !tuple(spec.origin, 2) || !tuple(spec.normal, 2) ||
      Math.abs(Math.hypot(...spec.normal) - 1) > 0.001) fail(field, 'invalid facade frame');
  }
  if (!Array.isArray(groups) || !range(groups.length, 1, 64)) fail('palace.groups', 'expected bounded painter-ordered groups');
  const materials = new Set(['flat', 'rail', material.key]);
  groups.forEach((group, i) => {
    const field = 'palace.groups.' + i;
    validateFields(group, ['frame', 'parts'], field, fail);
    if ((group.frame !== 'world' && !Object.hasOwn(frames, group.frame)) || !Array.isArray(group.parts) || !range(group.parts.length, 1, 256)) {
      fail(field, 'expected a known frame and bounded parts');
    }
    group.parts.forEach((item, index) => {
      const path = `${field}.parts.${index}`;
      validatePart(item, materials, path, fail);
      if (group.frame === 'world' && !['survey-wall', 'roof-cap', 'box', 'cylinder'].includes(item.kind)) {
        fail(path, 'expected a local facade frame for this part');
      }
    });
  });
}

export function linkFacadePalace(definition, get, fail) {
  const outlines = get('landmark-footprints').footprints;
  const solids = new Set((definition.palace.solids ?? []).map(solid => solid.outline));
  if ([...solids].some(id => !Object.hasOwn(outlines, id))) fail('palace.solids', 'unknown footprint');
  for (const group of definition.palace.groups) {
    for (const { kind, asset, outline } of group.parts) {
      if (kind === 'roof-cap' && !solids.has(outline)) fail('palace.groups.parts.outline', 'expected a declared roofed footprint');
      if (!asset) continue;
      const field = 'palace.groups.parts.asset';
      if (!definition.dependencies?.includes(asset.id)) fail(field, 'expected a declared architectural dependency');
      let reference;
      try { reference = get(asset.id, asset.variant); }
      catch { fail(field, 'unknown architectural component or variant'); }
      if (reference?.category !== 'component' || reference.generator !== kind) {
        fail(field, 'unknown architectural component or variant');
      }
    }
  }
}

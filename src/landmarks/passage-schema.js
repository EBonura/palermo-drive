import { isPositive, validateFields } from '../engine/assets/validation.js';

const finite = value => Number.isFinite(value) && Math.abs(value) <= 100000;
const vector = (value, n) => Array.isArray(value) && value.length === n && value.every(finite);
const positiveInt = value => Number.isInteger(value) && value > 0 && value <= 128;
const identifier = value => typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value);
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

export const passagePartFields = {
  architecture: ['asset', 'row', 'span', 'y', 'depth', 'railHeight', 'corbels', 'uvScale', 'uvOffset'],
  'interior-vault': ['at', 'radius', 'length', 'segments', 'uvScale', 'uvOffset'],
  'arch-panel': ['at', 'radius', 'spring', 'segments'],
  'ground-grid': ['origin', 'normal', 'columns', 'length', 'segments', 'lift', 'uvBasis', 'uvMeters'],
};

function reference(asset, field, fail) {
  validateFields(asset, ['id', 'variant'], field, fail);
  if (!identifier(asset.id) || (asset.variant !== undefined && !identifier(asset.variant))) fail(field, 'invalid architectural asset reference');
}

export function validatePassagePart(item, field, fail) {
  if (item.kind === 'architecture') {
    reference(item.asset, field + '.asset', fail);
    if ((item.row !== undefined && !identifier(item.row)) ||
      (item.span !== undefined && (!vector(item.span, 2) || item.span[0] >= item.span[1])) ||
      (item.y !== undefined && !finite(item.y)) || (item.depth !== undefined && !isPositive(item.depth)) ||
      (item.railHeight !== undefined && !isPositive(item.railHeight)) ||
      (item.corbels !== undefined && typeof item.corbels !== 'boolean')) fail(field, 'invalid architectural placement');
  } else if (item.kind === 'ground-grid') {
    if (!vector(item.origin, 2) || !vector(item.normal, 2) || !item.normal.some(Boolean) ||
      !Array.isArray(item.columns) || item.columns.length < 2 || item.columns.length > 32 ||
      !item.columns.every((x, i) => finite(x) && (!i || x > item.columns[i - 1])) ||
      !isPositive(item.length) || !positiveInt(item.segments) || !finite(item.lift) ||
      !vector(item.uvBasis, 2) || !item.uvBasis.some(Boolean) || !isPositive(item.uvMeters)) fail(field, 'invalid terrain-aligned floor grid');
  } else if (!finite(item.radius) || item.radius <= 0 || !positiveInt(item.segments) || item.segments < 3 ||
    (item.kind === 'arch-panel' ? !finite(item.spring) || item.spring < 0 : !isPositive(item.length))) {
    fail(field, 'invalid curved passage geometry');
  }
}

export function validatePassage(passage, fail) {
  validateFields(passage, ['origin', 'normal', 'length', 'arch', 'halfBlock', 'columns', 'rows', 'reverseFirst'], 'passage', fail);
  if (!vector(passage.origin, 2) || !vector(passage.normal, 2) || !passage.normal.some(Boolean) ||
    !isPositive(passage.length) || !isPositive(passage.halfBlock) || typeof passage.reverseFirst !== 'boolean' ||
    !Array.isArray(passage.rows) || !passage.rows.length || passage.rows.length > 16 ||
    !passage.rows.every(identifier) || new Set(passage.rows).size !== passage.rows.length) fail('passage', 'invalid underpass frame or column rows');
  reference(passage.arch, 'passage.arch', fail);
  reference(passage.columns, 'passage.columns', fail);
}

export function linkPassageParts(definition, get, fail) {
  function resolve(asset, field) {
    if (!definition.dependencies?.includes(asset.id)) fail(field, 'expected a declared architectural component');
    let target;
    try {
      target = get(asset.id, asset.variant);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      fail(field, 'expected a declared architectural component or variant');
    }
    if (target.category !== 'component') fail(field, 'expected an architectural component');
    return target;
  }
  function requireRows(model, rows, field) {
    if (model.generator !== 'composition' || model.landmarkLayout !== 'column-rows' ||
      !rows.every(name => model.components.some(group => group.name === name))) fail(field, 'expected authored column rows');
  }
  const { passage } = definition;
  if (passage) {
    const arch = resolve(passage.arch, 'passage.arch');
    if (arch.generator !== 'arch') fail('passage.arch', 'expected an aperture definition');
    requireRows(resolve(passage.columns, 'passage.columns'), passage.rows, 'passage.rows');
  }
  const groups = definition.groups ?? [];
  for (const group of groups) for (const item of group.parts ?? definition.components?.[group.component] ?? []) {
    if (item.kind !== 'architecture') continue;
    const field = 'groups.' + group.name + '.asset';
    const profile = resolve(item.asset, field);
    const fields = ['row', 'span', 'y', 'depth', 'railHeight', 'corbels', 'uvScale', 'uvOffset'];
    const allowed = {
      arch: ['uvScale', 'uvOffset'], composition: ['row'], moulding: ['span'],
      balcony: ['span', 'y', 'depth', 'railHeight', 'corbels'],
    };
    if (!own(allowed, profile.generator) || fields.some(key => (item[key] !== undefined) !== allowed[profile.generator].includes(key))) {
      fail(field, 'placement fields do not match the architectural generator');
    }
    if (profile.generator === 'composition') requireRows(profile, [item.row], field);
  }
}

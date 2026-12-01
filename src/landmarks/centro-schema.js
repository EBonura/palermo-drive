import { isHexColor, isPositive, validateFields } from '../engine/assets/validation.js';

const finite = value => Number.isFinite(value) && Math.abs(value) <= 100000;
const tuple = (value, n) => Array.isArray(value) && value.length === n && value.every(finite);
const identifier = value => typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value);
const boundedCount = value => Number.isInteger(value) && value >= 1 && value <= 128;
const arrayOf = (value, predicate, limit, minimum = 1) => Array.isArray(value) &&
  value.length >= minimum && value.length <= limit && value.every(predicate);
const osm = value => typeof value === 'string' && /^[wr]\d+(?:\.\d+)?$/.test(value);
const wallSegments = value => arrayOf(value, segment => tuple(segment, 4), 256, 0);
const materialKeys = new Set(['ashlar', 'rustic', 'flat', 'marble', 'plaster', 'bronze', 'balus', 'rail', 'lead', 'tile', 'red', 'dark', 'majolica']);

const styles = {
  tint: isHexColor, at: value => tuple(value, 3), pitch: finite, yaw: finite, roll: finite,
  noAo: value => typeof value === 'boolean', yScale: isPositive,
};
const rigid = ['at', 'pitch', 'yaw', 'roll', 'noAo'];
const dimensions = {
  bounds: value => tuple(value, 6) && value[0] !== value[1] && value[2] !== value[3] && value[4] !== value[5],
  size: value => tuple(value, 3) && value.every(isPositive),
  width: isPositive, height: isPositive, depth: isPositive, upper: value => finite(value) && value >= 0,
  lower: value => finite(value) && value >= 0, radius: isPositive, segments: boundedCount,
  bottom: finite, top: finite, left: finite, right: finite, origin: value => tuple(value, 3),
  x: finite, y: finite, z: finite, edge: isPositive, pediment: value => Number.isInteger(value) && value >= 0 && value <= 2,
  profile: value => arrayOf(value, point => tuple(point, 2) && point[0] >= 0, 64, 2),
  outline: value => arrayOf(value, point => tuple(point, 2) || tuple(point, 4), 64, 3),
  wall: value => tuple(value, 3) && value[0] < 0 && value[0] === -value[1] && value[2] > 0,
  span: value => tuple(value, 2) && value[0] < value[1], archCentre: finite, archY: finite,
  arcStart: finite, arcEnd: finite, bands: boundedCount, bottomHalfWidth: isPositive, topHalfWidth: isPositive,
};
const recipeFields = {
  slab: [['bounds'], ['noAo']], box: [['size'], rigid], cylinder: [['upper', 'lower', 'height', 'segments'], rigid],
  sphere: [['radius', 'segments'], [...rigid, 'yScale']], lathe: [['profile', 'segments'], rigid],
  'arched-wall': [['wall', 'opening', 'depth'], []],
  'arched-spandrel': [['span', 'bottom', 'top', 'archCentre', 'archY', 'radius', 'arcStart', 'arcEnd', 'depth'], []],
  'arch-ring': [['origin', 'width', 'height', 'edge', 'depth'], []], arched: [['origin', 'width', 'height', 'depth'], []],
  window: [['origin', 'width', 'height', 'pediment'], []], plate: [['outline', 'z', 'depth'], []],
  disc: [['origin', 'radius', 'depth', 'segments'], []], pilaster: [['x', 'bottom', 'top', 'width', 'depth'], []],
  pediment: [['origin', 'width', 'height', 'depth'], []], ledge: [['left', 'right', 'y', 'height', 'depth'], []],
  balustrade: [['size'], []], 'tapered-roof-face': [['bottom', 'height', 'bottomHalfWidth', 'topHalfWidth', 'bands'], []],
};

function recipes(items, frames, path, fail) {
  if (!Array.isArray(items) || !items.length || items.length > 256) fail(path, 'expected a bounded ordered part list');
  for (const [i, recipe] of items.entries()) {
    const field = path + '.' + i;
    const kind = recipe?.kind;
    if (!Object.prototype.hasOwnProperty.call(recipeFields, kind)) fail(field + '.kind', 'unknown central landmark primitive');
    const [required, optional] = recipeFields[kind];
    validateFields(recipe, ['kind', 'material', 'frame', 'tint', ...required, ...optional], field, fail);
    if (!materialKeys.has(recipe.material) || (kind === 'balustrade' && recipe.material !== 'balus')) fail(field + '.material', 'unknown material for this primitive');
    if (recipe.frame !== undefined && !frames.has(recipe.frame)) fail(field + '.frame', 'unknown local frame');
    for (const name of required) {
      const value = recipe[name];
      if (name === 'opening') {
        validateFields(value, ['width', 'height'], field + '.opening', fail);
        if (![value.width, value.height].every(isPositive) || value.width >= recipe.wall[1] * 2 || value.height >= recipe.wall[2] ||
          value.height <= value.width / 2) fail(field + '.opening', 'expected a round arch within its wall bounds');
      } else {
        const valid = kind === 'balustrade' && name === 'size' ? tuple(value, 2) && value.every(isPositive) : dimensions[name](value);
        if (!valid) fail(field + '.' + name, 'invalid primitive dimension');
      }
    }
    if (kind === 'cylinder' && recipe.upper + recipe.lower === 0) fail(field, 'expected at least one nonzero radius');
    for (const name of ['tint', ...optional]) {
      if (recipe[name] !== undefined && !styles[name](recipe[name])) fail(field + '.' + name, 'invalid primitive style or transform');
    }
  }
}

export function validateCentroPackage(model, fail) {
  validateFields(model, ['footprint', 'centre', 'normal', 'texture', 'frames', 'groups', 'components', 'passage'], 'centro', fail);
  if (!osm(model.footprint) || !tuple(model.centre, 2) || !tuple(model.normal, 2) || !model.normal.some(Boolean)) {
    fail('centro', 'expected a streamed footprint and a nonzero model frame');
  }
  const { passage, texture } = model;
  validateFields(passage, ['name', 'origin', 'radius', 'skipIds', 'dropWalls', 'walls'], 'centro.passage', fail);
  if (typeof passage.name !== 'string' || !passage.name.trim() || !tuple(passage.origin, 2) || !isPositive(passage.radius) ||
    !arrayOf(passage.skipIds, osm, 32, 0) || !arrayOf(passage.dropWalls, osm, 32) || !wallSegments(passage.walls) ||
    !passage.dropWalls.includes(model.footprint)) fail('centro.passage', 'expected a linked world passage descriptor');
  validateFields(texture, ['key', 'size', 'scale', 'doubleSided'], 'centro.texture', fail);
  if (texture.key !== 'majolica' || !tuple(texture.size, 2) || !texture.size.every(n => Number.isInteger(n) && n > 0 && n <= 2048) ||
    !tuple(texture.scale, 2) || !texture.scale.every(isPositive) || typeof texture.doubleSided !== 'boolean') {
    fail('centro.texture', 'expected a bounded painted tile material profile');
  }
  const frames = new Set();
  validateFields(model.frames, Object.keys(model.frames ?? {}), 'centro.frames', fail);
  if (Object.keys(model.frames).length > 128) fail('centro.frames', 'too many local frames');
  for (const [name, frame] of Object.entries(model.frames)) {
    const path = 'centro.frames.' + name;
    validateFields(frame, ['yaw', 'offset', 'shifts'], path, fail);
    if (!identifier(name) || (frame.yaw !== undefined && !finite(frame.yaw)) ||
      (frame.offset !== undefined && !tuple(frame.offset, 3)) ||
      (frame.shifts !== undefined && !arrayOf(frame.shifts, value => tuple(value, 3), 4))) fail(path, 'invalid local frame transforms');
    frames.add(name);
  }
  validateFields(model.components, Object.keys(model.components ?? {}), 'centro.components', fail);
  if (Object.keys(model.components).length > 32) fail('centro.components', 'too many local components');
  for (const [name, items] of Object.entries(model.components)) {
    if (!identifier(name)) fail('centro.components.' + name, 'invalid component name');
    recipes(items, frames, 'centro.components.' + name, fail);
  }
  if (!Array.isArray(model.groups) || !model.groups.length || model.groups.length > 64) fail('centro.groups', 'expected bounded named groups');
  const names = new Set();
  for (const [i, group] of model.groups.entries()) {
    const field = 'centro.groups.' + i;
    validateFields(group, ['name', 'yaw', 'parts', 'component'], field, fail);
    if (!identifier(group.name) || names.has(group.name) || (group.yaw !== undefined && !finite(group.yaw))) {
      fail(field + '.name', 'invalid or duplicate group');
    }
    names.add(group.name);
    if ((group.parts === undefined) === (group.component === undefined)) fail(field, 'expected parts or a shared component');
    if (group.parts !== undefined) recipes(group.parts, frames, field + '.parts', fail);
    else if (!identifier(group.component) || !Object.prototype.hasOwnProperty.call(model.components, group.component)) {
      fail(field + '.component', 'unknown component');
    }
  }
}

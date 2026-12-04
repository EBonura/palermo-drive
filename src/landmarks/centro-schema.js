import { validateRadialFountain } from './fountain-schema.js';
import { isAssetCoordinate as finite, isAssetCoordinateTuple as tuple, isHexColor, isPositive, validateFields } from '../engine/assets/validation.js';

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
const vertexIndex = value => Number.isSafeInteger(value) && value >= 0 && value <= 65535;
const texturePainters = new Set(['majolica', 'teWing', 'teDome', 'teInscr', 'scWall']);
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
  steps: boundedCount, flutes: boundedCount, recess: isPositive, landing: finite, alternateTint: isHexColor,
  cloak: isHexColor, path: value => arrayOf(value, point => tuple(point, 3), 256, 2),
  rectangle: value => tuple(value, 4) && value[0] < value[1] && value[2] < value[3],
  triangles: value => arrayOf(value, triangle => arrayOf(triangle, point => tuple(point, 3), 3, 3), 256),
  indices: value => arrayOf(value, vertexIndex, 256, 3), openEdges: value => arrayOf(value, vertexIndex, 256, 0),
  heightScale: isPositive, endPilaster: value => typeof value === 'boolean', order: identifier, capY: finite, capTint: isHexColor,
};
styles.uvOffset = value => tuple(value, 2);
styles.uvScale = value => tuple(value, 2) && value.every(isPositive);
styles.roof = value => value && Object.keys(value).every(key => ['eaves', 'apex', 'tint'].includes(key)) &&
  finite(value.eaves) && finite(value.apex) && value.apex > value.eaves && isHexColor(value.tint);
const recipeFields = {
  slab: [['bounds'], ['noAo']], box: [['size'], rigid], cylinder: [['upper', 'lower', 'height', 'segments'], rigid],
  sphere: [['radius', 'segments'], [...rigid, 'yScale']], lathe: [['profile', 'segments'], [...rigid, 'uvScale']],
  'arched-wall': [['wall', 'opening', 'depth'], []],
  'arched-spandrel': [['span', 'bottom', 'top', 'archCentre', 'archY', 'radius', 'arcStart', 'arcEnd', 'depth'], []],
  'arch-ring': [['origin', 'width', 'height', 'edge', 'depth'], []], arched: [['origin', 'width', 'height', 'depth'], []],
  window: [['origin', 'width', 'height', 'pediment'], []], plate: [['outline', 'z', 'depth'], []],
  disc: [['origin', 'radius', 'depth', 'segments'], []], pilaster: [['x', 'bottom', 'top', 'width', 'depth'], []],
  pediment: [['origin', 'width', 'height', 'depth'], []], ledge: [['left', 'right', 'y', 'height', 'depth'], []],
  balustrade: [['size'], []], 'tapered-roof-face': [['bottom', 'height', 'bottomHalfWidth', 'topHalfWidth', 'bands'], []],
  panel: [['width', 'height'], [...rigid, 'uvScale', 'uvOffset']], figure: [['height', 'cloak'], ['at']],
  'triangular-pediment': [['origin', 'width', 'height', 'depth'], []], 'hipped-roof': [['rectangle', 'y', 'height'], []],
  'roof-triangles': [['triangles'], []], 'fluted-shaft': [['upper', 'lower', 'height', 'flutes', 'recess'], ['at']],
  tube: [['radius', 'path'], []], 'stair-flight': [['bounds', 'steps', 'landing', 'alternateTint'], []],
  'footprint-colonnade': [['indices', 'openEdges', 'bottom', 'top', 'heightScale', 'endPilaster', 'order', 'capY', 'capTint'], ['roof']],
};

function recipes(items, frames, materials, model, path, fail) {
  if (!Array.isArray(items) || !items.length || items.length > 256) fail(path, 'expected a bounded ordered part list');
  for (const [i, recipe] of items.entries()) {
    const field = path + '.' + i;
    const kind = recipe?.kind;
    if (!Object.prototype.hasOwnProperty.call(recipeFields, kind)) fail(field + '.kind', 'unknown central landmark primitive');
    const [required, optional] = recipeFields[kind];
    validateFields(recipe, ['kind', 'material', 'frame', 'tint', ...required, ...optional], field, fail);
    if (!materials.has(recipe.material) || (kind === 'balustrade' && recipe.material !== 'balus')) fail(field + '.material', 'unknown material for this primitive');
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
    if (kind === 'fluted-shaft' && (recipe.flutes < 3 || recipe.recess >= Math.min(recipe.upper, recipe.lower))) fail(field, 'invalid flute depth or count');
    if (kind === 'footprint-colonnade' && (!model.footprint || !Object.hasOwn(model.orders ?? {}, recipe.order) ||
      recipe.openEdges.some(index => index >= recipe.indices.length))) fail(field, 'invalid facade perimeter or order');
    for (const name of ['tint', ...optional]) {
      if (recipe[name] !== undefined && !styles[name](recipe[name])) fail(field + '.' + name, 'invalid primitive style or transform');
    }
  }
}

export function validateCentroPackage(model, fail) {
  if (model?.fountain) return validateRadialFountain(model, fail);
  validateFields(model, ['footprint', 'ground', 'centre', 'normal', 'texture', 'textures', 'orders', 'frames', 'groups', 'components', 'passage'], 'centro', fail);
  if ((model.footprint !== undefined && !osm(model.footprint)) || !tuple(model.centre, 2) || !tuple(model.normal, 2) || !model.normal.some(Boolean) ||
      (model.ground !== undefined && (model.ground !== 'footprint-min' || !model.footprint))) {
    fail('centro', 'expected a streamed footprint and a nonzero model frame');
  }
  const { passage } = model;
  if (passage !== undefined) {
    validateFields(passage, ['name', 'origin', 'radius', 'skipIds', 'dropWalls', 'walls'], 'centro.passage', fail);
    if (typeof passage.name !== 'string' || !passage.name.trim() || !tuple(passage.origin, 2) || !isPositive(passage.radius) ||
      !arrayOf(passage.skipIds, osm, 32, 0) || !arrayOf(passage.dropWalls, osm, 32) || !wallSegments(passage.walls) ||
      !passage.dropWalls.includes(model.footprint)) fail('centro.passage', 'expected a linked world passage descriptor');
  }
  if (model.texture && model.textures || model.textures !== undefined && !arrayOf(model.textures, value => !!value, 16)) {
    fail('centro.textures', 'expected one bounded texture list');
  }
  const materials = new Set(materialKeys);
  materials.delete('majolica');
  for (const texture of model.textures ?? (model.texture ? [model.texture] : [])) {
    validateFields(texture, ['key', 'size', 'scale', 'doubleSided'], 'centro.texture', fail);
    if (!texturePainters.has(texture.key) || materials.has(texture.key) || !tuple(texture.size, 2) ||
      !texture.size.every(n => Number.isInteger(n) && n > 0 && n <= 2048) || !tuple(texture.scale, 2) ||
      !texture.scale.every(isPositive) || texture.doubleSided !== undefined && typeof texture.doubleSided !== 'boolean') {
      fail('centro.texture', 'expected a unique painted material with bounded dimensions');
    }
    materials.add(texture.key);
  }
  for (const [name, order] of Object.entries(model.orders ?? {})) {
    const path = 'centro.orders.' + name;
    validateFields(order, ['width', 'minimumWidth', 'textureHeight', 'pilasters', 'courses'], path, fail);
    const strip = (row, n) => Array.isArray(row) && row.length === n && row.slice(0, -1).every(finite) && isHexColor(row.at(-1));
    if (!identifier(name) || ![order.width, order.minimumWidth, order.textureHeight].every(isPositive) ||
      !arrayOf(order.pilasters, row => strip(row, 7), 16) || !arrayOf(order.courses, row => strip(row, 6), 16)) fail(path, 'invalid facade order');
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
    recipes(items, frames, materials, model, 'centro.components.' + name, fail);
  }
  if (!Array.isArray(model.groups) || !model.groups.length || model.groups.length > 64) fail('centro.groups', 'expected bounded named groups');
  const names = new Set();
  for (const [i, group] of model.groups.entries()) {
    const field = 'centro.groups.' + i;
    validateFields(group, ['name', 'yaw', 'parts', 'component', 'instances', 'radial', 'linear'], field, fail);
    if (!identifier(group.name) || names.has(group.name) || (group.yaw !== undefined && !finite(group.yaw))) {
      fail(field + '.name', 'invalid or duplicate group');
    }
    names.add(group.name);
    if ([group.instances, group.radial, group.linear].filter(value => value !== undefined).length > 1) {
      fail(field, 'expected a single placement layout');
    }
    if (group.linear !== undefined) {
      const { start, end, count, yaw } = group.linear;
      validateFields(group.linear, ['start', 'end', 'count', 'yaw'], field + '.linear', fail);
      if (!tuple(start, 3) || !tuple(end, 3) || start.every((v, i) => v === end[i]) ||
        !boundedCount(count) || count < 2 || (yaw !== undefined && !finite(yaw))) fail(field + '.linear', 'invalid row of repeated parts');
    }
    if (group.instances !== undefined) {
      if (!arrayOf(group.instances, instance => {
        validateFields(instance, ['at', 'yaw', 'scale'], field + '.instances', fail);
        return tuple(instance.at, 3) && (instance.yaw === undefined || finite(instance.yaw)) &&
          (instance.scale === undefined || isPositive(instance.scale));
      }, 256)) fail(field + '.instances', 'expected a bounded placement list');
    }
    if (group.radial !== undefined) {
      const { centre, count, radius, start } = group.radial;
      validateFields(group.radial, ['centre', 'count', 'radius', 'start'], field + '.radial', fail);
      if (!tuple(centre, 3) || !boundedCount(count) || !finite(radius) || radius < 0 ||
        (start !== undefined && !finite(start))) fail(field + '.radial', 'invalid radial layout');
    }
    if ((group.parts === undefined) === (group.component === undefined)) fail(field, 'expected parts or a shared component');
    if (group.parts !== undefined) recipes(group.parts, frames, materials, model, field + '.parts', fail);
    else if (!identifier(group.component) || !Object.prototype.hasOwnProperty.call(model.components, group.component)) {
      fail(field + '.component', 'unknown component');
    }
  }
}

import { isFiniteTuple, isHexColor, isPositive, validateFields } from '../engine/assets/validation.js';

const painters = new Set(['santa-ninfa', 'san-matteo', 'sant-anna', 'la-gancia']);
const materials = new Set(['flat', 'stone', 'dark']);
const ornamentFields = {
  bounds: ['bounds'], box: ['at', 'size', 'roll'], cylinder: ['at', 'upper', 'lower', 'height', 'segments'],
  pyramid: ['at', 'size'], sphere: ['at', 'radius', 'segments', 'stretchY'], statue: ['at', 'height'],
};
const bounded = value => Number.isFinite(value) && Math.abs(value) <= 100000;
const tuple = (value, length) => isFiniteTuple(value, length) && value.every(bounded);
const dimension = value => isPositive(value) && value <= 1000;
const segments = value => Number.isSafeInteger(value) && value >= 3 && value <= 128;

function validateOrnament(ornament, path, fail) {
  const { kind } = ornament ?? {};
  if (!Object.hasOwn(ornamentFields, kind)) fail(path + '.kind', 'unknown church ornament');
  validateFields(ornament, ['kind', 'material', 'tint', 'noAo', ...ornamentFields[kind]], path, fail);
  if (!materials.has(ornament.material)) fail(path + '.material', 'expected a shared ornament material');
  if (!isHexColor(ornament.tint) || (ornament.noAo !== undefined && typeof ornament.noAo !== 'boolean')) {
    fail(path, 'expected a tint and optional boolean ambient occlusion override');
  }
  if (kind === 'bounds') {
    const b = ornament.bounds;
    if (!tuple(b, 6) || b[0] === b[1] || b[2] === b[3] || b[4] === b[5]) fail(path + '.bounds', 'expected a nondegenerate box');
    return;
  }
  if (!tuple(ornament.at, 3)) fail(path + '.at', 'expected local X/Y/Z coordinates');
  if ((kind === 'box' || kind === 'pyramid') && (!tuple(ornament.size, 3) || !ornament.size.every(dimension))) {
    fail(path + '.size', 'expected positive bounded dimensions');
  }
  if (ornament.roll !== undefined && !bounded(ornament.roll)) fail(path + '.roll', 'expected a finite rotation');
  if ((kind === 'cylinder' || kind === 'sphere') && !segments(ornament.segments)) fail(path + '.segments', 'expected bounded segment count');
  if (kind === 'cylinder' && ![ornament.upper, ornament.lower, ornament.height].every(dimension)) {
    fail(path, 'expected positive bounded cylinder dimensions');
  }
  if (kind === 'sphere' && ![ornament.radius, ornament.stretchY].every(dimension)) fail(path, 'expected positive sphere dimensions');
  if (kind === 'statue' && !dimension(ornament.height)) fail(path + '.height', 'expected a positive height');
}

export function validatePaintedChurch(church, fail) {
  validateFields(church, ['key', 'facade', 'outline', 'origin', 'normal', 'eaves', 'nave', 'wall', 'seed', 'ornaments'], 'church', fail);
  const { key, facade, outline, origin, normal, eaves, nave, wall, seed, ornaments } = church;
  if (typeof key !== 'string' || !/^[a-z][a-zA-Z0-9]{0,20}$/.test(key)) fail('church.key', 'expected a valid material prefix');
  if (!Array.isArray(outline) || outline.length < 6 || outline.length > 512 || outline.length % 2 !== 0 || !outline.every(bounded)) {
    fail('church.outline', 'expected a bounded flat X/Z polygon');
  }
  if (!tuple(origin, 2) || !tuple(normal, 2) || Math.abs(Math.hypot(...normal) - 1) > 0.001) {
    fail('church.origin', 'expected an origin and normalized facade normal');
  }
  if (!dimension(eaves) || !Number.isSafeInteger(seed)) fail('church', 'expected positive eaves and an integer paint seed');
  validateFields(nave, ['top', 'halfWidth', 'back', 'rise'], 'church.nave', fail);
  if (![nave.top, nave.halfWidth, nave.rise].every(dimension) || nave.top < eaves || !bounded(nave.back) || nave.back >= -1.6) {
    fail('church.nave', 'expected a nave extending behind the facade');
  }
  validateFields(wall, ['base', 'trim', 'foot'], 'church.wall', fail);
  if (![wall.base, wall.trim, wall.foot].every(isHexColor)) fail('church.wall', 'expected a three-color wall palette');
  validateFields(facade, ['painter', 'width', 'height', 'texture', 'path'], 'church.facade', fail);
  if (!painters.has(facade.painter) || ![facade.width, facade.height].every(dimension) ||
    !tuple(facade.texture, 2) || !facade.texture.every(value => Number.isSafeInteger(value) && value > 0 && value <= 2048)) {
    fail('church.facade', 'expected a known procedural paint and positive bounded dimensions');
  }
  const path = facade.path;
  if (!Array.isArray(path) || path.length < 4 || path.length > 128 || !path.every((row, i) =>
    Array.isArray(row) && (i === 0 ? row[0] === 'moveTo' : ['lineTo', 'bezierCurveTo'].includes(row[0])) &&
    tuple(row.slice(1), row[0] === 'bezierCurveTo' ? 6 : 2))) fail('church.facade.path', 'invalid closed facade profile');
  if (path[0][1] !== path.at(-1).at(-2) || path[0][2] !== path.at(-1).at(-1)) {
    fail('church.facade.path', 'the facade profile must close at its first point');
  }
  if (!Array.isArray(ornaments) || !ornaments.length || ornaments.length > 256) fail('church.ornaments', 'expected bounded ornaments');
  ornaments.forEach((ornament, i) => validateOrnament(ornament, `church.ornaments.${i}`, fail));
}

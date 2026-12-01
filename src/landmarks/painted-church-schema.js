import { isFiniteTuple, isHexColor, isPositive, validateFields } from '../engine/assets/validation.js';

const painters = new Set(['santa-ninfa', 'san-matteo', 'sant-anna', 'la-gancia',
  'san-nicolo-tolentino', 'san-mattia-crociferi', 'sant-antonio-abate', 'santa-maria-valverde']);
const materials = new Set(['flat', 'stone', 'dark', 'tufa', 'bronze', 'anRail']);
const pathSizes = { moveTo: 2, lineTo: 2, bezierCurveTo: 6, quadraticCurveTo: 4 };
const frameSizes = { translate: 3, yaw: 1, roll: 1 };
const ornamentFields = {
  bounds: ['bounds'], box: ['at', 'size', 'roll'], cylinder: ['at', 'upper', 'lower', 'height', 'segments'],
  pyramid: ['at', 'size'], sphere: ['at', 'radius', 'segments', 'stretchY'], statue: ['at', 'height'],
  panel: ['size', 'uvScale'], extrude: ['path', 'holes', 'depth', 'curveSegments'], prism: ['outline', 'bottom', 'top'],
};
const bounded = value => Number.isFinite(value) && Math.abs(value) <= 100000;
const tuple = (value, length) => isFiniteTuple(value, length) && value.every(bounded);
const dimension = value => isPositive(value) && value <= 1000;
const segments = value => Number.isSafeInteger(value) && value >= 3 && value <= 128;
const polygon = value => Array.isArray(value) && value.length >= 6 && value.length <= 512 &&
  value.length % 2 === 0 && value.every(bounded);

function validPath(path) {
  return Array.isArray(path) && path.length >= 1 && path.length <= 128 && path.every(row => {
    if (!Array.isArray(row)) return false;
    const [command, ...args] = row;
    return command === 'absarc' ? tuple(args.slice(0, -1), 5) && args[2] > 0 && typeof args.at(-1) === 'boolean'
      : Object.hasOwn(pathSizes, command) && tuple(args, pathSizes[command]);
  });
}

function validateOrnament(ornament, path, fail) {
  const { kind } = ornament ?? {};
  if (!Object.hasOwn(ornamentFields, kind)) fail(path + '.kind', 'unknown church ornament');
  validateFields(ornament, ['kind', 'material', 'tint', 'noAo', 'frame', ...ornamentFields[kind]], path, fail);
  if (!materials.has(ornament.material)) fail(path + '.material', 'expected a shared ornament material');
  if (!isHexColor(ornament.tint) || (ornament.noAo !== undefined && typeof ornament.noAo !== 'boolean')) {
    fail(path, 'expected a tint and optional boolean ambient occlusion override');
  }
  if (ornament.frame !== undefined && (!Array.isArray(ornament.frame) || ornament.frame.length > 8 ||
    !ornament.frame.every(row => Array.isArray(row) && Object.hasOwn(frameSizes, row[0]) && tuple(row.slice(1), frameSizes[row[0]])))) {
    fail(path + '.frame', 'invalid ordered local transforms');
  }
  if (kind === 'bounds') {
    const b = ornament.bounds;
    if (!tuple(b, 6) || b[0] === b[1] || b[2] === b[3] || b[4] === b[5]) fail(path + '.bounds', 'expected a nondegenerate box');
    return;
  }
  if (ornamentFields[kind].includes('at') && !tuple(ornament.at, 3)) fail(path + '.at', 'expected local X/Y/Z coordinates');
  if ((kind === 'box' || kind === 'pyramid') && (!tuple(ornament.size, 3) || !ornament.size.every(dimension))) {
    fail(path + '.size', 'expected positive bounded dimensions');
  }
  if (ornament.roll !== undefined && !bounded(ornament.roll)) fail(path + '.roll', 'expected a finite rotation');
  if ((kind === 'cylinder' || kind === 'sphere') && !segments(ornament.segments)) fail(path + '.segments', 'expected bounded segment count');
  if (kind === 'cylinder' && ![ornament.upper, ornament.lower, ornament.height].every(dimension)) {
    fail(path, 'expected positive bounded cylinder dimensions');
  }
  if (kind === 'sphere' && (!dimension(ornament.radius) || !dimension(ornament.stretchY ?? 1))) fail(path, 'expected positive sphere dimensions');
  if (kind === 'statue' && !dimension(ornament.height)) fail(path + '.height', 'expected a positive height');
  if (kind === 'panel' && (!tuple(ornament.size, 2) || !ornament.size.every(dimension) || !tuple(ornament.uvScale, 2))) {
    fail(path, 'expected panel dimensions and UV scale');
  }
  if (kind === 'extrude' && (!dimension(ornament.depth) || !validPath(ornament.path) ||
    (ornament.holes !== undefined && (!Array.isArray(ornament.holes) || ornament.holes.length > 8 || !ornament.holes.every(validPath))) ||
    (ornament.curveSegments !== undefined && !segments(ornament.curveSegments)))) fail(path, 'invalid extruded ornament');
  if (kind === 'prism' && (!polygon(ornament.outline) || !bounded(ornament.top) ||
    (ornament.bottom !== 'terrain-foot' && (!bounded(ornament.bottom) || ornament.bottom >= ornament.top)))) fail(path, 'invalid ornament volume');
}

export function validatePaintedChurch(church, fail) {
  validateFields(church, ['key', 'facade', 'outline', 'origin', 'normal', 'eaves', 'nave', 'wall', 'seed', 'ornaments',
    'terrainSamples', 'sidePainter', 'terrace', 'extraSolids'], 'church', fail);
  const { key, facade, outline, origin, normal, eaves, nave, wall, seed, ornaments, terrainSamples, sidePainter, terrace, extraSolids } = church;
  if (typeof key !== 'string' || !/^[a-z][a-zA-Z0-9]{0,20}$/.test(key)) fail('church.key', 'expected a valid material prefix');
  if (!polygon(outline) && !(typeof outline === 'string' && /^osm[WR]\d+/u.test(outline))) {
    fail('church.outline', 'expected a bounded flat X/Z polygon or footprint key');
  }
  if (!tuple(origin, 2) || !tuple(normal, 2) || Math.abs(Math.hypot(...normal) - 1) > 0.001) {
    fail('church.origin', 'expected an origin and normalized facade normal');
  }
  if (!dimension(eaves) || !Number.isSafeInteger(seed)) fail('church', 'expected positive eaves and an integer paint seed');
  if (terrainSamples !== undefined && (!Array.isArray(terrainSamples) || !terrainSamples.length || terrainSamples.length > 32 ||
    !terrainSamples.every(point => tuple(point, 2)))) fail('church.terrainSamples', 'expected facade-local terrain probes');
  if (nave !== undefined) {
    validateFields(nave, ['top', 'halfWidth', 'back', 'rise', 'bounds', 'quarterTurn'], 'church.nave', fail);
    const bounds = nave.bounds;
    const valid = bounds === undefined ? dimension(nave.halfWidth) && bounded(nave.back) && nave.back < -1.6 &&
      nave.quarterTurn === undefined && nave.top >= eaves
      : tuple(bounds, 4) && bounds[0] < bounds[1] && bounds[2] > bounds[3] && bounds[2] < 0 &&
        nave.halfWidth === undefined && nave.back === undefined && nave.top > eaves &&
        (nave.quarterTurn === undefined || typeof nave.quarterTurn === 'boolean');
    if (!dimension(nave.top) || !dimension(nave.rise) || !valid) fail('church.nave', 'expected a nave extending behind the facade');
  }
  const pilastered = wall?.style === 'pilastered';
  const palette = pilastered ? ['base', 'trim', 'highlight'] : ['base', 'trim', 'foot'];
  validateFields(wall, pilastered ? ['style', ...palette] : palette, 'church.wall', fail);
  if (!palette.every(key => isHexColor(wall[key]))) fail('church.wall', 'expected a three-color wall palette');
  if (nave?.bounds && !pilastered) fail('church.nave', 'offset naves require a pilastered wall palette');
  if (sidePainter !== undefined && sidePainter !== 'antonio-side') fail('church.sidePainter', 'unknown painted side');
  if (terrace !== undefined) {
    validateFields(terrace, ['setback', 'lift', 'railing'], 'church.terrace', fail);
    if (!dimension(terrace.setback) || !dimension(terrace.lift) || terrace.railing !== 'antonio-rail') fail('church.terrace', 'invalid raised facade');
  }
  if (extraSolids !== undefined) {
    if (!Array.isArray(extraSolids) || extraSolids.length > 16) fail('church.extraSolids', 'expected bounded occluders');
    extraSolids.forEach((solid, i) => {
      const field = 'church.extraSolids.' + i;
      validateFields(solid, ['outline', 'height'], field, fail);
      if (!polygon(solid.outline) || !dimension(solid.height)) fail(field, 'invalid occluder polygon or height');
    });
  }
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

export function linkPaintedChurch({ church, dependencies }, get, fail) {
  if (typeof church.outline === 'string' && (!dependencies?.includes('landmark-footprints') ||
    !Object.hasOwn(get('landmark-footprints').footprints, church.outline))) fail('church.outline', 'expected a known footprint dependency');
}

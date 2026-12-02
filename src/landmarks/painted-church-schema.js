import { hasOwn, isFiniteTuple, isHexColor, isPositive, validateFields } from '../engine/assets/validation.js';

const painters = new Set(['santa-ninfa', 'san-matteo', 'sant-anna', 'la-gancia',
  'san-nicolo-tolentino', 'san-mattia-crociferi', 'sant-antonio-abate', 'santa-maria-valverde',
  'san-giorgio-genovesi', 'santa-maria-nova', 'sant-eulalia-catalani', 'san-sebastiano',
  'sant-orsola', 'madonna-del-lume', 'sant-antonio-padova', 'santa-maria-grotta-cassaro']);
const materials = new Set(['flat', 'stone', 'dark', 'tufa', 'bronze', 'marble', 'tile', 'balus', 'lead', 'rail']);
const pathSizes = { moveTo: 2, lineTo: 2, bezierCurveTo: 6, quadraticCurveTo: 4 };
const frameSizes = { translate: 3, yaw: 1, roll: 1, world: 4 };
const ornamentFields = {
  bounds: ['bounds', 'uvHeight', 'height'], box: ['at', 'size', 'roll'], cylinder: ['at', 'upper', 'lower', 'height', 'segments'],
  pyramid: ['at', 'size'], sphere: ['at', 'radius', 'segments', 'stretchY', 'stretchZ'], statue: ['at', 'height'],
  panel: ['size', 'uvScale'], extrude: ['at', 'path', 'holes', 'depth', 'curveSegments'], prism: ['outline', 'bottom', 'top'],
  cone: ['radius', 'height', 'segments'], gable: ['wall', 'width', 'depth', 'top', 'rise', 'overhang', 'wallTint'],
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
      : hasOwn(pathSizes, command) && tuple(args, pathSizes[command]);
  });
}

function validFrame(steps, depth = 0) {
  return Array.isArray(steps) && steps.length <= 8 && steps.every((row, i) => {
    if (!Array.isArray(row)) return false;
    const [command, ...args] = row;
    if (command === 'compose') return depth < 3 && args.length > 0 && validFrame(args, depth + 1);
    if (command === 'world' && (depth > 0 || i !== 0 || Math.abs(Math.hypot(args[2], args[3]) - 1) > 0.001)) return false;
    return hasOwn(frameSizes, command) && tuple(args, frameSizes[command]);
  });
}

function validateOrnament(ornament, path, materialKeys, fail) {
  const { kind } = ornament ?? {};
  if (!hasOwn(ornamentFields, kind)) fail(path + '.kind', 'unknown church ornament');
  validateFields(ornament, ['kind', 'material', 'tint', 'noAo', 'frame', ...ornamentFields[kind]], path, fail);
  if (!materialKeys.has(ornament.material)) fail(path + '.material', 'expected an ornament material');
  if ((ornament.tint !== undefined && !isHexColor(ornament.tint)) || (ornament.noAo !== undefined && typeof ornament.noAo !== 'boolean')) {
    fail(path, 'expected a tint and optional boolean ambient occlusion override');
  }
  if (ornament.frame !== undefined && !validFrame(ornament.frame)) {
    fail(path + '.frame', 'invalid ordered local transforms');
  }
  if (kind === 'bounds') {
    const b = ornament.bounds;
    if (!tuple(b, 6) || b[0] === b[1] || b[2] === b[3] || b[4] === b[5]) fail(path + '.bounds', 'expected a nondegenerate box');
    if (ornament.uvHeight !== undefined && (!dimension(ornament.uvHeight) || ornament.height !== undefined)) fail(path, 'invalid wall UV offset');
    if ((ornament.frame?.[0]?.[0] === 'world') !== (ornament.height !== undefined) ||
      (ornament.height !== undefined && !dimension(ornament.height))) fail(path, 'world bounds require a height reference');
    return;
  }
  if ((ornament.at !== undefined || ['box', 'pyramid', 'sphere', 'statue', 'cylinder'].includes(kind)) &&
    !tuple(ornament.at, 3)) fail(path + '.at', 'expected local X/Y/Z coordinates');
  if ((kind === 'box' || kind === 'pyramid') && (!tuple(ornament.size, 3) || !ornament.size.every(dimension))) {
    fail(path + '.size', 'expected positive bounded dimensions');
  }
  if (ornament.roll !== undefined && !bounded(ornament.roll)) fail(path + '.roll', 'expected a finite rotation');
  if (['cylinder', 'sphere', 'cone'].includes(kind) && !segments(ornament.segments)) fail(path + '.segments', 'expected bounded segment count');
  if (kind === 'cylinder' && ![ornament.upper, ornament.lower, ornament.height].every(dimension)) {
    fail(path, 'expected positive bounded cylinder dimensions');
  }
  if (kind === 'sphere' && ![ornament.radius, ornament.stretchY ?? 1, ornament.stretchZ ?? 1].every(dimension)) {
    fail(path, 'expected positive sphere dimensions');
  }
  if (kind === 'cone' && ![ornament.radius, ornament.height].every(dimension)) fail(path, 'expected positive cone dimensions');
  if (kind === 'gable' && (![ornament.width, ornament.depth, ornament.top, ornament.rise, ornament.overhang].every(dimension) ||
    !materialKeys.has(ornament.wall) || !isHexColor(ornament.wallTint))) fail(path, 'invalid gable dimensions or wall material');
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
    'terrainSamples', 'sidePainter', 'terrace', 'extraSolids', 'clip', 'beforeFacade'], 'church', fail);
  const { key, facade, outline, origin, normal, eaves, nave, wall, seed, ornaments, terrainSamples, sidePainter, terrace,
    extraSolids, clip, beforeFacade } = church;
  if (typeof key !== 'string' || !/^[a-z][a-zA-Z0-9]{0,20}$/.test(key)) fail('church.key', 'expected a valid material prefix');
  if (!polygon(outline) && !(typeof outline === 'string' && /^osm[WR]\d+/u.test(outline))) {
    fail('church.outline', 'expected a bounded flat X/Z polygon or footprint key');
  }
  // Keep the precision of the original surveyed facade normals when reproducing local placement.
  if (!tuple(origin, 2) || !tuple(normal, 2) || Math.abs(Math.hypot(...normal) - 1) > 0.002) {
    fail('church.origin', 'expected an origin and normalized facade normal');
  }
  if (!dimension(eaves) || !Number.isSafeInteger(seed)) fail('church', 'expected positive eaves and an integer paint seed');
  if (terrainSamples !== undefined && (!Array.isArray(terrainSamples) || !terrainSamples.length || terrainSamples.length > 32 ||
    !terrainSamples.every(point => tuple(point, 2)))) fail('church.terrainSamples', 'expected facade-local terrain probes');
  if (nave !== undefined) {
    validateFields(nave, ['top', 'halfWidth', 'back', 'rise', 'bounds', 'quarterTurn', 'reverseDepth'], 'church.nave', fail);
    const bounds = nave.bounds;
    const valid = bounds === undefined ? dimension(nave.halfWidth) && bounded(nave.back) && nave.back < -1.6 &&
      nave.quarterTurn === undefined && nave.reverseDepth === undefined && nave.top >= eaves
      : tuple(bounds, 4) && bounds[0] < bounds[1] && bounds[2] > bounds[3] && bounds[2] < 0 &&
        nave.halfWidth === undefined && nave.back === undefined && nave.top > eaves &&
        (nave.quarterTurn === undefined || typeof nave.quarterTurn === 'boolean') &&
        (nave.reverseDepth === undefined || typeof nave.reverseDepth === 'boolean');
    if (!dimension(nave.top) || !dimension(nave.rise) || !valid) fail('church.nave', 'expected a nave extending behind the facade');
  }
  if (clip !== undefined && (!bounded(clip) || clip > 0)) fail('church.clip', 'expected a nonpositive facade clipping plane');
  const ashlarBay = wall?.style === 'ashlar-bay';
  if (ashlarBay) {
    validateFields(wall, ['style', 'width', 'height', 'ashlar', 'base', 'joint', 'trim', 'windowTrim', 'cornice', 'windows'], 'church.wall', fail);
    if (![wall.width, wall.height].every(dimension) || typeof wall.ashlar !== 'boolean' ||
      ![wall.base, wall.trim, wall.cornice].every(isHexColor) || (wall.ashlar && !isHexColor(wall.joint)) ||
      (wall.windowTrim !== undefined && !isHexColor(wall.windowTrim))) fail('church.wall', 'invalid masonry bay texture parameters');
    if (wall.windows !== undefined) {
      if (!Array.isArray(wall.windows) || wall.windows.length > 8) fail('church.wall.windows', 'expected a bounded window list');
      wall.windows.forEach((window, i) => {
        const path = `church.wall.windows.${i}`;
        validateFields(window, ['w', 'y0', 'y1'], path, fail);
        if (!dimension(window.w) || !bounded(window.y0) || !bounded(window.y1) || window.y0 >= window.y1) fail(path, 'invalid texture window bounds');
      });
    }
  } else {
    const bayProfile = ['pilastered', 'banded-bay'].includes(wall?.style);
    const palette = bayProfile ? ['base', 'trim', 'highlight'] : ['base', 'trim', 'foot'];
    validateFields(wall, bayProfile ? ['style', ...palette] : palette, 'church.wall', fail);
    if (!palette.every(key => isHexColor(wall[key]))) fail('church.wall', 'expected a three-color wall palette');
  }
  if (nave?.bounds && !['pilastered', 'banded-bay'].includes(wall.style)) fail('church.nave', 'offset naves require a bay wall palette');
  if (nave?.quarterTurn && wall.style === 'banded-bay') fail('church.nave.quarterTurn', 'expected a facade-aligned nave');
  if (sidePainter !== undefined && !['antonio-side', 'grotta-side'].includes(sidePainter)) fail('church.sidePainter', 'unknown painted side');
  if (terrace !== undefined) {
    validateFields(terrace, ['setback', 'lift', 'railing'], 'church.terrace', fail);
    if (!dimension(terrace.setback) || !(dimension(terrace.lift) || terrace.lift === 0) ||
      (terrace.railing !== undefined && terrace.railing !== 'antonio-rail')) fail('church.terrace', 'invalid facade setback or lift');
  }
  if (extraSolids !== undefined) {
    if (!Array.isArray(extraSolids) || extraSolids.length > 16) fail('church.extraSolids', 'expected bounded occluders');
    extraSolids.forEach((solid, i) => {
      const field = 'church.extraSolids.' + i;
      validateFields(solid, ['outline', 'height'], field, fail);
      if (!polygon(solid.outline) || !(dimension(solid.height) ||
        (tuple(solid.height, 2) && solid.height.every(dimension)))) fail(field, 'invalid occluder polygon or height');
    });
  }
  validateFields(facade, ['painter', 'width', 'height', 'texture', 'path', 'holes', 'depth', 'z'], 'church.facade', fail);
  if (!painters.has(facade.painter) || ![facade.width, facade.height].every(dimension) ||
    !tuple(facade.texture, 2) || !facade.texture.every(value => Number.isSafeInteger(value) && value > 0 && value <= 2048)) {
    fail('church.facade', 'expected a known procedural paint and positive bounded dimensions');
  }
  const path = facade.path;
  if (!validPath(path) || path.length < 4 || path[0][0] !== 'moveTo' ||
    path.slice(1).some(([command]) => !['lineTo', 'quadraticCurveTo', 'bezierCurveTo'].includes(command))) {
    fail('church.facade.path', 'invalid closed facade profile');
  }
  if (path[0][1] !== path.at(-1).at(-2) || path[0][2] !== path.at(-1).at(-1)) {
    fail('church.facade.path', 'the facade profile must close at its first point');
  }
  if ((facade.depth !== undefined && !dimension(facade.depth)) || (facade.z !== undefined && !bounded(facade.z)) ||
    (facade.holes !== undefined && (!Array.isArray(facade.holes) || facade.holes.length > 8 || !facade.holes.every(validPath)))) {
    fail('church.facade', 'invalid facade extrusion placement or openings');
  }
  const materialKeys = new Set(materials);
  if (ashlarBay) materialKeys.add(key + 'Wall');
  if (terrace?.railing) materialKeys.add('anRail');
  for (const [field, parts] of [['ornaments', ornaments], ['beforeFacade', beforeFacade]]) {
    if (field === 'beforeFacade' && parts === undefined) continue;
    if (!Array.isArray(parts) || !parts.length || parts.length > 256) fail('church.' + field, 'expected bounded ornaments');
    parts.forEach((ornament, i) => validateOrnament(ornament, `church.${field}.${i}`, materialKeys, fail));
  }
}

export function linkPaintedChurch({ church, dependencies }, get, fail) {
  if (typeof church.outline === 'string' && (!dependencies?.includes('landmark-footprints') ||
    !hasOwn(get('landmark-footprints').footprints, church.outline))) fail('church.outline', 'expected a known footprint dependency');
}

import { checkedFields, hasOwn, isAssetCoordinate, isAssetCoordinateTuple, isBoolean, isHexColor,
  isPositive, isRecord, optionalField, safeIntegerRange } from '../engine/assets/validation.js';

const controls = checkedFields('invalid fountain profile value');
const pair = v => isAssetCoordinateTuple(v, 2), point = v => isAssetCoordinateTuple(v, 3);
const ratios = v => point(v) && v.every(isPositive);
const distance = v => isPositive(v) && v <= 256;
const segments = safeIntegerRange(3, 128);
const role = s => typeof s === 'string' && /^[a-z][a-z0-9-]*$/.test(s);
const arm = s => ['down', 'chest', 'raise', 'fore', 'hip', 'low', 'out'].includes(s);
const list = (v, validate, max = 128, min = 1) => Array.isArray(v) && v.length >= min && v.length <= max && v.every(validate);
const positivePair = v => pair(v) && v.every(distance);
const increasingPair = v => pair(v) && v[0] >= 0 && v[1] > v[0];
const profile = v => list(v, p => pair(p) && p[0] >= 0, 64, 2);

export function validateRadialFountain(model, fail) {
  controls(model, { centre: pair, normal: v => pair(v) && v[0] === 0 && v[1] === 1,
    fountain: isRecord, groups: v => Array.isArray(v) && v.length === 7 }, 'centro', fail);
  const config = model.fountain;
  controls(config, { palette: isRecord, materials: isRecord, walkElevation: isAssetCoordinate, terraceRise: distance, waterRise: distance,
    grade: pair, gradeBlend: increasingPair, keepoutRadius: distance, carvings: isRecord }, 'centro.fountain', fail);
  controls(config.palette, Object.fromEntries(['white','shade','drape','stone','dim','water'].map(key => [key, isHexColor])), 'centro.fountain.palette', fail);
  controls(config.materials, { marble: isRecord, railing: isRecord }, 'centro.fountain.materials', fail);
  const atlas = { size: v => pair(v) && v.every(safeIntegerRange(1, 2048)), scale: v => pair(v) && v.every(isPositive) };
  const unit = n => Number.isFinite(n) && n >= 0 && n <= 1;
  controls(config.materials.marble, atlas, 'centro.fountain.materials.marble', fail);
  controls(config.materials.railing, { ...atlas, alphaTest: unit, roughness: unit }, 'centro.fountain.materials.railing', fail);
  const carvingNames = Object.keys(config.carvings);
  if (!list(carvingNames, role, 48)) fail('centro.fountain.carvings', 'expected named sculpture components');
  const carving = v => role(v) && hasOwn(config.carvings, v);
  const common = { offset: optionalField(point), yaw: optionalField(isAssetCoordinate), tint: optionalField(v => isHexColor(v) || hasOwn(config.palette, v)) };
  const kinds = {
    limb: { from: point, to: point, radii: positivePair, segments, depthScale: optionalField(distance),
      cap: optionalField(isBoolean), marbleOffset: optionalField(pair) },
    ellipsoid: { at: point, radius: distance, scale: optionalField(ratios), smooth: optionalField(isBoolean) },
    figure: { height: distance, variation: safeIntegerRange(0, 128), leftArm: arm, rightArm: arm, smallFigure: optionalField(isBoolean) },
    profile: { profile, segments, scale: optionalField(ratios), uvScale: optionalField(positivePair), uvOffset: optionalField(pair) },
  };
  for (const [name, parts] of Object.entries(config.carvings)) {
    const path = 'centro.fountain.carvings.' + name;
    if (!list(parts, isRecord, 96)) fail(path, 'expected a bounded carving');
    for (const [i, part] of parts.entries()) {
      if (!hasOwn(kinds, part.kind)) fail(path + '.' + i, 'unknown sculpture part');
      controls(part, { kind: role, ...common, ...kinds[part.kind] }, path + '.' + i, fail);
      if (part.kind === 'limb' && part.from.every((v, j) => v === part.to[j])) fail(path + '.' + i, 'limb endpoints coincide');
    }
  }
  const rows = new Map();
  for (const group of model.groups) {
    if (!isRecord(group) || !role(group.name) || rows.has(group.name)) fail('centro.groups', 'expected unique named fountain groups');
    rows.set(group.name, group);
  }
  const at = (name, keys) => controls(rows.get(name), { name: v => v === name, ...keys }, 'centro.groups.' + name, fail);
  at('terraces', { steps: isRecord, pavement: v => list(v, r => Array.isArray(r) && r.length === 3 && increasingPair(r.slice(0, 2)) && isHexColor(r[2]), 32),
    balustradeRadius: distance });
  controls(rows.get('terraces').steps, { radius: distance, count: safeIntegerRange(1, 32), run: distance, rise: distance, segments }, 'centro.groups.terraces.steps', fail);
  at('basins', { outerRadius: distance, terraceRadius: distance, lobeDepth: distance, basinProfile: profile,
    spouts: v => list(v, row => list(row, carving, 6, 6), 4, 4) });
  at('stairs', { angles: v => list(v, isAssetCoordinate, 4, 4), halfWidth: distance, innerRadius: distance, outerRadius: distance,
    risers: safeIntegerRange(1, 32), poses: v => list(v, p => Array.isArray(p) && p.length === 3 && arm(p[0]) && arm(p[1]) && isBoolean(p[2]), 32) });
  const stairs = rows.get('stairs'), basins = rows.get('basins');
  if (stairs.outerRadius <= stairs.innerRadius || Math.min(7.7, basins.terraceRadius - basins.lobeDepth) <= stairs.halfWidth ||
      basins.outerRadius <= basins.terraceRadius + basins.lobeDepth || config.waterRise >= config.terraceRise) {
    fail('centro.fountain', 'stairs and basins must fit within the terraces');
  }
  at('rivers', { placements: v => list(v, isRecord, 4, 4) });
  for (const placement of rows.get('rivers').placements) controls(placement, { at: pair, carvings: v => list(v, carving, 8) }, 'centro.groups.rivers.placements', fail);
  at('shaft', { carving });
  at('herms', { placements: v => list(v, isRecord, 8, 8) });
  for (const placement of rows.get('herms').placements) controls(placement, { at: pair, carving }, 'centro.groups.herms.placements', fail);
  at('precinct', { fence: v => list(v, pair, 96, 3), postSpacing: v => distance(v) && v >= 0.25, height: distance,
    lampPosts: v => list(v, n => safeIntegerRange(0, rows.get('precinct').fence.length - 1)(n), 24) });
  const fence = rows.get('precinct').fence;
  const length = fence.reduce((sum, p, i) => {
    const q = fence[(i + 1) % fence.length];
    return sum + Math.hypot(p[0] - q[0], p[1] - q[1]);
  }, 0);
  if (length > 512 || length / rows.get('precinct').postSpacing > 512) fail('centro.groups.precinct', 'railing exceeds its segment budget');
}

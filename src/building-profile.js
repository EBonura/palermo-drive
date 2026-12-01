import { GMAP, LID } from './atlas-layers.js';

export const BUILDING_PROFILE_ID = 'building-facade-profile';

const id = value => typeof value === 'string' && /^[a-z][a-z0-9_]*$/.test(value);
const positive = value => Number.isFinite(value) && value > 0;
const nonnegative = value => Number.isFinite(value) && value >= 0;
const probability = value => nonnegative(value) && value <= 1;
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const atlasTile = value => id(value) && own(LID, value);
const groundTile = value => atlasTile(value) || (id(value) && own(GMAP, value) && atlasTile(GMAP[value]));
const colorList = value => Array.isArray(value) && value.length > 0 && value.every(color =>
  typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color));

function uniqueRows(rows, field, fail) {
  if (!Array.isArray(rows) || !rows.length) fail(field, 'expected named rows');
  const keys = new Set();
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 2 || !id(row[0])) fail(field, 'expected [identifier, value] rows');
    if (keys.has(row[0])) fail(field, 'duplicate identifier ' + row[0]);
    keys.add(row[0]);
  }
  return keys;
}

function tileWeights(rows, field, fail, test = groundTile) {
  const keys = uniqueRows(rows, field, fail);
  for (const key of keys) if (!test(key)) fail(field, 'unknown atlas tile ' + key);
  if (!rows.every(([, weight]) => positive(weight))) fail(field, 'expected positive finite weights');
}

function tileList(list, field, fail, test = atlasTile) {
  if (!Array.isArray(list) || !list.length || !list.every(test) || new Set(list).size !== list.length) {
    fail(field, 'expected a nonempty list of unique known identifiers');
  }
}

export function validateBuildingProfile(definition, fail) {
  const fields = ['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'palettes', 'styles', 'styleOrder',
    'oldPalette', 'postwarRails', 'historicGround', 'townGround', 'repeatableGround'];
  for (const field of Object.keys(definition)) if (!fields.includes(field)) fail(field, 'unknown building profile field');
  if (definition.generator !== 'facade-profile') fail('generator', 'expected facade-profile');

  const paletteIds = uniqueRows(definition.palettes, 'palettes', fail);
  for (const [key, palette] of definition.palettes) if (!colorList(palette)) fail('palettes.' + key, 'expected a nonempty list of hex colors');
  for (const required of ['pw', 'church']) if (!paletteIds.has(required)) fail('palettes', 'missing renderer palette ' + required);
  if (!colorList(definition.oldPalette)) fail('oldPalette', 'expected a nonempty list of hex colors');

  const styleIds = uniqueRows(definition.styles, 'styles', fail);
  for (const required of ['bar', 'n19', 'res', 'pw', 'blk', 'pal', 'church', 'low', 'fish', 'ind', 'silo', 'ruin']) {
    if (!styleIds.has(required)) fail('styles', 'missing renderer style ' + required);
  }
  const styleFields = ['pal', 'bay', 'g0', 'fh', 'parapet', 'corn', 'pitch', 'nobile', 'up', 'nob', 'rail',
    'alt', 'altP', 'balcUpper', 'balc', 'pwf', 'ground', 'noShops', 'church', 'ind', 'silo', 'ruin'];
  for (const [key, style] of definition.styles) {
    const field = 'styles.' + key;
    if (!style || typeof style !== 'object' || Array.isArray(style)) fail(field, 'expected a style record');
    for (const prop of Object.keys(style)) if (!styleFields.includes(prop)) fail(field + '.' + prop, 'unknown style field');
    if (!paletteIds.has(style.pal)) fail(field + '.pal', 'unknown palette');
    for (const size of ['bay', 'g0', 'fh']) if (!positive(style[size])) fail(field + '.' + size, 'expected a positive finite dimension');
    for (const size of ['parapet', 'corn', 'pitch']) if (!nonnegative(style[size])) fail(field + '.' + size, 'expected a nonnegative finite dimension');
    if (typeof style.nobile !== 'boolean') fail(field + '.nobile', 'expected a boolean');
    for (const flag of ['noShops', 'church', 'ind', 'silo', 'ruin']) {
      if (own(style, flag) && typeof style[flag] !== 'boolean') fail(field + '.' + flag, 'expected a boolean');
    }
    tileList(style.up, field + '.up', fail);
    if (style.nobile || style.nob !== undefined) tileList(style.nob, field + '.nob', fail);
    if (!atlasTile(style.rail)) fail(field + '.rail', 'unknown atlas tile');
    if (style.alt !== undefined || style.altP !== undefined) {
      if (!atlasTile(style.alt)) fail(field + '.alt', 'unknown atlas tile');
      if (!probability(style.altP)) fail(field + '.altP', 'expected a probability');
    }
    if (style.balcUpper !== undefined && !probability(style.balcUpper)) fail(field + '.balcUpper', 'expected a probability');
    if (style.balc !== undefined && !['pw', 'none'].includes(style.balc)) fail(field + '.balc', 'unknown balcony profile');
    if (style.balc === 'pw' || style.pwf !== undefined) {
      const { pat, depth, pilot, brick } = style.pwf ?? {};
      if (!Array.isArray(pat) || pat.length !== 5 || !pat.every(probability) || Math.abs(pat.reduce((a, b) => a + b, 0) - 1) > 1e-9) {
        fail(field + '.pwf.pat', 'expected five probabilities summing to one');
      }
      if (!Array.isArray(depth) || depth.length !== 2 || !depth.every(positive) || depth[1] < depth[0]) {
        fail(field + '.pwf.depth', 'expected an ascending positive depth range');
      }
      if (!probability(pilot) || !probability(brick)) fail(field + '.pwf', 'expected pilot and brick probabilities');
    }
    tileWeights(style.ground, field + '.ground', fail);
  }

  tileList(definition.styleOrder, 'styleOrder', fail, key => styleIds.has(key));
  for (const name of ['historicGround', 'townGround']) {
    const contexts = uniqueRows(definition[name], name, fail);
    if (contexts.size !== 4 || !['market', 'main', 'side', 'minor'].every(key => contexts.has(key))) {
      fail(name, 'expected market, main, side and minor contexts');
    }
    for (const [key, rows] of definition[name]) tileWeights(rows, name + '.' + key, fail);
  }
  tileWeights(definition.postwarRails, 'postwarRails', fail, atlasTile);
  tileList(definition.repeatableGround, 'repeatableGround', fail, groundTile);
}

export function prepareBuildingProfile(definition, makeColor) {
  if (!definition) throw new Error('Missing compiled building facade profile. Regenerate the asset catalog.');
  return {
    palettes: Object.fromEntries(definition.palettes.map(([key, colors]) => [key, colors.map(makeColor)])),
    styles: Object.fromEntries(definition.styles),
    styleOrder: definition.styleOrder,
    oldPalette: definition.oldPalette.map(makeColor),
    postwarRails: definition.postwarRails,
    historicGround: Object.fromEntries(definition.historicGround),
    townGround: Object.fromEntries(definition.townGround),
    repeatableGround: new Set(definition.repeatableGround),
  };
}

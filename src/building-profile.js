import { GMAP, LID } from './atlas-layers.js';
import { ZONES } from './districts.js';
import { hasOwn as own, isHexColor as hexColor, isNonnegative as nonnegative,
  isPositive as positive, isUnitInterval as probability } from './engine/assets/validation.js';

export const BUILDING_PROFILE_ID = 'building-facade-profile';

const id = value => typeof value === 'string' && /^[a-z][a-z0-9_]*$/.test(value);
const atlasTile = value => id(value) && own(LID, value);
const groundTile = value => atlasTile(value) || (id(value) && own(GMAP, value) && atlasTile(GMAP[value]));
const colorList = value => Array.isArray(value) && value.length > 0 && value.every(hexColor);
const district = value => typeof value === 'string' && own(ZONES, value);
const contexts = ['market', 'main', 'side', 'minor'];

function uniqueRows(rows, field, fail, test = id) {
  if (!Array.isArray(rows) || !rows.length) fail(field, 'expected named rows');
  const keys = new Set();
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 2 || !test(row[0])) fail(field, 'expected [identifier, value] rows');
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

function profileFields(value, fields, field, fail) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(field, 'expected a profile record');
  for (const key of Object.keys(value)) if (!fields.includes(key)) fail(field + '.' + key, 'unknown profile field');
}

function validateTuning(tuning, styleIds, fail) {
  const fields = ['historicZones', 'historicStyles', 'postwarHeights', 'postwarWeights', 'namedColors',
    'balconyHabits', 'streetGroundMix', 'groundModes', 'windowProfiles', 'surfaceColors', 'roofProfile'];
  profileFields(tuning, fields, 'tuning', fail);
  tileList(tuning.historicZones, 'tuning.historicZones', fail, district);
  tileList(tuning.historicStyles, 'tuning.historicStyles', fail, key => styleIds.has(key));
  uniqueRows(tuning.postwarHeights, 'tuning.postwarHeights', fail, district);
  if (!tuning.postwarHeights.every(([, height]) => positive(height))) fail('tuning.postwarHeights', 'expected positive finite heights');
  uniqueRows(tuning.postwarWeights, 'tuning.postwarWeights', fail, key => styleIds.has(key));
  if (!tuning.postwarWeights.every(([, weight]) => positive(weight))) fail('tuning.postwarWeights', 'expected positive finite weights');
  uniqueRows(tuning.namedColors, 'tuning.namedColors', fail);
  if (!tuning.namedColors.every(([, color]) => hexColor(color))) fail('tuning.namedColors', 'expected hex colors');

  profileFields(tuning.balconyHabits, ['palazzi', 'houses'], 'tuning.balconyHabits', fail);
  for (const key of ['palazzi', 'houses']) {
    const field = 'tuning.balconyHabits.' + key;
    const weights = tuning.balconyHabits[key];
    uniqueRows(weights, field, fail, mode => ['full', 'nob', 'mix', 'none'].includes(mode));
    if (!weights.every(([, weight]) => probability(weight)) || Math.abs(weights.reduce((sum, [, w]) => sum + w, 0) - 1) > 1e-9) {
      fail(field, 'expected probabilities summing to one');
    }
  }

  const streets = uniqueRows(tuning.streetGroundMix, 'tuning.streetGroundMix', fail);
  if (streets.size !== contexts.length || !contexts.every(key => streets.has(key))) {
    fail('tuning.streetGroundMix', 'expected market, main, side and minor contexts');
  }
  for (const [key, config] of tuning.streetGroundMix) {
    const field = 'tuning.streetGroundMix.' + key;
    profileFields(config, ['k', 'sh', 'add'], field, fail);
    if (!positive(config.k)) fail(field + '.k', 'expected a positive base weight multiplier');
    if (config.sh !== undefined && !nonnegative(config.sh)) fail(field + '.sh', 'expected a nonnegative shutter weight multiplier');
    tileWeights(config.add, field + '.add', fail);
  }

  const groundModes = uniqueRows(tuning.groundModes, 'tuning.groundModes', fail);
  for (const required of ['shops', 'arcade', 'blind', 'rustic']) {
    if (!groundModes.has(required)) fail('tuning.groundModes', 'missing renderer mode ' + required);
  }
  for (const [key, weights] of tuning.groundModes) tileWeights(weights, 'tuning.groundModes.' + key, fail);

  const windows = uniqueRows(tuning.windowProfiles, 'tuning.windowProfiles', fail);
  for (const required of ['arch', 'ped']) {
    if (!windows.has(required)) fail('tuning.windowProfiles', 'missing renderer window profile ' + required);
  }
  const windowFields = ['stone', 'green', 'brown', 'nobile'];
  for (const [key, window] of tuning.windowProfiles) {
    const field = 'tuning.windowProfiles.' + key;
    profileFields(window, windowFields, field, fail);
    for (const name of windowFields) if (!atlasTile(window[name])) fail(field + '.' + name, 'unknown atlas tile');
  }

  const surfaceFields = ['canopyGlass', 'flatRoof', 'tiledRoof'];
  profileFields(tuning.surfaceColors, surfaceFields, 'tuning.surfaceColors', fail);
  for (const name of surfaceFields) if (!hexColor(tuning.surfaceColors[name])) fail('tuning.surfaceColors.' + name, 'expected a hex color');
  validateRoofProfile(tuning.roofProfile, fail);
}

function validateRoofProfile(roof, fail) {
  const field = 'tuning.roofProfile';
  profileFields(roof, ['pitch', 'surfaces', 'tint', 'accessories'], field, fail);
  const { pitch, surfaces, tint, accessories } = roof;
  const pitchDimensions = ['maxArea', 'churchMultiplier', 'minRise', 'maxRise', 'risePerRun'];
  profileFields(pitch, [...pitchDimensions, 'maxCorners', 'convexTolerance', 'heightCutoffs', 'probabilities', 'probabilityCap'],
    field + '.pitch', fail);
  for (const key of pitchDimensions) if (!positive(pitch[key])) fail(field + '.pitch.' + key, 'expected a positive dimension');
  if (!Number.isInteger(pitch.maxCorners) || pitch.maxCorners < 3 || !nonnegative(pitch.convexTolerance) || pitch.minRise > pitch.maxRise) {
    fail(field + '.pitch', 'invalid roof eligibility limits');
  }
  const orderedPair = (pair, check) => Array.isArray(pair) && pair.length === 2 && pair.every(check) && pair[0] < pair[1];
  if (!orderedPair(pitch.heightCutoffs, positive) || !Array.isArray(pitch.probabilities) ||
      pitch.probabilities.length !== 3 || !pitch.probabilities.every(probability) || !probability(pitch.probabilityCap)) {
    fail(field + '.pitch.probabilities', 'expected probabilities for three ordered height classes');
  }
  const slots = ['industrial', 'ruin', 'beach', 'tiles', 'greyTiles', 'orthophotoFlat', 'orthophotoPitch'];
  profileFields(surfaces, [...slots, 'terraceCutoffs', 'terraces', 'greyChurchProbability', 'flatUvScale', 'pitchUvScale'],
    field + '.surfaces', fail);
  for (const key of slots) if (!atlasTile(surfaces[key])) fail(field + '.surfaces.' + key, 'unknown roof atlas tile');
  if (!orderedPair(surfaces.terraceCutoffs, probability) || !Array.isArray(surfaces.terraces) ||
      surfaces.terraces.length !== 3 || !surfaces.terraces.every(atlasTile) || !probability(surfaces.greyChurchProbability) ||
      !positive(surfaces.flatUvScale) || !positive(surfaces.pitchUvScale)) fail(field + '.surfaces', 'invalid roof surface policy');
  const tintValues = ['flatBase', 'flatSpread', 'flatGreen', 'flatBlue', 'orthophotoBase', 'orthophotoSpread'];
  profileFields(tint, [...tintValues, 'channelRange'], field + '.tint', fail);
  for (const key of tintValues) if (!nonnegative(tint[key])) fail(field + '.tint.' + key, 'expected a nonnegative tint');
  if (!orderedPair(tint.channelRange, positive)) fail(field + '.tint.channelRange', 'expected two ordered channel limits');
  if (accessories !== undefined) {
    const af = field + '.accessories';
    profileFields(accessories, ['minArea', 'attempts', 'shade', 'stairBox', 'tank', 'antenna'], af, fail);
    const pair2 = (v, c) => Array.isArray(v) && v.length === 2 && v.every(c);
    if (!positive(accessories.minArea) || !Number.isInteger(accessories.attempts) || accessories.attempts < 1 || !pair2(accessories.shade, nonnegative)) {
      fail(af, 'invalid rooftop accessory limits');
    }
    const { stairBox, tank, antenna } = accessories;
    profileFields(stairBox, ['minArea', 'probability', 'clearance', 'width', 'depth', 'yawSpan', 'height', 'color', 'colorScale'], af + '.stairBox', fail);
    if (!positive(stairBox.minArea) || !probability(stairBox.probability) || !positive(stairBox.clearance)
      || !pair2(stairBox.width, positive) || !pair2(stairBox.depth, positive) || !positive(stairBox.yawSpan)
      || !pair2(stairBox.height, positive) || !hexColor(stairBox.color) || !positive(stairBox.colorScale)) {
      fail(af + '.stairBox', 'invalid stairBox template');
    }
    profileFields(tank, ['probability', 'extraProbabilities', 'radius', 'clearanceOffset', 'standScale', 'standHeight', 'standColor', 'standShade', 'bodyHeight', 'colors'], af + '.tank', fail);
    if (!probability(tank.probability) || !pair2(tank.extraProbabilities, probability) || !pair2(tank.radius, positive)
      || !nonnegative(tank.clearanceOffset) || !positive(tank.standScale) || !positive(tank.standHeight)
      || !hexColor(tank.standColor) || !positive(tank.standShade) || !pair2(tank.bodyHeight, positive) || !colorList(tank.colors)) {
      fail(af + '.tank', 'invalid tank template');
    }
    profileFields(antenna, ['probability', 'clearance', 'color', 'mastSize', 'mastHeight', 'barWidth', 'barDepth', 'barYawSpan', 'barY'], af + '.antenna', fail);
    if (!probability(antenna.probability) || !positive(antenna.clearance) || !hexColor(antenna.color)
      || !positive(antenna.mastSize) || !pair2(antenna.mastHeight, positive) || !positive(antenna.barWidth)
      || !positive(antenna.barDepth) || !positive(antenna.barYawSpan) || !orderedPair(antenna.barY, positive)) {
      fail(af + '.antenna', 'invalid antenna template');
    }
  }
}

function validateBuildingOverrides(overrides, styleIds, fail) {
  const index = value => Number.isSafeInteger(value) && value >= 0;
  const range = (value, valid, allowEqual = false) => Array.isArray(value) && value.length === 2 &&
    value.every(valid) && (allowEqual ? value[0] <= value[1] : value[0] < value[1]);
  profileFields(overrides, Object.keys(overrides ?? {}), 'buildingOverrides', fail);
  for (const [osmId, spec] of Object.entries(overrides)) {
    const field = 'buildingOverrides.' + osmId;
    if (!/^[wr]\d+(?:\.\d+)?$/.test(osmId)) fail(field, 'expected a baked OSM building ID');
    profileFields(spec, ['name', 'style', 'floors', 'g0', 'nobH', 'win', 'balc', 'ground', 'corn',
      'stone', 'col', 'grime', 'src', 'portal', 'walls', 'wtol'], field, fail);
    for (const [key, valid] of Object.entries({
      name: value => typeof value === 'string' && value.length > 0, style: value => styleIds.has(value),
      floors: value => index(value) && value > 0, g0: positive, nobH: positive, corn: nonnegative, wtol: positive,
      stone: value => typeof value === 'boolean', col: hexColor, grime: probability,
      win: value => ['rect', 'arch', 'ped'].includes(value),
      balc: value => ['every', 'alt', 'nobile', 'cont', 'none'].includes(value),
      ground: value => ['shops', 'arcade', 'blind', 'rustic', 'mixed'].includes(value),
      src: value => typeof value === 'string' && value.startsWith('https://'),
    })) {
      if (spec[key] !== undefined && !valid(spec[key])) fail(field + '.' + key, 'invalid facade override');
    }
    if (spec.portal !== undefined) {
      profileFields(spec.portal, ['bay', 'wall'], field + '.portal', fail);
      if (!index(spec.portal.bay) || (spec.portal.wall !== undefined && !index(spec.portal.wall))) {
        fail(field + '.portal', 'expected a bay and optional wall index');
      }
    }
    if (spec.walls === undefined) continue;
    profileFields(spec.walls, Object.keys(spec.walls ?? {}), field + '.walls', fail);
    for (const [edge, wall] of Object.entries(spec.walls)) {
      const path = field + '.walls.' + edge;
      if (!/^\d+$/.test(edge)) fail(path, 'expected a footprint edge index');
      profileFields(wall, ['bays', 'bl', 'bal', 'canopy'], path, fail);
      if (wall.bays !== undefined && (!index(wall.bays) || wall.bays === 0)) fail(path + '.bays', 'expected a positive bay count');
      if (wall.bl !== undefined) {
        profileFields(wall.bl, ['ground', 'nob', 'up', 'top'], path + '.bl', fail);
        for (const [level, layers] of Object.entries(wall.bl)) {
          if (!Array.isArray(layers) || !layers.length || !layers.every(atlasTile)) {
            fail(path + '.bl.' + level, 'expected an ordered list of known atlas layers');
          }
        }
      }
      if (wall.bal !== undefined) {
        if (!Array.isArray(wall.bal)) fail(path + '.bal', 'expected balcony runs');
        for (const [i, run] of wall.bal.entries()) {
          const entry = path + '.bal.' + i;
          profileFields(run, ['f', 'k', 'w', 'dp', 'run'], entry, fail);
          if (!range(run.f, index, true) || !range(run.k, index) ||
            (run.w !== undefined && !positive(run.w)) || (run.dp !== undefined && !positive(run.dp)) ||
            (run.run !== undefined && typeof run.run !== 'boolean')) fail(entry, 'invalid balcony run');
        }
      }
      if (wall.canopy !== undefined) {
        const canopy = wall.canopy;
        profileFields(canopy, ['k', 'dy', 'dp'], path + '.canopy', fail);
        if (!range(canopy.k, nonnegative) || (canopy.dy !== undefined && !Number.isFinite(canopy.dy)) ||
          (canopy.dp !== undefined && !positive(canopy.dp))) fail(path + '.canopy', 'invalid glazed canopy');
      }
    }
  }
}

export function validateBuildingProfile(definition, fail) {
  const fields = ['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'palettes', 'styles', 'styleOrder',
    'oldPalette', 'postwarRails', 'historicGround', 'townGround', 'repeatableGround', 'tuning', 'buildingOverrides'];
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
    const keys = uniqueRows(definition[name], name, fail);
    if (keys.size !== contexts.length || !contexts.every(key => keys.has(key))) {
      fail(name, 'expected market, main, side and minor contexts');
    }
    for (const [key, rows] of definition[name]) tileWeights(rows, name + '.' + key, fail);
  }
  tileWeights(definition.postwarRails, 'postwarRails', fail, atlasTile);
  tileList(definition.repeatableGround, 'repeatableGround', fail, groundTile);
  validateTuning(definition.tuning, styleIds, fail);
  if (definition.buildingOverrides !== undefined) validateBuildingOverrides(definition.buildingOverrides, styleIds, fail);
}

export function prepareBuildingProfile(definition, makeColor) {
  if (!definition) throw new Error('Missing compiled building facade profile. Regenerate the asset catalog.');
  const tuning = definition.tuning;
  if (!tuning) throw new Error('Missing compiled building facade tuning. Regenerate the asset catalog.');
  return {
    buildingOverrides: definition.buildingOverrides ?? {},
    palettes: Object.fromEntries(definition.palettes.map(([key, colors]) => [key, colors.map(makeColor)])),
    styles: Object.fromEntries(definition.styles),
    styleOrder: definition.styleOrder,
    oldPalette: definition.oldPalette.map(makeColor),
    postwarRails: definition.postwarRails,
    historicGround: Object.fromEntries(definition.historicGround),
    townGround: Object.fromEntries(definition.townGround),
    repeatableGround: new Set(definition.repeatableGround),
    tuning: {
      historicZones: new Set(tuning.historicZones),
      historicStyles: new Set(tuning.historicStyles),
      postwarHeights: Object.fromEntries(tuning.postwarHeights),
      postwarWeights: Object.fromEntries(tuning.postwarWeights),
      namedColors: Object.fromEntries(tuning.namedColors),
      balconyHabits: tuning.balconyHabits,
      streetGroundMix: Object.fromEntries(tuning.streetGroundMix),
      groundModes: Object.fromEntries(tuning.groundModes),
      windowProfiles: Object.fromEntries(tuning.windowProfiles),
      surfaceColors: Object.fromEntries(Object.entries(tuning.surfaceColors).map(([key, color]) => [key, makeColor(color)])),
      roofProfile: {
        ...tuning.roofProfile,
        surfaces: {
          ...tuning.roofProfile.surfaces,
          ...Object.fromEntries(['industrial', 'ruin', 'beach', 'tiles', 'greyTiles', 'orthophotoFlat', 'orthophotoPitch']
            .map(key => [key, LID[tuning.roofProfile.surfaces[key]]])),
          terraces: tuning.roofProfile.surfaces.terraces.map(tile => LID[tile]),
        },
      },
    },
  };
}

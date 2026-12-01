// The character model's parameters, their defaults, and the random generator that fills in a person from a type (nonna, vendor, tourist, metal...).
// The same fields drive the Garage driver creator, so every field here is a plain value (numbers, hex strings, small option names).
import { ci, mixc, lumi, hexOf } from './raster.js';
import { isFiniteTuple, isHexColor, isNonnegative, isPositive, isRecord, isUnitInterval, validateFields } from '../../src/engine/assets/validation.js';
import { rng } from '../../src/rng.js';
import fallbackProfile from './fallback-profile.json' with { type: 'json' };

export const PEDESTRIAN_CAST_ID = 'pedestrian-cast';
export const DRIVER_PROFILE_ID = 'driver-profile';

export function readDriverProfile(entries) {
  const definition = entries.find(record => record.definition.id === DRIVER_PROFILE_ID)?.definition;
  if (!definition) throw new RangeError('Missing compiled driver profile');
  return definition;
}

export function validateDriverProfile(definition, fail) {
  validateFields(definition, ['schemaVersion', 'id', 'category', 'generator', 'dependencies', 'appearance',
    'randomization', 'sprite', 'seats'], 'definition', fail);
  if (definition.generator !== DRIVER_PROFILE_ID) fail('generator', 'expected a driver profile');
  const { appearance, randomization, sprite, seats } = definition;
  const options = ['skin', 'eye', 'hair', 'hairCol', 'beard', 'glasses', 'hat', 'hatCol', 'top', 'topCol',
    'bottom', 'botCol', 'shoes', 'shoeCol'];
  const flags = ['old', 'scarf', 'chain', 'earring', 'tattoo', 'leather'];
  validateFields(appearance, ['v', 'body', ...options, ...flags], 'appearance', fail);
  if (appearance.v !== 1 || !['male', 'female'].includes(appearance.body) ||
    !options.every(key => castId(appearance[key])) || !flags.every(key => boolean(appearance[key]))) {
    fail('appearance', 'invalid driver preset');
  }
  const chances = ['male', 'old', 'beard', 'glasses', 'hat', ...flags.slice(1)];
  validateFields(randomization, chances, 'randomization', fail);
  if (!chances.every(key => isUnitInterval(randomization[key]))) fail('randomization', 'expected probabilities');
  validateFields(sprite, ['frameSize', 'directions', 'sourceRows', 'poses', 'crop'], 'sprite', fail);
  const { frameSize, directions, sourceRows, poses, crop } = sprite;
  // The saved PNG and legacy accessors rely on these direction slots and the LPC frame size.
  const savedDirections = ['front', 'left', 'back'];
  if (frameSize !== 64 || !Array.isArray(directions) || directions.length !== savedDirections.length ||
    !savedDirections.every((direction, i) => directions[i] === direction)) fail('sprite', 'invalid saved frame layout');
  validateFields(sourceRows, savedDirections, 'sprite.sourceRows', fail);
  const index = (value, limit) => Number.isInteger(value) && value >= 0 && value < limit;
  if (!directions.every(direction => index(sourceRows[direction], 4)) ||
    new Set(directions.map(direction => sourceRows[direction])).size !== 3) fail('sprite.sourceRows', 'invalid LPC direction rows');
  validateFields(poses, ['idle', 'sit', 'walk'], 'sprite.poses', fail);
  if (!index(poses.idle, 9) || !index(poses.sit, 9) || !Array.isArray(poses.walk) || poses.walk.length !== 4 ||
    !poses.walk.every(step => index(step, 9))) fail('sprite.poses', 'invalid LPC pose columns');
  validateFields(crop, ['x', 'y', 'w', 'h'], 'sprite.crop', fail);
  if (![crop.x, crop.y].every(value => index(value, frameSize)) || ![crop.w, crop.h].every(Number.isInteger) ||
    crop.w <= 0 || crop.h <= 0 || crop.x + crop.w > frameSize || crop.y + crop.h !== frameSize) {
    fail('sprite.crop', 'expected a rectangle ending at the bottom of the LPC frame');
  }
  validateFields(seats, ['metersPerPixel', 'hipRow', 'tricyclePivotHeight', 'tricycleSeat', 'offsets'], 'seats', fail);
  validateFields(seats.tricycleSeat, ['y', 'z'], 'seats.tricycleSeat', fail);
  const vehicleNames = ['vespa', 'scooterone', 'motorino', 'tascia', 'sulky'];
  validateFields(seats.offsets, vehicleNames, 'seats.offsets', fail);
  if (!isPositive(seats.metersPerPixel) || !index(seats.hipRow, frameSize) || !isPositive(seats.tricyclePivotHeight) ||
    ![seats.tricycleSeat.y, seats.tricycleSeat.z].every(Number.isFinite) ||
    !vehicleNames.every(name => isFiniteTuple(seats.offsets[name], 3))) fail('seats', 'invalid driver seat anchors');
}

const { generation } = fallbackProfile;
const { skins, eyes, hairGroups, stylesByAge: STYLES, tops, bottomColors, shoeColors } = generation;
const { dark, brown, light, ginger, grey, dye } = hairGroups;
export const SKINS = skins.map(([color]) => color);
export const EYE_COLS = eyes.map(([color]) => color);
export const {
  hairPalette: HAIR_COLS, hairStyles: HAIR_STYLES, beardStyles: BEARDS,
  glassesStyles: GLASSES, topStyles: TOP_TYPES,
} = generation;
export const FACE_RANGES = generation.face.options;
const faceDefaults = {
  ...generation.face.defaults,
  ...Object.fromEntries(Object.entries(FACE_RANGES).map(([field, range]) => [field, range[2]])),
};

const D = (v, d) => v === undefined ? d : v;

// ---------- completing a spec (every field the model reads gets a value) ----------
export function finalize(sp) {
  const f = sp.face = { ...faceDefaults, ...(sp.face || {}) };
  f.browCol = f.browCol || mixc(sp.hair || '#2a1c14', '#1a1210', 0.35); f.lipCol = f.lipCol || mixc(sp.skin, '#b0505a', 0.4);
  if (sp.beard && !f.beard) f.beard = sp.beard;           // a variant may say beard: '#colour' (a full beard in that colour) like the old cast
  if (typeof sp.beard === 'string' && sp.beard[0] === '#') { f.beard = 'full'; f.beardCol = sp.beard; }
  if (sp.stubble && typeof sp.stubble === 'string') f.stubble = sp.stubble;
  if (sp.glasses && typeof sp.glasses === 'string') sp.glasses = { frame: sp.glasses, style: sp.glassStyle || 'rect', tortoise: !!sp.tortoise };
  if (sp.bigGlasses && !sp.glasses) sp.glasses = { frame: sp.bigGlasses, style: 'big' };
  sp.hhU = D(sp.head, 10) * 1.1;
  punch(sp);
  sp.hairStyle = sp.hairStyle || 'short';
  sp.bottom = sp.bottom || { type: 'trousers', col: '#2a2e38' };
  sp.sleeve = sp.sleeve || 'short';
  return sp;
}

// ---------- the generator ----------
export const rngOf = seed => rng(seed >>> 0);
export const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
const wpick = (r, pairs) => { let t = 0; for (const p of pairs) t += p[1]; let x = r() * t; for (const p of pairs) if ((x -= p[1]) <= 0) return p[0]; return pairs[0][0]; };
const rng2 = (r, a, b) => a + (b - a) * r();
const castId = value => typeof value === 'string' && /^[a-z][a-z0-9_]*$/.test(value);
const color = value => isHexColor(value) || typeof value === 'string' && /^#[\da-f]{3}$/i.test(value);
const boolean = value => typeof value === 'boolean';
const weights = (value, count) => isFiniteTuple(value, count) && value.every(isNonnegative);
const fieldsOfType = (names, check) => Object.fromEntries(names.split(' ').map(name => [name, check]));
const palette = value => Array.isArray(value) && value.length >= 1 && value.length <= 8 && value.every(color);
const choices = values => value => values.includes(value);

function appearanceFields(value, field, fail, rules) {
  validateFields(value, Object.keys(rules), field, fail);
  for (const [key, valueOfField] of Object.entries(value)) {
    if (!rules[key](valueOfField)) fail(field + '.' + key, 'invalid character appearance');
  }
}

function appearance(look, field, fail, nested = false) {
  const shape = {
    ...fieldsOfType('apron backpack bag bag2 bandolier beard belt bigGlasses boots briefcase chain dog hair headphones helmetHand legCol phone purse shirt shoes skin sleeveStripe sparkle stain stubble tattoo tie top tote trim vest waistcoat', color),
    ...fieldsOfType('bare bounce chestInk earring filming gen hood hoops neckTattoo patches pocket ring run sandals sleeveTattoo tattooForearm varyBottom varyTop vestOver wandererFace zip', boolean),
    ...fieldsOfType('h head hw leg speed tor tw', isPositive),
    ...fieldsOfType('hairLen stoop', isNonnegative),
    age: choices(Object.keys(STYLES.m)), sex: choices(Object.keys(STYLES)), hairStyle: choices(HAIR_STYLES),
    sleeve: choices(['none', 'short', 'long']), swim: choices(['trunks', 'bikini', 'onepiece']),
    tattooSide: choices(['left', 'right']), chair: choices([true, 'empty']), beardP: isUnitInterval,
    bracelet: palette, scarf: palette, stroller: value => Array.isArray(value) && value.length === 2 && value.every(color),
    collar: value => color(value) || boolean(value),
    styles: value => Array.isArray(value) && value.length > 0 && value.every(entry => Array.isArray(entry) &&
      entry.length === 2 && HAIR_STYLES.includes(entry[0]) && isPositive(entry[1])),
    face: isRecord, bottom: isRecord, hat: isRecord, drink: isRecord, print: isRecord, ramps: isRecord,
    glasses: value => color(value) || isRecord(value),
    ...(nested ? {} : { id: castId, pair: value => Array.isArray(value) && value.length === 2 }),
  };
  appearanceFields(look, field, fail, shape);
  for (const [i, partner] of (look.pair ?? []).entries()) appearance(partner, field + '.pair.' + i, fail, true);
  const details = {
    face: { ...Object.fromEntries(Object.keys(FACE_RANGES).map(key => [key, Number.isFinite])),
      age: isUnitInterval, stubbleD: isUnitInterval, eyeShape: choices(['almond', 'round', 'narrow', 'wide']),
      beard: choices(BEARDS), freckles: boolean, ...fieldsOfType('eyeCol browCol beardCol mustacheCol', color) },
    bottom: { type: choices(['skirt', 'trousers', 'shorts', 'robe']), col: color, stripe: color, len: isPositive, ripped: boolean, jeans: boolean },
    hat: { type: choices(['scarf', 'flatcap', 'straw', 'peaked', 'helmet', 'cap', 'hood', 'top']), col: color, col2: color, back: boolean },
    drink: { type: choices(['bottle', 'glass']), col: color },
    print: { kind: choices(['letters', 'skull', 'stripe']), col: color, w: isPositive, h: isPositive, back: boolean, seed: Number.isSafeInteger },
    ramps: fieldsOfType('skin top bottom shoes beard mustache', castId),
    glasses: { frame: color, style: choices(GLASSES), w: isPositive, h: isPositive, rim: isPositive, tortoise: boolean, tcol: color },
  };
  for (const [key, rules] of Object.entries(details)) {
    if (isRecord(look[key])) appearanceFields(look[key], field + '.' + key, fail, rules);
  }
}

export function validatePedestrianCast(definition, fail) {
  validateFields(definition, ['schemaVersion', 'id', 'category', 'generator', 'dependencies', 'castSize', 'types'], 'definition', fail);
  if (definition.generator !== PEDESTRIAN_CAST_ID) fail('generator', 'expected a pedestrian cast');
  const { castSize, types } = definition;
  if (!Number.isInteger(castSize) || castSize < 1 || castSize > 512) fail('castSize', 'expected a bounded cast allocation');
  if (!Array.isArray(types) || !types.length || types.length > 256) fail('types', 'expected a bounded ordered cast');
  const ids = new Set();
  for (const [i, type] of types.entries()) {
    const field = 'types.' + i;
    validateFields(type, ['appearance', 'dayWeights', 'nightWeights', 'nightMultiplier', 'pubNightWeight', 'minimumEntries', 'sitting'], field, fail);
    appearance(type.appearance, field + '.appearance', fail);
    const { id } = type.appearance;
    if (!castId(id) || ids.has(id)) fail(field + '.appearance.id', 'expected a unique cast identifier');
    ids.add(id);
    if (!weights(type.dayWeights, 5) || (type.nightWeights !== undefined ? !weights(type.nightWeights, 6) ||
      type.nightMultiplier !== undefined || type.pubNightWeight !== undefined :
      (type.nightMultiplier !== undefined && !isNonnegative(type.nightMultiplier)) ||
      (type.pubNightWeight !== undefined && !isNonnegative(type.pubNightWeight)))) {
      fail(field, 'expected five day weights and either six night weights or fallback night settings');
    }
    if (type.minimumEntries !== undefined && (!Number.isInteger(type.minimumEntries) ||
      type.minimumEntries < 1 || type.minimumEntries > 16)) fail(field + '.minimumEntries', 'invalid minimum allocation');
    if (type.sitting !== undefined && !boolean(type.sitting)) fail(field + '.sitting', 'expected a boolean');
  }
  if (!types.some(type => type.dayWeights.some(Boolean) || type.nightWeights?.some(Boolean))) fail('types', 'expected at least one populated zone');
}

// A person of a given type. t carries what the type fixes (the outfit, sometimes the hair); k is the entry number of this type: entry 0 keeps what the type says, the others vary it.
export function makePerson(t, k, seed) {
  const r = rngOf(seed), sex = t.sex || 'm', age = t.age || 'adult', sp = { ...t };
  const keep = k === 0 && !t.gen;
  // skin: Mediterranean spread, with a few darker and a few paler
  if (!keep || !sp.skin) sp.skin = wpick(r, skins);
  // hair
  if (!keep || !sp.hair) {
    const gr = age === 'old' ? 0.9 : age === 'adult' ? 0.14 : 0;
    sp.hair = r() < gr ? pick(r, grey) : wpick(r, [[pick(r, dark), 6], [pick(r, brown), 3], [pick(r, light), age === 'kid' || age === 'teen' ? 1.4 : 0.8], [pick(r, ginger), 0.7]]);
    if (r() < (age === 'young' || age === 'teen' ? 0.035 : 0.01)) sp.hair = pick(r, dye);
  }
  if (!keep || !t.hairStyle) sp.hairStyle = t.styles ? wpick(r, t.styles) : wpick(r, STYLES[sex][age]);
  if (sp.hat && !keep) { /* a hat or a scarf: the hair under it still varies */ }
  // face
  const fr = (key, bias = 0, spread = 0.5) => { const [a, b] = FACE_RANGES[key]; const u = Math.min(1, Math.max(0, 0.5 + bias + (r() + r() + r() - 1.5) * spread)); return a + (b - a) * u; };
  const kid = age === 'kid', f = {
    fw: kid ? 4.2 : sex === 'f' ? fr('fw', -0.12) : fr('fw', 0.05), jaw: fr('jaw', sex === 'f' ? -0.15 : 0.05), cheek: fr('cheek', kid ? 0.25 : 0), chinW: fr('chinW', sex === 'f' ? -0.1 : 0.05),
    eyeGap: fr('eyeGap'), eyeSize: fr('eyeSize', kid ? 0.28 : sex === 'f' ? 0.1 : 0), eyeTilt: fr('eyeTilt'), eyeY: kid ? -0.35 + r() * 0.2 : fr('eyeY'), eyeShape: wpick(r, [['almond', 4], ['round', 3], ['narrow', 2], ['wide', 1.5]]),
    eyeCol: wpick(r, eyes),
    browThick: fr('browThick', sex === 'f' ? -0.15 : 0.1), browTilt: fr('browTilt'), browArch: fr('browArch', sex === 'f' ? 0.15 : 0), browY: fr('browY'), noseLen: fr('noseLen', kid ? -0.3 : 0), noseW: fr('noseW'), noseY: fr('noseY'),
    mouthW: fr('mouthW', sex === 'f' ? -0.05 : 0.05), mouthY: fr('mouthY'), lip: fr('lip', sex === 'f' ? 0.25 : -0.1), smile: fr('smile', 0.04, 0.7), earSize: fr('earSize', kid ? 0.2 : 0), earOut: fr('earOut'),
    age: { kid: 0, teen: 0.05, young: 0.12, adult: 0.38, old: 0.85 }[age] + r() * 0.12, blush: kid || (sex === 'f' && age === 'old' && r() < 0.4), freckles: (age === 'kid' || age === 'teen') && r() < 0.25,
    ...(t.face || {}) };
  // facial hair
  if (sex === 'm' && !kid && f.beard === undefined && !sp.beard) {
    const pb = t.beardP !== undefined ? t.beardP : age === 'old' ? 0.28 : age === 'adult' ? 0.38 : age === 'young' ? 0.22 : 0.04;
    if (r() < pb) f.beard = t.beardP !== undefined ? wpick(r, [['full', 6], ['goatee', 1.5], ['moustache', 1], ['stubble', 1]]) : wpick(r, [['stubble', 5], ['full', 2.4], ['moustache', 1.1], ['goatee', 1.1], ['chinstrap', 0.7]]);
    if (f.beard === 'stubble') { f.stubble = '#3a2c24'; f.stubbleD = 0.35 + r() * 0.3; f.beard = undefined; }
    else if (f.beard) f.beardCol = age === 'old' && r() < 0.7 ? pick(r, grey) : sp.hair;
  }
  sp.face = f;
  // glasses
  if (sp.glasses === undefined && sp.bigGlasses === undefined && !kid) {
    const pg = age === 'old' ? 0.4 : age === 'adult' ? 0.22 : 0.1;
    if (r() < pg) sp.glasses = { frame: wpick(r, [['#18161a', 6], ['#5a3a1e', 2], ['#8a6a3a', 1], ['#c8c4bc', 0.8]]), style: wpick(r, [['rect', 4], ['round', 2.5], ['big', 1.3]]), tortoise: r() < 0.2 };
  }
  if (!keep) {
    sp.tw = (sp.tw || 12) + (r() < 0.5 ? 0 : sp.tw ? Math.round(rng2(r, -1, 1)) : Math.round(rng2(r, -1, 1.5)));
    if (!sp.leg) sp.leg = kid ? 11 : 19 + Math.round(rng2(r, -1, 1.5));
    if (t.varyTop) { sp.top = wpick(r, tops); }
    if (t.varyBottom) sp.bottom = { ...sp.bottom, col: pick(r, bottomColors) };
    if (t.varyShoes) sp.shoes = pick(r, shoeColors);
  }
  sp.fem = sex === 'f'; sp.sex = sex; sp.ageGroup = age;
  if (sp.fem && !sp.tw) sp.tw = 11;
  return finalize(sp);
}

// more colour: everyday clothes get more saturated, near-black ones a little blue so the shading still shows (the nonna and the metal look stay dark)
const sat = (c, k) => { const v = ci(c), r = v >> 16, g = (v >> 8) & 255, b = v & 255, m = (r + g + b) / 3; const f = x => Math.max(0, Math.min(255, Math.round(m + (x - m) * k))); return '#' + [f(r), f(g), f(b)].map(x => x.toString(16).padStart(2, '0')).join(''); };
const lift = c => lumi(c) < 0.13 ? hexOf(mixc(c, '#3b4262', 0.2)) : sat(c, lumi(c) > 0.85 ? 1 : 1.28);
function punch(sp) {
  if (sp._punched) return; sp._punched = true;
  if (sp.top) sp.top = lift(sp.top);
  if (sp.bottom && sp.bottom.col && sp.bottom.type !== 'robe') sp.bottom = { ...sp.bottom, col: lift(sp.bottom.col) };
  if (sp.bottom && sp.bottom.type === 'robe') sp.bottom = { ...sp.bottom, col: lift(sp.bottom.col) };
  if (sp.shoes && lumi(sp.shoes) < 0.1) sp.shoes = hexOf(mixc(sp.shoes, '#3b4262', 0.18));
}

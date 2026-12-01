import { isFiniteTuple, isHexColor, isNonnegative, isRecord as record, isPositive as positive,
  isUnitInterval, validateFields } from '../../src/engine/assets/validation.js';

export const TRAFFIC_CAR_BODIES_ID = 'traffic-car-bodies';
export const SPECIAL_TRAFFIC_MODELS_ID = 'special-traffic-models';
export const TRAM_VEHICLE_ID = 'tram-vehicle';
export const PUBLIC_TRAFFIC_BODIES_ID = 'public-traffic-bodies';

const modelNames = ['panda', 'punto', 'smart', 'sedan'];
const dimensions = ['length', 'width', 'height', 'beltHeight', 'roofInset', 'wheelOverhang', 'wheelRadius'];
const profileOffsets = ['cabinRear', 'cabinFront', 'roofRear', 'roofFront'];

export function validateTrafficCarBodies(definition, fail) {
  const { generator, models } = definition;
  for (const key of Object.keys(definition)) {
    if (!['id', 'schemaVersion', 'category', 'generator', 'dependencies', 'models'].includes(key)) {
      fail(key, 'unknown vehicle profile field');
    }
  }
  if (generator !== TRAFFIC_CAR_BODIES_ID) fail('generator', 'expected traffic-car-bodies');
  if (!record(models)) fail('models', 'expected named traffic car bodies');
  for (const name of Object.keys(models)) {
    if (!modelNames.includes(name)) fail('models.' + name, 'unknown body');
  }
  for (const name of modelNames) {
    const body = models[name], field = 'models.' + name;
    if (!record(body)) fail(field, 'expected a body profile');
    for (const key of Object.keys(body)) {
      if (![...dimensions, ...profileOffsets, 'trunk'].includes(key)) fail(field + '.' + key, 'unknown body field');
    }
    for (const key of dimensions) {
      if (!positive(body[key])) fail(field + '.' + key, 'expected a positive dimension');
    }
    for (const key of profileOffsets) {
      if (!Number.isFinite(body[key]) || Math.abs(body[key]) >= body.length / 2) {
        fail(field + '.' + key, 'expected an offset within the body length');
      }
    }
    if (body.cabinRear >= body.cabinFront || body.roofRear >= body.roofFront ||
        body.beltHeight >= body.height || body.roofInset >= body.width / 2 || body.wheelOverhang >= body.length / 2) {
      fail(field, 'inconsistent body dimensions');
    }
    if (body.trunk !== undefined && typeof body.trunk !== 'boolean') fail(field + '.trunk', 'expected a boolean');
  }
}

const knownSpecialModels = ['polizia', 'carab', 'apePol', 'monopattino', 'teamBus'];
const specialBases = ['sedan', 'pickup', 'stand-up-scooter', 'city-bus'];
const ascending = range => isFiniteTuple(range, 2) && range[0] < range[1];
const boundedInteger = (value, upper) => Number.isSafeInteger(value) && value >= 1 && value <= upper;

function trafficPart(part, { roofRelative = false, directedX = false, jacket = false, loudspeaker = false, cartWheel = false }, field, fail) {
  if (part?.kind === 'loudspeaker' && loudspeaker) {
    validateFields(part, ['kind', 'at'], field, fail);
    if (!isFiniteTuple(part.at, 3)) fail(field, 'expected a loudspeaker anchor');
    return;
  }
  if (part?.kind === 'cart-wheel' && cartWheel) {
    validateFields(part, ['kind', 'at', 'radius', 'rim', 'spokes'], field, fail);
    if (!isFiniteTuple(part.at, 3) || !positive(part.radius) || ![part.rim, part.spokes].every(isHexColor)) {
      fail(field, 'invalid wooden cart wheel');
    }
    return;
  }
  if (part?.kind === 'wheel') {
    validateFields(part, ['kind', 'at', 'radius', 'width', 'segments'], field, fail);
    if (!isFiniteTuple(part.at, 2) || !positive(part.radius) || !positive(part.width) ||
      !boundedInteger(part.segments, 32) || part.segments < 3) fail(field, 'invalid wheel');
    return;
  }
  const colored = () => (isHexColor(part.color) || (jacket && part.color === 'jacket')) &&
    (part.tint === undefined || isUnitInterval(part.tint));
  if (part?.kind === 'cylinder') {
    validateFields(part, ['kind', 'at', 'radius', 'length', 'axis', 'segments', 'color', 'tint'], field, fail);
    if (!isFiniteTuple(part.at, 3) || !positive(part.radius) || !positive(part.length) ||
      !['x', 'y'].includes(part.axis) || !boundedInteger(part.segments, 32) || part.segments < 3 || !colored()) {
      fail(field, 'invalid traffic cylinder');
    }
    return;
  }
  if (part?.kind === 'prism' || part?.kind === 'hexa') {
    const prism = part.kind === 'prism';
    const shape = prism ? ['bottom', 'floor', 'top', 'ceiling'] : ['vertices'];
    validateFields(part, ['kind', ...shape, 'color', 'tint'], field, fail);
    if (!colored()) fail(field, 'invalid traffic geometry');
    const rect = values => isFiniteTuple(values, 4) && values[0] < values[1] && values[2] < values[3];
    if (prism ? !rect(part.bottom) || !rect(part.top) || !Number.isFinite(part.floor) ||
      !Number.isFinite(part.ceiling) || part.floor >= part.ceiling :
      !Array.isArray(part.vertices) || part.vertices.length !== 8 ||
      !part.vertices.every(vertex => isFiniteTuple(vertex, 3)) ||
      new Set(part.vertices.map(vertex => vertex.join(','))).size !== 8) fail(field, 'invalid traffic dimensions');
    return;
  }
  const wedge = part?.kind === 'wedge';
  validateFields(part, ['kind', 'bounds', 'color', 'tint', wedge ? 'inset' : 'roofRelative'], field, fail);
  if ((!wedge && part.kind !== 'box') || !isFiniteTuple(part.bounds, wedge ? 7 : 6) ||
    !colored()) fail(field, 'invalid traffic geometry');
  const [x0, x1, a, b, c, d, e] = part.bounds;
  if ((directedX ? x0 === x1 : x0 >= x1) || (wedge ?
    b >= d || a > Math.min(c, e) || a === Math.max(c, e) ||
      (part.inset !== undefined && (!isNonnegative(part.inset) || part.inset * 2 >= x1 - x0)) :
    a >= b || c >= d || (part.roofRelative !== undefined && !(roofRelative && typeof part.roofRelative === 'boolean')))) fail(field, 'invalid traffic dimensions');
}

function trafficParts(parts, rules, field, fail) {
  if (!Array.isArray(parts) || !parts.length || parts.length > 128) fail(field, 'expected a bounded model assembly');
  for (const [index, part] of parts.entries()) trafficPart(part, rules, field + '.' + index, fail);
}

export function validateSpecialTrafficModels(definition, fail) {
  validateFields(definition, ['schemaVersion', 'id', 'category', 'generator', 'dependencies', 'models', 'lightbar', 'decal'], 'definition', fail);
  if (definition.generator !== SPECIAL_TRAFFIC_MODELS_ID) fail('generator', 'expected special traffic models');
  if (!definition.dependencies?.includes(TRAFFIC_CAR_BODIES_ID)) fail('dependencies', 'expected shared traffic car bodies');
  const { models, decal, lightbar } = definition;
  validateFields(lightbar, ['base', 'left', 'right', 'edge', 'baseDepth', 'coverDepth', 'baseHeight', 'coverTop', 'middle'], 'lightbar', fail);
  if (![lightbar.base, lightbar.left, lightbar.right].every(isHexColor) || ![
    lightbar.edge, lightbar.baseDepth, lightbar.coverDepth, lightbar.baseHeight, lightbar.coverTop, lightbar.middle,
  ].every(positive) || lightbar.coverDepth > lightbar.baseDepth || lightbar.coverTop <= lightbar.baseHeight) fail('lightbar', 'invalid shared lightbar parts');
  validateFields(decal, ['side', 'heights', 'length', 'textureSize', 'colors', 'border', 'label', 'labelY', 'font', 'roughness'], 'decal', fail);
  validateFields(decal.colors, ['background', 'border', 'text'], 'decal.colors', fail);
  if (!positive(decal.side) || !ascending(decal.heights) || !ascending(decal.length) ||
    !isFiniteTuple(decal.textureSize, 2) || !decal.textureSize.every(value => boundedInteger(value, 1024)) ||
    ![decal.colors.background, decal.colors.border, decal.colors.text].every(isHexColor) ||
    !positive(decal.border) || decal.border * 2 >= decal.textureSize[1] ||
    !isNonnegative(decal.labelY) || decal.labelY >= decal.textureSize[1] ||
    ![decal.label, decal.font].every(value => typeof value === 'string' && value.trim() && value.length <= 120) ||
    !isUnitInterval(decal.roughness)) fail('decal', 'invalid traffic decal dimensions or style');
  if (!Array.isArray(models) || !models.length || models.length > 32) fail('models', 'expected a bounded model list');
  const names = new Set();
  for (const [i, model] of models.entries()) {
    const field = 'models.' + i;
    validateFields(model, ['name', 'base', 'parts', 'lightbar'], field, fail);
    if (typeof model.name !== 'string' || !/^[a-z][a-zA-Z0-9]*$/.test(model.name) || names.has(model.name) ||
      !specialBases.includes(model.base)) fail(field, 'invalid special traffic model');
    const sedan = model.base === 'sedan';
    names.add(model.name);
    trafficParts(model.parts, { roofRelative: sedan }, field + '.parts', fail);
    if (model.lightbar === undefined) continue;
    const mount = model.lightbar;
    validateFields(mount, ['height', 'z', 'halfWidth', 'glow', 'roofRelative'], field + '.lightbar', fail);
    validateFields(mount.glow, ['x', 'y'], field + '.lightbar.glow', fail);
    if (![mount.height, mount.z, mount.glow.y].every(Number.isFinite) || !positive(mount.glow.x) ||
      !positive(mount.halfWidth) || mount.halfWidth <= lightbar.middle ||
      (mount.roofRelative !== undefined && !(sedan && typeof mount.roofRelative === 'boolean'))) {
      fail(field + '.lightbar', 'invalid lightbar mount or glow anchor');
    }
  }
  if (knownSpecialModels.some(name => !names.has(name))) fail('models', 'missing a model required by traffic');
}

export function validatePublicTrafficBodies(definition, fail) {
  validateFields(definition, ['schemaVersion', 'id', 'category', 'generator', 'dependencies', 'models', 'busSigns', 'scooter', 'ape', 'horseDrawn'], 'definition', fail);
  if (definition.generator !== PUBLIC_TRAFFIC_BODIES_ID) fail('generator', 'expected public traffic bodies');
  if (!definition.dependencies?.includes(TRAFFIC_CAR_BODIES_ID)) fail('dependencies', 'expected shared traffic car bodies');
  const { models, busSigns, scooter, ape } = definition;
  validateFields(models, ['taxi', 'van', 'bus'], 'models', fail);
  for (const name of ['taxi', 'van', 'bus']) {
    const parts = models[name], field = 'models.' + name;
    // Both side strips use the original winding inputs and may span X in opposite directions.
    const rules = { roofRelative: name === 'taxi', directedX: name === 'bus' };
    trafficParts(parts, rules, field, fail);
  }
  validateFields(busSigns, ['front', 'sides'], 'busSigns', fail);
  validateFields(busSigns.front, ['halfWidth', 'height', 'z'], 'busSigns.front', fail);
  validateFields(busSigns.sides, ['x', 'height', 'length'], 'busSigns.sides', fail);
  if (!positive(busSigns.front.halfWidth) || !positive(busSigns.front.z) || !ascending(busSigns.front.height) ||
    !positive(busSigns.sides.x) || !ascending(busSigns.sides.height) ||
    !ascending(busSigns.sides.length)) fail('busSigns', 'invalid destination display panels');
  validateFields(scooter, ['body', 'helmeted', 'open'], 'scooter', fail);
  trafficParts(scooter.body, { jacket: true }, 'scooter.body', fail);
  for (const name of ['helmeted', 'open']) {
    const appearance = scooter[name], field = 'scooter.' + name;
    validateFields(appearance, ['jacket', 'head'], field, fail);
    if (!isHexColor(appearance.jacket) || appearance.head?.kind !== 'box') fail(field, 'invalid scooter rider appearance');
    trafficPart(appearance.head, {}, field + '.head', fail);
  }
  validateFields(ape, ['cab', 'pickup', 'loads', 'vendors', 'loudspeaker'], 'ape', fail);
  for (const name of ['cab', 'pickup', 'loudspeaker']) trafficParts(ape[name], {}, 'ape.' + name, fail);
  if (ape.loudspeaker.some(part => part.kind !== 'box' && part.kind !== 'hexa')) {
    fail('ape.loudspeaker', 'expected rigid loudspeaker parts');
  }
  const loadNames = ['crates', 'tarp'], vendorNames = ['fruit', 'sfincione', 'food'];
  validateFields(ape.loads, loadNames, 'ape.loads', fail);
  validateFields(ape.vendors, vendorNames, 'ape.vendors', fail);
  for (const name of loadNames) trafficParts(ape.loads[name], {}, 'ape.loads.' + name, fail);
  for (const name of vendorNames) trafficParts(ape.vendors[name], { loudspeaker: true }, 'ape.vendors.' + name, fail);
  validateHorseDrawn(definition.horseDrawn, fail);
}

function validateHorseDrawn(profile, fail) {
  validateFields(profile, ['horse', 'carriage', 'cart', 'seats'], 'horseDrawn', fail);
  const { horse, carriage, cart, seats } = profile;
  validateFields(horse, ['body', 'plume'], 'horseDrawn.horse', fail);
  for (const key of ['body', 'plume']) {
    const field = 'horseDrawn.horse.' + key;
    trafficParts(horse[key], {}, field, fail);
    if (horse[key].some(part => !['box', 'hexa', 'prism'].includes(part.kind))) fail(field, 'expected rigid horse parts');
  }
  const carriageParts = ['cabin', 'normal', 'tour', 'running'];
  validateFields(carriage, ['horseOffset', 'centerOffset', ...carriageParts], 'horseDrawn.carriage', fail);
  if (!Number.isFinite(carriage.horseOffset) || !Number.isFinite(carriage.centerOffset)) {
    fail('horseDrawn.carriage', 'expected horse and vehicle offsets');
  }
  for (const key of carriageParts) trafficParts(carriage[key], {}, 'horseDrawn.carriage.' + key, fail);
  validateFields(cart, ['dimensions', 'parts'], 'horseDrawn.cart', fail);
  const dimensions = ['y0', 'z0', 'z1', 'hw', 'wy', 'wz', 'wx', 'HZ', 'SH'];
  validateFields(cart.dimensions, dimensions, 'horseDrawn.cart.dimensions', fail);
  if (!dimensions.every(key => Number.isFinite(cart.dimensions[key])) ||
    !['y0', 'hw', 'wy', 'wx'].every(key => positive(cart.dimensions[key])) ||
    cart.dimensions.z0 >= cart.dimensions.z1) fail('horseDrawn.cart.dimensions', 'invalid cart dimensions');
  trafficParts(cart.parts, { cartWheel: true }, 'horseDrawn.cart.parts', fail);
  validateFields(seats, ['scale', 'driver', 'passengers', 'cartDriver'], 'horseDrawn.seats', fail);
  if (!positive(seats.scale) || !Array.isArray(seats.passengers) || seats.passengers.length !== 2) {
    fail('horseDrawn.seats', 'expected two passenger seats and a scale');
  }
  for (const [index, seat] of [seats.driver, ...seats.passengers, seats.cartDriver].entries()) {
    const field = 'horseDrawn.seats.' + index;
    validateFields(seat, ['x', 'y', 'z'], field, fail);
    if (![seat.x, seat.y, seat.z].every(Number.isFinite)) fail(field, 'expected finite seat coordinates');
  }
}

export function validateTramVehicle(definition, fail) {
  validateFields(definition, ['schemaVersion', 'id', 'category', 'generator', 'dependencies', 'module', 'shell',
    'material', 'motion', 'collision'], 'definition', fail);
  if (definition.generator !== TRAM_VEHICLE_ID) fail('generator', 'expected a tram vehicle');
  const { module, shell, material, motion, collision } = definition;
  validateFields(module, ['count', 'length', 'gap', 'halfWidth'], 'module', fail);
  if (!boundedInteger(module.count, 8) || !positive(module.length) || !isNonnegative(module.gap) ||
    !positive(module.halfWidth)) fail('module', 'expected positive tram module dimensions');
  const panelFields = {
    body: [], windows: ['sideScale', 'frontOffset'], skirt: ['sideScale'], band: ['sideScale', 'brightness'],
  };
  validateFields(shell, [...Object.keys(panelFields), 'roof'], 'shell', fail);
  for (const [name, extras] of Object.entries(panelFields)) {
    const panel = shell[name], field = 'shell.' + name;
    validateFields(panel, ['color', 'height', ...extras], field, fail);
    if (!isHexColor(panel.color) || !ascending(panel.height) || panel.height[0] < 0 ||
      (extras.includes('sideScale') && (!positive(panel.sideScale) || panel.sideScale <= 1)) ||
      (extras.includes('frontOffset') && !positive(panel.frontOffset)) ||
      (extras.includes('brightness') && !isUnitInterval(panel.brightness))) fail(field, 'invalid tram panel');
  }
  validateFields(shell.roof, ['color', 'frontTrimDepth'], 'shell.roof', fail);
  if (!isHexColor(shell.roof.color) || !positive(shell.roof.frontTrimDepth) ||
    shell.roof.frontTrimDepth >= module.length / 2) fail('shell.roof', 'invalid roof trim');
  validateFields(material, ['roughness', 'metalness', 'lineFade'], 'material', fail);
  if (![material.roughness, material.metalness, material.lineFade].every(isUnitInterval)) fail('material', 'invalid tram material');
  validateFields(motion, ['speed', 'acceleration', 'deceleration', 'stopSeconds'], 'motion', fail);
  if (![motion.speed, motion.acceleration, motion.deceleration, motion.stopSeconds].every(positive)) fail('motion', 'invalid tram motion');
  validateFields(collision, ['carRadius', 'tramRadius', 'carOffsets', 'tramOffsets'], 'collision', fail);
  const offsets = list => Array.isArray(list) && list.length >= 1 && list.length <= 8 && list.every(Number.isFinite);
  if (![collision.carRadius, collision.tramRadius].every(positive) || !offsets(collision.carOffsets) ||
    !offsets(collision.tramOffsets) || collision.tramOffsets.some(offset => Math.abs(offset) > module.length / 2)) {
    fail('collision', 'invalid vehicle contact circles');
  }
}

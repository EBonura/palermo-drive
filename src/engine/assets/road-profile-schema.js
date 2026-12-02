import { isPositive as positive, isNonnegative as nonnegative, isUnitInterval as unit, isHexColor as color, isFiniteTuple, hasOwn, isRecord } from './validation.js';

export const CARRIAGEWAY_WIDTHS_ID = 'carriageway-widths';
export const STREET_SURFACE_PROFILE_ID = 'street-surface-profile';
export const ROADWORK_RAMPS_ID = 'roadwork-ramps';
export const ROADWORK_KIT_ID = 'roadwork-kit';

export function validateCarriagewayWidths(definition, fail) {
  const { generator, widths, fallbackWidth } = definition;
  for (const key of Object.keys(definition)) {
    if (!['id', 'schemaVersion', 'category', 'generator', 'dependencies', 'widths', 'fallbackWidth'].includes(key)) {
      fail(key, 'unknown road profile field');
    }
  }
  if (generator !== CARRIAGEWAY_WIDTHS_ID) fail('generator', 'expected carriageway-widths');
  if (!isRecord(widths) || !Object.keys(widths).length) {
    fail('widths', 'expected named road widths');
  }
  for (const [kind, width] of Object.entries(widths)) {
    if (!/^[a-z][a-z_]*$/.test(kind) || !positive(width)) {
      fail('widths.' + kind, 'expected a road kind with a positive width');
    }
  }
  if (!positive(fallbackWidth)) fail('fallbackWidth', 'expected a positive width');
}

export function validateRoadworkRamps(definition, fail) {
  const { id, generator, kinds, spots, workZone, palette, sticker } = definition;
  const exact = (value, fields) => isRecord(value) && Object.keys(value).length === fields.length
    && fields.every(field => hasOwn(value, field));
  if (id !== ROADWORK_RAMPS_ID || generator !== ROADWORK_RAMPS_ID) fail('generator', 'expected roadwork-ramps');
  const fields = ['id', 'schemaVersion', 'category', 'generator', 'dependencies', 'kinds', 'spots', 'workZone', 'palette', 'sticker'];
  for (const key of Object.keys(definition)) if (!fields.includes(key)) fail(key, 'unknown ramp field');
  if (!exact(kinds, ['ramp', 'truck'])) fail('kinds', 'expected the ramp and truck profiles');
  for (const [kind, deck] of Object.entries(kinds)) {
    const field = 'kinds.' + kind;
    if (!exact(deck, ['w', 'profile'])) fail(field, 'expected a width and a deck profile');
    const { w, profile } = deck;
    if (!positive(w) || !Array.isArray(profile) || profile.length < (kind === 'truck' ? 3 : 2)) {
      fail(field, 'expected a positive width and a deck profile');
    }
    for (const [index, point] of profile.entries()) {
      if (!isFiniteTuple(point, 2) || !nonnegative(point[1]) || (index === 0
        ? point[0] !== 0 || point[1] !== 0 : point[0] <= profile[index - 1][0])) {
        fail(field + '.profile.' + index, 'expected ascending stations from [0,0] and nonnegative heights');
      }
    }
  }
  if (!exact(workZone, ['before', 'after', 'widthExtra', 'kerbGap']) || !Object.values(workZone).every(nonnegative)) {
    fail('workZone', 'expected nonnegative work zone dimensions');
  }
  if (!Array.isArray(spots) || !spots.length) fail('spots', 'expected surveyed ramp placements');
  for (const [index, spot] of spots.entries()) {
    if (!Array.isArray(spot) || spot.length !== 6 || !spot.slice(0, 3).every(Number.isFinite)
      || !hasOwn(kinds, spot[3]) || !positive(spot[4]) || typeof spot[5] !== 'string' || !spot[5].trim()) {
      fail('spots.' + index, 'expected [x,z,heading,kind,kerb distance,location]');
    }
  }
  const colors = ['yellow', 'black', 'plate', 'plateD', 'dark', 'white', 'red', 'orange', 'amber', 'blue', 'deck', 'sand', 'grey'];
  if (!exact(palette, colors) || !Object.values(palette).every(value => isFiniteTuple(value, 3) && value.every(unit))) {
    fail('palette', 'expected every ramp color as three unit components');
  }
  if (!Array.isArray(sticker) || sticker.length !== 2 || !sticker.every(line => typeof line === 'string' && line.trim())) {
    fail('sticker', 'expected two label lines');
  }
}

const LAYER_ORDER = ['asphalt', 'paving', 'sand', 'verge', 'water', 'raised', 'median', 'green'];
const TEXTURES = ['asphalt', 'balate', 'sidewalk', 'median', 'verge', 'yard', 'grass', 'sand', 'terrain'];
const pair = value => isFiniteTuple(value, 2);

export function validateStreetSurfaceProfile(definition, fail) {
  function record(value, field, required, optional = []) {
    if (!isRecord(value)) fail(field, 'expected a record');
    for (const key of required) if (!hasOwn(value, key)) {
      fail(field + key, 'required field');
    }
    for (const key of Object.keys(value)) if (!required.includes(key) && !optional.includes(key)) {
      fail(field + key, 'unknown street surface field');
    }
  }

  record(definition, '', ['id', 'schemaVersion', 'category', 'generator', 'curb', 'layers', 'yard'], ['dependencies']);
  if (definition.id !== STREET_SURFACE_PROFILE_ID || definition.generator !== STREET_SURFACE_PROFILE_ID) {
    fail('generator', 'expected street-surface-profile');
  }
  const { curb, layers, yard } = definition;
  record(curb, 'curb.', ['height', 'topWidth', 'topClearance', 'color', 'roughness']);
  if (!positive(curb.height) || !positive(curb.topWidth) || !nonnegative(curb.topClearance)) fail('curb', 'invalid curb dimensions');
  if (!color(curb.color) || !unit(curb.roughness)) fail('curb', 'invalid curb material');
  if (!Array.isArray(layers) || layers.length !== LAYER_ORDER.length) fail('layers', 'expected all street layers in render order');
  for (const [index, layer] of layers.entries()) {
    const field = 'layers.' + index;
    record(layer, field + '.', ['kind', 'lift', 'texture', 'roughness', 'polygonOffset'], ['color', 'relativeToCurb']);
    if (layer.kind !== LAYER_ORDER[index]) fail(field + '.kind', 'unexpected street layer order');
    if (!Number.isFinite(layer.lift) || (layer.relativeToCurb !== undefined && typeof layer.relativeToCurb !== 'boolean')) {
      fail(field + '.lift', 'invalid layer elevation');
    }
    if (!unit(layer.roughness) || !pair(layer.polygonOffset)) fail(field, 'invalid layer material');
    if (layer.texture === null ? !color(layer.color) : !TEXTURES.includes(layer.texture) || layer.color !== undefined) {
      fail(field, 'expected a texture or an untextured color');
    }
  }

  record(yard, 'yard.', ['texture', 'roughness', 'polygonOffset', 'colorScale', 'width', 'islandWidth',
    'sparseWallDensity', 'historic', 'portBounds', 'fastRoadDistance', 'fastRoadMargin']);
  if (!TEXTURES.includes(yard.texture) || !unit(yard.roughness) || !pair(yard.polygonOffset) ||
      !Array.isArray(yard.colorScale) || yard.colorScale.length !== 3 || !yard.colorScale.every(nonnegative)) {
    fail('yard', 'invalid yard material');
  }
  record(yard.width, 'yard.width.', ['raised', 'paving']);
  if (!positive(yard.width.raised) || !positive(yard.width.paving) || !positive(yard.islandWidth) ||
      !unit(yard.sparseWallDensity) || !positive(yard.fastRoadDistance) || !nonnegative(yard.fastRoadMargin)) {
    fail('yard', 'invalid yard classification thresholds');
  }
  const { historic, portBounds } = yard;
  record(historic, 'yard.historic.', ['slabRadius', 'fadeStart', 'fadeEnd']);
  if (!nonnegative(historic.slabRadius) || !Number.isFinite(historic.fadeStart) || !Number.isFinite(historic.fadeEnd) ||
      historic.slabRadius > historic.fadeStart || historic.fadeStart >= historic.fadeEnd) fail('yard.historic', 'invalid historic radii');
  record(portBounds, 'yard.portBounds.', ['x0', 'x1', 'z0', 'z1']);
  if (!Object.values(portBounds).every(Number.isFinite) || portBounds.x0 >= portBounds.x1 || portBounds.z0 >= portBounds.z1) {
    fail('yard.portBounds', 'expected ascending finite bounds');
  }
}

export function validateRoadworkKit(definition, fail) {
  const fields = ['id', 'schemaVersion', 'category', 'generator', 'dependencies', 'trestle', 'warningBoard', 'cone', 'lamp'];
  for (const key of Object.keys(definition)) if (!fields.includes(key)) fail(key, 'unknown roadwork kit field');
  if (definition.id !== ROADWORK_KIT_ID || definition.generator !== ROADWORK_KIT_ID) fail('generator', 'expected roadwork-kit');
  const pos3 = v => isFiniteTuple(v, 3) && v.every(positive);
  const { trestle, warningBoard, cone, lamp } = definition;
  if (!isRecord(trestle) || !positive(trestle.boardY) || !positive(trestle.boardHeight) || !positive(trestle.boardDepth)
    || !nonnegative(trestle.boardGap) || !color(trestle.boardColor) || !positive(trestle.legWidth)
    || !positive(trestle.legHeight) || !positive(trestle.legDepth) || !nonnegative(trestle.legInset) || !color(trestle.legColor)) {
    fail('trestle', 'invalid roadwork trestle template');
  }
  if (!isRecord(warningBoard) || !positive(warningBoard.closedPostOffset) || !positive(warningBoard.closedPostSize)
    || !positive(warningBoard.closedPostHeight) || !pos3(warningBoard.closedBoardSize) || !positive(warningBoard.closedBoardY)
    || !positive(warningBoard.approachPostSize) || !positive(warningBoard.approachPostHeight)
    || !pos3(warningBoard.approachBoardSize) || !positive(warningBoard.approachBoardY)
    || !color(warningBoard.postColor) || !color(warningBoard.boardColor)) {
    fail('warningBoard', 'invalid roadwork warning board template');
  }
  if (!isRecord(cone) || !pos3(cone.baseSize) || !color(cone.baseColor) || !positive(cone.radiusBottom)
    || !positive(cone.radiusTop) || !positive(cone.height) || !color(cone.color)) {
    fail('cone', 'invalid roadwork cone template');
  }
  if (!isRecord(lamp) || !pos3(lamp.size) || !positive(lamp.yOffset) || !color(lamp.color)) {
    fail('lamp', 'invalid roadwork lamp template');
  }
}

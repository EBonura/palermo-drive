import { isPositive as positive, isNonnegative as nonnegative, isUnitInterval as unit, isHexColor as color, isFiniteTuple, hasOwn, isRecord } from './validation.js';

export const CARRIAGEWAY_WIDTHS_ID = 'carriageway-widths';
export const STREET_SURFACE_PROFILE_ID = 'street-surface-profile';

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

import { hasOwn, isFiniteTuple, isHexColor, isPositive, isRecord, isUnitInterval, optionalField, validateFields } from './validation.js';

export const SUPERMARKET_SIGNS_ID = 'supermarket-signs';
export const supermarketSignOrder = ['conad', 'sisa', 'lidl', 'deco', 'ard', 'eurospin', 'famila', 'penny',
  'todis', 'paghi-poco', 'coop', 'prezzemolo-vitale', 'md', 'crai', 'despar', 'sigma'];

export function validateSupermarketSigns(definition, fail) {
  const { generator, brands } = definition;
  validateFields(definition, ['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'brands'], 'definition', fail);
  if (generator !== SUPERMARKET_SIGNS_ID) fail('generator', 'expected supermarket-signs');
  if (!Array.isArray(brands) || brands.length !== supermarketSignOrder.length) fail('brands', 'expected the supermarket atlas slots');
  for (const [index, brand] of brands.entries()) {
    const field = 'brands.' + index;
    if (!isRecord(brand)) fail(field, 'expected a supermarket sign');
    validateFields(brand, ['id', 'real', 'name', 'slogan', 'match', 'band', 'trim'], field, fail);
    if (brand.id !== supermarketSignOrder[index]) fail(field + '.id', 'unexpected supermarket atlas slot');
    for (const key of ['real', 'name', 'slogan', 'match']) {
      if (typeof brand[key] !== 'string' || !brand[key].length) fail(field + '.' + key, 'expected text');
    }
    if (!isHexColor(brand.band) || !isHexColor(brand.trim)) fail(field, 'expected hex colors for band and trim');
    try { new RegExp(brand.match, 'i'); }
    catch { fail(field + '.match', 'invalid shop name pattern'); }
  }
}

export const PUB_FRONT_GENERATOR = 'pub-front';
const pubFrontPainters = new Set([
  'drunksAwning', 'drunksInside', 'drunksShutter', 'drunksSign', 'drunksWall', 'krustDoorway', 'krustShutter',
  'krustSign', 'krustWall', 'lizDoor', 'lizSign', 'lizWall', 'mindInside', 'mindShutter',
  'mindSign', 'mindWall', 'monkeySign', 'monkeyWall', 'pfBanner', 'pfDoor', 'pfSign',
  'pfWall', 'polBoard', 'polInside', 'polShutter', 'polSign', 'polWall', 'slBunting',
  'slGlass', 'slSign', 'slWall', 'tavWall', 'wdLightbox', 'wdNeon', 'wdWall',
  'wdmSign', 'wdmWall',
]);
const frameKinds = /^pub-front-[a-z][a-z0-9]+$/;
const positive = value => isPositive(value) && value <= 100;
const angle = value => Number.isFinite(value) && Math.abs(value) <= Math.PI * 2;
const segments = value => Number.isSafeInteger(value) && value >= 3 && value <= 64;
const position = (value, dimensions) => isFiniteTuple(value, dimensions) && value.every(n => Math.abs(n) <= 100);
const size = (value, dimensions) => position(value, dimensions) && value.every(positive);
const common = { color: isHexColor, at: value => position(value, 3) };
const optional = optionalField;
const checks = {
  box: { ...common, size: value => size(value, 3) },
  cylinder: { ...common, radius: positive, height: positive, segments: optional(segments), topRadius: optional(positive) },
  sphere: { ...common, radius: positive },
  light: { ...common, size: positive, strength: optional(isUnitInterval) },
  pool: { ...common, at: value => position(value, 2), radius: positive, strength: optional(isUnitInterval) },
  chair: { at: value => position(value, 2), yaw: angle, color: optional(isHexColor) },
  table: { at: value => position(value, 2), radius: optional(positive), height: optional(positive), color: optional(isHexColor), top: optional(isHexColor) },
  parasol: { at: value => position(value, 2), color: optional(isHexColor), radius: optional(positive), height: optional(positive) },
  mesh: { ...common, geometry: value => hasOwn(dimensionsByShape, value), dimensions: Array.isArray, scale: optional(value => size(value, 3)), pitch: optional(angle) },
  quad: { at: value => position(value, 3), size: value => size(value, 2), painter: value => pubFrontPainters.has(value),
    options: optional(isRecord), pitch: optional(angle), visibility: optional(value => value === 'open' || value === 'closed') },
  frame: {},
};
const dimensionsByShape = { box: [3, 0], cone: [2, 1], sphere: [1, 2], cylinder: [3, 1] };

export function validatePubFront(definition, fail) {
  validateFields(definition, ['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'parts'], 'definition', fail);
  if (!frameKinds.test(definition.id)) fail('id', 'expected a pub-front ID');
  const { parts } = definition;
  if (!Array.isArray(parts) || !parts.length || parts.length > 200 || parts.at(-1)?.kind !== 'frame') {
    fail('parts', 'expected ordered front parts and a final frame boundary');
  }
  parts.forEach((part, i) => {
    const path = `parts.${i}`;
    const fields = hasOwn(checks, part?.kind) && checks[part.kind];
    if (!fields) fail(path + '.kind', 'unknown pub front part');
    validateFields(part, ['kind', ...Object.keys(fields)], path, fail);
    for (const [key, valid] of Object.entries(fields)) {
      if (!valid(part[key])) fail(path + '.' + key, 'invalid pub front part value');
    }
    if (part.kind === 'mesh') {
      const [count, detail] = dimensionsByShape[part.geometry];
      if (part.dimensions.length !== count + detail || !part.dimensions.slice(0, count).every(positive) ||
        !part.dimensions.slice(count).every(segments)) fail(path + '.dimensions', 'invalid geometry profile');
    }
    if (part.kind === 'quad' && part.options) {
      const { basic, alpha, rough, offset, glow, ry, name } = part.options;
      validateFields(part.options, ['basic', 'alpha', 'rough', 'offset', 'glow', 'ry', 'name'], path + '.options', fail);
      if ([basic, alpha].some(value => value !== undefined && typeof value !== 'boolean') ||
        [rough, glow].some(value => value !== undefined && !isUnitInterval(value)) ||
        (offset !== undefined && !positive(offset)) || (ry !== undefined && !angle(ry)) ||
        (name !== undefined && !['doorway', 'shutter'].includes(name))) fail(path + '.options', 'invalid material or placement options');
    }
  });
}

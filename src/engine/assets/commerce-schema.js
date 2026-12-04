import { checkedFields, hasOwn, isBoolean, isFiniteTuple, isHexColor, isPositive, isRecord, isUnitInterval, optionalField, safeIntegerRange, validateFields } from './validation.js';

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
const segments = safeIntegerRange(3, 64);
const position = (value, dimensions) => isFiniteTuple(value, dimensions) && value.every(n => Math.abs(n) <= 100);
const size = (value, dimensions) => position(value, dimensions) && value.every(positive);
const common = { color: isHexColor, at: value => position(value, 3) };
const optional = optionalField;
const optionalBoolean = optional(isBoolean);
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
function primitiveDimensions(values, [dimensions, subdivisions]) {
  return Array.isArray(values) && values.length === dimensions + subdivisions &&
    values.slice(0, dimensions).every(positive) && values.slice(dimensions).every(segments);
}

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
      if (!primitiveDimensions(part.dimensions, dimensionsByShape[part.geometry])) fail(path + '.dimensions', 'invalid geometry profile');
    }
    if (part.kind === 'quad' && part.options) {
      const { basic, alpha, rough, offset, glow, ry, name } = part.options;
      validateFields(part.options, ['basic', 'alpha', 'rough', 'offset', 'glow', 'ry', 'name'], path + '.options', fail);
      if (![basic, alpha].every(optionalBoolean) ||
        [rough, glow].some(value => value !== undefined && !isUnitInterval(value)) ||
        (offset !== undefined && !positive(offset)) || (ry !== undefined && !angle(ry)) ||
        (name !== undefined && !['doorway', 'shutter'].includes(name))) fail(path + '.options', 'invalid material or placement options');
    }
  });
}

export const FOOD_VENDOR_GENERATOR = 'food-vendor';
const vendorFields = checkedFields('invalid food vendor field');
const vendorPrimitives = { box: dimensionsByShape.box, plane: [2, 0], cylinder: dimensionsByShape.cylinder, sphere: dimensionsByShape.sphere };
const vendorPoint = value => position(value, 3);
const vendorParts = value => Array.isArray(value) && value.length > 0 && value.length <= 120;
const vendorColors = value => Array.isArray(value) && value.length > 0 && value.length <= 8 && value.every(isHexColor);
const vendorFootprint = value => position(value, 4) && value[0] < value[2] && value[1] < value[3];
const vendorText = value => typeof value === 'string' && value.length > 0 && value.length <= 80;
const vendorSign = value => Array.isArray(value) && value.length === 3 && vendorText(value[0]);
const vendorMaterial = {
  kind: value => value === 'standard' || value === 'basic', color: optional(isHexColor),
  roughness: optional(isUnitInterval), metalness: optional(isUnitInterval), opacity: optional(isUnitInterval),
  transparent: optionalBoolean, vertexColors: optionalBoolean, doubleSided: optionalBoolean,
};

export function validateFoodVendor(definition, fail) {
  validateFields(definition, ['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'materials', 'grill', 'kiosk', 'storefront'], 'definition', fail);
  const { materials, grill, kiosk, storefront } = definition;
  if (definition.id !== 'mission-food-vendors') fail('id', 'expected mission-food-vendors');
  if (definition.dependencies?.length) fail('dependencies', 'expected local material profiles');
  vendorFields(grill, { footprint: vendorFootprint, parts: vendorParts, variants: isRecord, canopy: isRecord }, 'grill', fail);
  vendorFields(kiosk, { footprint: vendorFootprint, parts: vendorParts, granita: vendorParts, cornetti: vendorParts, shutter: isRecord,
    sign: value => vendorSign(value) && vendorText(value[1]) && isHexColor(value[2]),
  }, 'kiosk', fail);
  vendorFields(storefront, { materials: isRecord, footprint: vendorFootprint, seller: value => position(value, 2), light: isRecord,
    interaction: isRecord, signPaint: isRecord, parts: vendorParts, signboards: vendorParts,
  }, 'storefront', fail);
  vendorFields(storefront.light, { at: vendorPoint, size: value => size(value, 2),
    opacity: value => position(value, 2) && value.every(isUnitInterval), color: isHexColor,
  }, 'storefront.light', fail);
  vendorFields(storefront.interaction, { offset: positive, color: isHexColor }, 'storefront.interaction', fail);
  vendorFields(storefront.signPaint, { paper: isHexColor, ink: isHexColor, accent: isHexColor }, 'storefront.signPaint', fail);
  const storefrontMaterials = ['cream', 'marble', 'red', 'wood', 'rose2', 'fry', 'glass', 'lamp', 'iron'];
  validateFields(storefront.materials, storefrontMaterials, 'storefront.materials', fail);
  for (const [path, profiles, required] of [
    ['materials', materials, ['coal', 'skewer', 'accent']],
    ['storefront.materials', storefront.materials, storefrontMaterials],
  ]) {
    if (!isRecord(profiles)) fail(path, 'expected material definitions');
    for (const key of required) if (!hasOwn(profiles, key)) fail(path + '.' + key, 'missing runtime material');
    for (const [name, profile] of Object.entries(profiles)) {
      const field = path + '.' + name;
      vendorFields(profile, vendorMaterial, field, fail);
      if (!profile.color && !profile.vertexColors) fail(field, 'expected a color or vertex colors');
      if (profile.kind === 'basic' && (profile.roughness !== undefined || profile.metalness !== undefined)) {
        fail(field, 'basic materials do not support roughness or metalness');
      }
    }
  }
  vendorFields(grill.canopy, {
    size: value => Array.isArray(value) && value.length === 5 && value.slice(0, 2).every(positive) &&
      segments(value[2]) && safeIntegerRange(1, 16)(value[3]) && isBoolean(value[4]),
    colors: value => vendorColors(value) && value.length === 2,
  }, 'grill.canopy', fail);
  vendorFields(grill.variants, { stigghiola: isRecord, pollanche: isRecord }, 'grill.variants', fail);
  for (const [id, variant] of Object.entries(grill.variants)) {
    const path = 'grill.variants.' + id;
    vendorFields(variant, { sign: value => vendorSign(value) && isHexColor(value[1]) && safeIntegerRange(8, 120)(value[2]), food: isRecord }, path, fail);
    vendorFields(variant.food, { size: value => primitiveDimensions(value, vendorPrimitives.cylinder), count: safeIntegerRange(1, 100),
      at: vendorPoint, step: positive, palette: vendorColors }, path + '.food', fail);
  }

  function parts(handles, recipe, path, required, depth = 0, paints = materials) {
    for (const kind of required) if (recipe.filter(part => part?.kind === kind).length !== 1) fail(path, 'expected one ' + kind + ' component');
    recipe.forEach((part, index) => {
      const current = path + '.' + index, kind = part?.kind;
      if (kind === 'food' || kind === 'filling') {
        vendorFields(part, { kind: value => required.includes(value) }, current, fail);
        return;
      }
      const material = value => hasOwn(paints, value) || (kind === 'plane' && value === 'sign');
      const fields = hasOwn(vendorPrimitives, kind) ? { size: values => primitiveDimensions(values, vendorPrimitives[kind]), material } :
        kind === 'group' && depth < 2 ? { parts: vendorParts } :
        kind === 'canopy' && required.includes(kind) ? { material } :
        kind === 'glow' && required.includes(kind) ? {} : null;
      if (!fields) fail(current + '.kind', 'unknown component');
      vendorFields(part, { kind: value => value === kind, at: vendorPoint, rotation: optional(vendorPoint),
        scale: optional(value => size(value, 3)), shadow: optionalBoolean, handle: optional(vendorText), ...fields }, current, fail);
      if (part.handle) {
        if (handles.has(part.handle)) fail(current + '.handle', 'duplicate handle');
        handles.add(part.handle);
      }
      if (kind === 'group') parts(handles, part.parts, current + '.parts', [], depth + 1, paints);
    });
    return handles;
  }
  const grillHandles = parts(new Set(), grill.parts, 'grill.parts', ['food', 'glow', 'canopy']);
  const kioskHandles = parts(new Set(), kiosk.parts, 'kiosk.parts', ['filling']);
  if (!grillHandles.has('coal') || !grillHandles.has('glow')) fail('grill.parts', 'expected coal and glow handles');
  if (!kioskHandles.has('lamp')) fail('kiosk.parts', 'expected a lamp handle');
  if (!parts(new Set(), [kiosk.shutter], 'kiosk.shutter', []).has('shutter')) fail('kiosk.shutter', 'expected a shutter handle');
  parts(new Set(kioskHandles), kiosk.granita, 'kiosk.granita', []);
  parts(new Set(kioskHandles), kiosk.cornetti, 'kiosk.cornetti', []);
  parts(new Set(), storefront.parts, 'storefront.parts', [], 0, storefront.materials);
  if (!storefront.parts.every(({ kind }) => ['box', 'sphere', 'cylinder'].includes(kind))) fail('storefront.parts', 'expected solid primitives');
  parts(new Set(), storefront.signboards, 'storefront.signboards', []);
  if (!storefront.signboards.every(({ kind, material }) => kind === 'plane' && material === 'sign')) fail('storefront.signboards', 'expected sign planes');
}

export const MARKET_STALLS_GENERATOR = 'market-stalls';
export function validateMarketStalls(definition, fail) {
  validateFields(definition, ['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'frame', 'stalls'], 'definition', fail);
  if (definition.id !== MARKET_STALLS_GENERATOR || definition.generator !== MARKET_STALLS_GENERATOR) {
    fail('generator', 'expected market-stalls');
  }
  const part = (row, path) => {
    if (!Array.isArray(row) || row.length < 8 || row.length > 9) fail(path, 'expected stall primitive tuple');
    const [shape] = row;
    if (shape !== 'box' && shape !== 'heap') fail(path + '.0', 'expected box or heap');
    for (let i = 1; i <= 6; i++) if (!Number.isFinite(row[i])) fail(path + '.' + i, 'expected finite coordinate');
    if (!isHexColor(row[7])) fail(path + '.7', 'expected hex color');
    if (row.length === 9 && !(shape === 'heap' ? isPositive(row[8]) : isBoolean(row[8]))) fail(path + '.8', 'invalid primitive option');
  };
  if (!Array.isArray(definition.frame) || !definition.frame.length) fail('frame', 'expected shared stall frame');
  definition.frame.forEach((row, i) => part(row, 'frame.' + i));
  if (!Array.isArray(definition.stalls) || !definition.stalls.length) fail('stalls', 'expected stall profiles');
  definition.stalls.forEach((stall, i) => {
    const p = 'stalls.' + i;
    validateFields(stall, ['kind', 'spillColors', 'spillScale', 'surface', 'extraFrame', 'goods'], p, fail);
    if (typeof stall.kind !== 'string' || !/^[a-z][a-z0-9-]*$/.test(stall.kind)) fail(p + '.kind', 'invalid stall kind');
    if (!Array.isArray(stall.spillColors) || !stall.spillColors.length || !stall.spillColors.every(isHexColor)) fail(p + '.spillColors', 'expected hex colors');
    if (!isPositive(stall.spillScale) || !isHexColor(stall.surface)) fail(p, 'invalid stall spillScale or surface');
    if (!Array.isArray(stall.extraFrame) || !Array.isArray(stall.goods) || !stall.goods.length) fail(p, 'expected extraFrame and goods arrays');
    stall.extraFrame.forEach((row, j) => part(row, `${p}.extraFrame.${j}`));
    stall.goods.forEach((row, j) => part(row, `${p}.goods.${j}`));
  });
}

export const PUB_FURNITURE_GENERATOR = 'pub-furniture-templates';
export function validatePubFurnitureTemplates(definition, fail) {
  validateFields(definition, ['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'chair', 'table', 'parasol'], 'definition', fail);
  if (definition.id !== PUB_FURNITURE_GENERATOR || definition.generator !== PUB_FURNITURE_GENERATOR) {
    fail('generator', 'expected pub-furniture-templates');
  }
  const { chair, table, parasol } = definition;
  validateFields(chair, ['defaultColor', 'seat', 'back', 'legs'], 'chair', fail);
  if (!isHexColor(chair.defaultColor)) fail('chair.defaultColor', 'expected hex color');
  validateFields(chair.seat, ['size', 'y'], 'chair.seat', fail);
  if (!size(chair.seat.size, 3) || !Number.isFinite(chair.seat.y)) fail('chair.seat', 'invalid seat');
  validateFields(chair.back, ['size', 'offset', 'y'], 'chair.back', fail);
  if (!size(chair.back.size, 3) || !position(chair.back.offset, 2) || !Number.isFinite(chair.back.y)) fail('chair.back', 'invalid backrest');
  validateFields(chair.legs, ['radius', 'height', 'segments', 'offsets'], 'chair.legs', fail);
  if (!positive(chair.legs.radius) || !positive(chair.legs.height) || !segments(chair.legs.segments)
    || !Array.isArray(chair.legs.offsets) || !chair.legs.offsets.every(o => position(o, 2))) fail('chair.legs', 'invalid legs');

  validateFields(table, ['defaultRadius', 'defaultHeight', 'defaultColor', 'defaultTop', 'post', 'top', 'base'], 'table', fail);
  if (!positive(table.defaultRadius) || !positive(table.defaultHeight) || !isHexColor(table.defaultColor) || !isHexColor(table.defaultTop)) fail('table', 'invalid table defaults');
  validateFields(table.post, ['radius', 'segments'], 'table.post', fail);
  if (!positive(table.post.radius) || !segments(table.post.segments)) fail('table.post', 'invalid post');
  validateFields(table.top, ['thickness', 'segments'], 'table.top', fail);
  if (!positive(table.top.thickness) || !segments(table.top.segments)) fail('table.top', 'invalid top');
  validateFields(table.base, ['radius', 'height', 'segments'], 'table.base', fail);
  if (!positive(table.base.radius) || !positive(table.base.height) || !segments(table.base.segments)) fail('table.base', 'invalid base');

  validateFields(parasol, ['defaultColor', 'defaultRadius', 'defaultHeight', 'poleColor', 'pole', 'canopy', 'finial'], 'parasol', fail);
  if (!isHexColor(parasol.defaultColor) || !positive(parasol.defaultRadius) || !positive(parasol.defaultHeight) || !isHexColor(parasol.poleColor)) fail('parasol', 'invalid parasol defaults');
  validateFields(parasol.pole, ['radius', 'segments'], 'parasol.pole', fail);
  if (!positive(parasol.pole.radius) || !segments(parasol.pole.segments)) fail('parasol.pole', 'invalid pole');
  validateFields(parasol.canopy, ['height', 'segments', 'yOffset'], 'parasol.canopy', fail);
  if (!positive(parasol.canopy.height) || !segments(parasol.canopy.segments) || !Number.isFinite(parasol.canopy.yOffset)) fail('parasol.canopy', 'invalid canopy');
  validateFields(parasol.finial, ['radius', 'height', 'segments', 'yOffset'], 'parasol.finial', fail);
  if (!positive(parasol.finial.radius) || !positive(parasol.finial.height) || !segments(parasol.finial.segments) || !Number.isFinite(parasol.finial.yOffset)) fail('parasol.finial', 'invalid finial');
}

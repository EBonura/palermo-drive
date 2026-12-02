import { checkedFields, hasOwn, isBoolean, isFiniteTuple, isHexColor, isPositive, isRecord,
  isUnitInterval, optionalField, safeIntegerRange } from './validation.js';

export const FOOD_VENDOR_GENERATOR = 'food-vendor';
const checked = checkedFields('invalid food vendor field');
const optional = optionalField;
const point = value => isFiniteTuple(value, 3) && value.every(n => Math.abs(n) <= 100);
const dimensions = n => value => isFiniteTuple(value, n) && value.every(x => isPositive(x) && x <= 100);
const segments = safeIntegerRange(3, 64);
const primitiveSizes = {
  box: dimensions(3), plane: dimensions(2),
  cylinder: value => dimensions(4)(value) && segments(value[3]),
  sphere: value => dimensions(3)(value) && segments(value[1]) && segments(value[2]),
};
const text = value => typeof value === 'string' && value.length > 0 && value.length <= 80;
const sign = value => Array.isArray(value) && value.length === 3 && text(value[0]);
const footprint = value => isFiniteTuple(value, 4) && value.every(n => Math.abs(n) <= 10) &&
  value[0] < value[2] && value[1] < value[3];
const colors = value => Array.isArray(value) && value.length > 0 && value.length <= 8 && value.every(isHexColor);
const partsList = value => Array.isArray(value) && value.length > 0 && value.length <= 120;
const materialFields = {
  kind: value => value === 'standard' || value === 'basic',
  color: optional(isHexColor), roughness: optional(isUnitInterval), metalness: optional(isUnitInterval),
  opacity: optional(isUnitInterval), transparent: optional(isBoolean),
  vertexColors: optional(isBoolean), doubleSided: optional(isBoolean),
};

export function validateFoodVendor(definition, fail) {
  checked(definition, { id: value => value === 'mission-food-vendors', category: value => value === 'commerce',
    schemaVersion: value => value === 1, generator: value => value === FOOD_VENDOR_GENERATOR,
    dependencies: value => Array.isArray(value) && value.length === 0,
    materials: isRecord, grill: isRecord, kiosk: isRecord }, 'definition', fail);
  const { materials, grill, kiosk } = definition;
  for (const [name, profile] of Object.entries(materials)) {
    checked(profile, materialFields, 'materials.' + name, fail);
    if (!profile.color && !profile.vertexColors) fail('materials.' + name, 'expected a color or vertex colors');
    if (profile.kind === 'basic' && (profile.roughness !== undefined || profile.metalness !== undefined)) {
      fail('materials.' + name, 'basic materials do not support roughness or metalness');
    }
  }
  for (const key of ['coal', 'skewer', 'accent']) {
    if (!hasOwn(materials, key)) fail('materials.' + key, 'missing runtime material');
  }
  checked(grill, { footprint, parts: partsList, variants: isRecord, canopy: isRecord }, 'grill', fail);
  checked(kiosk, { footprint, parts: partsList, granita: partsList, cornetti: partsList, shutter: isRecord,
    sign: value => sign(value) && text(value[1]) && isHexColor(value[2]),
  }, 'kiosk', fail);
  checked(grill.canopy, {
    size: value => Array.isArray(value) && value.length === 5 && value.slice(0, 2).every(isPositive) &&
      segments(value[2]) && safeIntegerRange(1, 16)(value[3]) && isBoolean(value[4]),
    colors: value => colors(value) && value.length === 2,
  }, 'grill.canopy', fail);
  checked(grill.variants, { stigghiola: isRecord, pollanche: isRecord }, 'grill.variants', fail);
  for (const [id, variant] of Object.entries(grill.variants)) {
    const path = 'grill.variants.' + id;
    checked(variant, { sign: value => sign(value) && isHexColor(value[1]) && safeIntegerRange(8, 120)(value[2]), food: isRecord }, path, fail);
    checked(variant.food, { size: primitiveSizes.cylinder, count: safeIntegerRange(1, 100),
      at: point, step: isPositive, palette: colors }, path + '.food', fail);
  }
  function validateParts(parts, path, special, handles = new Set(), depth = 0) {
    for (const [index, part] of parts.entries()) {
      const current = path + '.' + index;
      if (!isRecord(part)) fail(current, 'expected a component');
      const { kind } = part;
      if (kind === 'food' || kind === 'filling') {
        checked(part, { kind: value => special.includes(value) }, current, fail);
        continue;
      }
      const fields = kind === 'group' && depth < 2 ? { parts: partsList } :
        kind === 'glow' && special.includes(kind) ? {} :
        kind === 'canopy' && special.includes(kind) ? { material: value => hasOwn(materials, value) } :
        hasOwn(primitiveSizes, kind) ? { size: primitiveSizes[kind], material: value => value === 'sign' || hasOwn(materials, value) } : null;
      if (!fields) fail(current + '.kind', 'unknown component');
      checked(part, { kind: value => value === kind, at: point, scale: optional(dimensions(3)),
        rotation: optional(point), shadow: optional(isBoolean), handle: optional(text), ...fields }, current, fail);
      if (part.handle) {
        if (handles.has(part.handle)) fail(current + '.handle', 'duplicate handle');
        handles.add(part.handle);
      }
      if (kind === 'group') validateParts(part.parts, current + '.parts', [], handles, depth + 1);
    }
    return handles;
  }
  const grillHandles = validateParts(grill.parts, 'grill.parts', ['food', 'glow', 'canopy']);
  const kioskHandles = validateParts(kiosk.parts, 'kiosk.parts', ['filling']);
  const shutterHandles = validateParts([kiosk.shutter], 'kiosk.shutter', []);
  for (const [parts, path, kinds] of [[grill.parts, 'grill.parts', ['food', 'glow', 'canopy']], [kiosk.parts, 'kiosk.parts', ['filling']]]) {
    for (const kind of kinds) if (parts.filter(part => part.kind === kind).length !== 1) fail(path, 'expected one ' + kind + ' component');
  }
  if (!grillHandles.has('coal') || !grillHandles.has('glow')) fail('grill.parts', 'expected coal and glow handles');
  if (!kioskHandles.has('lamp')) fail('kiosk.parts', 'expected a lamp handle');
  if (!shutterHandles.has('shutter')) fail('kiosk.shutter', 'expected a shutter handle');
  validateParts(kiosk.granita, 'kiosk.granita', []);
  validateParts(kiosk.cornetti, 'kiosk.cornetti', []);
}

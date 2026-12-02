import { checkedFields, hasOwn, isAssetCoordinate, isBoolean, isHexColor, isPositive, isRecord,
  optionalField, safeIntegerRange } from '../engine/assets/validation.js';

export const GARAGE_BAKE_ASSEMBLY = 'garage-bake-assembly';

const segmentCount = safeIntegerRange(3, 64);
const rotation = optionalField(value => isRecord(value) &&
  Object.entries(value).every(([key, angle]) => ['rx', 'ry', 'rz'].includes(key) && isAssetCoordinate(angle)));
const angle = optionalField(isAssetCoordinate);
const lit = optionalField(isBoolean);
const base = [isHexColor, isAssetCoordinate, isAssetCoordinate, isAssetCoordinate];
const signatures = {
  box: [...base, isPositive, isPositive, isPositive, angle, lit, angle, angle],
  cyl: [...base, isPositive, isPositive, isPositive, optionalField(segmentCount), lit, rotation],
  sph: [...base, isPositive, optionalField(segmentCount), lit, rotation],
  tor: [...base, isPositive, isPositive, rotation, lit],
};

const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value);
const parameter = value => typeof value === 'string' && /^[a-z][A-Za-z0-9]*$/.test(value);
const requireFields = checkedFields('invalid field value');

function validatePart(part, path, fail) {
  const [shape, ...args] = part;
  if (!hasOwn(signatures, shape)) fail(path, 'unknown Bake primitive');
  const signature = signatures[shape];
  if (args.length > signature.length || !signature.every((check, index) => check(args[index]))) {
    fail(path, 'invalid ' + shape + ' arguments');
  }
}

function substitute(value, parameters, path, fail) {
  if (typeof value === 'string' && value.startsWith('$')) {
    if (!parameters.has(value.slice(1))) fail(path, 'unknown parameter ' + value);
    return parameters.get(value.slice(1));
  }
  if (isRecord(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, argument]) =>
      [key, substitute(argument, parameters, path, fail)]));
  }
  return value;
}

function readParts(parts, path, fail) {
  if (!Array.isArray(parts) || !parts.length || parts.length > 128 ||
      !parts.every(part => Array.isArray(part) && part.length > 1)) fail(path, 'expected a list of parts');
  return parts;
}

export function compileGarageAssembly({ assemblies, groups, decorations }, fail) {
  if (!isRecord(assemblies) || !Array.isArray(groups) || !groups.length || groups.length > 64) {
    fail('groups', 'expected assemblies and an ordered group list');
  }
  if (decorations !== undefined) {
    if (!Array.isArray(decorations) || !decorations.length || decorations.length > 32) {
      fail('decorations', 'expected a list of wall decoration placements');
    }
    for (const [i, item] of decorations.entries()) {
      requireFields(item, {
        key: id,
        center: value => Array.isArray(value) && value.length === 3 && value.every(isAssetCoordinate),
        size: value => Array.isArray(value) && value.length === 2 && value.every(isPositive),
        face: value => value === 'x' || value === 'z',
      }, 'decorations.' + i, fail);
    }
  }
  for (const [name, assembly] of Object.entries(assemblies)) {
    const path = 'assemblies.' + name;
    if (!id(name) || hasOwn(signatures, name)) fail(path, 'invalid assembly name');
    requireFields(assembly, {
      parameters: names => Array.isArray(names) && names.every(parameter) && new Set(names).size === names.length,
      parts: Array.isArray,
    }, path, fail);
    readParts(assembly.parts, path + '.parts', fail);
  }
  const used = new Set(), names = new Set();
  const result = groups.map((group, i) => {
    const path = 'groups.' + i;
    requireFields(group, { name: id, parts: Array.isArray }, path, fail);
    const { name, parts } = group;
    if (names.has(name)) fail(path + '.name', 'duplicate group name');
    names.add(name);
    return [name, readParts(parts, path, fail).flatMap((part, index) => {
      const field = path + '.' + index, [shape, ...args] = part;
      if (!hasOwn(assemblies, shape)) {
        validatePart(part, field, fail);
        return [part];
      }
      used.add(shape);
      const { parameters, parts: recipe } = assemblies[shape];
      if (args.length !== parameters.length) fail(field, 'wrong number of assembly arguments');
      const values = new Map(parameters.map((key, i) => [key, args[i]]));
      return recipe.map(child => {
        const resolved = child.map(value => substitute(value, values, field, fail));
        validatePart(resolved, field, fail);
        return resolved;
      });
    })];
  });
  for (const name of Object.keys(assemblies)) {
    if (!used.has(name)) fail('assemblies.' + name, 'unused assembly');
  }
  return result;
}

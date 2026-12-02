export const hasOwn = (record, key) => Object.prototype.hasOwnProperty.call(record, key);
export const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const isBoolean = value => typeof value === 'boolean';
export const isPositive = value => Number.isFinite(value) && value > 0;
export const isNonnegative = value => Number.isFinite(value) && value >= 0;
export const isUnitInterval = value => isNonnegative(value) && value <= 1;
export const isHexColor = value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
export const isFiniteTuple = (value, length) =>
  Array.isArray(value) && value.length === length && value.every(Number.isFinite);
export const isCollisionCircle = circle => isFiniteTuple(circle, 3) && circle[2] > 0;
export const optionalField = check => value => value === undefined || check(value);
export const safeIntegerRange = (min, max) => value => Number.isSafeInteger(value) && value >= min && value <= max;

export function checkedFields(invalidValue, invalidRecord = 'expected an object') {
  return (value, checks, path, fail) => {
    if (!isRecord(value)) fail(path, invalidRecord);
    for (const key of Object.keys(value)) {
      if (!hasOwn(checks, key)) fail(path + '.' + key, 'unknown field');
    }
    for (const [key, valid] of Object.entries(checks)) {
      if (!valid(value[key])) fail(path + '.' + key, invalidValue);
    }
  };
}

export function validateFields(value, allowed, field, fail, invalidRecord = 'expected an object') {
  if (!isRecord(value)) fail(field, invalidRecord);
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) fail(field + '.' + key, 'unknown field');
  }
}

export const isAssetCoordinate = value => Number.isFinite(value) && Math.abs(value) <= 100000;
export const isAssetCoordinateTuple = (value, length) =>
  Array.isArray(value) && value.length === length && value.every(isAssetCoordinate);

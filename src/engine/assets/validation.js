export const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const isPositive = value => Number.isFinite(value) && value > 0;
export const isNonnegative = value => Number.isFinite(value) && value >= 0;
export const isUnitInterval = value => isNonnegative(value) && value <= 1;
export const isHexColor = value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
export const isFiniteTuple = (value, length) =>
  Array.isArray(value) && value.length === length && value.every(Number.isFinite);

export function validateFields(value, allowed, field, fail) {
  if (!isRecord(value)) fail(field, 'expected an object');
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) fail(field + '.' + key, 'unknown field');
  }
}

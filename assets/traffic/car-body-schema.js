import { isRecord as record, isPositive as positive } from '../../src/engine/assets/validation.js';

export const TRAFFIC_CAR_BODIES_ID = 'traffic-car-bodies';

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

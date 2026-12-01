import { isPositive, validateFields } from '../engine/assets/validation.js';

export const ruinedPartFields = {
  'rock-outcrop': ['centre', 'bottom', 'top', 'radii', 'seed', 'segments'],
  'ruined-wall': ['plan', 'closed', 'thickness', 'step', 'bottom', 'inside', 'batter', 'top'],
};

export function validateRuinedPart(item, field, fail, environment) {
  const { finite, pair, ring, validateElevation } = environment;
  validateElevation(item.bottom, field + '.bottom');
  if (item.kind === 'rock-outcrop') {
    validateElevation(item.top, field + '.top');
    if (item.material !== 'rock' || !pair(item.centre) || !pair(item.radii) || !item.radii.every(isPositive) ||
      !Number.isSafeInteger(item.seed) || !Number.isInteger(item.segments) || item.segments < 3 || item.segments > 128) {
      fail(field, 'invalid terrain-aligned rock profile');
    }
    return;
  }
  if (item.material !== 'g2Rubble' || !ring(item.plan) || typeof item.closed !== 'boolean' ||
    !isPositive(item.thickness) || !finite(item.step) || item.step < 0.1) fail(field, 'invalid ruined masonry wall');
  const cells = item.plan.reduce((count, [x, z], i, points) => {
    if (!item.closed && i === points.length - 1) return count;
    const [nx, nz] = points[(i + 1) % points.length];
    return count + Math.max(1, Math.round(Math.hypot(nx - x, nz - z) / item.step));
  }, 0);
  if (cells > 512) fail(field + '.step', 'too many samples along the masonry');
  validateElevation(item.inside, field + '.inside');
  const { batter, top } = item;
  validateFields(batter, ['offset', 'height'], field + '.batter', fail);
  if (!finite(batter.offset) || batter.offset < 0) fail(field + '.batter.offset', 'expected a nonnegative batter');
  validateElevation(batter.height, field + '.batter.height');
  validateFields(top, ['height', 'variation', 'seed', 'slope', 'ledge'], field + '.top', fail);
  validateElevation(top.height, field + '.top.height');
  if (!finite(top.variation) || top.variation < 0 || !Number.isSafeInteger(top.seed) || (top.slope && top.ledge)) {
    fail(field + '.top', 'invalid seeded crest profile');
  }
  if (top.slope !== undefined) {
    const { slope } = top;
    validateFields(slope, ['origin', 'distance', 'threshold', 'drop'], field + '.top.slope', fail);
    if (![slope.origin, slope.distance, slope.threshold, slope.drop].every(finite) || slope.distance <= 0 || slope.drop <= 0) {
      fail(field + '.top.slope', 'invalid directional crest slope');
    }
  }
  if (top.ledge !== undefined) {
    const { ledge } = top;
    validateFields(ledge, ['origin', 'threshold', 'raise'], field + '.top.ledge', fail);
    if (![ledge.origin, ledge.threshold, ledge.raise].every(finite) || ledge.raise <= 0) fail(field + '.top.ledge', 'invalid crest level change');
  }
}

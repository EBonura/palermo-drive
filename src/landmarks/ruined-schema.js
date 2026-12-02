import { isHexColor, isPositive, validateFields } from '../engine/assets/validation.js';

export const ruinedPartFields = {
  'rock-outcrop': ['centre', 'bottom', 'top', 'radii', 'seed', 'segments'],
  'rubble-apron': ['plan', 'centre', 'seed', 'samplesPerEdge', 'rows', 'jitter', 'groundOffset', 'crown', 'top', 'uv', 'scatter'],
  'ruined-wall': ['plan', 'closed', 'side', 'thickness', 'step', 'bottom', 'inside', 'batter', 'top'],
};

export function validateRuinedPart(item, field, fail, environment) {
  const { finite, pair, ring, vector, validateElevation } = environment;
  if (item.kind === 'rubble-apron') {
    const { scatter } = item;
    validateElevation(item.top, field + '.top');
    validateFields(scatter, ['count', 'rows', 'stride', 'start', 'size', 'scale', 'offset', 'yaw', 'roll', 'tint'], field + '.scatter', fail);
    if (item.material !== 'g2Rubble' || !ring(item.plan) || !pair(item.centre) ||
      !Number.isSafeInteger(item.seed) || !Number.isInteger(item.samplesPerEdge) || item.samplesPerEdge < 1 ||
      item.plan.length * item.samplesPerEdge > 512 || !Array.isArray(item.rows) || item.rows.length < 1 ||
      item.rows.length > 16 || !item.rows.every(row => vector(row, 3) && row[0] > 0 && row[0] < 1 && row[2] >= 0) ||
      ![item.jitter, item.groundOffset, item.crown].every(finite) || item.jitter < 0 ||
      !vector(item.uv, 3) || item.uv[2] <= 0 ||
      !Number.isInteger(scatter.count) || scatter.count < 0 || scatter.count > 128 ||
      !Number.isInteger(scatter.rows) || scatter.rows < 1 || scatter.rows > item.rows.length ||
      ![scatter.stride, scatter.start].every(value => Number.isSafeInteger(value) && value >= 0 && value <= 512) ||
      !pair(scatter.size) || scatter.size[0] <= 0 || scatter.size[1] < 0 ||
      !pair(scatter.scale) || !scatter.scale.every(isPositive) ||
      ![scatter.offset, scatter.yaw, scatter.roll].every(finite) || !isHexColor(scatter.tint)) {
      fail(field, 'invalid terrain-aligned rubble apron');
    }
    return;
  }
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
    (item.side !== undefined && item.side !== -1 && item.side !== 1) ||
    !isPositive(item.thickness) || !finite(item.step) || item.step < 0.1) fail(field, 'invalid ruined masonry wall');
  const cells = item.plan.reduce((count, [x, z], i, points) => {
    if (!item.closed && i === points.length - 1) return count;
    const [nx, nz] = points[(i + 1) % points.length];
    return count + Math.max(1, Math.round(Math.hypot(nx - x, nz - z) / item.step));
  }, 0);
  if (cells > 512) fail(field + '.step', 'too many samples along the masonry');
  if (item.inside !== undefined) validateElevation(item.inside, field + '.inside');
  const { batter, top } = item;
  if (batter !== undefined) {
    validateFields(batter, ['offset', 'height'], field + '.batter', fail);
    if (!finite(batter.offset) || batter.offset < 0) fail(field + '.batter.offset', 'expected a nonnegative batter');
    validateElevation(batter.height, field + '.batter.height');
  }
  validateFields(top, ['height', 'variation', 'seed', 'cycle', 'slope', 'ledge'], field + '.top', fail);
  validateElevation(top.height, field + '.top.height');
  const validCrest = top.cycle === undefined
    ? finite(top.variation) && top.variation >= 0 && Number.isSafeInteger(top.seed)
    : Array.isArray(top.cycle) && top.cycle.length > 0 && top.cycle.length <= 64 && top.cycle.every(finite) &&
      top.variation === undefined && top.seed === undefined;
  if (!validCrest || (top.slope && top.ledge)) {
    fail(field + '.top', 'invalid masonry crest profile');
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

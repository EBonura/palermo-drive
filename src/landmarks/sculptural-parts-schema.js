export const sculpturalPartFields = {
  taper: ['center', 'vertical', 'halfWidths'],
  limb: ['ends', 'radii', 'segments'],
  ellipsoid: ['at', 'radii', 'detail', 'pitch', 'roll'],
  torus: ['at', 'radius', 'tube', 'segments', 'pitch', 'yaw', 'roll'],
  'horizontal-plane': ['at', 'size', 'up'],
  'profile-strip': ['outline', 'depths', 'inside'],
  'extruded-polygon': ['at', 'outline', 'depth', 'segments', 'close', 'pitch', 'yaw', 'roll', 'archedHoles', 'keepUv', 'uvScale'],
};

const finite = value => Number.isFinite(value) && Math.abs(value) <= 100000;
const tuple = (values, size) => Array.isArray(values) && values.length === size && values.every(finite);
const dimension = value => finite(value) && value > 0;
const count = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;

const valid = {
  taper: item => tuple(item.center, 2) && tuple(item.vertical, 2) && item.vertical[0] < item.vertical[1] &&
    tuple(item.halfWidths, 4) && item.halfWidths.every(dimension),
  limb: item => Array.isArray(item.ends) && item.ends.length === 2 && item.ends.every(value => tuple(value, 3)) &&
    item.ends[0].some((value, i) => value !== item.ends[1][i]) && tuple(item.radii, 2) && item.radii.every(dimension) &&
    count(item.segments, 3, 128),
  ellipsoid: item => tuple(item.at, 3) && tuple(item.radii, 3) && item.radii.every(dimension) && count(item.detail, 0, 3),
  torus: item => tuple(item.at, 3) && dimension(item.radius) && dimension(item.tube) && item.tube < item.radius &&
    tuple(item.segments, 2) && item.segments.every(value => count(value, 3, 128)),
  'horizontal-plane': item => tuple(item.size, 2) && item.size.every(dimension) && typeof item.up === 'boolean',
  'profile-strip': item => Array.isArray(item.outline) && count(item.outline.length, 3, 128) &&
    item.outline.every(point => tuple(point, 2)) && tuple(item.depths, 2) && item.depths[0] !== item.depths[1] &&
    tuple(item.inside, 3) && item.noAo !== false,
  'extruded-polygon': item => Array.isArray(item.outline) && count(item.outline.length, 3, 128) &&
    item.outline.every(point => tuple(point, 2)) && dimension(item.depth) &&
    (item.segments === undefined || count(item.segments, 1, 128)) && (item.close === undefined || typeof item.close === 'boolean') &&
    (item.keepUv === undefined || typeof item.keepUv === 'boolean') &&
    (item.uvScale === undefined || tuple(item.uvScale, 2)) &&
    (item.archedHoles === undefined || (Array.isArray(item.archedHoles) && item.archedHoles.length <= 16 &&
      item.archedHoles.every(hole => tuple(hole, 4) && dimension(hole[2]) && hole[3] > hole[2]))),
};

export function validateSculpturalPart(item, path, fail) {
  if (!valid[item.kind](item) || (['taper', 'limb', 'ellipsoid'].includes(item.kind) && item.noAo === false)) {
    fail(path, 'invalid sculptural profile');
  }
}

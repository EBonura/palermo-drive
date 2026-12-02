import { hasOwn, isPositive as positive, isHexColor as color, isRecord as record, checkedFields, optionalField as optional } from '../engine/assets/validation.js';

export const SPECIES_DISTRIBUTION_ID = 'palermo-species';

const palms = ['fan-palm', 'date-palm'];
const mixes = ['foro', 'botanic', 'marina', 'villa', 'favorita', 'mondello', 'lido', 'viaLib', 'avenue',
  'oldAv', 'centro', 'suburb', 'rural', 'hill', 'orchard', 'orchardHill'];
const finite = Number.isFinite;
const name = value => typeof value === 'string' && /^[a-z][a-z0-9_]*$/i.test(value);
const tuple = (length, check) => value => Array.isArray(value) && value.length === length && value.every(check);
const list = (value, check) => Array.isArray(value) && value.length > 0 && value.every(check);
const rows = value => list(value, row => Array.isArray(row) && row.length === 2 && name(row[0])) &&
  new Set(value.map(([key]) => key)).size === value.length;

const fields = checkedFields('invalid vegetation value', 'expected a vegetation record');
const point = tuple(3, finite), radii = tuple(3, positive);
const count = value => Number.isSafeInteger(value) && value >= 0;
const shortCount = value => count(value) && value <= 64;
const segments = value => shortCount(value) && value >= 3;
const interval = value => finite(value) && value >= 0 && value <= 1;
const palette = value => list(value, color);

function validateGrowth(growth, path, fail) {
  fields(growth, { trunk: optional(record), limbs: optional(record), branches: optional(record),
    tips: optional(record), lobes: optional(value => list(value, record)), canopy: optional(record),
    fruit: optional(record), blossoms: optional(record) }, path, fail);
  const { trunk, limbs, branches, tips, lobes, canopy, fruit, blossoms } = growth;
  if (!trunk && !(canopy && lobes)) fail(path, 'expected a trunk or canopy');
  if (trunk) fields(trunk, { points: value => list(value, point) && value.length >= 2,
    radii: tuple(trunk.points?.length, positive), segments, bark: color, shade: optional(color),
    seed: finite, mot: optional(interval), dark: optional(interval), jit: optional(interval),
  }, path + '.trunk', fail);
  if (limbs) fields(limbs, { radii: tuple(2, positive), segments, dark: optional(interval),
    paths: value => list(value, row => Array.isArray(row) && row.length === 3 &&
      count(row[0]) && row[0] < trunk?.points.length && point(row[1]) && finite(row[2])),
  }, path + '.limbs', fail);
  if (branches) {
    if (!trunk) fail(path + '.branches', 'expected a trunk');
    fields(branches, { origin: optional(point), length: positive, radius: positive, seed: finite,
      levels: value => count(value) && value > 0 && value <= 5,
      kids: value => shortCount(value) || tuple(branches.levels, shortCount)(value),
      nseg: value => positive(value) && shortCount(value) || list(value, n => positive(n) && shortCount(n)),
      segs: value => list(value, segments), fork0: positive, fork: positive, shrink: positive,
      up: finite, wob: positive, shade: optional(color), mot: optional(interval),
      twig: optional(positive), twigN: optional(shortCount),
    }, path + '.branches', fail);
  }
  if (tips && !(branches && canopy)) fail(path + '.tips', 'expected branches and canopy');
  if (tips) fields(tips, { count: shortCount, horizontal: finite, lift: finite, vertical: finite,
    radii: value => list(value, radii), sprays: shortCount, detailed: shortCount, flat: optional(positive),
  }, path + '.tips', fail);
  if (lobes && !canopy) fail(path + '.lobes', 'expected a canopy');
  for (const [index, lobe] of (lobes ?? []).entries()) fields(lobe, { c: point, r: radii,
    n: optional(shortCount), d: optional(value => value === 0 || value === 1), flat: optional(positive),
  }, path + '.lobes.' + index, fail);
  if (canopy) {
    if (!lobes) fail(path + '.canopy', 'expected lobes');
    fields(canopy, { seed: finite, palette, centre: point, radius: radii, size: positive,
      sat: optional(shortCount), kLow: optional(interval), gain: optional(positive), inside: optional(interval),
      bias: optional(interval), jit: optional(interval), cup: optional(positive),
    }, path + '.canopy', fail);
  }
  if (fruit) fields(fruit, { color, positions: value => list(value, point) }, path + '.fruit', fail);
  if (blossoms) fields(blossoms, { seed: finite, palette,
    lobes: value => list(value, index => count(index) && index < lobes?.length),
  }, path + '.blossoms', fail);
}

function validateGeometry(g, path, fail, forests = false) {
  const family = g?.family;
  const rules = { key: name, family: value => name(value) || palms.includes(value), detailShading: value => typeof value === 'boolean' };
  if (!forests) {
    rules.clearance = optional(tuple(2, positive));
    rules.alternate = optional(name);
  }
  if (!forests && palms.includes(family)) {
    rules.height = positive;
    rules.fronds = segments;
    rules.seed = Number.isSafeInteger;
  } else if (forests || family !== 'ficus') rules.growth = record;
  fields(g, rules, path, fail);
  if (g.growth) validateGrowth(g.growth, path + '.growth', fail);
}

export function validateVegetation(definition, fail) {
  validateGeometry(definition.geometry, 'geometry', fail);
  for (const key of ['parameters', 'anchors', 'components']) {
    if (definition[key] !== undefined) fail(key, 'expected a standalone vegetation model');
  }
  if (definition.geometry.alternate !== undefined && !definition.dependencies?.includes(definition.geometry.alternate)) {
    fail('geometry.alternate', 'expected a declared vegetation dependency');
  }
}

export function validateSpeciesDistribution(definition, fail) {
  fields(definition, { schemaVersion: value => value === 1, id: value => value === SPECIES_DISTRIBUTION_ID,
    category: value => value === 'vegetation', generator: value => value === 'species-distribution',
    dependencies: value => list(value, name), species: rows, mixes: rows, zones: record, gardens: rows,
    seafront: value => tuple(5, finite)(value) && value[4] > 0 && (value[0] !== value[2] || value[1] !== value[3]),
    forests: value => list(value, record),
  }, 'definition', fail);
  const species = new Set(definition.species.map(([key]) => key));
  for (const [key, row] of definition.species) {
    if (!Array.isArray(row) || row.length !== 3 || !name(row[0]) || !(row[1] === null || color(row[1])) ||
        typeof row[2] !== 'string' || !/^[smlt]+$/.test(row[2])) fail('species.' + key, 'expected model, tint and sizes');
  }
  if (mixes.some(key => !definition.mixes.some(([id]) => id === key))) fail('mixes', 'missing a district mix');
  for (const [key, values] of definition.mixes) {
    if (!rows(values) || !values.every(([id, weight]) => species.has(id) && positive(weight))) {
      fail('mixes.' + key, 'expected ordered species weights');
    }
  }
  const zoneList = value => list(value, name) && new Set(value).size === value.length;
  fields(definition.zones, { oldAvenues: zoneList, centre: zoneList, suburbs: zoneList }, 'zones', fail);
  for (const [key, circles] of definition.gardens) {
    if (!mixes.includes(key) || !list(circles, circle => tuple(3, finite)(circle) && circle[2] > 0)) {
      fail('gardens.' + key, 'expected ordered garden circles with a known mix');
    }
  }
  for (const [index, g] of definition.forests.entries()) validateGeometry(g, 'forests.' + index, fail, true);
}

validateSpeciesDistribution.references = (definition, get, fail) => {
  const keys = new Set();
  for (const g of definition.forests) {
    if (keys.has(g.key)) fail('forests', 'duplicate vegetation geometry key ' + g.key);
    keys.add(g.key);
  }
  for (const id of definition.dependencies) {
    const asset = get(id);
    if (asset.generator !== 'vegetation') fail('dependencies', 'expected a vegetation model');
    const { geometry } = asset;
    if (keys.has(geometry.key)) fail('dependencies', 'duplicate vegetation geometry key ' + geometry.key);
    keys.add(geometry.key);
    if (geometry.alternate && get(geometry.alternate).geometry?.family !== geometry.family) {
      fail('dependencies', 'expected an alternate of the same vegetation family');
    }
  }
  for (const [name, [model]] of definition.species) {
    if (!definition.dependencies.includes(model) && !definition.dependencies.some(id => id.startsWith(model + '_'))) {
      fail('species.' + name, 'missing a vegetation model for this species');
    }
  }
};

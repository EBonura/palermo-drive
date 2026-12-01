export const SPECIES_DISTRIBUTION_ID = 'palermo-species';

const forked = { plane: 3, plane_bare: 3, stone: 4, holm: 3 };
const fixed = ['ficus', 'orange', 'tree', 'jacaranda', 'oleander'];
const forestOnly = ['stone_lo', 'holm_lo'];
const palms = ['fan-palm', 'date-palm'];
const mixes = ['foro', 'botanic', 'marina', 'villa', 'favorita', 'mondello', 'lido', 'viaLib', 'avenue',
  'oldAv', 'centro', 'suburb', 'rural', 'hill', 'orchard', 'orchardHill'];
const finite = Number.isFinite;
const positive = value => finite(value) && value > 0;
const name = value => typeof value === 'string' && /^[a-z][a-z0-9_]*$/i.test(value);
const color = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const tuple = (length, check) => value => Array.isArray(value) && value.length === length && value.every(check);
const list = (value, check) => Array.isArray(value) && value.length > 0 && value.every(check);
const optional = check => value => value === undefined || check(value);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const rows = value => list(value, row => Array.isArray(row) && row.length === 2 && name(row[0])) &&
  new Set(value.map(([key]) => key)).size === value.length;

function fields(value, checks, path, fail) {
  if (!record(value)) fail(path, 'expected a vegetation record');
  for (const key of Object.keys(value)) if (!Object.hasOwn(checks, key)) fail(path + '.' + key, 'unknown field');
  for (const [key, valid] of Object.entries(checks)) if (!valid(value[key])) fail(path + '.' + key, 'invalid vegetation value');
}

function validateGeometry(g, path, fail, forests = false) {
  const family = g?.family;
  const trunk = length => value => tuple(length, tuple(3, finite))(value) &&
    value.every((point, index) => !index || point[1] > value[index - 1][1]);
  const rules = { key: name, family: value => value === family, detailShading: value => typeof value === 'boolean' };
  if (!forests) {
    rules.clearance = optional(tuple(2, positive));
    rules.alternate = optional(name);
  }
  if (!forests && Object.hasOwn(forked, family)) {
    rules.trunk = trunk(forked[family]);
    rules.individual = value => value === 0 || value === 1;
  } else if (family === 'aleppo') {
    rules.trunk = trunk(forests ? 3 : 4);
    if (forests) rules.forest = value => value === true;
  } else if (!forests && palms.includes(family)) {
    rules.height = positive;
    rules.fronds = value => Number.isInteger(value) && value >= 3 && value <= 64;
    rules.seed = Number.isSafeInteger;
  } else if (!(forests ? forestOnly : fixed).includes(family)) fail(path + '.family', 'unknown vegetation family');
  fields(g, rules, path, fail);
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

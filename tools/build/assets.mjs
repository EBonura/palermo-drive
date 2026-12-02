import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFurnitureCatalog } from '../../src/props/street-furniture.js';
import { assetValidators } from '../../src/engine/assets/validators.js';
import { BUILDING_PROFILE_ID } from '../../src/building-profile.js';
import { FENCE_PROFILE_ID } from '../../src/fence-profile.js';
import { LANDMARK_FOOTPRINT_ID } from '../../src/engine/assets/landmark-footprint-schema.js';
import { CARRIAGEWAY_WIDTHS_ID, STREET_SURFACE_PROFILE_ID } from '../../src/engine/assets/road-profile-schema.js';
import { PUBLIC_TRAFFIC_BODIES_ID, SPECIAL_TRAFFIC_MODELS_ID, TRAFFIC_CAR_BODIES_ID, TRAM_VEHICLE_ID } from '../../assets/traffic/car-body-schema.js';
import { SIGNAGE_CATALOG_ID } from '../../src/signage/profile-schema.js';
import { TRAFFIC_PRESETS_ID } from '../../assets/traffic/preset-schema.js';
import { GARAGE_CATALOG_ID } from '../../assets/traffic/garage-schema.js';
import { SPECIES_DISTRIBUTION_ID } from '../../src/props/vegetation-schema.js';
import { SUPERMARKET_SIGNS_ID } from '../../src/engine/assets/commerce-schema.js';
import { PLAYER_DRIVING_TUNING_ID } from '../../src/vehicles/vehicle-tuning.js';
import { DRIVER_PROFILE_ID, PEDESTRIAN_CAST_ID } from '../../assets/peds/people.js';
import { MARINE_FLEET_ID } from '../../src/sea-model-schema.js';

const requiredProfiles = [
  ['src/building-profile.js', 'building', BUILDING_PROFILE_ID],
  ['src/fence-profile.js', 'fence', FENCE_PROFILE_ID],
  ['src/landmark-footprints.js', 'landmark', LANDMARK_FOOTPRINT_ID],
  ['src/expressway.js', 'road', CARRIAGEWAY_WIDTHS_ID],
  ['src/engine/assets/road-profile-schema.js', 'road', STREET_SURFACE_PROFILE_ID],
  ['assets/traffic/models.js', 'vehicle', TRAFFIC_CAR_BODIES_ID],
  ['assets/traffic/models.js', 'vehicle', PUBLIC_TRAFFIC_BODIES_ID],
  ['assets/traffic/models.js', 'vehicle', SPECIAL_TRAFFIC_MODELS_ID],
  ['src/trams.js', 'vehicle', TRAM_VEHICLE_ID],
  ['assets/traffic/preset-schema.js', 'vehicle', TRAFFIC_PRESETS_ID],
  ['assets/traffic/garage-schema.js', 'vehicle', GARAGE_CATALOG_ID],
  ['src/props/vegetation-data.js', 'vegetation', SPECIES_DISTRIBUTION_ID],
  ['src/supermarkets.js', 'commerce', SUPERMARKET_SIGNS_ID],
  ['src/vehicles/vehicle-tuning.js', 'vehicle', PLAYER_DRIVING_TUNING_ID],
  ['assets/peds/sprites.js', 'character', PEDESTRIAN_CAST_ID],
  ['src/vehicles/driver.js', 'character', DRIVER_PROFILE_ID],
  ['src/signage/profile-schema.js', 'signage', SIGNAGE_CATALOG_ID],
  ['src/sea.js', 'marine', MARINE_FLEET_ID],
];

const digest = value => createHash('sha256').update(value).digest('hex');
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const canonical = value => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort(order).map(key => [key, canonical(value[key])]));
  }
  return value;
};

function* definitionFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => order(a.name, b.name))) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* definitionFiles(file);
    else if (entry.isFile() && entry.name.endsWith('.json')) yield file;
  }
}

export function compileAssets(root) {
  const sources = {};
  const entries = [];
  let sourceBytes = 0;
  for (const file of definitionFiles(path.join(root, 'assets', 'definitions'))) {
    const source = path.relative(root, file).split(path.sep).join('/');
    const bytes = readFileSync(file);
    sourceBytes += bytes.length;
    let definitions;
    try { definitions = JSON.parse(bytes.toString('utf8')); }
    catch (error) { throw new Error(source + ': ' + error.message); }
    if (!Array.isArray(definitions)) throw new TypeError(source + ': expected a definition array');
    const normalized = definitions.map(canonical);
    for (const definition of normalized) entries.push({ source, definition });
    sources[source] = digest(JSON.stringify(normalized));
  }
  if (!entries.length) throw new Error('assets/definitions: no asset definitions');
  createFurnitureCatalog(entries, assetValidators);
  entries.sort((a, b) => order(a.definition.id, b.definition.id));
  const byId = new Map(entries.map(({ definition }) => [definition.id, definition]));
  for (const [file, category, id] of requiredProfiles) {
    if (existsSync(path.join(root, file)) && byId.get(id)?.category !== category) {
      throw new Error(`assets/definitions: missing required ${category} profile ${id}`);
    }
  }
  const hashes = new Map();
  function hashAsset(id) {
    if (!hashes.has(id)) {
      const definition = byId.get(id);
      const dependencies = (definition.dependencies ?? []).map(hashAsset);
      hashes.set(id, digest(JSON.stringify([definition, dependencies])));
    }
    return hashes.get(id);
  }
  const assets = Object.fromEntries(entries.map(({ definition }) => [definition.id, hashAsset(definition.id)]));
  const rows = entries.map(entry => JSON.stringify(entry));
  const manifest = { format: 1, hash: digest('[' + rows.join(',') + ']'), assets };
  const code = [
    '// Generated by node tools/build/assets.mjs. Edit assets/definitions instead.',
    "import { freezeCompiledEntries } from './registry.js';",
    'export const entries = freezeCompiledEntries([',
    ...rows.map(row => '  ' + row + ','),
    ']);',
    'export function assetDefinition(id) {',
    '  let left = 0, right = entries.length;',
    '  while (left < right) {',
    '    const middle = (left + right) >>> 1, { definition } = entries[middle];',
    '    if (definition.id === id) return definition;',
    '    if (definition.id < id) left = middle + 1;',
    '    else right = middle;',
    '  }',
    '}',
    'export const manifest = ' + JSON.stringify(manifest) + ';',
    '',
  ].join('\n');
  return { code, manifest, sources, sourceBytes, compiledBytes: Buffer.byteLength(code), count: entries.length };
}

export function syncAssetModule(root, { check = false } = {}) {
  const result = compileAssets(root);
  const target = path.join(root, 'src', 'engine', 'assets', 'compiled.js');
  let previous;
  try { previous = readFileSync(target, 'utf8').replaceAll('\r\n', '\n'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const changed = previous !== result.code;
  if (changed) {
    if (check) throw new Error('Generated asset module is stale. Run node tools/build/assets.mjs and include the updated module.');
    const temp = target + '.' + process.pid + '.tmp';
    mkdirSync(path.dirname(target), { recursive: true });
    try {
      writeFileSync(temp, result.code);
      renameSync(temp, target);
    } finally { rmSync(temp, { force: true }); }
  }
  return { ...result, changed };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = syncAssetModule(fileURLToPath(new URL('../..', import.meta.url)), { check: process.argv.includes('--check') });
  console.log(`Assets: ${result.count} definitions, ${result.sourceBytes} source B, ${result.compiledBytes} generated B, ${result.changed ? 'updated' : 'current'} (${result.manifest.hash.slice(0, 12)})`);
}

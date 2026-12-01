import { isRecord as record, isHexColor as color } from '../../src/engine/assets/validation.js';

export const GARAGE_CATALOG_ID = 'garage-catalog';

const kinds = ['lapa', 'bike', 'car', 'horse'];
const identifier = value => typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const price = value => Number.isSafeInteger(value) && value >= 0;

/** Resolve shared livery swatches while keeping the authored order of each vehicle's paint list. */
export function resolveGarageLiveries({ liveries, sharedLiveries }) {
  return Object.fromEntries(Object.entries(liveries).map(([id, swatches]) => [
    id, swatches.map(swatch => typeof swatch === 'string' ? sharedLiveries[swatch] : swatch),
  ]));
}

export function validateGarageCatalog(definition, fail) {
  const { vehicles, eventVehicles, liveries, sharedLiveries, palette, parts, tabs } = definition;
  for (const key of Object.keys(definition)) {
    if (!['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'vehicles', 'eventVehicles',
      'liveries', 'sharedLiveries', 'palette', 'parts', 'tabs'].includes(key)) fail(key, 'unknown garage catalog field');
  }
  function named(row, field) {
    if (!record(row) || !identifier(row.id) || !text(row.name_it) || !text(row.name_en)) {
      fail(field, 'expected an ID and localized names');
    }
  }
  function validateRows(rows, field, check) {
    if (!Array.isArray(rows) || !rows.length) fail(field, 'expected an ordered list');
    const ids = new Set();
    for (const [index, row] of rows.entries()) {
      const path = field + '.' + index;
      named(row, path);
      if (ids.has(row.id)) fail(path + '.id', 'duplicate ID');
      ids.add(row.id);
      check(row, path);
    }
    return ids;
  }
  function swatch(row, field) {
    if (!color(row.color)) fail(field + '.color', 'expected a hex swatch color');
  }
  function vehicle(row, field) {
    if (!kinds.includes(row.kind) || !price(row.price)) fail(field, 'expected a known kind and nonnegative price');
  }
  const vehicleIds = validateRows(vehicles, 'vehicles', (row, field) => {
    vehicle(row, field);
    if (![row.sub_it, row.sub_en, row.desc_it, row.desc_en].every(text)) fail(field, 'expected localized vehicle descriptions');
    if (!Array.isArray(row.stats) || row.stats.length !== 3 ||
        !row.stats.every(stat => Number.isFinite(stat) && stat >= 0 && stat <= 10)) fail(field + '.stats', 'expected three stats from 0 to 10');
  });
  if (!vehicleIds.has('calessino')) fail('vehicles', 'missing default vehicle');
  for (const id of validateRows(eventVehicles, 'eventVehicles', vehicle)) {
    if (vehicleIds.has(id)) fail('eventVehicles', 'vehicle already listed in garage');
    vehicleIds.add(id);
  }
  if (!record(liveries) || !record(sharedLiveries)) fail('liveries', 'expected vehicle paint lists and shared swatches');
  for (const [id, row] of Object.entries(sharedLiveries)) {
    named(row, 'sharedLiveries.' + id);
    if (id !== row.id) fail('sharedLiveries.' + id, 'shared swatch ID must match its key');
    swatch(row, 'sharedLiveries.' + id);
  }
  if (Object.keys(liveries).length !== vehicleIds.size || [...vehicleIds].some(id => !Object.hasOwn(liveries, id))) {
    fail('liveries', 'expected a paint list for every vehicle');
  }
  for (const [id, rows] of Object.entries(liveries)) {
    if (!Array.isArray(rows) || rows.some(row => typeof row === 'string' && !Object.hasOwn(sharedLiveries, row))) {
      fail('liveries.' + id, 'expected paint records or known shared swatches');
    }
  }
  for (const [id, rows] of Object.entries(resolveGarageLiveries(definition))) validateRows(rows, 'liveries.' + id, swatch);
  validateRows(palette, 'palette', swatch);
  function fit(row, field) {
    for (const [key, valid] of [
      ['kinds', kind => kinds.includes(kind)], ['only', id => vehicleIds.has(id)], ['not', id => vehicleIds.has(id)],
    ]) {
      if (row[key] !== undefined && (!Array.isArray(row[key]) || !row[key].length || !row[key].every(valid))) {
        fail(field + '.' + key, 'expected known vehicle types');
      }
    }
  }
  const partIds = validateRows(parts, 'parts', (part, field) => {
    fit(part, field);
    if ((part.hint_it !== undefined || part.hint_en !== undefined) && ![part.hint_it, part.hint_en].every(text)) {
      fail(field, 'expected localized part hints');
    }
    validateRows(part.opts, field + '.opts', (option, path) => {
      fit(option, path);
      if (!price(option.price)) fail(path + '.price', 'expected a nonnegative price');
      if (option.color !== undefined) swatch(option, path);
    });
  });
  validateRows(tabs, 'tabs', (tab, field) => {
    if (tab.paint === true && tab.parts === undefined) return;
    if (tab.paint !== undefined || !Array.isArray(tab.parts) || !tab.parts.length ||
        !tab.parts.every(id => partIds.has(id))) fail(field, 'expected a paint tab or known part IDs');
  });
}

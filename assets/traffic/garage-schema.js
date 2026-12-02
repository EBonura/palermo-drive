import { isRecord as record, isHexColor as color, validateFields } from '../../src/engine/assets/validation.js';

export const GARAGE_CATALOG_ID = 'garage-catalog';

const kinds = ['lapa', 'bike', 'car', 'horse'];
const identifier = value => typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const price = value => Number.isSafeInteger(value) && value >= 0;
const parameter = value => typeof value === 'string' && /^[a-z][a-zA-Z0-9]*$/.test(value);

export const accessoryArithmetic = Object.freeze({
  add: (left, right) => left + right,
  sub: (left, right) => left - right,
  mul: (left, right) => left * right,
  div: (left, right) => left / right,
  min: Math.min,
});

const accessoryMounts = {
  spoiler: { spoil: 'w h y z' },
  exhaust: { exh: 'x y z exhaustScale exhaustOffset' },
  roof: { roof: 'aerialX y z' },
  load: { rack: 'l y z rackScale crateSpacing mattressLength' },
  box: { tail: 'w y z', bag: 'h l x y z' },
  screen: { screen: 'w y z' },
  sub: { sub: 'w h d x y coneRadius coneZ' },
  stickers: { flank: 'x y z l h flankH flankL' },
};
const stickerAttachments = { back: 'y z w', front: 'y z w h', hood: 'y z l', top: 'y z l' };
const stickerTiles = new Set(['palermo', 'chequer', 'stripe', 'sun', 'flames', 'numero']);
const accessoryPrimitives = { box: 3, cylinder: 4, 'cylinder-z': 4, sphere: 3, torus: 4 };
const accessoryMaterials = new Set(['paint:body', 'trim-or-dark', 'stock:alu', 'stock:black', 'stock:chrome',
  'stock:dark', 'stock:glass', 'stock:gold', 'stock:lamp', 'stock:wood']);

function validateAccessories(profile, parts, fail) {
  const prefix = 'accessoryProfiles';
  validateFields(profile, ['assemblies', 'parts'], prefix, fail);
  const { assemblies, parts: recipes } = profile;
  if (!record(assemblies) || !record(recipes)) fail(prefix, 'expected assembly and part tables');
  const reached = new Set();
  function value(input, scope, field) {
    if (Number.isFinite(input) || scope.has(input)) return;
    if (!Array.isArray(input) || input.length !== 3 || !Object.hasOwn(accessoryArithmetic, input[0])) {
      fail(field, 'expected a finite number, mount parameter or binary arithmetic');
    }
    value(input[1], scope, field + '.1'); value(input[2], scope, field + '.2');
  }
  function values(items, scope, field, min, max = min) {
    if (!Array.isArray(items) || items.length < min || items.length > max) fail(field, 'unexpected argument count');
    items.forEach((item, index) => value(item, scope, field + '.' + index));
  }
  function components(items, scope, field, recipe, stack = []) {
    if (!Array.isArray(items) || !items.length) fail(field, 'expected accessory components');
    for (const [index, piece] of items.entries()) {
      const path = field + '.' + index;
      if (!record(piece)) fail(path, 'expected an accessory component');
      if (piece.assembly !== undefined) {
        validateFields(piece, ['assembly', 'instances'], path, fail);
        const { assembly, instances } = piece;
        if (!parameter(assembly) || !Object.hasOwn(assemblies, assembly) || stack.includes(assembly)) fail(path, 'unknown or cyclic accessory assembly');
        if (!Array.isArray(instances) || !instances.length) fail(path + '.instances', 'expected assembly instances');
        reached.add(assembly);
        for (const [i, instance] of instances.entries()) {
          if (!record(instance) || !Object.keys(instance).every(parameter)) fail(path, 'expected named assembly parameters');
          for (const [key, input] of Object.entries(instance)) value(input, scope, path + '.instances.' + i + '.' + key);
          components(assemblies[assembly], new Set([...scope, ...Object.keys(instance)]), prefix + '.assemblies.' + assembly, recipe, [...stack, assembly]);
        }
      } else if (piece.repeat !== undefined) {
        validateFields(piece, ['repeat', 'components'], path, fail);
        if (!record(piece.repeat) || Object.keys(piece.repeat).length !== 1) fail(path, 'expected one repeated parameter');
        const [[key, steps]] = Object.entries(piece.repeat);
        if (!parameter(key) || !Array.isArray(steps) || !steps.length || !steps.every(Number.isFinite)) fail(path, 'expected finite repeat steps');
        components(piece.components, new Set([...scope, key]), path + '.components', recipe, stack);
      } else if (piece.kind === 'decal') {
        validateFields(piece, ['kind', 'decal', 'face', 'transform', 'size', 'attachment', 'flip'], path, fail);
        const { attachment, decal, face, flip } = piece;
        const sticker = recipe.anchor === 'flank';
        if (sticker ? !stickerTiles.has(decal) || !['x+', 'x-', 'z+', 'z-', 'y+', 'y+z'].includes(face)
          : decal !== 'taxi' || !['z+', 'z-'].includes(face)) fail(path, 'unknown decal atlas tile or face');
        if ((attachment !== undefined && (!sticker || !Object.hasOwn(stickerAttachments, attachment))) ||
            (flip !== undefined && (!sticker || typeof flip !== 'boolean'))) fail(path, 'invalid sticker attachment or flip');
        const decalScope = attachment ? new Set([...scope, ...stickerAttachments[attachment].split(' ')]) : scope;
        values(piece.transform, decalScope, path + '.transform', 3);
        values(piece.size, decalScope, path + '.size', 2);
      } else {
        const material = piece.material;
        if (!accessoryMaterials.has(material) && !(material === 'exhaust-shell' && recipe.shell) &&
            !(record(material) && Array.isArray(material.color) && [2, 3].includes(material.color.length)
              && color(material.color[0]) && material.color.slice(1).every(Number.isFinite))) fail(path + '.material', 'unknown accessory material');
        if (piece.kind === 'tube' || piece.kind === 'limb') {
          validateFields(piece, ['kind', 'points', 'material'], path, fail);
          if (!Array.isArray(piece.points) || piece.points.length !== (piece.kind === 'tube' ? 4 : 3)) fail(path + '.points', 'expected endpoints and thickness');
          const [start, end, ...dimensions] = piece.points;
          values(start, scope, path + '.points.0', 3); values(end, scope, path + '.points.1', 3);
          values(dimensions, scope, path + '.dimensions', dimensions.length);
          continue;
        }
        validateFields(piece, ['mount', 'material', 'geometry', 'transform'], path, fail);
        if (piece.mount !== undefined && !(recipe.anchor === 'screen' ? piece.mount === 'bar'
          : recipe.anchor === 'sub' && ['sub', 'cone'].includes(piece.mount))) fail(path + '.mount', 'unknown accessory group');
        if (!Array.isArray(piece.geometry) || !Object.hasOwn(accessoryPrimitives, piece.geometry[0])) fail(path + '.geometry', 'unknown accessory primitive');
        const [type, ...args] = piece.geometry;
        if (type === 'cylinder-z' && typeof args[4] === 'boolean') args.pop();
        values(args, scope, path + '.geometry', accessoryPrimitives[type]);
        values(piece.transform, scope, path + '.transform', 3, 9);
      }
    }
  }
  for (const [part, options] of Object.entries(recipes)) {
    const anchors = accessoryMounts[part], authored = parts.find(record => record.id === part);
    if (!Object.hasOwn(accessoryMounts, part) || !authored || !record(options) ||
        Object.keys(options).length !== authored.opts.length) fail(prefix + '.parts.' + part, 'expected all accessories of a known garage part');
    for (const [option, recipe] of Object.entries(options)) {
      const field = prefix + '.parts.' + part + '.' + option;
      validateFields(recipe, ['anchor', 'count', 'shell', 'components'], field, fail);
      if (!authored.opts.some(row => row.id === option) || !Object.hasOwn(anchors, recipe.anchor)) fail(field, 'unknown accessory option or anchor');
      if (recipe.anchor === 'exh' ? ![1, 2].includes(recipe.count) ||
          (recipe.shell !== undefined && !['stock:chrome', 'stock:gold'].includes(recipe.shell))
        : recipe.count !== undefined || recipe.shell !== undefined) fail(field, 'unexpected exhaust settings');
      components(recipe.components, new Set(anchors[recipe.anchor].split(' ')), field + '.components', recipe);
    }
  }
  if (reached.size !== Object.keys(assemblies).length) fail(prefix + '.assemblies', 'unreferenced assembly');
}

/** Resolve shared livery swatches while keeping the authored order of each vehicle's paint list. */
export function resolveGarageLiveries({ liveries, sharedLiveries }) {
  return Object.fromEntries(Object.entries(liveries).map(([id, swatches]) => [
    id, swatches.map(swatch => typeof swatch === 'string' ? sharedLiveries[swatch] : swatch),
  ]));
}

export function validateGarageCatalog(definition, fail) {
  const { vehicles, eventVehicles, liveries, sharedLiveries, palette, parts, tabs, accessoryProfiles } = definition;
  for (const key of Object.keys(definition)) {
    if (!['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'vehicles', 'eventVehicles',
      'liveries', 'sharedLiveries', 'palette', 'parts', 'tabs', 'accessoryProfiles'].includes(key)) fail(key, 'unknown garage catalog field');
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
  if (accessoryProfiles !== undefined) validateAccessories(accessoryProfiles, parts, fail);
  validateRows(tabs, 'tabs', (tab, field) => {
    if (tab.paint === true && tab.parts === undefined) return;
    if (tab.paint !== undefined || !Array.isArray(tab.parts) || !tab.parts.length ||
        !tab.parts.every(id => partIds.has(id))) fail(field, 'expected a paint tab or known part IDs');
  });
}

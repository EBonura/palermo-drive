import { LAYER } from './wall-paint.js';

export const FENCE_PROFILE_ID = 'fence-profile';
const wallKinds = ['w', 'd', 'r', 'c', 'j', 'h', 'x', 's', 'q', 'n', 'o', 'm', 'p'];
// These indices are encoded in baked fences and in the roadside rules.
const panelNames = ['railing', 'wooden', 'mesh', 'wbeam', 'wbeam2'];
const positive = value => Number.isFinite(value) && value > 0;
const colorList = value => Array.isArray(value) && value.length > 0 &&
  value.every(color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color));
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

function record(value, fields, field, fail) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(field, 'expected a record');
  for (const key of Object.keys(value)) if (!fields.includes(key)) fail(field + '.' + key, 'unknown field');
  for (const key of fields) if (!own(value, key)) fail(field + '.' + key, 'missing field');
}

function positiveFields(value, fields, field, fail) {
  record(value, fields, field, fail);
  for (const key of fields) if (!positive(value[key])) fail(field + '.' + key, 'expected a positive finite value');
}

export function validateFenceProfile(definition, fail) {
  const allowed = ['schemaVersion', 'id', 'category', 'generator', 'dependencies', 'wallKinds',
    'layerAliases', 'panelStyles', 'dimensions', 'breakage', 'leafColors'];
  for (const field of Object.keys(definition)) if (!allowed.includes(field)) fail(field, 'unknown fence profile field');
  if (definition.generator !== FENCE_PROFILE_ID) fail('generator', 'expected fence-profile');

  record(definition.wallKinds, wallKinds, 'wallKinds', fail);
  for (const [kind, style] of Object.entries(definition.wallKinds)) {
    const field = 'wallKinds.' + kind;
    record(style, ['th', 'col'], field, fail);
    if (!positive(style.th)) fail(field + '.th', 'expected a positive finite thickness');
    if (!colorList(style.col)) fail(field + '.col', 'expected a nonempty hex palette');
  }
  if (!colorList(definition.leafColors)) fail('leafColors', 'expected a nonempty hex palette');
  record(definition.layerAliases, wallKinds.filter(kind => !own(LAYER, kind)), 'layerAliases', fail);
  for (const [kind, layer] of Object.entries(definition.layerAliases)) {
    if (!own(LAYER, layer)) fail('layerAliases.' + kind, 'unknown wall texture layer');
  }

  if (!Array.isArray(definition.panelStyles) || definition.panelStyles.length !== panelNames.length) {
    fail('panelStyles', 'expected the five baked panel slots');
  }
  definition.panelStyles.forEach((style, index) => {
    const field = 'panelStyles.' + index;
    record(style, ['name', 'beams'], field, fail);
    if (style.name !== panelNames[index]) fail(field + '.name', 'expected baked slot ' + panelNames[index]);
    if (style.beams !== (index < 3 ? 0 : index - 2)) fail(field + '.beams', 'invalid beam count for panel slot');
  });

  const sizes = ['panelLength', 'panelMinLength', 'panelSink', 'wallPieceLength', 'wallMinLength', 'wallDepth'];
  const dimensions = definition.dimensions;
  record(dimensions, [...sizes, 'post', 'railPost', 'retaining'], 'dimensions', fail);
  for (const key of sizes) if (!positive(dimensions[key])) fail('dimensions.' + key, 'expected a positive finite dimension');
  if (dimensions.panelMinLength > dimensions.panelLength || dimensions.wallMinLength > dimensions.wallPieceLength) {
    fail('dimensions', 'minimum length exceeds piece length');
  }
  positiveFields(dimensions.post, ['inset', 'radius', 'height'], 'dimensions.post', fail);
  positiveFields(dimensions.retaining, ['sampleOffset', 'baseDepth', 'capHeight', 'minHeight'], 'dimensions.retaining', fail);
  const rail = dimensions.railPost;
  record(rail, ['inset', 'halfWidth', 'z', 'zMin', 'zMax', 'height'], 'dimensions.railPost', fail);
  if (![rail.inset, rail.halfWidth, rail.height].every(positive) ||
      ![rail.z, rail.zMin, rail.zMax].every(Number.isFinite) || !(rail.zMin < rail.z && rail.z < rail.zMax)) {
    fail('dimensions.railPost', 'expected positive dimensions and an ordered depth interval');
  }

  const breakage = definition.breakage;
  const thresholds = ['panel', 'expressway', 'guard', 'tallWallAt'];
  record(breakage, [...thresholds, 'fixed', 'garden', 'retaining', 'loss'], 'breakage', fail);
  for (const key of thresholds) if (!positive(breakage[key])) fail('breakage.' + key, 'expected a positive finite threshold');
  positiveFields(breakage.fixed, ['h', 'd', 'j'], 'breakage.fixed', fail);
  positiveFields(breakage.retaining, ['holds', 'speed'], 'breakage.retaining', fail);
  record(breakage.garden, ['heights', 'speeds'], 'breakage.garden', fail);
  for (const [key, count] of [['heights', 2], ['speeds', 3]]) {
    const list = breakage.garden[key];
    if (!Array.isArray(list) || list.length !== count || !list.every((value, i) => positive(value) && (!i || list[i - 1] < value))) {
      fail('breakage.garden.' + key, 'expected ' + count + ' ascending positive values');
    }
  }
  record(breakage.loss, ['hedge', 'low', 'wall', 'barrier'], 'breakage.loss', fail);
  for (const [key, share] of Object.entries(breakage.loss)) {
    if (!Number.isFinite(share) || share < 0 || share > 1) fail('breakage.loss.' + key, 'expected a share between zero and one');
  }
}

export function prepareFenceProfile(definition) {
  if (!definition) throw new Error('Missing compiled fence profile. Regenerate the asset catalog.');
  return {
    ...definition,
    layers: Object.fromEntries(Object.entries(definition.layerAliases).map(([kind, layer]) => [kind, LAYER[layer]])),
  };
}

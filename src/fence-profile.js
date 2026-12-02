import { LAYER } from './wall-paint.js';
import { hasOwn as own, isFiniteTuple, isHexColor, isPositive as positive, validateFields } from './engine/assets/validation.js';

export const FENCE_PROFILE_ID = 'fence-profile';
const wallKinds = ['w', 'd', 'r', 'c', 'j', 'h', 'x', 's', 'q', 'n', 'o', 'm', 'p'];
// These indices are encoded in baked fences and in the roadside rules.
const panelNames = ['railing', 'wooden', 'mesh', 'wbeam', 'wbeam2'];
const colorList = value => Array.isArray(value) && value.length > 0 && value.every(isHexColor);

function record(value, fields, field, fail) {
  validateFields(value, fields, field, fail, 'expected a record');
  for (const key of fields) if (!own(value, key)) fail(field + '.' + key, 'missing field');
}

function positiveFields(value, fields, field, fail) {
  record(value, fields, field, fail);
  for (const key of fields) if (!positive(value[key])) fail(field + '.' + key, 'expected a positive finite value');
}

export function validateFenceProfile(definition, fail) {
  const allowed = ['schemaVersion', 'id', 'category', 'generator', 'dependencies', 'wallKinds',
    'layerAliases', 'panelStyles', 'panelAppearance', 'dimensions', 'breakage', 'leafColors'];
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
    const painter = index < 2 ? 'slats' : index === 2 ? 'lattice' : 'beam';
    const fields = painter === 'beam' ? ['rows'] : [painter, 'bands'];
    if (style?.name !== panelNames[index]) fail(field + '.name', 'expected baked slot ' + panelNames[index]);
    record(style, ['name', 'beams', 'painter', ...fields], field, fail);
    if (style.beams !== (index < 3 ? 0 : index - 2)) fail(field + '.beams', 'invalid beam count for panel slot');
    if (style.painter !== painter) fail(field + '.painter', 'expected ' + painter);
    if (painter === 'slats') {
      const { colors, ...spacing } = style.slats;
      positiveFields(spacing, ['start', 'step', 'top', 'width', 'heightInset'], field + '.slats', fail);
      if (!colorList(colors)) fail(field + '.slats.colors', 'expected a nonempty hex palette');
    } else if (painter === 'lattice') {
      const { color, ...spacing } = style.lattice;
      positiveFields(spacing, ['step', 'lineWidth'], field + '.lattice', fail);
      if (!isHexColor(color)) fail(field + '.lattice.color', 'invalid color');
    } else if (!Array.isArray(style.rows) || style.rows.length !== style.beams
      || !style.rows.every(row => isFiniteTuple(row, 2) && row[0] >= 0 && row[0] < row[1] && row[1] <= 1)) {
      fail(field + '.rows', 'expected one ordered height interval per beam');
    }
    if (painter !== 'beam' && (!Array.isArray(style.bands) || !style.bands.every(band =>
      Array.isArray(band) && band.length === 4 && isFiniteTuple(band.slice(0, 3), 3) && isHexColor(band[3])))) {
      fail(field + '.bands', 'expected [offset, height ratio, thickness, color] bands');
    }
  });

  const appearance = definition.panelAppearance;
  record(appearance, ['size', 'postColor', 'postWidth', 'surfaceUv', 'postUv', 'beamBands', 'rust'], 'panelAppearance', fail);
  if (!isFiniteTuple(appearance.size, 2) || !appearance.size.every(value => Number.isInteger(value) && positive(value))) {
    fail('panelAppearance.size', 'expected two positive pixel dimensions');
  }
  if (!isHexColor(appearance.postColor) || !positive(appearance.postWidth)) {
    fail('panelAppearance', 'invalid texture column for posts');
  }
  if (!isFiniteTuple(appearance.surfaceUv, 8) || !isFiniteTuple(appearance.postUv, 2)) {
    fail('panelAppearance', 'invalid surface or post UVs');
  }
  if (!Array.isArray(appearance.beamBands) || !appearance.beamBands.every(band =>
    Array.isArray(band) && isFiniteTuple(band.slice(0, 2), 2) && isHexColor(band[2])
    && (band.length === 3 || band.length === 4 && band[3] === true))) {
    fail('panelAppearance.beamBands', 'expected [offset, thickness, color, fromTop?] bands');
  }
  const { rust } = appearance;
  record(rust, ['color', 'start', 'height', 'step', 'stepFactor', 'stepRemainder', 'width', 'widthRemainder'], 'panelAppearance.rust', fail);
  for (const [key, value] of Object.entries(rust)) {
    if (key !== 'color' && !positive(value)) fail('panelAppearance.rust.' + key, 'expected a positive finite value');
  }
  if (typeof rust.color !== 'string' || !/^rgba\([0-9., ]+\)$/.test(rust.color)) {
    fail('panelAppearance.rust.color', 'expected an rgba color');
  }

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

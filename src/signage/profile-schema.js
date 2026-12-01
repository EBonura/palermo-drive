import { hasOwn } from '../engine/assets/validation.js';
export const SIGNAGE_CATALOG_ID = 'road-signage';

const categories = ['priority', 'prohibition', 'mandatory', 'warning', 'information', 'supplementary'];
const shapes = ['circle', 'triangle', 'inverted-triangle', 'octagon', 'diamond', 'square', 'rectangle',
  'directional', 'supplementary-panel'];
const markingKinds = ['laneLine', 'stopLine', 'zebraCrossing', 'directionalArrow', 'parkingBay'];
const dimensions = ['elevation', 'sample', 'dash', 'dashPeriod', 'edgeWidth', 'centreWidth',
  'stopLineWidth', 'arrowLineWidth', 'parkingLineWidth', 'zebraStripeWidth', 'zebraGap', 'stopBack',
  'stopInset', 'parkingGap', 'parkingParallelLength', 'parkingPerpendicularLength', 'parkingDiagonalLength',
  'parkingDepth', 'controlSnap', 'crossingSnap'];
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const measure = value => Number.isFinite(value) && value >= 0;
const positive = value => measure(value) && value > 0;
const fraction = value => measure(value) && value <= 1;
const color = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const identifier = value => typeof value === 'string' && /^[a-z][a-z0-9]*(?:[-.][a-z0-9]+)*$/.test(value);
const integral = (min, max) => value => Number.isSafeInteger(value) && value >= min && value <= max;
const list = (value, limit) => Array.isArray(value) && value.length > 0 && value.length <= limit;
const classList = value => list(value, 32) && value.every(kind => typeof kind === 'string' && /^[a-z_]+$/.test(kind))
  && new Set(value).size === value.length;

function validateFields(value, checks, path, fail) {
  if (!object(value)) fail(path, 'expected an object');
  for (const key of Object.keys(value)) {
    if (!hasOwn(checks, key)) fail(path + '.' + key, 'unknown field');
  }
  for (const [key, valid] of Object.entries(checks)) {
    if (!valid(value[key])) fail(path + '.' + key, 'invalid signage catalog value');
  }
}

function validateVisual(visual, fail) {
  const material = { color, roughness: fraction, metalness: fraction };
  validateFields(visual, { atlas: object, palette: object, board: object, support: object, paint: object }, 'visual', fail);
  validateFields(visual.atlas, { width: integral(32, 4096), height: integral(32, 4096),
    cellSize: integral(1, 512), gutter: integral(0, 256) }, 'visual.atlas', fail);
  if (visual.atlas.gutter * 2 >= visual.atlas.cellSize) fail('visual.atlas.gutter', 'expected room for atlas artwork');
  validateFields(visual.palette, { red: color, blue: color, white: color, black: color, yellow: color, back: color },
    'visual.palette', fail);
  validateFields(visual.board, material, 'visual.board', fail);
  validateFields(visual.support, { ...material, height: positive, mountHeight: positive, topRadius: positive,
    bottomRadius: positive, segments: integral(3, 64), inset: measure, firstPanelGap: measure, panelGap: measure },
  'visual.support', fail);
  validateFields(visual.paint, { paid: color, free: color, reserved: color, control: color }, 'visual.paint', fail);
}

function validateMarkings(markings, fail) {
  validateFields(markings, { catalog: value => list(value, markingKinds.length), options: object,
    edgeClasses: classList, zebra: object }, 'markings', fail);
  validateFields(markings.options, Object.fromEntries(dimensions.map(key => [key, positive])), 'markings.options', fail);
  if (markings.options.dash > markings.options.dashPeriod) fail('markings.options.dash', 'expected a dash within its period');
  validateFields(markings.zebra, { localLength: positive, wideLength: positive, wideClasses: classList }, 'markings.zebra', fail);
  const found = new Set();
  for (const [index, marking] of markings.catalog.entries()) {
    const path = 'markings.catalog.' + index;
    validateFields(marking, { id: id => markingKinds.includes(id) && !found.has(id),
      color, width: positive, kind: kind => kind === 'horizontal' }, path, fail);
    found.add(marking.id);
  }
  if (found.size !== markingKinds.length) fail('markings.catalog', 'expected all road marking kinds');
}

export function validateSignageProfile(profile, fail) {
  validateFields(profile, { schemaVersion: value => value === 1,
    id: value => value === SIGNAGE_CATALOG_ID, category: value => value === 'signage',
    generator: value => value === 'signage-catalog', dependencies: value => value === undefined || value.length === 0,
    defaultThickness: positive, speed: object, visual: object, signs: value => list(value, 128),
    aliases: value => list(value, 128), markings: object,
  }, 'definition', fail);
  validateFields(profile.speed, { min: integral(1, 999), max: integral(1, 999) }, 'speed', fail);
  if (profile.speed.min > profile.speed.max) fail('speed.max', 'expected an ordered speed range');
  validateVisual(profile.visual, fail);
  validateMarkings(profile.markings, fail);
  const signs = new Map(), graphics = new Set(), aliases = new Set();
  for (const [index, sign] of profile.signs.entries()) {
    const path = 'signs.' + index;
    validateFields(sign, { id: value => identifier(value) && !signs.has(value),
      category: value => categories.includes(value), shape: value => shapes.includes(value), width: positive, height: positive,
      graphic: value => identifier(value) && !graphics.has(value), figure: value => value === null ||
        typeof value === 'string' && /^\d+[a-z]?$/.test(value) }, path, fail);
    signs.set(sign.id, sign);
    graphics.add(sign.graphic);
  }
  for (const graphic of ['speed-limit', 'end-speed-limit']) {
    if (signs.get('prohibition.' + graphic)?.graphic !== graphic) fail('signs', 'missing ' + graphic + ' sign family');
  }
  const speedGraphics = 2 * (profile.speed.max - profile.speed.min + 1);
  const { width, height, cellSize } = profile.visual.atlas;
  if (1 + signs.size - 2 + speedGraphics > Math.floor(width / cellSize) * Math.floor(height / cellSize)) {
    fail('visual.atlas', 'sign catalog exceeds atlas capacity');
  }
  for (const [index, alias] of profile.aliases.entries()) {
    const path = 'aliases.' + index;
    validateFields(alias, { id: id => signs.has(id) && !aliases.has(id),
      values: value => list(value, 64) && new Set(value).size === value.length &&
        value.every(token => typeof token === 'string' && token.length && token === token.trim().toLowerCase()),
    }, path, fail);
    aliases.add(alias.id);
  }
}

import { isHexColor, isPositive, isUnitInterval, validateFields } from '../engine/assets/validation.js';

const finite = value => Number.isFinite(value) && Math.abs(value) <= 100000;
const vector = (value, length) => Array.isArray(value) && value.length === length && value.every(finite);
const pair = value => vector(value, 2);
const identifier = value => typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value);
const materialKey = value => typeof value === 'string' && /^[a-z][a-z0-9]*$/i.test(value);
const positiveInt = value => Number.isSafeInteger(value) && value > 0;
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const osm = value => typeof value === 'string' && /^[wr]\d+(?:\.\d+)?$/.test(value);
const canvasColor = value => isHexColor(value) ||
  (typeof value === 'string' && /^rgba\(\d{1,3},\d{1,3},\d{1,3},(?:0(?:\.\d+)?|1)\)$/.test(value));

function elevation(value, field, fail) {
  validateFields(value, ['height', 'terrain', 'base', 'footprint', 'offset'], field, fail);
  if ([value.height, value.terrain, value.base, value.footprint].filter(part => part !== undefined).length !== 1 ||
    (value.height !== undefined && !finite(value.height)) || (value.terrain !== undefined && !pair(value.terrain)) ||
    (value.base !== undefined && value.base !== true) ||
    (value.footprint !== undefined && value.footprint !== 'highest') ||
    (value.offset !== undefined && !finite(value.offset))) fail(field, 'expected a height, terrain sample or base with optional offset');
}

function painter(texture, field, fail) {
  validateFields(texture, ['size', 'fill', 'noise', 'marks', 'bands', 'streaks', 'label'], field, fail);
  if (!pair(texture.size) || !texture.size.every(n => positiveInt(n) && n <= 2048) || !canvasColor(texture.fill)) {
    fail(field, 'expected a bounded canvas size and base color');
  }
  if (texture.noise) {
    const n = texture.noise;
    validateFields(n, ['count', 'radius', 'seed', 'colors'], field + '.noise', fail);
    if (!positiveInt(n.count) || n.count > 4096 || !isPositive(n.radius) || !Number.isSafeInteger(n.seed) ||
      !Array.isArray(n.colors) || !n.colors.length || !n.colors.every(canvasColor)) fail(field + '.noise', 'invalid speckle profile');
  }
  if (texture.marks) {
    const m = texture.marks;
    validateFields(m, ['color', 'width', 'height', 'x', 'y'], field + '.marks', fail);
    if (!canvasColor(m.color) || !isPositive(m.height) || (m.width !== undefined && !isPositive(m.width))) {
      fail(field + '.marks', 'invalid surface marks');
    }
    for (const [axis, length] of [['x', texture.size[0]], ['y', texture.size[1]]]) {
      if (axis === 'x' && m.x === undefined) continue;
      const step = m[axis];
      if (!vector(step, 3) || step[0] < 0 || step[1] < 1 || step[2] < 0 || step[0] >= length - step[2]) {
        fail(field + '.marks.' + axis, 'expected [start, positive spacing, trailing margin]');
      }
    }
  }
  if (texture.streaks) {
    const s = texture.streaks;
    validateFields(s, ['count', 'seed', 'opacity', 'length', 'color'], field + '.streaks', fail);
    if (!positiveInt(s.count) || s.count > 128 || !Number.isSafeInteger(s.seed) ||
      !isUnitInterval(s.opacity) || !isPositive(s.length) ||
      (s.color !== undefined && (typeof s.color !== 'string' || !/^\d{1,3},\d{1,3},\d{1,3}$/.test(s.color)))) {
      fail(field + '.streaks', 'invalid streak profile');
    }
  }
  if (texture.bands !== undefined) {
    if (!Array.isArray(texture.bands) || texture.bands.length > 64 || !texture.bands.every(band =>
      Array.isArray(band) && canvasColor(band[0]) && band.length > 1 && band.length <= 65 &&
      band.slice(1).every(rect => vector(rect, 4) && rect[2] > 0 && rect[3] > 0))) {
      fail(field + '.bands', 'expected colored surface stripes');
    }
  }
  if (texture.label) {
    const l = texture.label;
    validateFields(l, ['text', 'color', 'borderInset', 'lineWidth', 'maximumSize', 'shrinkStep', 'widthMargin', 'verticalOffset'], field + '.label', fail);
    if (!nonempty(l.text) || l.text.length > 150 || !canvasColor(l.color) ||
      ![l.borderInset, l.lineWidth, l.maximumSize, l.shrinkStep, l.widthMargin].every(isPositive) ||
      l.maximumSize > 2048 || l.shrinkStep < 1 || l.widthMargin >= texture.size[0] ||
      l.borderInset * 2 >= Math.min(...texture.size) || !finite(l.verticalOffset)) fail(field + '.label', 'invalid framed lettering');
  }
}

function parts(items, materials, footprint, field, fail) {
  if (!Array.isArray(items) || !items.length || items.length > 256) fail(field, 'expected a bounded nonempty part list');
  for (const [i, item] of items.entries()) {
    const path = field + '.' + i;
    const common = ['kind', 'material', 'tint', 'noAo'];
    const partFields = {
      bounds: ['bounds', 'repeat'], box: ['at', 'size', 'yaw'], panel: ['at', 'size', 'uvScale', 'uvOffset'],
      triangles: ['vertices', 'uvScale', 'uvOffset'], prism: ['vertical', 'uvHeight'], lathe: ['at', 'profile', 'segments'],
    };
    const kind = item?.kind;
    if (!Object.prototype.hasOwnProperty.call(partFields, kind)) fail(path + '.kind', 'unsupported landmark primitive');
    validateFields(item, [...common, ...partFields[kind]], path, fail);
    if (!materials.has(item.material)) fail(path + '.material', 'expected a declared material key');
    if (item.tint !== undefined && !isHexColor(item.tint)) fail(path + '.tint', 'expected a hex RGB tint');
    if (item.noAo !== undefined && typeof item.noAo !== 'boolean') fail(path + '.noAo', 'expected a boolean');
    if (item.at !== undefined && !vector(item.at, 3)) fail(path + '.at', 'expected local X/Y/Z coordinates');
    if (kind === 'bounds') {
      const b = item.bounds;
      if (!vector(b, 6) || b[0] === b[1] || b[2] === b[3] || b[4] === b[5]) fail(path + '.bounds', 'expected six nondegenerate directed bounds');
    } else if (kind === 'triangles') {
      if (!Array.isArray(item.vertices) || !item.vertices.length || item.vertices.length > 9216 ||
        item.vertices.length % 9 !== 0 || !item.vertices.every(finite)) fail(path + '.vertices', 'expected bounded complete triangles');
    } else if (kind === 'prism') {
      if (!footprint || !pair(item.vertical) || item.vertical[0] >= item.vertical[1] ||
        (item.uvHeight !== undefined && !isPositive(item.uvHeight))) fail(path, 'expected a footprint and positive extrusion span');
    } else if (kind === 'lathe') {
      if (!Array.isArray(item.profile) || item.profile.length < 2 || item.profile.length > 64 ||
        !item.profile.every(point => pair(point) && point[0] >= 0) ||
        !positiveInt(item.segments) || item.segments < 3 || item.segments > 128) fail(path, 'invalid bounded lathe profile');
    } else if (!vector(item.size, kind === 'box' ? 3 : 2) || !item.size.every(isPositive)) {
      fail(path + '.size', 'expected positive primitive dimensions');
    }
    if (item.yaw !== undefined && !finite(item.yaw)) fail(path + '.yaw', 'expected a finite rotation');
    for (const key of ['uvScale', 'uvOffset']) {
      if (item[key] !== undefined && !pair(item[key])) fail(path + '.' + key, 'expected a UV pair');
    }
    if (item.repeat !== undefined) {
      validateFields(item.repeat, ['count', 'dx'], path + '.repeat', fail);
      if (!positiveInt(item.repeat.count) || item.repeat.count > 128 || !finite(item.repeat.dx)) {
        fail(path + '.repeat', 'expected [bounded count, X spacing]');
      }
    }
  }
}

export function validateLandmarkPackage(definition, fail) {
  validateFields(definition, ['schemaVersion', 'id', 'category', 'generator', 'dependencies', 'footprint', 'placement',
    'elevation', 'materials', 'materialLibrary', 'components', 'groups'], 'definition', fail);
  if (definition.generator !== 'package') fail('generator', 'expected package');
  const { placement, footprint } = definition;
  validateFields(placement, ['name', 'renderName', 'origin', 'radius', 'skipIds', 'walls', 'clearTrees'], 'placement', fail);
  if (!nonempty(placement.name) || !nonempty(placement.renderName) || !isPositive(placement.radius) ||
      (placement.origin !== 'footprint-centroid' && !pair(placement.origin)) ||
      (placement.origin === 'footprint-centroid' && !footprint)) fail('placement', 'expected names, origin and stream radius');
  if (placement.skipIds !== undefined && (!Array.isArray(placement.skipIds) || !placement.skipIds.every(osm))) {
    fail('placement.skipIds', 'expected baked OSM IDs');
  }
  if (placement.walls !== undefined && (!Array.isArray(placement.walls) || !placement.walls.every(wall => vector(wall, 4)))) {
    fail('placement.walls', 'expected world-space X/Z line segments');
  }
  if (placement.clearTrees !== undefined && (!Array.isArray(placement.clearTrees) ||
    !placement.clearTrees.every(circle => vector(circle, 3) && isPositive(circle[2])))) {
    fail('placement.clearTrees', 'expected world-space X/Z clearing circles');
  }
  if (footprint !== undefined && (!nonempty(footprint) || !definition.dependencies?.includes('landmark-footprints'))) {
    fail('footprint', 'expected a declared footprint dependency');
  }
  elevation(definition.elevation, 'elevation', fail);
  if (definition.elevation.footprint && !footprint) fail('elevation.footprint', 'expected a footprint');
  if (definition.elevation.base) fail('elevation.base', 'the model elevation cannot depend on itself');
  if (definition.materialLibrary !== undefined && definition.materialLibrary !== 'monument-atlas') {
    fail('materialLibrary', 'unknown landmark material library');
  }
  const materialKeys = new Set(definition.materialLibrary === 'monument-atlas' ? ['flat', 'stone', 'mnStone', 'mnDec'] : ['flat', 'stone']);
  if (!Array.isArray(definition.materials) || definition.materials.length > 32) fail('materials', 'expected a bounded material list');
  for (const [i, material] of definition.materials.entries()) {
    const path = 'materials.' + i;
    validateFields(material, ['key', 'scale', 'roughness', 'texture'], path, fail);
    if (!materialKey(material.key) || materialKeys.has(material.key) ||
      !pair(material.scale) || !material.scale.every(isPositive) ||
      (material.roughness !== undefined && !isUnitInterval(material.roughness))) fail(path, 'invalid material settings');
    if (material.texture !== undefined) painter(material.texture, path + '.texture', fail);
    materialKeys.add(material.key);
  }
  if (definition.components !== undefined) validateFields(definition.components, Object.keys(definition.components ?? {}), 'components', fail);
  const reused = new Set();
  for (const [name, items] of Object.entries(definition.components ?? {})) {
    if (!identifier(name)) fail('components.' + name, 'invalid component name');
    parts(items, materialKeys, footprint, 'components.' + name, fail);
    reused.add(name);
  }
  if (!Array.isArray(definition.groups) || !definition.groups.length || definition.groups.length > 64) {
    fail('groups', 'expected a bounded nonempty group list');
  }
  const names = new Set();
  for (const [i, group] of definition.groups.entries()) {
    const path = 'groups.' + i;
    validateFields(group, ['name', 'frame', 'parts', 'component'], path, fail);
    if (!identifier(group.name) || names.has(group.name)) fail(path + '.name', 'invalid or duplicate group name');
    names.add(group.name);
    if (group.frame === 'footprint-obb' && !footprint) fail(path + '.frame', 'expected a footprint');
    if (group.frame !== undefined && group.frame !== 'footprint-obb') {
      validateFields(group.frame, ['origin', 'normal', 'elevation'], path + '.frame', fail);
      if (!pair(group.frame.origin) || !pair(group.frame.normal) || !group.frame.normal.some(Boolean)) {
        fail(path + '.frame', 'expected a frame origin and nonzero normal');
      }
      elevation(group.frame.elevation, path + '.frame.elevation', fail);
      if (group.frame.elevation.footprint && !footprint) fail(path + '.frame.elevation.footprint', 'expected a footprint');
    }
    if ((group.parts === undefined) === (group.component === undefined)) fail(path, 'expected inline parts or a component reference');
    if (group.parts !== undefined) parts(group.parts, materialKeys, footprint, path + '.parts', fail);
    else if (!reused.has(group.component)) fail(path + '.component', 'unknown landmark component');
    const activeParts = group.parts ?? definition.components[group.component];
    if (group.frame && activeParts.some(item => item.kind === 'prism')) {
      fail(path + '.frame', 'footprint prisms already use world coordinates');
    }
  }
}

export function linkLandmarkPackage(definition, get, fail) {
  if (definition.footprint !== undefined && !Object.prototype.hasOwnProperty.call(
    get('landmark-footprints').footprints, definition.footprint,
  )) fail('footprint', 'unknown landmark footprint key');
}

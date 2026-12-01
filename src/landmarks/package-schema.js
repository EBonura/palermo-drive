import { isHexColor, isPositive, isUnitInterval, validateFields } from '../engine/assets/validation.js';
import { validateCentroPackage } from './centro-schema.js';
import { coastalGroupKinds, validateCoastalGroup } from './coastal-schema.js';
import { validatePaintedChurch, linkPaintedChurch } from './painted-church-schema.js';
import { validateFacadePalace, linkFacadePalace } from './facade-palace-schema.js';
import { sculpturalPartFields, validateSculpturalPart } from './sculptural-parts-schema.js';
import { ruinedPartFields, validateRuinedPart } from './ruined-schema.js';
import { linkPassageParts, passagePartFields, validatePassage, validatePassagePart } from './passage-schema.js';

const finite = value => Number.isFinite(value) && Math.abs(value) <= 100000;
const vector = (value, length) => Array.isArray(value) && value.length === length && value.every(finite);
const pair = value => vector(value, 2);
const ring = value => Array.isArray(value) && value.length >= 3 && value.length <= 128 && value.every(pair);
const identifier = value => typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value);
const materialKey = value => typeof value === 'string' && /^[a-z][a-z0-9]*$/i.test(value);
const positiveInt = value => Number.isSafeInteger(value) && value > 0;
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const osm = value => typeof value === 'string' && /^[wr]\d+(?:\.\d+)?$/.test(value);
const canvasColor = value => isHexColor(value) ||
  (typeof value === 'string' && /^rgba\(\d{1,3},\d{1,3},\d{1,3},(?:0(?:\.\d+)?|1)\)$/.test(value));

function elevation(value, field, fail, regions) {
  validateFields(value, ['height', 'terrain', 'base', 'footprint', 'offset', 'region', 'fraction'], field, fail);
  if ([value.height, value.terrain, value.base, value.footprint, value.region].filter(part => part !== undefined).length !== 1 ||
    (value.height !== undefined && !finite(value.height)) || (value.terrain !== undefined && !pair(value.terrain)) ||
    (value.base !== undefined && value.base !== true) ||
    (value.footprint !== undefined && value.footprint !== 'highest') ||
    (value.region === undefined ? value.fraction !== undefined : !regions.has(value.region) || !isUnitInterval(value.fraction)) ||
    (value.offset !== undefined && !finite(value.offset) &&
      !(Array.isArray(value.offset) && value.offset.length > 0 && value.offset.length <= 4 && value.offset.every(finite)))) {
    fail(field, 'expected a height, terrain sample or base with optional offset');
  }
}

function painter(texture, field, fail) {
  validateFields(texture, ['size', 'fill', 'ashlar', 'noise', 'marks', 'bands', 'streaks', 'label'], field, fail);
  if (!pair(texture.size) || !texture.size.every(n => positiveInt(n) && n <= 2048) ||
    (texture.ashlar === undefined ? !canvasColor(texture.fill) : texture.fill !== undefined)) {
    fail(field, 'expected a bounded canvas size and either base color or ashlar');
  }
  if (texture.ashlar !== undefined) {
    const stone = texture.ashlar;
    validateFields(stone, ['course', 'block', 'stone', 'joint', 'seed', 'jointWidth', 'variation'], field + '.ashlar', fail);
    if (![stone.course, stone.block, stone.jointWidth].every(isPositive) || stone.course < 0.05 || stone.block < 0.05 ||
      ![stone.stone, stone.joint].every(isHexColor) || !Number.isSafeInteger(stone.seed) || !isUnitInterval(stone.variation)) {
      fail(field + '.ashlar', 'invalid painted stone course or joint');
    }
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

function parts(items, materials, footprint, regions, field, fail) {
  if (!Array.isArray(items) || !items.length || items.length > 256) fail(field, 'expected a bounded nonempty part list');
  for (const [i, item] of items.entries()) {
    const path = field + '.' + i;
    const common = ['kind', 'material', 'tint', 'noAo'];
    const partFields = {
      bounds: ['bounds', 'repeat', 'yaw', 'pitch', 'roll', 'bottomElevation'], box: ['at', 'atElevation', 'size', 'yaw', 'pitch', 'roll', 'ring'], panel: ['at', 'size', 'uvScale', 'uvOffset', 'centered'],
      triangles: ['vertices', 'uvScale', 'uvOffset'], prism: ['vertical', 'uvHeight', 'plan'], lathe: ['at', 'profile', 'segments', 'start', 'sweep'],
      cylinder: ['at', 'atElevation', 'upper', 'lower', 'height', 'segments', 'open', 'localBase', 'yaw', 'pitch', 'roll', 'stretch', 'axis'], tube: ['points', 'radius'],
      shell: ['bottom', 'height', 'roofTint', 'corniceTint', 'foundation'],
      'cabin-atlas': [],
      sphere: ['at', 'atElevation', 'radius', 'segments', 'yScale', 'zScale'],
      cone: ['at', 'radius', 'height', 'segments', 'pitch', 'roll', 'yaw'],
      'profile-panel': ['at', 'outline', 'segments', 'uvScale', 'uvOffset', 'yaw'],
      'notched-wall': ['at', 'left', 'bottom', 'crest', 'opening', 'control', 'door', 'depth', 'segments', 'uvScale', 'uvOffset'],
      'hip-roof': ['eaves', 'ridge', 'eaveHeight', 'ridgeHeight', 'faces'],
      rail: ['size'], 'arch-relief': ['width', 'height', 'depth', 'segments'],
      'plan-cap': ['plan', 'elevation'],
      'arched-wall': ['wall', 'radius', 'spring', 'pointed', 'apex', 'depth', 'segments', 'uvScale', 'uvOffset'],
      'pointed-band': ['radius', 'outer', 'spring', 'segments'], vault: ['radius', 'spring', 'depth', 'segments'],
      ...sculpturalPartFields,
      ...ruinedPartFields,
      ...passagePartFields,
    };
    const kind = item?.kind;
    if (!Object.prototype.hasOwnProperty.call(partFields, kind)) fail(path + '.kind', 'unsupported landmark primitive');
    validateFields(item, [...(kind === 'architecture' ? ['kind'] : common), ...partFields[kind]], path, fail);
    if (kind !== 'architecture' && !materials.has(item.material)) fail(path + '.material', 'expected a declared material key');
    if (item.tint !== undefined && !isHexColor(item.tint)) fail(path + '.tint', 'expected a hex RGB tint');
    if (kind === 'rail' && item.material !== 'rail') fail(path + '.material', 'expected the shared iron rail material');
    if (item.noAo !== undefined && typeof item.noAo !== 'boolean') fail(path + '.noAo', 'expected a boolean');
    if (item.at !== undefined && !vector(item.at, 3)) fail(path + '.at', 'expected local X/Y/Z coordinates');
    if (item.centered !== undefined && typeof item.centered !== 'boolean') fail(path + '.centered', 'expected a boolean');
    if (item.atElevation !== undefined) {
      if (!item.at || item.at[1] !== 0) fail(path + '.atElevation', 'expected world X/Z placement with a zero Y placeholder');
      elevation(item.atElevation, path + '.atElevation', fail, regions);
      if (item.atElevation.footprint && !footprint) fail(path + '.atElevation.footprint', 'expected a footprint');
    }
    if (Object.prototype.hasOwnProperty.call(passagePartFields, kind)) {
      validatePassagePart(item, path, fail);
    } else if (Object.prototype.hasOwnProperty.call(sculpturalPartFields, kind)) {
      validateSculpturalPart(item, path, fail);
    } else if (Object.prototype.hasOwnProperty.call(ruinedPartFields, kind)) {
      validateRuinedPart(item, path, fail, {
        finite, pair, ring, vector,
        validateElevation(spec, field) {
          elevation(spec, field, fail, regions);
          if (spec.footprint && !footprint) fail(field + '.footprint', 'expected a footprint');
        },
      });
    } else if (kind === 'bounds') {
      const b = item.bounds;
      if (!vector(b, 6) || b[0] === b[1] || b[2] === b[3] || b[4] === b[5]) fail(path + '.bounds', 'expected six nondegenerate directed bounds');
      if (item.bottomElevation !== undefined) {
        elevation(item.bottomElevation, path + '.bottomElevation', fail, regions);
        if (item.bottomElevation.footprint && !footprint) fail(path + '.bottomElevation.footprint', 'expected a footprint');
      }
    } else if (kind === 'triangles') {
      if (!Array.isArray(item.vertices) || !item.vertices.length || item.vertices.length > 9216 ||
        item.vertices.length % 9 !== 0 || !item.vertices.every(finite)) fail(path + '.vertices', 'expected bounded complete triangles');
    } else if (kind === 'prism') {
      if ((item.plan !== undefined ? !ring(item.plan) : !footprint) || !Array.isArray(item.vertical) || item.vertical.length !== 2 ||
        (pair(item.vertical) && item.vertical[0] >= item.vertical[1]) ||
        (item.uvHeight !== undefined && !isPositive(item.uvHeight))) fail(path, 'expected a footprint and positive extrusion span');
      for (const [index, boundary] of item.vertical.entries()) {
        if (!finite(boundary)) elevation(boundary, path + '.vertical.' + index, fail, regions);
      }
    } else if (kind === 'shell') {
      if (!footprint || !isPositive(item.height) || (item.bottom !== undefined && !finite(item.bottom)) ||
        !isHexColor(item.roofTint) || !isHexColor(item.corniceTint)) fail(path, 'expected a footprint, height and roof and cornice tints');
      if (item.foundation !== undefined) elevation(item.foundation, path + '.foundation', fail, regions);
    } else if (kind === 'lathe') {
      if (!Array.isArray(item.profile) || item.profile.length < 2 || item.profile.length > 64 ||
        !item.profile.every(point => pair(point) && point[0] >= 0) ||
        !positiveInt(item.segments) || item.segments < 3 || item.segments > 128) fail(path, 'invalid bounded lathe profile');
      if ((item.start !== undefined && !finite(item.start)) ||
        (item.sweep !== undefined && (!isPositive(item.sweep) || item.sweep > Math.PI * 2))) fail(path, 'invalid lathe arc');
    } else if (kind === 'cylinder') {
      const { upper, lower, height, segments, open, localBase } = item;
      if (![upper, lower, height].every(finite) || upper < 0 || lower < 0 || upper + lower === 0 || height <= 0 ||
        !positiveInt(segments) || segments < 3 || segments > 128 || (open !== undefined && typeof open !== 'boolean') ||
        (localBase !== undefined && !finite(localBase))) fail(path, 'invalid bounded cylinder profile');
      if (item.stretch !== undefined) {
        validateFields(item.stretch, ['region', 'padding'], path + '.stretch', fail);
        if (!regions.has(item.stretch.region) || !finite(item.stretch.padding) || item.stretch.padding < 0 || localBase !== undefined) {
          fail(path + '.stretch', 'expected a terrain region and optional height padding with ordinary surface projection');
        }
      }
      if (item.axis !== undefined && (item.axis !== 'z' || !item.at || localBase !== undefined ||
        [item.pitch, item.yaw, item.roll].some(value => value !== undefined))) {
        fail(path + '.axis', 'expected a positioned cylinder aligned with the positive Z axis');
      }
    } else if (kind === 'tube') {
      if (!Array.isArray(item.points) || item.points.length < 2 || item.points.length > 64 ||
        !item.points.every(point => vector(point, 3)) || !isPositive(item.radius)) fail(path, 'invalid tube centerline or radius');
    } else if (kind === 'sphere') {
      if (!isPositive(item.radius) || !positiveInt(item.segments) || item.segments < 3 || item.segments > 128 ||
        [item.yScale, item.zScale].some(scale => scale !== undefined && !isPositive(scale))) {
        fail(path, 'invalid bounded sphere profile');
      }
    } else if (kind === 'cone') {
      if (![item.radius, item.height].every(isPositive) || !positiveInt(item.segments) || item.segments < 3 || item.segments > 128) {
        fail(path, 'invalid bounded cone profile');
      }
    } else if (kind === 'arch-relief') {
      if (![item.width, item.height, item.depth].every(isPositive) || item.height < item.width / 2 ||
        !positiveInt(item.segments) || item.segments > 128) fail(path, 'invalid arched relief dimensions');
    } else if (kind === 'profile-panel') {
      if (!ring(item.outline) || !positiveInt(item.segments) || item.segments > 128 ||
        (item.yaw !== undefined && (!item.at || !finite(item.yaw)))) fail(path, 'invalid bounded planar profile');
    } else if (kind === 'notched-wall') {
      if (!finite(item.left) || !finite(item.bottom) || !ring(item.crest) || !vector(item.opening, 4) ||
        !vector(item.door, 3) || !isUnitInterval(item.control) || !positiveInt(item.segments) || item.segments > 128 ||
        (item.depth !== undefined && !isPositive(item.depth))) fail(path, 'invalid notched wall profile');
      const [left, right, spring, apex] = item.opening;
      const [west, east, lintel] = item.door;
      if (!(item.left < west && west < east && east < left && left < right && spring > item.bottom && apex > spring && lintel > item.bottom)) {
        fail(path, 'expected a door beside a wider arched opening above the wall base');
      }
    } else if (kind === 'hip-roof') {
      if (!ring(item.eaves) || !Array.isArray(item.ridge) || !item.ridge.length || item.ridge.length > 64 || !item.ridge.every(pair) ||
        !finite(item.eaveHeight) || !finite(item.ridgeHeight) || item.ridgeHeight <= item.eaveHeight) fail(path, 'invalid eaves or ridge');
      const length = item.eaves.length + item.ridge.length;
      if (!Array.isArray(item.faces) || !item.faces.length || item.faces.length > 128 || !item.faces.every(face =>
        Array.isArray(face) && face.length >= 3 && face.length <= 16 && face.every(i => Number.isInteger(i) && i >= 0 && i < length))) {
        fail(path + '.faces', 'expected bounded roof faces indexing eaves and ridge');
      }
    } else if (kind === 'plan-cap') {
      if (!ring(item.plan)) fail(path + '.plan', 'expected a bounded world-space plan');
      elevation(item.elevation, path + '.elevation', fail, regions);
      if (item.elevation.footprint && !footprint) fail(path + '.elevation.footprint', 'expected a footprint');
    } else if (kind === 'arched-wall' || kind === 'pointed-band' || kind === 'vault') {
      if (!isPositive(item.radius) || !finite(item.spring) || !positiveInt(item.segments) || item.segments > 128 ||
        (kind !== 'pointed-band' && !isPositive(item.depth))) fail(path, 'invalid arch dimensions');
      if (kind === 'arched-wall') {
        const crown = item.apex ?? item.spring + item.radius * (item.pointed ? 1.45 : 1);
        if (!vector(item.wall, 3) || item.wall[0] >= -item.radius || item.wall[1] <= item.radius ||
          item.wall[2] <= crown || item.spring < 0 || (item.pointed !== undefined && typeof item.pointed !== 'boolean') ||
          (item.apex !== undefined && (!item.pointed || !finite(item.apex) || item.apex <= item.spring))) fail(path, 'invalid passage opening in wall');
      }
      if (kind === 'pointed-band' && (!isPositive(item.outer) || item.outer <= item.radius || item.spring < 0)) {
        fail(path, 'expected an outer arch wider than its opening');
      }
    } else if (kind !== 'cabin-atlas' && (!vector(item.size, kind === 'box' ? 3 : 2) || !item.size.every(isPositive))) {
      fail(path + '.size', 'expected positive primitive dimensions');
    }
    for (const axis of ['yaw', 'pitch', 'roll']) {
      if (item[axis] !== undefined && !finite(item[axis])) fail(path + '.' + axis, 'expected a finite rotation');
    }
    for (const key of ['uvScale', 'uvOffset']) {
      if (item[key] !== undefined && !pair(item[key])) fail(path + '.' + key, 'expected a UV pair');
    }
    if (item.repeat !== undefined) {
      validateFields(item.repeat, ['count', 'dx'], path + '.repeat', fail);
      if (!positiveInt(item.repeat.count) || item.repeat.count > 128 || !finite(item.repeat.dx)) {
        fail(path + '.repeat', 'expected [bounded count, X spacing]');
      }
    }
    if (item.ring !== undefined) {
      const { ring } = item;
      validateFields(ring, ['count', 'radius', 'omit'], path + '.ring', fail);
      if (!item.at || item.yaw !== undefined || !positiveInt(ring.count) || ring.count > 128 || !isPositive(ring.radius) ||
        (ring.omit !== undefined && (!Array.isArray(ring.omit) || !ring.omit.every(i => Number.isInteger(i) && i >= 0 && i < ring.count) ||
          new Set(ring.omit).size !== ring.omit.length || ring.omit.length >= ring.count))) fail(path + '.ring', 'invalid radial repeat');
    }
  }
}

function shoreline(definition, fail) {
  const { layout, shoreProfile } = definition;
  validateFields(layout, ['type', 'pattern', 'range', 'spacing', 'seed'], 'layout', fail);
  if (layout.type !== 'shoreline' || !['cabins', 'lamps'].includes(layout.pattern) || !pair(layout.range) ||
    layout.range[0] >= layout.range[1] || !isPositive(layout.spacing) ||
    (layout.range[1] - layout.range[0]) / layout.spacing > 256 ||
    (layout.pattern === 'cabins' && !Number.isSafeInteger(layout.seed))) fail('layout', 'invalid shoreline placement');
  validateFields(shoreProfile, ['points', 'tangentSpan', 'exclusion', 'grid', 'lamps', 'cabin'], 'shoreProfile', fail);
  const { points, tangentSpan, exclusion, grid, lamps, cabin } = shoreProfile;
  if (!Array.isArray(points) || points.length < 2 || points.length > 128 ||
    !points.every((point, i) => pair(point) && (!i || point[0] > points[i - 1][0])) ||
    !isPositive(tangentSpan) || !vector(exclusion, 3) || exclusion[2] <= 0) fail('shoreProfile', 'invalid ordered shoreline samples');
  validateFields(lamps, ['setback', 'libertyEnd'], 'shoreProfile.lamps', fail);
  if (!finite(lamps.setback) || !finite(lamps.libertyEnd)) fail('shoreProfile.lamps', 'invalid setback or lamp transition');
  validateFields(grid, ['inset', 'spacingJitter', 'tintSeedOffset', 'water', 'rows', 'count', 'matchTint', 'sharedTint'], 'shoreProfile.grid', fail);
  if (![grid.inset, grid.spacingJitter].every(isPositive) || !Number.isSafeInteger(grid.tintSeedOffset) ||
    !vector(grid.water, 3) || grid.water[0] <= 0 || grid.water[0] > 256 || grid.water[1] < 0 ||
    !vector(grid.rows, 3) || !grid.rows.every(isPositive) || !pair(grid.count) || !grid.count.every(positiveInt) ||
    grid.count[0] > grid.count[1] || grid.count[1] > 64 || ![grid.matchTint, grid.sharedTint].every(isUnitInterval)) fail('shoreProfile.grid', 'invalid cabin row profile');
  validateFields(cabin, ['width', 'depth', 'bottom', 'eave', 'rise', 'overhang', 'fascia', 'step', 'atlas',
    'plates', 'wallTints', 'roofTints'], 'shoreProfile.cabin', fail);
  if (![cabin.width, cabin.depth, cabin.eave, cabin.rise, cabin.fascia].every(isPositive) || !finite(cabin.bottom) ||
    cabin.bottom >= cabin.eave || !vector(cabin.overhang, 4) || !cabin.overhang.every(isPositive) ||
    !vector(cabin.step, 3) || !cabin.step.every(isPositive) || !Array.isArray(cabin.plates) || !cabin.plates.length ||
    cabin.plates.length > 6 || !cabin.plates.every(plate => typeof plate === 'string' && /^\d{1,2}$/.test(plate))) {
    fail('shoreProfile.cabin', 'invalid cabin dimensions or door numbers');
  }
  const atlasKeys = ['front', 'side', 'gable', 'trim', 'deck'];
  validateFields(cabin.atlas, atlasKeys, 'shoreProfile.cabin.atlas', fail);
  if (!atlasKeys.every(key => vector(cabin.atlas[key], 4) && cabin.atlas[key].every(n => Number.isInteger(n) && n >= 0) &&
    cabin.atlas[key][0] + cabin.atlas[key][2] <= 256 && cabin.atlas[key][1] + cabin.atlas[key][3] <= 256)) {
    fail('shoreProfile.cabin.atlas', 'expected texture regions inside the cabin canvas');
  }
  for (const key of ['wallTints', 'roofTints']) {
    if (!Array.isArray(cabin[key]) || !cabin[key].length || cabin[key].length > 32 || !cabin[key].every(isHexColor)) {
      fail('shoreProfile.cabin.' + key, 'expected a bounded tint palette');
    }
  }
}

export function validateLandmarkPackage(definition, fail) {
  validateFields(definition, ['schemaVersion', 'id', 'category', 'generator', 'dependencies', 'footprint', 'placement',
    'elevation', 'materials', 'materialLibrary', 'components', 'groups', 'layout', 'shoreProfile', 'church', 'palace', 'terrainRegions', 'coastalGroups', 'solids', 'centro', 'passage'], 'definition', fail);
  if (definition.generator !== 'package') fail('generator', 'expected package');
  const { placement, footprint } = definition;
  validateFields(placement, ['name', 'renderName', 'origin', 'radius', 'skipIds', 'dropWalls', 'walls', 'clearTrees'], 'placement', fail);
  if (!nonempty(placement.name) || !nonempty(placement.renderName) || !isPositive(placement.radius) ||
      (placement.origin !== 'footprint-centroid' && !pair(placement.origin)) ||
      (placement.origin === 'footprint-centroid' && !footprint)) fail('placement', 'expected names, origin and stream radius');
  for (const key of ['skipIds', 'dropWalls']) {
    if (placement[key] !== undefined && (!Array.isArray(placement[key]) || !placement[key].every(osm))) {
      fail('placement.' + key, 'expected baked OSM IDs');
    }
  }
  if (placement.walls !== undefined && (!Array.isArray(placement.walls) || !placement.walls.every(wall => vector(wall, 4)))) {
    fail('placement.walls', 'expected world-space X/Z line segments');
  }
  if (placement.clearTrees !== undefined && (!Array.isArray(placement.clearTrees) ||
    !placement.clearTrees.every(circle => vector(circle, 3) && isPositive(circle[2])))) {
    fail('placement.clearTrees', 'expected world-space X/Z clearing circles');
  }
  if (definition.passage !== undefined) {
    if (placement.walls !== undefined || ['centro', 'church', 'palace', 'layout'].some(key => definition[key] !== undefined)) {
      fail('passage', 'expected an assembly with walls derived from its passage');
    }
    validatePassage(definition.passage, fail);
  }
  if (definition.centro !== undefined) {
    for (const key of ['footprint', 'elevation', 'materials', 'materialLibrary', 'components', 'groups', 'layout', 'shoreProfile', 'church', 'palace', 'terrainRegions', 'coastalGroups', 'solids']) {
      if (definition[key] !== undefined) fail(key, 'central packages own their geometry and material profiles');
    }
    validateCentroPackage(definition.centro, fail);
    return;
  }
  if (definition.church !== undefined) {
    for (const key of ['footprint', 'elevation', 'materials', 'materialLibrary', 'components', 'groups', 'layout', 'shoreProfile', 'palace', 'terrainRegions']) {
      if (definition[key] !== undefined) fail(key, 'painted church packages own their geometry and material profiles');
    }
    validatePaintedChurch(definition.church, fail);
    return;
  }
  if (footprint !== undefined && (!nonempty(footprint) || !definition.dependencies?.includes('landmark-footprints'))) {
    fail('footprint', 'expected a declared footprint dependency');
  }
  if (definition.palace !== undefined) {
    if (!footprint) fail('footprint', 'expected a palace footprint');
    for (const key of ['elevation', 'materials', 'materialLibrary', 'components', 'groups', 'layout', 'shoreProfile', 'terrainRegions']) {
      if (definition[key] !== undefined) fail(key, 'palace packages own their geometry and material profiles');
    }
    validateFacadePalace(definition.palace, fail);
    return;
  }
  const regions = new Set();
  if (definition.terrainRegions !== undefined) {
    validateFields(definition.terrainRegions, Object.keys(definition.terrainRegions ?? {}), 'terrainRegions', fail);
    for (const [name, points] of Object.entries(definition.terrainRegions)) {
      const field = 'terrainRegions.' + name;
      if (!identifier(name)) fail(field, 'invalid terrain region name');
      if (points === 'footprint') {
        if (!footprint) fail(field, 'expected a footprint');
      } else {
        if (!Array.isArray(points)) {
          validateFields(points, ['footprint', 'include'], field, fail);
          if (points.footprint !== true || !footprint) fail(field, 'expected a footprint and additional terrain samples');
        }
        const samples = Array.isArray(points) ? points : points.include;
        if (!Array.isArray(samples) || !samples.length || samples.length > 128 || !samples.every(pair)) {
          fail(field, 'expected a bounded terrain sample set');
        }
      }
      regions.add(name);
    }
  }
  elevation(definition.elevation, 'elevation', fail, regions);
  if (definition.solids !== undefined) {
    if (!Array.isArray(definition.solids) || definition.solids.length > 32) fail('solids', 'expected a bounded list of streamed solids');
    for (const [i, solid] of definition.solids.entries()) {
      const field = 'solids.' + i;
      validateFields(solid, ['plan', 'top'], field, fail);
      if (!ring(solid.plan)) fail(field + '.plan', 'expected a bounded world-space plan');
      elevation(solid.top, field + '.top', fail, regions);
      if (solid.top.footprint && !footprint) fail(field + '.top.footprint', 'expected a footprint');
    }
  }
  if (definition.elevation.footprint && !footprint) fail('elevation.footprint', 'expected a footprint');
  if (definition.elevation.base) fail('elevation.base', 'the model elevation cannot depend on itself');
  if (definition.materialLibrary !== undefined && !['monument-atlas', 'coastal-facades', 'historic-gate', 'ruined-masonry', 'round-two-gates', 'tower-arches', 'cut-through-palace'].includes(definition.materialLibrary)) {
    fail('materialLibrary', 'unknown landmark material library');
  }
  const materialKeys = new Set(['flat', 'stone', 'plaster', 'tufa', 'marble', 'tile', 'lead', 'red', 'earth', 'rock', 'dark', 'rail']);
  if (definition.materialLibrary === 'monument-atlas') {
    materialKeys.add('mnStone');
    materialKeys.add('mnDec');
    materialKeys.add('mnAsh');
  }
  if (definition.materialLibrary === 'coastal-facades') {
    for (const key of ['mdlStone', 'mnHull', 'mnTerra', 'mqWall', 'mqFacade', 'hoWall', 'mqPink', 'mqSign']) materialKeys.add(key);
  }
  if (definition.materialLibrary === 'historic-gate') {
    for (const key of ['grFront', 'grWing', 'grVault']) materialKeys.add(key);
  }
  if (definition.materialLibrary === 'ruined-masonry') materialKeys.add('g2Rubble');
  if (definition.materialLibrary === 'tower-arches') materialKeys.add('g2Cubula');
  if (definition.materialLibrary === 'cut-through-palace') {
    for (const key of ['cuCentre', 'cuWing', 'cuSide', 'cuLining', 'cuFloor', 'cuCol', 'cuRail', 'cuLamp']) materialKeys.add(key);
  }
  if (definition.materialLibrary === 'round-two-gates') {
    materialKeys.add('g1VicF');
    materialKeys.add('g1LeoF');
    materialKeys.add('g1MazF');
  }
  if (definition.layout !== undefined || definition.shoreProfile !== undefined) {
    shoreline(definition, fail);
    materialKeys.add('mnCabW');
    materialKeys.add('mnCabR');
  }
  if (!Array.isArray(definition.materials) || definition.materials.length > 32) fail('materials', 'expected a bounded material list');
  for (const [i, material] of definition.materials.entries()) {
    const path = 'materials.' + i;
    validateFields(material, ['key', 'scale', 'roughness', 'doubleSided', 'texture'], path, fail);
    if (!materialKey(material.key) || materialKeys.has(material.key) ||
      !pair(material.scale) || !material.scale.every(isPositive) ||
      (material.doubleSided !== undefined && typeof material.doubleSided !== 'boolean') ||
      (material.roughness !== undefined && !isUnitInterval(material.roughness))) fail(path, 'invalid material settings');
    if (material.texture !== undefined) painter(material.texture, path + '.texture', fail);
    materialKeys.add(material.key);
  }
  if (definition.components !== undefined) validateFields(definition.components, Object.keys(definition.components ?? {}), 'components', fail);
  const reused = new Set();
  for (const [name, items] of Object.entries(definition.components ?? {})) {
    if (!identifier(name)) fail('components.' + name, 'invalid component name');
    parts(items, materialKeys, footprint, regions, 'components.' + name, fail);
    reused.add(name);
  }
  if (!Array.isArray(definition.groups) || !definition.groups.length || definition.groups.length > 64) {
    fail('groups', 'expected a bounded nonempty group list');
  }
  const names = new Set();
  const coastal = new Set();
  if (definition.coastalGroups !== undefined) {
    validateFields(definition.coastalGroups, coastalGroupKinds, 'coastalGroups', fail);
    for (const [kind, data] of Object.entries(definition.coastalGroups)) {
      const field = 'coastalGroups.' + kind;
      validateCoastalGroup(kind, data, field, fail, {
        footprint, materials: materialKeys, dependencies: definition.dependencies ?? [],
        parts(items, path, kinds) {
          parts(items, materialKeys, footprint, regions, path, fail);
          if (items.some(item => !kinds.includes(item.kind) || item.atElevation || item.stretch ||
            (item.kind !== 'bounds' && !item.at))) fail(path, 'invalid coastal part or grounding');
        },
      });
      coastal.add(kind);
    }
  }
  for (const [i, group] of definition.groups.entries()) {
    const path = 'groups.' + i;
    validateFields(group, ['name', 'frame', 'parts', 'component', 'coastal'], path, fail);
    if (!identifier(group.name) || names.has(group.name)) fail(path + '.name', 'invalid or duplicate group name');
    names.add(group.name);
    if (group.coastal !== undefined) {
      if (!coastal.has(group.coastal) || definition.layout || group.frame || group.parts || group.component) {
        fail(path, 'expected a valid coastal group with no fixed parts or frame');
      }
      coastal.delete(group.coastal);
      continue;
    }
    if (group.frame === 'footprint-obb' && !footprint) fail(path + '.frame', 'expected a footprint');
    if (group.frame !== undefined && group.frame !== 'footprint-obb') {
      validateFields(group.frame, ['origin', 'normal', 'elevation', 'local'], path + '.frame', fail);
      if (!pair(group.frame.origin) || !pair(group.frame.normal) || !group.frame.normal.some(Boolean)) {
        fail(path + '.frame', 'expected a frame origin and nonzero normal');
      }
      elevation(group.frame.elevation, path + '.frame.elevation', fail, regions);
      if (group.frame.elevation.footprint && !footprint) fail(path + '.frame.elevation.footprint', 'expected a footprint');
      if (group.frame.local !== undefined) {
        const { local } = group.frame;
        validateFields(local, ['at', 'yaw', 'offsetInParent', 'inset'], path + '.frame.local', fail);
        if (!vector(local.at, 3) || (local.yaw !== undefined && !finite(local.yaw)) ||
          (local.offsetInParent !== undefined && (typeof local.offsetInParent !== 'boolean' || local.yaw === undefined))) {
          fail(path + '.frame.local', 'expected a local offset and optional yaw');
        }
        if (local.inset !== undefined) {
          const field = path + '.frame.local.inset';
          validateFields(local.inset, ['at', 'pitch', 'turn'], field, fail);
          if (!vector(local.inset.at, 3) || (local.inset.pitch !== undefined && !finite(local.inset.pitch))) {
            fail(field, 'expected a local inset and optional tilt');
          }
          if (local.inset.turn !== undefined) {
            const { turn } = local.inset;
            validateFields(turn, ['yaw', 'pivot'], field + '.turn', fail);
            if (local.inset.pitch !== undefined || !finite(turn.yaw) || !vector(turn.pivot, 3)) {
              fail(field + '.turn', 'expected a local Y-axis turn around a pivot');
            }
          }
        }
      }
    }
    if ((group.parts === undefined) === (group.component === undefined)) fail(path, 'expected inline parts or a component reference');
    if (group.parts !== undefined) parts(group.parts, materialKeys, footprint, regions, path + '.parts', fail);
    else if (!reused.has(group.component)) fail(path + '.component', 'unknown landmark component');
    const activeParts = group.parts ?? definition.components[group.component];
    if (group.frame && activeParts.some(item => ['prism', 'shell', 'plan-cap', 'hip-roof', 'rock-outcrop', 'ruined-wall', 'rubble-apron', 'ground-grid'].includes(item.kind) || item.atElevation)) {
      fail(path + '.frame', 'these parts already use world coordinates');
    }
    if (!group.frame && activeParts.some(item => item.kind === 'architecture')) fail(path + '.frame', 'architectural references require a local frame');
    const cabin = definition.layout?.pattern === 'cabins';
    if (cabin ? activeParts.length !== 2 || activeParts.some((item, index) =>
      item.kind !== 'cabin-atlas' || item.material !== ['mnCabW', 'mnCabR'][index])
      : activeParts.some(item => item.kind === 'cabin-atlas')) fail(path, 'cabin atlas parts require a matching ordered cabin group');
  }
  if (coastal.size) fail('coastalGroups', 'expected a runtime group for each coastal layout');
  if (definition.layout?.type === 'shoreline') {
    const expected = definition.layout.pattern === 'cabins' ? ['cabins'] : ['liberty', 'seaside'];
    if (names.size !== expected.length || !expected.every(name => names.has(name)) || definition.groups.some(group => group.frame)) {
      fail('groups', 'expected the shoreline pattern groups without fixed frames');
    }
  }
}

export function linkLandmarkPackage(definition, get, fail) {
  linkPassageParts(definition, get, fail);
  if (definition.footprint !== undefined && !Object.prototype.hasOwnProperty.call(
    get('landmark-footprints').footprints, definition.footprint,
  )) fail('footprint', 'unknown landmark footprint key');
  const furnishings = definition.coastalGroups?.['alternating-furnishings'];
  if (furnishings) {
    const lamp = get(furnishings.lampAsset);
    const component = lamp?.components?.[furnishings.lampComponent];
    if (lamp?.layout?.pattern !== 'cabins' || !Array.isArray(component) ||
      component.some(part => part.material !== 'flat')) fail('coastalGroups.alternating-furnishings', 'expected a shared lamp component');
  }
  const perimeter = definition.coastalGroups?.['perimeter-bays'];
  if (perimeter) {
    const ring = get('landmark-footprints').footprints[definition.footprint].p;
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length;
      if (Math.hypot(ring[i] - ring[j], ring[i + 1] - ring[j + 1]) / perimeter.walls.bayWidth > 128) {
        fail('coastalGroups.perimeter-bays.walls.bayWidth', 'too many facade bays per edge');
      }
    }
  }
  if (definition.palace !== undefined) linkFacadePalace(definition, get, fail);
  if (definition.church !== undefined) linkPaintedChurch(definition, get, fail);
}

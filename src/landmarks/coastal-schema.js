import { isHexColor, isPositive, isUnitInterval, validateFields } from '../engine/assets/validation.js';

const finite = value => Number.isFinite(value) && Math.abs(value) <= 100000;
const tuple = (value, n) => Array.isArray(value) && value.length === n && value.every(finite);
const count = n => Number.isInteger(n) && n > 0 && n <= 128;
const positiveArray = (value, n) => tuple(value, n) && value.every(isPositive);
const interval = range => tuple(range, 2) && range[0] > 0 && range[1] >= 0;

export const coastalGroupKinds = ['perimeter-bays', 'boat-field', 'alternating-furnishings'];

export function validateCoastalGroup(kind, data, field, fail, environment) {
  if (kind === 'perimeter-bays') {
    validateFields(data, ['walls', 'excluded', 'roof', 'terrace'], field, fail);
    if (!environment.footprint || !tuple(data.excluded, 3) || data.excluded[2] <= 0) fail(field, 'expected a footprint and excluded circle');
    const { walls, roof, terrace } = data;
    validateFields(walls, ['seed', 'height', 'minimumEdge', 'bayWidth', 'wallOffset', 'uvWidth', 'material', 'palette'], field + '.walls', fail);
    if (!Number.isSafeInteger(walls.seed) || ![walls.height, walls.minimumEdge, walls.bayWidth, walls.uvWidth].every(isPositive) ||
      !finite(walls.wallOffset) || !environment.materials.has(walls.material) || !Array.isArray(walls.palette) ||
      walls.palette.length < 1 || walls.palette.length > 32 || !walls.palette.every(isHexColor)) fail(field + '.walls', 'invalid repeated facade profile');
    validateFields(roof, ['chance', 'setback', 'lift', 'parts'], field + '.roof', fail);
    if (!isUnitInterval(roof.chance) || !isPositive(roof.setback) || !finite(roof.lift)) fail(field + '.roof', 'invalid rooftop placement');
    environment.parts(roof.parts, field + '.roof.parts', ['bounds']);
    validateFields(terrace, ['direction', 'maxDistance', 'canopyOffset', 'planterOffset', 'lift', 'canopy', 'planter'], field + '.terrace', fail);
    if (!tuple(terrace.direction, 3) || !isPositive(terrace.maxDistance) || !finite(terrace.canopyOffset) ||
      !tuple(terrace.planterOffset, 2) || !finite(terrace.lift)) fail(field + '.terrace', 'invalid terrace placement');
    environment.parts(terrace.canopy, field + '.terrace.canopy', ['cylinder', 'sphere']);
    environment.parts(terrace.planter, field + '.terrace.planter', ['cylinder', 'sphere']);
  } else if (kind === 'boat-field') {
    validateFields(data, ['seed', 'palette', 'boat', 'dry', 'moorings', 'anchor'], field, fail);
    if (!Number.isSafeInteger(data.seed) || !Array.isArray(data.palette) || !data.palette.length || data.palette.length > 32 ||
      !data.palette.every(row => Array.isArray(row) && row.length === 3 && row.every(isHexColor))) fail(field, 'invalid seeded boat palette');
    const { boat, dry, moorings, anchor } = data;
    validateFields(boat, ['material', 'halfWidth', 'plan', 'sections', 'stem', 'cabin'], field + '.boat', fail);
    if (!environment.materials.has(boat.material) || !isUnitInterval(boat.halfWidth) || !positiveArray(boat.plan, 5) ||
      !Array.isArray(boat.sections) || boat.sections.length !== 4 || !Array.isArray(boat.cabin) || boat.cabin.length > 8) fail(field + '.boat', 'invalid hull profile');
    for (const [i, section] of boat.sections.entries()) {
      const path = field + '.boat.sections.' + i;
      validateFields(section, ['plan', 'vertical', 'tint'], path, fail);
      if (!positiveArray(section.plan, 4) || !tuple(section.vertical, 2) || section.vertical[0] >= section.vertical[1] ||
        (i === 3 || section.tint !== undefined) && !isHexColor(section.tint)) fail(path, 'invalid section profile');
    }
    for (const [i, part] of [boat.stem, ...boat.cabin].entries()) {
      const path = field + '.boat.projections.' + i;
      validateFields(part, ['bounds', 'tint'], path, fail);
      if (!tuple(part.bounds, 6) || (part.tint !== undefined && !isHexColor(part.tint))) fail(path, 'invalid projection bounds');
    }
    validateFields(dry, ['origin', 'rows', 'count', 'rowOffset', 'spacing', 'jitter', 'minimumGround', 'lift', 'yaw', 'length'], field + '.dry', fail);
    if (!tuple(dry.origin, 2) || !count(dry.rows) || !count(dry.count) || dry.rows * dry.count > 128 || !tuple(dry.rowOffset, 2) ||
      ![dry.spacing, dry.jitter].every(isPositive) || ![dry.minimumGround, dry.lift].every(finite) ||
      !tuple(dry.yaw, 2) || !interval(dry.length)) fail(field + '.dry', 'invalid dry storage layout');
    validateFields(moorings, ['origin', 'vectors', 'start', 'limit', 'spacing', 'singleRowChance', 'offset', 'rowSpacing',
      'jitter', 'water', 'yawJitter', 'length', 'cabinChance'], field + '.moorings', fail);
    if (!tuple(moorings.origin, 2) || !tuple(moorings.vectors, 4) || ![moorings.start, moorings.limit, moorings.offset,
      moorings.rowSpacing, moorings.jitter, moorings.water, moorings.yawJitter].every(finite) ||
      moorings.start >= moorings.limit || !interval(moorings.spacing) || (moorings.limit - moorings.start) / moorings.spacing[0] > 128 ||
      ![moorings.singleRowChance, moorings.cabinChance].every(isUnitInterval) || !interval(moorings.length)) fail(field + '.moorings', 'invalid mooring layout');
    validateFields(anchor, ['count', 'x', 'z', 'water', 'length', 'cabinChance'], field + '.anchor', fail);
    if (!count(anchor.count) || !tuple(anchor.x, 2) || !tuple(anchor.z, 2) || !finite(anchor.water) ||
      !interval(anchor.length) || !isUnitInterval(anchor.cabinChance)) fail(field + '.anchor', 'invalid anchor layout');
  } else {
    validateFields(data, ['origin', 'vectors', 'start', 'limit', 'spacing', 'setback', 'lampAsset', 'lampComponent', 'planter'], field, fail);
    if (!tuple(data.origin, 2) || !tuple(data.vectors, 4) || ![data.start, data.limit, data.setback].every(finite) ||
      data.start >= data.limit || !isPositive(data.spacing) || (data.limit - data.start) / data.spacing > 128 ||
      typeof data.lampAsset !== 'string' || typeof data.lampComponent !== 'string' || !environment.dependencies.includes(data.lampAsset)) {
      fail(field, 'invalid quayside furnishing layout or undeclared lamp asset');
    }
    environment.parts(data.planter, field + '.planter', ['cylinder', 'sphere']);
  }
}

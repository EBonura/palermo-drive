import { isRecord as record, isFiniteTuple, isPositive as positive } from './validation.js';

export const LANDMARK_FOOTPRINT_ID = 'landmark-footprints';

const pair = value => isFiniteTuple(value, 2);
const ring = value => Array.isArray(value) && value.length >= 6 && value.length % 2 === 0 && value.every(Number.isFinite);
const osmID = value => typeof value === 'string' && /^[wr]\d+(?:\.\d+)?$/.test(value);

export function validateLandmarkFootprints(definition, fail) {
  const fields = ['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'footprints', 'lines', 'churches'];
  for (const key of Object.keys(definition)) if (!fields.includes(key)) fail(key, 'unknown landmark footprint field');
  if (definition.generator !== 'footprints') fail('generator', 'expected footprints');
  const { footprints, lines, churches } = definition;
  if (!record(footprints) || !Object.keys(footprints).length) fail('footprints', 'expected named footprints');
  for (const [name, footprint] of Object.entries(footprints)) {
    const field = 'footprints.' + name;
    if (!/^[a-z][a-z0-9]*$/i.test(name) || !record(footprint)) fail(field, 'expected a named footprint record');
    for (const key of Object.keys(footprint)) {
      if (!['id', 'p', 'h', 'holes', 'origin', 'face', 'g', 'r', 'placement'].includes(key)) fail(field + '.' + key, 'unknown footprint field');
    }
    if (!osmID(footprint.id)) fail(field + '.id', 'expected a baked OSM building ID');
    if (!ring(footprint.p)) fail(field + '.p', 'expected at least three X/Z pairs');
    if (footprint.h !== undefined && !positive(footprint.h)) {
      fail(field + '.h', 'expected a positive height');
    }
    if (footprint.holes !== undefined && (!Array.isArray(footprint.holes) || !footprint.holes.every(ring))) {
      fail(field + '.holes', 'expected footprint rings');
    }
    if (footprint.face !== undefined && !pair(footprint.face)) fail(field + '.face', 'expected an X/Z normal');
    if (footprint.origin !== undefined && (!pair(footprint.origin) || !pair(footprint.face) || !footprint.face.some(Boolean))) {
      fail(field + '.origin', 'a facade frame requires an X/Z origin and a nonzero face normal');
    }
    if (footprint.placement !== undefined) {
      const { placement } = footprint;
      if (!record(placement) || Object.keys(placement).some(key => !['name', 'anchor', 'radius'].includes(key)) ||
        typeof placement.name !== 'string' || !placement.name || !pair(placement.anchor) || !positive(placement.radius)) {
        fail(field + '.placement', 'expected a name, X/Z anchor and positive radius');
      }
    }
    for (const key of ['g', 'r']) {
      if (footprint[key] !== undefined && !Number.isFinite(footprint[key])) fail(field + '.' + key, 'expected a finite elevation');
    }
  }
  if (!record(lines)) fail('lines', 'expected named polylines');
  for (const name of ['ponte', 'ucciardone']) {
    const line = lines[name];
    if (!Array.isArray(line) || line.length < 2 || !line.every(pair)) fail('lines.' + name, 'expected at least two X/Z pairs');
  }
  if (!Array.isArray(churches)) fail('churches', 'expected parametric church rows');
  for (const [index, row] of churches.entries()) {
    const field = 'churches.' + index;
    if (!Array.isArray(row) || row.length !== 6) fail(field, 'expected an ID, name, ring, front, height and seed');
    const [id, name, points, front, height, seed] = row;
    if (!osmID(id) || typeof name !== 'string' || !ring(points) || !positive(height) || !Number.isSafeInteger(seed)) {
      fail(field, 'invalid parametric church data');
    }
    if (!Array.isArray(front) || front.length !== 5 || !front.every(Number.isFinite) || front[4] <= 0) {
      fail(field + '.front', 'expected [x, z, nx, nz, positive length]');
    }
  }
}

import { isHexColor, isNonnegative, isPositive, isUnitInterval, validateFields } from '../engine/assets/validation.js';

export const PLAYER_VEHICLE_RIG = 'player-vehicle-rig';
export const PLAYER_VEHICLE_ASSEMBLY = 'player-vehicle-assembly';
export const APE_FRONT_ASSEMBLY_ID = 'player-rig-ape-front';
export const vehicleRigDefinitionId = vehicle => 'player-rig-' + vehicle;

const stockMaterials = new Set(('chrome gold alu glass tint plastic tyre white seat dark black floor lamp tail wood orange lemon leaf sticker')
  .split(' ').map(key => 'stock:' + key));
const paintMaterials = new Set(['body', 'trim', 'arch', 'cab', 'rear', 'roof', 'door', 'pillar'].map(key => 'paint:' + key));
const vector = (value, size) => Array.isArray(value) && value.length === size && value.every(Number.isFinite);
const segments = value => Number.isInteger(value) && value >= 1 && value <= 128;
const rect = value => vector(value, 4) && value[0] < value[1] && value[2] < value[3];
const dimensions = (values, size) => vector(values, size) && values.every(isPositive);

function validGeometry(recipe) {
  if (!Array.isArray(recipe)) return false;
  const [kind, ...args] = recipe;
  switch (kind) {
    case 'box': return dimensions(args, 3);
    case 'sphere': return args.length === 3 && isPositive(args[0]) && args.slice(1).every(segments);
    case 'torus': return args.length === 4 && dimensions(args.slice(0, 2), 2) && args.slice(2).every(segments);
    case 'prism': return args.length === 4 && rect(args[0]) && rect(args[2]) && Number.isFinite(args[1]) && Number.isFinite(args[3]) && args[1] !== args[3];
    case 'canopy': return args.length === 10 && dimensions(args.slice(0, 3), 3) && args.slice(3, 6).every(segments) && vector(args.slice(6), 4);
    case 'cylinder':
    case 'cylinder-x':
    case 'cylinder-z':
      return args.length >= 3 && args.length <= (kind === 'cylinder-z' ? 5 : 7) && isNonnegative(args[0]) &&
        isNonnegative(args[1]) && (args[0] || args[1]) && isPositive(args[2]) &&
        (args.length < 4 || segments(args[3])) && (args.length < 5 || typeof args[4] === 'boolean') && args.slice(5).every(Number.isFinite);
    default: return false;
  }
}

function validMaterial(value, vehicle, upgrade, shared) {
  if (typeof value === 'string') {
    if (upgrade) return value === 'upgrade';
    if (stockMaterials.has(value)) return true;
    if (shared) return value === 'paint:body';
    return paintMaterials.has(value) && (vehicle === 'calessino' ? value !== 'paint:trim' : /^paint:(body|trim)$/.test(value));
  }
  if (upgrade || !value || Object.keys(value).length !== 1) return false;
  if (shared && Array.isArray(value.paint)) {
    return value.paint.length >= 2 && value.paint[value.paint.length - 1] === 'body' &&
      new Set(value.paint).size === value.paint.length && value.paint.every(key => paintMaterials.has('paint:' + key));
  }
  return Array.isArray(value.color) && value.color.length >= 1 && value.color.length <= 3 &&
    isHexColor(value.color[0]) && value.color.slice(1).every(isUnitInterval);
}

const anchorFields = {
  spoil: ['y', 'z', 'w', 'h'], neon: ['x', 'y', 'z0', 'z1', 'bike'], glow: ['w', 'l', 'z'], roof: ['x', 'y', 'z', 'w'],
  rack: ['y', 'z', 'w', 'l'], flank: ['x', 'y', 'z', 'l', 'h'], top: ['y', 'z', 'w', 'l'], back: ['y', 'z', 'w', 'h'],
  front: ['y', 'z', 'w', 'h', 'tilt'], sub: ['x', 'y', 'z', 'w', 'h', 'd', 'inBed', 'onBox', 'inCabin'],
  tail: ['y', 'z', 'w'], bag: ['x', 'y', 'z', 'l', 'h'], screen: ['y', 'z', 'w'], hood: ['y', 'z', 'w', 'l'],
  banner: ['y', 'z', 'w', 'h'], cockpitEye: ['x', 'y', 'z'],
};
const anchorFlags = new Set(['bike', 'tilt', 'inBed', 'onBox', 'inCabin']);

function validateAnchors(anchors, fail) {
  validateFields(anchors, ['kind', 'steerMax', 'barK', 'tipMax', 'track', 'rearTrack', 'wheelR', 'len', 'seats', 'exh', 'tails',
    ...Object.keys(anchorFields)], 'anchors', fail);
  if (!['horse', 'lapa', 'bike', 'car'].includes(anchors.kind)) fail('anchors.kind', 'unsupported vehicle frame');
  for (const key of ['len', 'wheelR', 'steerMax']) if (!isPositive(anchors[key])) fail('anchors.' + key, 'expected a positive value');
  for (const key of ['tipMax', 'barK', 'track', 'rearTrack']) if (!isNonnegative(anchors[key])) fail('anchors.' + key, 'expected a nonnegative value');
  for (const key of ['exh', 'tails']) if (!Array.isArray(anchors[key]) || !anchors[key].every(value => vector(value, 3))) {
    fail('anchors.' + key, 'expected an array of local points');
  }
  if (!Array.isArray(anchors.seats) || !anchors.seats.length) fail('anchors.seats', 'expected at least one seat');
  for (const seat of anchors.seats) {
    validateFields(seat, ['x', 'y', 'z'], 'anchors.seats', fail);
    if (![seat.x, seat.y, seat.z].every(Number.isFinite)) fail('anchors.seats', 'expected local seat coordinates');
  }
  for (const [key, fields] of Object.entries(anchorFields)) {
    const anchor = anchors[key];
    if (anchor == null && key !== 'glow') continue;
    const field = 'anchors.' + key;
    validateFields(anchor, fields, field, fail);
    for (const name of fields) {
      if (anchorFlags.has(name)) {
        if (anchor[name] !== undefined && typeof anchor[name] !== 'boolean') fail(field + '.' + name, 'expected a boolean');
      } else if (key === 'roof' && (name === 'x' || name === 'w') && anchor[name] === undefined) {
        if (!Number.isFinite(anchor.x) && !isPositive(anchor.w)) fail(field, 'expected x or width');
      } else if ((['w', 'h', 'l', 'd'].includes(name) ? !isPositive(anchor[name]) : !Number.isFinite(anchor[name]))) {
        fail(field + '.' + name, 'invalid anchor coordinate or dimension');
      }
    }
  }
}

function validatePieces(pieces, vehicle, fail, { upgrade = false, shared = false, dependencies = [] } = {}) {
  const source = upgrade ? 'chrome' : 'components';
  if (!Array.isArray(pieces) || !pieces.length) fail(source, 'expected ordered components');
  const mounts = new Set(['tilt', 'bar']), wheelModels = new Set();
  let wheelCount = 0;
  const addWheel = () => {
    mounts.add('w' + wheelCount);
    mounts.add('w' + wheelCount + 's');
    mounts.add('w' + wheelCount + 'x');
    wheelCount++;
  };
  for (const [index, piece] of pieces.entries()) {
    const field = source + '.' + index;
    if (!piece || typeof piece.kind !== 'string') fail(field, 'expected a component kind');
    if (!upgrade && !shared && piece.kind === 'assembly') {
      validateFields(piece, ['kind', 'ref', 'tailZ'], field, fail);
      if (piece.ref !== APE_FRONT_ASSEMBLY_ID || !dependencies.includes(piece.ref) ||
          !Number.isFinite(piece.tailZ) || wheelCount !== 0) fail(field, 'expected a declared front assembly before wheels');
      for (let i = 0; i < 3; i++) { wheelModels.add(wheelCount); addWheel(); }
    } else if (!upgrade && piece.kind === 'wheel') {
      validateFields(piece, ['kind', 'position', 'radius', 'width', 'steers'], field, fail);
      if (!vector(piece.position, 3) || ![piece.radius, piece.width].every(isPositive) || typeof piece.steers !== 'boolean') {
        fail(field, 'invalid wheel mount');
      }
      addWheel();
    } else if (!upgrade && piece.kind === 'wheel-model') {
      validateFields(piece, ['kind', 'mount', 'style'], field, fail);
      if (!Number.isInteger(piece.mount) || piece.mount < 0 || piece.mount >= wheelCount || wheelModels.has(piece.mount) ||
          !['lapa', 'bike', 'car', 'cart'].includes(piece.style)) fail(field, 'invalid or repeated wheel model');
      wheelModels.add(piece.mount);
    } else if (!upgrade && piece.kind === 'joint') {
      validateFields(piece, ['kind', 'name', 'origin', 'motion'], field, fail);
      const joint = 'a:' + piece.name;
      if (!/^[a-z][a-z-]*$/.test(piece.name) || mounts.has(joint) || !vector(piece.origin, 3)) fail(field, 'invalid joint origin or name');
      validateFields(piece.motion, ['axis', 'amp', 'phase', 'bias', 'freq', 'bob', 'steerY', 'idle'], field + '.motion', fail);
      for (const [key, value] of Object.entries(piece.motion)) {
        if (key === 'axis' ? !['x', 'y', 'z'].includes(value) : !Number.isFinite(value)) fail(field + '.motion.' + key, 'invalid motion parameter');
      }
      mounts.add(joint);
    } else {
      const shape = piece.kind === 'mesh';
      validateFields(piece, ['kind', 'mount', 'material', 'stripStage', 'frame', ...(shape ?
        ['geometry', 'rotateGeometryY', 'transform', ...(shared ? ['tailOffset'] : [])] : ['points'])], field, fail);
      if (!mounts.has(piece.mount) || (upgrade && piece.mount !== 'tilt')) fail(field + '.mount', 'unknown or unavailable mount');
      if (piece.stripStage !== undefined && ![0, 1].includes(piece.stripStage)) fail(field + '.stripStage', 'expected 0 or 1');
      if (piece.frame !== undefined && !vector(piece.frame, 6)) fail(field + '.frame', 'expected a local position and rotation');
      const materials = Array.isArray(piece.material) ? piece.material : [piece.material];
      if ((Array.isArray(piece.material) && (!shape || piece.geometry?.[0] !== 'box' || materials.length !== 6)) ||
          !materials.every(value => validMaterial(value, vehicle, upgrade, shared))) fail(field + '.material', 'unknown or incompatible material');
      if (shape) {
        if (!validGeometry(piece.geometry)) fail(field + '.geometry', 'invalid vehicle primitive');
        if (piece.transform !== undefined && (!Array.isArray(piece.transform) || piece.transform.length > 9 ||
            !piece.transform.every(Number.isFinite))) fail(field + '.transform', 'invalid component transform');
        if (piece.rotateGeometryY !== undefined && !Number.isFinite(piece.rotateGeometryY)) fail(field + '.rotateGeometryY', 'expected a finite angle');
        if (piece.tailOffset !== undefined && (!Number.isFinite(piece.tailOffset) || !(piece.transform?.length >= 3))) {
          fail(field + '.tailOffset', 'expected the rear anchor offset and a local transform');
        }
      } else {
        if (!['limb', 'tube'].includes(piece.kind) || !Array.isArray(piece.points)) fail(field + '.points', 'expected a span profile');
        const [start, end, size, detail, endRadius] = piece.points;
        if (piece.points.length > (piece.kind === 'tube' ? 5 : 4) ||
            !vector(start, 3) || !vector(end, 3) || !isPositive(size) ||
            (detail !== undefined && !(piece.kind === 'tube' ? segments(detail) : isPositive(detail))) ||
            (endRadius !== undefined && !isPositive(endRadius))) fail(field + '.points', 'invalid span profile');
      }
    }
  }
  if (!upgrade && (!wheelCount || wheelModels.size !== wheelCount || (shared && wheelCount !== 3))) fail(source, 'each wheel needs a model');
}

export function validatePlayerVehicleAssembly(definition, fail) {
  validateFields(definition, ['id', 'category', 'schemaVersion', 'generator', 'components'], 'definition', fail);
  if (definition.id !== APE_FRONT_ASSEMBLY_ID || definition.generator !== PLAYER_VEHICLE_ASSEMBLY) fail('id', 'unsupported shared vehicle assembly');
  validatePieces(definition.components, 'calessino', fail, { shared: true });
}

export function validatePlayerVehicleRig(definition, fail) {
  validateFields(definition, ['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'vehicle', 'scale', 'mounts',
    'anchors', 'components', 'chrome'], 'definition', fail);
  const { id, generator, vehicle, scale, mounts } = definition;
  if (generator !== PLAYER_VEHICLE_RIG || typeof vehicle !== 'string' || !/^[a-z][a-z0-9-]*$/.test(vehicle) ||
      id !== vehicleRigDefinitionId(vehicle)) fail('vehicle', 'expected matching player rig and vehicle IDs');
  if (!isPositive(scale)) fail('scale', 'expected a positive scale');
  if (definition.dependencies !== undefined && !Array.isArray(definition.dependencies)) fail('dependencies', 'expected shared assembly IDs');
  validateFields(mounts, ['tiltPivot', 'barPos', 'wheelsIn', 'leanMode', 'len'], 'mounts', fail);
  if (!vector(mounts.tiltPivot, 3) || !vector(mounts.barPos, 3) || (mounts.wheelsIn !== undefined && !['lean', 'tilt'].includes(mounts.wheelsIn)) ||
      (mounts.leanMode !== undefined && !['tip', 'bank'].includes(mounts.leanMode)) ||
      (mounts.len !== undefined && !isPositive(mounts.len))) fail('mounts', 'invalid chassis mounts');
  validateAnchors(definition.anchors, fail);
  validatePieces(definition.components, vehicle, fail, { dependencies: definition.dependencies });
  if (definition.chrome !== undefined) validatePieces(definition.chrome, vehicle, fail, { upgrade: true });
}

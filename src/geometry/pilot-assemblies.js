import {
  GEOMETRIC_STANDARD,
  buildExtrudedProfile,
  buildLatheProfile,
  buildChamferedBox,
  mergeIndexedGeometries,
} from './parametric-geometry.js';
import { createSocket, solveSocketConstraint, transformSocket, verifySocketAlignment } from './sockets.js';
import { createColliderShape, transformColliderShape } from '../physics/collision-foundation.js';
import {
  createWallWithOpenings,
  createWindowUnit,
  createDoorUnit,
  createBalconyAssembly,
} from '../architecture/construction-foundation.js';
import {
  defineChassisReference,
  createCabinDoorAssembly,
  buildVehicleCompoundCollider,
} from '../vehicles/vehicle-construction.js';
import { compileEntityDefinition } from '../engine/assets/entity-schema.js';
import { resolveSurfaceMaterial } from '../texture-engine.js';
import { localMatrix } from './model-transform.js';

function shiftGeometry(geo, dx, dy, dz) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.array[i * 3] += dx;
    pos.array[i * 3 + 1] += dy;
    pos.array[i * 3 + 2] += dz;
  }
  pos.needsUpdate = true;
  return geo;
}

function applyMatrixToGeometry(geo, matrix) {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.array[i * 3], y = pos.array[i * 3 + 1], z = pos.array[i * 3 + 2];
    pos.array[i * 3] = matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12];
    pos.array[i * 3 + 1] = matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13];
    pos.array[i * 3 + 2] = matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14];
    if (norm) {
      const nx = norm.array[i * 3], ny = norm.array[i * 3 + 1], nz = norm.array[i * 3 + 2];
      const tx = matrix[0] * nx + matrix[4] * ny + matrix[8] * nz;
      const ty = matrix[1] * nx + matrix[5] * ny + matrix[9] * nz;
      const tz = matrix[2] * nx + matrix[6] * ny + matrix[10] * nz;
      const l = Math.hypot(tx, ty, tz) || 1;
      norm.array[i * 3] = tx / l;
      norm.array[i * 3 + 1] = ty / l;
      norm.array[i * 3 + 2] = tz / l;
    }
  }
  pos.needsUpdate = true;
  if (norm) norm.needsUpdate = true;
  return geo;
}

/**
 * Pilot 1: Palermo cast-iron street bollard (replaces open 5-sided prism + circle hack).
 */
export function buildPilotBollard(THREE, params = {}) {
  const height = params.height ?? 0.84;
  const baseR = params.baseRadius ?? 0.115;
  const shaftR = params.shaftRadius ?? 0.082;
  const crownR = params.crownRadius ?? 0.068;
  const segments = params.segments ?? 16;

  // Closed lathe profile from r=0 bottom center to r=0 crown apex (guarantees closed solid with 0 openings)
  const profile = [
    [0, 0],
    [baseR, 0],
    [baseR, 0.06],
    [shaftR, 0.11],
    [shaftR * 0.96, height - 0.14],
    [baseR * 0.86, height - 0.12],
    [baseR * 0.86, height - 0.085],
    [crownR, height - 0.075],
    [crownR * 0.55, height - 0.02],
    [0, height],
  ];
  const geometry = buildLatheProfile(THREE, profile, {
    segments,
    color: params.color ?? '#4a4e54',
    materialIndex: 0,
  });

  const collider = createColliderShape('cylinder', {
    center: [0, height * 0.5, 0],
    radius: baseR,
    height,
    axis: 'y',
    surface: 'metal',
    layer: 'prop',
  });

  const groundSocket = createSocket({
    name: 'groundMount',
    position: [0, 0, 0],
    normal: [0, -1, 0],
    up: [0, 0, 1],
    role: 'base',
  });

  const entity = compileEntityDefinition({
    id: 'pilot-bollard',
    kind: 'prop',
    family: 'street-furniture',
    surface: 'metal',
    geometry: { source: 'parametric-lathe', height, baseR },
    collision: { mode: 'solid', layer: 'prop', shapes: [collider] },
  });

  return {
    id: 'pilot-bollard',
    geometry,
    collider,
    sockets: { groundMount: groundSocket },
    socketPairs: [],
    surface: resolveSurfaceMaterial('metal').descriptor,
    entity,
    allowDisconnected: false,
  };
}

/**
 * Pilot 2: Palermo AMAT bus stop shelter & timetable sign (replaces open 2D 'face' + unaligned circles).
 */
export function buildPilotBusStop(THREE, params = {}) {
  const width = params.width ?? 2.8;
  const depth = params.depth ?? 1.05;
  const height = params.height ?? 2.42;
  const frameColor = params.frameColor ?? '#4d545c';
  const signColor = params.signColor ?? '#1f5aa8';
  const benchColor = params.benchColor ?? '#7d5b3a';
  const glassColor = params.glassColor ?? '#8fb4c2';

  const parts = [];
  // Two vertical rear uprights
  for (const px of [-width * 0.46, width * 0.46]) {
    const post = buildChamferedBox(THREE, { width: 0.09, height: height - 0.08, depth: 0.09, bevel: 0.008, color: frameColor, materialIndex: 0 });
    shiftGeometry(post, px, (height - 0.08) * 0.5, -depth * 0.42);
    parts.push(post);
  }
  // Extruded curved cantilevered shelter roof
  const roof = buildChamferedBox(THREE, { width, height: 0.09, depth: depth + 0.16, bevel: 0.015, color: frameColor, materialIndex: 0 });
  shiftGeometry(roof, 0, height - 0.045, 0.04);
  parts.push(roof);

  // Back laminated glazing screen (closed solid, glass surface)
  const backGlass = buildChamferedBox(THREE, { width: width - 0.22, height: 1.78, depth: 0.025, bevel: 0.003, color: glassColor, materialIndex: 1 });
  shiftGeometry(backGlass, 0, 1.32, -depth * 0.42);
  parts.push(backGlass);

  // Wooden bench seat
  const bench = buildChamferedBox(THREE, { width: width * 0.56, height: 0.06, depth: 0.36, bevel: 0.008, color: benchColor, materialIndex: 2 });
  shiftGeometry(bench, -0.15, 0.45, -depth * 0.16);
  parts.push(bench);

  // Side AMAT pole + 3D extruded sign box (zero open faces!)
  const signPole = buildChamferedBox(THREE, { width: 0.065, height: 2.68, depth: 0.065, bevel: 0.006, color: '#787e85', materialIndex: 0 });
  shiftGeometry(signPole, width * 0.58, 1.34, 0);
  parts.push(signPole);

  const signBoard = buildChamferedBox(THREE, { width: 0.52, height: 0.52, depth: 0.045, bevel: 0.006, color: signColor, materialIndex: 3 });
  shiftGeometry(signBoard, width * 0.58, 2.38, 0);
  parts.push(signBoard);

  const geometry = mergeIndexedGeometries(THREE, parts);

  const collider = createColliderShape('compound', {
    shapes: [
      createColliderShape('box', {
        center: [0, height * 0.5, -depth * 0.42],
        halfExtents: [width * 0.5, height * 0.5, 0.08],
        surface: 'glass',
        layer: 'prop',
      }),
      createColliderShape('box', {
        center: [0, height - 0.045, 0.04],
        halfExtents: [width * 0.5, 0.05, (depth + 0.16) * 0.5],
        surface: 'metal',
        layer: 'prop',
      }),
      createColliderShape('box', {
        center: [-0.15, 0.45, -depth * 0.16],
        halfExtents: [width * 0.28, 0.04, 0.18],
        surface: 'wood',
        layer: 'prop',
      }),
      createColliderShape('cylinder', {
        center: [width * 0.58, 1.34, 0],
        radius: 0.06,
        height: 2.68,
        axis: 'y',
        surface: 'metal',
        layer: 'prop',
      }),
    ],
    surface: 'metal',
    layer: 'prop',
  });

  const entity = compileEntityDefinition({
    id: 'pilot-busstop',
    kind: 'prop',
    family: 'transit-furniture',
    surface: 'metal',
    interaction: { kind: 'transit-info', promptIt: 'Orari AMAT Palermo', radiusM: 2.2 },
    collision: { mode: 'solid', layer: 'prop', shapes: collider.shapes },
  });

  return {
    id: 'pilot-busstop',
    geometry,
    collider,
    sockets: {
      groundMount: createSocket({ name: 'groundMount', position: [0, 0, 0], normal: [0, -1, 0], up: [0, 0, 1] }),
      signMount: createSocket({ name: 'signMount', position: [width * 0.58, 2.38, 0], normal: [0, 0, 1], up: [0, 1, 0] }),
    },
    socketPairs: [],
    entity,
    allowDisconnected: true,
  };
}

/**
 * Pilot 3: Palermo architectural bay with door, window, and cantilevered balcony.
 */
export function buildPilotFacadeBay(THREE, params = {}) {
  const bayWidth = params.width ?? 3.8;
  const bayHeight = params.height ?? 3.6;
  const wallThickness = params.wallThickness ?? 0.34;
  const colliderMode = params.colliderMode ?? 'accessible';

  const doorSpec = { id: 'door-0', kind: 'door', x: 0.45, y: 0.0, width: 1.05, height: 2.25 };
  const winSpec = { id: 'window-0', kind: 'window', x: 2.05, y: 0.95, width: 1.15, height: 1.55 };

  // Accessible doorway at y=0 plus window opening above: test single door OR window+door wall
  const wall = createWallWithOpenings(THREE, {
    width: bayWidth,
    height: bayHeight,
    thickness: wallThickness,
    openings: params.singleDoorOnly ? [doorSpec] : [winSpec],
    colliderMode,
    surface: 'concrete',
  });

  const targetApertureId = params.singleDoorOnly ? 'door-0' : 'window-0';
  const insertUnit = params.singleDoorOnly
    ? createDoorUnit(THREE, { width: doorSpec.width, height: doorSpec.height, openAngleRad: params.doorOpenRad ?? 0.55 })
    : createWindowUnit(THREE, { width: winSpec.width, height: winSpec.height });

  const wallSocket = wall.sockets[targetApertureId];
  const childMatrix = solveSocketConstraint(wallSocket, insertUnit.sockets.mount, {
    mode: 'aligned',
    flipNormal: true,
  });
  const mountedSocket = transformSocket(insertUnit.sockets.mount, childMatrix);
  const alignment = verifySocketAlignment(wallSocket, mountedSocket, {
    positionToleranceM: GEOMETRIC_STANDARD.assemblyToleranceM,
    requireOppositeNormals: true,
  });

  const insertGeoMoved = applyMatrixToGeometry(insertUnit.geometry.clone(), childMatrix);
  const parts = [wall.geometry, insertGeoMoved];
  const colliderShapes = [
    ...(wall.collider.type === 'compound' ? wall.collider.shapes : [wall.collider]),
  ];

  if (!params.singleDoorOnly) {
    const balcony = createBalconyAssembly(THREE, { width: 1.85, depth: 0.95 });
    const balconyMountParent = createSocket({
      name: 'balcony-anchor',
      position: [winSpec.x + winSpec.width * 0.5, winSpec.y - 0.12, wallThickness * 0.5],
      normal: [0, 0, 1],
      up: [0, 1, 0],
    });
    const balMatrix = solveSocketConstraint(balconyMountParent, balcony.sockets.wallMount, {
      mode: 'aligned',
      flipNormal: true,
    });
    parts.push(applyMatrixToGeometry(balcony.geometry.clone(), balMatrix));
    for (const s of balcony.collider.shapes) {
      colliderShapes.push(transformColliderShape(s, balMatrix));
    }
  }

  const geometry = mergeIndexedGeometries(THREE, parts);
  return {
    id: 'pilot-palermo-bay',
    geometry,
    collider: createColliderShape('compound', {
      shapes: colliderShapes,
      surface: 'concrete',
      layer: 'building',
      mode: colliderMode,
    }),
    socketPairs: [
      {
        name: targetApertureId,
        a: wallSocket,
        b: mountedSocket,
        requireOppositeNormals: true,
      },
    ],
    alignment,
    allowDisconnected: true,
  };
}

/**
 * Pilot 4: Parametric car cabin aperture & hinged framed door assembly (<= 1 mm socket fit).
 */
export function buildPilotCarCabinDoor(THREE, params = {}) {
  const chassisRef = defineChassisReference(params.chassis);
  const door = createCabinDoorAssembly(THREE, {
    openAngleRad: params.openAngleRad ?? 0.45,
  });
  const compoundCollider = buildVehicleCompoundCollider(chassisRef);
  return {
    id: 'pilot-car-cabin-door',
    geometry: door.geometry,
    collider: door.collider,
    vehicleCollider: compoundCollider,
    chassisRef,
    movingController: door.movingController,
    socketPairs: [
      {
        name: 'door-window-fit',
        a: door.sockets.frameApertureSocket,
        b: door.sockets.glassSocket,
        requireOppositeNormals: true,
      },
    ],
    socketCheck: door.socketCheck,
    allowDisconnected: true,
  };
}

/**
 * Pilot 5: Rotated extruded concrete Jersey barrier (rotation-invariant OBB collider & swept collision).
 */
export function buildPilotRotatedBarrier(THREE, params = {}) {
  const length = params.length ?? 2.4;
  const height = params.height ?? 0.82;
  const baseWidth = params.baseWidth ?? 0.56;
  const topWidth = params.topWidth ?? 0.18;
  const yawRad = params.yawRad ?? (Math.PI / 4);

  const profile = [
    [-baseWidth * 0.5, 0],
    [baseWidth * 0.5, 0],
    [baseWidth * 0.5, 0.14],
    [topWidth * 0.65, 0.34],
    [topWidth * 0.5, height],
    [-topWidth * 0.5, height],
    [-topWidth * 0.65, 0.34],
    [-baseWidth * 0.5, 0.14],
  ];

  const baseGeo = buildExtrudedProfile(THREE, profile, {
    depth: length,
    centerZ: true,
    color: params.color ?? '#c5c2b8',
    surface: 'concrete',
  });

  const matrix = localMatrix({
    position: params.position || [0, 0, 0],
    rotation: [0, yawRad, 0],
  });
  const geometry = applyMatrixToGeometry(baseGeo, matrix);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const localBox = createColliderShape('box', {
    center: [0, height * 0.5, 0],
    halfExtents: [baseWidth * 0.5, height * 0.5, length * 0.5],
    surface: 'concrete',
    layer: 'prop',
  });
  const collider = transformColliderShape(localBox, matrix);

  return {
    id: 'pilot-rotated-barrier',
    geometry,
    collider,
    yawRad,
    sockets: {
      endFront: createSocket({
        name: 'endFront',
        position: [Math.sin(yawRad) * (length * 0.5), height * 0.5, Math.cos(yawRad) * (length * 0.5)],
        normal: [Math.sin(yawRad), 0, Math.cos(yawRad)],
        up: [0, 1, 0],
      }),
    },
    socketPairs: [],
    surface: resolveSurfaceMaterial('concrete').descriptor,
    allowDisconnected: false,
  };
}

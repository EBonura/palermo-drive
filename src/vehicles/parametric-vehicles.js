import * as THREE from 'three';
import { bakeTrafficGeometry } from './traffic-geometry.js';
import {
  defineChassisReference,
  buildClosedGasketGeometry,
  buildDoorUpperFrameGeometry,
  buildMiteredPillarGeometry,
  buildCabinInteriorAndEngineBayGeometry,
  buildSculptedLowerBodyGeometry,
  buildWheelWellLinersGeometry,
  buildVehicleCockpitEnvelope,
  buildVehicleCompoundCollider,
  buildWrapBumperGeometry,
  buildAerodynamicMirrorGeometry,
} from './vehicle-construction.js';
import { TRAFFIC_PANEL_SLOTS } from './appearance-engine.js';
import { SURF, VSURF, OCCUPANTS } from './surface.js';
import { addCabin } from './cabin.js';
import { createMaterialRegistry, deepFreeze, resolveSurfaceMaterial } from '../render/texture-engine.js';
import { createMovingPartsController } from './moving-parts.js';
import { buildPeriodBody } from './period-cars.js';
import rawVehicleData from '../../assets/vehicles/vehicle-families.json' with { type: 'json' };

export const VEHICLE_FAMILIES = deepFreeze(rawVehicleData.families);
export const RIM_PROFILES = deepFreeze(rawVehicleData.rimProfiles);

const DEFAULT_WHEEL_REGISTRY = createMaterialRegistry({ maxEntries: 96 });

const TIRE_CONTOURS = deepFreeze(rawVehicleData.tireContours);

export function listVehicleFamilies() {
  return Object.keys(VEHICLE_FAMILIES);
}

export function listRimProfiles() {
  return Object.keys(RIM_PROFILES);
}

export function getVehicleFamily(id) {
  if (typeof id !== 'string') return null;
  if (!Object.prototype.hasOwnProperty.call(VEHICLE_FAMILIES, id)) return null;
  return VEHICLE_FAMILIES[id];
}

export function getRimProfile(id) {
  if (typeof id !== 'string') return null;
  if (!Object.prototype.hasOwnProperty.call(RIM_PROFILES, id)) return null;
  return RIM_PROFILES[id];
}

function normalizeColorHex(color, fallback = '#cccccc') {
  if (typeof color === 'number' && Number.isFinite(color)) {
    return `#${(color & 0xffffff).toString(16).padStart(6, '0')}`;
  }
  if (typeof color === 'string' && color.trim().length > 0) {
    return color.trim().toLowerCase();
  }
  return fallback;
}

function acquireMaterial(registry, acquiredKeys, key, factory) {
  const mat = registry.acquire(key, factory);
  acquiredKeys.push(key);
  return mat;
}

function createSurfaceMaterial(family, colorHex, overrides = {}) {
  return resolveSurfaceMaterial(
    { family, color: colorHex, ignoreVertexColors: true, ...overrides },
    { THREE },
  ).material;
}

function createPaneGeometry(corners) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([
    ...corners[0], ...corners[1], ...corners[2],
    ...corners[0], ...corners[2], ...corners[3],
  ], 3));
  geo.computeVertexNormals();
  return geo;
}

function createPaneFrameGeometry(corners, thickness = 0.018) {
  return buildClosedGasketGeometry(THREE, corners, {
    rimWidthM: thickness,
    depthM: 0.012,
  });
}

function addGlazing(parent, name, corners, glassMaterial, gasketMaterial) {
  const pane = new THREE.Mesh(createPaneGeometry(corners), glassMaterial);
  pane.name = name;
  parent.add(pane);
  const gasket = new THREE.Mesh(createPaneFrameGeometry(corners), gasketMaterial);
  gasket.name = name + 'Gasket';
  parent.add(gasket);
  return pane;
}

function roundProfilePair(a, b, radius) {
  const core = 1 - radius;
  const da = Math.max(0, Math.abs(a) - core);
  const db = Math.max(0, Math.abs(b) - core);
  const distance = Math.hypot(da, db);
  if (distance === 0) return [a, b];
  return [
    Math.sign(a) * (core + radius * da / distance),
    Math.sign(b) * (core + radius * db / distance),
  ];
}

function createEmissiveMaterial(colorHex, emissiveHex, intensity = 0.85) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    emissive: new THREE.Color(emissiveHex),
    emissiveIntensity: intensity,
    roughness: 0.2,
    metalness: 0.1,
  });
}

/**
 * Builds a contoured 3D tire using LatheGeometry revolved around X-axis
 * with rounded shoulders, curved sidewalls, and inner bead lip.
 */
function buildTireGeometry(radius, width, tireProfileName, radialSegments = 24) {
  const contour = TIRE_CONTOURS[tireProfileName] || TIRE_CONTOURS.standard;
  const treadCount = Math.max(0, Math.floor(contour.treadCount || 0));
  const halfW = width * 0.5;
  const innerR = radius * contour.beadRatio;
  const sidewallH = radius - innerR;
  const shoulderR = radius - sidewallH * contour.shoulderRound;
  const midSideR = innerR + sidewallH * 0.52;
  const bulgeW = halfW * (1 + contour.bulge);
  const treadHalfW = halfW * contour.treadRatio;
  const beadW = halfW * 0.84;

  // LatheGeometry revolves (x = radial, y = axial) around Y; rotated to X afterwards.
  const points = [
    new THREE.Vector2(innerR, -beadW),
    new THREE.Vector2(innerR + sidewallH * 0.14, -halfW * 0.96),
    new THREE.Vector2(midSideR, -bulgeW),
    new THREE.Vector2(shoulderR, -halfW * 0.94),
    new THREE.Vector2(radius * 0.992, -treadHalfW),
    new THREE.Vector2(radius, 0),
    new THREE.Vector2(radius * 0.992, treadHalfW),
    new THREE.Vector2(shoulderR, halfW * 0.94),
    new THREE.Vector2(midSideR, bulgeW),
    new THREE.Vector2(innerR + sidewallH * 0.14, halfW * 0.96),
    new THREE.Vector2(innerR, beadW),
  ];

  const geo = new THREE.LatheGeometry(points, Math.max(12, radialSegments, treadCount * 2));
  geo.rotateZ(Math.PI / 2);
  if (treadCount && contour.treadDepth > 0) {
    const position = geo.attributes.position;
    const halfGroove = (contour.grooveWidth || 0.18) * 0.5;
    for (let i = 0; i < position.count; i++) {
      const axial = position.getX(i);
      const outerRadius = Math.hypot(position.getY(i), position.getZ(i));
      if (Math.abs(axial) > 1e-6 || outerRadius < radius * 0.999) continue;
      const angle = (Math.atan2(position.getY(i), position.getZ(i)) + Math.PI * 2) % (Math.PI * 2);
      const phase = angle / (Math.PI * 2) * treadCount;
      const distance = Math.abs(phase - Math.round(phase));
      if (distance >= halfGroove) continue;
      const groove = 1 - distance / halfGroove;
      const scale = 1 - contour.treadDepth * groove;
      position.setY(i, position.getY(i) * scale);
      position.setZ(i, position.getZ(i) * scale);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a recessed 3D rim barrel with outer lip and stepped inner dish.
 */
function buildRimBarrelGeometry(rimRadius, width, rimDepth, side = 1, radialSegments = 20) {
  const halfW = width * 0.44;
  const lipR = rimRadius * 1.03;
  const barrelR = rimRadius * 0.88;
  const dishShift = side === 0 ? 0 : side * halfW * rimDepth * 0.65;
  const points = [
    new THREE.Vector2(barrelR * 0.96, -halfW),
    new THREE.Vector2(lipR, -halfW),
    new THREE.Vector2(lipR, -halfW * 0.84),
    new THREE.Vector2(barrelR, -halfW * 0.72),
    new THREE.Vector2(barrelR * 0.92, dishShift),
    new THREE.Vector2(barrelR, halfW * 0.72),
    new THREE.Vector2(lipR, halfW * 0.84),
    new THREE.Vector2(lipR, halfW),
    new THREE.Vector2(barrelR * 0.96, halfW),
  ];
  const geo = new THREE.LatheGeometry(points, Math.max(12, radialSegments));
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a tapered/chamfered low-poly box for automotive body panels.
 */
function createSculptedBox(width, height, length, {
  segX = 2,
  segY = 2,
  segZ = 3,
  topScaleX = 1,
  topScaleZ = 1,
  frontDropY = 0,
  rearDropY = 0,
  frontTaperX = 0,
  rearTaperX = 0,
  crownY = 0,
  windshieldLean = 0,
  edgeRound = 0.1,
} = {}) {
  const geo = new THREE.BoxGeometry(width, height, length, segX, segY, segZ);
  const pos = geo.attributes.position;
  const halfW = width * 0.5 || 1;
  const halfH = height * 0.5 || 1;
  const halfL = length * 0.5 || 1;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / halfW; // -1..1
    const ny = (y + halfH) / height; // 0..1 bottom..top
    const nz = z / halfL; // -1..1 rear..front

    // Top width & length taper
    const scaleX = 1 + (topScaleX - 1) * ny;
    const scaleZ = 1 + (topScaleZ - 1) * ny;
    x *= scaleX;
    z *= scaleZ;

    // Front / rear planform taper
    if (nz > 0 && frontTaperX > 0) {
      x *= 1 - frontTaperX * nz * nz;
    }
    if (nz < 0 && rearTaperX > 0) {
      x *= 1 - rearTaperX * nz * nz;
    }

    // Windshield lean shifts top-front vertices backward
    if (windshieldLean !== 0 && nz > 0 && ny > 0.05) {
      z -= windshieldLean * ny * nz;
    }

    // Front / rear hood/tail drop
    if (nz > 0 && frontDropY !== 0 && ny > 0.1) {
      y -= frontDropY * nz * ny;
    }
    if (nz < 0 && rearDropY !== 0 && ny > 0.1) {
      y -= rearDropY * (-nz) * ny;
    }

    // Subtle transverse roof/hood crown
    if (crownY !== 0 && ny > 0.5) {
      y += crownY * (1 - nx * nx) * ny;
    }

    if (edgeRound > 0) {
      [x, y] = roundProfilePair(x / halfW, y / halfH, edgeRound)
        .map((value, index) => value * (index === 0 ? halfW : halfH));
      [x, z] = roundProfilePair(x / halfW, z / halfL, edgeRound * 0.65)
        .map((value, index) => value * (index === 0 ? halfW : halfL));
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a semicircular wheel arch flare around a wheel well.
 */
function createWheelArchFlare(archRadius, flareWidth, thickness = 0.045) {
  const outerR = archRadius + thickness;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, 0, Math.PI, false);
  shape.absarc(0, 0, archRadius, Math.PI, 0, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: flareWidth,
    bevelEnabled: false,
    curveSegments: 12,
  });
  geo.translate(0, 0, -flareWidth * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a parametric 3D wheel (contoured tire, recessed rim barrel, spokes/hubcap,
 * center hub, and optional brake disc + stationary caliper mount).
 */
export function buildParametricWheel(rimProfileId = 'steel-standard', radius = 0.32, width = 0.19, options = {}) {
  const profile = getRimProfile(rimProfileId);
  if (!profile) {
    throw new RangeError(`Unknown rim profile: ${rimProfileId}`);
  }
  const safeRadius = Math.max(0.05, Number(radius) || 0.32);
  const safeWidth = Math.max(0.02, Number(width) || 0.19);
  const side = options.side === -1 ? -1 : options.side === 0 ? 0 : 1;
  const radialSegments = Math.max(12, Math.floor(Number(options.radialSegments) || 24));
  const includeBrake = options.includeBrake !== undefined ? Boolean(options.includeBrake) : Boolean(profile.hasBrakeDisc);

  const registry = options.registry || DEFAULT_WHEEL_REGISTRY;
  const acquiredKeys = [];

  const tireColorHex = normalizeColorHex(options.tireColor, '#1e2024');
  const rimColorHex = normalizeColorHex(options.rimColor, profile.color);
  const caliperColorHex = normalizeColorHex(options.caliperColor, '#b8252a');

  const tireMat = acquireMaterial(registry, acquiredKeys, `wheel:tire:${tireColorHex}`, () =>
    createSurfaceMaterial('rubber', tireColorHex, { roughness: 0.88, metalness: 0.04 }));
  const rimMat = acquireMaterial(registry, acquiredKeys, `wheel:rim:${profile.style}:${rimColorHex}`, () =>
    createSurfaceMaterial('metal', rimColorHex, {
      roughness: profile.style === 'steel' || profile.style === 'scooter' ? 0.55 : 0.28,
      metalness: profile.style === 'scooter' ? 0.2 : 0.78,
    }));
  const darkMetalMat = acquireMaterial(registry, acquiredKeys, 'wheel:dark-metal', () =>
    createSurfaceMaterial('metal', '#2a2e34', { roughness: 0.5, metalness: 0.65 }));
  const hubCapMat = acquireMaterial(registry, acquiredKeys, 'wheel:hub-cap', () =>
    createSurfaceMaterial('metal', '#1c2026', { roughness: 0.35, metalness: 0.55 }));

  const contour = TIRE_CONTOURS[profile.tireProfile] || TIRE_CONTOURS.standard;
  const rimRadius = safeRadius * contour.beadRatio;
  const hubRadius = Math.min(rimRadius * 0.78, safeRadius * profile.hubRadius);
  const faceX = side === 0 ? 0 : side * safeWidth * (0.38 - profile.rimDepth * 0.35);

  const root = new THREE.Group();
  root.name = `wheel_${profile.id}`;

  const spinGroup = new THREE.Group();
  spinGroup.name = 'wheelSpin';
  root.add(spinGroup);

  // 1. 3D Contoured Tire
  const tireMesh = new THREE.Mesh(
    buildTireGeometry(safeRadius, safeWidth, profile.tireProfile, radialSegments),
    tireMat,
  );
  tireMesh.name = 'tire';
  spinGroup.add(tireMesh);

  // 2. Recessed Rim Barrel
  const barrelMesh = new THREE.Mesh(
    buildRimBarrelGeometry(rimRadius, safeWidth, profile.rimDepth, side, Math.max(12, radialSegments - 4)),
    rimMat,
  );
  barrelMesh.name = 'rimBarrel';
  spinGroup.add(barrelMesh);

  // 3. Center Hub
  const hubGeo = new THREE.CylinderGeometry(hubRadius, hubRadius * 1.05, safeWidth * 0.36, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const hubMesh = new THREE.Mesh(hubGeo, rimMat);
  hubMesh.name = 'centerHub';
  hubMesh.position.x = faceX * 0.75;
  spinGroup.add(hubMesh);

  const capGeo = new THREE.CylinderGeometry(hubRadius * 0.58, hubRadius * 0.62, safeWidth * 0.14, 10);
  capGeo.rotateZ(Math.PI / 2);
  const capMesh = new THREE.Mesh(capGeo, hubCapMat);
  capMesh.name = 'hubEmblem';
  capMesh.position.x = faceX + (side === 0 ? 0 : side * safeWidth * 0.12);
  spinGroup.add(capMesh);

  // Lug bolts belong to the rotating hub, on the exposed side of the wheel.
  if (side !== 0 && profile.style !== 'wire' && profile.style !== 'scooter') {
    const boltRadius = Math.max(0.004, safeRadius * 0.018);
    const boltGeo = new THREE.CylinderGeometry(boltRadius, boltRadius, safeWidth * 0.025, 6);
    boltGeo.rotateZ(Math.PI / 2);
    const boltTriangles = boltGeo.toNonIndexed();
    const boltPositions = [];
    const boltNormals = [];
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * 2 / 5;
      const positions = boltTriangles.attributes.position;
      const normals = boltTriangles.attributes.normal;
      for (let j = 0; j < positions.count; j++) {
        boltPositions.push(positions.getX(j) + faceX * 0.75 + side * safeWidth * 0.19,
          positions.getY(j) + Math.cos(angle) * hubRadius * 0.76,
          positions.getZ(j) + Math.sin(angle) * hubRadius * 0.76);
        boltNormals.push(normals.getX(j), normals.getY(j), normals.getZ(j));
      }
    }
    boltGeo.dispose();
    boltTriangles.dispose();
    const boltsGeo = new THREE.BufferGeometry();
    boltsGeo.setAttribute('position', new THREE.Float32BufferAttribute(boltPositions, 3));
    boltsGeo.setAttribute('normal', new THREE.Float32BufferAttribute(boltNormals, 3));
    const bolts = new THREE.Mesh(boltsGeo, hubCapMat);
    bolts.name = 'wheelBolts';
    spinGroup.add(bolts);
  }

  // 4. Parametric Spokes / Hubcap
  const spokeGroup = new THREE.Group();
  spokeGroup.name = 'rimSpokes';
  spinGroup.add(spokeGroup);

  const innerSpan = Math.max(0.01, rimRadius * 0.9 - hubRadius * 0.7);
  const midR = hubRadius * 0.7 + innerSpan * 0.5;

  if (profile.style === 'hubcap' || profile.spokes === 0) {
    // Classic domed hubcap dish
    const dishPoints = [
      new THREE.Vector2(0.004, safeWidth * 0.14),
      new THREE.Vector2(rimRadius * 0.36, safeWidth * 0.13),
      new THREE.Vector2(rimRadius * 0.72, safeWidth * 0.08),
      new THREE.Vector2(rimRadius * 0.9, 0),
    ];
    const dishGeo = new THREE.LatheGeometry(dishPoints, 18);
    dishGeo.rotateZ(side === -1 ? Math.PI / 2 : -Math.PI / 2);
    const dishMesh = new THREE.Mesh(dishGeo, rimMat);
    dishMesh.position.x = faceX;
    spokeGroup.add(dishMesh);
  } else {
    const wire = profile.style === 'wire', mesh = profile.style === 'mesh';
    if (profile.style === 'steel' || profile.style === 'heavy') {
      // Backing stamped dish behind the lug ring.
      const plateGeo = new THREE.CylinderGeometry(rimRadius * 0.88, rimRadius * 0.88, safeWidth * 0.08, 16);
      plateGeo.rotateZ(Math.PI / 2);
      const plateMesh = new THREE.Mesh(plateGeo, darkMetalMat);
      plateMesh.position.x = faceX - (side === 0 ? 0 : side * safeWidth * 0.06);
      spokeGroup.add(plateMesh);
    }
    let spokeGeo;
    if (wire) {
      const wireR = Math.max(0.0025, safeRadius * profile.spokeWidth * 0.45);
      spokeGeo = new THREE.CylinderGeometry(wireR, wireR, innerSpan, 6);
    } else {
      const spokeW = Math.max(mesh ? 0.008 : 0.01, safeRadius * profile.spokeWidth);
      const spokeThick = Math.max(0.014, safeWidth * (mesh ? 0.14 : profile.style === 'heavy' ? 0.2 : 0.15));
      spokeGeo = new THREE.BoxGeometry(spokeThick, innerSpan, spokeW);
    }
    const offsets = mesh ? [-0.14, 0.14] : [0];
    for (let i = 0; i < profile.spokes; i++) {
      const base = (i / profile.spokes) * Math.PI * 2;
      const flange = i % 2 === 0 ? 1 : -1;
      for (const offset of offsets) {
        const angle = base + offset;
        const spoke = new THREE.Mesh(spokeGeo, rimMat);
        spoke.position.set(wire ? flange * safeWidth * 0.14 : faceX, Math.cos(angle) * midR, Math.sin(angle) * midR);
        spoke.rotation.x = mesh ? base + offset * 1.8 : base;
        if (wire) spoke.rotation.z = flange * 0.12;
        spokeGroup.add(spoke);
      }
    }
  }

  // 5. Optional Brake Disc + Stationary Caliper Mount
  let brakeCaliper = null;
  if (includeBrake) {
    const discRadius = rimRadius * 0.78;
    const discThickness = Math.max(0.012, safeWidth * 0.11);
    const discOffsetX = side === 0 ? -safeWidth * 0.16 : -side * safeWidth * 0.12;

    const rotorMat = acquireMaterial(registry, acquiredKeys, 'wheel:brake-rotor', () =>
      createSurfaceMaterial('metal', '#8a9099', { roughness: 0.36, metalness: 0.82 }));
    const caliperMat = acquireMaterial(registry, acquiredKeys, `wheel:brake-caliper:${caliperColorHex}`, () =>
      createSurfaceMaterial('metal', caliperColorHex, { roughness: 0.42, metalness: 0.3 }));

    const discGeo = new THREE.CylinderGeometry(discRadius, discRadius, discThickness, 18);
    discGeo.rotateZ(Math.PI / 2);
    const discMesh = new THREE.Mesh(discGeo, rotorMat);
    discMesh.name = 'brakeDisc';
    discMesh.position.x = discOffsetX;
    spinGroup.add(discMesh);

    brakeCaliper = new THREE.Group();
    brakeCaliper.name = 'brakeCaliper';
    brakeCaliper.userData.stationary = true;
    const caliperGeo = new THREE.BoxGeometry(discThickness * 2.1, discRadius * 0.46, discRadius * 0.28);
    const caliperMesh = new THREE.Mesh(caliperGeo, caliperMat);
    caliperMesh.position.set(discOffsetX, discRadius * 0.38, -discRadius * 0.62);
    caliperMesh.rotation.x = -0.35;
    brakeCaliper.add(caliperMesh);
    root.add(brakeCaliper);
  }

  let disposed = false;
  root.userData = {
    rimProfileId: profile.id,
    radius: safeRadius,
    width: safeWidth,
    hasBrakeDisc: includeBrake,
    spinGroup,
    brakeCaliper,
    acquiredKeys,
  };

  root.dispose = () => {
    if (disposed) return;
    disposed = true;
    disposeMeshResources(root, registry, acquiredKeys);
  };

  return root;
}

function disposeMeshResources(root, registry, acquiredKeys) {
  const geometries = new Set();
  root.traverse((obj) => {
    if (obj.isMesh && obj.geometry) geometries.add(obj.geometry);
  });
  for (const geo of geometries) geo.dispose();
  for (const key of acquiredKeys) registry.release(key);
  acquiredKeys.length = 0;
}

function addLightPair(parent, shape, xOffset, y, z, mat, isRear = false) {
  let geo;
  switch (shape) {
    case 'round':
    case 'round-compact':
      geo = new THREE.CylinderGeometry(0.085, 0.085, 0.05, 12);
      geo.rotateX(Math.PI / 2);
      break;
    case 'slim-sport':
    case 'twin-coupe':
      geo = new THREE.BoxGeometry(0.28, 0.065, 0.06);
      break;
    case 'tall-suv':
    case 'vertical-suv':
    case 'vertical-van':
    case 'tall-van':
      geo = new THREE.BoxGeometry(0.14, 0.24, 0.06);
      break;
    case 'wide-wagon':
    case 'wrap-hatch':
      geo = new THREE.BoxGeometry(0.26, 0.11, 0.08);
      break;
    case 'swept':
    case 'angular':
    default:
      geo = new THREE.BoxGeometry(0.24, 0.1, 0.07);
      break;
  }

  for (const sign of [1, -1]) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `${isRear ? 'rearLight' : 'headlight'}_${sign > 0 ? 'L' : 'R'}`;
    mesh.position.set(sign * xOffset, y, z);
    parent.add(mesh);
  }
}

function computeStats(root) {
  let triangles = 0;
  let vertices = 0;
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const pos = obj.geometry.attributes?.position;
    if (!pos) return;
    vertices += pos.count;
    if (obj.geometry.index) {
      triangles += Math.floor(obj.geometry.index.count / 3);
    } else {
      triangles += Math.floor(pos.count / 3);
    }
  });
  return { triangles, vertices };
}

/**
 * Builds a complete parametric civilian car with independent component groups,
 * tapered/chamfered low-poly body geometry, sculpted bumpers, wheel arches,
 * sloped windshield/windows, lights, mirrors, handles, exhaust, and 4 parametric wheels.
 */
export function buildParametricCar(familyId, appearance = {}) {
  const family = getVehicleFamily(familyId);
  if (!family) {
    throw new RangeError(`Unknown vehicle family: ${familyId}`);
  }

  const ownsRegistry = !appearance.materialRegistry;
  const registry = appearance.materialRegistry || createMaterialRegistry({ maxEntries: 64 });
  const acquiredKeys = [];

  const palette = family.defaultPalette;
  const componentColors = appearance.componentColors && typeof appearance.componentColors === 'object'
    ? appearance.componentColors
    : {};

  const baseBodyColor = normalizeColorHex(
    appearance.bodyColor ?? appearance.primaryColor ?? appearance.color,
    palette.body,
  );
  const baseRoofColor = normalizeColorHex(
    appearance.roofColor ?? (palette.roof === palette.body ? baseBodyColor : palette.roof),
    palette.roof,
  );
  const baseBumperColor = normalizeColorHex(
    appearance.bumperColor ?? (palette.bumper === palette.body ? baseBodyColor : palette.bumper),
    palette.bumper,
  );
  const trimColor = normalizeColorHex(appearance.trimColor ?? appearance.accentColor, palette.trim);
  const glassColor = normalizeColorHex(appearance.glassTint ?? appearance.glassColor, palette.glass);
  const rimProfileId = appearance.rimProfile || family.defaultRim;

  const paintFor = (componentName, fallbackColor = baseBodyColor, opts = {}) => {
    const override = componentColors[componentName];
    const hex = normalizeColorHex(override, fallbackColor);
    const roughness = opts.roughness ?? family.paintFinish?.roughness ?? 0.42;
    const metalness = opts.metalness ?? family.paintFinish?.metalness ?? 0.15;
    return acquireMaterial(registry, acquiredKeys, `car:paint:${hex}:${roughness}:${metalness}`, () =>
      createSurfaceMaterial('metal', hex, { roughness, metalness }));
  };

  const bodyMat = paintFor('body', baseBodyColor);
  const frontLeftDoorMat = paintFor('frontLeftDoor', baseBodyColor);
  const frontRightDoorMat = paintFor('frontRightDoor', baseBodyColor);
  const hoodMat = paintFor('hood', baseBodyColor);
  const trunkMat = paintFor('trunk', baseBodyColor);
  const frontBumperMat = paintFor('frontBumper', baseBumperColor, { roughness: 0.45, metalness: 0.14 });
  const rearBumperMat = paintFor('rearBumper', baseBumperColor, { roughness: 0.45, metalness: 0.14 });
  const roofMat = paintFor('roof', baseRoofColor);
  const mirrorsMat = paintFor('mirrors', baseBodyColor);

  const trimMat = acquireMaterial(registry, acquiredKeys, `car:trim:${trimColor}`, () =>
    createSurfaceMaterial('plastic', trimColor, { roughness: 0.68, metalness: 0.12 }));
  const chromeMat = acquireMaterial(registry, acquiredKeys, 'car:chrome', () =>
    createSurfaceMaterial('metal', '#d7dde4', { roughness: 0.2, metalness: 0.88 }));
  const glassMat = acquireMaterial(registry, acquiredKeys, `car:glass:${glassColor}`, () =>
    createSurfaceMaterial('glass', glassColor, { roughness: 0.12, metalness: 0.25, opacity: 0.76, doubleSided: true }));
  const headlightMat = acquireMaterial(registry, acquiredKeys, 'car:headlight', () =>
    createEmissiveMaterial('#f6f8ff', '#fff6dc', 0.9));
  const rearLightMat = acquireMaterial(registry, acquiredKeys, 'car:rearlight', () =>
    createEmissiveMaterial('#a8161c', '#d81e26', 0.75));

  const [width, height, length] = family.dimensions;
  const halfW = width * 0.5;
  const halfL = length * 0.5;
  const gc = family.groundClearance;
  const beltY = family.beltlineHeight;
  const roofY = family.roofHeight;
  const hoodLen = family.hoodLength;
  const wheelR = family.wheelRadius;
  const wheelW = family.wheelWidth;
  const halfWB = family.wheelbase * 0.5;
  const halfTrack = family.trackWidth * 0.5;

  const frontZ = halfL;
  const rearZ = -halfL;
  const lowerH = Math.max(0.32, beltY - gc);
  const cabinH = Math.max(0.36, roofY - beltY);
  const cabinLen = family.cabinLength;
  const cabinCenterZ = family.cabinOffsetZ;
  const cabinFrontZ = cabinCenterZ + cabinLen * 0.5;
  const cabinRearZ = cabinCenterZ - cabinLen * 0.5;
  const windshieldLean = Math.min(0.45, family.windshieldSlope * cabinH * 0.85);
  const sculptedPanel = (panelWidth, panelHeight, panelLength, options) => createSculptedBox(
    panelWidth, panelHeight, panelLength, { edgeRound: family.bodyRoundness ?? 0.1, ...options });

  const root = new THREE.Group();
  root.name = `car_${family.id}`;

  const body = new THREE.Group();
  body.name = 'body';
  const frontLeftDoor = new THREE.Group();
  frontLeftDoor.name = 'frontLeftDoor';
  const frontRightDoor = new THREE.Group();
  frontRightDoor.name = 'frontRightDoor';
  const hood = new THREE.Group();
  hood.name = 'hood';
  const trunk = new THREE.Group();
  trunk.name = 'trunk';
  const frontBumper = new THREE.Group();
  frontBumper.name = 'frontBumper';
  const rearBumper = new THREE.Group();
  rearBumper.name = 'rearBumper';
  const roof = new THREE.Group();
  roof.name = 'roof';
  const mirrors = new THREE.Group();
  mirrors.name = 'mirrors';
  const wheels = new THREE.Group();
  wheels.name = 'wheels';

  root.add(body, frontLeftDoor, frontRightDoor, hood, trunk, frontBumper, rearBumper, roof, mirrors, wheels);

  // --- 1. MAIN BODY CHASSIS & GREENHOUSE (Unified WCF Reference Geometry) ---
  const chassisRef = defineChassisReference(family);
  const cockpitEnvelope = buildVehicleCockpitEnvelope(chassisRef);
  const compoundCollider = buildVehicleCompoundCollider(chassisRef, wheelR, wheelW);

  // A family with a silhouette of its own (src/vehicles/period-cars.js) takes its body from there; the wheels and everything a caller is handed are the same.
  if (family.silhouette) {
    buildPeriodBody(THREE, family, { body, frontLeftDoor, frontRightDoor, hood, trunk, frontBumper, rearBumper, roof, mirrors }, {
      body: bodyMat, frontLeftDoor: frontLeftDoorMat, frontRightDoor: frontRightDoorMat, hood: hoodMat, trunk: trunkMat, frontBumper: frontBumperMat, rearBumper: rearBumperMat,
      roof: roofMat, mirrors: mirrorsMat, trim: trimMat, chrome: chromeMat, glass: glassMat, headlight: headlightMat, rearLight: rearLightMat,
      indicator: acquireMaterial(registry, acquiredKeys, 'car:indicator', () => createSurfaceMaterial('plastic', '#e8891c', { roughness: 0.55, metalness: 0.1 })),
      under: acquireMaterial(registry, acquiredKeys, 'car:under', () => createSurfaceMaterial('plastic', '#17191c', { roughness: 0.8, metalness: 0.05 })),
      plate: acquireMaterial(registry, acquiredKeys, 'car:plate', () => createSurfaceMaterial('plastic', '#e9e6d8', { roughness: 0.6, metalness: 0.05 })),
    });
    return finishCar();
  }

  const lowerHullGeo = buildSculptedLowerBodyGeometry(THREE, family, chassisRef);
  const lowerHull = new THREE.Mesh(lowerHullGeo, bodyMat);
  lowerHull.name = 'lowerHull';
  lowerHull.position.set(0, 0, 0);
  body.add(lowerHull);

  const lodLevel = Number(appearance.lodLevel || 0);
  // Dark cabin interior tub (floor, tunnel, dash, steering ring, shifter, seats, engine bay)
  const cabinInterior = new THREE.Mesh(
    buildCabinInteriorAndEngineBayGeometry(THREE, chassisRef, { isLod: lodLevel > 0 }),
    trimMat,
  );
  cabinInterior.name = 'cabinInterior';
  body.add(cabinInterior);

  // Dark wheelhouse splash-guard liners behind wheels
  const wheelWellLiners = new THREE.Mesh(buildWheelWellLinersGeometry(THREE, chassisRef), trimMat);
  wheelWellLiners.name = 'wheelWellLiners';
  body.add(wheelWellLiners);

  // Wheel arches around all 4 wheels flush with sculpted fender outer skin
  const archRadius = chassisRef.archRadius + (family.hasCladding ? 0.015 : 0.0);
  const archThickness = family.hasCladding ? 0.055 : 0.032;
  const archGeo = createWheelArchFlare(archRadius, 0.052, archThickness);
  const archMat = family.hasCladding ? trimMat : bodyMat;
  for (const zPos of [halfWB, -halfWB]) {
    for (const sign of [1, -1]) {
      const arch = new THREE.Mesh(archGeo, archMat);
      arch.name = `wheelArch_${sign > 0 ? 'L' : 'R'}_${zPos > 0 ? 'F' : 'R'}`;
      arch.position.set(sign * (chassisRef.bodySideHalfW - 0.014), wheelR, zPos);
      body.add(arch);
    }
  }

  // Shared greenhouse profile derived from chassisRef so glazing, gaskets, pillars, and doors match <= 1 mm.
  const cabinTopScaleX = chassisRef.topScaleX;
  const cabinTopScaleZ = chassisRef.topScaleZ;
  const roofLen = chassisRef.roofLen;
  const roofW = chassisRef.roofW;
  const roofCenterZ = chassisRef.roofCenterZ;
  const roofFrontZ = chassisRef.roofFrontZ;
  const roofRearZ = chassisRef.roofRearZ;

  const windshield = addGlazing(body, 'windshield', chassisRef.apertures.windshield, glassMat, trimMat);
  const rearWindshield = addGlazing(body, 'rearWindshield', chassisRef.apertures.rearWindshield, glassMat, trimMat);

  const doorLen = chassisRef.doorLength;
  const doorFrontZ = chassisRef.doorHingeZ;
  const greenhousePoint = (sideSign, heightFraction, longitudinalRatio) => {
    const ny = (heightFraction + 0.02) / 0.92;
    const halfAtHeight = cabinLen * 0.5 * (1 + (cabinTopScaleZ - 1) * ny);
    const rear = cabinCenterZ - halfAtHeight;
    const front = cabinCenterZ + halfAtHeight - windshieldLean * ny;
    const x = sideSign * (width * 0.44 * (1 + (cabinTopScaleX - 1) * ny) + 0.008);
    return [x, beltY + cabinH * heightFraction, THREE.MathUtils.lerp(rear, front, longitudinalRatio)];
  };

  const paneFront = Math.min(doorFrontZ - 0.03, cabinFrontZ - 0.06);
  const paneRear = Math.max(cabinRearZ + (family.doorCount >= 4 ? 0.34 : 0.14), doorFrontZ - doorLen + 0.03);
  const rearRatio = THREE.MathUtils.clamp((paneRear - cabinRearZ) / cabinLen, 0.12, 0.9);
  const frontRatio = THREE.MathUtils.clamp((paneFront - cabinRearZ) / cabinLen, rearRatio + 0.16, 0.97);

  // Align each mitered pillar cleanly along the exact shared glazing & roof header aperture.
  const aPillarGeo = buildMiteredPillarGeometry(THREE, { widthX: 0.056, depthZ: 0.058, topShearZ: -0.18, bottomShearZ: -0.18 });
  const bPillarGeo = buildMiteredPillarGeometry(THREE, { widthX: 0.052, depthZ: 0.06, topShearZ: 0, bottomShearZ: 0 });
  const vertical = new THREE.Vector3(0, 1, 0);
  const makePillar = (name, bottom, top, geo = aPillarGeo) => {
    const pillar = new THREE.Mesh(geo, bodyMat);
    const span = new THREE.Vector3().subVectors(top, bottom);
    pillar.name = name;
    pillar.position.copy(bottom).add(top).multiplyScalar(0.5);
    pillar.scale.y = span.length();
    pillar.quaternion.setFromUnitVectors(vertical, span.normalize());
    body.add(pillar);
  };
  for (const sign of [1, -1]) {
    const side = sign > 0 ? 'L' : 'R';
    const pA = sign > 0 ? chassisRef.pillars.frontL : chassisRef.pillars.frontR;
    const pC = sign > 0 ? chassisRef.pillars.rearL : chassisRef.pillars.rearR;
    makePillar(`frontPillar_${side}`, new THREE.Vector3(...pA.bottom), new THREE.Vector3(...pA.top));
    makePillar(`rearPillar_${side}`, new THREE.Vector3(...pC.bottom), new THREE.Vector3(...pC.top));
    if (family.doorCount >= 4) {
      const bBot = greenhousePoint(sign, 0.0, rearRatio);
      const bTopZ = THREE.MathUtils.clamp(greenhousePoint(sign, 0.90, rearRatio)[2], roofRearZ + 0.06, roofFrontZ - 0.06);
      const bTop = [sign * roofW * 0.49, roofY - 0.04, bTopZ];
      makePillar(`bPillar_${side}`, new THREE.Vector3(...bBot), new THREE.Vector3(...bTop), bPillarGeo);
    }
    // Continuous painted roof side header connecting A-pillar top -> C-pillar top (eliminates roof-side slit)
    makePillar(`roofSideRail_${side}`, new THREE.Vector3(...pA.top), new THREE.Vector3(...pC.top), bPillarGeo);
  }

  // Delivery minivan sliding side door track & panel
  if (family.hasSlidingDoor) {
    const trackGeo = new THREE.BoxGeometry(0.025, 0.03, 1.35);
    const panelGeo = new THREE.BoxGeometry(0.03, lowerH * 0.72, Math.max(0.5, doorFrontZ - doorLen - (chassisRef.rearAxleZ + archRadius)));
    for (const sign of [1, -1]) {
      const track = new THREE.Mesh(trackGeo, trimMat);
      track.position.set(sign * (chassisRef.bodySideHalfW - 0.008), beltY - 0.04, -0.58);
      body.add(track);

      const slidingPanel = new THREE.Mesh(panelGeo, bodyMat);
      slidingPanel.position.set(sign * (chassisRef.bodySideHalfW - 0.015), gc + lowerH * 0.56, -0.45);
      body.add(slidingPanel);
    }
  } else if (family.doorCount >= 4) {
    // Rear side door handles placed cleanly near trailing edge of rear door
    const rearHandleGeo = new THREE.BoxGeometry(0.03, 0.026, 0.11);
    const rearHandleZ = Math.max(chassisRef.rearAxleZ + archRadius + 0.1, doorFrontZ - doorLen - 0.34);
    for (const sign of [1, -1]) {
      const handle = new THREE.Mesh(rearHandleGeo, trimMat);
      handle.position.set(sign * (chassisRef.bodySideHalfW + 0.002), beltY - 0.09, rearHandleZ);
      body.add(handle);
    }
  }

  // Headlights & Front Grille mounted cleanly proud of sloped fascia nose (frontClipEndZ = frontZ - 0.15)
  const lightY = gc + lowerH * 0.63;
  const bezelGeo = new THREE.BoxGeometry(0.27, 0.125, 0.036);
  for (const sign of [1, -1]) {
    const fBezel = new THREE.Mesh(bezelGeo, trimMat);
    fBezel.position.set(sign * width * 0.33, lightY, frontZ - 0.145);
    body.add(fBezel);
    const rBezel = new THREE.Mesh(bezelGeo, trimMat);
    rBezel.position.set(sign * width * 0.33, lightY + 0.03, rearZ + 0.145);
    body.add(rBezel);
  }
  addLightPair(body, family.headlightShape, width * 0.33, lightY, frontZ - 0.132, headlightMat, false);
  addLightPair(body, family.rearLightShape, width * 0.33, lightY + 0.03, rearZ + 0.132, rearLightMat, true);

  const grilleGeo = new THREE.BoxGeometry(width * 0.44, lowerH * 0.24, 0.04);
  const grille = new THREE.Mesh(grilleGeo, trimMat);
  grille.position.set(0, gc + lowerH * 0.52, frontZ - 0.134);
  body.add(grille);

  // Twin windshield wipers resting flush along lower windshield cowl (LOD0 detail)
  if (lodLevel === 0) {
    const wiperGeo = new THREE.BoxGeometry(Math.min(0.42, width * 0.23), 0.016, 0.018);
    for (const wx of [width * 0.16, -width * 0.12]) {
      const wiper = new THREE.Mesh(wiperGeo, trimMat);
      wiper.position.set(wx, beltY + 0.025, cabinFrontZ + 0.016);
      wiper.rotation.z = 0.06;
      body.add(wiper);
    }
  }

  // Exhaust Pipe(s)
  const [exX, exY, exZ] = family.exhaust.position;
  const exhaustGeo = new THREE.CylinderGeometry(0.034, 0.038, 0.22, 10);
  exhaustGeo.rotateX(Math.PI / 2);
  if (family.exhaust.style === 'dual-sport') {
    for (const sign of [1, -1]) {
      const pipe = new THREE.Mesh(exhaustGeo, chromeMat);
      pipe.name = `exhaust_${sign > 0 ? 'L' : 'R'}`;
      pipe.position.set(sign * Math.abs(exX), exY, exZ);
      body.add(pipe);
    }
  } else {
    const pipe = new THREE.Mesh(exhaustGeo, chromeMat);
    pipe.name = 'exhaust';
    pipe.position.set(exX, exY, exZ);
    body.add(pipe);
  }

  // --- 2. FRONT DOORS (independent hinge pivots & paintable panels with structural upper frame) ---
  const sillTopY = gc + Math.min(0.125, lowerH * 0.22);
  const doorH = Math.max(0.32, beltY - sillTopY + 0.004);
  const doorCenterY = (beltY + sillTopY) * 0.5;
  const toDoorLocal = (pt, group) => [
    pt[0] - group.position.x,
    pt[1] - group.position.y,
    pt[2] - group.position.z,
  ];

  const buildDoor = (group, sideSign, doorMat) => {
    group.position.set(sideSign * chassisRef.bodySideHalfW, doorCenterY, doorFrontZ);

    const panelGeo = sculptedPanel(0.044, doorH, doorLen, {
      topScaleX: 0.9,
      crownY: 0.006,
    });
    const panel = new THREE.Mesh(panelGeo, doorMat);
    panel.name = 'doorPanel';
    panel.position.set(-sideSign * 0.022, 0, -doorLen * 0.5);
    group.add(panel);

    // Interior door trim panel + armrest so open doors display finished interior surface
    const innerTrimGeo = new THREE.BoxGeometry(0.022, doorH * 0.84, doorLen * 0.88);
    const innerTrim = new THREE.Mesh(innerTrimGeo, trimMat);
    innerTrim.name = 'doorInnerTrim';
    innerTrim.position.set(-sideSign * 0.046, -doorH * 0.02, -doorLen * 0.5);
    group.add(innerTrim);

    const winFrontRatio = Math.min(frontRatio - 0.004, 0.96);
    const winRearRatio = family.doorCount >= 4
      ? Math.min(winFrontRatio - 0.14, rearRatio + 0.026)
      : rearRatio;
    const outerFrontRatio = Math.min(0.99, frontRatio + 0.024);
    const outerRearRatio = Math.max(0.08, Math.min(winRearRatio - 0.022, rearRatio));

    const innerCorners = [
      toDoorLocal(greenhousePoint(sideSign, 0.04, winFrontRatio), group),
      toDoorLocal(greenhousePoint(sideSign, 0.04, winRearRatio), group),
      toDoorLocal(greenhousePoint(sideSign, 0.82, winRearRatio), group),
      toDoorLocal(greenhousePoint(sideSign, 0.82, winFrontRatio), group),
    ];
    const outerFrameCorners = [
      toDoorLocal(greenhousePoint(sideSign, -0.01, outerFrontRatio), group),
      toDoorLocal(greenhousePoint(sideSign, -0.01, outerRearRatio), group),
      toDoorLocal(greenhousePoint(sideSign, 0.90, outerRearRatio), group),
      toDoorLocal(greenhousePoint(sideSign, 0.90, outerFrontRatio), group),
    ];

    const upperFrameGeo = buildDoorUpperFrameGeometry(THREE, outerFrameCorners, innerCorners, {
      depthM: 0.032,
      normalHint: [sideSign, 0.12, 0],
    });
    const upperFrame = new THREE.Mesh(upperFrameGeo, doorMat);
    upperFrame.name = 'doorUpperFrame';
    group.add(upperFrame);

    addGlazing(group, 'doorWindow', innerCorners, glassMat, trimMat);

    if (family.doorCount >= 4) {
      const rWinFrontRatio = Math.max(0.08, rearRatio - 0.026);
      const rearCorners = [
        greenhousePoint(sideSign, 0.03, 0.025),
        greenhousePoint(sideSign, 0.03, rWinFrontRatio),
        greenhousePoint(sideSign, 0.85, rWinFrontRatio),
        greenhousePoint(sideSign, 0.85, 0.025),
      ];
      addGlazing(body, `rearDoorWindow_${sideSign > 0 ? 'L' : 'R'}`, rearCorners, glassMat, trimMat);
    }

    // Door handle flush on exterior skin
    const handleGeo = new THREE.BoxGeometry(0.028, 0.026, 0.11);
    const handle = new THREE.Mesh(handleGeo, trimMat);
    handle.name = 'doorHandle';
    handle.position.set(sideSign * 0.008, doorH * 0.24, -doorLen * 0.78);
    group.add(handle);
  };

  buildDoor(frontLeftDoor, 1, frontLeftDoorMat);
  buildDoor(frontRightDoor, -1, frontRightDoorMat);

  const seamHeight = doorH * 0.94;
  const doorSeamGeo = new THREE.BoxGeometry(0.008, seamHeight, 0.009);
  const rearQuarterSeamZ = Math.max(chassisRef.rearAxleZ + archRadius + 0.015, doorFrontZ - doorLen - 0.72);
  const doorSeamZ = [doorFrontZ - 0.003, doorFrontZ - doorLen + 0.003];
  if (family.doorCount >= 4 && rearQuarterSeamZ < doorFrontZ - doorLen - 0.12) doorSeamZ.push(rearQuarterSeamZ);
  else if (family.doorCount >= 4) doorSeamZ.push(cabinRearZ + 0.08);
  for (const sign of [1, -1]) for (const [index, z] of doorSeamZ.entries()) {
    const seam = new THREE.Mesh(doorSeamGeo, trimMat);
    seam.name = `doorSeam_${sign > 0 ? 'L' : 'R'}_${index}`;
    seam.position.set(sign * (chassisRef.bodySideHalfW + 0.001), doorCenterY, z);
    body.add(seam);
  }

  // --- 3. HOOD (hinged at base of windshield cowl, flush onto sloped front fenders) ---
  const hoodPivotZ = Math.min(cabinFrontZ + 0.01, frontZ - 0.16 - hoodLen);
  const fittedHoodLen = Math.max(hoodLen, frontZ - 0.155 - hoodPivotZ);
  hood.position.set(0, beltY - 0.03, hoodPivotZ);
  const hoodGeo = sculptedPanel(width * 0.84, 0.068, fittedHoodLen, {
    topScaleX: 0.92,
    frontDropY: 0.036,
    frontTaperX: family.taperFront * 0.88,
    crownY: 0.02,
  });
  const hoodPanel = new THREE.Mesh(hoodGeo, hoodMat);
  hoodPanel.name = 'hoodPanel';
  hoodPanel.position.set(0, -0.004, fittedHoodLen * 0.5);
  hood.add(hoodPanel);

  // --- 4. TRUNK / TAILGATE / REAR DOUBLE DOORS ---
  const trunkH = family.hasDoubleRearDoors ? (lowerH + cabinH) * 0.82 : lowerH * 0.62;
  const trunkPivotZ = rearZ + 0.16;
  trunk.position.set(0, beltY - 0.03, trunkPivotZ);

  if (family.hasDoubleRearDoors) {
    const leafW = width * 0.44;
    const leafGeo = new THREE.BoxGeometry(leafW, trunkH, 0.07);
    for (const sign of [1, -1]) {
      const leaf = new THREE.Mesh(leafGeo, trunkMat);
      leaf.name = `rearDoor_${sign > 0 ? 'L' : 'R'}`;
      leaf.position.set(sign * (leafW * 0.5 + 0.01), (roofY - beltY) * 0.42 - lowerH * 0.25, 0);
      trunk.add(leaf);

      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.04), trimMat);
      handle.position.set(sign * 0.08, -0.04, -0.045);
      trunk.add(handle);
    }
  } else {
    const trunkGeo = sculptedPanel(width * 0.82, trunkH, 0.12, {
      topScaleX: 0.88,
      rearTaperX: family.taperRear,
      crownY: 0.014,
    });
    const trunkPanel = new THREE.Mesh(trunkGeo, trunkMat);
    trunkPanel.name = 'trunkPanel';
    trunkPanel.position.set(0, -trunkH * 0.42, 0.04);
    trunkPanel.rotation.x = family.id === 'urban-coupe' ? 0.26 : 0.08;
    trunk.add(trunkPanel);

    if (family.hasSpoiler) {
      const spoilerGeo = new THREE.BoxGeometry(width * 0.78, 0.04, 0.15);
      const spoiler = new THREE.Mesh(spoilerGeo, trimMat);
      spoiler.name = 'rearSpoiler';
      spoiler.position.set(0, 0.05, 0.02);
      trunk.add(spoiler);
    }
  }

  // --- 5. ROOF (independent roof panel + optional roof rails) ---
  roof.position.set(0, roofY - 0.04, roofCenterZ);

  const roofGeo = sculptedPanel(roofW, 0.065, roofLen, {
    topScaleX: 0.94,
    topScaleZ: 0.95,
    crownY: 0.032,
  });
  const roofPanel = new THREE.Mesh(roofGeo, roofMat);
  roofPanel.name = 'roofPanel';
  roof.add(roofPanel);

  if (family.hasRoofRails) {
    const railGeo = new THREE.BoxGeometry(0.045, 0.055, roofLen * 0.86);
    for (const sign of [1, -1]) {
      const rail = new THREE.Mesh(railGeo, trimMat);
      rail.name = `roofRail_${sign > 0 ? 'L' : 'R'}`;
      rail.position.set(sign * (roofW * 0.44), 0.045, 0);
      roof.add(rail);
    }
  }

  // --- 6. FRONT & REAR WRAP-AROUND CHAMFERED BUMPERS ---
  const bumperH = family.id === 'delivery-minivan' ? 0.25 : 0.2;
  const frontBumperGeo = buildWrapBumperGeometry(
    THREE, chassisRef.bodySideHalfW * 2, bumperH, 0.21, family.taperFront * 1.1, false,
  );
  const frontBumperMesh = new THREE.Mesh(frontBumperGeo, frontBumperMat);
  frontBumperMesh.name = 'frontBumperMain';
  frontBumper.position.set(0, gc + bumperH * 0.5, frontZ - 0.125);
  frontBumper.add(frontBumperMesh);

  // Lower intake grille on front bumper
  const intakeGeo = new THREE.BoxGeometry(width * 0.52, bumperH * 0.42, 0.042);
  const intake = new THREE.Mesh(intakeGeo, trimMat);
  intake.position.set(0, -bumperH * 0.1, 0.102);
  frontBumper.add(intake);

  if (family.id === 'urban-coupe') {
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(width * 0.86, 0.032, 0.14), trimMat);
    splitter.position.set(0, -bumperH * 0.46, 0.06);
    frontBumper.add(splitter);
  } else if (family.hasCladding) {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(width * 0.46, 0.052, 0.1), chromeMat);
    skid.position.set(0, -bumperH * 0.34, 0.07);
    frontBumper.add(skid);
  }

  const rearBumperGeo = buildWrapBumperGeometry(
    THREE, chassisRef.bodySideHalfW * 2, bumperH, 0.2, family.taperRear * 1.1, true,
  );
  const rearBumperMesh = new THREE.Mesh(rearBumperGeo, rearBumperMat);
  rearBumperMesh.name = 'rearBumperMain';
  rearBumper.position.set(0, gc + bumperH * 0.5, rearZ + 0.12);
  rearBumper.add(rearBumperMesh);

  // --- 7. SIDE MIRRORS (aerodynamic chamfered wing caps anchored cleanly at A-pillar cowl corner) ---
  const mirrorZ = doorFrontZ - 0.04;
  const mirrorY = beltY + 0.04;
  const sailGeo = new THREE.BoxGeometry(0.036, 0.055, 0.07);
  const stalkGeo = new THREE.BoxGeometry(0.055, 0.022, 0.036);
  const mirrorGlassGeo = new THREE.BoxGeometry(0.105, 0.058, 0.008);
  for (const sign of [1, -1]) {
    const mirrorUnit = new THREE.Group();
    mirrorUnit.name = `mirror_${sign > 0 ? 'L' : 'R'}`;
    mirrorUnit.position.set(sign * (chassisRef.bodySideHalfW - 0.01), mirrorY, mirrorZ);

    const sail = new THREE.Mesh(sailGeo, trimMat);
    sail.position.set(-sign * 0.014, 0.0, 0.018);
    mirrorUnit.add(sail);

    const stalk = new THREE.Mesh(stalkGeo, trimMat);
    stalk.position.set(sign * 0.018, 0.01, -0.005);
    mirrorUnit.add(stalk);

    const housing = new THREE.Mesh(buildAerodynamicMirrorGeometry(THREE, sign), mirrorsMat);
    housing.position.set(sign * 0.028, 0.022, -0.015);
    mirrorUnit.add(housing);

    const mirrorFace = new THREE.Mesh(mirrorGlassGeo, chromeMat);
    mirrorFace.position.set(sign * 0.09, 0.022, -0.044);
    mirrorUnit.add(mirrorFace);

    mirrors.add(mirrorUnit);
  }

  return finishCar();

  // --- 8. PARAMETRIC WHEELS (4 corners), and what the caller is handed ---
  function finishCar() {
  const wheelPlacements = [
    { name: 'wheelFL', x: halfTrack, z: halfWB, side: 1 },
    { name: 'wheelFR', x: -halfTrack, z: halfWB, side: -1 },
    { name: 'wheelRL', x: halfTrack, z: -halfWB, side: 1 },
    { name: 'wheelRR', x: -halfTrack, z: -halfWB, side: -1 },
  ];

  const builtWheels = [];
  for (const placement of wheelPlacements) {
    const wheel = buildParametricWheel(rimProfileId, wheelR, wheelW, {
      side: placement.side,
      registry,
      rimColor: appearance.rimColor,
      tireColor: appearance.tireColor,
      caliperColor: appearance.caliperColor,
    });
    wheel.name = placement.name;
    wheel.position.set(placement.x, wheelR, placement.z);
    wheels.add(wheel);
    builtWheels.push(wheel);
  }

  const stats = computeStats(root);
  const capabilities = { ...family.capabilities };

  const movingParts = createMovingPartsController();
  const groupMap = { body, frontLeftDoor, frontRightDoor, hood, trunk, frontBumper, rearBumper, roof, mirrors, wheels };
  movingParts.bind('frontLeftDoor', frontLeftDoor);
  movingParts.bind('frontRightDoor', frontRightDoor);
  movingParts.bind('hood', hood);
  movingParts.bind('trunk', trunk);

  const part = (id) => {
    const resolved = id === 'front-left' || id === 'left' ? 'frontLeftDoor'
      : id === 'front-right' || id === 'right' ? 'frontRightDoor'
        : id;
    return {
      id: resolved,
      group: groupMap[resolved] || null,
      open: () => { movingParts.open(resolved); movingParts.step(1); },
      close: () => { movingParts.close(resolved); movingParts.step(1); },
      toggle: () => { movingParts.toggle(resolved); movingParts.step(1); },
      setTarget: (open) => { open ? movingParts.open(resolved) : movingParts.close(resolved); },
      isOpen: () => movingParts.getState(resolved) === 'open',
      state: () => movingParts.getState(resolved) || 'static',
    };
  };

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    movingParts.dispose();
    for (const wheel of builtWheels) {
      if (typeof wheel.dispose === 'function') {
        wheel.dispose();
      }
    }
    disposeMeshResources(root, registry, acquiredKeys);
    if (ownsRegistry) {
      registry.dispose();
    }
  }

  return {
    root,
    groups: groupMap,
    capabilities,
    chassisRef,
    cockpitEnvelope,
    collider: compoundCollider,
    stats,
    movingParts,
    part,
    door: (side = 'front-left') => part(side),
    step: (dt) => movingParts.step(dt),
    dispose,
  };
  }
}

const TRAFFIC_PAINTABLE_GROUPS = new Set([
  'body',
  'frontLeftDoor',
  'frontRightDoor',
  'hood',
  'trunk',
  'roof',
]);

function childWithin(node, parent) {
  while (node?.parent && node.parent !== parent) node = node.parent;
  return node?.parent === parent ? node : null;
}

function isTrafficPaintable(mat, topGroupName) {
  if (!TRAFFIC_PAINTABLE_GROUPS.has(topGroupName)) return false;
  if (!mat) return false;
  if (mat.transparent) return false;
  if (mat.emissive && mat.emissive.getHex() !== 0) return false;
  // Paint panels in buildParametricCar use roughness ~0.34, metalness ~0.24;
  // trim uses roughness 0.68 and chrome uses metalness 0.88.
  return mat.roughness < 0.5 && mat.metalness < 0.5;
}

/**
 * Builds a parametric car and bakes all of its meshes into a single non-indexed
 * THREE.BufferGeometry compatible with assets/traffic/models.js's makeMaterial()
 * and src/traffic/traffic.js's InstancedMesh wheel spin/steer animation.
 */

// The outside of the car only, for the cars of the traffic (Manny, 4 Dec): no cabin, no wheel-well liners, no bolts, discs, emblems or spokes, and
// each tyre and rim a plain 12-sided drum. The car you are in keeps the full model. Through the tinted glass the missing cabin does not show at traffic distance.
const SHELL_DROP = new Set(['cabinInterior', 'wheelWellLiners', 'wheelBolts', 'brakeDisc', 'hubEmblem', 'centerHub', 'rimSpokes']);
function shellOnly(root) {
  const drop = []; let tyre = null;
  root.traverse(o => {
    if (SHELL_DROP.has(o.name)) { drop.push(o); return; }
    if (o.isMesh && (o.name === 'tire' || o.name === 'rimBarrel')) {
      o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox, cx = (b.max.x + b.min.x) / 2, cy = (b.max.y + b.min.y) / 2, cz = (b.max.z + b.min.z) / 2;
      let r = Math.max(b.max.y - b.min.y, b.max.z - b.min.z) / 2, w = b.max.x - b.min.x;
      if (o.name === 'tire') tyre = { r, w };
      else if (tyre) { r = Math.min(r, tyre.r * 0.68); w = tyre.w + 0.012; }   // the rim pokes just out of the tyre: a flat disc of its colour on each side
      const drum = new THREE.CylinderGeometry(r, r, w, 12, 1).rotateZ(Math.PI / 2).translate(cx, cy, cz);
      o.geometry.dispose(); o.geometry = drum;
    }
  });
  for (const o of drop) o.parent?.remove(o);
}

// What a mesh of the car is made of, from its name, its group and its material.
const CABIN_PARTS = new Set(['underbody', 'exhaust', 'cabinInterior', 'wheelWellLiners', 'spareTyre', 'canvas', 'brakeDisc']);
function surfaceClass(name, groupName, mat, tint, bright) {
  if (tint) return SURF.paint;
  if (bright?.includes(name)) return SURF.chrome;   // the family's bright trim (`chrome` in its surface block: mesh names)
  if (name.startsWith('headlight')) return SURF.head;
  if (name.startsWith('rearLight')) return SURF.tail;
  if (name.startsWith('indicators')) return SURF.amber;
  if (mat?.transparent) return SURF.glass;
  if (groupName === 'wheels') return name === 'tire' ? SURF.rubber : mat?.metalness > 0.5 ? SURF.steel : SURF.plastic;
  if (mat?.metalness > 0.6) return SURF.chrome;
  return CABIN_PARTS.has(name) ? SURF.cabin : SURF.plastic;
}
// Tyres and wheels, in the colours: the sidewall a shade lighter than the tread, and on the traffic's plain drums the wheel dished to a darker hub. The drum's flat
// side is a fan from the axle, so a tone given to its middle fades to the edge by itself: no triangle is added.
const SIDEWALL = new THREE.Color('#4a4b4d').toArray(), HUB = 0.42, CHROME = new THREE.Color('#e4e8ec');
function toneWheels(geometry) {
  const P = geometry.attributes.position.array, N = geometry.attributes.normal.array, C = geometry.attributes.color.array, S = geometry.attributes.surf.array, W = geometry.attributes.wheelPivot.array;
  for (let i = 0, n = P.length / 3; i < n; i++) {
    const r = W[i * 4]; if (r <= 0) continue;
    const c = S[i * 2], t = Math.hypot(P[i * 3 + 1] - r, P[i * 3 + 2] - W[i * 4 + 1]) / r, side = Math.abs(N[i * 3]) > 0.6;
    if (c === SURF.rubber && side) {
      const k = t < 0.3 ? 3 : Math.min(1, Math.max(0, (0.97 - t) / 0.2));   // the middle of a drum's fan overshoots, so that the ring left in view round the wheel is the sidewall's tone
      if (k > 0) { for (let j = 0; j < 3; j++) C[i * 3 + j] += (SIDEWALL[j] - C[i * 3 + j]) * k; S[i * 2] = SURF.sidewall; }
    } else if (c === SURF.steel && side && t < 0.2) for (let j = 0; j < 3; j++) C[i * 3 + j] *= HUB;
  }
}

// The cabin that shows through the glass, from the family's own numbers.
// front ("occupants": "front", the delivery van): the two front seats only, and 0.4 m further forward, over the front axle as a van's are, or the long roof hides their heads
function cabinOf(family, front = false) {
  const ref = defineChassisReference(family).cockpit, L = family.dimensions[2], [ex, ey, ez] = ref.driverEye;
  return { eye: [ex, ey, front ? ez + 0.4 : ez], halfWidth: ref.cabinInnerHalfW, yFoot: family.beltlineHeight - 0.06, z0: -L / 2 + 0.12, z1: family.wheelbase / 2 - 0.3, front };
}
// The glass of a car whose cabin shows: lighter towards the roof, where the sky comes in through the far windows, darker at the waist. In the colours: no triangle is added.
const PANE_SKY = new THREE.Color('#5b6f80').toArray();
function tonePanes(geometry) {
  const P = geometry.attributes.position.array, C = geometry.attributes.color.array, S = geometry.attributes.surf.array;
  let y0 = Infinity, y1 = -Infinity;
  for (let i = 0, n = P.length / 3; i < n; i++) if (S[i * 2] === SURF.pane) { const y = P[i * 3 + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  for (let i = 0, n = P.length / 3; i < n; i++) if (S[i * 2] === SURF.pane) { const k = 0.6 * (P[i * 3 + 1] - y0) / (y1 - y0 || 1); for (let j = 0; j < 3; j++) C[i * 3 + j] += (PANE_SKY[j] - C[i * 3 + j]) * k; }
}

export function buildParametricTrafficGeometry(familyId, options = {}) {
  const family = getVehicleFamily(familyId);
  if (!family) {
    throw new RangeError(`Unknown vehicle family: ${familyId}`);
  }

  const lodLevel = Number(options.lodLevel ?? 1);
  const car = buildParametricCar(familyId, {
    lodLevel,
    bodyColor: '#ffffff',
    roofColor: '#ffffff',
    bumperColor: family.defaultPalette.trim,
    componentColors: {
      mirrors: family.defaultPalette.trim,
    },
  });
  if (options.shell) shellOnly(car.root);
  const surface = VSURF && family.surface ? family.surface : null;   // a family with a `surface` block says what its vertices are made of (src/vehicles/surface.js)
  // The seats and the floor behind the glass (src/vehicles/cabin.js): only in the traffic's shell, only for a family that asks, not on the low tier. The people in the
  // seats are sprites the traffic draws; geometry.userData.seats says where.
  const people = options.shell && surface?.occupants && OCCUPANTS && options.occupants !== false ? addCabin(car.root, cabinOf(family, surface.occupants === 'front')) : null;

  try {
    const fallbackColor = new THREE.Color('#cccccc');
    const geometry = bakeTrafficGeometry(car.root, (obj, mat) => {
      const topGroup = childWithin(obj, car.root);
      const groupName = topGroup?.name || '';
      if (groupName === 'cabin') return { tint: 0, color: mat.color, surf: obj.userData.surf };
      const wheel = topGroup === car.groups.wheels ? childWithin(obj, topGroup) : null;
      const pivot = wheel
        ? [family.wheelRadius, wheel.position.z, wheel.position.z > 0 ? 1 : 0, wheel.position.x]
        : undefined;
      const tint = isTrafficPaintable(mat, groupName) ? 1 : 0;
      let slot = tint ? (TRAFFIC_PANEL_SLOTS[groupName] || 0) : 0;
      if (groupName === 'frontBumper' && obj.name === 'frontBumperMain') slot = TRAFFIC_PANEL_SLOTS.frontBumper;
      if (groupName === 'rearBumper' && obj.name === 'rearBumperMain') slot = TRAFFIC_PANEL_SLOTS.rearBumper;
      if (groupName === 'mirrors' && obj.material?.roughness < 0.5) {
        slot = obj.parent?.name === 'mirror_L' ? TRAFFIC_PANEL_SLOTS.leftMirror : TRAFFIC_PANEL_SLOTS.rightMirror;
      }
      const surf = surface ? surfaceClass(obj.name, groupName, mat, tint, surface.chrome) : 0;
      return { pivot, tint, slot, color: tint ? null : surf === SURF.chrome ? CHROME : (mat?.color || fallbackColor), surf: people && surf === SURF.glass ? SURF.pane : surf };
    }, { generateNormals: true, surface });
    if (surface) toneWheels(geometry);
    if (people) { tonePanes(geometry); geometry.userData.seats = people.seats; }
    return geometry;
  } finally {
    people?.dispose();
    car.dispose();
  }
}

export function buildParametricTrafficLodGeometry(familyId, lodLevel = 1) {
  return buildParametricTrafficGeometry(familyId, { lodLevel });
}

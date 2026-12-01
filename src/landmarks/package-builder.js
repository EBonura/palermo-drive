import * as THREE from 'three';
import { entries } from '../engine/assets/compiled.js';
import { FP } from '../landmark-footprints.js';
import { buildPaintedChurch, paintedChurchFrames } from './painted-church.js';
import {
  begin, box, bx, cyl, defMat, end, frame, groundY, initShared, lathe, noiseDots, obb, pairsOf, panel, part, prism, sphere, streaks,
} from '../lmc-kit.js';
import { tubeGeometry } from '../geometry/tube.js';
import { cabinGeometry, prepareCabinMaterials } from './shore-cabin.js';
import { shorelineFrames } from './shoreline.js';

const packages = new Map(entries.filter(({ definition }) => definition.category === 'landmark' && definition.generator === 'package')
  .map(({ definition }) => [definition.id, definition]));
const sourceGeometry = new WeakMap();

function cachedGeometry(recipe, create) {
  if (!sourceGeometry.has(recipe)) sourceGeometry.set(recipe, create());
  return sourceGeometry.get(recipe);
}

function paintSurface(g, width, height, { fill, noise, marks, bands, streaks: stains, label }) {
  g.fillStyle = fill;
  g.fillRect(0, 0, width, height);
  if (noise) noiseDots(g, width, height, noise.count, noise.radius, noise.seed, noise.colors);
  if (marks) {
    g.fillStyle = marks.color;
    const [startY, stepY, marginY] = marks.y;
    for (let y = startY; y < height - marginY; y += stepY) {
      if (marks.x) {
        const [startX, stepX, marginX] = marks.x;
        for (let x = startX; x < width - marginX; x += stepX) g.fillRect(x, y, marks.width, marks.height);
      } else g.fillRect(0, y, width, marks.height);
    }
  }
  for (const [color, ...rectangles] of bands ?? []) {
    g.fillStyle = color;
    for (const rect of rectangles) g.fillRect(...rect);
  }
  if (stains) streaks(g, width, height, stains.count, stains.seed, stains.opacity, stains.length, stains.color);
  if (label) {
    const inset = label.borderInset;
    g.strokeStyle = label.color;
    g.lineWidth = label.lineWidth;
    g.strokeRect(inset, inset, width - 2 * inset, height - 2 * inset);
    g.fillStyle = label.color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = label.maximumSize;
    do {
      g.font = `700 ${size}px Arial, Helvetica, sans-serif`;
      size -= label.shrinkStep;
    } while (g.measureText(label.text).width > width - label.widthMargin && size > 0);
    g.fillText(label.text, width / 2, height / 2 + label.verticalOffset);
  }
}

function elevation(spec, terrain, base, outline) {
  const y = spec.base ? base : spec.footprint ? Math.max(...outline.map(point => terrain(...point)))
    : spec.height ?? terrain(...spec.terrain);
  return spec.offset === undefined ? y : y + spec.offset;
}

function worldFrame(spec, terrain, base, outline) {
  if (!spec) return undefined;
  if (spec === 'footprint-obb') {
    const bounds = obb(outline);
    return frame(bounds.cx, base, bounds.cz, bounds.vx, bounds.vz);
  }
  const [x, z] = spec.origin;
  return frame(x, elevation(spec.elevation, terrain, base, outline), z, ...spec.normal);
}

function makeFrames(definition, terrain, base, outline) {
  let footprintFrame;
  return definition.groups.map(({ name, frame: placement }) => ({
    name,
    matrix: placement === 'footprint-obb' ? (footprintFrame ??= worldFrame(placement, terrain, base, outline))
      : worldFrame(placement, terrain, base, outline),
  }));
}

export function landmarkPackageFrames(definition, { terrain = groundY, footprints = FP } = {}) {
  if (definition.church) return paintedChurchFrames(definition, terrain);
  const outline = definition.footprint ? pairsOf(footprints[definition.footprint].p) : null;
  const base = elevation(definition.elevation, terrain, undefined, outline);
  let frames = makeFrames(definition, terrain, base, outline);
  if (definition.layout?.type === 'shoreline') {
    const first = new Map();
    for (const { name, matrix } of shorelineFrames(definition, terrain)) {
      if (!first.has(name)) first.set(name, matrix);
      if (first.size === frames.length) break;
    }
    frames = frames.map(({ name }) => ({ name, matrix: first.get(name) }));
  }
  return frames.map(({ name, matrix }) =>
    ({ name, matrix: (matrix ?? new THREE.Matrix4()).toArray() }));
}

function emitPart(item, matrix, base, outline) {
  const options = {};
  if (matrix) options.M = matrix;
  if (item.tint !== undefined) options.c = item.tint;
  if (item.noAo !== undefined) options.noao = item.noAo;
  if (item.uvScale !== undefined) options.uvk = item.uvScale;
  if (item.uvOffset !== undefined) options.uvo = item.uvOffset;
  if (item.yaw !== undefined) options.ry = item.yaw;
  if (item.pitch !== undefined) options.rx = item.pitch;
  if (item.roll !== undefined) options.rz = item.roll;
  if (item.at) {
    const [x, y, z] = item.at;
    options.p = [x, matrix ? y : base + y, z];
  }
  const { material } = item;
  if (item.kind === 'bounds') {
    const { count = 1, dx = 0 } = item.repeat ?? {};
    for (let i = 0; i < count; i++) {
      if (i === 0) bx(material, matrix, ...item.bounds, options);
      else {
        const [left, right, bottom, top, near, far] = item.bounds;
        bx(material, matrix, left + i * dx, right + i * dx, bottom, top, near, far, options);
      }
    }
  } else if (item.kind === 'box') {
    box(material, ...item.size, options);
  } else if (item.kind === 'panel') {
    panel(material, ...item.size, options);
  } else if (item.kind === 'prism') {
    const [bottom, top] = item.vertical;
    if (item.uvHeight !== undefined) options.uvo = [0, -base / item.uvHeight];
    prism(material, outline, base + bottom, base + top, options);
  } else if (item.kind === 'lathe') {
    lathe(material, item.profile, item.segments, options);
  } else if (item.kind === 'tube') {
    part(material, cachedGeometry(item, () => tubeGeometry(item.points, item.radius)), options);
  } else if (item.kind === 'cylinder') {
    const { upper, lower, height, segments, open, localBase } = item;
    if (localBase === undefined) cyl(material, upper, lower, height, segments, { ...options, open });
    else {
      const geometry = cachedGeometry(item, () => new THREE.CylinderGeometry(upper, lower, height, segments, 1, open)
        .translate(0, localBase + height / 2, 0));
      part(material, geometry, options);
    }
  } else if (item.kind === 'sphere') {
    sphere(material, item.radius, { ...options, seg: item.segments });
  } else {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(item.vertices, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(item.vertices.length / 3 * 2), 2));
    geometry.computeVertexNormals();
    part(material, geometry, { ...options, uv: 'keep' });
    geometry.dispose();
  }
}

export function emitLandmarkParts(parts, matrix, base = 0, outline) {
  for (const item of parts) emitPart(item, matrix, base, outline);
}

/** Build the same world-space, per-material batches used by other streamed landmarks. */
export function buildLandmarkPackage(definition, { terrain = groundY, footprints = FP, prepareMaterials, onlyGroup } = {}) {
  if (definition.church) return buildPaintedChurch(definition, { terrain, onlyGroup, emitParts: emitLandmarkParts });
  if (onlyGroup !== undefined && !definition.groups.some(group => group.name === onlyGroup)) {
    throw new RangeError('Unknown landmark group ' + onlyGroup);
  }
  initShared();
  if (definition.materialLibrary) {
    if (!prepareMaterials) throw new TypeError('Missing landmark material library ' + definition.materialLibrary);
    prepareMaterials();
  }
  for (const { key, scale, texture, roughness } of definition.materials) {
    const [width, height] = texture?.size ?? [0, 0];
    defMat(key, width, height, scale, texture ? (g, w, h) => paintSurface(g, w, h, texture) : null,
      roughness === undefined ? {} : { roughness });
  }
  const outline = definition.footprint ? pairsOf(footprints[definition.footprint].p) : null;
  const base = elevation(definition.elevation, terrain, undefined, outline);
  begin(base);
  if (definition.layout?.type === 'shoreline') {
    const groups = new Map(definition.groups.map(group => [group.name, group.parts ?? definition.components[group.component]]));
    const cabin = definition.layout.pattern === 'cabins' ? definition.shoreProfile.cabin : null;
    if (cabin) prepareCabinMaterials(cabin);
    for (const { name, matrix, cabin: appearance } of shorelineFrames(definition, terrain)) {
      if (onlyGroup !== undefined && name !== onlyGroup) continue;
      const parts = groups.get(name);
      if (appearance) {
        const geometry = cabinGeometry(cabin);
        const [walls, roof] = parts;
        part(walls.material, geometry.wall[appearance.plate], { M: matrix, c: appearance.wallTint, uv: 'keep', noao: walls.noAo });
        part(roof.material, geometry.roof, { M: matrix, c: appearance.roofTint, uv: 'keep', noao: roof.noAo });
      } else emitLandmarkParts(parts, matrix, base, outline);
    }
    return end(definition.placement.renderName);
  }
  const frames = makeFrames(definition, terrain, base, outline);
  for (const [index, group] of definition.groups.entries()) {
    if (onlyGroup !== undefined && group.name !== onlyGroup) continue;
    const { matrix } = frames[index];
    emitLandmarkParts(group.parts ?? definition.components[group.component], matrix, base, outline);
  }
  return end(definition.placement.renderName);
}

/** Resolve a stable package ID into the existing tile placement and build contract. */
export function getLandmarkPackage(id, variant) {
  const definition = packages.get(id);
  if (!definition) throw new RangeError('Unknown landmark package ' + id);
  if (variant === undefined) return definition;
  const overrides = definition.variants?.[variant];
  if (!overrides) throw new RangeError('Unknown landmark package variant ' + id + ':' + variant);
  return { ...definition, ...overrides };
}

export function landmarkPackage(id, options = {}) {
  const definition = getLandmarkPackage(id, options.variant);
  const { placement, footprint } = definition;
  let origin = placement.origin;
  if (origin === 'footprint-centroid') {
    const points = pairsOf(FP[footprint].p);
    origin = points.reduce(([x, z], point) =>
      [x + point[0] / points.length, z + point[1] / points.length], [0, 0]);
  }
  const [x, z] = origin;
  const descriptor = { name: placement.name, x, z, radius: placement.radius,
    skipIds: placement.skipIds ?? (footprint ? [FP[footprint].id] : []),
    build: () => buildLandmarkPackage(definition, options) };
  // The world wall grid annotates each segment with its terrain-dependent top.
  if (placement.walls) descriptor.walls = placement.walls.map(segment => segment.slice());
  return descriptor;
}

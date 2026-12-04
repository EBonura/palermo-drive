import * as THREE from 'three';
import { emitArchitecturalPart, emitPassagePart, passageWalls } from './passage-parts.js';
import { preparePassagePalaceMaterials } from './cuto-materials.js';
import { architectureArchGeometry, archInfillShape, pointedArchBand } from '../architecture/generators.js';
import { entries } from '../engine/assets/compiled.js';
import { FP } from '../landmark-footprints.js';
import { buildPaintedChurch, paintedChurchFrames } from './painted-church.js';
import { buildFacadePalace, facadePalaceFrames } from './facade-palace.js';
import {
  begin, box, bx, cone, cyl, defMat, end, extrude, frame, groundY, initShared, lathe, mul, noiseDots, obb, paintAshlar, pairsOf, panel, part, prism, rail, rotY, shell, sphere, streaks, tr,
} from '../lmc-kit.js';
import { tubeGeometry } from '../geometry/tube.js';
import { cabinGeometry, prepareCabinMaterials } from './shore-cabin.js';
import { shorelineFrames } from './shoreline.js';
import { prepareSeafrontMaterials } from './coastal-materials.js';
import { coastalMaterialKeys, emitCoastalGroup } from './coastal-placement.js';
import { prepareHistoricGateMaterials } from './historic-gate-materials.js';
import { prepareRoundTwoGateMaterials } from './round-two-gate-materials.js';
import { sculpturalPartEmitters } from './sculptural-parts.js';
import { defRubble, emitRubblePart } from './ruined-masonry.js';
import { prepareTowerArchMaterials } from './tower-arch-materials.js';

const packages = new Map(entries.filter(({ definition }) => definition.category === 'landmark' && definition.generator === 'package')
  .map(({ definition }) => [definition.id, definition]));
const sourceGeometry = new WeakMap();

function cachedGeometry(recipe, create) {
  if (!sourceGeometry.has(recipe)) sourceGeometry.set(recipe, create());
  return sourceGeometry.get(recipe);
}

function paintSurface(g, width, height, { fill, ashlar, noise, marks, bands, streaks: stains, label }, scale) {
  if (ashlar) {
    const { course, block, stone, joint, seed, jointWidth, variation } = ashlar;
    paintAshlar(g, width, height, ...scale, course, block, stone, joint, seed, jointWidth, variation);
  } else {
    g.fillStyle = fill;
    g.fillRect(0, 0, width, height);
  }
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

function terrainProfile(regions, terrain, outline) {
  const ranges = new Map();
  function range(name) {
    if (!ranges.has(name)) {
      const region = regions[name];
      const points = region === 'footprint' ? outline : Array.isArray(region) ? region : [...outline, ...region.include];
      const heights = points.map(point => terrain(...point));
      ranges.set(name, { low: Math.min(...heights), high: Math.max(...heights) });
    }
    return ranges.get(name);
  }
  return {
    terrain,
    elevation(spec, base) {
      let y;
      if (spec.region) {
        const { low, high } = range(spec.region);
        y = spec.fraction === 0 ? low : spec.fraction === 1 ? high : low + (high - low) * spec.fraction;
      } else y = spec.base ? base : spec.footprint ? Math.max(...outline.map(point => terrain(...point)))
        : spec.height ?? terrain(...spec.terrain);
      if (Array.isArray(spec.offset)) return spec.offset.reduce((height, shift) => height + shift, y);
      return spec.offset === undefined ? y : y + spec.offset;
    },
    span(name) {
      const { low, high } = range(name);
      return high - low;
    },
  };
}

function worldFrame(spec, profile, base, outline) {
  if (!spec) return undefined;
  if (spec === 'footprint-obb') {
    const bounds = obb(outline);
    return frame(bounds.cx, base, bounds.cz, bounds.vx, bounds.vz);
  }
  const [x, z] = spec.origin;
  const matrix = frame(x, profile.elevation(spec.elevation, base), z, ...spec.normal);
  if (!spec.local) return matrix;
  const offset = tr(...spec.local.at);
  let placed;
  if (spec.local.yaw === undefined) placed = mul(matrix, offset);
  else {
    const rotation = rotY(spec.local.yaw);
    placed = mul(matrix, spec.local.offsetInParent ? mul(offset, rotation) : mul(rotation, offset));
  }
  if (spec.local.inset) {
    const { at, pitch, turn } = spec.local.inset;
    const position = tr(...at);
    if (turn) {
      const pivot = tr(...turn.pivot);
      const reverse = tr(...turn.pivot.map(value => -value));
      return mul(mul(placed, position), mul(pivot, mul(rotY(turn.yaw), reverse)));
    }
    return mul(placed, pitch === undefined ? position : mul(position, new THREE.Matrix4().makeRotationX(pitch)));
  }
  return placed;
}

function makeFrames(definition, profile, base, outline) {
  let footprintFrame;
  return definition.groups.map(({ name, frame: placement }) => ({
    name,
    matrix: placement === 'footprint-obb' ? (footprintFrame ??= worldFrame(placement, profile, base, outline))
      : worldFrame(placement, profile, base, outline),
  }));
}

export function landmarkPackageFrames(definition, { terrain = groundY, footprints = FP } = {}) {
  if (definition.church) return paintedChurchFrames(definition, terrain);
  if (definition.palace) return facadePalaceFrames(definition, terrain);
  const outline = definition.footprint ? pairsOf(footprints[definition.footprint].p) : null;
  const profile = terrainProfile(definition.terrainRegions, terrain, outline);
  const base = profile.elevation(definition.elevation);
  let frames = makeFrames(definition, profile, base, outline);
  if (definition.layout?.type === 'shoreline') {
    const first = new Map();
    for (const { name, matrix } of shorelineFrames(definition, terrain)) {
      if (!first.has(name)) first.set(name, matrix);
      if (first.size === frames.length) break;
    }
    frames = frames.map(({ name }) => ({ name, matrix: first.get(name) }));
  }
  return frames.map(({ name, matrix }, index) => {
    const coastal = definition.groups[index].coastal;
    const result = { name, matrix: (matrix ?? new THREE.Matrix4()).toArray() };
    if (coastal) result.materials = coastalMaterialKeys(coastal, definition.coastalGroups[coastal]);
    return result;
  });
}

function emitPart(item, matrix, base, outline, profile) {
  if (item.kind === 'architecture') return emitArchitecturalPart(item, matrix);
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
    options.p = [x, item.atElevation ? profile.elevation(item.atElevation, base) : matrix ? y : base + y, z];
  }
  const { material } = item;
  if (item.kind === 'interior-vault' || item.kind === 'arch-panel' || item.kind === 'ground-grid') {
    emitPassagePart(item, options, profile?.terrain);
  } else if (item.kind === 'rock-outcrop' || item.kind === 'ruined-wall' || item.kind === 'rubble-apron') {
    emitRubblePart(item, spec => profile.elevation(spec, base), profile.terrain);
  } else if (Object.prototype.hasOwnProperty.call(sculpturalPartEmitters, item.kind)) {
    sculpturalPartEmitters[item.kind](item, options);
  } else if (item.kind === 'bounds') {
    const { count = 1, dx = 0 } = item.repeat ?? {};
    const [left, right, y0, top, near, far] = item.bounds;
    const bottom = item.bottomElevation ? profile.elevation(item.bottomElevation, base) - (matrix?.elements[13] ?? 0) + y0 : y0;
    for (let i = 0; i < count; i++) {
      const shift = i ? i * dx : 0;
      bx(material, matrix, i ? left + shift : left, i ? right + shift : right, bottom, top, near, far, options);
    }
  } else if (item.kind === 'box') {
    if (!item.ring) box(material, ...item.size, options);
    else {
      const [x, y, z] = options.p;
      const { radius, count, omit = [] } = item.ring;
      for (let index = 0; index < count; index++) {
        if (omit.includes(index)) continue;
        const angle = index * 2 * Math.PI / count;
        box(material, ...item.size, { ...options, p: [x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius], ry: -angle + Math.PI / 2 });
      }
    }
  } else if (item.kind === 'panel') {
    if (item.centered) {
      const geometry = cachedGeometry(item, () => new THREE.PlaneGeometry(1, 1));
      part(material, geometry, { ...options, s: [...item.size, 1], uv: 'keep', noao: item.noAo !== false });
    } else panel(material, ...item.size, options);
  } else if (item.kind === 'prism') {
    const [bottom, top] = item.vertical;
    if (item.uvHeight !== undefined) options.uvo = [0, -base / item.uvHeight];
    const resolve = value => typeof value === 'number' ? base + value : profile.elevation(value, base);
    prism(material, item.plan ?? outline, resolve(bottom), resolve(top), options);
  } else if (item.kind === 'shell') {
    const lo = item.foundation ? profile.elevation(item.foundation, base) : undefined;
    shell(material, outline, [], base + (item.bottom ?? 0), item.height, { roof: item.roofTint, cc: item.corniceTint, lo });
  } else if (item.kind === 'lathe') {
    lathe(material, item.profile, item.segments, { ...options, t0: item.start, tl: item.sweep });
  } else if (item.kind === 'tube') {
    part(material, cachedGeometry(item, () => tubeGeometry(item.points, item.radius)), options);
  } else if (item.kind === 'cylinder') {
    const { upper, lower, height, segments, open, localBase, stretch } = item;
    const cylinderHeight = stretch ? height + profile.span(stretch.region) + stretch.padding : height;
    if (item.axis === 'z') {
      const axis = mul(tr(...options.p), new THREE.Matrix4().makeRotationX(Math.PI / 2));
      options.M = matrix ? mul(matrix, axis) : axis;
      delete options.p;
    }
    if (localBase === undefined) cyl(material, upper, lower, cylinderHeight, segments, { ...options, open });
    else {
      const geometry = cachedGeometry(item, () => new THREE.CylinderGeometry(upper, lower, height, segments, 1, open)
        .translate(0, localBase + height / 2, 0));
      part(material, geometry, options);
    }
  } else if (item.kind === 'sphere') {
    sphere(material, item.radius, { ...options, seg: item.segments, ky: item.yScale, kz: item.zScale });
  } else if (item.kind === 'cone') {
    cone(material, item.radius, item.height, item.segments, options);
  } else if (item.kind === 'rail') {
    rail(matrix, ...item.size, options);
  } else if (item.kind === 'arch-relief') {
    extrude(material, archInfillShape(new THREE.Shape(), item.width, item.height), item.depth, { ...options, cs: item.segments });
  } else if (item.kind === 'profile-panel') {
    const shape = new THREE.Shape(item.outline.map(point => new THREE.Vector2(...point)));
    shape.closePath();
    const geometry = new THREE.ShapeGeometry(shape, item.segments);
    const placement = item.yaw === undefined ? options : {
      ...options, M: matrix ? mul(matrix, mul(tr(...item.at), rotY(item.yaw))) : mul(tr(...options.p), rotY(item.yaw)),
      p: undefined, ry: undefined,
    };
    part(material, geometry, { ...placement, uv: 'keep' });
    geometry.dispose();
  } else if (item.kind === 'notched-wall') {
    const [left, right, spring, apex] = item.opening;
    const [west, east, lintel] = item.door;
    const control = spring + (apex - spring) * item.control;
    const shape = new THREE.Shape().moveTo(item.left, item.bottom);
    for (const point of item.crest) shape.lineTo(...point);
    shape.lineTo(right, item.bottom);
    shape.lineTo(right, spring);
    shape.quadraticCurveTo(right, control, (left + right) / 2, apex);
    shape.quadraticCurveTo(left, control, left, spring);
    shape.lineTo(left, item.bottom);
    shape.lineTo(east, item.bottom);
    shape.lineTo(east, lintel);
    shape.lineTo(west, lintel);
    shape.lineTo(west, item.bottom);
    shape.closePath();
    if (item.depth !== undefined) extrude(material, shape, item.depth, { ...options, cs: item.segments });
    else {
      const geometry = new THREE.ShapeGeometry(shape, item.segments);
      part(material, geometry, { ...options, uv: 'keep' });
      geometry.dispose();
    }
  } else if (item.kind === 'hip-roof') {
    const points = [
      ...item.eaves.map(([x, z]) => [x, base + item.eaveHeight, z]),
      ...item.ridge.map(([x, z]) => [x, base + item.ridgeHeight, z]),
    ];
    const positions = [];
    for (const face of item.faces) for (let i = 1; i + 1 < face.length; i++) {
      const [a, b, c] = [points[face[0]], points[face[i]], points[face[i + 1]]];
      const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0;
      positions.push(...a, ...(up ? b : c), ...(up ? c : b));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(positions.length / 3 * 2), 2));
    geometry.computeVertexNormals();
    part(material, geometry, options);
    geometry.dispose();
  } else if (item.kind === 'plan-cap') {
    const shape = new THREE.Shape(item.plan.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geometry = new THREE.ShapeGeometry(shape);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, profile.elevation(item.elevation, base), 0);
    part(material, geometry, options);
    geometry.dispose();
  } else if (item.kind === 'arched-wall' || item.kind === 'pointed-band' || item.kind === 'vault') {
    let geometry;
    if (item.kind === 'arched-wall') {
      geometry = architectureArchGeometry(THREE, item);
      if (item.uvScale) options.uv = 'keep';
    } else if (item.kind === 'pointed-band') geometry = pointedArchBand(THREE, item.radius, item.outer, item.spring, item.segments);
    else {
      geometry = new THREE.CylinderGeometry(item.radius, item.radius, item.depth, item.segments, 1, true, 0, Math.PI);
      geometry.rotateZ(Math.PI / 2);
      geometry.rotateY(Math.PI / 2);
      geometry.translate(0, item.spring, 0);
    }
    part(material, geometry, options);
    geometry.dispose();
  } else {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(item.vertices, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(item.vertices.length / 3 * 2), 2));
    geometry.computeVertexNormals();
    part(material, geometry, { ...options, uv: 'keep' });
    geometry.dispose();
  }
}

export function emitLandmarkParts(parts, matrix, base = 0, outline, profile) {
  for (const item of parts) emitPart(item, matrix, base, outline, profile);
}

/** Build the same world-space, per-material batches used by other streamed landmarks. */
export function buildLandmarkPackage(definition, { terrain = groundY, footprints = FP, prepareMaterials, onlyGroup } = {}) {
  if (definition.church) return buildPaintedChurch(definition, { terrain, footprints, onlyGroup, emitParts: emitLandmarkParts });
  if (definition.palace) return buildFacadePalace(definition, { terrain, footprints, onlyGroup, emitParts: emitLandmarkParts });
  if (onlyGroup !== undefined && !definition.groups.some(group => group.name === onlyGroup)) {
    throw new RangeError('Unknown landmark group ' + onlyGroup);
  }
  initShared();
  if (definition.materialLibrary === 'coastal-facades') prepareSeafrontMaterials();
  else if (definition.materialLibrary === 'cut-through-palace') preparePassagePalaceMaterials(definition);
  else if (definition.materialLibrary === 'round-two-gates') prepareRoundTwoGateMaterials();
  else if (definition.materialLibrary === 'ruined-masonry') defRubble();
  else if (definition.materialLibrary === 'tower-arches') prepareTowerArchMaterials();
  else if (definition.materialLibrary === 'historic-gate') prepareHistoricGateMaterials();
  else if (definition.materialLibrary) {
    if (!prepareMaterials) throw new TypeError('Missing landmark material library ' + definition.materialLibrary);
    prepareMaterials();
  }
  for (const { key, scale, texture, roughness, doubleSided } of definition.materials) {
    const [width, height] = texture?.size ?? [0, 0];
    const options = roughness === undefined ? {} : { roughness };
    if (doubleSided) options.side = THREE.DoubleSide;
    defMat(key, width, height, scale, texture ? (g, w, h) => paintSurface(g, w, h, texture, scale) : null, options);
  }
  const outline = definition.footprint ? pairsOf(footprints[definition.footprint].p) : null;
  const profile = terrainProfile(definition.terrainRegions, terrain, outline);
  const base = profile.elevation(definition.elevation);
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
      } else emitLandmarkParts(parts, matrix, base, outline, profile);
    }
    return end(definition.placement.renderName);
  }
  const frames = makeFrames(definition, profile, base, outline);
  for (const [index, group] of definition.groups.entries()) {
    if (onlyGroup !== undefined && group.name !== onlyGroup) continue;
    const { matrix } = frames[index];
    if (group.coastal) {
      const data = definition.coastalGroups[group.coastal];
      emitCoastalGroup(group.coastal, data, {
        base, outline, terrain, emitParts: emitLandmarkParts,
        lampParts: () => getLandmarkPackage(data.lampAsset).components[data.lampComponent],
      });
    } else emitLandmarkParts(group.parts ?? definition.components[group.component], matrix, base, outline, profile);
  }
  const result = end(definition.placement.renderName);
  if (definition.solids && onlyGroup === undefined) {
    result.userData.solids = definition.solids.map(solid => [solid.plan.flat(), null, profile.elevation(solid.top, base)]);
  }
  return result;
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
  const { footprint } = definition;
  const placement = options.passage ? definition.centro?.passage : definition.placement;
  if (!placement || (definition.centro && !options.passage)) throw new TypeError('Expected a city landmark or a central passage ' + id);
  let origin = placement.origin;
  if (origin === 'footprint-centroid') {
    const points = pairsOf(FP[footprint].p);
    origin = points.reduce(([x, z], point) =>
      [x + point[0] / points.length, z + point[1] / points.length], [0, 0]);
  }
  const [x, z] = origin;
  const descriptor = { name: placement.name, x, z, radius: placement.radius,
    skipIds: placement.skipIds ?? (footprint ? [FP[footprint].id] : []),
    build: options.passage ? () => null : () => buildLandmarkPackage(definition, options) };
  // The world wall grid annotates each segment with its terrain-dependent top.
  if (placement.dropWalls) descriptor.dropWalls = [...placement.dropWalls];
  if (placement.walls) descriptor.walls = placement.walls.map(segment => segment.slice());
  else if (definition.passage) descriptor.walls = passageWalls(definition.passage);
  return descriptor;
}

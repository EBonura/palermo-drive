export const MAX_ARCHITECTURE_SUPPORTS = 256;

function finishStyle({ tint, noAo }) {
  const options = {};
  if (tint !== undefined) options.c = tint;
  if (noAo !== undefined) options.noao = noAo;
  return options;
}

function column({ axisDepth, base, shaft, capital }, sink, x) {
  for (const section of [...base, shaft, ...capital]) {
    const options = finishStyle(section);
    if (section.kind === 'box') {
      const { width, bottom, top, depth } = section;
      sink.box(section.material, x - width / 2, x + width / 2, bottom, top, ...depth, options);
    } else {
      const { upperRadius, lowerRadius, height, segments, bottom, yaw } = section;
      options.p = [x, bottom, axisDepth];
      if (yaw !== undefined) options.ry = yaw;
      sink.cylinder(section.material, upperRadius, lowerRadius, height, segments, options);
    }
  }
}

/** Clockwise aperture path. A caller can keep its own wall, projection and vault. */
export function archOpeningPath(path, radius, spring, x = 0, bottom = 0, pointed = false, crown = spring + radius, apex) {
  path.moveTo(x - radius, bottom);
  path.lineTo(x - radius, spring);
  if (pointed) {
    const control = spring + radius * 0.75;
    path.quadraticCurveTo(x - radius, control, x, apex ?? crown + radius * 0.45);
    path.quadraticCurveTo(x + radius, control, x + radius, spring);
  } else path.absarc(x, spring, radius, Math.PI, 0, true);
  path.lineTo(x + radius, bottom);
  path.lineTo(x - radius, bottom);
  return path;
}

export function architectureArchGeometry(THREE, profile, x = 0) {
  const { wall: [left, right, height], radius, spring, bottom, pointed, depth, segments = 14, apex } = profile;
  const shape = new THREE.Shape();
  shape.moveTo(x + left, 0);
  shape.lineTo(x + right, 0);
  shape.lineTo(x + right, height);
  shape.lineTo(x + left, height);
  shape.lineTo(x + left, 0);
  shape.holes.push(archOpeningPath(new THREE.Path(), radius, spring, x, bottom, pointed, undefined, apex));
  return depth ? new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: segments })
    : new THREE.ShapeGeometry(shape, segments);
}

export function pointedArchBand(THREE, radius, outer, spring, segments) {
  const shape = new THREE.Shape();
  shape.moveTo(-outer, 0);
  shape.lineTo(-outer, spring);
  shape.quadraticCurveTo(-outer, spring + outer * 0.75, 0, spring + outer * 1.45);
  shape.quadraticCurveTo(outer, spring + outer * 0.75, outer, spring);
  shape.lineTo(outer, 0);
  shape.lineTo(radius, 0);
  shape.lineTo(radius, spring);
  shape.quadraticCurveTo(radius, spring + radius * 0.75, 0, spring + radius * 1.45);
  shape.quadraticCurveTo(-radius, spring + radius * 0.75, -radius, spring);
  shape.lineTo(-radius, 0);
  shape.lineTo(-outer, 0);
  return new THREE.ShapeGeometry(shape, segments);
}

function arch(profile, sink, x) {
  sink.arch(profile.material, profile, x);
}

/** Closed arch silhouette used for glazing, doors and contrasting surrounds. */
export function archInfillShape(shape, width, height) {
  const radius = width / 2;
  shape.moveTo(-radius, 0);
  shape.lineTo(radius, 0);
  shape.lineTo(radius, height - radius);
  shape.absarc(0, height - radius, radius, 0, Math.PI, false);
  shape.lineTo(-radius, 0);
  return shape;
}

function archedInfill({ layers }, sink, x, { y = 0, z = 0 } = {}) {
  for (const layer of layers) {
    const [dx, dy, dz] = layer.offset ?? [0, 0, 0];
    sink.archedPanel(layer.material, layer.width, layer.height, layer.depth, {
      ...finishStyle(layer), p: [x + dx, y + dy, z + dz], cs: layer.segments,
    });
  }
}

export function gableEndShape(shape, width, rise) {
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, rise);
  shape.lineTo(-width / 2, 0);
  return shape;
}

/** Slab and end order matches the landmark kit's world-space material bins. */
export function emitGableRoof(profile, sink, x = 0) {
  const { width, depth, eave, rise, overhang, thickness, endThickness, roof, wall } = profile;
  const run = width / 2 + overhang, length = Math.hypot(run, rise), angle = Math.atan2(rise, run);
  for (const side of [-1, 1]) {
    sink.roofSlab(roof.material, length, thickness, depth + overhang * 2, {
      ...finishStyle(roof), p: [side * run / 2 + x, eave + rise / 2, -depth / 2 * 0],
      rz: -side * angle, noao: true, uv: 'world',
    });
  }
  for (const z of [-depth / 2, depth / 2 - endThickness]) {
    sink.gableEnd(wall.material, width, rise, endThickness, { ...finishStyle(wall), p: [x, eave, z] });
  }
}

export function balconyBracketShape(THREE, depth, height) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(depth, height);
  shape.lineTo(0, height);
  shape.closePath();
  return shape;
}

function balcony(profile, sink, x, placement = {}) {
  const { slab, moulding, corbels, brackets, rail } = profile;
  const {
    left = x - profile.width / 2, right = x + profile.width / 2, y = 0,
    depth = profile.depth, railHeight = profile.railHeight, corbels: supports = Boolean(corbels),
  } = placement;
  const centered = placement.left === undefined && placement.right === undefined;
  const length = centered ? profile.width : right - left;
  const center = centered ? x : (left + right) / 2;
  const supportCount = supports && corbels ? Math.max(2, Math.round(length / corbels.spacing)) : 0;
  if (!Number.isFinite(supportCount) || supportCount > MAX_ARCHITECTURE_SUPPORTS) {
    throw new RangeError('Balcony exceeds the support limit');
  }
  sink.box(slab.material, left, right, y - slab.thickness, y, 0, depth, finishStyle(slab));
  if (moulding) {
    sink.box(moulding.material, left + moulding.inset, right - moulding.inset,
      y - moulding.drop, y - slab.thickness, 0, depth - moulding.frontInset, finishStyle(moulding));
  }
  if (supportCount) {
    const n = supportCount;
    for (let i = 0; i < n; i++) {
      const center = left + corbels.edgeInset + (length - 2 * corbels.edgeInset) * (i / (n - 1));
      sink.box(corbels.material, center - corbels.halfWidth, center + corbels.halfWidth,
        y - corbels.drop, y - (moulding?.drop ?? slab.thickness), 0, depth * corbels.depthRatio, finishStyle(corbels));
    }
  }
  if (brackets) {
    const offsets = brackets.innerPair ? [-1, -brackets.innerPair, brackets.innerPair, 1] : [-1, 1];
    for (const offset of offsets) {
      const position = center + offset * (length / 2 - brackets.edgeInset);
      sink.bracket(brackets.material, position, y - slab.thickness - brackets.height,
        brackets.width, brackets.height, depth * brackets.depthRatio, finishStyle(brackets));
    }
  }
  const sideInset = rail.sideInset ?? rail.inset;
  const side = depth - rail.inset;
  sink.panel(rail.material, length, railHeight, {
    p: [center, y, side], uvk: [length / rail.repeatLength, 1],
  });
  for (const sign of [-1, 1]) {
    const sideX = centered ? center + sign * (length / 2 - sideInset) : sign < 0 ? left + sideInset : right - sideInset;
    sink.panel(rail.material, side, railHeight, {
      p: [sideX, y, side / 2], ry: sign * Math.PI / 2, uvk: [side / rail.repeatLength, 1],
    });
  }
}

function stairs(profile, sink, x, placement = {}) {
  const { material, flights = [], landing, layered, tints, noAo } = profile;
  const { base = profile.base } = placement;
  const offset = value => x === 0 ? value : x + value;
  const styleAt = i => finishStyle({ tint: tints[i % tints.length], noAo });
  for (const { left, right, startY, startZ, rise, run, count } of flights) {
    for (let i = 0; i < count; i++) {
      const current = startZ - run * i, next = startZ - run * (i + 1);
      sink.box(material, offset(left), offset(right), base, startY + rise * (i + 1),
        Math.min(current, next), Math.max(current, next), styleAt(i));
    }
  }
  if (layered) {
    const { left, right, top, lip, startZ, run, spread, count } = layered;
    for (let i = 0; i < count; i++) {
      const edge = spread * (i / count);
      sink.box(material, offset(left - edge), offset(right + edge), base,
        top * (1 - (i + 1) / (count + 1)) + lip, startZ, startZ + run * (i + 1), styleAt(i));
    }
  }
  if (landing) {
    sink.box(material, offset(landing.left), offset(landing.right), base,
      landing.top, landing.near, landing.far, styleAt(0));
  }
}

function moulding(profile, sink, x, placement = {}) {
  const { left = x - profile.width / 2, right = x + profile.width / 2, frontOffset = 0 } = placement;
  for (const section of profile.sections) {
    const { material, extend = 0, bottom, top, back, front, followFacade } = section;
    sink.box(material, left - extend, right + extend, bottom, top, back,
      followFacade ? frontOffset + front : front, finishStyle(section));
  }
  const { brackets } = profile;
  if (!brackets) return;
  const { material, start, endInset, spacing, bottom, width, height, depth, followFacade } = brackets;
  const limit = right - endInset;
  if (!Number.isFinite(limit) || (limit - (left + start)) / spacing > MAX_ARCHITECTURE_SUPPORTS) {
    throw new RangeError('Cornice exceeds the support limit');
  }
  const options = finishStyle(brackets);
  if (followFacade) options.z = frontOffset;
  for (let position = left + start; position < limit; position += spacing) {
    sink.bracket(material, position, bottom, width, height, depth, options);
  }
}

const emitters = Object.freeze({
  column, arch, balcony, stairs, moulding, 'arched-infill': archedInfill, 'gable-roof': emitGableRoof,
});

export function isArchitectureGenerator(name) {
  return Object.prototype.hasOwnProperty.call(emitters, name);
}

/** Emit ordered, local geometry commands. The sink owns projection, resources and batching. */
export function emitArchitecture(definition, sink, x = 0, placement) {
  if (!isArchitectureGenerator(definition.generator)) throw new RangeError('Unknown architecture generator: ' + definition.generator);
  emitters[definition.generator](definition.profile, sink, x, placement);
}

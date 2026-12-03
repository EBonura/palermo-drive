import {
  GEOMETRIC_STANDARD,
  buildExtrudedProfile,
  buildChamferedBox,
  mergeIndexedGeometries,
  boundsRectProfile,
} from '../geometry/parametric-geometry.js';
import { createSocket, solveSocketConstraint, verifySocketAlignment } from '../geometry/sockets.js';
import { createColliderShape, transformColliderShape } from '../physics/collision-foundation.js';
import { resolveSurfaceMaterial } from '../texture-engine.js';

function applyMatrixToGeo(geo, matrix) {
  if (!geo || !matrix) return geo;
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

export function createWallWithOpenings(THREE, spec = {}) {
  const width = spec.width ?? 4.0;
  const height = spec.height ?? 3.4;
  const thickness = spec.thickness ?? 0.32;
  const openings = spec.openings ?? [];
  const surface = spec.surface ?? 'concrete';
  const color = spec.color ?? 0xcfc2aa;
  const accessible = spec.colliderMode === 'accessible';

  const outer = boundsRectProfile(0, width, 0, height);
  const holes = [];
  const sockets = {};

  for (let i = 0; i < openings.length; i++) {
    const op = openings[i];
    const x0 = op.x;
    const x1 = op.x + op.width;
    const y0 = op.y;
    const y1 = op.y + op.height;
    if (x0 <= 0.02 || x1 >= width - 0.02 || y1 >= height - 0.02) {
      // Clamp/inset only if someone forgot wall margin; door touching y=0 splits nicely into outer notch or uses 0.01 threshold
      const safeY0 = Math.max(0.01, y0);
      if (op.kind === 'door' && y0 <= 0.01) {
        // Keep floor open only if requested via notch, else insert sill below
      }
      if (safeY0 < y1 && x0 < x1) {
        holes.push(boundsRectProfile(x0, x1, safeY0, y1));
      }
    } else {
      holes.push(boundsRectProfile(x0, x1, y0, y1));
    }

    const sName = op.id || `${op.kind || 'opening'}-${i}`;
    sockets[sName] = createSocket({
      name: sName,
      position: [(x0 + x1) * 0.5, (y0 + y1) * 0.5, 0],
      normal: [0, 0, 1],
      up: [0, 1, 0],
      role: 'aperture',
    });
  }

  // If any opening touches bottom floor (y <= 0.01, e.g. ground door), carve clean U-shaped outer contour when single door,
  // or cleanly handle polygonal outer boundary.
  let wallOuter = outer;
  let wallHoles = holes;
  const floorDoors = openings
    .filter((o) => o.y <= 0.01 && o.height > 0.2)
    .sort((a, b) => a.x - b.x);
  if (floorDoors.length > 0 && openings.every((o) => o.y <= 0.01)) {
    // Exact U/comb polygon along floor y = 0 so walkable doorway reaches y = 0 with zero threshold lip!
    const pts = [[0, 0]];
    for (const d of floorDoors) {
      pts.push([d.x, 0], [d.x, d.height], [d.x + d.width, d.height], [d.x + d.width, 0]);
    }
    pts.push([width, 0], [width, height], [0, height]);
    wallOuter = pts;
    wallHoles = [];
  }

  const geometry = buildExtrudedProfile(THREE, wallOuter, {
    depth: thickness,
    holes: wallHoles,
    centerZ: true,
    color,
    surface,
  });

  // Collider envelope: either fast solid block or pier-split accessible envelope
  let collider;
  if (!accessible || openings.length === 0) {
    collider = createColliderShape('box', {
      center: [width * 0.5, height * 0.5, 0],
      halfExtents: [width * 0.5, height * 0.5, thickness * 0.5],
      surface,
      layer: 'building',
      mode: 'solid',
    });
  } else {
    const shapes = [];
    const sorted = [...openings].sort((a, b) => a.x - b.x);
    let cursorX = 0;
    for (const op of sorted) {
      if (op.x > cursorX + 0.02) {
        const w = op.x - cursorX;
        shapes.push(createColliderShape('box', {
          center: [cursorX + w * 0.5, height * 0.5, 0],
          halfExtents: [w * 0.5, height * 0.5, thickness * 0.5],
          surface,
          layer: 'building',
        }));
      }
      if (op.y > 0.02) {
        shapes.push(createColliderShape('box', {
          center: [op.x + op.width * 0.5, op.y * 0.5, 0],
          halfExtents: [op.width * 0.5, op.y * 0.5, thickness * 0.5],
          surface,
          layer: 'building',
        }));
      }
      const topH = height - (op.y + op.height);
      if (topH > 0.02) {
        shapes.push(createColliderShape('box', {
          center: [op.x + op.width * 0.5, op.y + op.height + topH * 0.5, 0],
          halfExtents: [op.width * 0.5, topH * 0.5, thickness * 0.5],
          surface,
          layer: 'building',
        }));
      }
      cursorX = op.x + op.width;
    }
    if (cursorX < width - 0.02) {
      const w = width - cursorX;
      shapes.push(createColliderShape('box', {
        center: [cursorX + w * 0.5, height * 0.5, 0],
        halfExtents: [w * 0.5, height * 0.5, thickness * 0.5],
        surface,
        layer: 'building',
      }));
    }
    collider = createColliderShape('compound', { shapes, surface, layer: 'building', mode: 'accessible' });
  }

  return {
    geometry,
    collider,
    sockets,
    surface: resolveSurfaceMaterial(surface).descriptor,
  };
}

export function createWindowUnit(THREE, spec = {}) {
  const width = spec.width ?? 1.2;
  const height = spec.height ?? 1.8;
  const frameDepth = spec.frameDepth ?? 0.14;
  const frameThickness = spec.frameThickness ?? 0.06;
  const sillDepth = spec.sillDepth ?? (frameDepth + 0.08);
  const colorFrame = spec.colorFrame ?? 0x4a382b;
  const colorGlass = spec.colorGlass ?? 0x89a9b8;

  const hw = width * 0.5, hh = height * 0.5;
  const outer = boundsRectProfile(-hw, hw, -hh, hh);
  const inner = boundsRectProfile(-hw + frameThickness, hw - frameThickness, -hh + frameThickness, hh - frameThickness);

  const frameGeo = buildExtrudedProfile(THREE, outer, {
    depth: frameDepth,
    holes: [inner],
    centerZ: true,
    color: colorFrame,
    materialIndex: 0,
  });

  const paneW = width - frameThickness * 2;
  const paneH = height - frameThickness * 2;
  const paneGeo = buildChamferedBox(THREE, {
    width: paneW,
    height: paneH,
    depth: 0.016,
    bevel: 0,
    color: colorGlass,
    materialIndex: 1,
  });

  const sillGeo = buildChamferedBox(THREE, {
    width: width + 0.08,
    height: 0.05,
    depth: sillDepth,
    bevel: 0.004,
    color: 0xbcb3a2,
    materialIndex: 0,
  });
  const sillPos = sillGeo.attributes.position;
  for (let i = 0; i < sillPos.count; i++) {
    sillPos.array[i * 3 + 1] += -hh - 0.025;
    sillPos.array[i * 3 + 2] += 0.03;
  }

  const geometry = mergeIndexedGeometries(THREE, [frameGeo, paneGeo, sillGeo]);
  const mountSocket = createSocket({
    name: 'mount',
    position: [0, 0, 0],
    normal: [0, 0, -1],
    up: [0, 1, 0],
    role: 'attachment',
  });

  const collider = createColliderShape('box', {
    center: [0, 0, 0],
    halfExtents: [hw, hh, frameDepth * 0.5],
    surface: 'glass',
    layer: 'building',
  });

  return {
    geometry,
    collider,
    sockets: { mount: mountSocket },
    materials: [
      resolveSurfaceMaterial({ family: 'wood', color: colorFrame }).descriptor,
      resolveSurfaceMaterial({ family: 'glass', color: colorGlass }).descriptor,
    ],
  };
}

export function createDoorUnit(THREE, spec = {}) {
  const width = spec.width ?? 1.05;
  const height = spec.height ?? 2.3;
  const frameDepth = spec.frameDepth ?? 0.16;
  const frameThickness = spec.frameThickness ?? 0.06;
  const leafThickness = spec.leafThickness ?? 0.05;
  const openAngleRad = spec.openAngleRad ?? 0;
  const colorFrame = spec.colorFrame ?? 0x3b2c22;
  const colorLeaf = spec.colorLeaf ?? 0x5c4230;

  const hw = width * 0.5, hh = height * 0.5;
  const frameOuter = [
    [-hw, -hh],
    [-hw + frameThickness, -hh],
    [-hw + frameThickness, hh - frameThickness],
    [hw - frameThickness, hh - frameThickness],
    [hw - frameThickness, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  const frameGeo = buildExtrudedProfile(THREE, frameOuter, {
    depth: frameDepth,
    centerZ: true,
    color: colorFrame,
    materialIndex: 0,
  });

  const leafW = width - frameThickness * 2;
  const leafH = height - frameThickness;
  const leafGeo = buildChamferedBox(THREE, {
    width: leafW,
    height: leafH,
    depth: leafThickness,
    bevel: 0.004,
    color: colorLeaf,
    materialIndex: 0,
  });

  // Pivot leaf around left hinge socket at [-leafW/2, -hh + leafH/2, 0]
  const parentHinge = createSocket({
    name: 'door-hinge-frame',
    position: [-hw + frameThickness, -hh + leafH * 0.5, 0],
    normal: [0, 0, 1],
    up: [0, 1, 0],
    role: 'hinge',
  });
  const childHinge = createSocket({
    name: 'door-hinge-leaf',
    position: [-leafW * 0.5, 0, 0],
    normal: [0, 0, 1],
    up: [0, 1, 0],
    role: 'hinge',
  });
  const childMatrix = solveSocketConstraint(parentHinge, childHinge, {
    mode: 'hinge',
    axis: [0, 1, 0],
    angleRad: openAngleRad,
    flipNormal: false,
  });
  applyMatrixToGeo(leafGeo, childMatrix);

  const geometry = mergeIndexedGeometries(THREE, [frameGeo, leafGeo]);
  const leafBox = transformColliderShape(
    createColliderShape('box', {
      center: [0, 0, 0],
      halfExtents: [leafW * 0.5, leafH * 0.5, leafThickness * 0.5],
      surface: 'wood',
      layer: 'building',
    }),
    childMatrix
  );

  return {
    geometry,
    collider: createColliderShape('compound', {
      shapes: [leafBox],
      surface: 'wood',
      layer: 'building',
    }),
    sockets: {
      mount: createSocket({ name: 'mount', position: [0, 0, 0], normal: [0, 0, -1], up: [0, 1, 0] }),
      hinge: parentHinge,
      leafHinge: childHinge,
    },
    hingeAlignment: verifySocketAlignment(parentHinge, childHinge, {
      positionToleranceM: GEOMETRIC_STANDARD.assemblyToleranceM,
      requireOppositeNormals: false,
    }),
  };
}

export function createBalconyAssembly(THREE, spec = {}) {
  const width = spec.width ?? 2.4;
  const depth = spec.depth ?? 1.05;
  const slabThickness = spec.slabThickness ?? 0.16;
  const railingHeight = spec.railingHeight ?? 1.02;
  const postCount = spec.postCount ?? 5;
  const colorSlab = spec.colorSlab ?? 0xc4b79e;
  const colorRail = spec.colorRail ?? 0x26292e;

  const parts = [];
  const slab = buildChamferedBox(THREE, {
    width,
    height: slabThickness,
    depth,
    bevel: 0.01,
    color: colorSlab,
    materialIndex: 0,
  });
  const sp = slab.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    sp.array[i * 3 + 1] += slabThickness * 0.5;
    sp.array[i * 3 + 2] += depth * 0.5;
  }
  parts.push(slab);

  // Underside stone corbel brackets (2 or 3)
  const bracketCount = Math.max(2, Math.round(width / 1.1));
  for (let b = 0; b < bracketCount; b++) {
    const bx = -width * 0.38 + (bracketCount > 1 ? (width * 0.76 * b) / (bracketCount - 1) : 0);
    const bracket = buildExtrudedProfile(THREE, [
      [0, -0.34],
      [depth * 0.85, -0.10],
      [depth * 0.85, 0],
      [0, 0],
    ], {
      depth: 0.14,
      centerZ: true,
      color: colorSlab,
      materialIndex: 0,
    });
    // Rotate bracket so extrusion lies along X and depth runs along +Z
    const bp = bracket.attributes.position;
    const bn = bracket.attributes.normal;
    for (let i = 0; i < bp.count; i++) {
      const lx = bp.array[i * 3];
      const ly = bp.array[i * 3 + 1];
      const lz = bp.array[i * 3 + 2];
      bp.array[i * 3] = bx + lz;
      bp.array[i * 3 + 1] = ly;
      bp.array[i * 3 + 2] = lx;
      if (bn) {
        const nx = bn.array[i * 3], nz = bn.array[i * 3 + 2];
        bn.array[i * 3] = nz;
        bn.array[i * 3 + 2] = nx;
      }
    }
    parts.push(bracket);
  }

  // Front handrail + side rails + vertical posts
  const railZ = depth - 0.04;
  const frontRail = buildChamferedBox(THREE, {
    width,
    height: 0.04,
    depth: 0.04,
    bevel: 0.005,
    color: colorRail,
    materialIndex: 1,
  });
  for (let i = 0; i < frontRail.attributes.position.count; i++) {
    frontRail.attributes.position.array[i * 3 + 1] += slabThickness + railingHeight;
    frontRail.attributes.position.array[i * 3 + 2] += railZ;
  }
  parts.push(frontRail);

  for (let p = 0; p < postCount; p++) {
    const px = -width * 0.48 + (postCount > 1 ? (width * 0.96 * p) / (postCount - 1) : 0);
    const post = buildChamferedBox(THREE, {
      width: 0.032,
      height: railingHeight,
      depth: 0.032,
      bevel: 0.003,
      color: colorRail,
      materialIndex: 1,
    });
    for (let i = 0; i < post.attributes.position.count; i++) {
      post.attributes.position.array[i * 3] += px;
      post.attributes.position.array[i * 3 + 1] += slabThickness + railingHeight * 0.5;
      post.attributes.position.array[i * 3 + 2] += railZ;
    }
    parts.push(post);
  }

  for (const sideX of [-width * 0.48, width * 0.48]) {
    const sideRail = buildChamferedBox(THREE, {
      width: 0.036,
      height: 0.036,
      depth: depth - 0.04,
      bevel: 0.004,
      color: colorRail,
      materialIndex: 1,
    });
    for (let i = 0; i < sideRail.attributes.position.count; i++) {
      sideRail.attributes.position.array[i * 3] += sideX;
      sideRail.attributes.position.array[i * 3 + 1] += slabThickness + railingHeight;
      sideRail.attributes.position.array[i * 3 + 2] += (depth - 0.04) * 0.5;
    }
    parts.push(sideRail);
  }

  const geometry = mergeIndexedGeometries(THREE, parts);
  const collider = createColliderShape('compound', {
    shapes: [
      createColliderShape('box', {
        center: [0, slabThickness * 0.5, depth * 0.5],
        halfExtents: [width * 0.5, slabThickness * 0.5, depth * 0.5],
        surface: 'stone',
        layer: 'building',
      }),
      createColliderShape('box', {
        center: [0, slabThickness + railingHeight * 0.5, railZ],
        halfExtents: [width * 0.5, railingHeight * 0.5, 0.03],
        surface: 'metal',
        layer: 'building',
      }),
    ],
    surface: 'stone',
    layer: 'building',
  });

  return {
    geometry,
    collider,
    sockets: {
      wallMount: createSocket({
        name: 'wallMount',
        position: [0, 0, 0],
        normal: [0, 0, -1],
        up: [0, 1, 0],
        role: 'attachment',
      }),
    },
    materials: [
      resolveSurfaceMaterial({ family: 'stone', color: colorSlab }).descriptor,
      resolveSurfaceMaterial({ family: 'metal', color: colorRail }).descriptor,
    ],
  };
}

export function createStairFlight(THREE, spec = {}) {
  const width = spec.width ?? 1.4;
  const stepCount = spec.stepCount ?? 8;
  const riser = spec.riserHeight ?? 0.17;
  const tread = spec.treadDepth ?? 0.28;
  const color = spec.color ?? 0xb8af9f;

  // Monolithic stepped profile in X-Y plane, extruded along Z (= width)
  const profile = [[0, 0], [stepCount * tread, 0], [stepCount * tread, (stepCount - 1) * riser]];
  for (let i = stepCount - 1; i >= 0; i--) {
    profile.push([i * tread + tread, (i + 1) * riser]);
    profile.push([i * tread, (i + 1) * riser]);
  }
  const geometry = buildExtrudedProfile(THREE, profile, {
    depth: width,
    centerZ: true,
    color,
    surface: 'stone',
  });

  const colliderShapes = [];
  for (let i = 0; i < stepCount; i++) {
    const h = (i + 1) * riser;
    colliderShapes.push(createColliderShape('box', {
      center: [i * tread + tread * 0.5, h * 0.5, 0],
      halfExtents: [tread * 0.5, h * 0.5, width * 0.5],
      surface: 'stone',
      layer: 'building',
    }));
  }

  return {
    geometry,
    collider: createColliderShape('compound', { shapes: colliderShapes, surface: 'stone', layer: 'building' }),
    sockets: {
      bottom: createSocket({ name: 'bottom', position: [0, 0, 0], normal: [-1, 0, 0], up: [0, 1, 0] }),
      top: createSocket({ name: 'top', position: [stepCount * tread, stepCount * riser, 0], normal: [1, 0, 0], up: [0, 1, 0] }),
    },
  };
}

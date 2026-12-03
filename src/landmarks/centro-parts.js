import * as THREE from 'three';
import { buildLoftedSections } from '../geometry/parametric-geometry.js';
import { tubeGeometry } from '../geometry/tube.js';

function flutedShaft({ lower, upper, height, flutes, recess }) {
  const sections = [[lower, 0], [upper, height]].map(([radius, y]) =>
    Array.from({ length: flutes * 4 }, (_, i) => {
      const angle = i * Math.PI / (flutes * 2);
      const depth = recess * [0, 0.7, 1, 0.7][i % 4];
      return [(radius - depth) * Math.sin(angle), y, (radius - depth) * Math.cos(angle)];
    }));
  return buildLoftedSections(THREE, sections, { capStart: false, capEnd: false, color: null });
}

function footprintColonnade(recipe, outline, order, base, kit) {
  const { indices, openEdges, heightScale: k, bottom, top, roof } = recipe;
  const ring = indices.map(i => outline[i]);
  const roofCentre = kit.centroid([ring[0], ring.at(-1)]);
  for (let i = 0; i < ring.length; i++) {
    if (openEdges.includes(i)) continue;
    const { L, R, len, nx, nz } = kit.edgeLR(ring, i);
    const half = len / 2;
    const count = len < order.minimumWidth ? 0 : Math.max(1, Math.round(len / order.width));
    const u0 = count ? 0 : -half / order.width, u1 = count || half / order.width;
    kit.wallQuad(recipe.material, L, R, base + bottom, base + top * k,
      [u0, bottom / (order.textureHeight * k), u1, top / order.textureHeight], '#ffffff');
    const M = kit.frame((L[0] + R[0]) / 2, base, (L[1] + R[1]) / 2, nx, nz);
    for (let j = 0; count && j < count + Number(recipe.endPilaster); j++) {
      const x = Math.max(-half + 0.42, Math.min(half - 0.42, -half + j * len / count));
      for (const [left, right, low, high, back, front, tint] of order.pilasters) {
        kit.slab('ashlar', M, x + left, x + right, low < 0 ? low : low * k, high * k, back, front, tint);
      }
    }
    for (const [overhang, low, high, back, front, tint] of order.courses) {
      kit.slab('ashlar', M, -half - overhang, half + overhang, low * k,
        Math.min(high, top) * k + Math.max(high - top, 0), back, front, tint);
    }
    if (roof) kit.roofTris('tile', undefined, [[[L[0], base + roof.eaves, L[1]],
      [R[0], base + roof.eaves, R[1]], [roofCentre[0], base + roof.apex, roofCentre[1]]]], roof.tint);
  }
  kit.roofPoly('flat', ring, base + recipe.capY, recipe.capTint, { noao: true });
}

function* placements(group, root, { tr, mul, rotY }) {
  if (group.linear) {
    const { start, end, count, yaw = 0 } = group.linear;
    const rotation = rotY(yaw);
    for (let i = 0; i < count; i++) {
      const at = start.map((value, axis) => value + (end[axis] - value) * i / (count - 1));
      yield mul(mul(root, tr(...at)), rotation);
    }
  } else if (group.instances) {
    for (const { at, yaw, scale } of group.instances) {
      let matrix = mul(root, tr(...at));
      if (yaw) matrix = mul(matrix, rotY(yaw));
      if (scale !== undefined) matrix = mul(matrix, new THREE.Matrix4().makeScale(scale, scale, scale));
      yield matrix;
    }
  } else if (group.radial) {
    const { centre, count, radius, start = 0 } = group.radial;
    const base = mul(root, tr(...centre));
    for (let i = 0; i < count; i++) {
      const bearing = mul(base, rotY(start + 2 * Math.PI * i / count));
      yield radius ? mul(bearing, tr(0, 0, radius)) : bearing;
    }
  } else yield root;
}

function stairFlight(r, M, slab) {
  const [left, right, foundation, high, back, front] = r.bounds;
  const run = (front - back) / r.steps;
  for (let i = 0; i < r.steps; i++) {
    const top = high + (r.landing - high) * i / r.steps;
    slab(r.material, M, left, right, foundation, top, back + i * run, back + (i + 1) * run, i % 2 ? r.alternateTint : r.tint);
  }
}

function taperedRoofFace({ bottom, height, bottomHalfWidth: wide, topHalfWidth: narrow, bands }) {
  const positions = [], uv = [];
  for (let i = 0; i < bands; i++) {
    const t0 = i / bands, t1 = (i + 1) / bands;
    const a = wide + (narrow - wide) * t0, b = wide + (narrow - wide) * t1;
    for (const [x, t, z] of [[-a, t0, a], [a, t0, a], [b, t1, b], [-a, t0, a], [b, t1, b], [-b, t1, b]]) {
      positions.push(x, bottom + height * t, z);
      uv.push(0.5 + x / (2 * wide), t);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

function archedSpandrel({ span: [left, right], bottom, top, archCentre, archY, radius, arcStart, arcEnd }) {
  const shape = new THREE.Shape();
  shape.moveTo(left, bottom);
  shape.lineTo(archCentre - radius, bottom);
  shape.absarc(archCentre, archY, radius, arcStart, arcEnd, true);
  shape.lineTo(archCentre + radius, bottom);
  shape.lineTo(right, bottom);
  shape.lineTo(right, top);
  shape.lineTo(left, top);
  return shape;
}

export function createCentroPartEmitter(kit) {
  const { slab, box, cyl, lathe, sphere, part, archPath, archRing, arched, coarse, rectShape, shapeGeo,
    ledge, winP, disc, pil, segPed, balus, mul, tr, rotY } = kit;
  const templateBuilders = {
    plate: r => kit.plateGeometry(r.outline, r.depth),
    tube: r => tubeGeometry(r.path, r.radius),
    'fluted-shaft': flutedShaft,
  };
  const emitGeometry = (material, geometry, options) => {
    part(material, geometry, options);
    geometry.dispose();
  };
  const emission = {
    slab: (r, M, o) => slab(r.material, M, ...r.bounds, r.tint, o),
    box: (r, M, o) => box(r.material, ...r.size, o),
    cylinder: (r, M, o) => cyl(r.material, r.upper, r.lower, r.height, r.segments, o),
    sphere: (r, M, o) => sphere(r.material, r.radius, { ...o, seg: r.segments, ky: r.yScale }),
    lathe: (r, M, o) => lathe(r.material, r.profile, r.segments, o),
    'arched-wall': (r, M, o) => emitGeometry(r.material,
      shapeGeo(rectShape(r.wall[1] - r.wall[0], r.wall[2]), r.depth, archPath(r.opening.width, r.opening.height)), o),
    'arched-spandrel': (r, M, o) => emitGeometry(r.material, coarse(archedSpandrel(r), r.depth), o),
    'arch-ring': (r, M) => archRing(r.material, M, r.origin[0], r.origin[1], r.width, r.height, r.edge, r.origin[2], r.depth, r.tint),
    arched: (r, M) => arched(r.material, M, r.origin[0], r.origin[1], r.width, r.height, r.origin[2], r.depth, r.tint),
    window: (r, M) => winP(M, r.origin[0], r.origin[1], r.width, r.height, r.origin[2], r.pediment, r.tint, r.material),
    disc: (r, M) => disc(r.material, M, ...r.origin.slice(0, 2), r.radius, r.origin[2], r.depth, r.tint, r.segments),
    pilaster: (r, M) => pil(r.material, M, r.x, r.bottom, r.top, r.width, r.depth, r.tint),
    pediment: (r, M) => segPed(r.material, M, r.origin[0], r.origin[1], r.width, r.height, r.origin[2], r.depth, r.tint),
    ledge: (r, M) => ledge(r.material, M, r.left, r.right, r.y, r.height, r.depth, r.tint),
    balustrade: (r, M, o) => balus(M, ...r.size, o),
    'tapered-roof-face': (r, M, o) => emitGeometry(r.material, taperedRoofFace(r), { ...o, uv: 'keep', noao: true }),
    'triangular-pediment': (r, M) => kit.triPed(r.material, M, r.origin[0], r.origin[1], r.width, r.height, r.origin[2], r.depth, r.tint),
    'hipped-roof': (r, M) => kit.hip(r.material, M, ...r.rectangle, r.y, r.height, r.tint),
    'roof-triangles': (r, M) => kit.roofTris(r.material, M, r.triangles, r.tint),
    panel: (r, M, o) => kit.panel(r.material, r.width, r.height, o),
    figure: (r, M) => kit.statue(r.material, r.at ? mul(M, tr(...r.at)) : M, r.height, { c: r.tint, cloak: r.cloak }),
    'stair-flight': (r, M) => stairFlight(r, M, slab),
  };
  return function emitCentroParts(model, root, onlyGroup, outline) {
    const templates = new Map();
    for (const group of model.groups) {
      if (onlyGroup !== undefined && group.name !== onlyGroup) continue;
      for (const placement of placements(group, root, kit)) {
        const matrices = new Map();
        const resolve = key => {
          if (key === undefined) return placement;
          if (!matrices.has(key)) {
            const { yaw, offset, shifts } = model.frames[key];
            const bearing = yaw ?? group.yaw;
            const rotation = bearing === undefined ? undefined : rotY(bearing);
            const translation = offset && tr(...offset);
            const local = rotation && translation ? mul(rotation, translation) : rotation ?? translation;
            let matrix = local ? mul(placement, local) : placement;
            for (const shift of shifts ?? []) matrix = mul(matrix, tr(...shift));
            matrices.set(key, matrix);
          }
          return matrices.get(key);
        };
        for (const recipe of group.parts ?? model.components[group.component]) {
          const M = resolve(recipe.frame);
          const o = { M };
          for (const [key, source] of [['c', 'tint'], ['p', 'at'], ['rx', 'pitch'], ['ry', 'yaw'], ['rz', 'roll'], ['noao', 'noAo']]) {
            if (recipe[source] !== undefined) o[key] = recipe[source];
          }
          if (recipe.uvScale) Object.assign(o, { uv: 'keep', uvk: recipe.uvScale });
          if (recipe.uvOffset) o.uvo = recipe.uvOffset;
          if (recipe.kind === 'footprint-colonnade') {
            footprintColonnade(recipe, outline, model.orders[recipe.order], root.elements[13], kit);
          } else if (templateBuilders[recipe.kind]) {
            if (!templates.has(recipe)) templates.set(recipe, templateBuilders[recipe.kind](recipe));
            if (recipe.kind === 'plate') o.M = mul(M, tr(0, 0, recipe.z));
            part(recipe.material, templates.get(recipe), o);
          } else emission[recipe.kind](recipe, M, o);
        }
      }
    }
    for (const template of templates.values()) template.dispose();
  };
}

import * as THREE from 'three';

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
    ledge, winP, plate, disc, pil, segPed, balus, mul, tr, rotY } = kit;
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
    plate: (r, M) => plate(r.material, M, r.outline, r.z, r.depth, r.tint),
    disc: (r, M) => disc(r.material, M, ...r.origin.slice(0, 2), r.radius, r.origin[2], r.depth, r.tint, r.segments),
    pilaster: (r, M) => pil(r.material, M, r.x, r.bottom, r.top, r.width, r.depth, r.tint),
    pediment: (r, M) => segPed(r.material, M, r.origin[0], r.origin[1], r.width, r.height, r.origin[2], r.depth, r.tint),
    ledge: (r, M) => ledge(r.material, M, r.left, r.right, r.y, r.height, r.depth, r.tint),
    balustrade: (r, M, o) => balus(M, ...r.size, o),
    'tapered-roof-face': (r, M, o) => emitGeometry(r.material, taperedRoofFace(r), { ...o, uv: 'keep', noao: true }),
  };
  return function emitCentroParts(model, root, onlyGroup) {
    for (const group of model.groups) {
      if (onlyGroup !== undefined && group.name !== onlyGroup) continue;
      const matrices = new Map();
      const resolve = key => {
        if (key === undefined) return root;
        if (!matrices.has(key)) {
          const { yaw, offset, shifts } = model.frames[key];
          const bearing = yaw ?? group.yaw;
          const rotation = bearing === undefined ? undefined : rotY(bearing);
          const translation = offset && tr(...offset);
          const local = rotation && translation ? mul(rotation, translation) : rotation ?? translation;
          let matrix = local ? mul(root, local) : root;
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
        emission[recipe.kind](recipe, M, o);
      }
    }
  };
}

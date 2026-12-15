import { BufferGeometry, Float32BufferAttribute, FrontSide, MeshStandardMaterial } from 'three';

const TAU = Math.PI * 2;

export function signContour(shape) {
  switch (String(shape || '').toLowerCase().replaceAll('_', '-')) {
    case 'circle':
      return Array.from({ length: 32 }, (_, i) => { const a = i * TAU / 32; return [Math.cos(a) * 0.5, Math.sin(a) * 0.5]; });
    case 'triangle':
      return [[0, 0.5], [-0.5, -0.5], [0.5, -0.5]];
    case 'inverted-triangle':
    case 'triangle-inverted':
      return [[-0.5, 0.5], [0, -0.5], [0.5, 0.5]];
    case 'octagon':
      return [[0.5, 0.2071], [0.2071, 0.5], [-0.2071, 0.5], [-0.5, 0.2071],
        [-0.5, -0.2071], [-0.2071, -0.5], [0.2071, -0.5], [0.5, -0.2071]];
    case 'diamond':
      return [[0, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0]];
    case 'square':
    case 'rectangle':
    case 'directional':
    case 'supplementary-panel':
      return [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
    default:
      return null;
  }
}

function frontUv(x, y, region) {
  const u = (region.x + (x + 0.5) * region.width) / region.atlasWidth;
  const v = 1 - (region.y + (0.5 - y) * region.height) / region.atlasHeight;
  return [u, v];
}

/** Create a centred, unit-depth board whose front faces +Z and uses its atlas cell. */
export function createSignBoardGeometry(shape, region = null, mount = null) {
  const contour = signContour(shape);
  if (!contour) throw new RangeError(`Unsupported sign shape: ${shape}`);
  const atlasRegion = region || { x: 0, y: 0, width: 1, height: 1, atlasWidth: 1, atlasHeight: 1 };
  const backRegion = atlasRegion.back || atlasRegion;
  const sideUv = frontUv(.18, .07, backRegion);
  const positions = [], normals = [], uvs = [], indices = [];
  function vertex(position, normal, uv) {
    positions.push(...position); normals.push(...normal); uvs.push(...uv);
    return positions.length / 3 - 1;
  }

  // The two planar sides share every corner inside each face. The rolled
  // edge has its own normals and reads neutral metal from the back cell.
  const front = contour.map(([x, y]) => vertex([x, y, .5], [0, 0, 1], frontUv(x, y, atlasRegion)));
  const back = contour.map(([x, y]) => vertex([x, y, -.5], [0, 0, -1], frontUv(x, y, backRegion)));
  for (let i = 2; i < contour.length; i++) {
    indices.push(front[0], front[i - 1], front[i], back[0], back[i], back[i - 1]);
  }
  for (let i = 0; i < contour.length; i++) {
    const a = contour[i], b = contour[(i + 1) % contour.length];
    const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
    const normal = [dy / length, -dx / length, 0];
    const first = vertex([...a, .5], normal, sideUv);
    vertex([...a, -.5], normal, sideUv);
    vertex([...b, -.5], normal, sideUv);
    vertex([...b, .5], normal, sideUv);
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  if (mount) {
    // Coordinates use the same nonuniform instance scale as the board.
    // Compensate normals for that scale to keep the round post round.
    const { width, height, thickness, postHeight, steel } = mount;
    const sides = 8, top = [], bottom = [];
    for (let i = 0; i <= sides; i++) {
      const t = i / sides, x = Math.sin(TAU * t), z = Math.cos(TAU * t);
      const normal = [x * width, 0, z * thickness];
      const ring = (radius, y, v) => vertex([radius * x / width, y / height, (-.044 + radius * z) / thickness],
        normal, frontUv(t - .5, v, steel));
      top.push(ring(.026, height * .19, .5));
      bottom.push(ring(.035, -postHeight, -.5));
      if (i) indices.push(bottom[i - 1], bottom[i], top[i], bottom[i - 1], top[i], top[i - 1]);
    }
    const cap = top.slice(0, -1).map(i => vertex(positions.slice(i * 3, i * 3 + 3), [0, 1, 0], sideUv));
    for (let i = 2; i < sides; i++) indices.push(cap[0], cap[i - 1], cap[i]);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  geometry.userData.signShape = shape;
  geometry.userData.faceMaterialGroups = 1;
  return geometry;
}

/** Create once per atlas and share across every sign batch. */
export function createSignMaterial(texture) {
  return new MeshStandardMaterial({ map: texture, color: 0xffffff, roughness: 0.78, metalness: 0.04, side: FrontSide });
}

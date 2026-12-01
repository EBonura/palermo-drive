import { BufferGeometry, Float32BufferAttribute, FrontSide, MeshStandardMaterial } from 'three';
import { SIGNAGE_PROFILE } from './profile.js';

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
export function createSignBoardGeometry(shape, region = null) {
  const contour = signContour(shape);
  if (!contour) throw new RangeError(`Unsupported sign shape: ${shape}`);
  const atlasRegion = region || { x: 0, y: 0, width: 1, height: 1, atlasWidth: 1, atlasHeight: 1 };
  const backRegion = atlasRegion.back || atlasRegion;
  const sideUv = [(backRegion.x + backRegion.width / 2) / backRegion.atlasWidth,
    1 - (backRegion.y + backRegion.height / 2) / backRegion.atlasHeight];
  const positions = [], normals = [], uvs = [];

  function vertex(position, normal, uv) {
    positions.push(...position); normals.push(...normal); uvs.push(...uv);
  }
  function triangle(a, b, c, normal, uvA, uvB, uvC) {
    vertex(a, normal, uvA); vertex(b, normal, uvB); vertex(c, normal, uvC);
  }

  // All supported contours are convex, so a centre fan is deterministic and avoids a tessellator dependency.
  for (let i = 0; i < contour.length; i++) {
    const a = contour[i], b = contour[(i + 1) % contour.length];
    triangle([0, 0, 0.5], [a[0], a[1], 0.5], [b[0], b[1], 0.5], [0, 0, 1],
      frontUv(0, 0, atlasRegion), frontUv(a[0], a[1], atlasRegion), frontUv(b[0], b[1], atlasRegion));
    triangle([0, 0, -0.5], [b[0], b[1], -0.5], [a[0], a[1], -0.5], [0, 0, -1],
      frontUv(0, 0, backRegion), frontUv(b[0], b[1], backRegion), frontUv(a[0], a[1], backRegion));

    const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy) || 1;
    const normal = [dy / length, -dx / length, 0];
    const af = [a[0], a[1], 0.5], ab = [a[0], a[1], -0.5];
    const bf = [b[0], b[1], 0.5], bb = [b[0], b[1], -0.5];
    triangle(af, ab, bb, normal, sideUv, sideUv, sideUv);
    triangle(af, bb, bf, normal, sideUv, sideUv, sideUv);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  geometry.userData.signShape = shape;
  geometry.userData.faceMaterialGroups = 1;
  return geometry;
}

/** Create once per atlas and share across every sign batch. */
export function createSignMaterial(texture) {
  return new MeshStandardMaterial({ map: texture, ...SIGNAGE_PROFILE.visual.board, side: FrontSide });
}

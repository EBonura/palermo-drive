import { validatePrimitiveRecipe } from '../geometry/primitive-model.js';
import { hasOwn, isHexColor, isPositive, isFiniteTuple, validateFields } from '../engine/assets/validation.js';

const TAU = Math.PI * 2;
const point = (value, length = 3) => isFiniteTuple(value, length);
const segments = value => Number.isInteger(value) && value >= 3 && value <= 64;

function recipe(parts, path, fail) {
  try { validatePrimitiveRecipe(path, parts); } catch (error) { fail(path, error.message); }
}

function validateBillboard(p, fail) {
  validateFields(p, ['kind', 'frame', 'lenses', 'poster', 'width', 'bottom', 'top', 'lampOffsets', 'lampHeight',
    'lampProjection'], 'geometry', fail);
  for (const key of ['frame', 'lenses', 'poster']) recipe(p[key], 'geometry.' + key, fail);
  if (!isPositive(p.width) || !Number.isFinite(p.bottom) || !Number.isFinite(p.top) || p.top <= p.bottom ||
      !Number.isFinite(p.lampHeight) || !Number.isFinite(p.lampProjection) || !point(p.lampOffsets, 2)) {
    fail('geometry', 'invalid billboard dimensions or lamp placement');
  }
}

function validateFountain(p, fail) {
  validateFields(p, ['kind', 'basin', 'water', 'pedestal'], 'geometry', fail);
  recipe(p.basin, 'geometry.basin', fail);
  recipe(p.pedestal, 'geometry.pedestal', fail);
  const { water } = p;
  validateFields(water, ['height', 'radius', 'segments', 'color'], 'geometry.water', fail);
  if (!Number.isFinite(water.height) || !isPositive(water.radius) || !segments(water.segments) || !isHexColor(water.color)) {
    fail('geometry.water', 'invalid fountain water surface');
  }
}

function validateSignal(p, fail) {
  validateFields(p, ['kind', 'uprights', 'struts', 'heads', 'head'], 'geometry', fail);
  recipe(p.uprights, 'geometry.uprights', fail);
  if (!Array.isArray(p.struts) || p.struts.length > 16) fail('geometry.struts', 'expected a list of supports');
  for (const [i, strut] of p.struts.entries()) {
    if (!Array.isArray(strut) || strut.length !== 4 || !point(strut[0]) || !point(strut[1]) ||
        strut[0].every((v, axis) => v === strut[1][axis]) || !isPositive(strut[2]) || !isHexColor(strut[3])) {
      fail('geometry.struts.' + i, 'expected distinct endpoints, positive radius and color');
    }
  }
  if (!Array.isArray(p.heads) || !p.heads.length || p.heads.length > 4 || !p.heads.every(value => point(value))) {
    fail('geometry.heads', 'expected signal head positions');
  }
  const { head } = p;
  validateFields(head, ['bodyColor', 'trimColor', 'lensColors', 'backplate', 'border', 'housing', 'trimDepth',
    'lensTop', 'lensSpacing', 'lensDepth', 'lensRadius', 'lensSegments', 'visor'], 'geometry.head', fail);
  const box = value => point(value, 6) && value.slice(0, 3).every((min, index) => min < value[index + 3]);
  if (!isHexColor(head.bodyColor) || !isHexColor(head.trimColor) || !Array.isArray(head.lensColors) ||
      head.lensColors.length !== 3 || !head.lensColors.every(isHexColor) || !box(head.backplate) || !box(head.housing) ||
      !Array.isArray(head.border) || head.border.length !== 4 || !head.border.every(rect =>
        point(rect, 4) && rect[0] < rect[2] && rect[1] < rect[3]) ||
      !Array.isArray(head.visor) || head.visor.length !== 3 || !head.visor.every(box)) {
    fail('geometry.head', 'invalid signal housing, visor or palette');
  }
  if (![head.trimDepth, head.lensTop, head.lensDepth].every(Number.isFinite) || !isPositive(head.lensSpacing) ||
      !isPositive(head.lensRadius) || !segments(head.lensSegments)) fail('geometry.head', 'invalid signal lens layout');
}

const validators = { billboard: validateBillboard, fountain: validateFountain, signal: validateSignal };

export function validateDecoratedProp(definition, fail) {
  const { geometry } = definition;
  if (!hasOwn(validators, geometry?.kind)) fail('geometry.kind', 'unknown decorated prop');
  for (const key of ['components', 'parameters', 'anchors']) {
    if (definition[key] !== undefined) fail(key, 'expected a standalone decorated prop');
  }
  validators[geometry.kind](geometry, fail);
}

export function decoratedAppearance(profile) {
  if (profile.kind === 'billboard') return 'poster';
  if (profile.kind === 'signal') return 'sig';
  return undefined;
}

function append(mesh, part) {
  for (let i = 0; i < part.p.length; i++) {
    mesh.p.push(part.p[i]);
    mesh.c.push(part.c[i]);
  }
}

function billboard(asset, THREE, primitives) {
  const p = asset.geometry;
  const mesh = primitives.build(asset.id, p.frame), frameEnd = mesh.p.length / 3;
  append(mesh, primitives.build(asset.id, p.lenses));
  const lensEnd = mesh.p.length / 3;
  append(mesh, primitives.build(asset.id, p.poster));
  const geometry = mesh.geo(), position = geometry.getAttribute('position');
  const uv = new Float32Array(position.count * 2).fill(-1);
  for (let i = frameEnd; i < lensEnd; i++) uv[i * 2] = uv[i * 2 + 1] = -2;
  for (let i = lensEnd; i < position.count; i++) {
    uv[i * 2] = (position.getX(i) + p.width / 2) / p.width;
    uv[i * 2 + 1] = (position.getY(i) - p.bottom) / (p.top - p.bottom);
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geometry;
}

function fountain(asset, primitives, color) {
  const { basin, water, pedestal } = asset.geometry;
  const mesh = primitives.build(asset.id, basin);
  // The legacy horizontal prism emits its cap and coincident side vertices in this order.
  mesh.prism(0, 0, water.height, water.height, water.radius, water.radius, water.segments, color(water.color), { cap: true });
  append(mesh, primitives.build(asset.id, pedestal));
  return mesh.geo();
}

function strut(mesh, a, b, r, color) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], length = Math.hypot(d[0], d[1], d[2]);
  const u = d.map(q => q / length), t = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let v1 = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]];
  const l1 = Math.hypot(...v1);
  v1 = v1.map(q => q / l1);
  const v2 = [u[1] * v1[2] - u[2] * v1[1], u[2] * v1[0] - u[0] * v1[2], u[0] * v1[1] - u[1] * v1[0]];
  const ring = c => Array.from({ length: 6 }, (_, i) => {
    const q = TAU * i / 6;
    return [c[0] + r * (Math.cos(q) * v1[0] + Math.sin(q) * v2[0]),
      c[1] + r * (Math.cos(q) * v1[1] + Math.sin(q) * v2[1]),
      c[2] + r * (Math.cos(q) * v1[2] + Math.sin(q) * v2[2]), 1];
  });
  const A = ring(a), B = ring(b);
  mesh.ctr = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    mesh.face(color, [A[i], A[j], B[j], B[i]]);
  }
  mesh.face(color, A);
  mesh.face(color, B);
  mesh.ctr = null;
}

function signalHead(mesh, p, colors, origin, lamps) {
  const [x, y, z] = origin;
  const box = (base, shape, low, high, bottom) => {
    const [x0, y0, z0, x1, y1, z1] = shape;
    mesh.box(x + x0, base + y0, z + z0, x + x1, base + y1, z + z1, colors.body, low, high, bottom);
  };
  box(y, p.backplate, 1, 1, false);
  const bz = z + p.trimDepth;
  for (const [a, b, c, d] of p.border) {
    mesh.face(colors.trim, [[x + a, y + b, bz], [x + c, y + b, bz], [x + c, y + d, bz], [x + a, y + d, bz]]);
  }
  box(y, p.housing, 0.85, 1);
  for (let k = 0; k < colors.lenses.length; k++) {
    const yc = y + p.lensTop - k * p.lensSpacing, zf = z + p.lensDepth;
    const first = mesh.p.length / 3;
    for (let i = 0; i < p.lensSegments; i++) {
      const a = TAU * i / p.lensSegments, b = TAU * (i + 1) / p.lensSegments;
      mesh.face(colors.lenses[k], [[x, yc, zf], [x + Math.cos(a) * p.lensRadius, yc + Math.sin(a) * p.lensRadius, zf],
        [x + Math.cos(b) * p.lensRadius, yc + Math.sin(b) * p.lensRadius, zf]]);
    }
    lamps.push([first, mesh.p.length / 3, k + 1, x, yc, zf]);
    for (const visor of p.visor) box(yc, visor, 0.9, 1, false);
  }
}

function signal(asset, THREE, primitives, color) {
  const p = asset.geometry;
  const mesh = primitives.build(asset.id, p.uprights);
  const lamps = [], colors = { body: color(p.head.bodyColor), trim: color(p.head.trimColor), lenses: p.head.lensColors.map(color) };
  for (const [from, to, radius, tint] of p.struts) strut(mesh, from, to, radius, color(tint));
  for (const head of p.heads) signalHead(mesh, p.head, colors, head, lamps);
  const geometry = mesh.geo(), n = geometry.getAttribute('position').count;
  const lampsByVertex = new Float32Array(n), centers = new Float32Array(n * 3);
  for (const [a, b, k, cx, cy, cz] of lamps) {
    for (let i = a; i < b; i++) {
      lampsByVertex[i] = k;
      centers[i * 3] = cx;
      centers[i * 3 + 1] = cy;
      centers[i * 3 + 2] = cz;
    }
  }
  geometry.setAttribute('lamp', new THREE.BufferAttribute(lampsByVertex, 1));
  geometry.setAttribute('lampC', new THREE.BufferAttribute(centers, 3));
  return geometry;
}

export function decoratedGeometry(asset, THREE, primitives, color) {
  switch (asset.geometry.kind) {
    case 'billboard': return billboard(asset, THREE, primitives);
    case 'fountain': return fountain(asset, primitives, color);
    case 'signal': return signal(asset, THREE, primitives, color);
    default: throw new RangeError('Unknown decorated prop ' + asset.id);
  }
}

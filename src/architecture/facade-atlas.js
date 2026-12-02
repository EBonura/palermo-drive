import * as THREE from 'three';
import { RNG, part } from '../lmc-kit.js';
import { createFacadePainter } from './facade-painter.js';

export function shapeFromOutline(points) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => i ? shape.lineTo(x, y) : shape.moveTo(x, y));
  shape.closePath();
  return shape;
}

export const rectangleOutline = (left, base, right, top) => [[left, base], [right, base], [right, top], [left, top]];

export function facadeRegion(left, base, right, top, px, py, pw, ph) {
  return { x0: left, y0: base, w: right - left, h: top - base, px, py, pw, ph };
}

export function emitFacadeSheet(key, canvasWidth, canvasHeight, region, M, points, z = 0.05) {
  const { x0, y0, w, h, px, py, pw, ph } = region;
  part(key, new THREE.ShapeGeometry(shapeFromOutline(points), 1), {
    M, p: [0, 0, z], uv: 'keep', uvk: [pw / (w * canvasWidth), ph / (h * canvasHeight)],
    uvo: [(px - x0 * pw / w) / canvasWidth, (canvasHeight - py - ph - y0 * ph / h) / canvasHeight],
    noao: true,
  });
}

export function facadeArchOutline(x, radius, spring, rise, pointed, segments = 6) {
  const points = [];
  if (!pointed) {
    for (let i = 0; i <= 2 * segments; i++) {
      const angle = Math.PI - i / (2 * segments) * Math.PI;
      points.push([x + Math.cos(angle) * radius, spring + Math.sin(angle) * rise]);
    }
    return points;
  }
  const quadratic = (a, b, c, t) => [
    (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * b[0] + t * t * c[0],
    (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * b[1] + t * t * c[1],
  ];
  const left = [x - radius, spring], peak = [x, spring + rise], right = [x + radius, spring];
  const controlLeft = [x - radius, spring + rise * 0.68], controlRight = [x + radius, spring + rise * 0.68];
  for (let i = 0; i <= segments; i++) points.push(quadratic(left, controlLeft, peak, i / segments));
  for (let i = 1; i <= segments; i++) points.push(quadratic(peak, controlRight, right, i / segments));
  return points;
}

export function createFacadeAtlas({
  ledgeDepth, ledgeShadow, stripEdge, jointWidth, courseShade, rainLength,
  dampScale, dampHeight, dampColor, dampLimit = Infinity,
}) {
  function createPen(g, A) {
    const { x0, y0, w, h, px, py, pw, ph } = A;
    const painter = createFacadePainter(g, pw, ph, w, h, {
      originX: x0, originY: y0, pixelsX: px, pixelsY: py, elliptical: true,
    });
    const { X, Y, R, poly, ell, sx, sy, line } = painter;
    const circ = (x, y, radius, color, ry) => ell(x, y, radius, ry || radius, color);
    const ring = (x, y, radius, thickness, color) => {
      g.strokeStyle = color;
      g.lineWidth = Math.max(1, thickness * sx);
      g.beginPath();
      g.ellipse(X(x), Y(y), radius * sx, radius * sy, 0, 0, 2 * Math.PI);
      g.stroke();
    };
    const path = (points, thickness, color) => {
      for (let i = 1; i < points.length; i++) line(...points[i - 1], ...points[i], thickness, color);
    };
    const arch = (x, base, top, width, color, pointed) => {
      const radius = width / 2, rise = pointed ? Math.min(top - base, radius * 1.35) : radius;
      poly([[x - radius, base], ...facadeArchOutline(x, radius, top - rise, rise, pointed), [x + radius, base]], color);
    };
    const ledge = (left, base, right, top, color) => {
      R(left, base, right, top, color);
      R(left, top - Math.min(0.14, (top - base) / 2), right, top, 'rgba(255,240,215,0.35)');
      R(left, base - ledgeDepth, right, base, ledgeShadow);
    };
    const strip = (left, base, right, top, color, flutes = 0) => {
      R(left, base, right, top, color);
      R(left, base, left + stripEdge, top, 'rgba(255,240,215,0.32)');
      R(right, base, right + 0.13, top, 'rgba(45,28,15,0.34)');
      for (let i = 1; i <= flutes; i++) {
        const x = left + (right - left) * i / (flutes + 1);
        R(x - 0.04, base + 0.2, x + 0.03, top - 0.2, 'rgba(45,28,15,0.3)');
      }
    };
    const ashlar = (left, base, right, top, color, seed, course = 0.5, block = 1.1, contrast = 1) => {
      R(left, base, right, top, color);
      const random = RNG(seed);
      for (let y = base; y < top - 0.01; y += course) {
        let x = left - random() * block;
        const upper = Math.min(top, y + course);
        while (x < right) {
          const width = block * (0.7 + random() * 0.6);
          const start = Math.max(left, x), end = Math.min(right, x + width);
          if (end > start) {
            const tone = random();
            R(start, y, end, upper, tone < 0.5
              ? `rgba(55,33,15,${tone * 0.3 * contrast})`
              : `rgba(255,230,190,${(tone - 0.5) * 0.28 * contrast})`);
            R(start, y, start + jointWidth, upper, `rgba(60,38,20,${0.28 * contrast})`);
          }
          x += width;
        }
        R(left, y, right, y + jointWidth, `rgba(60,38,20,${courseShade * contrast})`);
      }
    };
    return { ...painter, g, A, circ, ring, path, arch, ledge, strip, ashlar };
  }

  return function paintAtlasRegion(g, A, base, seed, wear, draw) {
    const painter = createPen(g, A);
    const { px, py, pw, ph } = A;
    painter.clip(() => {
      g.fillStyle = base;
      g.fillRect(px, py, pw, ph);
      draw(painter);
      const random = RNG(seed);
      for (let i = 0; i < 7; i++) {
        const x = px + random() * pw, y = py + random() * ph;
        const radius = (0.12 + random() * 0.22) * Math.max(pw, ph);
        const color = random() < 0.6 ? '55,38,22' : '255,244,222';
        const gradient = g.createRadialGradient(x, y, 1, x, y, radius);
        gradient.addColorStop(0, `rgba(${color},${wear * (0.6 + random() * 0.8)})`);
        gradient.addColorStop(1, `rgba(${color},0)`);
        g.fillStyle = gradient;
        g.fillRect(px, py, pw, ph);
      }
      for (let i = 0; i < pw / 7; i++) {
        const x = px + random() * pw, y = py + random() * ph * 0.8;
        const length = ph * (0.06 + random() * rainLength);
        const gradient = g.createLinearGradient(0, y, 0, y + length);
        gradient.addColorStop(0, `rgba(40,30,20,${wear * (0.5 + random())})`);
        gradient.addColorStop(1, 'rgba(40,30,20,0)');
        g.fillStyle = gradient;
        g.fillRect(x, y, 1 + random() * 2.5, length);
      }
      if (A.y0 <= dampLimit) {
        const y = py + ph * dampScale;
        const gradient = g.createLinearGradient(0, py + ph, 0, y);
        gradient.addColorStop(0, dampColor);
        gradient.addColorStop(1, 'rgba(40,28,18,0)');
        g.fillStyle = gradient;
        g.fillRect(px, y, pw, ph * dampHeight);
      }
      for (let i = 0; i < pw * ph / 60; i++) {
        g.fillStyle = random() < 0.5 ? 'rgba(255,250,235,0.08)' : 'rgba(50,40,28,0.1)';
        g.fillRect(px + random() * pw, py + random() * ph, 1 + random() * 1.3, 1 + random() * 1.3);
      }
    });
  };
}

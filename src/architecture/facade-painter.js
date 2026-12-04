// Facade texture coordinates use metres with y increasing upwards.
export function createFacadePainter(g, width, height, metresWide, metresHigh, {
  originX, originY, pixelsX, pixelsY, elliptical = false, closeArches = false,
} = {}) {
  const sx = width / metresWide, sy = height / metresHigh;
  const localX = originX === undefined ? x => x * sx : x => (x - originX) * sx;
  const localY = originY === undefined ? y => y * sy : y => (y - originY) * sy;
  const X = pixelsX === undefined ? localX : x => pixelsX + localX(x);
  const bottom = pixelsY === undefined ? height : pixelsY + height;
  const Y = y => bottom - localY(y);

  const R = (left, base, right, top, color) => {
    g.fillStyle = color;
    g.fillRect(X(left), Y(top), (right - left) * sx, (top - base) * sy);
  };
  const tracePolygon = points => {
    g.beginPath();
    points.forEach(([x, y], i) => {
      if (i === 0) g.moveTo(X(x), Y(y));
      else g.lineTo(X(x), Y(y));
    });
  };
  const poly = (points, color) => {
    g.fillStyle = color;
    tracePolygon(points);
    g.closePath();
    g.fill();
  };
  const line = (left, base, right, top, thickness, color) => {
    g.strokeStyle = color;
    g.lineWidth = Math.max(1, thickness * sx);
    g.beginPath();
    g.moveTo(X(left), Y(base));
    g.lineTo(X(right), Y(top));
    g.stroke();
  };
  const arch = (x, base, top, width, color, rise = width / 2) => {
    const radius = width / 2, spring = top - rise;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(X(x - radius), Y(base));
    g.lineTo(X(x - radius), Y(spring));
    if (elliptical) g.ellipse(X(x), Y(spring), radius * sx, rise * sy, 0, Math.PI, 0);
    else g.arc(X(x), Y(spring), radius * sx, Math.PI, 0);
    g.lineTo(X(x + radius), Y(base));
    if (closeArches) g.closePath();
    g.fill();
  };
  const pointed = (x, base, top, width, color, spring, control) => {
    const radius = width / 2;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(X(x - radius), Y(base));
    g.lineTo(X(x - radius), Y(spring));
    g.quadraticCurveTo(X(x - radius), Y(control), X(x), Y(top));
    g.quadraticCurveTo(X(x + radius), Y(control), X(x + radius), Y(spring));
    g.lineTo(X(x + radius), Y(base));
    if (closeArches) g.closePath();
    g.fill();
  };
  const tri = (left, right, base, height, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(X(left), Y(base));
    g.lineTo(X((left + right) / 2), Y(base + height));
    g.lineTo(X(right), Y(base));
    g.fill();
  };
  const ell = (x, y, rx, ry, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(X(x), Y(y), rx * sx, ry * sy, 0, 0, 2 * Math.PI);
    g.fill();
  };
  const circ = (x, y, radius, color, ry = radius) => {
    if (elliptical) {
      ell(x, y, radius, ry, color);
    } else {
      g.fillStyle = color;
      g.beginPath();
      g.arc(X(x), Y(y), radius * sx, 0, 2 * Math.PI);
      g.fill();
    }
  };
  const clipRegion = draw => {
    g.beginPath();
    g.rect(pixelsX ?? 0, pixelsY ?? 0, width, height);
    g.clip();
    draw();
  };
  const clip = draw => {
    g.save();
    clipRegion(draw);
    g.restore();
  };
  return { sx, sy, X, Y, R, poly, line, arch, pointed, tri, ell, circ, clip, clipRegion };
}

export function paintTranslatedFacadeRegion(g, [px, py, pw, ph, Wm, Hm], draw, pointed = false) {
  const painter = createFacadePainter(g, pw, ph, Wm, Hm, { originX: -Wm / 2, elliptical: true, closeArches: true });
  const arch = pointed ? (x, base, top, width, color, peak = 0) => {
    const radius = width / 2;
    if (peak) painter.pointed(x, base, top + peak, width, color, top - radius, top - radius * 0.15);
    else painter.arch(x, base, top, width, color);
  } : painter.arch;
  g.save();
  g.translate(px, py);
  painter.clipRegion(() => draw({ ...painter, arch, pw, ph, Wm, Hm }));
  g.restore();
}

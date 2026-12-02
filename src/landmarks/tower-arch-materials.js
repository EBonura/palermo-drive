import { PI, defMat, noiseDots, RNG, streaks } from '../lmc-kit.js';

const CUW = 8.7, CUH = 8.0, CUS = 2.9;   // side, wall height, springing of the arches
const CUBIG = { a: 2.85, h: 6.3 }, CUSM = { a: 1.65, h: 5.1 };
// a pointed arch as points from the left foot to the right foot
export function pointed(a, h, y0 = CUS, y = 0, n = 7) {
  const r = h - y0, c = Math.max(0, (r * r - a * a) / (2 * a)), R = a + c, top = Math.atan2(r, -c), out = [[-a, y]];
  for (let i = 0; i <= n; i++) { const t = PI + (top - PI) * i / n; out.push([c + R * Math.cos(t), y0 + R * Math.sin(t)]); }
  for (let i = n - 1; i >= 0; i--) out.push([-out[i + 1][0], out[i + 1][1]]);
  out.push([a, y]);
  return out;
}
function cubulaFace(g, w, h) {
  const sx = w / CUW, sy = h / CUH, X = x => (x + CUW / 2) * sx, Y = y => h - y * sy, r = RNG(7211);
  g.fillStyle = '#76634a'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < CUH; y += 0.34) for (let x = -CUW / 2 - r(); x < CUW / 2;) {
    const bw = 0.5 + r() * 0.6; g.fillStyle = `hsl(${31 + r() * 7},${20 + r() * 14}%,${43 + r() * 17}%)`; g.fillRect(X(x) + 0.5, Y(y + 0.34) + 0.5, bw * sx - 1, 0.34 * sy - 1); x += bw;
  }
  const path = (a, hh) => { g.beginPath(); pointed(a, hh, CUS, 0, 10).forEach((q, i) => i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))); };
  // the ring of voussoirs and its mouldings
  g.save(); path(CUBIG.a + 0.42, CUBIG.h + 0.5); g.closePath(); g.clip(); g.fillStyle = 'rgba(206,176,134,0.35)'; g.fillRect(0, Y(CUH), w, h - Y(CUS));
  g.strokeStyle = 'rgba(62,46,28,0.6)'; g.lineWidth = 1;
  for (const s of [-1, 1]) for (let i = 0; i <= 15; i++) { const t = i / 15 * 1.12, ox = s * 0.55, px = ox - s * Math.cos(t) * 4.2, py = CUS + Math.sin(t) * 4.2; g.beginPath(); g.moveTo(X(ox - s * Math.cos(t) * 1.5), Y(CUS + Math.sin(t) * 1.5)); g.lineTo(X(px), Y(py)); g.stroke(); }
  g.restore();
  for (const [a, hh, t, col] of [[CUBIG.a + 0.42, CUBIG.h + 0.5, 0.09, '#6d573a'], [CUBIG.a + 0.3, CUBIG.h + 0.36, 0.07, '#ead9b8'], [CUBIG.a, CUBIG.h, 0.14, '#6d573a'], [2.25, 5.72, 0.07, '#7a6344'], [CUSM.a + 0.1, CUSM.h + 0.12, 0.1, '#e3d0ab']]) { path(a, hh); g.strokeStyle = col; g.lineWidth = Math.max(1, t * sx); g.stroke(); }
  const gt = g.createLinearGradient(0, 0, 0, Y(5.6)); gt.addColorStop(0, 'rgba(60,52,42,0.35)'); gt.addColorStop(1, 'rgba(60,52,42,0)'); g.fillStyle = gt; g.fillRect(0, 0, w, Y(5.6));
  streaks(g, w, h, 34, 7212, 0.2, 50, '58,46,34'); noiseDots(g, w, h, 900, 2, 7213, ['rgba(60,44,28,0.2)', 'rgba(250,236,205,0.18)']);
}
export const prepareTowerArchMaterials = () => defMat('g2Cubula', 256, 232, [CUW, CUH], cubulaFace);

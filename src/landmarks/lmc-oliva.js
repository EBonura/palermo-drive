// Sant'Oliva, Corso Calatafimi 484. The NW edge of w81411194 runs parallel to
// the street. The three-bay front, star and stepped tower are drawn from
// https://assets.gds.it/2023/10/Oliva-800x800.jpg (proportions estimated).
import * as THREE from 'three';
import { bx, cyl, lathe, extrude, part, prism, begin, end, defMat, mul, tr, frame, groundY, initShared, pairsOf, groundRange, noiseDots, gable } from './lmc-kit.js';
import { churchCarving } from './church-carving.js';

const footprint = [-2907.2, 1516.2, -2892.4, 1508.7, -2891.6, 1510.1, -2888.7, 1509.1, -2887.3, 1511.4, -2890.1, 1513.1, -2880.1, 1532.6, -2882.2, 1534.0, -2881.1, 1536.1, -2880.7, 1537.6, -2881.3, 1540.1, -2884.8, 1541.7, -2887.3, 1540.9, -2889.3, 1537.3, -2891.3, 1538.3, -2893.4, 1538.8, -2895.5, 1537.9, -2896.3, 1535.2, -2895.7, 1533.6, -2894.9, 1532.7, -2901.8, 1519.2, -2905.6, 1520.4];

// One 256-square painted face, bounded to the stepped outline of the front.
// Local x is centred on the entrance, y runs up from the threshold.
const W = 13, H = 14;
function facade(g, w, h) {
  const sx = w / W, X = x => w / 2 + x * sx, Y = y => h - y * h / H;
  const { door, moulding } = churchCarving(g, X, Y, sx);
  const rect = (x, y, a, b, c) => { g.fillStyle = c; g.fillRect(X(x), Y(y + b), a * sx, b * h / H); };
  const line = (pts, c, width) => {
    g.beginPath(); for (const [x, y] of pts) g.lineTo(X(x), Y(y));
    g.strokeStyle = c; g.lineWidth = width * sx; g.stroke();
  };
  const disc = (x, y, r, c) => {
    g.fillStyle = c; g.beginPath(); g.arc(X(x), Y(y), r * sx, 0, Math.PI * 2); g.fill();
  };
  rect(-6.5, 0, W, H, '#dfc9b5');
  rect(-6.5, 0, W, 1.3, '#baab98');
  for (const x of [-6.5, -2.8, 2, 5.7]) {
    rect(x, 0, .86, 8, '#998471');
    rect(x, 0, .75, 8, '#eee0ca');
    rect(x, 0, .08, 8, '#fff3db');
    moulding(x - .09, 7.55, .94, .16);
  }
  moulding(-6.5, 7.9, W, .52);
  for (const s of [-1, 1]) {
    const edge = [[0, 13.62], [s*2.45, 12.91], [s*2.45, 11.47], [s*6.16, 10.03], [s*6.16, 8.4]];
    line(edge.map(([x, y]) => [x, y-.27]), '#85735f', .57);
    line(edge, '#f6e9d5', .79);
    line([[2.42*s, 11.43], [2.42*s, 8.35]], '#ecdfce', .74);
  }
  disc(0, 10.67, .98, '#f5ead9');
  disc(0, 10.63, .81, '#9b856e');
  disc(0, 10.51, .68, '#302e31');
  disc(0, 10.41, .58, '#53585b');
  disc(0, 10.41, .07, '#cbc8bc');
  disc(0, 4.72, 1.41, '#987250');
  disc(0, 4.68, 1.28, '#caa685');
  disc(0, 4.68, 1.04, '#ebd2b6');
  line(Array.from({length: 6}, (_, i) => [.86*Math.sin(i*4*Math.PI/5), 5.18+.63*Math.cos(i*4*Math.PI/5)]), '#89603d', .076);
  rect(-1.41, 0, 2.82, 4.74, '#b08d6a');
  door(0, .26, 4.46, 1.96, 0);
  g.font = '500 10px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#50443b';
  g.fillText('SANCTÆ OLIVÆ', X(0), Y(7.13), 3.75*sx);
  g.fillText('DICATVM', X(0), Y(6.57));
  noiseDots(g, w, h, 950, 2, 484, ['#50301c15', '#fff7eb33']);
}

function build() {
  initShared();
  defMat('olivaFront', 256, 256, [W, H], facade);
  const ring = pairsOf(footprint), y = groundY(-2900, 1512), F = frame(-2899.8, y, 1512.45, -7.5, -14.8);
  begin(y);
  // Retain the original collision height, sampled at the former side entrance.
  const sample = t => groundY(-2898.35 + .455 * t - .89, 1525.95 + .89 * t + .455);
  const eave = Math.min(sample(-7.5), sample(0), sample(7.5)) + 11.4 * .72 - y;
  prism('plaster', ring, groundRange(ring).lo - 1.5, y + eave, { c: '#f5e6dd' });
  const nave = mul(F, tr(-1.78, 0, -13.5));
  bx('plaster', nave, -4.6, 4.6, eave, 11.1, -13, 13);
  gable('tile', 'plaster', nave, 9.2, 26, 11.1, 1.9, {ov: .3});
  const front = new THREE.Shape([[-6.5, 0], [6.5, 0], [6.5, 10.36], [2.79, 11.78], [2.79, 13.22], [0, 14], [-2.79, 13.22], [-2.79, 11.78], [-6.5, 10.36]].map(([x, y]) => new THREE.Vector2(x, y)));
  extrude('plaster', front, .78, { M: F, p: [-1.78, 0, -.51] });
  part('olivaFront', new THREE.ShapeGeometry(front), { M: F, p: [-1.78, 0, .285], uv: 'keep', uvk: [1/W, 1/H], uvo: [.5, 0] });
  bx('plaster', F, -8.32, 8.33, 8.14, 8.38, -.04, .44);
  // Open belfry with a bronze bell and four receding courses.
  const B = mul(F, tr(6.5, 0, -1.7));
  bx('plaster', B, -1.78, 1.78, eave, 10.1, -1.78, 1.78);
  for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2])
    bx('plaster', B, x-.57, x+.57, 10.1, 13.15, z-.57, z+.57);
  lathe('plaster', [[.72, 0], [.5, .19], [.34, .86], [.08, .97]], 6, {M: B, p: [0, 11.61, 0], c: '#4a5043'});
  cyl('plaster', .08, .1, 2.12, 5, { M: B, p: [0, 11.1, 0], c: '#38332d', open:true });
  for (let i = 0; i < 4; i++) {
    const a = 1.91 - i * .17;
    bx('plaster', B, -a, a, 13.15+i*.54, 13.69+i*.54, -a, a, {c:i ? '#f1e6df' : '#fffaf3'});
  }
  for (const [M, x, b] of [[F, -1.78, 13.9], [B, 0, 15.31]]) {
    bx('plaster', M, x-.09, x+.09, b, b+1.12, -.09, .09);
    bx('plaster', M, x-.42, x+.42, b+.63, b+.83, -.1, .1);
  }
  const o = end("Sant'Oliva");
  o.userData.solids = [[footprint, null, y+eave]];
  return o;
}

export const OLIVA = { name: "Sant'Oliva", x: -2891, z: 1528, radius: 40, skipIds: ['w81411194'], build };

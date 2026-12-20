import { packAlpha } from './mask-pack.js';
// Same band boundaries, fill order and alpha threshold in the worker
// and on the page. Only the packed bits travel across the worker boundary.
const RM_BAND = 128;
let rmCv = null, rmG = null;
export function* rasterBits(layers, aoi, k) {
  const [x0, z0, x1, z1] = aoi, W = Math.ceil((x1 - x0) * k), H = Math.ceil((z1 - z0) * k), TS = 1024;
  const bits = new Uint8Array((W * H + 7) >> 3);
  const items = [];
  for (const polys of layers) for (const poly of polys) {
    const r = poly[0]; let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (let i = 0; i < r.length; i += 2) { const x = (r[i] - x0) * k, z = (r[i + 1] - z0) * k; if (x < a) a = x; if (x > c) c = x; if (z < b) b = z; if (z > d) d = z; }
    items.push([poly, a, b, c, d]);
  }
  yield;
  // Read every band back from the first draw. Without the hint Chrome
  // can switch rasterisers after the first few bands. A single changed
  // kerb cell can move the rest of the tile's seeded street furniture.
  if (!rmCv) {
    rmCv = document.createElement('canvas');
    rmCv.width = TS; rmCv.height = RM_BAND;
    rmG = rmCv.getContext('2d', { willReadFrequently: true });
  }
  const g = rmG;
  for (let ty = 0; ty < H; ty += RM_BAND) for (let tx = 0; tx < W; tx += TS) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, TS, RM_BAND); g.fillStyle = '#fff';
    let any = false;
    for (const [poly, a, b, c, d] of items) {
      if (c < tx - 2 || a > tx + TS + 2 || d < ty - 2 || b > ty + RM_BAND + 2) continue;
      g.beginPath();
      for (const ring of poly) for (let i = 0; i < ring.length; i += 2) g[i ? 'lineTo' : 'moveTo']((ring[i] - x0) * k - tx, (ring[i + 1] - z0) * k - ty);
      g.fill('evenodd'); any = true;
    }
    if (!any) continue;
    const w = Math.min(TS, W - tx), h = Math.min(RM_BAND, H - ty), px = new Uint32Array(g.getImageData(0, 0, w, h).data.buffer);
    packAlpha(bits, px, w, h, W, ty * W + tx);
    yield;
  }
  return bits;
}

export function maskLookup(bits, aoi, k) {
  const [x0, z0, x1, z1] = aoi, W = Math.ceil((x1 - x0) * k), H = Math.ceil((z1 - z0) * k);
  const lookup = (x, z) => { const i = ((x - x0) * k) | 0, j = ((z - z0) * k) | 0; if (i < 0 || j < 0 || i >= W || j >= H) return false; const n = j * W + i; return (bits[n >> 3] >> (n & 7) & 1) === 1; };
  lookup.candidates = step => sampleCandidates(bits, x0, z0, W, H, k, step);
  return lookup;
}

// A jittered grid sample can land anywhere within half a step of its
// centre. Mark all grid points that could touch an occupied byte. Keep
// the exact lookup for later, once the jitter has been calculated.
function sampleCandidates(bits, x0, z0, W, H, k, step) {
  const gx0 = Math.ceil(x0 / step), gz0 = Math.ceil(z0 / step);
  const cols = Math.ceil(W / k / step) + 1, rows = Math.ceil(H / k / step) + 1;
  const possible = new Uint8Array(cols * rows);
  const pad = 0.5 + 1e-9;
  for (let i = 0; i < bits.length; i++) {
    if (!bits[i]) continue;
    // Process consecutive occupied bytes as a single interval. Split it
    // at each row boundary, even when rows end in the middle of a byte.
    let p = i * 8;
    while (bits[i + 1]) i++;
    const end = Math.min((i + 1) * 8, W * H);
    while (p < end) {
      const z = Math.floor(p / W), x = p - z * W, n = Math.min(W - x, end - p);
      const a = Math.max(0, Math.ceil((x0 + x / k) / step - pad) - gx0);
      const b = Math.min(cols - 1, Math.floor((x0 + (x + n) / k) / step + pad) - gx0);
      const c = Math.max(0, Math.ceil((z0 + z / k) / step - pad) - gz0);
      const d = Math.min(rows - 1, Math.floor((z0 + (z + 1) / k) / step + pad) - gz0);
      for (let gx = a; gx <= b; gx++) for (let gz = c; gz <= d; gz++) possible[gx * rows + gz] = 1;
      p += n;
    }
  }
  return (gx, gz) => possible[(gx - gx0) * rows + gz - gz0];
}

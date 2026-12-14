import { rasterBits, maskLookup } from '../core/raster-bits.js';

const BAND = 50;
let rcv = null, rg = null;
export function* surfaceBits({ st, x0, z0, RK, RW }) {
  const ext = poly => { let lo = 1e9, hi = -1e9; const r0 = poly[0]; for (let i = 1; i < r0.length; i += 2) { lo = Math.min(lo, r0[i]); hi = Math.max(hi, r0[i]); } return [lo, hi]; };
  const info = [];
  for (const [layers, col] of [[['raised', 'median', 'green'], '#f00'], [['asphalt', 'paving', 'raised', 'median', 'verge'], '#0f0'], [['sand'], '#00f']])
    for (const l of layers) for (const poly of st[l] || []) { const [lo, hi] = ext(poly); info.push({ poly, col, lo: (lo - z0) * RK, hi: (hi - z0) * RK }); }
  if (!info.length) return { raised: null, hard: null, sandb: null };
  if (!rcv) { rcv = document.createElement('canvas'); rcv.width = RW; rcv.height = BAND; rg = rcv.getContext('2d', { willReadFrequently: true }); }
  const bitsR = new Uint8Array(RW * RW / 8), bitsH = new Uint8Array(RW * RW / 8);
  let bitsS = null;   // e6: beach sand, the third channel (null while the tile has none)
  if ((st.sand || []).length) bitsS = new Uint8Array(RW * RW / 8);
  for (let band = 0; band < RW / BAND; band++) {
    const y0 = band * BAND;
    rg.setTransform(1, 0, 0, 1, 0, 0); rg.globalCompositeOperation = 'source-over'; rg.fillStyle = '#000'; rg.fillRect(0, 0, RW, BAND);
    rg.globalCompositeOperation = 'lighter';
    for (const { poly, col, lo, hi } of info) {
      if (hi < y0 || lo > y0 + BAND) continue;
      rg.fillStyle = col; rg.beginPath();
      for (const ring of poly) for (let i = 0; i < ring.length; i += 2) rg[i ? 'lineTo' : 'moveTo']((ring[i] - x0) * RK, (ring[i + 1] - z0) * RK - y0);
      rg.fill('evenodd');
    }
    const img = rg.getImageData(0, 0, RW, BAND).data, px = new Uint32Array(img.buffer, img.byteOffset, RW * BAND), base = band * BAND * RW;
    for (let q = 0, n = RW * BAND; q < n; q++) {
      if (px[q] === 0xff000000) continue; // opaque black: neither mask (little-endian RGBA)
      const b = base + q, o = q * 4;
      if (img[o] > 127) bitsR[b >> 3] |= 1 << (b & 7);
      if (img[o + 1] > 127) bitsH[b >> 3] |= 1 << (b & 7);
      if (bitsS && img[o + 2] > 127) bitsS[b >> 3] |= 1 << (b & 7);
    }
    yield;
  }
  return { raised: bitsR, hard: bitsH, sandb: bitsS };
}

function finish(it) {
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}

function area({ x0, z0, RW, RK }) {
  return [x0, z0, x0 + RW / RK, z0 + RW / RK];
}

export function surfaceTask(job) {
  // The pool can fall back to the page if worker startup fails. Let the
  // world scheduler slice that case rather than doing a whole tile at once.
  if (typeof window !== 'undefined') return { value: null };
  const value = finish(surfaceBits(job)), aoi = area(job);
  if (!job.paint) return { value, transfer: [value.raised, value.hard, value.sandb].filter(Boolean).map(a => a.buffer) };
  const { asphalt = [], paving = [], raised = [], green = [], median = [], verge = [] } = job.st;
  const lawn = green.concat(verge);
  const draw = (layers, k = 1) => finish(rasterBits(layers, aoi, k));
  // The road wear mask deliberately excludes medians and verges. Props
  // include both, in the same layer order as tileSource in props.js.
  value.paint = {
    road: draw([asphalt]), block: draw([paving, raised, green]),
    asphalt: draw([asphalt], 2), paving: draw([paving]),
    kerbed: draw([raised.concat(median), lawn, paving]), lawn: draw([lawn])
  };
  const transfer = [value.raised, value.hard, value.sandb, ...Object.values(value.paint)].filter(Boolean).map(a => a.buffer);
  return { value, transfer };
}

export function paintLookups(job, paint) {
  const aoi = area(job), out = {};
  for (const key in paint) out[key] = maskLookup(paint[key], aoi, key === 'asphalt' ? 2 : 1);
  return out;
}

// Worker and page canvases can use different rasterisers, particularly
// after repeated reads. Check both context modes with sloping edges and
// holes, on separate canvases so the probe cannot change the game's cache.
export function surfaceProbe() {
  const value = [];
  for (const frequent of [true, false]) {
    const cv = document.createElement('canvas');
    cv.width = frequent ? 1000 : 1024;
    cv.height = frequent ? 50 : 128;
    const g = cv.getContext('2d', frequent ? { willReadFrequently: true } : undefined);
    for (let i = 0; i < 5; i++) {
      g.clearRect(0, 0, cv.width, cv.height);
      g.fillStyle = '#fff';
      g.beginPath();
      g.moveTo(-2, 1.3);
      g.lineTo(999.3, 44.7);
      g.lineTo(42.3, 49.2);
      g.rect(18.25, 15.6, 12.1, 14.25);
      g.fill('evenodd');
      const a = g.getImageData(0, 0, cv.width, cv.height).data;
      if (i === 0 || i === 4) {
        const bits = new Uint8Array(cv.width * cv.height / 8);
        for (let j = 0; j < a.length; j += 4) if (a[j+3] > 127) bits[j >> 5] |= 1 << ((j >> 2) & 7);
        value.push(bits);
      }
    }
    cv.width = cv.height = 1;
  }
  return { value, transfer: value.map(a => a.buffer) };
}

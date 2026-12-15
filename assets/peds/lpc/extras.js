// Our own pixel art on top of the LPC layers: the Palermo details LPC does not have (caps, hats, fazzoletto, glasses, stubble, band logos, tattoos, vests, scarves, bags, bottles, dog,
// pram, wheelchair...). Drawn per 64x64 frame in the LPC manner (dark outline, tones from the generator's own cloth ramps) and placed from where the head, the garments and the hands are
// in that frame (A = the anchors of one frame, see anchorsOf).
import { ramp } from './ramps.js';
export const F = 64;
const a = (f, x, y) => (x < 0 || y < 0 || x >= F || y >= F) ? 0 : f[(y * F + x) * 4 + 3];
const put = (f, x, y, c) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= F || y >= F) return; const i = (y * F + x) * 4; f[i] = c[0]; f[i + 1] = c[1]; f[i + 2] = c[2]; f[i + 3] = 255; };
const putOn = (f, mask, x, y, c) => { if (x >= 0 && y >= 0 && x < F && y < F && mask && mask[y * F + x]) put(f, x, y, c); };
export function bbox(f) { let x0 = F, y0 = F, x1 = -1, y1 = -1; for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) if (f[(y * F + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return x1 < 0 ? null : { x0, y0, x1, y1, cx: (x0 + x1) / 2, w: x1 - x0 + 1, h: y1 - y0 + 1 }; }
export const maskOf = f => { const m = new Uint8Array(F * F); for (let i = 0; i < F * F; i++) m[i] = f[i * 4 + 3] ? 1 : 0; return m; };
const key = (x, y) => x + y * 100;
function shape(f, pts, tone, outline) {
  const set = new Set(pts.map(p => key(p[0], p[1]))), out = [];
  for (const [x, y] of pts) put(f, x, y, tone(x, y));
  if (outline) for (const [x, y] of pts) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!set.has(key(x + dx, y + dy))) out.push([x + dx, y + dy]);
  for (const [x, y] of out) put(f, x, y, outline);
}
const ellipse = (cx, cy, rx, ry) => { const p = []; for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) if (((x - cx) / (rx + 0.3)) ** 2 + ((y - cy) / (ry + 0.3)) ** 2 <= 1) p.push([x, y]); return p; };
const rect = (x0, y0, x1, y1) => { const p = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) p.push([x, y]); return p; };
const lit = (R, cx, cy) => (x, y) => { const k = (x - cx) * 0.35 + (y - cy) * 0.5; return R[k < -2 ? 4 : k < 0 ? 3 : k < 2 ? 2 : 1]; };
const sideOf = dir => dir === 'left' ? -1 : dir === 'right' ? 1 : 0;

// ---------- headwear ----------
// Every hat is fitted to the head it sits on: headFit reads the frame itself (the head and its hair as composed) for the top of the hair and the outline of each row down to the brow
// (five rows above the eyes; from behind, where no eye shows, at the same height on the skull), so the crown wraps the head and hides the hair under it instead of perching on top of it.
function headFit(f, A) {
  const { hd: h, dir, eyes } = A, ey = eyes && eyes.length ? Math.min(...eyes.map(e => e.y0)) : (A.ey ?? h.y0 + Math.round(h.h * 0.67));
  const brow = Math.max(h.y0 + 6, ey - 5), xa = Math.round(h.x0) - 3, xb = Math.round(h.x1) + 3, rows = [];
  let top = 64;
  for (let y = 0; y <= brow; y++) { let x0 = -1, x1 = -1; for (let x = xa; x <= xb; x++) if (a(f, x, y) && !(y > h.y0 + 2 && A.torso && A.torso[y * F + x])) { if (x0 < 0) x0 = x; x1 = x; } if (x0 >= 0) { if (top > y) top = y; rows.push([y, x0, x1]); } }
  if (!rows.length) rows.push([brow, xa + 3, xb - 3]);
  const last = rows[rows.length - 1], cx = (last[1] + last[2]) / 2, s = sideOf(dir);
  for (let y = 0; y < h.y0 + 1; y++) for (let x = xa; x <= xb; x++) { const i = (y * F + x) * 4; if (f[i + 3]) f[i + 3] = 0; }   // the hat presses the hair down: whatever stood above the skull goes
  return { top: h.y0, brow, rows, cx, x0: last[1], x1: last[2], w: last[2] - last[1] + 1, s, dir };
}
// the crown of a soft hat: the head's own outline from `from` down to `to`, one pixel wider each side, toned by tone(x, y), outlined dark; rows above the hair's top are rounded off
function shell(f, H, from, to, tone, line, grow = 1, rnd = [3, 1]) {
  const pts = [], byY = new Map(H.rows.map(r => [r[0], r]));
  for (let y = from; y <= to; y++) {   // as wide as the head at the brow (or the hair, where that is wider), the top corners rounded off
    const r = byY.get(y), k = y - from, round = rnd[k] || 0, x0 = Math.min(H.x0, r && y > H.top + 2 ? r[1] : 99), x1 = Math.max(H.x1, r && y > H.top + 2 ? r[2] : -1);
    for (let x = x0 - grow + round; x <= x1 + grow - round; x++) pts.push([x, y]);
  }
  shape(f, pts, tone, line);
}
const litX = (R, x0, x1) => (x, y) => { const u = (x - x0) / Math.max(1, x1 - x0); return R[u < 0.22 ? 4 : u < 0.55 ? 3 : u < 0.85 ? 2 : 1]; };
export function peakedCap(f, A, col = 'white', band = 'navy') {   // the vigile's cap: a white crown, a dark band with a gold badge, a black visor
  const H = headFit(f, A), { dir, s } = H, white = col === 'white';
  const R = white ? [[70, 72, 84], [172, 176, 188], [222, 224, 232], [244, 244, 248], [255, 255, 255]] : [ramp('cloth', col)[0], ...ramp('cloth', col).slice(1)], N = [[14, 18, 36], [30, 38, 70], [52, 62, 104]], V = [[10, 10, 14], [30, 30, 38], [58, 58, 68]], GOLD = [[120, 84, 20], [214, 170, 56], [250, 224, 120]];
  const b = H.brow - 1, cx = Math.round(H.cx);
  const pts = ellipse(H.cx + s, b - 3.5, H.w / 2 + 2.2, 3.6).filter(p => p[1] <= b - 2); shape(f, pts, litX(R, H.x0 - 2, H.x1 + 2), R[0]);   // the flat top, wider than the head
  for (let y = b - 1; y <= b; y++) for (let x = H.x0; x <= H.x1; x++) put(f, x, y, y === b - 1 ? N[2] : N[1]);   // the dark band round the head
  for (let x = H.x0; x <= H.x1; x++) put(f, x, b + 1, N[0]);
  if (dir === 'front') { shape(f, rect(cx - 1, b - 2, cx + 1, b - 1), (x, y) => y === b - 2 ? GOLD[2] : GOLD[1], GOLD[0]); shape(f, rect(cx - Math.round(H.w / 3), b + 1, cx + Math.round(H.w / 3), b + 2), (x, y) => y === b + 1 ? V[2] : V[1], V[0]); }
  else if (dir !== 'back') { const vx = s < 0 ? H.x0 : H.x1; shape(f, rect(s < 0 ? vx - 4 : vx, b + 1, s < 0 ? vx : vx + 4, b + 1), () => V[2], V[0]); put(f, Math.round(H.cx + s * 3), b - 1, GOLD[1]); }
}
export function topHat(f, A, col = 'black') {   // the coachman's top hat: a crown over the head with a red band, a brim wider than the head (kept low: the atlas cell is cut to the tallest figure)
  const H = headFit(f, A), R = ramp('cloth', col), b = H.brow - 1, cw = Math.max(4, Math.round(H.w * 0.4)), cx = Math.round(H.cx) + H.s, t = Math.max(9, H.top - 4);
  shape(f, rect(cx - cw, t, cx + cw, b - 1), litX(R, cx - cw, cx + cw), R[0]);
  for (let x = cx - cw; x <= cx + cw; x++) { put(f, x, b - 2, [132, 30, 40]); put(f, x, b - 3, [92, 22, 30]); }
  shape(f, rect(H.x0 - 2, b, H.x1 + 2, b), (x) => x < cx ? R[4] : R[2], R[0]);
}
export function strawHat(f, A, col = 'tan', band = 'red') {   // the paglietta: a woven crown over the head, a band, a wide flat brim at the brow
  const H = headFit(f, A), R = ramp('cloth', col), Bd = ramp('cloth', band), b = H.brow - 1;
  shell(f, H, H.top - 2, b - 1, (x, y) => ((x + y) & 1) ? R[3] : R[2], R[0], 0);
  for (let x = H.x0; x <= H.x1; x++) { put(f, x, b - 1, Bd[3]); put(f, x, b - 2, Bd[2]); }
  shape(f, ellipse(H.cx, b + 0.5, H.w / 2 + 4, 1.6), (x, y) => ((x + y) & 1) ? R[3] : R[4], R[0]);
}
export function flatCap(f, A, col = 'brown') {   // the coppola: a soft flat crown over the head, pulled forward, with a short stiff peak
  const H = headFit(f, A), R = ramp('cloth', col), b = H.brow - 1, { dir, s } = H;
  shell(f, H, H.top - 1, b, litX(R, H.x0, H.x1), R[0], 1);
  for (let x = H.x0 + 1; x <= H.x1 - 1; x += 2) put(f, x, H.top + 1, R[4]);   // the stitching of the panels
  if (dir === 'front') shape(f, rect(H.x0 + 2, b + 1, H.x1 - 2, b + 1), () => R[1], R[0]);
  else if (dir !== 'back') { const vx = s < 0 ? H.x0 - 1 : H.x1 + 1; shape(f, rect(s < 0 ? vx - 3 : vx, b, s < 0 ? vx : vx + 3, b), () => R[1], R[0]); }
}
export function helmet(f, A, col = 'white') {   // a scooter helmet: a hard shell over the head, down to the brow in front and lower behind, a dark trim and a little visor
  const H = headFit(f, A), R = ramp('cloth', col), D = ramp('cloth', 'charcoal'), { dir } = H, b = H.brow + (dir === 'front' ? 0 : 2);
  shell(f, H, H.top - 2, b, lit(R, H.cx - 3, H.top), R[0], 1, [5, 3, 1, 1]);
  for (let x = H.x0 - 1; x <= H.x1 + 1; x++) put(f, x, b, D[1]);
  if (dir === 'front') shape(f, rect(Math.round(H.cx - 2), b, Math.round(H.cx + 2), b + 1), () => D[2], D[0]);
}
// a baseball cap: a smooth low crown over the head, a button on top; the visor out at the front (or the back: backwards), the strap gap over the forehead when it is worn backwards
export function dark_cap(f, A, col = 'black', backwards = true) {
  const H = headFit(f, A), R = ramp('cloth', col), b = H.brow - 1, { dir, s } = H, cx = Math.round(H.cx);
  shell(f, H, H.top + 1, b, litX(R, H.x0, H.x1), R[0], 1, [3, 1]);   // a low, close-fitting crown
  put(f, cx + s, H.top + 1, R[4]);   // the button
  const visorFront = !backwards, show = visorFront ? (dir === 'front' ? 'front' : dir === 'back' ? null : 'fwd') : (dir === 'back' ? 'front' : dir === 'front' ? null : 'rear');
  const V = [R[0], R[1], R[2]];
  if (show === 'front') { shape(f, rect(H.x0 - 1, b + 1, H.x1 + 1, b + 1), (x) => x < cx ? R[5] || R[4] : R[4], V[0]); shape(f, rect(H.x0 + 1, b + 2, H.x1 - 1, b + 2), () => R[2], V[0]); }   // the visor seen from in front of it: a band below the crown
  else if (show) { const fwd = show === 'fwd' ? s : -s, vx = fwd < 0 ? H.x0 - 1 : H.x1 + 1; shape(f, rect(fwd < 0 ? vx - 4 : vx, b, fwd < 0 ? vx : vx + 4, b), () => V[2], V[0]); }
  if (backwards && dir === 'front') { for (let y = b - 2; y <= b; y++) for (let x = cx - 1; x <= cx + 1; x++) if (A.skinAt && !A.skinAt(x, y + 3)) put(f, x, y, y === b ? R[0] : R[1]); }   // the strap gap
}
// the nonna's fazzoletto: a black cloth over the hair, knotted under the chin
export function fazzoletto(f, A, col = 'black') {
  const { hd: h, dir } = A, R = ramp('cloth', col), s = sideOf(dir), cx = Math.round(h.cx), y0 = h.y0 - 1, y1 = h.y1, pts = [], rx = h.w / 2 + 0.8, browY = y0 + Math.round(h.h * 0.34);
  for (let y = y0; y <= y1 - 1; y++) for (let x = Math.floor(h.x0 - 1); x <= Math.ceil(h.x1 + 1); x++) {
    const dx = (x - h.cx) / rx; let inside;
    if (dir === 'front') { const lim = browY - Math.abs(dx) * 3.2 + (Math.abs(dx) > 0.6 ? 1 : 0); inside = (y <= lim && Math.abs(dx) <= 1.06) || (Math.abs(x - h.cx) > rx - 2.4 && y >= y0 + 2 && y <= y1 - 1 && Math.abs(dx) <= 1.06); }
    else if (dir === 'back') inside = y <= y1 - 1 && Math.abs(dx) <= 1.06 && y >= y0 + (Math.abs(dx) > 0.85 ? 2 : 0);
    else { const back = (x - h.cx) * s < 0.5; inside = Math.abs(dx) <= 1.06 && y >= y0 + (Math.abs(dx) > 0.8 ? 2 : 0) && ((back && y <= y1 - 1) || y <= browY - Math.abs(dx) * 1.5); }
    if (inside && a(f, x, y)) pts.push([x, y]);
  }
  shape(f, pts, lit(R, h.cx - 3, y0), null);
  const set = new Set(pts.map(p => key(p[0], p[1])));
  for (const [x, y] of pts) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!set.has(key(x + dx, y + dy)) && a(f, x + dx, y + dy)) put(f, x + dx, y + dy, R[0]);
  // the knot under the chin: a band across the jaw, a fat knot and two tails, in lighter cloth tones than the head so that it reads against the black dress
  const K = [[6, 6, 10], [56, 58, 74], [108, 114, 136], [176, 182, 204]], knot = (kx, ky, tails) => {
    shape(f, [[kx - 1, ky], [kx, ky], [kx + 1, ky], [kx - 2, ky + 1], [kx - 1, ky + 1], [kx, ky + 1], [kx + 1, ky + 1], [kx + 2, ky + 1], [kx - 1, ky + 2], [kx, ky + 2], [kx + 1, ky + 2]], (x, y) => (x - kx + y - ky < 0 ? K[3] : (x - kx) + (y - ky) > 2 ? K[1] : K[2]), K[0]);
    for (const t of tails) shape(f, [[kx + t * 3, ky + 3], [kx + t * 4, ky + 3], [kx + t * 3, ky + 4], [kx + t * 4, ky + 4], [kx + t * 4, ky + 5], [kx + t * 5, ky + 5]], (x, y) => (y <= ky + 3 ? K[3] : K[2]), K[0]);   // the two ends, splayed
  };
  if (dir === 'front') { for (let x = cx - 4; x <= cx + 4; x++) put(f, x, y1, Math.abs(x - cx) > 2 ? R[2] : K[2]); knot(cx, y1, [-1, 1]); }
  else if (dir === 'back') shape(f, [[cx - 1, y1 - 1], [cx, y1 - 1], [cx + 1, y1 - 1], [cx - 1, y1], [cx, y1], [cx + 1, y1], [cx, y1 + 1]], (x, y) => y < y1 ? K[2] : K[1], K[0]);
  else { const kx = s < 0 ? Math.round(h.x0) + 5 : Math.round(h.x1) - 5; for (let x = kx - 3; x <= kx + 3; x++) put(f, x, y1, R[2]); knot(kx, y1, [-s]); }
}
// ---------- glasses, stubble ----------
const GL = [[18, 14, 20], [58, 34, 24], [150, 96, 44], [236, 236, 244]];   // near-black frame, a tortoiseshell brown, amber flecks, the glint on the lens
function oldRound(f, A, tort = true) {   // round frames, big enough to read: two rings of 5 pixels wide, a bridge and temples
  const { hd: h, dir } = A, ey = A.ey ?? h.y0 + Math.round(h.h * 0.5), cx = Math.round(h.cx);
  const ring = (x, y) => { for (const [dx, dy] of [[-1, -2], [0, -2], [1, -2], [2, -1], [2, 0], [2, 1], [1, 2], [0, 2], [-1, 2], [-2, 1], [-2, 0], [-2, -1]]) put(f, x + dx, y + dy, (dx === -1 && dy === -2 || dx === 2 && dy === 1) && tort ? GL[2] : GL[0]); put(f, x - 1, y - 1, GL[3]); };
  if (dir === 'back') return;
  if (dir === 'front') { ring(cx - 4, ey); ring(cx + 4, ey); put(f, cx - 1, ey - 1, GL[0]); put(f, cx, ey - 1, GL[0]); put(f, cx + 1, ey - 1, GL[0]); put(f, cx - 7, ey - 1, GL[0]); put(f, cx + 7, ey - 1, GL[0]); }
  else { const s = sideOf(dir); ring(cx + s * 3, ey); for (let k = 0; k < 6; k++) put(f, cx + s * (5 + k), ey - 1, GL[0]); }
}
function oldRect(f, A) {   // big dark rectangular frames, thick on the top
  const { hd: h, dir } = A, ey = A.ey ?? h.y0 + Math.round(h.h * 0.5), cx = Math.round(h.cx), K = GL[0], Br = GL[1];
  const box = (x, y, w) => { for (let i = 0; i < w; i++) { put(f, x + i, y - 3, K); put(f, x + i, y - 2, K); put(f, x + i, y + 1, Br); } for (const yy of [-1, 0]) { put(f, x, y + yy, K); put(f, x + w - 1, y + yy, K); } put(f, x + 1, y - 1, GL[3]); };
  if (dir === 'back') return;
  if (dir === 'front') { box(cx - 7, ey, 6); box(cx + 1, ey, 6); put(f, cx - 1, ey - 2, K); put(f, cx, ey - 2, K); put(f, cx - 8, ey - 2, K); put(f, cx + 7, ey - 2, K); }
  else { const s = sideOf(dir); box(s < 0 ? cx - 7 : cx + 2, ey, 5); for (let k = 0; k < 6; k++) put(f, cx + s * (3 + k), ey - 2, K); }
}
// Where the eyes are, read from the head layer itself: [{ x0, x1, y0, y1 }], two for the front (left of the head's middle first), one for a side, none for the back or when the layer shows none.
// The seeds are the pixels in the eye's own ramp (`keys`, the iris); the white of the eye and the dark lashes beside them, which are inside the head's outline (they do not touch its edge), are taken in
// up to three steps from a seed. An elderly head draws its eyes as dark dots only: then the dark pixels inside the outline are the seeds.
export function eyesOf(head, h, dir, keys) {
  if (dir === 'back') return [];
  const px = (x, y) => (head[(y * F + x) * 4] << 16) | (head[(y * F + x) * 4 + 1] << 8) | head[(y * F + x) * 4 + 2], op = (x, y) => x >= 0 && y >= 0 && x < F && y < F && head[(y * F + x) * 4 + 3] > 0;
  const inside = (x, y) => op(x, y) && op(x - 1, y) && op(x + 1, y) && op(x, y - 1) && op(x, y + 1), white = (x, y) => px(x, y) === 0xf2f7f8, dark = (x, y) => head[(y * F + x) * 4] < 45 && head[(y * F + x) * 4 + 1] < 40;
  const x0 = Math.round(h.x0), x1 = Math.round(h.x1), mid = Math.round(h.cx), got = new Set();
  const seed = (test) => { for (let y = h.y0 + 1; y < h.y1; y++) for (let x = x0 + 1; x < x1; x++) if (inside(x, y) && test(x, y)) got.add(x + y * F); };
  seed((x, y) => keys.has(px(x, y)) && !white(x, y));
  if (!got.size) seed(dark);
  if (dir !== 'front' && got.size) {   // a side: only the eye at the face's edge, not other dark pixels of the head
    const xs = [...got].map(k => k % F), fx = sideOf(dir) < 0 ? Math.min(...xs) : Math.max(...xs);
    for (const k of [...got]) if (Math.abs(k % F - fx) > 3) got.delete(k);
  }
  const sy = [...got].map(k => (k / F) | 0), ya = Math.min(...sy) - 1, yb = Math.max(...sy) + 1;   // (the rows of the seeds, one more either way)
  for (let step = 0; step < 3; step++) for (const k of [...got]) { const x = k % F, y = (k / F) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (yy >= ya && yy <= yb && inside(xx, yy) && (white(xx, yy) || dark(xx, yy))) got.add(xx + yy * F); } }
  const groups = dir === 'front' ? [[], []] : [[]];
  for (const k of got) { const x = k % F, y = (k / F) | 0; groups[dir === 'front' ? (x < mid ? 0 : 1) : 0].push([x, y]); }
  const out = [];
  for (const g of groups) if (g.length) {
    const e = { x0: Math.min(...g.map(q => q[0])), x1: Math.max(...g.map(q => q[0])), y0: Math.min(...g.map(q => q[1])), y1: Math.max(...g.map(q => q[1])) };
    for (let n = 0; e.x1 - e.x0 < 3; n++) { if (n & 1) e.x0--; else e.x1++; }   // a lens is at least 4 wide and 3 high inside, whatever the eye is
    while (e.y1 - e.y0 < 2) { e.y1++; if (e.y1 - e.y0 < 2) e.y0--; }
    out.push(e);
  }
  return out.length === groups.length ? out : [];
}
// a lens frame round an eye: one pixel of frame all round, the top on two rows when `thick`; the glint is left out so the eye shows
const lens = (f, e, col, thick, round) => {   // round: the four corners are left out
  for (let x = e.x0 - 1; x <= e.x1 + 1; x++) { const edge = round && (x === e.x0 - 1 || x === e.x1 + 1); if (!edge) { put(f, x, e.y0 - 1, col); if (thick) put(f, x, e.y0 - 2, col); put(f, x, e.y1 + 1, col); } }
  for (let y = e.y0; y <= e.y1; y++) { put(f, e.x0 - 1, y, col); put(f, e.x1 + 1, y, col); }
};
// the arm of the side view: from the back edge of the lens, along the top of the eye, to the ear; the bridge of the front: between the two lenses at the top of the eye; a short temple stub outside each lens
function frameParts(f, A, K) {
  const { hd: h, dir, eyes } = A;
  if (dir === 'front') { const [l, r] = eyes; for (let x = l.x1 + 2; x < r.x0 - 1; x++) put(f, x, l.y0, K); put(f, l.x0 - 2, l.y0, K); put(f, r.x1 + 2, r.y0, K); }
  else { const s = sideOf(dir), e = eyes[0]; for (let x = s < 0 ? e.x1 + 2 : e.x0 - 2, n = 0; n < 6; n++, x -= s) put(f, x, e.y0, K); }
}
export function roundGlasses(f, A, tort = true) {   // round frames over the eyes (tortoiseshell flecks if asked)
  const { dir, eyes } = A; if (dir === 'back') return;
  if (!eyes || !eyes.length) return oldRound(f, A, tort);
  for (const e of eyes) { lens(f, e, GL[0], false, true); if (tort) { put(f, e.x0, e.y0 - 1, GL[2]); put(f, e.x1 + 1, e.y1, GL[2]); } }
  frameParts(f, A, GL[0]);
}
export function rectGlasses(f, A) {   // thin dark rectangular frames round the eyes
  const { dir, eyes } = A; if (dir === 'back') return;
  if (!eyes || !eyes.length) return oldRect(f, A);
  for (const e of eyes) lens(f, e, GL[0], false);
  frameParts(f, A, GL[0]);
}
export function stubble(f, A, skin) {
  const { hd: h, dir } = A; if (dir === 'back') return; const D = [skin[1], skin[0]], y0 = h.y0 + Math.round(h.h * 0.62), y1 = h.y1 - 1;
  for (let y = y0; y <= y1; y++) for (let x = Math.round(h.x0); x <= Math.round(h.x1); x++) {
    const i = (y * F + x) * 4; if (f[i + 3] === 0) continue;
    if (!A.skinAt(x, y)) continue; if (((x * 7 + y * 13) % 7) < 2) put(f, x, y, D[((x + y) >> 1) & 1]);
  }
}
// ---------- garments (clipped to the torso mask) ----------
const LOGO = {
  letters: [[-3, 0], [-2, 0], [-1, 0], [1, 0], [2, 0], [3, 0], [-3, 1], [-1, 1], [1, 1], [3, 1], [-2, 2], [-1, 2], [0, 2], [1, 2], [2, 2], [-3, 3], [3, 3], [-2, 4], [-1, 4], [1, 4], [2, 4]],
  skull: [[-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-3, 1], [-2, 1], [0, 1], [2, 1], [3, 1], [-3, 2], [-2, 2], [-1, 2], [0, 2], [1, 2], [2, 2], [3, 2], [-2, 3], [0, 3], [2, 3], [-1, 4], [1, 4]],
  stripe: [[-4, 1], [-3, 1], [-2, 1], [-1, 1], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [-4, 2], [-3, 2], [-2, 2], [-1, 2], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2]],
};
export function bandPrint(f, A, kind = 'letters', col = 'white', back = false) {
  const { hd: h, dir, torso } = A; if (dir === 'left' || dir === 'right' || (dir === 'back' && !back)) return; const R = ramp('cloth', col), cx = Math.round(h.cx), cy = h.y1 + 5;
  const t = dir === 'back' ? LOGO.stripe : LOGO[kind] || LOGO.letters;
  for (const [dx, dy] of t) putOn(f, torso, cx + dx, cy + dy, R[dy === 1 ? 3 : 4]);
}
export function suitFront(f, A, tie = 'red') {   // a white shirt V and a tie between the dark jacket edges
  const { hd: h, dir, torso } = A; if (dir === 'back') return; const cx = Math.round(h.cx) + (dir === 'front' ? 0 : -sideOf(dir)), W = ramp('cloth', 'white'), T = ramp('cloth', tie), y = h.y1;
  if (dir === 'front') { for (let k = 0; k < 6; k++) for (let dx = -Math.max(0, 2 - (k >> 1)); dx <= Math.max(0, 2 - (k >> 1)); dx++) putOn(f, torso, cx + dx, y + 2 + k, W[4]); }
  for (let k = 0; k < 9; k++) putOn(f, torso, cx, y + 3 + k, k < 2 ? T[4] : T[3]); putOn(f, torso, cx, y + 12, T[2]);
}
export function leatherJacket(f, A, col = 'black', open = false, tee = null) {   // tee: '#rrggbb' of the tee seen between the open fronts (default near black)
  const T = tee ? [parseInt(tee.slice(1, 3), 16), parseInt(tee.slice(3, 5), 16), parseInt(tee.slice(5, 7), 16)] : [44, 44, 52];   // open: worn open, the tee showing in a strip down the front (no zip)   // a sheen on the shoulders and arms, a zip, a collar: leather over the plain long-sleeve layer
  const { hd: h, dir, torso } = A, R = ramp('cloth', col), cx = Math.round(h.cx), y1 = h.y1;
  for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) if (torso[y * F + x] && y >= y1 + 1 && y <= y1 + 4 && ((x + y) % 3 === 0)) put(f, x, y, R[4]);
  if (open) {   // the tee between the two fronts of the jacket, from the collar to the waist, the edges of the jacket lit
    if (dir === 'front') for (let y = y1 + 3; y < y1 + 17; y++) { for (let x = cx - 1; x <= cx + 1; x++) putOn(f, torso, x, y, T); putOn(f, torso, cx - 2, y, R[3]); putOn(f, torso, cx + 2, y, R[3]); }
  } else if (dir !== 'back') for (let y = y1 + 3; y < y1 + 15; y++) putOn(f, torso, cx + (dir === 'front' ? 0 : -sideOf(dir)), y, y % 2 ? [150, 150, 160] : R[1]);
  if (dir === 'front' && !open) { putOn(f, torso, cx - 2, y1 + 2, R[4]); putOn(f, torso, cx + 2, y1 + 2, R[4]); putOn(f, torso, cx - 1, y1 + 3, R[5]); putOn(f, torso, cx + 1, y1 + 3, R[5]); }
  for (let y = y1 + 5; y < y1 + 15; y++) for (let x = 0; x < F; x++) if (torso[y * F + x] && (!torso[y * F + x - 1] || !torso[y * F + x + 1]) && (x + y) % 2) put(f, x, y, R[3]);
}
export function patches(f, A, cols = ['red', 'white', 'sky', 'yellow']) {   // patches on a denim vest, most on the back
  const { hd: h, dir, torso } = A; if (dir === 'left' || dir === 'right') return; const y1 = h.y1, cx = Math.round(h.cx), n = dir === 'back' ? 6 : 3;
  for (let k = 0; k < n; k++) { const R = ramp('cloth', cols[k % cols.length]), px = cx + ((k * 7) % 9) - 4, py = y1 + 4 + ((k * 5) % 7); for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) putOn(f, torso, px + dx, py + dy, dx + dy === 0 ? R[4] : R[3]); }
}
export function rosaScarf(f, A, c1 = 'rosanero', c2 = 'black') {   // the match-day scarf: pink and black bars around the neck and two tails down the chest
  const { hd: h, dir, torso } = A, P = ramp('cloth', c1), K = ramp('cloth', c2), cx = Math.round(h.cx), y = h.y1 - 1;
  const w = dir === 'front' || dir === 'back' ? 4 : 3; for (let x = cx - w; x <= cx + w; x++) for (let k = 0; k < 3; k++) put(f, x, y + k, (Math.floor((x + 40) / 2) & 1) ? P[3] : K[2]);
  if (dir === 'front') for (const dx of [-1, 1]) for (let k = 0; k < 7; k++) putOn(f, torso, cx + dx, y + 3 + k, ((k >> 1) & 1) ? K[2] : P[3]);
}
// a beach towel under a sitting figure, seen from a low angle: wider than the person, two colours in stripes, a dark rim under the near edge. Only fills what the figure leaves empty.
export function towel(f, A, c1 = 'red', c2 = 'white') {
  const m = A.bodyMask; let y1 = -1, x0 = F, x1 = -1;
  for (let y = F - 1; y >= 0 && y1 < 0; y--) for (let x = 0; x < F; x++) if (m[y * F + x]) { y1 = y; break; }
  if (y1 < 0) return;
  for (let y = y1 - 6; y <= y1; y++) for (let x = 0; x < F; x++) if (m[y * F + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
  const P = ramp('cloth', c1), Q = ramp('cloth', c2), inset = [3, 1, 0, 0];
  for (let r = 0; r < 4; r++) for (let x = x0 - 4 + inset[r]; x <= x1 + 4 - inset[r]; x++) {
    const y = y1 - 2 + r; if (a(f, x, y)) continue;
    put(f, x, y, r === 3 ? P[0] : (x >> 1) & 1 ? P[3] : Q[4]);
  }
}
export function bandolier(f, A, col = 'white') {
  const { hd: h, torso } = A, R = ramp('cloth', col), cx = h.cx, y1 = h.y1; for (let k = 0; k < 12; k++) for (const dy of [0, 1]) putOn(f, torso, Math.round(cx - 5 + k * 0.9), y1 + 3 + k * 0.8 + dy, k % 2 ? R[4] : R[3]);
}
export function chain(f, A, col = 'yellow') {
  const { hd: h, dir } = A; if (dir === 'back') return; const R = ramp('cloth', col), cx = Math.round(h.cx), y = h.y1; for (const [dx, dy] of [[-3, 0], [-2, 1], [-1, 2], [0, 2], [1, 2], [2, 1], [3, 0]]) put(f, cx + dx - (dir === 'front' ? 0 : sideOf(dir) * 2), y + dy + 1, R[4]);
}
export function stripe(f, A, col = 'white') {   // the tracksuit stripe on the outer edge of sleeves and legs
  const { dir, torso, bodyMask } = A; if (dir === 'left' || dir === 'right') return; const R = ramp('cloth', col);
  for (const m of [torso, bodyMask]) if (m) for (let y = 0; y < F; y++) { let x0 = -1, x1 = -1; for (let x = 0; x < F; x++) if (m[y * F + x]) { if (x0 < 0) x0 = x; x1 = x; } if (x0 >= 0 && y > A.hd.y1 + 5 && y < A.hd.y1 + 30) { put(f, x0 + 1, y, R[4]); put(f, x1 - 1, y, R[4]); } }
}
export function ripKnees(f, A, skin) {
  const { hd: h, dir } = A; if (dir !== 'front') return; const cy = h.y1 + 20, cx = Math.round(h.cx);
  for (const dx of [-4, 3]) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1], [1, 2]]) if (a(f, cx + dx + x, cy + y)) put(f, cx + dx + x, cy + y, skin[3]);
}
export function tattoo(f, A, where = 'arms', side = null, ink = [[40, 52, 84], [70, 86, 120]]) {   // ink over the skin of the arms (and the neck); side 'right' keeps it to the person's right arm (the left of the picture from the front, the right from behind; both arms show in profile)
  const { hd: h, dir } = A; const y0 = where === 'neck' ? h.y1 - 1 : h.y1 + 4, y1 = where === 'neck' ? h.y1 + 2 : h.y1 + 24;
  for (let y = y0; y <= y1; y++) for (let x = 0; x < F; x++) {
    if (!A.skinAt(x, y)) continue; if (where === 'neck' && Math.abs(x - h.cx) > 3) continue;
    if (side === 'right' && where === 'arms' && ((dir === 'front' && x > h.cx) || (dir === 'back' && x < h.cx))) continue;
    if (side ? ((x * 3 + y * 5) % 7 < 2 && y > h.y1 + 9) : (((x * 3 + y * 5) % 7 < 3) || y % 4 === 0)) put(f, x, y, ink[(x + y) & 1]);   // a side asks for a sparse ink on the forearm only
  }
}
export function earring(f, A, col = 'silver') { const { hd: h, dir } = A; if (dir === 'back') return; const y = h.y0 + Math.round(h.h * 0.62); put(f, Math.round(h.x0) + (dir === 'right' ? 12 : 0), y, [225, 225, 235]); if (dir === 'front') put(f, Math.round(h.x1), y, [225, 225, 235]); }
// ---------- things in the hand ----------
export function bottle(f, x, y, col = 'forest', tilt = 0) {
  const R = ramp('cloth', col); for (let k = 0; k < 5; k++) put(f, x + (k > 3 ? tilt : 0), y - k, k < 2 ? R[3] : R[2]); put(f, x + tilt, y - 5, R[1]); put(f, x + tilt, y - 6, R[0]); put(f, x + 1, y - 2, R[4]); put(f, x - 1, y - 2, R[1]);
}
export function glass(f, x, y, col = 'orange') { const R = ramp('cloth', col); shape(f, rect(x - 1, y - 4, x + 1, y), (px, py) => (py === y - 4 ? [245, 240, 230] : R[3]), R[0]); }
export function bag(f, x, y, col = 'forest') { const R = ramp('cloth', col); shape(f, rect(x - 2, y, x + 2, y + 5), (px, py) => (py === y ? R[1] : R[3]), R[0]); put(f, x - 1, y - 1, R[0]); put(f, x + 1, y - 1, R[0]); put(f, x - 1, y - 2, R[0]); put(f, x + 1, y - 2, R[0]); }
export function purse(f, x, y, col = 'brown') { const R = ramp('cloth', col); shape(f, rect(x - 2, y, x + 2, y + 3), (px, py) => (py === y ? R[1] : R[3]), R[0]); put(f, x, y + 1, [230, 200, 80]); }
export function briefcase(f, x, y, col = 'walnut') { const R = ramp('cloth', col); shape(f, rect(x - 3, y, x + 3, y + 5), (px, py) => (py === y + 2 ? R[1] : R[3]), R[0]); put(f, x, y + 2, [230, 200, 80]); put(f, x - 1, y - 1, R[0]); put(f, x, y - 1, R[0]); put(f, x + 1, y - 1, R[0]); }
export function phone(f, x, y) { shape(f, rect(x, y, x + 1, y + 2), (px, py) => (py === y ? [200, 230, 255] : [40, 40, 50]), [10, 10, 14]); }
export function helmetHand(f, x, y, col = 'white') { const R = ramp('cloth', col); shape(f, ellipse(x, y + 3, 3, 2.6), lit(R, x - 1, y + 1), R[0]); put(f, x, y + 4, [30, 30, 36]); }
export function backpack(f, A, col = 'rose') {
  const { hd: h, dir } = A, R = ramp('cloth', col), cx = Math.round(h.cx), y = h.y1 + 3, s = sideOf(dir);
  if (dir === 'back') shape(f, rect(cx - 5, y, cx + 5, y + 11), (px, py) => (py > y + 7 ? R[2] : R[3]), R[0]);
  else if (dir === 'front') { for (let k = 0; k < 9; k++) { put(f, cx - 4, y + k, R[1]); put(f, cx + 4, y + k, R[1]); } put(f, cx - 6, y + 7, R[3]); put(f, cx + 6, y + 7, R[3]); }
  else shape(f, rect(cx - s * 6 - (s < 0 ? 0 : 3), y + 1, cx - s * 6 + (s < 0 ? 3 : 0), y + 11), (px, py) => (py > y + 7 ? R[2] : R[3]), R[0]);
}
// the dog on its lead (a small trotting dog just in front of the walker's feet)
export function dog(f, A, col = 'tan', pose = 0) {   // a small dog on a lead beside the walker, about 0.4 m high
  const { hd: h, dir } = A, R = ramp('cloth', col), dark = ramp('cloth', 'charcoal'), s = dir === 'front' || dir === 'back' ? 0 : sideOf(dir), fy = Math.min(62, h.y1 + 26), cx = Math.round(h.cx), step = pose === 1 ? 1 : pose === 3 ? -1 : 0;
  const tone = (x, y, top) => (y <= top ? R[4] : y >= top + 3 ? R[2] : R[3]);
  if (s) {   // from the side, facing the same way as the walker: u runs to the front of the dog, v up from the ground
    const fx = cx + s * 9, X = u => fx + s * u, Y = v => fy - 1 - v, put2 = (u, v, c) => put(f, X(u), Y(v), c), at = (u0, v0, u1, v1) => rect(Math.min(X(u0), X(u1)), Y(v1), Math.max(X(u0), X(u1)), Y(v0));
    for (const [u, k] of [[-4, 1], [-3, -1], [2, -1], [3, 1]]) { const x = X(u) + step * k; shape(f, [[x, Y(0)], [x, Y(1)], [x, Y(2)], [x, Y(3)]], (px, py) => py === Y(0) ? R[1] : R[2], R[0]); }   // four legs, swinging
    shape(f, at(-5, 4, 3, 8), (x, y) => tone(x, y, Y(8)), R[0]);                                  // the body
    shape(f, at(4, 6, 7, 10), (x, y) => tone(x, y, Y(10)), R[0]);                                  // the head
    shape(f, at(7, 6, 8, 8), () => R[2], R[0]); put2(8, 8, dark[1]);                              // the snout and its nose
    shape(f, at(3, 10, 4, 12), () => R[1], R[0]); put2(6, 9, dark[0]);                             // the ear and the eye
    shape(f, [[X(-6), Y(8)], [X(-7), Y(9)], [X(-7), Y(10)]], () => R[3], R[0]);                    // the tail up
    for (let u = -4; u <= 2; u += 2) put2(u, 8, R[5] || R[4]);
  } else if (dir === 'front') {
    const fx = cx + 8;
    shape(f, rect(fx - 3, fy - 8, fx + 3, fy - 4), (x, y) => tone(x, y, fy - 8), R[0]);                 // the chest
    shape(f, rect(fx - 3, fy - 3, fx - 2, fy - 1), (x, y) => y === fy - 1 ? R[1] : R[2], R[0]); shape(f, rect(fx + 2, fy - 3, fx + 3, fy - 1), (x, y) => y === fy - 1 ? R[1] : R[2], R[0]);
    shape(f, rect(fx - 2, fy - 12, fx + 2, fy - 8), (x, y) => tone(x, y, fy - 12), R[0]);               // the head
    shape(f, [[fx - 3, fy - 13], [fx - 3, fy - 12], [fx - 3, fy - 11]], () => R[1], R[0]); shape(f, [[fx + 3, fy - 13], [fx + 3, fy - 12], [fx + 3, fy - 11]], () => R[1], R[0]);   // the ears
    put(f, fx - 1, fy - 10, dark[0]); put(f, fx + 1, fy - 10, dark[0]); put(f, fx, fy - 8, dark[1]);
  } else {
    const fx = cx + 8;
    shape(f, rect(fx - 3, fy - 9, fx + 3, fy - 4), (x, y) => tone(x, y, fy - 9), R[0]);
    shape(f, rect(fx - 3, fy - 3, fx - 2, fy - 1), (x, y) => y === fy - 1 ? R[1] : R[2], R[0]); shape(f, rect(fx + 2, fy - 3, fx + 3, fy - 1), (x, y) => y === fy - 1 ? R[1] : R[2], R[0]);
    shape(f, rect(fx - 2, fy - 12, fx + 2, fy - 10), (x, y) => R[3], R[0]); shape(f, [[fx, fy - 10], [fx + 1, fy - 11], [fx + 1, fy - 12]], () => R[3], R[0]);   // the head over the shoulder, the tail
  }
}
export function stroller(f, A, c1 = 'sky', c2 = 'navy') {   // a pram pushed in front of the mother, nearly as high as her hip
  const { hd: h, dir } = A, R = ramp('cloth', c1), S = ramp('cloth', c2), s = dir === 'front' || dir === 'back' ? 0 : sideOf(dir), fy = Math.min(62, h.y1 + 27), cx = Math.round(h.cx), wheel = [[34, 34, 42], [58, 58, 68]], ink = [10, 10, 14];
  if (s) {
    const px = cx + s * 12, X = u => px + s * u, Y = v => fy - 1 - v, at = (u0, v0, u1, v1) => rect(Math.min(X(u0), X(u1)), Y(v1), Math.max(X(u0), X(u1)), Y(v0));
    for (let k = 0; k < 9; k++) put(f, X(-6 - k), Y(10 + (k >> 1)), [20, 20, 26]);                                            // the handle, back to the mother's hands
    put(f, X(-6), Y(9), [20, 20, 26]);
    shape(f, at(-6, 4, 6, 9), (x, y) => (y === Y(9) ? S[4] : y === Y(4) ? S[1] : S[2]), S[0]);                                // the basket
    shape(f, ellipse(X(-2), Y(11), 5.2, 3), lit(R, X(-2) - 2, Y(13)), R[0]);                                                   // the hood
    shape(f, rect(X(-3) < X(3) ? X(-3) : X(3), Y(3), X(-3) < X(3) ? X(3) : X(-3), Y(3)), () => [90, 90, 100], ink);            // the frame
    for (const u of [-4, 4]) { shape(f, ellipse(X(u), Y(1.5), 2.4, 2.4), (x, y) => (x + y) & 1 ? wheel[0] : wheel[1], ink); put(f, X(u), Y(1), [190, 190, 200]); }   // two wheels
  } else {
    const px = cx;
    shape(f, rect(px - 6, fy - 10, px + 6, fy - 5), (x, y) => (y === fy - 10 ? S[4] : y === fy - 5 ? S[1] : S[2]), S[0]);
    shape(f, ellipse(px, fy - 12, 6, 3), lit(R, px - 2, fy - 14), R[0]);
    for (const dx of [-6, 6]) shape(f, ellipse(px + dx, fy - 2, 2.2, 2.2), (x, y) => (x + y) & 1 ? wheel[0] : wheel[1], ink);
    shape(f, rect(px - 5, fy - 4, px + 5, fy - 4), () => [90, 90, 100], ink);
  }
}
// ---------- hands and anchors ----------
export function handsOf(f, A, y0, y1) {
  const { hd: h, dir } = A, found = [];
  for (let y = Math.round(y0); y <= Math.round(y1); y++) for (let x = 2; x < F - 2; x++) if (A.skinAt(x, y)) found.push([x, y]);
  if (!found.length) return { l: { x: Math.round(h.cx - 9), y: Math.round(h.y1 + 20) }, r: { x: Math.round(h.cx + 9), y: Math.round(h.y1 + 20) } };
  const lowest = pts => pts.reduce((b, p) => (!b || p[1] > b[1] || (p[1] === b[1] && Math.abs(p[0] - h.cx) > Math.abs(b[0] - h.cx))) ? p : b, null);
  if (dir === 'left' || dir === 'right') { const p = lowest(found); return { l: { x: p[0], y: p[1] }, r: { x: p[0], y: p[1] } }; }
  const L = found.filter(p => p[0] < h.cx), Rr = found.filter(p => p[0] >= h.cx), pl = L.length ? lowest(L) : [h.cx - 9, h.y1 + 20], pr = Rr.length ? lowest(Rr) : [h.cx + 9, h.y1 + 20];
  return { l: { x: pl[0], y: pl[1] }, r: { x: pr[0], y: pr[1] } };
}
// a bottle held up to the mouth: a 2 pixel body, a neck and a cap, outlined, so it reads as a bottle and not as a line across the face
function bottleUp(f, x, y, col) {
  const R = ramp('cloth', col), pts = [...rect(x - 1, y - 4, x, y), [x, y - 5], [x, y - 6]];
  shape(f, pts, (px, py) => py <= y - 5 ? R[2] : px === x - 1 ? R[4] : R[2], R[0]); put(f, x, y - 6, [230, 220, 190]); put(f, x - 1, y - 1, R[5]);
}
// the arm that raises a drink to the mouth. The hanging forearm of the LPC pose is taken away and redrawn bent up: a thick, outlined forearm in the colour of the sleeve (or the skin),
// a fist, and the bottle or glass at the mouth. Standing: the elbow stays where it was. Sitting (A.sit): the hand that rests on the knee brings the drink up.
export function sip(f, A, hand, skin, kind, col, drawGlass = glass) {
  const { hd: h, dir } = A, s = sideOf(dir), cx = Math.round(h.cx), sit = !!A.sit, my = h.y0 + Math.round(h.h * 0.72), shown = dir !== 'back';
  const skinAt = (x, y) => A.skinAt(x, y), runMid = (x, y) => { let a0 = x, a1 = x; while (skinAt(a0 - 1, y)) a0--; while (skinAt(a1 + 1, y)) a1++; return Math.round((a0 + a1) / 2); };
  let hx = runMid(hand.x, hand.y), hy = hand.y;
  if (sit) {   // the hand on the knee: the skin below the chin that sticks out furthest to the front
    const pts = []; for (let y = Math.round(h.y1) + 1; y <= Math.round(h.y1) + 14; y++) for (let x = 2; x < F - 2; x++) if (skinAt(x, y)) pts.push([x, y]);
    if (pts.length) { const fx0 = pts.reduce((m, p) => Math.min(m, s > 0 ? -p[0] : p[0]), 1e9), near = pts.filter(p => (s > 0 ? -p[0] : p[0]) <= fx0 + 4); hx = Math.round(near.reduce((t, p) => t + p[0], 0) / near.length); hy = Math.round(near.reduce((t, p) => t + p[1], 0) / near.length); }
  }
  const side = s || (hx >= cx ? 1 : -1), ex = hx, ey = sit ? hy : hy - 5, base = my + (kind === 'glass' ? 4 : 6);
  const fx = dir === 'front' ? cx + side * 2 : dir === 'back' ? cx + side * 6 : (s < 0 ? Math.round(h.x0) + 3 : Math.round(h.x1) - 3);
  // the colour of the arm: the sleeve or skin just above the elbow
  let ac = [skin[3][0], skin[3][1], skin[3][2]], sleeve = false;
  for (let k = 2; k < 8 && !sit; k++) { const i = ((ey - k) * F + hx) * 4; if (ey - k >= 0 && f[i + 3]) { ac = [f[i], f[i + 1], f[i + 2]]; sleeve = !skinAt(hx, ey - k); break; } }
  // take the hanging forearm away
  if (!sit) {
    if (dir === 'front' || dir === 'back') { for (let y = ey + 1; y <= hy + 2; y++) for (let x = 0; x < F; x++) if (side * (x - cx) >= 9) f[(y * F + x) * 4 + 3] = 0; }
    else {
      const kill = []; for (let y = ey + 1; y <= hy + 2; y++) for (let x = hx - 3; x <= hx + 3; x++) if (skinAt(x, y)) kill.push([x, y]);
      const ks = new Set(kill.map(p => key(p[0], p[1])));
      for (const [x, y] of kill) { let c = null; for (let d = 1; d < 9 && !c; d++) for (const sx of [x - d, x + d]) { if (sx < 0 || sx >= F || ks.has(key(sx, y)) || skinAt(sx, y)) continue; const i = (y * F + sx) * 4; if (f[i + 3]) { c = [f[i], f[i + 1], f[i + 2]]; break; } } const i = (y * F + x) * 4; if (c) { f[i] = c[0]; f[i + 1] = c[1]; f[i + 2] = c[2]; } else f[i + 3] = 0; }
    }
  }
  // the forearm: a thick stroke from the elbow to the fist, light on its upper edge, dark on its lower edge, outlined
  const tx = fx, ty = base - 1, n = Math.max(Math.abs(tx - ex), Math.abs(ty - ey), 1), pts = [], seen = new Set();
  for (let k = 0; k <= n; k++) { const px = ex + (tx - ex) * k / n, py = ey + (ty - ey) * k / n; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x = Math.round(px) + dx, y = Math.round(py) + dy; if ((x - px) ** 2 + (y - py) ** 2 <= 2.6 && !seen.has(key(x, y))) { seen.add(key(x, y)); pts.push([x, y]); } } }
  const light = ac.map(v => Math.min(255, v + 26)), dark = ac.map(v => Math.round(v * 0.78)), line = sleeve ? ac.map(v => Math.round(v * 0.3)) : skin[0];
  shape(f, pts, (x, y) => (!seen.has(key(x - 1, y - 1)) || !seen.has(key(x, y - 1))) ? light : (!seen.has(key(x + 1, y + 1)) || !seen.has(key(x, y + 1))) ? dark : ac, line);
  if (shown) {
    shape(f, rect(fx - 1, base - 2, fx + 1, base), (x, y) => (y === base - 2 ? skin[4] : skin[3]), skin[0]);   // the fist round the bottle
    if (kind === 'glass') drawGlass(f, fx, base - 1, col); else bottleUp(f, fx, base, col);
  } else shape(f, rect(fx - 1, base - 1, fx + 1, base + 1), () => skin[3], skin[0]);
}
// ---------- the officina's mechanic (assets/peds/lpc/garage.png only) ----------
export function wrench(f, x, y, s = 1) {   // an open-ended spanner held up, a little forward
  const M = [[44, 48, 56], [120, 126, 136], [178, 184, 194], [232, 236, 244]];
  for (let k = 0; k < 8; k++) { const px = x + Math.round(s * k * 0.25); put(f, px, y - 1 - k, M[2]); put(f, px + 1, y - 1 - k, M[1]); put(f, px - 1, y - 1 - k, M[0]); }
  const hx = x + Math.round(s * 2), hy = y - 10;
  shape(f, [[hx - 1, hy], [hx - 1, hy + 1], [hx, hy + 1], [hx + 1, hy + 1], [hx + 2, hy + 1], [hx + 2, hy], [hx - 1, hy - 1], [hx + 2, hy - 1]], (px, py) => py === hy - 1 ? M[3] : M[2], M[0]);
}
export function rag(f, A, col = 'red') {   // a rag in the back pocket, hanging at the hip
  const { hd: h, dir } = A, R = ramp('cloth', col), s = sideOf(dir), x = dir === 'back' ? Math.round(h.cx) + 5 : dir === 'front' ? Math.round(h.cx) - 7 : Math.round(h.cx) + (s < 0 ? 5 : -5), y = Math.round(h.y1) + 12;
  shape(f, [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1], [x + 1, y + 2]], (px, py) => (py === y ? R[4] : R[3]), R[0]);
}
export function bib(f, A, col = 'navy') {   // the bib of the dungarees: a darker panel with a pocket, and the straps over the shoulders
  const { hd: h, dir } = A; if (dir === 'left' || dir === 'right') return;
  const R = ramp('cloth', col), cx = Math.round(h.cx), y0 = Math.round(h.y1) + 3, y1 = y0 + 8;
  for (let y = y0 - 3; y <= y1; y++) for (let x = cx - 5; x <= cx + 5; x++) {
    const strap = y < y0 && (Math.abs(x - cx) === 4 || Math.abs(x - cx) === 5), panel = y >= y0 && Math.abs(x - cx) <= 4 && dir === 'front';
    if ((strap || panel) && A.torso[y * F + x]) put(f, x, y, strap ? R[2] : (y === y0 ? R[1] : R[2]));
  }
  if (dir === 'front') { for (let x = cx - 2; x <= cx + 2; x++) { put(f, x, y0 + 2, R[1]); put(f, x, y0 + 5, R[1]); } put(f, cx - 2, y0 + 3, R[1]); put(f, cx + 2, y0 + 3, R[1]); put(f, cx - 4, y0 - 1, [236, 200, 90]); put(f, cx + 4, y0 - 1, [236, 200, 90]); }
}
// ---------- the stands (assets/peds/lpc/tifosi.png only) ----------
// Both arms up and a pink and black scarf stretched between the hands, seen from the front: what the fans of the Barbera do. The hanging arms of the LPC pose are taken away first.
export function cheer(f, A, skin) {
  const { hd: h, dir } = A; if (dir !== 'front') return;
  const cx = Math.round(h.cx), sh = Math.round(h.y1) + 5, top = Math.round(h.y0) - 6;
  for (let y = sh + 4; y < F; y++) for (let x = 0; x < F; x++) if (Math.abs(x - cx) >= 9) f[(y * F + x) * 4 + 3] = 0;   // the arms that hung at the sides
  for (const sg of [-1, 1]) {
    const x0 = cx + sg * 8, y0 = sh + 2, x1 = cx + sg * 11, y1 = top + 1, n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), pts = [], seen = new Set();
    for (let k = 0; k <= n; k++) { const px = x0 + (x1 - x0) * k / n, py = y0 + (y1 - y0) * k / n; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x = Math.round(px) + dx, y = Math.round(py) + dy; if ((x - px) ** 2 + (y - py) ** 2 <= 2.4 && !seen.has(key(x, y))) { seen.add(key(x, y)); pts.push([x, y]); } } }
    shape(f, pts, (x, y) => (!seen.has(key(x - sg, y)) ? skin[4] : skin[3]), skin[0]);
  }
  const R = ramp('cloth', 'rosanero'), B = ramp('cloth', 'black');
  for (let x = cx - 11; x <= cx + 11; x++) { const sag = Math.round(((x - cx) / 11) ** 2 * -1.4 + 1.4), c = (((x - cx + 40) >> 1) & 1) ? B[3] : R[3];
    for (let y = top - 1; y <= top + 2; y++) put(f, x, y + sag, y === top - 1 || y === top + 2 ? (c === B[3] ? B[1] : R[1]) : c); }
}
export const GLASSY = { GL };

// ---------- the Sicilian Wanderer (src/jobs/wanderer.js): hoops, ink on the chest, the phone held up ----------
// two silver hoops, one in each ear: a ring of 3 by 4 pixels hanging from the lobe, so it still reads at the size of a crowd sprite (the plain earring above is one pixel)
export function hoops(f, A) {
  const { hd: h, dir } = A; if (dir === 'back') return; const y = h.y0 + Math.round(h.h * 0.55), S = [236, 236, 244], D = [150, 154, 172];
  const ring = (x, s) => { for (const [dx, dy, c] of [[0, 0, S], [s, 0, S], [2 * s, 1, S], [2 * s, 2, D], [s, 3, D], [0, 3, S]]) put(f, x + dx, y + dy, c); };   // a C of 3 by 4 pixels open towards the head
  if (dir === 'front') { ring(Math.round(h.x0), -1); ring(Math.round(h.x1), 1); } else ring(dir === 'left' ? Math.round(h.x1) - 2 : Math.round(h.x0) + 2, dir === 'left' ? 1 : -1);
}
// a full grey beard (salt and pepper, a darker edge underneath) over a dark moustache, and the big smile under it: the LPC head has no mouth, so the face is painted here. The head is about 22 by 19 px, the eyes
// at y0 + 11..15 and the chin at y1; the beard takes the cheeks and the jaw and hangs 2 rows below the chin, over the collar.
export function wandererFace(f, A, skin) {
  const { hd: h, dir } = A; if (dir === 'back') return;
  const y1 = Math.round(h.y1), cx = Math.round(h.cx), x0 = Math.round(h.x0), x1 = Math.round(h.x1);
  const G = [[168, 172, 174], [204, 207, 208], [128, 134, 140], [92, 98, 104]], M = [[44, 38, 34], [70, 62, 56]];   // beard greys: mid, light, shadow, edge; moustache
  const grain = (x, y) => { const k = (x * 7 + y * 13) % 9; return k < 2 ? G[1] : k > 6 ? G[2] : G[0]; };
  const rows = dir === 'front'
    ? [[y1 - 3, x0 + 2, x0 + 4], [y1 - 3, x1 - 4, x1 - 2], [y1 - 2, x0 + 2, x0 + 6], [y1 - 2, x1 - 6, x1 - 2], [y1 - 1, x0 + 3, x1 - 3], [y1, x0 + 3, x1 - 3], [y1 + 1, x0 + 5, x1 - 5], [y1 + 2, cx - 3, cx + 2]]
    : null;
  if (dir === 'front') {
    for (const [y, a0, a1] of rows) for (let x = a0; x <= a1; x++) put(f, x, y, y === y1 + 2 ? G[3] : y === y1 + 1 ? G[2] : grain(x, y));
    for (let x = cx - 4; x <= cx + 3; x++) put(f, x, y1 - 2, M[0]);                                   // moustache: a bar with the ends drooping
    for (const x of [cx - 5, cx + 4]) put(f, x, y1 - 1, M[0]); put(f, cx - 4, y1 - 1, M[1]); put(f, cx + 3, y1 - 1, M[1]);
    for (let x = cx - 2; x <= cx + 1; x++) put(f, x, y1 - 1, [238, 236, 228]);                       // the smile: teeth under the moustache
    put(f, cx - 3, y1 - 1, [120, 60, 56]); put(f, cx + 2, y1 - 1, [120, 60, 56]);
    // the collar open on the chest: a V of skin under the beard
    for (const [y, w] of [[y1 + 3, 2], [y1 + 4, 1], [y1 + 5, 0]]) for (let x = cx - w; x <= cx + w; x++) put(f, x, y, skin[3]);
  } else {   // profile, facing left (the atlas mirrors it for right): beard over the jaw, the moustache at the front, the smile a pale notch
    const fx = dir === 'left' ? x0 : x1, sg = dir === 'left' ? 1 : -1, at = d => fx + sg * d;
    for (const [y, a0, a1] of [[y1 - 2, 3, 8], [y1 - 1, 1, 8], [y1, 1, 8], [y1 + 1, 2, 6], [y1 + 2, 2, 4]]) for (let d = a0; d <= a1; d++) put(f, at(d), y, y === y1 + 2 ? G[3] : y === y1 + 1 ? G[2] : grain(at(d), y));
    for (let d = 0; d <= 3; d++) put(f, at(d), y1 - 2, M[0]); put(f, at(0), y1 - 1, M[0]); put(f, at(1), y1 - 1, [238, 236, 228]);
  }
}
// a patch of ink on the chest, in the open collar, a little off centre
export function chestInk(f, A) {
  const { hd: h, dir } = A; if (dir !== 'front') return; const ink = [[40, 52, 84], [70, 86, 120]], cx = Math.round(h.cx) + 2;
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [1, 2], [2, 1], [2, 2]]) if (A.skinAt(cx + dx, Math.round(h.y1) + 3 + dy)) put(f, cx + dx, Math.round(h.y1) + 3 + dy, ink[(dx + dy) & 1]);
}

// a phone held out in front of him, filming. The arm is not ours: for this pose the figure stands in a frame of the source's thrust animation (tools/lpc/frames.mjs), where the body and the clothes are drawn
// with one arm reaching forward and its hand closed, so only the phone is painted here, standing in that fist. In profile it is at arm's length in front of his face, the lit screen towards him; from the
// front the fist comes towards us at his middle and the phone stands in it with its back to us (lens block and the red light that says it is recording, on the phone itself); from behind his body hides it.
export function filming(f, A, skin) {
  const { hd: h, dir } = A; if (dir === 'back') return;
  const cx = Math.round(h.cx), y1 = Math.round(h.y1), K = [14, 14, 18], P = [44, 46, 56], P2 = [28, 30, 38], RED = [235, 40, 40], SCR = [150, 205, 235], SCR2 = [90, 150, 200];
  const grip = (xa, xb, y) => { for (let x = xa; x <= xb; x++) { put(f, x, y - 1, skin[0]); put(f, x, y, skin[2]); put(f, x, y + 1, skin[3]); } };   // the fingers closed over the phone's foot: a dark line, then lit knuckles
  if (dir === 'front') {
    let top = null; for (let y = y1 + 6; y <= y1 + 18 && top == null; y++) { let n = 0; for (let x = cx - 5; x <= cx + 2; x++) if (A.skinAt(x, y)) n++; if (n >= 6) top = y; }   // the fist: the first row of skin right across the middle
    if (top == null) return; const xa = cx - 4, xb = cx + 1, t = top - 6;   // short enough to leave his beard in view
    for (let y = t; y <= top + 1; y++) for (let x = xa; x <= xb; x++) put(f, x, y, (x === xa || x === xb || y === t) ? K : (x === xb - 1 ? P2 : P));
    put(f, xa + 1, t + 1, [24, 24, 30]); put(f, xa + 2, t + 1, [120, 170, 200]); put(f, xa + 1, t + 2, [60, 90, 120]); put(f, xa + 2, t + 2, [24, 24, 30]); put(f, xb - 1, t + 1, RED);   // the lens block, and recording
    grip(xa, xb, top + 1);
  } else {
    const sg = dir === 'left' ? -1 : 1; let hx = null, ft = null;   // sg: the way he faces; hx: the front of the fist; ft: its top row
    for (let k = 24; k >= 8 && hx == null; k--) for (let y = y1 + 6; y <= y1 + 14; y++) if (a(f, cx + sg * k, y)) { hx = cx + sg * k; break; }
    if (hx == null) return;
    for (let y = y1 + 2; y <= y1 + 16 && ft == null; y++) if (a(f, hx - sg * 3, y)) ft = y;
    if (ft == null) return; const t = ft - 9;
    for (let y = t; y <= ft + 1; y++) for (let d = 2; d <= 5; d++) put(f, hx - sg * d, y, (d === 2 || d === 5 || y === t) ? K : d === 4 ? (y === t + 1 ? RED : SCR) : SCR2);   // seen from the side and a little from behind: the lit screen towards him, the red recording mark at its top
    grip(Math.min(hx - sg * 2, hx - sg * 5), Math.max(hx - sg * 2, hx - sg * 5), ft + 1);
  }
}

// ---------- Shakalab, the Palermo reggae and dancehall crew (src/streetlife/dancehall.js): the signature looks of their 2023-24 press photos ----------
// dark sunglasses: filled lenses over the eyes with a glint, the frame of rectGlasses
export function shades(f, A) {
  const { dir, eyes } = A; if (dir === 'back' || !eyes || !eyes.length) return;
  const K = [16, 14, 18], L = [44, 40, 50], G = [190, 196, 210];
  for (const e of eyes) { for (let y = e.y0 - 1; y <= e.y1 + 1; y++) for (let x = e.x0 - 1; x <= e.x1 + 1; x++) put(f, x, y, (y === e.y0 - 1) ? K : L); put(f, e.x0, e.y0, G); lens(f, e, K, false); }
  frameParts(f, A, K);
}
// a trilby: a pinched crown narrower than the head standing on it, a dark band, a short brim at the brow turned down at the front
export function trilby(f, A, col = 'tan', band = 'black') {
  const H = headFit(f, A), R = ramp('cloth', col), Bd = ramp('cloth', band), b = H.brow - 2, { dir, s } = H, cw = Math.max(4, Math.round(H.w * 0.36)), cx = Math.round(H.cx) + s, t = Math.max(9, H.top - 3);
  shape(f, rect(cx - cw, t + 1, cx + cw, b - 1), litX(R, cx - cw, cx + cw), R[0]);
  for (let x = cx - cw + 1; x <= cx + cw - 1; x++) put(f, x, t, R[3]);   // the rounded top of the crown
  if (dir === 'front' || dir === 'back') { put(f, cx, t + 1, R[1]); put(f, cx, t + 2, R[2]); }   // the pinch
  for (let x = cx - cw; x <= cx + cw; x++) { put(f, x, b - 1, Bd[2]); put(f, x, b - 2, Bd[1]); }
  shape(f, rect(H.x0 - 2, b, H.x1 + 2, b), (x) => (x < cx ? R[4] : R[2]), R[0]);   // the brim
  if (dir === 'front') shape(f, rect(H.x0 + 2, b + 1, H.x1 - 2, b + 1), () => R[2], R[0]);   // snapped down at the front
  else if (dir !== 'back') { const vx = s < 0 ? H.x0 - 2 : H.x1 + 2; put(f, vx, b + 1, R[1]); }
}
// a knitted beanie pulled down over the head: a tall soft dome (taller than a cap's crown, no visor), ribbed in vertical lines, a folded cuff, and a band of another colour under it at
// the brow (Br1's black beanie over a green headband)
export function beanie(f, A, col = 'black', band = 'green') {
  const H = headFit(f, A), R = ramp('cloth', col), Bd = ramp('cloth', band), b = H.brow - 1, { dir } = H, cx = Math.round(H.cx);
  shell(f, H, H.top - 4, b - 2, (x, y) => (x & 1) ? R[1] : R[3], R[0], 1, [6, 4, 2, 1, 1]);   // a slouchy dome, well above the head
  for (let x = H.x0 - 1; x <= H.x1 + 1; x++) { put(f, x, b - 3, R[4]); put(f, x, b - 2, (x & 1) ? R[3] : R[4]); }   // the cuff, folded up and lit
  for (let x = H.x0; x <= H.x1; x++) { put(f, x, b - 1, Bd[4]); put(f, x, b, Bd[2]); }   // the headband
  if (dir === 'front') put(f, cx, b - 1, [250, 250, 250]);
}
// split the torso mask of one row into the arms (the outer pixels) and the body, front and back views
function armRows(A, fn) {
  const { torso, hd: h, dir } = A; if (dir === 'left' || dir === 'right') return false;
  for (let y = h.y1 + 1; y < F; y++) { let x0 = -1, x1 = -1; for (let x = 0; x < F; x++) if (torso[y * F + x]) { if (x0 < 0) x0 = x; x1 = x; } if (x0 >= 0) fn(y, x0, x1); }
  return true;
}
// a varsity jacket: the body in its colour (the shirt layer), black sleeves, white ribbing at the cuffs, the waist and the collar, a white patch on the chest
export function varsity(f, A, sleeve = 'black', rib = 'white') {
  const { hd: h, dir, torso } = A, S = ramp('cloth', sleeve), W = [236, 236, 236], K = [24, 26, 28], cx = Math.round(h.cx);
  const rows = []; armRows(A, (y, x0, x1) => rows.push([y, x0, x1]));
  if (rows.length) {
    const last = rows[rows.length - 1][0], chestW = rows[3] ? rows[3][2] - rows[3][1] : 0;
    for (const [y, x0, x1] of rows) {
      const arm = Math.max(3, Math.round((x1 - x0 + 1 - chestW * 0.62) / 2));
      for (let x = x0; x < x0 + arm; x++) putOn(f, torso, x, y, (x === x0) ? S[1] : S[2]); for (let x = x1 - arm + 1; x <= x1; x++) putOn(f, torso, x, y, (x === x1) ? S[1] : S[2]);
      if (y >= last - 1) for (let x = x0; x <= x1; x++) putOn(f, torso, x, y, (x + y) & 1 ? W : K);   // cuffs and waistband in stripes
    }
    const y1 = h.y1; for (let x = cx - 3; x <= cx + 3; x++) putOn(f, torso, x, y1 + 1, W);   // the collar
    if (dir === 'front') { for (let y = y1 + 3; y < y1 + 16; y++) putOn(f, torso, cx, y, (y & 1) ? W : K); for (let y = y1 + 5; y <= y1 + 7; y++) for (let x = cx - 5; x <= cx - 3; x++) putOn(f, torso, x, y, W); }   // snaps down the front, the chest patch
  } else {   // the side: the near arm is a band down the side of the torso
    const s = sideOf(dir);
    for (let y = h.y1 + 3; y < F; y++) for (let x = cx - 2 - s; x <= cx + 2 - s; x++) putOn(f, torso, x, y, S[2]);
  }
}
// a zipped track jacket: white stripes down the outer edge of each sleeve, a white collar trim and a zip
export function trackTop(f, A, col = 'white') {
  const { hd: h, dir, torso } = A, W = [240, 240, 240], cx = Math.round(h.cx), y1 = h.y1;
  armRows(A, (y, x0, x1) => { if (y > y1 + 3) { putOn(f, torso, x0 + 1, y, W); putOn(f, torso, x1 - 1, y, W); } });
  if (dir === 'left' || dir === 'right') { const s = sideOf(dir); for (let y = y1 + 3; y < y1 + 20; y++) putOn(f, torso, cx - s, y, W); return; }
  for (let x = cx - 3; x <= cx + 3; x++) putOn(f, torso, x, y1 + 1, W);
  if (dir === 'front') { for (let y = y1 + 2; y < y1 + 17; y++) putOn(f, torso, cx, y, y & 1 ? [200, 200, 205] : [120, 30, 30]); putOn(f, torso, cx - 4, y1 + 4, W); putOn(f, torso, cx - 5, y1 + 4, W); }   // the zip, a small white logo
}
// a hoodie with the hood down: the hood bunched round the back of the neck, a front pocket and the drawstrings
export function hoodie(f, A, col = 'yellow') {
  const { hd: h, dir, torso } = A, R = ramp('cloth', col), cx = Math.round(h.cx), y1 = h.y1, s = sideOf(dir);
  if (dir === 'back') return;   // the dreadlocks cover the hood from behind
  if (dir !== 'front') shape(f, ellipse(cx - s * (h.w / 2 - 3), y1 + 1, 2, 1.6), (x, y) => y <= y1 ? R[4] : R[3], R[1]);
  else {
    for (const dx of [-2, 2]) for (let k = 0; k < 5; k++) putOn(f, torso, cx + dx, y1 + 2 + k, [236, 232, 220]);   // drawstrings
    for (let y = y1 + 11; y <= y1 + 15; y++) for (let x = cx - 4; x <= cx + 4; x++) putOn(f, torso, x, y, (y === y1 + 11 || x === cx - 4 || x === cx + 4) ? R[1] : R[3]);   // the pocket
  }
}
// grey strands through the hair (Jahmento's dreadlocks going grey): every third column of the hair's own colours swapped for the same step of a grey ramp
export function greyStreaks(f, A, hairName = 'light_brown', grey = 'gray') {
  const H = ramp('hair', hairName), G = ramp('hair', grey), k = c => (c[0] << 16) | (c[1] << 8) | c[2], map = new Map(H.map((c, i) => [k(c), G[i]])), { hd: h } = A;
  for (let y = Math.max(0, h.y0 - 3); y < Math.min(F, h.y1 + 16); y++) for (let x = 0; x < F; x++) { if ((x + (y >> 2)) % 3) continue; const i = (y * F + x) * 4; if (!f[i + 3]) continue; const g = map.get((f[i] << 16) | (f[i + 1] << 8) | f[i + 2]); if (g) put(f, x, y, g); }
}

// The outlines of the pedestrian atlas alone: what the shadows read once the crowd is 3D (assets/peds/lpc/atlas.js). Whether each texel is filled, as runs in reading order (empty first, then filled, and so on),
// a run as a number of seven bits a byte, the low ones first and the top bit set while more follow. Two such numbers before them: the width and the height. tools/build/build.mjs writes it from atlas.png.
export function packMask(W, H, filled) {
  const out = [], put = v => { while (v > 127) { out.push(v & 127 | 128); v >>>= 7; } out.push(v); };
  put(W); put(H);
  for (let i = 0, on = false, n = W * H; i < n; on = !on) { const from = i; while (i < n && !!filled(i) === on) i++; put(i - from); }
  return Uint8Array.from(out);
}
// A generator, so that a slow phone unpacks it over several tasks: it stops about every `slice` texels and returns { W, H, data }, 255 where filled.
export function* unpackMask(bytes, slice = 1048576) {
  let p = 0;
  const get = () => { let v = 0, s = 0, b; do { b = bytes[p++]; v |= (b & 127) << s; s += 7; } while (b > 127); return v; };
  const W = get(), H = get(), n = W * H, data = new Uint8Array(n);
  let i = 0, on = false, stop = slice;
  while (p < bytes.length) {
    const end = i + get();
    if (on) data.fill(255, i, end);
    i = end; on = !on;
    if (i >= stop) { stop = i + slice; yield; }
  }
  if (i !== n) throw Error('Pedestrian outlines cut short');
  return { W, H, data };
}

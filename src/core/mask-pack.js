// Each mask bit is the high bit of one channel (coverage > 127). Pack
// eight RGBA pixels at once, using the same little-endian layout as the
// canvas readback. Tile rows may share a byte or continue in a new band.
export function packAlpha(bits, px, width, height, stride, base) {
  for (let j = 0; j < height; j++) {
    const start = base + j * stride, end = (j + 1) * width;
    let i = j * width, b = start;
    for (; (b & 7) && i < end; i++, b++) bits[b >> 3] |= (px[i] >>> 31) << (b & 7);
    for (; i + 8 <= end; i += 8, b += 8) {
      bits[b >> 3] = (px[i] >>> 31) | (px[i+1] >>> 31) << 1 |
        (px[i+2] >>> 31) << 2 | (px[i+3] >>> 31) << 3 |
        (px[i+4] >>> 31) << 4 | (px[i+5] >>> 31) << 5 |
        (px[i+6] >>> 31) << 6 | (px[i+7] >>> 31) << 7;
    }
    for (; i < end; i++, b++) bits[b >> 3] |= (px[i] >>> 31) << (b & 7);
  }
}

// Physics bands begin on a byte boundary. Keep the red, green and blue
// lanes separate as each group of eight pixels becomes three mask bytes.
export function packSurface(raised, hard, sand, px, base) {
  for (let i = 0, b = base >> 3; i < px.length; i += 8, b++) {
    const rgb = ((px[i] & 0x808080) >>> 7) | ((px[i+1] & 0x808080) >>> 6) |
      ((px[i+2] & 0x808080) >>> 5) | ((px[i+3] & 0x808080) >>> 4) |
      ((px[i+4] & 0x808080) >>> 3) | ((px[i+5] & 0x808080) >>> 2) |
      ((px[i+6] & 0x808080) >>> 1) | (px[i+7] & 0x808080);
    raised[b] = rgb;
    hard[b] = rgb >>> 8;
    if (sand) sand[b] = rgb >>> 16;
  }
}

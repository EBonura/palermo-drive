// The same RGB5_A1 bytes are used for startup and WebGL restoration.
// OffscreenCanvas in the pool and HTMLCanvasElement on the page both
// read a premultiplied bitmap. Hidden RGB in the original PNG is ignored.
export function packCrowd(bmp) {
  if (!bmp.width || !bmp.height) throw Error('Detached pedestrian bitmap');
  const W = bmp.width, H = bmp.height, n = W * H, data = new Uint16Array(n);
  // Pack in strips. The full 2014 x 3465 canvas and its RGBA readback
  // used to need two extra 26.6 MiB buffers alongside the bitmap.
  const cv = document.createElement('canvas');
  try {
    cv.width = W; cv.height = Math.min(256, H);
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.globalCompositeOperation = 'copy';
    for (let y = 0; y < H; y += cv.height) {
      const h = Math.min(cv.height, H - y);
      g.drawImage(bmp, 0, y, W, h, 0, 0, W, h);
      const px = g.getImageData(0, 0, W, h).data;
      for (let i = y * W, k = 0; k < px.length; i++, k += 4) {
        data[i] = px[k + 3] > 127 ? ((px[k] >> 3) << 11) | ((px[k + 1] >> 3) << 6) | ((px[k + 2] >> 3) << 1) | 1
          : (px[k] >> 6 << 11) | (px[k + 1] >> 6 << 6) | (px[k + 2] >> 6 << 1);
      }
    }
  } finally {
    bmp.close(); cv.width = cv.height = 0;
  }
  return { value: { W, H, data }, transfer: [data.buffer] };
}

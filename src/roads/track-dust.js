// Esri aerial z19 281624–5 / 202121–2. The farm tracks south of town
// have pale compressed wheel paths, a darker spine and ragged edges.
// The sides span the road width. Repeat along its arc, including bends.
export function paintTrack(g, size) {
  let seed = 52731;
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  const data = g.createImageData(size, size), pixels = data.data;
  for (let y = 0; y < size; y++) {
    const a = y * 2 * Math.PI / size;
    const drift = .025 * Math.sin(a) + .01 * Math.sin(3 * a);
    const wear = .85 + .15 * Math.cos(2 * a);
    for (let x = 0; x < size; x++) {
      const d = Math.abs((x + .5) / size - .5 - drift);
      const band = Math.max(0, 1 - Math.abs(d - .275) * 8);
      const rim = Math.max(0, d - .36) * 6;
      const grit = rand() - .5;
      const tone = 26 * band * wear - 27 * rim + (23 + 28 * rim) * grit + (rand() < .04 ? 50 * grit : 0);
      const i = (y * size + x) * 4;
      pixels[i] = 133 + tone;
      pixels[i+1] = 126 + tone + rim * 4;
      pixels[i+2] = 110 + tone;
      pixels[i+3] = 255;
    }
  }
  g.putImageData(data, 0, 0);
}

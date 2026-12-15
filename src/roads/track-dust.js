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
    const grass = .48 + .24 * Math.cos(a) + .23 * Math.sin(4*a);
    const edge = .24 * Math.sin(7*a) + .18 * Math.cos(3*a);
    for (let x = 0; x < size; x++) {
      const d = Math.abs((x + .5) / size - .5 - drift);
      const band = Math.max(0, 1 - Math.abs(d - .275) * 8);
      // Coarse tufts on the margins and a broken centre strip.
      // Keep both frequencies periodic down the length of the tile.
      const gritSeed = edge + rand() - .5;
      const rim = Math.min(1, Math.max(0, (d - .33 + .055 * gritSeed) * 7));
      const spine = Math.max(0, 1 - d * 6) * grass;
      const grit = rand() - .5;
      const tone = 32 * band * wear - 48 * rim - 22 * spine + (23 + 28 * rim) * grit + (rand() < .04 ? 50 * grit : 0);
      const i = (y * size + x) * 4;
      pixels[i] = 129 + tone - 18 * rim - 12 * spine;
      pixels[i+1] = 124 + tone + 6 * spine;
      pixels[i+2] = 105 + tone - 6 * rim;
      pixels[i+3] = 255;
    }
  }
  g.putImageData(data, 0, 0);
}

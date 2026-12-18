// The LPC crowd stores dye in unused negative iB.w fractions between
// seat clipping (positive) and immersion (below -1). Keep the original
// alpha, outlines and skin ramps. Mask the garment in sprite coordinates
// and sRGB rather than testing exact texels, since mipmaps blend them.
const garments = { kid: 0, kid2: 1, scuola: 2, beach_w: 3, summer_w: 3, beach_m: 4 };
export function sharedDye(type,shade) {
  const group=garments[type];
  return shade && group!==undefined ? group*4+shade : 0;
}
export const CLOTH_GLSL = `
  if (vClip < 0.0) {
    float dye = floor(-vClip * 32.0 + 0.5);
    float groupId = floor(dye * 0.25);
    float shade = dye - 4.0 * groupId;
    float row = vY * 55.0;
    vec3 rgb = c.rgb;
    float mask;
    if (groupId == 3.) { // woven sun hat above the forehead
      mask = row > 36. ? min(rgb.b - .36, .19 - (rgb.r - rgb.b)) : 0.;
    } else if (groupId == 4.) { // turquoise board shorts
      mask = row < 18. ? rgb.b - rgb.r - .14 : 0.;
    } else if (groupId == 0.) { // rose tee
      mask = row < 24. ? min(rgb.r - .56, rgb.b - rgb.g) : 0.;
    } else if (groupId == 1.) { // white summer set
      mask = row < 25. ? min(rgb.b - .47, .07 - (rgb.r - rgb.b)) : 0.;
    } else { // school shirt
      mask = row < 25. && row > 13. && rgb.r < .87 ? min(rgb.g - .22, .16 - (rgb.r - rgb.b)) : 0.;
    }
    // Terracotta, sea green and indigo. Preserve folds and highlights.
    vec3 tint = shade < 1.5 ? vec3(1.01,0.39,0.34) :
                  shade < 2.5 ? vec3(0.33,0.87,0.78) : vec3(0.48,0.57,1.08);
    c.rgb = mix(rgb, min(vec3(1.0), tint * dot(rgb, vec3(0.33,0.44,0.33))), clamp(mask * 16., 0., 1.));
  }`;

// The district lottery and every random draw still happen as before.
// Within the chosen type, prefer a different ready outfit when the same
// person is already nearby. Never trade occupations, actions or poses.
// A slot keeps the same look for life, including when the pool compacts.
export function makeWardrobe(cast, ready, variants, dye, X, Z, lpc) {
  const groups = cast.map(p => lpc ? (garments[p.id] ?? -1) : -1);
  const siblings = cast.map((p, v) => {
    const list = [v];
    for (let j = 0; j < cast.length; j++) {
      const q = cast[j];
      if (j !== v && q.id === p.id && q.speed === p.speed && !!q.phone === !!p.phone &&
          !!q.drink === !!p.drink && q.sit === p.sit && q.dance === p.dance) list.push(j);
    }
    return list;
  });
  const distance = new Float32Array(cast.length * 4);
  const accents = new Float32Array(4);
  return (i, v, x, z) => {
    dye[i] = 0;
    const choices = siblings[v], group = groups[v], n = group < 0 ? 1 : 4;
    if (n === 1 && choices.length === 1) return v;
    // Scratch space is shared across spawns, only clear the eligible rows.
    const limit = 22 * 22;
    if (n > 1) accents.fill(limit);
    for (const j of choices) distance.fill(limit, j * 4, j * 4 + n);
    for (let k = 0; k < i; k++) {
      const dx = X[k] - x, dz = Z[k] - z, d = dx * dx + dz * dz;
      if (d >= limit) continue;
      const colour = dye[k] & 3, slot = variants[k] * 4 + colour;
      if (n > 1 && groups[variants[k]] === group && d < accents[colour]) accents[colour] = d;
      if (d < distance[slot]) distance[slot] = d;
    }
    let best = -1, winner = v;
    for (let t = 0; t < n; t++) {
      for (const j of choices) {
        // Even different summer outfits share the very same sun hat.
        const d = distance[j * 4 + t] + (n > 1 ? 0.5 * accents[t] : 0);
        if (d <= best || !ready[j]) continue;
        best = d; winner = j;
        dye[i] = t ? group * 4 + t : 0;
        if (d === (n > 1 ? limit * 1.5 : limit)) return winner;
      }
    }
    return winner;
  };
}

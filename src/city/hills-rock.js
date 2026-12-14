import * as THREE from 'three';

// Use the same world-space material on the near, low and 25 m hill meshes.
// Addaura (planetmountain.com/en/photos/55004) and Monte Gallo
// (climbing-sicily.com/route-il-fifone/) show pale limestone split into
// upright buttresses, rust stains, and dark scrub clinging to the ledges.
// Keep the three projections independent of view direction. Height skews
// the fine detail so even a vertical face has grain.
export const ROCK_GLSL = `
float rkY = HPOS.y, rkS = 1.0 - clamp( HNY, 0.0, 1.0 ), rkC = 0.0;
vec3 rkRelief = vec3(0.0);
if ( rkY > 40.0 && rkS > 0.01 ) {
  float rkH = smoothstep(40.0, 110.0, rkY);
  float rkW = smoothstep(0.01, 0.06, rkS) * rkH;
  float rkRd = HROAD;
  vec4 mass = texture2D(rkNoise, HPOS.xz / 2048.);
  vec4 grit = texture2D(rkNoise, (HPOS.xz + vec2(.28, .08) * rkY) / 340.);
  vec4 seams = texture2D(rkNoise, vec2((HPOS.x + .74 * HPOS.z) / 640., rkY / 842.));
  float speckle = grit.r - .5;
  float veins = seams.b + .22 * (mass.r - .5) + .35 * speckle;
  float muck = .62 * mass.b + .38 * grit.b;
  float rkR = smoothstep(.15, .39, rkS + .19 * (grit.a - .5) + .2 * (mass.a - .5));
  rkC = rkR * rkH * (1. - .7 * rkRd);

  // Broad mottling, fractured vertical joints and broken ledges. The
  // triangle wave avoids the old sawtooth normal discontinuity at every bed.
  float joint = 1. - smoothstep(.19, .45, veins);
  float bed = abs(fract(rkY / 34. + .68 * mass.b + .13 * grit.g) - .5);
  float ledge = (1. - smoothstep(.01, .13, bed)) * smoothstep(.26, .72, mass.g);
  vec3 rock = mix(vec3(.31,.275,.24), vec3(.59,.525,.43), veins);
  rock = mix(rock, vec3(.46,.275,.155), smoothstep(.45,.81,mass.a) * .76);
  rock *= (1. + .48 * speckle + .22 * (seams.r - .5) - .3 * joint - .17 * ledge);
  rkRelief = vec3(.36 * (seams.g - .5), .42 * speckle - .21 * ledge, .36 * (grit.g - .5));

  // Dark macchia gathering in crevices, dry grass, small pale scree fans.
  float bush = smoothstep(.39,.67,muck + .12 * joint + .09 * ledge);
  vec3 scrub = mix(vec3(.24,.21,.11),vec3(.049,.081,.033),bush);
  scrub *= .79 + .43 * grit.g;
  float scree = smoothstep(.53,.84,grit.a + .25 * mass.r - .23 * bush) * smoothstep(.09,.25,rkS);
  scrub = mix(scrub,vec3(.39,.343,.271),scree * (1. - rkRd));
  rock = mix(rock, scrub, .71 * bush * (joint + ledge * .37) * (1. - smoothstep(.33,.72,rkS)));
  if (rkRd > .01) {
    // Road benches remain earth even on the steepest mountain roads.
    vec3 earth = mix(vec3(.12,.085,.052),vec3(.26,.19,.12),muck);
    earth = mix(earth,scrub * 1.5,smoothstep(.5,.75,mass.r) * .7);
    rock = mix(rock,earth,rkRd * .92);
    scrub = mix(scrub,earth,rkRd * .6);
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(scrub,rock,rkR) * (.25 + .75 * clamp(HDT / .8,0.,1.4)), rkW);
  hzRk = 1. - .8 * rkW;
}`;

// Perturb the normals in world space, then rotate into the view. Adding a
// constant in view space made the relief relight itself as the car turned.
export const FACET_GLSL = `
vec3 rkFace = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
normal = normalize(mix(normal, rkFace, .58 * rkC) + rkC * rkC * (mat3(viewMatrix) * rkRelief));
`;

// Two grains and two coarser, tileable channels in one small mipmapped map.
// The same three samples supply rock, earth, vegetation and the normal field.
export const ROCK_NOISE = (() => {
  const n = 128, bytes = new Uint8Array(n*n*4);
  let seed = 12345;
  for (let i = 0; i < bytes.length; i += 4) {
    for (let c = 0; c < 2; c++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      bytes[i+c] = seed >>> 24;
    }
  }
  function read(x,z,c) { return bytes[4*((z & (n-1))*n + (x & (n-1)))+c]; }
  function coarse(x,z,c,spacing) {
    const a = x % spacing, b = z % spacing;
    x -= a; z -= b;
    const lo = read(x,z,c) * (spacing-a) + read(x+spacing,z,c)*a;
    const hi = read(x,z+spacing,c) * (spacing-a) + read(x+spacing,z+spacing,c)*a;
    return (lo*(spacing-b)+hi*b)/(spacing*spacing);
  }
  for (let z=0; z<n; z++) for (let x=0; x<n; x++) for (let c=0; c<2; c++) {
    bytes[(z*n+x)*4+c+2] = .56 * coarse(x,z,c,4) + .27 * coarse(x,z,c,2) + .17 * read(x,z,c);
  }
  const t = new THREE.DataTexture(bytes,n,n,THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
})();

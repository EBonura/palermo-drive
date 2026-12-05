// Vehicle surfaces: what makes paint read as paint, glass as glass and rubber as rubber on the low-poly vehicles, with no texture and no new draw.
// Everything is either baked into the vertices when a model is built (once: occlusion, the paint's tone from roof to sill, where the dust lies) or a few shader
// lines in the two vehicle materials there already are (the traffic's shared one, assets/traffic/models.js, and the player's palette one, src/vehicle-art.js):
//   - each vertex says what its surface is (SURF below); the class gives roughness, metalness, how much sky its clear coat or glass mirrors, how much a lamp glows;
//   - the mirror is one small picture of a street that every vehicle reflects, unfiltered like a first PlayStation's (THE MIRROR below): it slides over the panels as
//     the car turns and it follows the hour: blue sky and a white sun by day, orange and pink at dusk, sodium lamps and neon after dark;
//   - lamp lenses glow by their own colour times VEH_LAMPS, which src/daynight.js sets with the player's lamps (setVehicleLamps);
//   - wear (dust on the sills, paint chalked by the sun on top) is one number a vertex, a mix towards DUST in the pixel.
// A model that gives none of this (no `surf` attribute, zeros in aPal) is drawn exactly as before by the same programs, so vehicles move over one at a time.
// ?vsurf=off: nothing is baked and the materials are the old ones, for comparing on a phone. ?gfx=low (src/main.js): the mirror is left out, the rest is
// in the vertices and costs nothing. No DOM here but the query string: the car worker and the node tests import this file.
import * as THREE from 'three';

const QS = typeof location === 'object' && location ? new URLSearchParams(location.search) : null;
export const VSURF = !QS || QS.get('vsurf') !== 'off';
const COAT = VSURF && !(QS && QS.get('gfx') === 'low');
export const OCCUPANTS = COAT;   // the cabins that show through the traffic's glass and the sprites sitting in them: not on the low tier, where the shells are what they were

export const VEH_LAMPS = { value: 0 };   // 0 by day, 1 with the lamps on (src/daynight.js). One float shared by every vehicle program.

// The classes. 0 is a vertex that says nothing: the material's old roughness 0.5 and metalness 0.25.
export const SURF = { legacy: 0, paint: 1, glass: 2, chrome: 3, plastic: 4, rubber: 5, head: 6, tail: 7, amber: 8, cabin: 9, steel: 10, sidewall: 11,
  pane: 12,   // the glass of a car whose cabin shows (src/vehicles/cabin.js): drawn PANE_DEPTH deeper than it is, so the cabin and the sprites in it show in front of it
  occ: 13 };  // what is in that cabin: the seats and the floor (the people are sprites, never vertices)
//             roughness, metalness, how much of a mirror (0 none; vehMirror below: a seventh of it face on, all of it at a glancing look, at most 0.94), lamp glow at night (a tenth of it by day)
const CLASS = [
  [0.5, 0.25, 0, 0],      // legacy
  [0.5, 0.12, 1, 0],      // paint: a little glossier than the plastics, under a clear coat
  [0.85, 0, 5, 0],        // glass: dark, and nearly all it shows is the mirror (matt underneath, so the sun does not grey the whole pane)
  [0.3, 0.85, 5, 0],      // chrome and bright trim
  [0.8, 0, 0, 0],         // black and grey plastic: bumpers, cladding, mirrors
  [0.94, 0, 0, 0],        // rubber
  [0.5, 0.1, 2, 2.6],     // headlamp lens
  [0.5, 0, 1, 1.5],       // tail lamp lens
  [0.5, 0, 0.5, 0.45],    // amber indicator lens
  [0.9, 0, 0, 0],         // cabin trim, seats, the underbody
  [0.5, 0.55, 2, 0],      // pressed steel wheels, hub caps
  [0.84, 0, 0, 0],        // the tyre's sidewall: rubber a shade lighter and less matt than the tread (the colour is in the vertices)
  [0.85, 0, 5, 0],        // a pane with the cabin showing: glass
  [0.9, 0, 0, 0],         // the seats and the floor behind it
];
export const mirrorOf = c => CLASS[c][2];
export const PANE_DEPTH = 1.0;   // metres: less than a cabin is wide, so what stands beyond the car never shows through it
// Roughness: paint and lenses stay at the material's old 0.5. Their sharp mirror is the picture below, one unfiltered read; three's own reflection is then
// taken from the same small blurred level of the sky map as before (in the software renderer a lower roughness alone cost a quarter more time over the car's pixels:
// sharper levels of the map). From 0.8 up src/shading.js skips that lookup altogether: the plastics, the rubber and the cabin are cheaper than before.
export const DUST = '#b9a78c';   // Palermo's pale dust, also what the sun chalks old paint towards

const f = v => { const t = String(Math.fround(v)); return /[.e]/.test(t) ? t : t + '.0'; };
const DUST_GLSL = (() => { const c = new THREE.Color(DUST); return `vec3( ${f(c.r)}, ${f(c.g)}, ${f(c.b)} )`; })();

// ---- THE MIRROR: a fake reflection as the first PlayStation's racing games had it. One picture of a street, 64 by 32 texels and read unfiltered, is what every
// vehicle mirrors: the sky in a few flat bands, a bright line at the horizon, a row of roofs and trees, the dark road, the sun as a white streak; after dark the sky
// goes dark, the windows and a few neon signs light and the sodium lamps hang over the roofs as orange streaks. The direction a surface mirrors (the reflected line
// of sight, in the world: once round the compass across the picture, down to up along it) picks the texel, so the picture slides over the panels as the car or the
// camera turns. Glass and chrome are nearly all mirror, paint a quarter of one and more at a glancing look, rubber and plastic none (the class's third number).
// src/daynight.js repaints the picture when the sky, the sun or the lamps have changed enough to see (setVehEnv: 2048 texels, no canvas); nothing runs per vehicle
// or per frame. The alpha of a texel says how far over white it shines (the sun, the lamps), so the eight bits hold the highlights too.
export const ENV_W = 64, ENV_H = 32;
const envPx = new Uint8Array(ENV_W * ENV_H * 4).map((v, i) => i % 4 === 3 ? 0 : 90), envLast = { c: new Float32Array(12).fill(-1), d: new THREE.Vector3(), k: -1, lamps: -1, at: -1e9 };
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const VEH_ENV = { value: null };   // the one texture, shared by every vehicle program: 8 KB, no mip levels (a flat grey until the first setVehEnv)
if (COAT) { const t = VEH_ENV.value = new THREE.DataTexture(envPx, ENV_W, ENV_H, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.needsUpdate = true; }
// the column of a direction: a diamond for the circle (no atan in the pixel). The GLSL below is the same sum.
export const envU = (x, z) => { const a = x / (Math.abs(x) + Math.abs(z) + 1e-4); return ((z > 0 ? a : 2 - a) * 0.25 + 1) % 1; };
// In the pixel: the column and the row of the mirrored direction, one unfiltered read, one mix. The direction itself is worked out at the vertices (below) and
// interpolated, as that machine did it.
const ENV_GLSL = `
uniform sampler2D uVehEnv;
varying vec4 vVehR;
vec3 vehEnv() {
	vec3 r = vVehR.xyz;
	float a = r.x / ( abs( r.x ) + abs( r.z ) + 1e-4 );
	vec4 t = texture2D( uVehEnv, vec2( ( r.z > 0.0 ? a : 2.0 - a ) * 0.25, r.y * inversesqrt( dot( r, r ) ) * 0.5 + 0.5 ) );
	return t.rgb * ( 1.0 + 5.0 * t.a );
}
float vehMirror( float k ) { return min( k * ( 0.14 + 0.86 * vVehR.w ), 0.94 ); }
`;
// The panels of these vehicles are flat, and a flat mirror shows one patch of the picture. So the direction that is mirrored is not the facet's own but one that
// leans away from the middle of the vehicle, more the further out the vertex is, as if the body were blown up like a cushion: the horizon then runs along the doors,
// the sky lies on the bonnet and the roofs slide across the flanks. For the picture only; the light keeps the true facets. Vertex shader, after project_vertex:
// vVehR = the mirrored line of sight in the world, and how glancing the look at the true facet is (squared).
const BULGE = [0.55, 0.9, 0.55], BULGE_Y = 0.45, BULGE_UP = 0.3;   // lean per metre from the middle, across, up and along; the height of the middle; and all of it a little skywards, the sky being what is worth mirroring
const BULGE_PARS = 'varying vec4 vVehR;', BULGE_GLSL = `
	{ vec3 vehB = ( position - vec3( 0.0, ${f(BULGE_Y)}, 0.0 ) ) * vec3( ${BULGE.map(f).join(', ')} ) + vec3( 0.0, ${f(BULGE_UP)}, 0.0 );
	#ifdef USE_INSTANCING
		vehB = mat3( instanceMatrix ) * vehB;
	#endif
	vec3 vehV = normalize( - mvPosition.xyz );
	float vehF = 1.0 - abs( dot( normalize( transformedNormal ), vehV ) );
	vVehR = vec4( reflect( - vehV, normalize( transformedNormal + normalMatrix * vehB ) ) * mat3( viewMatrix ), vehF * vehF ); }`;
// The street at one hour. skyZ, skyH: the sky overhead and at the horizon; envZ, envH, envB: what the game's reflections take for them and for the ground (they
// follow the weather); dome: the lamps' glow over the roofs; dir, col, sunI: the game's one directional light (the sun, or the moon); lamps: 0 by day .. 1.
// Returns true when it repainted. now: seconds, for the pause between two repaints while the sky is moving.
const _z = new THREE.Color(), _h = new THREE.Color(), _g = new THREE.Color(), _c = new THREE.Color(), _t = new THREE.Color();
export function setVehEnv({ skyZ, skyH, envZ, envH, envB, dome, dir, col, sunI, lamps }, now = 0) {
  if (!COAT) return false;
  _z.copy(skyZ).lerp(envZ, 0.2); _h.copy(skyH).lerp(envH, 0.3); _h.r += dome.r * 0.4; _h.g += dome.g * 0.4; _h.b += dome.b * 0.4; _g.copy(envB);
  const k = Math.min(1, sunI / 2.6), L = envLast, cs = [_z.r, _z.g, _z.b, _h.r, _h.g, _h.b, _g.r, _g.g, _g.b, col.r * k, col.g * k, col.b * k];
  let diff = Math.abs(lamps - L.lamps) * 0.5; for (let i = 0; i < 12; i++) diff += Math.abs(cs[i] - L.c[i]);
  if (L.k >= 0 && (diff < 0.03 && L.d.dot(dir) > 0.9994 || now - L.at < 0.4)) return false;
  L.c.set(cs); L.d.copy(dir); L.k = k; L.lamps = lamps; L.at = now;
  const lum = Math.max(0.05, 0.3 * _h.r + 0.6 * _h.g + 0.1 * _h.b), day = 1 - lamps;
  const put = (x, y, c, a = 0, m = 1) => {   // five bits a channel, as that machine had
    if (y < 0 || y >= ENV_H) return; const i = (((x % ENV_W) + ENV_W) % ENV_W + y * ENV_W) * 4;
    envPx[i] = Math.round(Math.min(1, Math.max(0, c.r * m)) ** (1 / 2.2) * 31) * 255 / 31; envPx[i + 1] = Math.round(Math.min(1, Math.max(0, c.g * m)) ** (1 / 2.2) * 31) * 255 / 31;
    envPx[i + 2] = Math.round(Math.min(1, Math.max(0, c.b * m)) ** (1 / 2.2) * 31) * 255 / 31; envPx[i + 3] = Math.round(Math.min(1, a) * 255);
  };
  const H0 = ENV_H / 2;
  for (let y = 0; y < ENV_H; y++) {
    const e = (y + 0.5) / H0 - 1;
    if (e > 0) _c.copy(_h).lerp(_z, Math.min(1, Math.ceil(Math.pow(e, 0.6) * 5) / 5 - 0.2));   // the sky, in five bands
    else _c.copy(_g).multiplyScalar(y >= H0 - 3 ? 0.42 : y >= H0 - 8 ? 0.95 : 0.7);                // the foot of the street in shadow, the road, the road under the car
    for (let x = 0; x < ENV_W; x++) put(x, y, _c, y === H0 ? 0.05 : 0, y === H0 ? 1.4 : 1);       // (and the haze right on the horizon, the brightest line of the sky)
  }
  // clouds: flat white bars with a step at each end, lit by the horizon's colour at dusk; after dark a shade over the sky's own
  for (let n = 0; n < 7; n++) {
    const x = Math.floor(hash(n + 600) * ENV_W), y = H0 + 6 + Math.floor(hash(n + 610) * 8), w = 3 + Math.floor(hash(n + 620) * 5);
    _c.setRGB(1, 1, 1).lerp(_h, 0.45 + 0.4 * lamps).multiplyScalar(Math.max(lum * 1.25, 0.12) * (1 - 0.72 * lamps));
    for (let i = 0; i < w; i++) { put(x + i, y, _c, 0.05 * day); if (i > 0 && i < w - 1) put(x + i, y + 1, _c, 0.07 * day); }
  }
  // the roofs: blocks three or four texels wide, one to five high, in two tones of the ground's colour; a tree here and there; a gap now and then (a street, the sea)
  for (let b = 0, x = 0; x < ENV_W; b++) {
    const w = 2 + Math.floor(hash(b) * 3), h = hash(b + 50) < 0.16 ? 0 : 1 + Math.floor(hash(b + 90) * hash(b + 90) * 5), tree = hash(b + 20) < 0.22;
    if (tree) _c.setRGB(0.2, 0.34, 0.13).multiplyScalar(lum * (0.55 + 0.45 * day)); else _c.copy(_g).lerp(_h, 0.3).multiplyScalar((hash(b + 7) < 0.5 ? 0.62 : 0.9) * (0.4 + 0.6 * day));
    for (let i = 0; i < w && x + i < ENV_W; i++) for (let j = 0; j < (tree ? Math.min(h, 2) : h); j++) {
      if (tree && j === 1 && (i === 0 || i === w - 1) && w > 2) continue;                          // a round crown
      put(x + i, H0 + j, _c);
      if (!tree && lamps > 0.05 && hash(b * 31 + i * 7 + j * 3) < 0.18) put(x + i, H0 + j, _t.setRGB(1, 0.72, 0.3), 0.1 * lamps, 0.75 * lamps);   // a lit window
    }
    if (!tree && h && lamps > 0.3 && hash(b + 300) < 0.28) { const n = hash(b + 301); put(x, H0, n < 0.34 ? _t.setRGB(1, 0.1, 0.55) : n < 0.67 ? _t.setRGB(0.1, 0.85, 1) : _t.setRGB(0.3, 1, 0.3), 0.3 * lamps); put(x + 1, H0, _t, 0.3 * lamps); }   // a neon sign over a door
    x += w;
  }
  // the street lamps: an orange streak every dozen texels a little way up, and their pool on the road under it
  if (lamps > 0.02) for (let x = 3, n = 0; x < ENV_W - 2; x += 9 + Math.floor(hash(n++ + 400) * 5)) {
    const y = H0 + 5 + Math.floor(hash(n + 420) * 3);
    put(x, y, _t.setRGB(1, 0.5, 0.12), lamps); put(x - 1, y, _t, 0.35 * lamps, 0.9 * lamps); put(x + 1, y, _t, 0.35 * lamps, 0.9 * lamps); put(x - 2, y, _t, 0, 0.45 * lamps); put(x + 2, y, _t, 0, 0.45 * lamps);
    for (let i = -1; i <= 1; i++) put(x + i, H0 - 2, _c.copy(_g).multiplyScalar(0.42).lerp(_t, 0.45 * lamps));
  }
  // the sun (or the moon, a tenth of it): two texels by two and a streak either side
  if (k > 0.01 && dir.y > 0) {
    const x = Math.floor(envU(dir.x, dir.z) * ENV_W), y = Math.min(ENV_H - 2, Math.max(H0 + 1, Math.floor((dir.y * 0.5 + 0.5) * ENV_H)));
    _t.copy(col).lerp(_c.setRGB(1, 1, 1), 0.5);
    for (let i = -5; i <= 6; i++) { const d = i < 0 ? -i : i - 1; if (d) put(x + i, y, _t, k * 0.5 / d, Math.min(1, k * 2)); }
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) put(x + i, y + j, _t, k, Math.min(1, k * 3));
  }
  VEH_ENV.value.needsUpdate = true;
  return true;
}
// k: the GLSL float that says how much of a mirror this pixel is (0 none). A weak mirror (paint) takes some of the colour under it, as a clear coat over a
// colour does, so a red car stays red; glass and chrome mirror the picture as it is.
const coatAt = (sh, k) => {
  if (!COAT) return;
  sh.uniforms.uVehEnv = VEH_ENV;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + BULGE_PARS).replace('#include <project_vertex>', '#include <project_vertex>' + BULGE_GLSL);
  sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + ENV_GLSL)
    .replace('#include <opaque_fragment>', `if ( ${k} > 0.0 ) outgoingLight = mix( outgoingLight, vehEnv() * mix( vec3( 1.0 ), min( 0.35 + diffuseColor.rgb, vec3( 1.15 ) ), clamp( 1.5 - 0.5 * ${k}, 0.0, 1.0 ) ), vehMirror( ${k} ) );\n\t#include <opaque_fragment>`);
};

// ---- the traffic's material (assets/traffic/models.js makeMaterial calls this after its own tint lines): attributes tint, surf = (class, wear)
export function surfTraffic(sh) {
  if (!VSURF) return;
  sh.uniforms.uVehLamps = VEH_LAMPS;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\nattribute vec2 surf;\nvarying vec4 vSurf;\nvarying float vWear;\nconst vec4 SURF_K[${CLASS.length}] = vec4[${CLASS.length}]( ${CLASS.map(c => `vec4( ${c.map(f).join(', ')} )`).join(', ')} );`)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvSurf = SURF_K[ int( surf.x + 0.5 ) ]; vWear = surf.x > 11.5 ? 0.0 : surf.y;')
    // a pane (src/vehicles/cabin.js) goes PANE_DEPTH deeper along the line of sight (depth only: it is drawn where it is), so the seats and the sprites of the
    // people aboard, which are behind it, are drawn in front
    .replace('#include <project_vertex>', `#include <project_vertex>
	if ( surf.x > 11.5 && surf.x < 12.5 ) {
		vec4 vehDeep = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 + ${f(PANE_DEPTH)} / max( length( mvPosition.xyz ), 0.5 ) ), 1.0 );
		gl_Position.z = vehDeep.z / vehDeep.w * gl_Position.w;
	}`);
  sh.fragmentShader = sh.fragmentShader
    .replace('uniform float roughness;', 'float roughness;\nuniform float uVehLamps;\nvarying vec4 vSurf;\nvarying float vWear;').replace('uniform float metalness;', 'float metalness;')
    .replace('void main() {', 'void main() {\n\tfloat vehWear = clamp( vWear, 0.0, 1.0 ), vehCoatK = vSurf.z * ( 1.0 - vehWear );\n\troughness = vehWear > 0.5 ? 0.92 : vSurf.x; metalness = vSurf.y * ( 1.0 - vehWear );')
    .replace('#include <color_fragment>', `#include <color_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * ( vSurf.w * ( 0.1 + uVehLamps ) );\n\tdiffuseColor.rgb = mix( diffuseColor.rgb, ${DUST_GLSL}, vehWear );`);
  coatAt(sh, 'vehCoatK');
}
export const SURF_TRAFFIC_KEY = VSURF ? (COAT ? '|surf' : '|surf0') : '';

// ---- the player's palette material (src/vehicle-art.js paintMaterial): aPal = (slot, darkening, coat, wear); colour, roughness, metalness and glow stay the slot's
export const SURF_PAL = VSURF;
export function surfPalette(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n\tdiffuseColor.rgb = mix( diffuseColor.rgb * ( 1.0 - vPalS.x ), ${DUST_GLSL}, vehWear );`);
  coatAt(sh, 'vehCoatK');
}
export const SURF_PAL_KEY = VSURF ? (COAT ? 's' : 's0') : '';

// ---- see-through glazing (the player's vehicles; the traffic's glass is opaque and has the class above). make() -> the material; null when the plain glass is to stay.
export function surfGlass(make) {
  if (!COAT) return null;
  const m = make();
  m.onBeforeCompile = sh => {
    sh.uniforms.uVehEnv = VEH_ENV;
    // the pane mirrors the street, and where what it mirrors is bright (the sky, a lamp) you see that and not the cab behind it
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + BULGE_PARS).replace('#include <project_vertex>', '#include <project_vertex>' + BULGE_GLSL);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + ENV_GLSL)
      .replace('#include <opaque_fragment>', `{ vec3 vehE = vehEnv(); float vehW = vehMirror( 2.2 );
		outgoingLight = mix( outgoingLight, vehE, vehW ); diffuseColor.a = mix( diffuseColor.a, 0.9, vehW * clamp( dot( vehE, vec3( 0.6 ) ), 0.12, 1.0 ) ); }\n\t#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'vehglaze';
  return m;
}

// =====================================================================================================================================================
// THE BAKE: once, when a model is built
// =====================================================================================================================================================
// What a vehicle may set (a `surface` block in assets/vehicles/vehicle-families.json, SURFACE in src/vehicle-art.js). All optional:
export const SURFACE_DEFAULTS = {
  ao: 0.7,         // how dark full occlusion goes (0 none)
  grad: 0.16,      // paint: this much darker at the sill than at the roof
  top: 0.16,       // what does not face the sky is this much darker than what does (twice it underneath), a facet at a time, so the panels read at any hour
  age: 0,          // 0 a car that is looked after .. 1 thirty summers in the street: more dust and higher, chalked paint in patches, a duller mirror
  dust: 0.3,       // dust at the foot of the body (0 a washed car)
  dustTop: 0.62,   // the height in metres where the dust ends
  fade: 0,         // paint chalked by the sun on what faces up (0 new .. 0.5 thirty summers)
  cell: 0.07,      // the occlusion grid's cell, metres
};

// Occlusion of every vertex, 0 open .. 1 buried: the triangles are dropped into a coarse grid, and each vertex looks out along a dozen directions round its normal
// for a few cells. The ground is solid. pos, nor: flat xyz triples (non-indexed triangles) in metres, y up from the ground; occluders: more triangle soups that
// shade but are not shaded (the wheels of a model whose wheels turn). A 640 triangle car takes about 2 ms, the 5700 of a whole one about 12.
const DIRS = (() => { const d = [[0, 0, 1]]; for (const [n, el] of [[5, 0.62], [6, 1.15]]) for (let i = 0; i < n; i++) { const a = (i + el) / n * Math.PI * 2; d.push([Math.sin(el) * Math.cos(a), Math.sin(el) * Math.sin(a), Math.cos(el)]); } return d; })();
export function bakeOcclusion(pos, nor, { cell = 0.07, steps = 7, occluders = [] } = {}) {
  const n = pos.length / 3, out = new Float32Array(n); if (!n) return out;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const P of [pos, ...occluders]) for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const k = 1 / cell, nx = Math.ceil((x1 - x0) * k) + 1, ny = Math.ceil((y1 - y0) * k) + 1, nz = Math.ceil((z1 - z0) * k) + 1, G = new Uint8Array(nx * ny * nz);
  for (const P of [pos, ...occluders]) for (let t = 0; t + 8 < P.length; t += 9) {
    const ax = P[t], ay = P[t + 1], az = P[t + 2], bx = P[t + 3] - ax, by = P[t + 4] - ay, bz = P[t + 5] - az, cx = P[t + 6] - ax, cy = P[t + 7] - ay, cz = P[t + 8] - az;
    const m = Math.max(1, Math.ceil(Math.max(Math.hypot(bx, by, bz), Math.hypot(cx, cy, cz), Math.hypot(bx - cx, by - cy, bz - cz)) * k * 1.6));
    for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) { const u = i / m, v = j / m;
      G[((ax + bx * u + cx * v - x0) * k | 0) + nx * (((ay + by * u + cy * v - y0) * k | 0) + ny * ((az + bz * u + cz * v - z0) * k | 0))] = 1; }
  }
  const S = steps;
  for (let i = 0; i < n; i++) {
    const a = i * 3; let Nx = nor[a], Ny = nor[a + 1], Nz = nor[a + 2];
    // a frame round the normal
    let tx, ty, tz; if (Math.abs(Ny) < 0.9) { const l = 1 / Math.hypot(Nz, Nx); tx = Nz * l; ty = 0; tz = -Nx * l; } else { const l = 1 / Math.hypot(Ny, Nz); tx = 0; ty = -Nz * l; tz = Ny * l; }
    const bx = Ny * tz - Nz * ty, by = Nz * tx - Nx * tz, bz = Nx * ty - Ny * tx;
    const px = pos[a] + Nx * cell * 1.5 - x0, py = pos[a + 1] + Ny * cell * 1.5, pz = pos[a + 2] + Nz * cell * 1.5 - z0;
    let occ = 0;
    for (const d of DIRS) {
      const dx = (tx * d[0] + bx * d[1] + Nx * d[2]) * cell, dy = (ty * d[0] + by * d[1] + Ny * d[2]) * cell, dz = (tz * d[0] + bz * d[1] + Nz * d[2]) * cell;
      for (let s = 0; s < S; s++) {
        const x = px + dx * s, y = py + dy * s, z = pz + dz * s;
        if (y < 0) { occ += (S - s) / S; break; }                                    // the road
        const ix = x * k | 0, iy = (y - y0) * k | 0, iz = z * k | 0;
        if (x < 0 || z < 0 || y < y0 || ix >= nx || iy >= ny || iz >= nz) break;     // out in the open
        if (G[ix + nx * (iy + ny * iz)]) { occ += (S - s) / S; break; }
      }
    }
    out[i] = Math.min(1, occ / DIRS.length * 1.4);
  }
  return out;
}

// The two numbers a vertex carries besides its class: dark (0 none .. 1 black; negative lightens) and wear (0 clean .. 1 all dust; it is linear in the height
// so that a tall panel of two triangles gets its dust line at the right height, and the pixel clamps it).
//   paint(i): is vertex i paintwork (the tone from roof to sill and the sun's chalking are the paint's alone); clean(i): surfaces dust does not show on (lamps);
//   bright(i): chrome, which keeps little of the dust
export function bakeShade(pos, nor, o, { paint, clean, bright, occluders } = {}) {
  o = { ...SURFACE_DEFAULTS, ...o };
  const age = Math.min(1, Math.max(0, o.age)), dust = o.dust * (1 + 0.8 * age), dustTop = o.dustTop * (1 + 0.5 * age), fade = o.fade + 0.2 * age;
  const n = pos.length / 3, dark = new Float32Array(n), wear = new Float32Array(n);
  const occ = o.ao > 0 ? bakeOcclusion(pos, nor, { cell: o.cell, occluders }) : null;
  let yT = -Infinity; for (let i = 1; i < pos.length; i += 3) if (pos[i] > yT) yT = pos[i];
  for (let i = 0; i < n; i++) {
    const y = pos[i * 3 + 1], p = !paint || paint(i);
    let d = occ ? o.ao * occ[i] : 0;
    if (p && o.grad) d = 1 - (1 - d) * (1 - o.grad * (1 - Math.min(1, Math.max(0, y / yT))));
    const t = i - i % 3, up = (nor[t * 3 + 1] + nor[t * 3 + 4] + nor[t * 3 + 7]) / 3;   // the triangle's own facing: one value for its three corners
    const lens = clean && clean(i);
    if (o.top && !lens) d = 1 - (1 - d) * (1 - o.top * (up > 0.5 ? 0 : up > 0 ? 1 - up * 2 : 1 - up));
    dark[i] = d;
    if (lens) continue;
    let w = dust > 0 ? dust * 1.2 * (1 - y / dustTop) : -1;
    if (occ && dust > 0) w += dust * 0.35 * occ[i];                                   // and it gathers where the air does not reach
    if (p && fade > 0 && up > 0.5) w = Math.max(w, fade * (up - 0.5) * 2);
    if (p && age > 0) { const x = pos[i * 3], z = pos[i * 3 + 2], n = 0.5 + 0.5 * Math.sin(x * 7.3 + z * 4.1 + y * 2.2) * Math.sin(y * 6.1 - z * 5.3 + x * 1.7); w = Math.max(w, 0) + age * 0.22 * n * n; }   // patches (a function of the place, so the corners that meet agree)
    if (bright && bright(i)) w *= 0.15;   // (chrome is wiped, or the rain does it)
    wear[i] = Math.min(w, 1);
  }
  return { dark, wear };
}

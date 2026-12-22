// Vehicle surfaces: what makes paint read as paint, glass as glass and rubber as rubber on the low-poly vehicles, with no texture and no new draw.
// Everything is either baked into the vertices when a model is built (once: occlusion, the paint's tone from roof to sill, where the dust lies) or a few shader
// lines in the two vehicle materials there already are (the traffic's shared one, assets/traffic/models.js, and the player's palette one, src/player/vehicle-art.js):
//   - each vertex says what its surface is (SURF below); the class gives roughness, metalness, how much sky its clear coat or glass mirrors, how much a lamp glows;
//   - the mirror is no picture: a sky, one horizon, the road and the sun's glint, worked out in the pixel from the mirrored line of sight (THE MIRROR below). It
//     slides over the panels as the car turns and it follows the hour: blue sky and a white sun by day, orange and pink at dusk, sodium lamps after dark;
//   - lamp lenses glow by their own colour times VEH_LAMPS, which src/environment/daynight.js sets with the player's lamps (setVehicleLamps);
//   - wear (dust on the sills, paint chalked by the sun on top) is one number a vertex, a mix towards DUST in the pixel.
// A model that gives none of this (no `surf` attribute, zeros in aPal) is drawn exactly as before by the same programs, so vehicles move over one at a time.
// ?vsurf=off: nothing is baked and the materials are the old ones, for comparing on a phone.
// The rest is in the vertices and costs nothing. No DOM here but the query string: the car worker and the node tests import this file.
import * as THREE from 'three';
import { cassaroVehicle } from '../render/cassaro.js';

const QS = typeof location === 'object' && location ? new URLSearchParams(location.search) : null;
export const VSURF = !QS || QS.get('vsurf') !== 'off';
export const OCCUPANTS = VSURF;   // the cabins that show through the traffic's glass and the sprites sitting in them

export const VEH_LAMPS = { value: 0 };   // 0 by day, 1 with the lamps on (src/environment/daynight.js). One float shared by every vehicle program.

// The classes. 0 is a vertex that says nothing: the material's old roughness 0.5 and metalness 0.25.
export const SURF = { legacy: 0, paint: 1, glass: 2, chrome: 3, plastic: 4, rubber: 5, head: 6, tail: 7, amber: 8, cabin: 9, steel: 10, sidewall: 11,
  pane: 12,   // the glass of a car whose cabin shows (src/vehicles/cabin.js): drawn PANE_DEPTH deeper than it is, so the cabin and the sprites in it show in front of it
  occ: 13 };  // what is in that cabin: the seats and the floor (the people are sprites, never vertices)
//             roughness, metalness, how much of a mirror (0 none; 1 paint, at most 15% of it and nearly none on top; 5 glass and chrome: coatAt below), lamp glow at night (a tenth of it by day)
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
export const PANE_DEPTH = 1.8;   // metres: enough for the front row to show through the rear glass of a chase camera (1.0 hid them from behind), about a cabin's width, so little beyond the car shows through it
// Roughness: paint and lenses stay at the material's old 0.5. Their sharp mirror is THE MIRROR below, a few lines in the pixel and no texture read; three's own reflection is then
// taken from the same small blurred level of the sky map as before (in the software renderer a lower roughness alone cost a quarter more time over the car's pixels:
// sharper levels of the map). From 0.8 up src/render/shading.js skips that lookup altogether: the plastics, the rubber and the cabin are cheaper than before.
export const DUST = '#b9a78c';   // Palermo's pale dust, also what the sun chalks old paint towards

const f = v => { const t = String(Math.fround(v)); return /[.e]/.test(t) ? t : t + '.0'; };
const DUST_GLSL = (() => { const c = new THREE.Color(DUST); return `vec3( ${f(c.r)}, ${f(c.g)}, ${f(c.b)} )`; })();

// ---- THE MIRROR: gloss as the early low-poly racing games faked it. No picture is read: what a vehicle mirrors is a street of four things worked out in the
// pixel from the mirrored direction alone: the sky from its horizon colour up to the zenith's, one crisp horizon, the flat band of the roofs along it, the dark road
// below; and the sun as one clean glint (the moon after dark, when a few sodium lamps hang over the roofs and their glow lies along the horizon).
// The direction is the line of sight of that pixel mirrored in the panel (not the facet's normal alone: one flat sample a facet read as dirt), and the panel is
// taken to be crowned as pressed steel is: its normal leans away from the middle of the vehicle, by where the pixel is on the body (BULGE). The lean is a function
// of the place, so facets that share an edge agree there, the horizon runs along the whole flank at one height and slides as the car or the camera turns.
// Glass and chrome are nearly all mirror, paint a little and more at a glancing look (its edges catch the sky), rubber and plastic none (the class's third number).
// src/environment/daynight.js sets five shared vectors where it sets the light (setVehEnv); nothing runs per vehicle, and there is no texture.
const ENV = [new THREE.Vector4(0.2, 0.35, 0.7, 0), new THREE.Vector4(0.6, 0.7, 0.85, 0), new THREE.Vector4(0.2, 0.18, 0.15, 0), new THREE.Vector4(0.5, 0.7, 0.5, 0), new THREE.Vector4(1, 1, 1, 0)];
export const VEH_ENV = { value: ENV };   // zenith (w: the lamps, 0 by day .. 1); horizon; road; the sun's direction (w: how bright, 0..1); the sun's colour (w: VEH_GLOSS)
// How strong the whole mirror is, one knob for paint, glass, chrome and the glint: 1 the toned-down mirror at full (level A of 6 Dec 2026), 0.5 B, 0.25 C, 0 none.
// The owner found the first mirror washed the paint out (6 Dec 2026: the glow covered the colour of the car); B is the default until he picks. ?vgloss=0.75 tries another.
const VG = QS && QS.get('vgloss') !== null && QS.get('vgloss') !== '' ? +QS.get('vgloss') : NaN;
export const VEH_GLOSS = Number.isFinite(VG) ? Math.max(0, VG) : 0.5;
ENV[4].w = VEH_GLOSS;
const BULGE = [0.5, 0.75, 0.3], BULGE_Y = 0.62;   // the lean per metre from the middle: across, up and along; and the height of the middle
const BULGE_MAX = [0.9, 0.75];                    // the most it leans up and along: a car never gets there, a bus or a lorry is a car's length of crown and flat beyond it
const BULGE_PARS = 'varying vec3 vVehB;', BULGE_GLSL = `
	{ vec3 vehB = ( position - vec3( 0.0, ${f(BULGE_Y)}, 0.0 ) ) * vec3( ${BULGE.map(f).join(', ')} );
	vehB.y = min( vehB.y, ${f(BULGE_MAX[0])} ); vehB.z = clamp( vehB.z, ${f(-BULGE_MAX[1])}, ${f(BULGE_MAX[1])} );
	#ifdef USE_INSTANCING
		vehB = mat3( instanceMatrix ) * vehB;
	#endif
	vVehB = normalMatrix * vehB; }`;
// In the pixel. vehLook( normal ): the mirrored direction in the world and how glancing the look is. vehEnv(): the street in that direction. vehSun( t ): the glint,
// t 0 a soft long one (paint) .. 1 a small hard one with a streak either side (glass, chrome).
const ENV_GLSL = `
uniform vec4 uVehEnv[ 5 ];
varying vec3 vVehB;
vec3 vehR; float vehF;
void vehLook( vec3 n ) {
	vec3 v = normalize( vViewPosition );
	vehF = 1.0 - abs( dot( n, v ) ); vehF *= vehF * vehF;
	vehR = reflect( - v, normalize( n + vVehB ) ) * mat3( viewMatrix );
}
vec3 vehEnv() {
	float e = vehR.y, lamps = uVehEnv[ 0 ].w;
	vec3 hor = uVehEnv[ 1 ].rgb, c = mix( hor, uVehEnv[ 0 ].rgb, sqrt( clamp( ( e - 0.04 ) * 1.1, 0.0, 1.0 ) ) );
	c += hor * ( 0.35 * exp( - 14.0 * max( e, 0.0 ) ) );
	c = mix( mix( uVehEnv[ 2 ].rgb, hor, 0.36 ), c, smoothstep( 0.075, 0.087, e ) );
	c = mix( uVehEnv[ 2 ].rgb * ( 0.55 + 0.45 * smoothstep( -0.5, 0.0, e ) ), c, smoothstep( -0.012, 0.0, e ) );
	if ( lamps > 0.02 ) {
		float a = vehR.x / ( abs( vehR.x ) + abs( vehR.z ) + 1e-4 ), u = ( vehR.z > 0.0 ? a : 2.0 - a ) * 0.25;   // once round the compass, a diamond for the circle
		vec2 d = vec2( ( fract( u * 5.0 + 0.37 ) - 0.5 ) * 0.9, e - 0.4 );
		c += vec3( 1.0, 0.5, 0.14 ) * ( lamps * ( 5.0 * smoothstep( 0.04, 0.028, length( d ) ) + 0.4 * smoothstep( 0.16, 0.0, length( d * vec2( 0.45, 1.0 ) ) ) ) );
	}
	return c;
}
vec3 vehSun( float t ) {
	vec3 s = uVehEnv[ 3 ].xyz, d = vehR - s;
	float across = dot( d, normalize( vec3( s.z, 0.0, - s.x ) ) ), q = dot( d, d ) - across * across;
	float g = mix( exp( - 5.0 * across * across - 30.0 * q ) * 1.5, smoothstep( 0.007, 0.004, q + across * across ) * 2.5 + exp( - 1.2 * across * across - 260.0 * q ) * 0.7, t );
	return uVehEnv[ 4 ].rgb * ( g * uVehEnv[ 3 ].w );
}
`;
// The street at one hour. skyZ, skyH: the sky overhead and at the horizon; envZ, envH, envB: what the game's reflections take for them and for the ground (they
// follow the weather); dome: the lamps' glow over the roofs; dir, col, sunI: the game's one directional light (the sun, or the moon); lamps: 0 by day .. 1.
export function setVehEnv({ skyZ, skyH, envZ, envH, envB, dome, dir, col, sunI, lamps }) {
  if (!VSURF) return false;
  const m = (a, b, t, d = 0) => a + (b - a) * t + d;
  ENV[0].set(m(skyZ.r, envZ.r, 0.2), m(skyZ.g, envZ.g, 0.2), m(skyZ.b, envZ.b, 0.2), lamps);
  ENV[1].set(m(skyH.r, envH.r, 0.3, dome.r * 0.6), m(skyH.g, envH.g, 0.3, dome.g * 0.6), m(skyH.b, envH.b, 0.3, dome.b * 0.6), 0);
  ENV[2].set(envB.r + dome.r * 0.08, envB.g + dome.g * 0.08, envB.b + dome.b * 0.08, 0);
  const k = Math.min(1, sunI / 2.6);
  ENV[3].set(dir.x, dir.y, dir.z, k * (1.6 + 2.4 * k));
  ENV[4].set(m(col.r, 1, 0.4), m(col.g, 1, 0.4), m(col.b, 1, 0.4), VEH_GLOSS);
  return true;
}
// k: the GLSL float that says how much of a mirror this pixel is (0 none). Paint (k up to 1) mirrors the street tinted by its own colour, blended at most 15% (4% face on),
// almost nothing on what faces up (a roof or a bonnet under the high camera), and no sun glint: the paint's colour reads first, a red car stays red and a white one white.
// Glass (k 5, not metal) shows a modest, darkened sky, at most half, and a thin glint; chrome (k 5 and metal) mirrors the street as it is. All of it times VEH_GLOSS.
const coatAt = (sh, k) => {
  if (!VSURF) return;
  sh.uniforms.uVehEnv = VEH_ENV;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + BULGE_PARS).replace('#include <project_vertex>', '#include <project_vertex>' + BULGE_GLSL);
  sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + ENV_GLSL)
    .replace('#include <opaque_fragment>', `if ( ${k} > 0.0 ) { vehLook( normal );
		float vehT = clamp( ${k} - 1.0, 0.0, 1.0 ), vehC = vehT * smoothstep( 0.5, 0.8, metalness ), vehG = uVehEnv[ 4 ].w;
		float vehUp = smoothstep( 0.45, 0.9, dot( normal, viewMatrix[ 1 ].xyz ) );
		float vehW = mix( min( ${k}, 1.0 ) * ( 0.04 + 0.11 * vehF ) * ( 1.0 - 0.85 * vehUp ), mix( min( 0.16 + 0.34 * vehF, 0.5 ), min( ${k} * ( 0.15 + 0.9 * vehF ), 0.92 ), vehC ), vehT );
		vec3 vehE = vehEnv();
		vehE = mix( max( vehE * diffuseColor.rgb * 1.15, outgoingLight * 0.85 ), vehE * mix( 0.65, 1.0, vehC ), vehT );
		outgoingLight = mix( outgoingLight, vehE, vehW * vehG ) + vehSun( vehT ) * ( vehT * mix( 0.45, 1.0, vehC ) * vehG ); }\n\t#include <opaque_fragment>`);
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
  cassaroVehicle(sh);
}
export const SURF_TRAFFIC_KEY = VSURF ? '|surf' : '';

// ---- the player's palette material (src/player/vehicle-art.js paintMaterial): aPal = (slot, darkening, coat, wear); colour, roughness, metalness and glow stay the slot's
export const SURF_PAL = VSURF;
export function surfPalette(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n\tdiffuseColor.rgb = mix( diffuseColor.rgb * ( 1.0 - vPalS.x ), ${DUST_GLSL}, vehWear );`);
  coatAt(sh, 'vehCoatK');
  cassaroVehicle(sh);
}
export const SURF_PAL_KEY = VSURF ? 's' : '';

// ---- see-through glazing (the player's vehicles; the traffic's glass is opaque and has the class above). make() -> the material; null when the plain glass is to stay.
export function surfGlass(make) {
  if (!VSURF) return null;
  const m = make();
  m.onBeforeCompile = sh => {
    sh.uniforms.uVehEnv = VEH_ENV;
    // the pane mirrors the street, and where what it mirrors is bright (the sky, the sun, a lamp) you see that and not the cab behind it
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + BULGE_PARS).replace('#include <project_vertex>', '#include <project_vertex>' + BULGE_GLSL);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + ENV_GLSL)
      .replace('#include <opaque_fragment>', `{ vehLook( normal ); vec3 vehE = vehEnv() * 0.7, vehG = vehSun( 1.0 ) * ( 0.45 * uVehEnv[ 4 ].w ); float vehW = min( 0.18 + 0.6 * vehF, 0.45 ) * uVehEnv[ 4 ].w;
		outgoingLight = mix( outgoingLight, vehE, vehW ) + vehG; diffuseColor.a = clamp( mix( diffuseColor.a, 0.9, vehW * clamp( dot( vehE, vec3( 0.6 ) ), 0.12, 1.0 ) ) + dot( vehG, vec3( 0.4 ) ), 0.0, 1.0 ); }\n\t#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'vehglaze';
  return m;
}

// =====================================================================================================================================================
// THE BAKE: once, when a model is built
// =====================================================================================================================================================
// What a vehicle may set (a `surface` block in assets/vehicles/vehicle-families.json, SURFACE in src/player/vehicle-art.js). All optional:
export const SURFACE_DEFAULTS = {
  ao: 0.7,         // how dark full occlusion goes (0 none)
  grad: 0.16,      // paint: this much darker at the sill than at the roof
  top: 0.16,       // what does not face the sky is this much darker than what does (twice it underneath), a facet at a time, so the panels read at any hour
  age: 0,          // 0 a car that is looked after .. 1 thirty summers in the street: more dust and higher, paint a little more chalked on top (evenly: patches read as dirt on the mirror)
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
  // A corner shared by several triangles comes round again with the same place and the same normal: it sees what it saw before. seen: the last vertex of each slot, by a hash of the six numbers.
  const seen = new Int32Array(4096).fill(-1);
  for (let i = 0; i < n; i++) {
    const a = i * 3; let Nx = nor[a], Ny = nor[a + 1], Nz = nor[a + 2];
    const X = pos[a], Y = pos[a + 1], Z = pos[a + 2];
    let h = Math.imul(X * 8191 | 0, 73856093) ^ Math.imul(Y * 8191 | 0, 19349663) ^ Math.imul(Z * 8191 | 0, 83492791) ^ Math.imul((Nx * 5 + Ny * 25 + Nz * 125) * 1024 | 0, 2654435761); h = (h ^ h >>> 15) & 4095;
    const was = seen[h] * 3; seen[h] = i;
    if (was >= 0 && pos[was] === X && pos[was + 1] === Y && pos[was + 2] === Z && nor[was] === Nx && nor[was + 1] === Ny && nor[was + 2] === Nz) { out[i] = out[was / 3]; continue; }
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
  const age = Math.min(1, Math.max(0, o.age)), dust = o.dust * (1 + 0.8 * age), dustTop = o.dustTop * (1 + 0.5 * age), fade = o.fade + 0.1 * age;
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
    if (bright && bright(i)) w *= 0.15;   // (chrome is wiped, or the rain does it)
    wear[i] = Math.min(w, 1);
  }
  return { dark, wear };
}

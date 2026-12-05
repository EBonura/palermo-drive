// Vehicle surfaces: what makes paint read as paint, glass as glass and rubber as rubber on the low-poly vehicles, with no texture and no new draw.
// Everything is either baked into the vertices when a model is built (once: occlusion, the paint's tone from roof to sill, where the dust lies) or a few shader
// lines in the two vehicle materials there already are (the traffic's shared one, assets/traffic/models.js, and the player's palette one, src/vehicle-art.js):
//   - each vertex says what its surface is (SURF below); the class gives roughness, metalness, how much sky its clear coat or glass mirrors, how much a lamp glows;
//   - the mirror of the sky is a rim term (1 - n.v)^4 times the game's own sky gradient, read from the light probe three already hands every lit material
//     (src/shading.js; no cube map lookup), so it follows the hour: blue by day, the orange dome over the roofs by night;
//   - lamp lenses glow by their own colour times VEH_LAMPS, which src/daynight.js sets with the player's lamps (setVehicleLamps);
//   - wear (dust on the sills, paint chalked by the sun on top) is one number a vertex, a mix towards DUST in the pixel.
// A model that gives none of this (no `surf` attribute, zeros in aPal) is drawn exactly as before by the same programs, so vehicles move over one at a time.
// ?vsurf=off: nothing is baked and the materials are the old ones, for comparing on a phone. ?gfx=low (src/main.js): the sky's mirror is left out, the rest is
// in the vertices and costs nothing. No DOM here but the query string: the car worker and the node tests import this file.
import * as THREE from 'three';

const QS = typeof location === 'object' && location ? new URLSearchParams(location.search) : null;
export const VSURF = !QS || QS.get('vsurf') !== 'off';
const COAT = VSURF && !(QS && QS.get('gfx') === 'low');
export const OCCUPANTS = COAT;   // the people in the traffic's cars: not on the low tier, where the shells are what they were

export const VEH_LAMPS = { value: 0 };   // 0 by day, 1 with the lamps on (src/daynight.js). One float shared by every vehicle program.

// The classes. 0 is a vertex that says nothing: the material's old roughness 0.5 and metalness 0.25.
export const SURF = { legacy: 0, paint: 1, glass: 2, chrome: 3, plastic: 4, rubber: 5, head: 6, tail: 7, amber: 8, cabin: 9, steel: 10, sidewall: 11,
  pane: 12,   // the glass of a car with people in it (src/vehicles/occupants.js): drawn PANE_DEPTH deeper than it is, so the cabin shows in front of it
  occ: 13 };  // what is in that cabin: 13 in every car (the seats, the driver), 14, 15 and 16 a passenger each, in some cars. Their second number is how far the instance recolours them
//             roughness, metalness, sky mirrored (clear coat, glass), lamp glow at night (a tenth of it by day)
const CLASS = [
  [0.5, 0.25, 0, 0],      // legacy
  [0.5, 0.12, 1, 0],      // paint: a little glossier than the plastics, under a clear coat
  [0.85, 0, 2.6, 0],      // glass: dark, and all it shows is the coat's mirror of the sky (matt underneath, so the sun does not grey the whole pane)
  [0.3, 0.85, 0.5, 0],    // chrome and bright trim
  [0.8, 0, 0, 0],         // black and grey plastic: bumpers, cladding, mirrors
  [0.94, 0, 0, 0],        // rubber
  [0.5, 0.1, 1.2, 2.6],   // headlamp lens
  [0.5, 0, 0.6, 1.5],     // tail lamp lens
  [0.5, 0, 0.5, 0.45],    // amber indicator lens
  [0.9, 0, 0, 0],         // cabin trim, seats, the underbody
  [0.5, 0.55, 0.25, 0],   // pressed steel wheels, hub caps
  [0.84, 0, 0, 0],        // the tyre's sidewall: rubber a shade lighter and less matt than the tread (the colour is in the vertices)
  [0.85, 0, 2.6, 0],      // a pane with the cabin showing: glass
  [0.9, 0, 0, 0], [0.9, 0, 0, 0], [0.9, 0, 0, 0], [0.9, 0, 0, 0],   // the driver and the seats, three passengers
];
export const PANE_DEPTH = 1.0;   // metres: less than a cabin is wide, so what stands beyond the car never shows through it
// Roughness: paint and lenses stay at the material's old 0.5. Their sharp mirror is the coat's term, which reads no texture; three's own reflection is then
// taken from the same small blurred level of the sky map as before (in the software renderer a lower roughness alone cost a quarter more time over the car's pixels:
// sharper levels of the map; the coat costs about 5 %). From 0.8 up src/shading.js skips that lookup altogether: the plastics, the rubber and the cabin are cheaper than before.
export const DUST = '#b9a78c';   // Palermo's pale dust, also what the sun chalks old paint towards

const f = v => { const t = String(Math.fround(v)); return /[.e]/.test(t) ? t : t + '.0'; };
const DUST_GLSL = (() => { const c = new THREE.Color(DUST); return `vec3( ${f(c.r)}, ${f(c.g)}, ${f(c.b)} )`; })();
// For the fragment shader, after three's light declarations: the sky a surface mirrors at a glancing look. n, v: view space.
const COAT_GLSL = `
vec3 vehCoat( float k, vec3 n, vec3 v ) {
	float f = 1.0 - clamp( dot( n, v ), 0.0, 1.0 ); f *= f; f *= f;
	#if defined( USE_LIGHT_PROBES )
		float y = dot( reflect( - v, n ), viewMatrix[ 1 ].xyz );
		vec3 sky = max( lightProbe[ 0 ] + y * ( lightProbe[ 1 ] + y * lightProbe[ 2 ] ), vec3( 0.0 ) );
	#elif defined( USE_ENVMAP )
		vec3 sky = getIBLRadiance( v, n, 0.3 );
	#else
		vec3 sky = ambientLightColor * 0.3;
	#endif
	return sky * ( k * ( 0.03 + 0.62 * f ) );
}
`;
const coatAt = (sh, k) => {
  if (!COAT) return;
  sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + COAT_GLSL)
    .replace('#include <opaque_fragment>', `if ( ${k} > 0.0 ) outgoingLight += vehCoat( ${k}, normal, normalize( vViewPosition ) );\n\t#include <opaque_fragment>`);
};

// ---- the traffic's material (assets/traffic/models.js makeMaterial calls this after its own tint lines): attributes tint, surf = (class, wear)
export function surfTraffic(sh) {
  if (!VSURF) return;
  sh.uniforms.uVehLamps = VEH_LAMPS;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\nattribute vec2 surf;\nvarying vec4 vSurf;\nvarying float vWear;\nconst vec4 SURF_K[${CLASS.length}] = vec4[${CLASS.length}]( ${CLASS.map(c => `vec4( ${c.map(f).join(', ')} )`).join(', ')} );`)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvSurf = SURF_K[ int( surf.x + 0.5 ) ]; vWear = surf.x > 11.5 ? 0.0 : surf.y;')
    // the people in the cars (src/vehicles/occupants.js): a pane goes PANE_DEPTH deeper along the line of sight (depth only: it is drawn where it is); a passenger
    // is aboard in some instances by a hash of the instance's colour, and that hash shifts hair and clothes
    .replace('#include <project_vertex>', `#include <project_vertex>
	if ( surf.x > 11.5 ) {
		if ( surf.x < 12.5 ) {
			vec4 vehDeep = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 + ${f(PANE_DEPTH)} / max( length( mvPosition.xyz ), 0.5 ) ), 1.0 );
			gl_Position.z = vehDeep.z / vehDeep.w * gl_Position.w;
		} else {
			float vehWho = surf.x - 13.0, vehH = 0.37;
			#ifdef USE_INSTANCING_COLOR
				vehH = fract( sin( dot( instanceColor.xyz, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 );
			#endif
			if ( vehWho > 0.5 && fract( vehH * ( 3.0 + vehWho * 4.0 ) ) > ( vehWho < 1.5 ? 0.45 : 0.22 ) ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
			vColor.rgb *= mix( vec3( 1.0 ), 0.4 + 1.3 * fract( vehH * vec3( 5.1, 9.7, 17.3 ) + vehWho * 0.37 ), surf.y );
		}
	}`);
  sh.fragmentShader = sh.fragmentShader
    .replace('uniform float roughness;', 'float roughness;\nuniform float uVehLamps;\nvarying vec4 vSurf;\nvarying float vWear;').replace('uniform float metalness;', 'float metalness;')
    .replace('void main() {', 'void main() {\n\tfloat vehWear = clamp( vWear, 0.0, 1.0 ), vehCoatK = vSurf.z * ( 1.0 - vehWear );\n\troughness = mix( vSurf.x, 0.92, vehWear ); metalness = vSurf.y * ( 1.0 - vehWear );')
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
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + COAT_GLSL)
      .replace('#include <opaque_fragment>', `{ vec3 vehV = normalize( vViewPosition ); float vehF = 1.0 - clamp( dot( normal, vehV ), 0.0, 1.0 ); vehF *= vehF;
		outgoingLight += vehCoat( 2.0, normal, vehV ) / max( diffuseColor.a, 0.2 ); diffuseColor.a = mix( diffuseColor.a, 0.92, vehF * vehF ); }\n\t#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'vehglaze';
  return m;
}

// =====================================================================================================================================================
// THE BAKE: once, when a model is built
// =====================================================================================================================================================
// What a vehicle may set (a `surface` block in assets/vehicles/vehicle-families.json, SURFACE in src/vehicle-art.js). All optional:
export const SURFACE_DEFAULTS = {
  ao: 0.55,        // how dark full occlusion goes (0 none)
  grad: 0.1,       // paint: this much darker at the sill than at the roof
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
//   paint(i): is vertex i paintwork (the tone from roof to sill and the sun's chalking are the paint's alone); clean(i): surfaces dust does not show on (lamps)
export function bakeShade(pos, nor, o, { paint, clean, occluders } = {}) {
  o = { ...SURFACE_DEFAULTS, ...o };
  const n = pos.length / 3, dark = new Float32Array(n), wear = new Float32Array(n);
  const occ = o.ao > 0 ? bakeOcclusion(pos, nor, { cell: o.cell, occluders }) : null;
  let yT = -Infinity; for (let i = 1; i < pos.length; i += 3) if (pos[i] > yT) yT = pos[i];
  for (let i = 0; i < n; i++) {
    const y = pos[i * 3 + 1], p = !paint || paint(i);
    let d = occ ? o.ao * occ[i] : 0;
    if (p && o.grad) d = 1 - (1 - d) * (1 - o.grad * (1 - Math.min(1, Math.max(0, y / yT))));
    dark[i] = d;
    if (clean && clean(i)) continue;
    let w = o.dust > 0 ? o.dust * 1.2 * (1 - y / o.dustTop) : -1;
    if (occ && o.dust > 0) w += o.dust * 0.35 * occ[i];                               // and it gathers where the air does not reach
    if (p && o.fade > 0) { const t = i - i % 3, up = (nor[t * 3 + 1] + nor[t * 3 + 4] + nor[t * 3 + 7]) / 3; if (up > 0.5) w = Math.max(w, o.fade * (up - 0.5) * 2); }   // (the triangle's own facing: one value for its three corners)
    wear[i] = Math.min(w, 1);
  }
  return { dark, wear };
}

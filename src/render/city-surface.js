// City surfaces: what makes glass read as glass, a painted shutter as paint, polished balate as stone that shines, and an old wall as a wall the street has splashed,
// on the buildings and the streets, with no new texture and no new draw. The vehicles' way (src/vehicles/surface.js) carried over to the city:
//   - every pixel says what its surface is (a class, below): on the facades the atlas texel tells it (dark bluish glass, saturated paint on shutters and doors,
//     the rest plaster and stone); on the streets the layer does (asphalt, balate, pavement);
//   - a class gives how much of a mirror it is, a little face on and more at a glancing look, and what it mirrors is the vehicles' one small picture of a street
//     (VEH_ENV: 64 by 32 texels, unfiltered, repainted by src/environment/daynight.js when the hour or the weather moves). One read, and only where a class mirrors at all;
//   - grime: the foot of every wall darker and dustier where the street splashes it (the height above the ground travels with the facade's layer number, below),
//     flat roofs patched with tar and dust, the asphalt in patches of older and newer surface, the pavement's slabs not all of one shade;
//   - the shade side a touch cooler and the sun side a touch warmer, as a painter would, on what is not a vehicle.
// ?msurf=off: the city as it was (the same programs as before), for comparing on a phone. ?msurf=soft: half the strength.
import * as THREE from 'three';
import { DETAIL_ON, DL, detailTexture } from './detail-tex.js';


const QS = new URLSearchParams(location.search);
// ?msurf: 'streets' (the default) is the detail pictures on the pavements, the kerbs and the roads and nothing else; 'tex' adds them to the walls, the roofs and what is a flat colour;
// 'bold' and 'soft' add the grime and the painter's light of the first pass; 'off' is the city as it was.
const MODE = QS.get('msurf') || 'streets';
export const MSURF = MODE !== 'off';
const VEH_ENV = { value: null }, MIRROR = false;   // the mirrors of the first pass read the vehicles' old street picture, which is gone (the vehicles now mirror an analytic sky): off until they are redone on that
const SOFT = MODE === 'soft', TEXONLY = MODE === 'tex' || MODE === 'streets', DT_ALL = MODE !== 'streets';   // tex: the detail pictures alone, on the city as it was (no mirror, no grime, no painter's light)
const DTK = SOFT ? '0.55' : '1.0';   // the pictures' strength
// x: how much of a mirror the facade glass is at a glancing look; y: grime; z: the streets' mirror; w: the painter's warm and cool
export const MSURF_K = { value: TEXONLY ? new THREE.Vector4(0, 0, 0, 0) : SOFT ? new THREE.Vector4(0.5, 0.55, 0.5, 0.5) : new THREE.Vector4(1, 1, 1, 1) };
export const MSURF_KEY = MSURF ? (MIRROR ? '|ms' + MODE : '|ms0' + MODE) : '';

const f = v => { const t = String(Math.fround(v)); return /[.e]/.test(t) ? t : t + '.0'; };

// The facade's height above the ground rides on aLayer: layer + 512 * quarter metres (0..255, so up to 63.75 m; 255 also when it is not known).
export const FOOT_STEP = 512;
export const packFoot = (layer, foot) => layer + FOOT_STEP * (foot !== foot ? 255 : Math.max(0, Math.min(255, Math.round(foot * 4))));

const MIRROR_GLSL = `
uniform sampler2D uVehEnv;
vec3 msEnv( vec3 r ) {   // the street picture in the direction r (world, need not be unit): the same diamond as src/vehicles/surface.js vehEnv
	float a = r.x / ( abs( r.x ) + abs( r.z ) + 1e-4 );
	vec4 t = texture2D( uVehEnv, vec2( ( r.z > 0.0 ? a : 2.0 - a ) * 0.25, r.y * inversesqrt( dot( r, r ) ) * 0.5 + 0.5 ) );
	return t.rgb * ( 1.0 + 5.0 * t.a );
}`;
const COMMON_GLSL = `
uniform vec4 uMsK;
float msH( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float msN( vec2 p ) { vec2 i = floor( p ), q = fract( p ); q = q * q * ( 3.0 - 2.0 * q ); return mix( mix( msH( i ), msH( i + vec2( 1.0, 0.0 ) ), q.x ), mix( msH( i + vec2( 0.0, 1.0 ) ), msH( i + vec2( 1.0, 1.0 ) ), q.x ), q.y ); }
${MIRROR ? MIRROR_GLSL : 'vec3 msEnv( vec3 r ) { return vec3( 0.0 ); }'}`;
// the painter's light: what the sky lights (the shade) a little bluer, what the sun lights a little warmer. After the lights are summed, before the output.
const PAINTER_GLSL = `
	reflectedLight.indirectDiffuse *= mix( vec3( 1.0 ), vec3( 0.86, 0.95, 1.16 ), uMsK.w );
	reflectedLight.directDiffuse *= mix( vec3( 1.0 ), vec3( 1.1, 1.0, 0.88 ), uMsK.w );`;
// a mirror of strength k (0 none) on what is lit: wn the world normal, wp the world position. Face on a sixth of it, at a glancing look all of it.
const MIRROR_AT = (k, wn, wp, up = '0.0', coat = null) => MIRROR ? `
	if ( ${k} > 0.002${coat ? ` || ${coat} > 0.002` : ''} ) {
		vec3 msV = normalize( ${wp} - cameraPosition ), msNn = normalize( ${wn} );
		float msF = 1.0 - abs( dot( msNn, msV ) );
		vec3 msR = reflect( msV, msNn ); msR.y = msR.y * ( 1.0 - ${up} ) + ${up} * 0.5;   // up: a facade's glass leans its mirror skywards, so the windows below the eye show roofs and sky and not only the road
		vec3 msE = msEnv( msR );
		outgoingLight = mix( outgoingLight, msE, min( ${k} * ( 0.16 + 0.84 * msF * msF ), 0.9 ) );
		${coat ? `outgoingLight = mix( outgoingLight, msE * min( 0.3 + diffuseColor.rgb * 1.4, vec3( 1.2 ) ), min( ${coat} * ( 0.12 + 0.88 * msF * msF ), 0.5 ) );   // paint: a clear coat over its colour, so a green shutter stays green` : ''}
	}` : '';

// the detail pictures (src/render/detail-tex.js): the read, shared by the facades, the streets, the plain materials and the vehicles
const DETAIL_FN = `
uniform highp sampler2DArray uDetail;
vec3 dtAt( vec3 p, vec3 n, float metres, float layer ) {   // the picture along the face's main axis, metres to one repeat
	vec3 a = abs( n ); vec2 uv = a.y > a.x && a.y > a.z ? p.xz : a.x > a.z ? vec2( p.z * sign( n.x ), - p.y ) : vec2( - p.x * sign( n.z ), - p.y );
	return texture( uDetail, vec3( uv / metres, layer ) ).rgb * 1.9922;   // 128 is 1.0
}`;

// ---- the facades (src/buildings/buildings.js atlasMaterial): sh after its own replaces; cutout: the railings' material
// Expects in the fragment: tc (the atlas texel), lum, vWp, vNy, vFoot, uWin, winGlow; and in the vertex shader the decode below in place of vLayer = aLayer.
export const FOOT_DECODE = 'float msFp = floor( ( aLayer + 0.5 ) / 512.0 ); vLayer = aLayer - msFp * 512.0; vFoot = msFp * 0.25; vWn = normalize( mat3( modelMatrix ) * normal );';
export function surfFacade(sh, cutout) {
  if (!MSURF) return;
  sh.uniforms.uMsK = MSURF_K; if (MIRROR) sh.uniforms.uVehEnv = VEH_ENV;
  const dt = DETAIL_ON && DT_ALL && !cutout; if (dt) sh.uniforms.uDetail = { value: detailTexture() };
  sh.fragmentShader = sh.fragmentShader
    .replace('void main() {', COMMON_GLSL + (dt ? DETAIL_FN : '') + '\nvoid main() {\n\tfloat msMir = 0.0, msCoat = 0.0;')
    .replace('#include <emissivemap_fragment>', `{
		vec3 msC = tc.rgb; float msMx = max( msC.r, max( msC.g, msC.b ) ), msMn = min( msC.r, min( msC.g, msC.b ) ), msSat = ( msMx - msMn ) / max( msMx, 0.02 );
		${cutout ? `msMir = uMsK.x * 0.35 * ( 1.0 - smoothstep( 0.18, 0.4, lum ) );   // wrought iron: dark and a little glossy` : `
		float msGlass = ( 1.0 - smoothstep( 0.15, 0.19, lum ) ) * smoothstep( 1.3, 1.55, ( msC.b + 0.004 ) / ( msC.r + 0.004 ) ) * step( msC.g * 1.05, msC.b );   // the dark bluish glass (the texels the night lights)
		float msPaint = smoothstep( 0.28, 0.5, msSat ) * smoothstep( 0.06, 0.12, lum ) * ( 1.0 - smoothstep( 0.45, 0.62, lum ) );   // shutters, doors, shop fronts: saturated and not pale
		msMir = uMsK.x * 1.2 * msGlass * ( 1.0 - min( dot( winGlow, vec3( 1.0 ) ), 1.0 ) );   // a lit window glows instead
		msCoat = uMsK.x * 0.35 * msPaint;
		// grime: the street splashes the foot of the wall, higher in patches; the roofs take tar and dust
		float msWall = 1.0 - abs( vNy ), msN1 = msN( vec2( vWp.x + vWp.z, vWp.y * 0.3 ) * 0.7 ), msTop = 0.8 + 1.4 * msN1;
		float msFoot = ( 1.0 - smoothstep( 0.0, msTop, vFoot ) ) * msWall;
		diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.6, 0.55, 0.47 ), uMsK.y * ( 0.75 * msFoot + 0.5 * ( 1.0 - smoothstep( 0.0, 0.35, vFoot ) ) * msWall ) );
		if ( vNy > 0.7 ) { float msR = msN( vWp.xz * 0.35 ) * 0.6 + msN( vWp.xz * 1.3 + 4.1 ) * 0.4;
			diffuseColor.rgb *= mix( 1.0, 0.8 + 0.34 * msR - 0.16 * smoothstep( 0.62, 0.7, msN( vWp.xz * 0.6 + 9.0 ) ), uMsK.y ); }
		${dt ? `{ // the pictures: plaster on the walls (not on the glass; louvres on the painted shutters), the tar membrane on the flat roofs
			float dtFar = 1.0 - smoothstep( 70.0, 170.0, length( vViewPosition ) );
			if ( dtFar > 0.0 ) {
				bool dtGreen = msPaint > 0.5 && msC.g > msC.r * 1.08 && msC.g > msC.b;
				float dtL = vNy > 0.7 ? ${f(DL.roof)} : dtGreen ? ${f(DL.shutter)} : ${f(DL.plaster)};
				vec3 dtT = dtAt( vWp, vWn, dtGreen ? 1.6 : 3.2, dtL );
				if ( dtGreen ) dtT = vec3( dot( dtT, vec3( 0.333 ) ) );   // only the louvres' light and shade
				diffuseColor.rgb *= mix( vec3( 1.0 ), dtT, dtFar * ${DTK} * ( 1.0 - msGlass ) * ( dtGreen ? 0.6 : 1.0 - 0.7 * msPaint ) ); } }` : ''}`}
	}
	#include <emissivemap_fragment>`)
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + PAINTER_GLSL + (cutout ? '' : `
	// the sky a street lets down: a wall gets less of it the nearer it is to the street (the walls across take it), so the foot of a street is a shade darker and the tops open
	reflectedLight.indirectDiffuse *= mix( 1.0, 0.58 + 0.42 * smoothstep( 0.0, 14.0, vFoot ), uMsK.y * ( 1.0 - abs( vNy ) ) );`))
    .replace('#include <opaque_fragment>', MIRROR_AT('msMir', 'vWn', 'vWp', '0.45', 'msCoat') + '\n\t#include <opaque_fragment>');
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vFoot;\nvarying vec3 vWn;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFoot;\nvarying vec3 vWn;');
}

// ---- the streets (src/roads/streets.js layerMaterial): asphalt, balate (paving), the raised pavement and the medians
const STREET = { asphalt: [0.1, 1], paving: [0.42, 2], raised: [0.08, 3], median: [0.06, 3] };   // the mirror at a glancing look; the grime's kind
// In the default texture-only modes the grime and painter weights are zero.
// The rain branch in daynight.js is the only consumer of these fields. Expand
// pdFilm at that use so dry roads skip all three asphalt noise samples, and
// keep sharing the samples with grime in the optional painted modes.
const STREET_DETAIL_ONLY = TEXONLY && !MIRROR;
const STREET_NOISE = {
  1: 'float a = msN( vMsP.xz * 0.11 ) * 0.65 + msN( vMsP.xz * 0.43 + 3.7 ) * 0.35, b = msN( vMsP.xz * 0.05 + 1.3 );',
  2: 'vec2 s = floor( vMsP.xz * vec2( 1.6, 1.1 ) ); float h = msH( s ), w = msN( vMsP.xz * 0.2 );',
};
const STREET_FILM = {
  1: '0.14 + 0.86 * smoothstep(0.38, 0.67, 0.7 * a + 0.3 * b)',
  2: '0.28 + 0.42 * w + 0.25 * h',
};
export function surfStreet(mat, layer, mapMetres = 1) {
  if (!MSURF || !STREET[layer]) return;
  const [mir, kind] = STREET[layer], prev = mat.onBeforeCompile, key = mat.customProgramCacheKey, dl = DETAIL_ON ? { asphalt: DL.asphalt, paving: DL.balate, raised: DL.paving }[layer] : undefined;
  mat.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    // On the villa variant, gardenPatch has already blended in the lawn.
    const garden = !!sh.uniforms.gMask;
    // Compute derivatives before distance or lawn branches. Implicit gradients
    // inside a divergent branch can give different mip levels across a quad.
    const detailUV = layer === 'paving' ? 'vMsP.xz / 3.2' :
      `vMapUv * ${f(mapMetres / (layer === 'raised' ? 2.56 : 3.2))}`;
    const sample = dl === undefined ? '' :
      `textureGrad( uDetail, vec3( msUV, ${f(dl)} ), msDx, msDy )`;
    const tarmac = layer === 'asphalt' && dl !== undefined ? `
      vec4 grains = ${sample};
      // Keep weathered spots smaller than the 3.2 m repeat. Long,
      // road-aligned repairs already have unique geometry in roadwear.
      float patched = smoothstep( 0.63, 0.93, msN( vMsP.xz * 0.41 + 5.3 ) );
      vec2 rb = mix( grains.ba, grains.rg, patched );
      vec3 tarmac = vec3( rb.x, mix(rb.x, rb.y, 1.0/3.0), rb.y ) * 1.9922;` : '';
    const grain = dl === undefined ? '' : `
      vec2 msUV = ${detailUV};
      vec2 msDx = dFdx(msUV), msDy = dFdy(msUV);
      if (msFar < 1.${garden ? ' && gk < 1.' : ''}) {
        ${tarmac}
        diffuseColor.rgb *= mix(vec3(1.), ${tarmac ? 'tarmac' : sample + '.rgb * 1.9922'},
          ${DTK} * ${garden ? '(1. - gk) * ' : ''}(1. - msFar));
      }`;
    const wet = kind <= 2;
    const lazyFilm = STREET_DETAIL_ONLY && wet
      ? `\nfloat msStreetFilm() { ${STREET_NOISE[kind]} return ${STREET_FILM[kind]}; }\n` : '';
    if (!STREET_DETAIL_ONLY) sh.uniforms.uMsK = MSURF_K;
    if (MIRROR) sh.uniforms.uVehEnv = VEH_ENV;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMsP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMsP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    if (dl !== undefined) {
      sh.uniforms.uDetail = { value: detailTexture() };
      // Only the coarse tint contributes in the first 70 m. Beyond 170 m
      // the full map takes over, so skip the detail array and asphalt noise.
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
        float msFar = smoothstep(70., 170., length(vViewPosition));
        vec2 msMapDx = dFdx(vMapUv), msMapDy = dFdy(vMapUv);
        vec4 msBase = texture2D(map, vMapUv, 12.);
        if (msFar > 0.) msBase = mix(msBase, textureGrad(map, vMapUv, msMapDx, msMapDy), msFar);
        diffuseColor *= msBase;`);
    }
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMsP;' + COMMON_GLSL + lazyFilm + (dl !== undefined ? DETAIL_FN : ''))
      .replace('#include <color_fragment>', `#include <color_fragment>
	${STREET_DETAIL_ONLY ? '' : `float msK = ${f(mir)} * uMsK.z;`}
    ${wet ? '#define PD_WET_ROAD\n' + (lazyFilm ? '#define pdFilm msStreetFilm()' : 'float pdFilm;') : ''}
    ${grain}
    ${garden && !STREET_DETAIL_ONLY ? 'msK *= 1. - gk; if (gk < 1.) {' : ''}
	${STREET_DETAIL_ONLY ? '' : kind === 1 ? `{ // asphalt: older and newer surface in patches, a darker oily band where the wheels do not run
		${STREET_NOISE[kind]}
		diffuseColor.rgb *= mix( 1.0, 0.84 + 0.3 * a - 0.1 * smoothstep( 0.6, 0.66, b ), uMsK.y );
		msK *= 0.6 + 0.8 * a;
        // Reuse patch noise to collect rain unevenly on worn asphalt.
        pdFilm = ${STREET_FILM[kind]}; }` : kind === 2 ? `{ // balate: each slab its own shade and its own polish
		${STREET_NOISE[kind]}
		diffuseColor.rgb *= mix( 1.0, 0.9 + 0.2 * h - 0.08 * w, uMsK.y );
		msK *= 0.55 + 0.9 * h;
        pdFilm = ${STREET_FILM[kind]}; }` : `{ // pavement: slabs not all of one shade, dust near the kerb in patches
		float h = msH( floor( vMsP.xz * 2.0 ) ), w = msN( vMsP.xz * 0.3 + 5.1 );
		diffuseColor.rgb *= mix( 1.0, 0.88 + 0.2 * h - 0.08 * w, uMsK.y ); }`}
	${garden && !STREET_DETAIL_ONLY ? "}" : ""}`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + (STREET_DETAIL_ONLY ? '' : PAINTER_GLSL))
      .replace('#include <opaque_fragment>', MIRROR_AT('msK', 'vec3( 0.0, 1.0, 0.0 )', 'vMsP') + '\n\t#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => (key ? key.call(mat) : '') + '|st' + layer + MSURF_KEY + (dl !== undefined ? '|dt' + dl : '');
}

// ---- detail textures on what was a flat colour (src/render/detail-tex.js): one read along the axis a face looks down, the layer by what the surface seems to be
export const DETAIL_KEY = DETAIL_ON ? '|dt' : '';
const DETAIL_PARS = `
uniform highp sampler2DArray uDetail;
varying vec3 vDtP; varying vec3 vDtN;
vec3 dtRead( vec3 p, vec3 n, float metres, float layer ) {   // the picture along the face's main axis, metres to one repeat
	vec3 a = abs( n ); vec2 uv = a.y > a.x && a.y > a.z ? p.xz : a.x > a.z ? vec2( p.z * sign( n.x ), - p.y ) : vec2( - p.x * sign( n.z ), - p.y );
	return texture( uDetail, vec3( uv / metres, layer ) ).rgb * 1.9922;   // 128 is 1.0: the pictures are drawn at the contrast they are to have
}`;
// the city: plain materials (no map of their own), in the world. objectSpace: a vehicle, in its own space (the picture rides with it)
export function detailWorld(sh, forced) {
  if (!DETAIL_ON || !(DT_ALL || forced !== undefined) || !sh.fragmentShader.includes('#include <color_fragment>')) return;
  sh.uniforms.uDetail = { value: detailTexture() }; sh.uniforms.uMsK = MSURF_K;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDtP; varying vec3 vDtN; varying vec2 vDtUv;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
	vDtUv = uv;
	{ vec4 dtW = vec4( transformed, 1.0 ); vec3 dtN = objectNormal;
	#ifdef USE_INSTANCING
		dtW = instanceMatrix * dtW; dtN = mat3( instanceMatrix ) * dtN;
	#endif
	vDtP = ( modelMatrix * dtW ).xyz; vDtN = normalize( mat3( modelMatrix ) * dtN ); }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uMsK;\nvarying vec2 vDtUv;' + DETAIL_PARS)
    .replace('#include <color_fragment>', `#include <color_fragment>
	{ vec3 c = diffuseColor.rgb; float mx = max( c.r, max( c.g, c.b ) ), mn = min( c.r, min( c.g, c.b ) ), sat = ( mx - mn ) / max( mx, 0.02 ), l = dot( c, vec3( 0.333 ) );
		vec3 n = normalize( vDtN );
		float layer = ${forced !== undefined ? f(forced) + ';\n\t\tfloat dtUnused =' : ''} abs( n.y ) > 0.7 ? ${f(DL.roof)} : l < 0.16 ? ${f(DL.paint)} : sat > 0.35 && c.r > c.b * 1.5 && l < 0.4 ? ${f(DL.wood)} : l > 0.5 && c.r > c.b * 1.08 ? ${f(DL.stone)} : ${f(DL.plaster)};
		float metres = layer == ${f(DL.paint)} ? 1.5 : 3.2;
		float far = 1.0 - smoothstep( 60.0, 160.0, length( vViewPosition ) );   // far off it would only shimmer
		float leaf = ${forced !== undefined ? '0.0' : 'step( 0.25, sat ) * step( c.r * 1.05, c.g ) * step( c.b, c.g )'};   // foliage and grass are not plaster
		diffuseColor.rgb *= mix( vec3( 1.0 ), ${forced === DL.kerb ? `texture( uDetail, vec3( vDtUv, ${f(DL.kerb)} ) ).rgb * 1.9922   /* the kerb stones, along the kerb line: src/roads/streets.js gives the uvs */` : 'dtRead( vDtP, n, metres, layer )'}, far * ${DTK} * ( 1.0 - leaf ) ); }`);
}

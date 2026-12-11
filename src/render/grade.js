// The colour grade: one last colour correction over the whole picture, folded into the tone mapping that every material already runs,
// so it costs a few multiply-adds per pixel and no extra pass, render target or draw call. It is three's ACES curve followed by a gentle S-curve
// (more contrast) and a saturation lift, in display space; nothing is quantised, dithered or blurred (the owner, 6 Dec 2026: the Retrò colour, no pixelation).
// Written into the shader chunk before anything compiles (imported by main.js right after src/render/shading.js). ?grade=off shows the plain curve, for comparing.
import * as THREE from 'three';

if (new URLSearchParams(location.search).get('grade') !== 'off') {
  const C = THREE.ShaderChunk, src = C.tonemapping_pars_fragment, a = 'vec3 ACESFilmicToneMapping( vec3 color ) {';
  if (src.includes(a)) C.tonemapping_pars_fragment = src.replace(a, 'vec3 ACESFilmicToneMapping0( vec3 color ) {') + `
vec3 ACESFilmicToneMapping( vec3 color ) {
	vec3 p = sqrt( ACESFilmicToneMapping0( color ) );   // display space (gamma 2: close enough for a grade, cheaper than pow)
	p = mix( p, p * p * ( 3.0 - 2.0 * p ), 0.15 );   // contrast: an S-curve, ends pinned (0.3 until 7 Dec 2026: the owner found it far too strong; 0.225 until 10 Dec: still too strong)
	float g = dot( p, vec3( 0.299, 0.587, 0.114 ) );
	p = saturate( mix( vec3( g ), p, 1.15 ) );   // saturation (1.3 until 7 Dec 2026, 1.225 until 10 Dec)
	return p * p;
}`;
}

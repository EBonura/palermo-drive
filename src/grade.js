// The colour grade (Opzioni > Tiempu > Filtru): one last look over the whole picture, folded into the tone mapping that every material already runs,
// so it costs a few dozen ALU ops per pixel and no extra pass, render target or draw call (phones: the lighting shader is ~70% of the frame, this is noise next to it).
// It is three's ACES curve followed by a curve of our own, written into the shader chunk before anything compiles (imported by main.js right after src/shading.js).
// All the styles are compiled in once; the style rides on renderer.toneMappingExposure (one uniform every tone-mapped program already has) as whole steps of K,
// but only while three draws (the hook below): outside a draw the game reads and writes the plain exposure as before (daynight.js, clouds.js, garage-scene.js).
// So switching is instant. The vignette is a CSS layer over the canvas (the compositor draws it, the GPU's 3D work is unchanged). ?grade=name overrides the choice.
//   estate     a hot Sicilian summer: bleached, gold highlights, warm deep shadows, high contrast
//   cinema     teal and orange film: teal shadows, orange light, crushed blacks, strong contrast
//   pellicola  a faded 70s print: lifted milky blacks, soft colours, red glow round the lights, grain
//   retro      the PS1 look: few colour levels with the console's 4x4 ordered dither, punchy saturation
import * as THREE from 'three';

export const GRADES = ['off', 'estate', 'cinema', 'pellicola', 'retro'];
const DEFAULT = 'off';   // the look the game ships with until a style is chosen
const VIGNETTE = { off: 0, estate: 0.25, cinema: 0.4, pellicola: 0.45, retro: 0 };   // how dark the corners go (CSS)
const K = 4;   // exposures stay well under this (0.8 to 1.5)
const q = new URLSearchParams(location.search).get('grade');
export const URL_GRADE = GRADES.includes(q) ? q : null;
export const GRADE_DEFAULT = DEFAULT;

const GLSL = `
float pdGradeStyle() { return floor( toneMappingExposure / ${K.toFixed(1)} ); }
vec3 pdGrade( vec3 c ) {
	float st = pdGradeStyle();
	if ( st < 0.5 ) return c;   // Nenti: the plain curve (a branch on a uniform: the same way for the whole frame)
	const vec3 W = vec3( 0.299, 0.587, 0.114 );
	vec3 p = sqrt( c );   // display space (gamma 2: close enough for a grade, cheaper than pow)
	float l = dot( p, W );
	float sh = ( 1.0 - l ) * ( 1.0 - l ), hi = l * l, mid = 4.0 * l * ( 1.0 - l );
	if ( st < 1.5 ) {   // estate
		p = min( p * 1.14, vec3( 1.0 ) );
		p = mix( p, p * p * ( 3.0 - 2.0 * p ), 0.55 );
		p = p * 1.04 - 0.04;
		p += vec3( 0.035, 0.008, -0.045 ) * sh + vec3( 0.10, 0.045, -0.09 ) * hi + vec3( 0.045, 0.015, -0.05 ) * mid;
		float g = dot( p, W );
		p = mix( vec3( g ), p, 1.18 - 0.55 * hi );
	} else if ( st < 2.5 ) {   // cinema
		p = min( p * 1.10, vec3( 1.0 ) );
		p = mix( p, p * p * ( 3.0 - 2.0 * p ), 0.75 );
		p = p * 1.07 - 0.07;
		float g = dot( p, W );
		vec3 teal = vec3( -0.11, 0.03, 0.09 ), orange = vec3( 0.13, 0.04, -0.12 );
		p += teal * sh * 1.2 + orange * hi;
		p = mix( vec3( g ), p, 1.25 - 0.25 * hi );
	} else if ( st < 3.5 ) {   // pellicola
		p = min( p * 1.16, vec3( 1.0 ) );
		p = mix( p, p * p * ( 3.0 - 2.0 * p ), 0.3 );
		p = p * 0.88 + 0.08;   // milky blacks, soft whites
		p += vec3( -0.01, 0.02, 0.04 ) * sh + vec3( 0.08, 0.06, -0.06 ) * hi;
		p.r += 0.16 * smoothstep( 0.62, 0.95, l );   // red glow on the brightest light (halation)
		float g = dot( p, W );
		p = mix( vec3( g ), p, 0.82 );
		float n = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5;
		p += n * ( 0.075 - 0.04 * l );   // grain, more in the dark
	} else {   // retro
		p = mix( p, p * p * ( 3.0 - 2.0 * p ), 0.3 );
		float g = dot( p, W );
		p = mix( vec3( g ), p, 1.3 );
		vec2 b = mod( floor( gl_FragCoord.xy ), 4.0 );   // the 4x4 Bayer matrix, as the PS1 dithered its 15-bit colour
		float m = ( b.y < 0.5 ? ( b.x < 0.5 ? 0.0 : b.x < 1.5 ? 8.0 : b.x < 2.5 ? 2.0 : 10.0 ) : b.y < 1.5 ? ( b.x < 0.5 ? 12.0 : b.x < 1.5 ? 4.0 : b.x < 2.5 ? 14.0 : 6.0 ) : b.y < 2.5 ? ( b.x < 0.5 ? 3.0 : b.x < 1.5 ? 11.0 : b.x < 2.5 ? 1.0 : 9.0 ) : ( b.x < 0.5 ? 15.0 : b.x < 1.5 ? 7.0 : b.x < 2.5 ? 13.0 : 5.0 ) );
		p = floor( saturate( p ) * 15.0 + ( m + 0.5 ) / 16.0 ) / 15.0;   // 16 levels a channel: the banding and the dither show, as on a CRT
	}
	p = saturate( p );
	return p * p;
}`;
{
  const C = THREE.ShaderChunk, src = C.tonemapping_pars_fragment, a = 'vec3 ACESFilmicToneMapping( vec3 color ) {', e = 'color *= toneMappingExposure / 0.6;';
  const i = src.indexOf(a), j = src.indexOf(e, i);
  if (i >= 0 && j > i) C.tonemapping_pars_fragment = src.slice(0, i) + GLSL + '\nvec3 ACESFilmicToneMapping0( vec3 color ) {' + src.slice(i + a.length, j)
    + `color *= ( toneMappingExposure - ${K.toFixed(1)} * pdGradeStyle() ) / 0.6;` + src.slice(j + e.length)
    + '\nvec3 ACESFilmicToneMapping( vec3 color ) { return pdGrade( ACESFilmicToneMapping0( color ) ); }';
}

let R = null, cur = DEFAULT, idx = 0, vig = null;
function vignette(a) {
  if (!vig && a > 0 && document.body) { vig = document.createElement('div'); vig.id = 'pd-vignette'; vig.style.cssText = 'position:fixed;inset:0;pointer-events:none;'; document.getElementById('view')?.after(vig); }
  if (vig) vig.style.background = a > 0 ? `radial-gradient(ellipse 75% 70% at 50% 50%, rgba(0,0,0,0) 62%, rgba(8,4,2,${a}) 100%)` : 'none';
}
export function setGrade(name) { cur = URL_GRADE || (GRADES.includes(name) ? name : DEFAULT); idx = GRADES.indexOf(cur); vignette(VIGNETTE[cur]); }
export function gradeRenderer(renderer) {   // main.js, right after it sets the tone mapping
  if (R) return; R = renderer;
  let expo = renderer.toneMappingExposure, drawing = 0;
  Object.defineProperty(renderer, 'toneMappingExposure', { configurable: true, get: () => drawing ? expo + K * idx : expo, set: v => { expo = v; } });
  const render = renderer.render;
  renderer.render = function () { drawing++; try { return render.apply(this, arguments); } finally { drawing--; } };
}
addEventListener('pd-grade', e => setGrade(e.detail));   // the Opzioni row (src/ui.js)
setGrade(DEFAULT);

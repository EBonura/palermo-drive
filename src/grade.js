// The colour grade: one last look over the whole picture (warm Sicilian sun, sun-bleached colours, deep shadows), folded into the tone mapping
// that every material already runs, so it costs a few multiply-adds per pixel and no extra pass, render target or draw call.
// It is three's ACES curve followed by a small curve on its result, written into the shader chunk before anything compiles (imported by main.js
// right after src/shading.js). Chosen in Opzioni (Filtru); ?grade=name overrides it for a session.
// Styles: sole (light), estate (medium), cinema (strong, warm highlights and cool deep shadows), pellicola (faded warm film).
import * as THREE from 'three';

// Each style, in display space (about sRGB): con = S-curve strength, lift = where black sits (negative crushes), shT/hiT = colour added in the shadows/highlights,
// gain = white point (opens the highlights the tone curve squeezes), sat = saturation, bleach = how much saturation the brightest parts lose (sun-bleached walls), warm = a warm push on the mid-tones.
const STYLES = {
  sole:      { con: 0.18, gain: 1.06, lift: -0.010, shT: [-0.004, 0.000, 0.008], hiT: [0.024, 0.010, -0.020], sat: 1.00, bleach: 0.20, warm: 0.010 },
  estate:    { con: 0.30, gain: 1.10, lift: -0.022, shT: [-0.010, 0.002, 0.018], hiT: [0.040, 0.016, -0.034], sat: 0.96, bleach: 0.34, warm: 0.016 },
  cinema:    { con: 0.46, gain: 1.12, lift: -0.036, shT: [-0.026, 0.006, 0.036], hiT: [0.060, 0.022, -0.050], sat: 1.04, bleach: 0.26, warm: 0.012 },
  pellicola: { con: 0.22, gain: 1.04, lift: 0.036,  shT: [0.016, 0.006, -0.004], hiT: [0.036, 0.018, -0.036], sat: 0.86, bleach: 0.40, warm: 0.022 },
};
const DEFAULT = 'off';   // the look the game ships with until a style is chosen

// Switching is instant: every style is compiled in, once, and the shader picks one from a number the renderer already sends to every material.
// renderer.toneMappingExposure (one uniform in every tone-mapped program) carries the style as whole steps of K on top of the exposure, but only while
// three is drawing (the hook below); outside a draw the game reads and writes the plain exposure as before (src/daynight.js, clouds.js, garage-scene.js).
export const GRADES = ['off', 'sole', 'estate', 'cinema', 'pellicola'];
const K = 4;   // exposures stay well under this (0.8 to 1.5)
const q = new URLSearchParams(location.search).get('grade');
export const URL_GRADE = GRADES.includes(q) ? q : null;   // ?grade= wins over the Opzioni choice, for comparing
export const GRADE_DEFAULT = DEFAULT;

const f = n => (+n).toFixed(4), v3 = a => `vec3( ${a.map(f).join(', ')} )`;
const pick = (key, vec) => {   // the value of one parameter for the style in st, as nested choices (style 1 first)
  const val = n => vec ? v3(STYLES[n][key]) : f(STYLES[n][key]), names = GRADES.slice(1);
  return names.slice(0, -1).reduceRight((acc, n, i) => `( st < ${i + 1.5} ? ${val(n)} : ${acc} )`, val(names[names.length - 1]));
};
{
  const C = THREE.ShaderChunk, src = C.tonemapping_pars_fragment, a = 'vec3 ACESFilmicToneMapping( vec3 color ) {', e = 'color *= toneMappingExposure / 0.6;';
  const i = src.indexOf(a), j = src.indexOf(e, i);
  if (i >= 0 && j > i) C.tonemapping_pars_fragment = src.slice(0, i) + `float pdGradeStyle() { return floor( toneMappingExposure / ${f(K)} ); }
vec3 ACESFilmicToneMapping0( vec3 color ) {` + src.slice(i + a.length, j) + `color *= ( toneMappingExposure - ${f(K)} * pdGradeStyle() ) / 0.6;` + src.slice(j + e.length) + `
vec3 ACESFilmicToneMapping( vec3 color ) {
	vec3 c = ACESFilmicToneMapping0( color );
	float st = pdGradeStyle();
	if ( st < 0.5 ) return c;   // Nenti: the plain curve (the branch is on a uniform, the same for the whole frame)
	float gain = ${pick('gain')}, con = ${pick('con')}, lift = ${pick('lift')}, sat = ${pick('sat')}, bleach = ${pick('bleach')}, warm = ${pick('warm')};
	vec3 shT = ${pick('shT', true)}, hiT = ${pick('hiT', true)};
	vec3 p = sqrt( c );   // to display space (gamma 2, close enough for a grade and cheaper than pow)
	float l = dot( p, vec3( 0.299, 0.587, 0.114 ) );
	p = min( p * gain, vec3( 1.0 ) );   // white point
	p = mix( p, p * p * ( 3.0 - 2.0 * p ), con );   // contrast: an S-curve, ends pinned
	p = p * ( 1.0 - lift ) + lift;   // black point
	float sh = ( 1.0 - l ) * ( 1.0 - l ), hi = l * l;
	p += shT * sh + hiT * hi + vec3( warm, warm * 0.35, - warm ) * ( 4.0 * l * ( 1.0 - l ) );   // split toning + warm mid-tones
	float g = dot( p, vec3( 0.299, 0.587, 0.114 ) );
	p = mix( vec3( g ), p, sat - bleach * hi );   // saturation, less of it where the sun bleaches
	p = saturate( p );
	return p * p;
}`;
}

let R = null, cur = DEFAULT, idx = 0;
export function setGrade(name) { cur = URL_GRADE || (GRADES.includes(name) ? name : DEFAULT); idx = GRADES.indexOf(cur); }
export function gradeRenderer(renderer) {   // main.js, right after it sets the tone mapping
  if (R) return; R = renderer;
  let expo = renderer.toneMappingExposure, drawing = 0;
  Object.defineProperty(renderer, 'toneMappingExposure', { configurable: true, get: () => drawing ? expo + K * idx : expo, set: v => { expo = v; } });
  const render = renderer.render;
  renderer.render = function () { drawing++; try { return render.apply(this, arguments); } finally { drawing--; } };
}
addEventListener('pd-grade', e => setGrade(e.detail));   // the Opzioni row (src/ui.js)
setGrade(DEFAULT);

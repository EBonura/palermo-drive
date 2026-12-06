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

// Each style gets a tone mapping mode of its own (three's other curves are never used by the game), so choosing one in Opzioni changes renderer.toneMapping:
// three then relinks every material at its next draw, and a style already seen comes back at once from three's program cache.
export const GRADES = ['off', 'sole', 'estate', 'cinema', 'pellicola'];
const MODE = { off: THREE.ACESFilmicToneMapping, sole: THREE.ReinhardToneMapping, estate: THREE.CineonToneMapping, cinema: THREE.AgXToneMapping, pellicola: THREE.NeutralToneMapping };
const FN = { sole: 'ReinhardToneMapping', estate: 'CineonToneMapping', cinema: 'AgXToneMapping', pellicola: 'NeutralToneMapping' };
const q = new URLSearchParams(location.search).get('grade');
export const URL_GRADE = GRADES.includes(q) ? q : null;   // ?grade= wins over the Opzioni choice, for comparing
export const GRADE_DEFAULT = DEFAULT;

const f = n => (+n).toFixed(4), v3 = a => `vec3( ${a.map(f).join(', ')} )`;
const body = s => `
	vec3 p = sqrt( ACESFilmicToneMapping( color ) );   // to display space (gamma 2, close enough for a grade and cheaper than pow)
	float l = dot( p, vec3( 0.299, 0.587, 0.114 ) );
	p = min( p * ${f(s.gain)}, vec3( 1.0 ) );   // white point
	p = mix( p, p * p * ( 3.0 - 2.0 * p ), ${f(s.con)} );   // contrast: an S-curve, ends pinned
	p = p * ( 1.0 - ${f(s.lift)} ) + ${f(s.lift)};   // black point
	float sh = ( 1.0 - l ) * ( 1.0 - l ), hi = l * l;
	p += ${v3(s.shT)} * sh + ${v3(s.hiT)} * hi + ${v3([s.warm, s.warm * 0.35, -s.warm])} * ( 4.0 * l * ( 1.0 - l ) );   // split toning + warm mid-tones
	float g = dot( p, vec3( 0.299, 0.587, 0.114 ) );
	p = mix( vec3( g ), p, ${f(s.sat)} - ${f(s.bleach)} * hi );   // saturation, less of it where the sun bleaches
	p = saturate( p );
	return p * p;`;
{
  const C = THREE.ShaderChunk; let src = C.tonemapping_pars_fragment, ok = true;
  for (const n in FN) { const a = `vec3 ${FN[n]}( vec3 color ) {`; if (!src.includes(a)) ok = false; src = src.replace(a, `vec3 ${FN[n]}0( vec3 color ) {`); }
  if (ok) C.tonemapping_pars_fragment = src + Object.keys(FN).map(n => `\nvec3 ${FN[n]}( vec3 color ) {${body(STYLES[n])}\n}`).join('\n');
}

let R = null, cur = DEFAULT;
export function setGrade(name) { cur = URL_GRADE || (GRADES.includes(name) ? name : DEFAULT); if (R) R.toneMapping = MODE[cur]; }
export function gradeRenderer(renderer) { R = renderer; setGrade(cur); }   // main.js, right after it sets the tone mapping
addEventListener('pd-grade', e => setGrade(e.detail));   // the Opzioni row (src/ui.js)

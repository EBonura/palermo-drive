import { inNightHours, NIGHT_HOURS } from '../core/night-hours.js';
import { streetNow } from '../online/street-clock.js';
import { worldHour, HOUR_MS, DAY_MS } from '../core/world-hour.js';
// Day/night cycle. Owned by the day/night work.
//
//   const dn = createDayNight({ scene, renderer, sun, sky, hemi, camera, game, SUN_DIR, car, vehicle, world });
//   dn.update(dt)   // every frame, before the camera is placed and the frame rendered
//
// game.time = { hour 0..24, isNight, night 0..1 (0 day, 1 dark), dusk 0..1 (twilight, peaks as the sun touches the horizon),
//               day 1-night, sunUp, speed (game hours per real second) } is rewritten every frame. A 'pd-time' window event
// { hour, isNight, night, dusk } fires every two game minutes (and on a time jump) for modules that want to react.
//
// Drives: sun/moon direction and colour (SUN_DIR is the live light direction, mutated in place), the physical sky (patched so it
// hands over to a pink-lilac twilight gradient, stars and a moon), fog, hemisphere light, exposure, the sky-gradient environment
// map (re-baked only while its colours move), the sea shader, street lamps (halo points + ground pools, no real lights), lit
// windows (a uniform read by the facade shader in buildings.js), the player's headlights and tail lamps, a clock above the street in the map capsule.
// Settings (game.settings.timeStart 'palermo'|'morning'|'afternoon'|'sunset'|'night', timeSpeed 'off'|'slow'|'normal'|'fast') come from the
// Options screen while offline. Online uses the shared street clock. Offline ?time=HH (also 19.5) freezes the clock for screenshots, ?timespeed=MINUTES_PER_DAY lets it run again.
// The weather (src/environment/weather.js, stepped from here with the hour shown) bends the palette after it is blended: weatherPalette below.
import { palermoHour } from './palermo-time.js';
import * as THREE from 'three';
import { uploadCanvasRegion } from '../render/canvas-region.js';
import { D, groundY, proj, freeCanvas } from '../core/core.js';
import { MAT } from '../player/vehicle-art.js';
import { VEH_LAMPS, setVehEnv } from '../vehicles/surface.js';
import { SHADE, envProbe } from '../render/shading.js';
import { CLOUD_SHADOWS, CLOUD_U, CLOUD_GLSL } from './clouds.js';
import { WX } from './weather.js';
import { cassaroSurface, CASSARO } from '../render/cassaro.js';
import { detailWorld, DETAIL_KEY } from '../render/city-surface.js';   // detail textures on the plain materials

// Shared uniforms other modules read (buildings.js facade shader): imported, never copied.
export const NIGHT = { win: { value: 0 } };

const { clamp, lerp } = THREE.MathUtils;
const ss = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }; // GLSL smoothstep(e0, e1, x); e0 > e1 reverses it
const DEG = Math.PI / 180;

export const START_HOURS = { morning: 7, afternoon: 16.5, sunset: 18.5, night: 22.5 };
export const DAY_MINUTES = { off: 0, slow: 48, normal: DAY_MS / 60000, fast: 6 }; // real minutes per game day
const DEFAULT_START = 'palermo', DEFAULT_SPEED = 'normal';

// ------------------------------------------------------------------------------------------------ sun and moon
// Palermo (38.1 N), declination +5 degrees (spring/early autumn): sunrise 6:15, sunset 18:45, 60 degrees at noon.
// 16:30 puts the sun 26 degrees up in the WSW, which is the look the game had before it had a clock.
const LAT = 38.1 * DEG, DEC = 5 * DEG, NOON = 12.5;
function sunVector(hour, out) { // x east, y up, z south
  const H = (hour - NOON) * 15 * DEG;
  const sinAlt = Math.sin(LAT) * Math.sin(DEC) + Math.cos(LAT) * Math.cos(DEC) * Math.cos(H);
  const alt = Math.asin(sinAlt), az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(DEC) * Math.cos(LAT)); // az: from south, towards west
  out.set(-Math.sin(az) * Math.cos(alt), sinAlt, Math.cos(az) * Math.cos(alt));
  return alt;
}

// ------------------------------------------------------------------------------------------------ the palette over the day
// One keyframe per phase; everything between is blended (linear colour space). Hours are local clock time.
//  sun/sunI: direct light.  hemi*: sky/ground ambient.  fog/fogK: haze colour and density multiplier.  expo: tone-map exposure.
//  env*: the gradient baked into the reflection/ambient map.  skyH/skyZ/glow: the twilight sky (horizon, zenith, glow round the sun).
//  amb: multiplier on the sea body colour.  win: share of windows that may be lit.
const C = h => new THREE.Color(h);
const DAYK = {
  sun: '#ffe4bd', sunI: 2.9, hemiS: '#c9cfd4', hemiG: '#9a8566', hemiI: 0.4, fog: '#a9c4da', fogK: 1, expo: 0.85,
  envZ: '#8ea5bd', envH: '#d8d4cb', envB: '#8f7f68', skyH: '#a8cbe6', skyZ: '#3d7fc4', glow: '#ffd9a0', dome: '#000000', amb: '#ffffff', win: 0,
};
const K = (h, o) => { const k = { h, ...DAYK, ...o }; for (const f of ['sun', 'hemiS', 'hemiG', 'fog', 'envZ', 'envH', 'envB', 'skyH', 'skyZ', 'glow', 'dome', 'amb']) k[f] = C(k[f]); return k; };
const NIGHTK = { // Palermo after dark: saturated indigo sky, an orange light dome over the roofs, cool navy shadows, warm brown bounce from the streets
  sun: '#000000', sunI: 0, hemiS: '#26385c', hemiG: '#3a3028', hemiI: 0.62, fog: '#18224a', fogK: 1.25, expo: 1.2,
  envZ: '#16264e', envH: '#5a3a24', envB: '#34281c', skyH: '#1a2c60', skyZ: '#0a1538', glow: '#5a6aa8', dome: '#c8742a', amb: '#0c1530', win: 0.5,
};
const KEYS = [
  K(0, { ...NIGHTK, win: 0.3 }),
  K(3.5, { ...NIGHTK, win: 0.12 }),
  K(4.9, { ...NIGHTK, win: 0.2 }),
  K(5.6, { sun: '#7a6a98', sunI: 0.15, hemiS: '#5a6490', hemiG: '#3a3440', hemiI: 0.5, fog: '#6a6a92', fogK: 1.5, expo: 1.08, envZ: '#34407a', envH: '#8a7e9a', envB: '#2a2630', skyH: '#8878a0', skyZ: '#242f6a', glow: '#c08aa0', amb: '#3a3c58', win: 0.25 }),
  K(6.25, { sun: '#ffb585', sunI: 1.4, hemiS: '#b4a8bc', hemiG: '#7a6660', hemiI: 0.38, fog: '#c0aab6', fogK: 1.45, expo: 0.95, envZ: '#7088b8', envH: '#e6b49c', envB: '#74605e', skyH: '#f4b196', skyZ: '#5f7cbc', glow: '#ff9c6a', amb: '#c9a8a0', win: 0 }),
  K(7.4, { sun: '#ffd4a0', sunI: 2.6, hemiS: '#c2cbd4', hemiG: '#968068', hemiI: 0.4, fog: '#b6c4d6', fogK: 1.15, expo: 0.87, envZ: '#869fbd', envH: '#dccdb8', envB: '#8c7c66', amb: '#e8dcd0' }),
  K(9, {}),
  K(16.5, {}),
  K(17.7, { sun: '#ffbe78', sunI: 2.6, hemiS: '#d4c8c8', hemiG: '#9a7c68', hemiI: 0.42, fog: '#c4bcc4', fogK: 1.2, expo: 0.88, envZ: '#869cc0', envH: '#e4c4aa', envB: '#8a7260', skyH: '#f0b894', skyZ: '#7d9fd0', amb: '#e8d8d0', win: 0 }),
  K(18.7, { sun: '#ff8f55', sunI: 1.5, hemiS: '#b9a5bb', hemiG: '#7c6460', hemiI: 0.38, fog: '#b6a6a9', fogK: 1.5, expo: 0.95, envZ: '#6a6e9e', envH: '#e5a28c', envB: '#6e5a5e', skyH: '#f2998a', skyZ: '#5a68a8', glow: '#ff8a5a', amb: '#c4a0a0', win: 0 }),
  K(19.1, { sun: '#e0607a', sunI: 0.3, hemiS: '#6a74a0', hemiG: '#4a3a38', hemiI: 0.46, fog: '#7a7098', fogK: 1.65, expo: 1.05, envZ: '#26407a', envH: '#946a80', envB: '#3a3036', skyH: '#8a6a98', skyZ: '#22348a', glow: '#e07a70', dome: '#8a4a28', amb: '#5a5070', win: 0.2 }),
  K(19.7, { sun: '#503060', sunI: 0, hemiS: '#34508a', hemiG: '#3c2c24', hemiI: 0.55, fog: '#2e4488', fogK: 1.5, expo: 1.12, envZ: '#1c3278', envH: '#6a4a38', envB: '#2c2220', skyH: '#2f58b0', skyZ: '#0e2a88', glow: '#5a5a98', dome: '#c8742a', amb: '#202c52', win: 0.45 }),
  K(20.7, { sun: '#000000', sunI: 0, hemiS: '#2c4270', hemiG: '#382c24', hemiI: 0.58, fog: '#1e2c5c', fogK: 1.35, expo: 1.16, envZ: '#182c60', envH: '#5e4028', envB: '#30261e', skyH: '#243c78', skyZ: '#0e1e56', glow: '#3a4678', dome: '#c0682a', amb: '#141e3c', win: 0.5 }),
  K(21.4, { ...NIGHTK }),
  K(24, { ...NIGHTK, win: 0.3 }),
];
const MOON = C('#8ea2d0');

const P = { // the blended palette for the current hour (reused every frame)
  sun: new THREE.Color(), hemiS: new THREE.Color(), hemiG: new THREE.Color(), fog: new THREE.Color(), envZ: new THREE.Color(), envH: new THREE.Color(),
  envB: new THREE.Color(), skyH: new THREE.Color(), skyZ: new THREE.Color(), glow: new THREE.Color(), dome: new THREE.Color(), amb: new THREE.Color(),
  sunI: 0, hemiI: 0, fogK: 1, expo: 0.85, win: 0,
};
const COLS = ['sun', 'hemiS', 'hemiG', 'fog', 'envZ', 'envH', 'envB', 'skyH', 'skyZ', 'glow', 'dome', 'amb'], NUMS = ['sunI', 'hemiI', 'fogK', 'expo', 'win'];
function palette(hour) {
  let i = 0; while (i < KEYS.length - 2 && hour >= KEYS[i + 1].h) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = clamp((hour - a.h) / (b.h - a.h), 0, 1), e = t * t * (3 - 2 * t);
  for (const c of COLS) P[c].copy(a[c]).lerp(b[c], e);
  for (const n of NUMS) P[n] = lerp(a[n], b[n], e);
}

// The light of one hour on its own, for tools/vehicle-preview.html: the keyframes above and the sums of update() below, without the weather. Nothing in the game calls it.
export function lightingAt(hour) {
  const sunV = new THREE.Vector3(), dir = new THREE.Vector3(), altD = sunVector(hour, sunV) / DEG;
  palette(hour);
  const moonI = 0.5 * ss(-1, -9, altD) * ss(0.02, 0.14, -sunV.y), wS = P.sunI / 2.9, wM = moonI / 0.5 * 0.75, mM = wM * 0.5, tw = wS + mM + 1e-4;
  dir.copy(sunV).multiplyScalar(wS + 1e-4).addScaledVector(sunV, -wM);
  if (dir.lengthSq() < 1e-8) dir.copy(sunV).negate();
  dir.normalize();
  if (dir.y < 0.07) { const h = Math.hypot(dir.x, dir.z) || 1, k = Math.sqrt(1 - 0.0049) / h; dir.set(dir.x * k, 0.07, dir.z * k); }
  return { dir, sun: new THREE.Color((P.sun.r * wS + MOON.r * mM) / tw, (P.sun.g * wS + MOON.g * mM) / tw, (P.sun.b * wS + MOON.b * mM) / tw), sunI: P.sunI + moonI,
    hemiS: P.hemiS.clone(), hemiG: P.hemiG.clone(), hemiI: P.hemiI, expo: P.expo, envZ: P.envZ.clone(), envH: P.envH.clone(), envB: P.envB.clone(), fog: P.fog.clone(), skyZ: P.skyZ.clone(), skyH: P.skyH.clone(), dome: P.dome.clone(),
    lampOn: ss(3.5, -6.5, altD), headOn: ss(5, -4, altD) };
}

// ------------------------------------------------------------------------------------------------ the sky shader
// day sky targets (style guide section 6): horizon #8ac8f7, zenith #3a7ebf; in the shader's own (pre-tone-mapping) space, calibrated against the rendered pixels
const DAY_SKY_H = '#6cc2fb', DAY_SKY_Z = '#1a58b0';
const SKY_UNIFORMS = `
uniform float uMix; uniform float uTime; uniform float uStars; uniform float uSunVis;
uniform vec3 uDayH; uniform vec3 uDayZ; uniform float uDayG; uniform vec3 uSkyH; uniform vec3 uSkyZ; uniform vec3 uGlow; uniform vec3 uDome; uniform vec3 uSunV; uniform vec3 uMoonV; uniform float uMoon;
uniform vec4 uWx; uniform vec3 uWxH; uniform vec3 uWxZ; uniform vec3 uWxG;   // the weather (x how much of the dome it paints, y a pale sun disc, z mottling, w time), its horizon, zenith and the glow round the sun
float pdHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 pdTwilight(vec3 d) {
  float h = clamp(d.y, 0.0, 1.0);
  vec3 g = mix(uSkyH, uSkyZ, pow(h, 0.42));
  float s = max(dot(d, uSunV), 0.0);
  g += uGlow * (pow(s, 5.0) * 0.32 + pow(s, 34.0) * 0.42) * (1.0 - 0.55 * h);
  float dm = max(uDome.r, max(uDome.g, uDome.b));   // sodium light dome over the city: the horizon turns amber (a mix, so it never goes mauve), weaker on the sea side
  g = mix(g, uDome / max(dm, 0.001) * 0.66, exp(-abs(d.y) * 9.0) * clamp(dm * 1.8, 0.0, 0.9) * (0.6 + 0.4 * clamp(d.z * 0.7 + 0.35, 0.0, 1.0)));
  g += uGlow * 0.18 * exp(-abs(d.y) * 9.0);                                        // the horizon band is the brightest part
  g += vec3(1.0, 0.82, 0.6) * (smoothstep(0.99996, 0.999985, s) * 6.0 + pow(s, 900.0) * 1.2) * uSunVis;  // sun disc (while it is above the sea)
  if (uStars > 0.01 && d.y > 0.0) {
    vec3 q = d * 130.0, id = floor(q), f = fract(q) - 0.5;
    float hh = pdHash(id);
    if (hh > 0.962) {
      vec3 off = vec3(pdHash(id + 1.7), pdHash(id + 3.1), pdHash(id + 5.3)) - 0.5;
      float dist = length(f - off * 0.6);
      float tw = 0.78 + 0.22 * sin(uTime * (1.3 + hh * 3.0) + hh * 60.0);
      float b = (1.0 - smoothstep(0.0, 0.32, dist)) * (0.35 + (hh - 0.962) * 26.0) * tw;
      g += mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.75), pdHash(id + 9.1)) * b * uStars * smoothstep(0.0, 0.18, d.y);
    }
  }
  if (uMoon > 0.01) {
    float m = dot(d, uMoonV);
    vec3 side = normalize(cross(uMoonV, vec3(0.0, 1.0, 0.0)));
    vec3 up2 = cross(side, uMoonV);
    vec2 lc = vec2(dot(d - uMoonV * m, side), dot(d - uMoonV * m, up2)) / 0.024;
    float disc = (1.0 - smoothstep(0.92, 1.0, length(lc))) * step(0.0, m);
    float maria = 0.78 + 0.22 * sin(lc.x * 5.0 + sin(lc.y * 4.0) * 1.6) * sin(lc.y * 3.0 - lc.x * 2.0);
    g += (vec3(1.0, 0.97, 0.88) * 2.4 * maria * disc + vec3(0.55, 0.65, 1.0) * (pow(max(m, 0.0), 70.0) * 0.16 + pow(max(m, 0.0), 700.0) * 0.4)) * uMoon;
  }
  return g;
}
`;
// The weather's dome (src/environment/weather.js): a grey or dusty gradient over whatever the clock painted, mottled like a cloud deck (the Sky's own noise, which it
// defines before main; not on Low), a haze round the sun and, through dust, a pale disc. Behind a uniform branch: nothing of it runs under a clear or cumulus sky.
const SKY_WEATHER = `
float pdNoNoise(vec2 p) { return 0.0; }
vec3 pdWeather(vec3 c, vec3 d) {
  vec3 g = mix(uWxH, uWxZ, pow(clamp(d.y, 0.0, 1.0), 0.5));
  if (uWx.z > 0.001 && d.y > 0.0) {
    vec2 p = d.xz / (d.y + 0.1) * 1.3 + uWx.w * vec2(0.006, 0.0025);   // a deck a few kilometres up, drifting with the clouds' wind
    g *= 1.0 + uWx.z * PD_NOISE(p) * 0.15 * smoothstep(0.0, 0.2, d.y);   // one octave: a second cost as much again (measured) for little to see
  }
  float s = max(dot(d, uSunV), 0.0);
  g += uWxG * (pow(s, 6.0) * 0.45 + pow(s, 64.0) * 0.6);
  c = mix(c, g, uWx.x);
  return c + vec3(1.0, 0.93, 0.8) * smoothstep(0.99982, 0.99992, s) * uWx.y;
}
`;
function patchSky(sky) {
  const u = sky.material.uniforms;
  Object.assign(u, {
    uMix: { value: 0 }, uTime: { value: 0 }, uStars: { value: 0 }, uSunVis: { value: 1 }, uMoon: { value: 0 },
    uDayH: { value: new THREE.Color(DAY_SKY_H) }, uDayZ: { value: new THREE.Color(DAY_SKY_Z) }, uDayG: { value: 0.4 },
    uSkyH: { value: new THREE.Color() }, uSkyZ: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uDome: { value: new THREE.Color() },
    uSunV: { value: new THREE.Vector3(0, 1, 0) }, uMoonV: { value: new THREE.Vector3(0, -1, 0) },
    uWx: { value: new THREE.Vector4() }, uWxH: { value: new THREE.Color() }, uWxZ: { value: new THREE.Color() }, uWxG: { value: new THREE.Color() },
  });
  // The physical sky is far brighter than the city under our exposure and ACES clips it to white: scale its output down (0.42) so the
  // zenith reads the saturated blue of a clear Palermo day. r183 dropped Sky's legacy gamma (retColor = pow(texColor, ...)); put it back.
  const m = /gl_FragColor = vec4\( ([^;]*?), 1\.0 \);/.exec(sky.material.fragmentShader);
  if (!m || !sky.material.fragmentShader.includes('void main() {')) { console.warn('[daynight] sky shader not recognised, leaving the day sky alone'); return; }
  const expr = m[1], day = expr.includes('0.42') ? expr : (expr.includes('texColor') && !expr.includes('pow') ? 'pow( texColor, vec3( 1.0 / 2.4 ) )' : expr) + ' * 0.42';
  const fs0 = sky.material.fragmentShader, wx = SKY_WEATHER.replace(/PD_NOISE/g, fs0.includes('float noise( vec2 p )') ? 'noise' : 'pdNoNoise');   // (no noise in the Sky: a plain gradient)
  // Once twilight owns the full dome, skip the physical day scattering.
  // Weather and output transforms still apply to both paths.
  const main = `void main() {
    vec3 dirN = normalize( vWorldPosition - cameraPosition );
    vec3 skyCol;
    if ( uMix >= 1.0 ) {
      skyCol = pdTwilight( dirN );
    } else {`;
  sky.material.fragmentShader = SKY_UNIFORMS + fs0.replace('void main() {', wx + main).replace(m[0],
    `vec3 dayCol = ${day};
     { // x2: the physical sky reads pale grey-white (zenith 199, 207, 216 at 30 degrees up); the style guide wants a saturated clean blue, zenith #3a7ebf to horizon #8ac8f7. Blend towards that
       // gradient, less in the glow round the sun (the physical sky keeps the sun's halo), and more the higher the camera is (uDayG), so street level changes little
       vec3 dg = mix( uDayH, uDayZ, pow( clamp( dirN.y, 0.0, 1.0 ), 0.45 ) );
       float sc = max( dot( dirN, uSunV ), 0.0 );
       dayCol = mix( dayCol, dg, uDayG * ( 1.0 - 0.85 * pow( sc, 10.0 ) ) );
     }
     skyCol = uMix > 0.001 ? mix( dayCol, pdTwilight( dirN ), uMix ) : dayCol;
     }
     if ( uWx.x > 0.001 ) skyCol = pdWeather( skyCol, dirN );
     gl_FragColor = vec4( skyCol, 1.0 );`);
  sky.material.needsUpdate = true;
}

// ------------------------------------------------------------------------------------------------ small textures
function radial(stops, size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [t, col] of stops) gr.addColorStop(t, col);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function beamTex() { // bright at the bottom (near the lamp), fading with distance and sideways
  const w = 64, h = 128, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x / (w - 1) - 0.5) * 2, v = 1 - y / (h - 1); // v: 0 at the lamp, 1 at the far end
    const spread = 0.28 + 0.72 * v, lat = Math.exp(-(u * u) / (spread * spread) * 2.2), a = lat * Math.pow(1 - v, 0.95) * ss(0, 0.04, v);
    const i = (y * w + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.round(255 * a);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const HALO_VERT = `
attribute float aSize; attribute vec3 aCol; uniform float uScale; uniform float uAmt; varying vec3 vC; varying float vA;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float dist = max(length(mvPosition.xyz), 0.5);
  float px = aSize * uScale / dist;
  mvPosition.xyz *= 1.0 - 0.45 / dist;                    // pulled 0.45 m towards the eye so the lamp housing does not swallow its own glow
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = clamp(px, 2.5, 110.0);
  vA = uAmt * min(1.0, px / 2.5 + 0.25);
  vC = aCol;
  #include <fog_vertex>
}`;
const HALO_FRAG = `
varying vec3 vC; varying float vA;
#include <fog_pars_fragment>
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = (exp(-r * r * 16.0) + exp(-r * r * 3.8) * 0.42) * (1.0 - smoothstep(0.78, 1.0, r));
  gl_FragColor = vec4(vC * a * vA, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #ifdef USE_FOG
  gl_FragColor.rgb *= exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );   // additive light fades with the haze (mixing to the fog colour would paint a square)
  #endif
}`;

// ------------------------------------------------------------------------------------------------ createDayNight
export function createDayNight({ scene, renderer, sun, sky, hemi, camera, game, SUN_DIR, car, vehicle, world, weather }) {
  const params = new URLSearchParams(location.search);
  const st = game.settings;
  patchSky(sky);
  const U = sky.material.uniforms;

  // ------------------------------------------------------------------------------------------ warm night wash on every standard material
  // Palermo's streets glow orange and the landmarks are floodlit from below. Instead of lights, every MeshStandardMaterial in the scene
  // gets a few shader lines (chained onto its own onBeforeCompile): at night the walls take a warm glow that fades with height above
  // street level, the floodlit landmarks a stronger one, and up-facing ground turns glossy so it reflects the orange horizon of the env map.
  // One shared uniform block, no extra passes, a single branch that is skipped by day.
  // Most materials reach the scene later (streamed tiles, props, landmarks, bridges, trams), so besides the ones here now, a material is
  // patched the first time it is drawn in this scene: MeshStandardMaterial.prototype.onBeforeRender runs just before three.js picks the
  // program, so a new material compiles once, already washed (no extra compile, no scene walk). Vehicle models (root userData.honestLight,
  // src/player/vehicle-models.js: the player's lapa, rivals, remote players) stay honestly lit.
  const NK = { value: new THREE.Vector4(0, 0.3, 0, 1) }; // x night amount (lamps on), y street bounce, z street level (m), w paving gloss
  const WET = { value: 0 };   // how wet the ground is (src/environment/weather.js)
  const FLOOD = [ // [lat, lon, radius m, strength]
    [38.115684, 13.361460, 60, 0.8], [38.1199, 13.3573, 90, 1.0], [38.1146, 13.3558, 90, 1.0], [38.1112, 13.3540, 95, 0.9],
    [38.1151, 13.3622, 55, 0.85], [38.12865, 13.35672, 85, 0.9], [38.11052, 13.35243, 55, 0.9],
  ].map(([la, lo, r, k]) => { const [x, z] = proj(la, lo); return new THREE.Vector4(x, z, r, k); });
  // The discs never move, so they are constants in the shader text rather than a uniform array: a uniform array is flattened and uploaded again on every
  // draw that changes material (three.js does not compare arrays), on every washed material, by day too. Math.fround: the same float32 values the upload gave.
  // The box round all of them (x0, z0, x1, z1): outside it, and on whatever is not a wall, the flood term is exactly 0, so the loop below is skipped there.
  const g9 = v => { const t = String(Math.fround(v)); return /[.e]/.test(t) ? t : t + '.0'; };
  const v4 = a => `vec4(${a.map(g9).join(', ')})`;
  const FLOOD_GLSL = 'const vec4 uFlood[7] = vec4[7](' + FLOOD.map(f => v4([f.x, f.y, f.z, f.w])).concat(Array.from({ length: 7 - FLOOD.length }, () => v4([0, 0, 1, 0]))).join(', ') + ');\n'
    + 'const vec4 uFloodBox = ' + v4([Math.min(...FLOOD.map(f => f.x - f.z)), Math.min(...FLOOD.map(f => f.y - f.z)), Math.max(...FLOOD.map(f => f.x + f.z)), Math.max(...FLOOD.map(f => f.y + f.z))]) + ';\n';
  NK.value.z = groundY(0, 0);
  const LT = { value: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) }, LB = { value: new THREE.Vector4(0, 0, 1, 1) }; // lamp/street light field (built the first time it gets dark)
  LT.value.needsUpdate = true;
  const LW0 = LT.value, LW = { value: LW0 }, LWK = { value: new THREE.Vector4(0, 0, 0, 1) };   // beyond the centro, the same field round the camera (below, 'the light field round the camera'): xy its centre (x, z), z texture repeats a metre, w half its side (m)
  const WASH_DECL = 'uniform vec4 uNightK;\nuniform float uWet;\n' + FLOOD_GLSL + 'uniform sampler2D uLampTex;\nuniform vec4 uLampBox;\nuniform sampler2D uLampWin;\nuniform vec4 uLampWinK;\n';
  const WASH_ROUGH = `
    #ifndef FLAT_SHADED
    if (uNightK.x > 0.002) { vec3 gn = normalize(vNormal) * mat3(viewMatrix); float gsat = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));   // grass and earth (the saturated colours) stay matte: a lawn does not mirror a lamp
      roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.4), uNightK.x * uNightK.w * smoothstep(0.85, 0.97, gn.y) * (1.0 - smoothstep(0.05, 0.14, gsat))); }
    if (uWet > 0.002) {   // rain (src/environment/weather.js): wet stone and asphalt go darker and glossy, so they mirror the grey sky; grass and earth (the saturated colours) only darker, walls a little
      vec3 gw = normalize(vNormal) * mat3(viewMatrix); float up = smoothstep(0.55, 0.9, gw.y);
      float grey = 1.0 - smoothstep(0.06, 0.2, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)));
      diffuseColor.rgb *= 1.0 - uWet * (0.1 + 0.3 * up); roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.3 + 0.06, uWet * up * grey * (1.0 - smoothstep(120.0, 400.0, length(vViewPosition))));   // (near only: far off, grazing, the whole hillside would mirror the bright horizon)
    }
    #endif`;
  const WASH_EMIT = `
    #ifdef PD_WET_ROAD
    // A broken sheen at shallow angles, fading beyond the next block.
    // The horizon colour and street lamp field are already available.
    float sheen = 0.0;
    if (uWet > 0.002) {
      float dist = length(vViewPosition);
      float grazing = 1.0 - abs(dot(normal, vViewPosition)) / max(dist, 0.01);
      sheen = pdFilm * uWet * (1.0 - smoothstep(24., 86., dist)) * grazing * grazing;
      #ifdef USE_FOG
        totalEmissiveRadiance += fogColor * (0.22 * sheen);
      #endif
    }
    #endif
    if (uNightK.x > 0.002) {
      vec3 wpos = cameraPosition - vViewPosition * mat3(viewMatrix);
      vec3 wn = normalize(normal * mat3(viewMatrix));
      float hb = max(wpos.y - uNightK.z, 0.0);
      float wall = (1.0 - abs(wn.y)) * smoothstep(0.35, 1.8, hb);   // not on curbs and kerb faces
      vec2 cu = (wpos.xz - uLampBox.xy) * uLampBox.zw, wd = abs(wpos.xz - uLampWinK.xy);
      vec3 lf;   // r: street lamps, g: along the streets. One lookup a pixel, in the field it lies in (neither texture has mipmaps, so a lookup inside a branch reads the same texels)
      if (any(lessThan(cu, vec2(0.0))) || any(greaterThan(cu, vec2(1.0)))) lf = texture2D(uLampWin, wpos.xz * uLampWinK.z).rgb * (1.0 - smoothstep(uLampWinK.w * 0.88, uLampWinK.w, max(wd.x, wd.y)));   // beyond the centro field: the one round the car, faded out at its edge
      else lf = texture2D(uLampTex, cu).rgb;
      float near = clamp(lf.r * 1.4 + lf.g * 0.9, 0.0, 1.4);
      #ifdef PD_WET_ROAD
        totalEmissiveRadiance += vec3(0.46, 0.24, 0.085) * (sheen * uNightK.x * lf.r * lf.r);
      #endif
      float fl = 0.0;
      if (wall > 0.0 && wpos.x > uFloodBox.x && wpos.z > uFloodBox.y && wpos.x < uFloodBox.z && wpos.z < uFloodBox.w)   // (fl only counts on walls, and is 0 beyond every disc)
        for (int i = 0; i < 7; i++) { vec4 f = uFlood[i]; vec2 fd = wpos.xz - f.xy; float d2 = dot(fd, fd); if (d2 < f.z * f.z) fl += f.w * (1.0 - smoothstep(f.z * 0.35, f.z, sqrt(d2))); }
      float gnd = smoothstep(0.7, 0.92, wn.y) * exp(-hb / 2.5) * near;                 // streets and piazzas: amber-brown under and between the lamps
      float wl = uNightK.y * wall * exp(-hb / 9.0) * (0.3 + near);                   // lamp-lit street: sodium orange
      float wf = fl * (0.35 + 0.65 * exp(-hb / 24.0)) * wall;                       // floodlit landmarks: warmer cream-gold, like the stone in the night photos
      totalEmissiveRadiance += (diffuseColor.rgb * 0.7 + 0.03) * uNightK.x * (vec3(1.0, 0.5, 0.15) * (wl + gnd * 0.8) + vec3(1.0, 0.66, 0.34) * wf);
    }`;
  // The clouds' shadows (src/environment/clouds.js) on the same materials: the sun's direct light times the share the clouds let through, next to its shadow map
  // lookup, so what already stands in a building's shade is not darkened twice, and only the sun: the sky light and the lamps stay as they are.
  // Vehicles (left out of the wash) get this part too, or a lapa would stay sunlit in a street gone grey. With ?clouds=off it is not compiled in.
  // The lookup is only made where the sun reaches the pixel at all: not on a surface that faces away from it (lightOn, src/render/shading.js) and not in the full
  // shade of a building (the shadow map's answer, taken first; the two factors still multiply in the old order, cloud then shadow). The cloud texture has
  // no mipmaps, so a lookup inside a branch reads the same texel. A light loop this does not recognise (?shade=off, another three.js) keeps the plain form.
  const CLOUD_AT = 'cloudSun( cameraPosition - vViewPosition * mat3( viewMatrix ) )';
  const CLOUD_LIGHTS = () => {
    const c = THREE.ShaderChunk.lights_fragment_begin, on = c.includes('lightOn = LIGHT_ON;') ? 'lightOn && uCloudL.z > 0.0' : 'uCloudL.z > 0.0';
    const gated = c.replace(/directLight\.color \*= (\( [^;\n]*? \) \? getShadow\( directionalShadowMap\[ i \][^;\n]*? : 1\.0);(\s*)#endif/,
      `{ float sunSh = $1;\n\t\tif ( ${on} && sunSh > 0.0 ) directLight.color *= ${CLOUD_AT};\n\t\tdirectLight.color *= sunSh; }$2#else\n\t\tif ( ${on} ) directLight.color *= ${CLOUD_AT};\n\t\t#endif`);
    if (gated !== c) return gated;
    return 'float cloudK = 1.0;\nif (uCloudL.z > 0.0) cloudK = ' + CLOUD_AT + ';\n' + c.replace('getDirectionalLightInfo( directionalLight, directLight );', '$&\n\t\tdirectLight.color *= cloudK;');
  };
  const seenMats = new WeakSet();   // weak: streamed tiles drop their materials
  const matsOf = o => Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
  const honest = o => { for (; o; o = o.parent) if (o.userData.honestLight) return true; return false; };
  const DEFAULT_KEY = THREE.Material.prototype.customProgramCacheKey;
  function wash(m, night = true) {   // night false: only the clouds' shadows (vehicles)
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey;
    if (prev.dnwash) return;   // a module copied a washed callback onto another material
    if (!night && !CLOUD_SHADOWS) return;
    const own = key !== DEFAULT_KEY;   // the default key is onBeforeCompile's source, which after this would be the same for every material
    const plain = night && !m.map && !Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') && !m.transparent && !m.userData.noDetail;   // a flat colour: it takes a detail texture (src/render/detail-tex.js)
    m.onBeforeCompile = function (sh, r) {
      prev.call(this, sh, r);
      if (plain) detailWorld(sh, m.userData.detailLayer);
      if (!sh.fragmentShader.includes('#include <common>')) return;   // a callback that rewrote the shader's head: leave it alone
      let f = sh.fragmentShader;
      if (night) {
        sh.uniforms.uNightK = NK; sh.uniforms.uWet = WET; sh.uniforms.uLampTex = LT; sh.uniforms.uLampBox = LB; sh.uniforms.uLampWin = LW; sh.uniforms.uLampWinK = LWK;
        f = f.replace('#include <common>', '#include <common>\n' + WASH_DECL)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + WASH_ROUGH)
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + WASH_EMIT);
      }
      if (CLOUD_SHADOWS && f.includes('#include <lights_fragment_begin>')) {
        Object.assign(sh.uniforms, CLOUD_U);
        f = f.replace('#include <common>', '#include <common>\n' + CLOUD_GLSL).replace('#include <lights_fragment_begin>', CLOUD_LIGHTS());
      }
      sh.fragmentShader = f;
      if (night) cassaroSurface(sh, m.userData.cassaro);
    };
    m.onBeforeCompile.dnwash = true;
    m.customProgramCacheKey = function () { return (own ? key.call(this) : prev.toString()) + (CASSARO && m.userData.cassaro ? '|cassaro-' + m.userData.cassaro : '') + (night ? '|dnwash' : '|dncloud') + (plain ? DETAIL_KEY + (m.userData.detailLayer ?? '') : ''); };
  }
  scene.traverse(o => { if (o.userData.honestLight) o.traverse(q => { for (const m of matsOf(q)) if (!seenMats.has(m)) { seenMats.add(m); if (m.isMeshStandardMaterial) wash(m, false); } }); });
  scene.traverse(o => { for (const m of matsOf(o)) if (m.isMeshStandardMaterial && !seenMats.has(m)) { seenMats.add(m); wash(m); } });
  const SMP = THREE.MeshStandardMaterial.prototype, baseBeforeRender = SMP.onBeforeRender;   // MeshPhysicalMaterial inherits it
  let litMat = null;   // a standard material drawn in this scene: the way to three's light uniforms (the real lights, below)
  SMP.onBeforeRender = function (r, sc, cam, geo, obj, grp) {
    if (sc === scene) {
      litMat = this;
      if (!seenMats.has(this)) {
        seenMats.add(this);
        const h = honest(obj);
        if (!h || CLOUD_SHADOWS) { wash(this, !h); this.needsUpdate = true; }   // free before the first compile; a material compiled elsewhere first recompiles once
      }
      this.onBeforeRender = baseBeforeRender;   // decided once: its later draws skip this hook (Material.copy does not carry it, so a clone still comes here)
    }
    baseBeforeRender.call(this, r, sc, cam, geo, obj, grp);
  };

  // For src/render/warm.js, which links a program before its first draw: what the hook above does to a material at its first draw (the night glow and the clouds' shadows are chained on), done first, so the program linked ahead is the one the draw uses.
  function prewash(o) { const h = honest(o); for (const m of matsOf(o)) if (m.isMeshStandardMaterial && !seenMats.has(m)) { seenMats.add(m); if (!h || CLOUD_SHADOWS) wash(m, !h); } }

  // ---- the clock
  const qTime = params.get('time'), qSpeed = params.get('timespeed');
  const forced = qTime !== null && qTime !== '' && Number.isFinite(+qTime);
  const startKey = Number.isFinite(START_HOURS[st.timeStart]) ? st.timeStart : DEFAULT_START;
  st.timeStart = startKey; if (!(st.timeSpeed in DAY_MINUTES)) st.timeSpeed = DEFAULT_SPEED;
  let hour = forced ? ((+qTime % 24) + 24) % 24 : START_HOURS[startKey] ?? palermoHour();
  let awaitingEntry = game.state !== 'play';
  let vis = hour; // the hour the lighting shows: eases to `hour` after a jump so the sky sweeps instead of popping
  let jump = null; // { from, delta, t }
  let seenStart = st.timeStart;
  const minutesPerDay = () => (forced && qSpeed === null ? 0 : qSpeed !== null && Number.isFinite(+qSpeed) ? +qSpeed : DAY_MINUTES[st.timeSpeed] ?? DAY_MINUTES[DEFAULT_SPEED]);
  const time = game.time = Object.assign(game.time || {}, { hour, isNight: false, night: 0, dusk: 0, day: 1, sunUp: true, speed: 0 }); // keep the object main.js created: modules may hold it already

  function jumpTo(h) {
    if (game.onlineClock?.()) return;
    hour = ((h % 24) + 24) % 24;
    let d = hour - vis; d = ((d + 36) % 24) - 12; // shortest way round
    jump = { from: vis, delta: d, t: 0 };
    lastEvent = -1;
  }

  addEventListener('pd-time-hour', e => { if (!forced && !game.onlineClock?.() && Number.isFinite(+e.detail)) { awaitingEntry = false; jumpTo(+e.detail); } }); // the Options time slider (src/ui/ui.js)
  addEventListener('pd-time-set', () => { if (!forced && START_HOURS[st.timeStart] !== undefined) { seenStart = st.timeStart; jumpTo(START_HOURS[st.timeStart]); } });

  // ---- the weather (src/environment/weather.js): WX is this frame's mix of states. Its colours are daylight colours: each is scaled to the brightness the hour gives
  // the palette colour it goes into (against that colour at noon), and fades out as it gets dark, so dawn and dusk keep their light and the night stays as tuned.
  const DAYC = K(12, {}), DAY_H = new THREE.Color(DAY_SKY_H), DAY_Z = new THREE.Color(DAY_SKY_Z), _w = new THREE.Color(), refH = new THREE.Color(), refZ = new THREE.Color();
  const LUM = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const wxMix = (col, ref, m, target) => { if (m > 0.001) col.lerp(_w.copy(target).multiplyScalar(LUM(col) / Math.max(1e-4, LUM(ref))), m); };
  function weatherPalette(night) {
    const W = WX, day = 1 - night, nm = 1 - 0.9 * night;
    WET.value = W.wet;
    if (W.sunK === 1 && W.hemiM === 0 && W.fogM === 0 && W.fogK === 1 && W.sunM === 0 && W.dark === 0) return;   // cumulus, as the palette was made for
    P.sunI *= W.sunK;
    if (W.sunDesat > 0) { const l = LUM(P.sun); P.sun.lerp(_w.setRGB(l, l, l), W.sunDesat); }   // through cloud the sun is whiter
    if (W.sunM > 0) { const l = LUM(P.sun); P.sun.lerp(_w.copy(W.sun).multiplyScalar(l / LUM(W.sun)), W.sunM); }   // through dust, more orange
    P.hemiI *= lerp(1, W.hemiK, day) * (1 - W.dark * night);   // under cloud the sky gives more of the light; an overcast night is a little darker
    wxMix(P.hemiS, DAYC.hemiS, W.hemiM * nm, W.hemi);
    wxMix(P.fog, DAYC.fog, W.fogM * nm, W.fog);
    P.fogK *= lerp(1, W.fogK, 1 - 0.6 * night);
    P.expo *= lerp(1, W.expoK, day);
    wxMix(P.envZ, DAYC.envZ, W.hemiM * 0.8 * nm, W.hemi); wxMix(P.envH, DAYC.envH, W.fogM * 0.6 * nm, W.fog);   // the reflections and the ambient follow the sky
  }
  function weatherSky(mixG, night, altD) {
    const W = WX, x = U.uWx.value, t = Math.max(mixG, night);
    U.showSunDisc.value = 1 - W.hide; U.uSunVis.value *= 1 - W.hide;   // behind cloud or dust the sun's own disc goes (the scirocco draws a pale one)
    x.set(W.skyM * (1 - 0.85 * night), W.disc * ss(-1.5, 2, altD), W.deck, realNow % 100000);
    if (x.x <= 0.001) return;
    refH.copy(DAY_H).lerp(P.skyH, t); refZ.copy(DAY_Z).lerp(P.skyZ, t);   // the sky the clock paints now: the weather's takes its brightness, and at dusk a little of its colour
    U.uWxH.value.copy(W.skyH).multiplyScalar(LUM(refH) / LUM(DAY_H)).lerp(refH, 0.3 * mixG);
    U.uWxZ.value.copy(W.skyZ).multiplyScalar(LUM(refZ) / LUM(DAY_Z)).lerp(refZ, 0.3 * mixG);
    U.uWxG.value.copy(W.glow).multiplyScalar(ss(-3, 8, altD));
  }

  // ---- the sun's light
  const sunV = new THREE.Vector3(), moonV = new THREE.Vector3(), seaDir = new THREE.Vector3(), _c = new THREE.Color();
  const lightDir = SUN_DIR || new THREE.Vector3();

  // ---- environment map: a gradient sphere baked to a PMREM, re-baked only while its colours move
  const envGeo = new THREE.SphereGeometry(100, 32, 16), envCol = new Float32Array(envGeo.attributes.position.count * 3);
  envGeo.setAttribute('color', new THREE.BufferAttribute(envCol, 3));
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(envGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null, lastBake = -1e9;
  const envProbeLight = SHADE ? new THREE.LightProbe() : null;   // not a light of its own: the numbers for the shaders, src/render/shading.js
  if (envProbeLight) scene.add(envProbeLight);
  const vehEnvIn = { skyZ: P.skyZ, skyH: P.skyH, envZ: P.envZ, envH: P.envH, envB: P.envB, dome: P.dome, dir: null, col: null, sunI: 0, lamps: 0 };
  const baked = { Z: new THREE.Color(-1, 0, 0), H: new THREE.Color(), B: new THREE.Color() };
  renderer.domElement.addEventListener('webglcontextrestored', () => { baked.Z.r = -1; lastBake = -1e9; });   // a lost GL context takes the bake with it (phones can do this in the background), and the colours alone would not ask for a new one
  function bakeEnv(now) {
    const pos = envGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 100;
      // Kept less saturated than the visible sky: shaded walls in Palermo read cool grey-brown, not blue.
      if (y >= 0) _c.copy(P.envH).lerp(P.envZ, Math.pow(y, 0.55)); else _c.copy(P.envH).lerp(P.envB, Math.min(1, -y * 4));
      envCol[i * 3] = _c.r; envCol[i * 3 + 1] = _c.g; envCol[i * 3 + 2] = _c.b;
    }
    envGeo.attributes.color.needsUpdate = true;
    const prev = envRT;
    envRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    if (prev) prev.dispose();
    baked.Z.copy(P.envZ); baked.H.copy(P.envH); baked.B.copy(P.envB); lastBake = now;
    if (envProbeLight) envProbe(envProbeLight, P.envH, P.envZ, P.envB);
  }
  const colDiff = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b);

  // ---- the sea shader's uniforms (found by name, src/environment/sea.js keeps them)
  let seaU = null, seaTries = 0;
  const DAY_SEA_H = C('#a8cbe6'), DAY_SEA_Z = C('#3d7fc4'), _seaSun = new THREE.Color();

  // ---- the clock: a small chip on the lower rim of the round minimap (#pd-mapw, src/ui.css), half over the map and half under the capsule, with the sun or moon dot
  let clockEl = null, clockShown = '';
  try {
    const info = document.getElementById('pd-mapw');
    if (info) {
      const css = document.createElement('style');
      css.textContent = '#pd-clock{position:absolute;left:50%;bottom:-9px;transform:translateX(-50%);display:flex;align-items:center;padding:3px 9px 3px 8px;border-radius:999px;background:rgba(13,7,10,.92);box-shadow:0 1px 6px rgba(0,0,0,.35);font:600 11px/1.1 var(--pd-cond,"Barlow Condensed",system-ui,sans-serif);letter-spacing:.08em;color:rgba(255,255,255,.85);white-space:nowrap;font-variant-numeric:tabular-nums;pointer-events:none}' +
        '#pd-clock i{display:inline-block;width:6px;height:6px;border-radius:50%;margin-right:5px;background:#ffd36a;box-shadow:0 0 5px #ffd36a}#pd-clock i.n{background:#c8d4ff;box-shadow:inset -1.5px -1px 0 #5a6aa0,0 0 5px #aab8ff}';
      document.head.appendChild(css);
      clockEl = document.createElement('div'); clockEl.id = 'pd-clock'; info.append(clockEl);
    }
  } catch (e) { /* no HUD: fine */ }
  function showClock() {
    if (!clockEl) return;
    const m = Math.floor(vis * 60) % 1440, s = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + (time.sunUp ? 'd' : 'n');
    if (s === clockShown) return;
    clockShown = s;
    clockEl.innerHTML = `<i class="${time.sunUp ? '' : 'n'}"></i>${s.slice(0, 5)}`;
  }

  // ------------------------------------------------------------------------------------------ street lamps
  // Bulb positions are read from the instanced lamp meshes (src/props/props.js tags them userData.kind) the first time it gets dark.
  // Glow = one Points object (halos, also seen from far away as city lights); light on the ground = one additive InstancedMesh of
  // flat quads. No real lights for them. Local bulb offsets mirror the models in props.js.
  const LAMP_KINDS = {
    lamp_pole: { bulbs: [[-1.45, 8.74, 0], [1.45, 8.74, 0]], pools: [[-1.45, 0, 0], [1.45, 0, 0]], size: 3.6, r: 10, col: '#ff9628', k: 0.95 },
    lamp_wall: { bulbs: [[0, 4.15, 0.74]], pools: [[0, 0, 1.9]], size: 2.25, r: 7.35, col: '#ffa23e', k: 0.85 },
    candelabra: { bulbs: [[0, 4.35, 0], ...[0, 1, 2, 3].map(i => [Math.cos(i * Math.PI / 2 + 0.78) * 0.4, 4.15, Math.sin(i * Math.PI / 2 + 0.78) * 0.4])], pools: [[0, 0, 0]], size: 1.5, r: 7.45, col: '#ffb050', k: 0.75 },
    lamp_wire: { size: 2.8, r: 8.5, col: '#ffa23e', k: 0.9 },   // a lamp hung on a wire over the middle of the street (src/props/props.js: the wire mesh's userData.lampPts, x, ground y, z, lens height)
  };
  const DRIVE = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'pedestrian']);   // the streets the light field glows along
  let lamps = null; // { halo: Points, haloMat, pools: InstancedMesh, poolMat, pos: Float32Array of bulb xyz }
  // props.js builds lamps per tile as tiles stream in and out and says so with 'pd-lamps-changed': the glows are rebuilt from the scene (at most every 1.5 s)
  let lampsStale = false, lampsAt = -9, field = null;   // field: the light field below, its texture and the lamp pools painted on it
  addEventListener('pd-lamps-changed', () => { lampsStale = true; });
  // The two lamp materials and the pool quad are made once, kept across rebuilds and compiled while the game loads (the end of createDayNight).
  const haloMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uScale: { value: 600 }, uAmt: { value: 0 } }]),
    vertexShader: HALO_VERT, fragmentShader: HALO_FRAG, fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const poolMat = new THREE.MeshBasicMaterial({
    map: radial([[0, 'rgba(255,255,255,0.95)'], [0.25, 'rgba(255,255,255,0.55)'], [0.6, 'rgba(255,255,255,0.14)'], [1, 'rgba(255,255,255,0)']], 128),
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
  const poolGeo = new THREE.PlaneGeometry(2, 2); poolGeo.rotateX(-Math.PI / 2);
  // Source order determines the per-lamp colour variation. Reuse only
  // the unchanged prefix, then rebuild the suffix in scene order.
  const previous = [], bulbs = [], bulbCol = [], bulbSize = [], poolM = [], poolC = [], poolTilt = [];
  const mLamp = new THREE.Matrix4(), lampBox = new THREE.Box3();
  function truncateLamps(n, np) {
    bulbs.length = bulbCol.length = n * 3; bulbSize.length = n;
    poolM.length = np * 4; poolC.length = np * 3; poolTilt.length = np * 2;
  }
  function buildLamps() {
    const m = mLamp, p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3(), col = new THREE.Color();
    let hashK = 0, source = 0, same = true, fixed = 0, fixedPools = 0;
    scene.traverse(o => {
      const lp = o.userData.lampPts;
      const kind = lp ? LAMP_KINDS.lamp_wire : o.isInstancedMesh && LAMP_KINDS[o.userData.kind];
      if (!kind) return;
      // Wire points are immutable tile data. Instanced poles can move.
      const count = lp ? lp.length / 4 : o.count, version = lp ? 0 : o.instanceMatrix.version;
      const record = previous[source] ||= {};
      source++;
      if (same && record.id === o.id && record.lp === lp && record.kind === kind &&
          record.count === count && record.version === version) {
        hashK += count;
        fixed += lp ? count : count * kind.bulbs.length;
        fixedPools += lp ? count : count * kind.pools.length;
        return;
      }
      if (same) {
        same = false;
        truncateLamps(fixed, fixedPools);
      }
      record.id = o.id; record.lp = lp; record.kind = kind; record.count = count; record.version = version;
      const base = col.set(kind.col);
      if (lp) {   // the lamps on wires: one bulb each, its pool right under it
        for (let i = 0; i < lp.length; i += 4) {
          const wob = 0.8 + 0.2 * Math.abs(Math.sin((lp[i] * 12.9898 + lp[i + 2] * 78.233) * 43758.5453 + (hashK++)));
          bulbs.push(lp[i], lp[i + 1] + lp[i + 3], lp[i + 2]); bulbCol.push(base.r * wob, base.g * wob, base.b * wob); bulbSize.push(kind.size * (0.9 + 0.2 * wob));
          poolTilt.push(0, 0);
          poolM.push(lp[i], lp[i + 1] + 0.07, lp[i + 2], kind.r * (0.9 + 0.2 * wob)); poolC.push(base.r * kind.k * wob, base.g * kind.k * wob, base.b * kind.k * wob);
        }
        return;
      }
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m); m.decompose(p, q, s);
        const wob = 0.8 + 0.2 * Math.abs(Math.sin((p.x * 12.9898 + p.z * 78.233) * 43758.5453 + (hashK++)));   // each lamp a little different
        for (const b of kind.bulbs) {
          v.set(b[0] * s.x, b[1] * s.y, b[2] * s.z).applyQuaternion(q).add(p);
          bulbs.push(v.x, v.y, v.z); bulbCol.push(base.r * wob, base.g * wob, base.b * wob); bulbSize.push(kind.size * (0.9 + 0.2 * wob));
        }
        // Roadside poles have their local Z along the road. Fit both pools
        // to that grade, otherwise a horizontal quad cuts a bright straight
        // line across a hill. Probe once per changed pole, not per frame.
        let gx = 0, gz = 0, energy = 1;
        if (kind === LAMP_KINDS.lamp_pole && s.z > 0 && Math.abs(m.elements[9]) < 0.001) {
          const tx = m.elements[8] / s.z, tz = m.elements[10] / s.z;
          const a = groundY(p.x - 4 * tx, p.z - 4 * tz), b = groundY(p.x + 4 * tx, p.z + 4 * tz);
          const grade = (b - a) / 8;
          // Do not follow a cliff, an underpass or the ground under a bridge.
          if (Math.abs(grade) > 0.035 && Math.abs(grade) < 0.3 && Math.abs((a + b) / 2 - p.y) < 0.35) {
            gx = grade * tx; gz = grade * tz;
            // The uphill half now contributes too. Ease back the additive
            // decal on steep roads, leaving the lamp field and real lights intact.
            energy = 1 - 0.5 * ss(0.035, 0.15, Math.abs(grade));
          }
        }
        for (const b of kind.pools) {
          poolTilt.push(gx, gz);
          v.set(b[0] * s.x, 0, b[2] * s.z).applyQuaternion(q).add(p);
          poolM.push(v.x, p.y + (gx || gz ? 0.2 : 0.07), v.z, kind.r * (0.9 + 0.2 * wob));
          poolC.push(base.r * kind.k * wob * energy, base.g * kind.k * wob * energy, base.b * kind.k * wob * energy);
        }
      }
    });
    if (same && lamps && source === previous.length) return lamps;
    previous.length = source;
    if (same) truncateLamps(fixed, fixedPools);   // only a suffix was removed
    // light field over the centro: red = lamps (soft discs), green = streets (soft bands). Sampled by the wash shader, so the ground and the
    // facades glow orange where lamps overlap and along every street, and only fall to navy far from them.
    // The streets go on once; a lamp's disc goes on the first time its tile is in (a game started at night builds this before any tile has loaded).
    // 'lighter' adds and clamps, so discs added later give the same pixels as all of them painted at once.
    if (field !== false) try {
      if (!field) {
        const [bx0, bz0, bx1, bz1] = D.bounds, pad = 40, X0 = bx0 - pad, Z0 = bz0 - pad, W = bx1 - bx0 + 2 * pad, H = bz1 - bz0 + 2 * pad, S = 1024 / Math.max(W, H);
        const cv = document.createElement('canvas'); cv.width = Math.ceil(W * S); cv.height = Math.ceil(H * S);
        const g = cv.getContext('2d');
        const dirty = new THREE.Box2();
        const disc = (px, pz, pr) => {
          const x = (px - X0) * S, z = (pz - Z0) * S, rad = pr * 1.1 * S, gr = g.createRadialGradient(x, z, 0, x, z, rad);
          gr.addColorStop(0, 'rgba(255,0,0,0.5)'); gr.addColorStop(0.5, 'rgba(255,0,0,0.2)'); gr.addColorStop(1, 'rgba(255,0,0,0)');
          g.fillStyle = gr; g.fillRect(x - rad, z - rad, rad * 2, rad * 2);
          // Include the antialiased edges. Clip to actual canvas pixels
          // because lamps just outside the field can still light its rim.
          dirty.min.x = Math.min(dirty.min.x, Math.max(0, Math.floor(x - rad) - 1));
          dirty.min.y = Math.min(dirty.min.y, Math.max(0, Math.floor(z - rad) - 1));
          dirty.max.x = Math.max(dirty.max.x, Math.min(cv.width, Math.ceil(x + rad) + 1));
          dirty.max.y = Math.max(dirty.max.y, Math.min(cv.height, Math.ceil(z + rad) + 1));
        };
        const paintField = () => {   // everything known so far: the first paint, and again on a restored GL context
          field.ready = false;
          g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round';
          for (const r of D.roads) {
            if (!DRIVE.has(r.k)) continue;
            for (const [wk, a] of [[2.6, 0.16], [1.7, 0.16], [1.0, 0.16]]) {
              g.strokeStyle = `rgba(0,255,0,${a})`; g.lineWidth = (r.w + 5) * wk * S; g.beginPath();
              for (let i = 0; i < r.p.length; i += 2) g[i ? 'lineTo' : 'moveTo']((r.p[i] - X0) * S, (r.p[i + 1] - Z0) * S);
              g.stroke();
            }
          }
          for (let i = 0; i < field.pools.length; i += 3) disc(field.pools[i], field.pools[i + 1], field.pools[i + 2]);
        };
        field = { pools: [], seen: new Set(), disc, x0: X0 - 12, z0: Z0 - 12, x1: X0 + W + 12, z1: Z0 + H + 12 };   // the field's box and a disc's reach past its edge
        paintField();
        const tex = freeCanvas(new THREE.CanvasTexture(cv), paintField); tex.colorSpace = THREE.NoColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
        tex.flipY = false;   // the shader reads v = (z - z0) / height, canvas row 0 at z0: flipped (three's default) the field lay mirrored north to south
        tex.onUpdate = () => { field.ready = true; };   // keep the canvas for later tiles
        field.dirty = dirty;
        field.tex = tex; LT.value = tex; LB.value.set(X0, Z0, 1 / (cv.width / S), 1 / (cv.height / S));
      }
      const dirty = field.dirty.makeEmpty();
      for (let i = fixedPools * 4; i < poolM.length; i += 4) {
        const x = poolM[i], z = poolM[i + 2];
        if (x < field.x0 || z < field.z0 || x > field.x1 || z > field.z1) continue;
        const k = Math.round(x * 10) + ',' + Math.round(z * 10);   // the same lamp every time its tile comes back (tiles are seeded), so it is painted once
        if (field.seen.has(k)) continue;
        field.seen.add(k); field.pools.push(x, z, poolM[i + 3]);
        field.disc(x, z, poolM[i + 3]);   // (the canvas is still in 'lighter' from paintField)
      }
      if (!dirty.isEmpty()) {
        // The initial upload (and context recovery) reads the whole canvas.
        // Later additions only need their enclosing rectangle.
        if (field.ready && !renderer.getContext().isContextLost()) {
          uploadCanvasRegion(renderer, field.tex, dirty);
        } else field.tex.needsUpdate = true;
      }
    } catch (e) { console.warn('[daynight] lamp field skipped', e); field = false; }   // and not tried again
    for (let i = fixedPools * 4; i < poolM.length; i += 4) winLamp(poolM[i], poolM[i + 2], poolM[i + 3]);
    const n = bulbSize.length, np = poolM.length / 4;
    let batch = lamps;
    if (batch && !batch.none && (!n || n > batch.pos.length / 3 || np > batch.pools.instanceMatrix.count)) {
      scene.remove(batch.halo, batch.pools);
      batch.halo.geometry.dispose(); batch.pools.dispose();
      batch = null;
    }
    if (!n) return { none: true };
    if (!batch || batch.none) {
      const capacity = THREE.MathUtils.ceilPowerOfTwo(Math.max(n, np));
      const geo = new THREE.BufferGeometry();
      for (const [name, size] of [['position', 3], ['aCol', 3], ['aSize', 1]]) {
        geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(capacity * size), size));
      }
      const halo = new THREE.Points(geo, haloMat);
      halo.frustumCulled = false; halo.renderOrder = 5;
      const pools = new THREE.InstancedMesh(poolGeo, poolMat, capacity);
      pools.frustumCulled = false; pools.renderOrder = 4;
      scene.add(halo, pools);
      batch = { halo, haloMat, pools, poolMat, pos: geo.attributes.position.array, n };
      fixed = fixedPools = 0;
    }
    const { halo, pools } = batch, geo = halo.geometry;
    batch.n = n;
    geo.setDrawRange(0, n);
    pools.count = np;
    function mark(a, first, last) {
      // Three always uploads the entire attribute on creation. Do not
      // leave that initial range pending for the next partial update.
      if (batch !== lamps || first >= last) return;
      a.addUpdateRange(first * a.itemSize, (last - first) * a.itemSize);
      a.needsUpdate = true;
    }
    function write(a, data) {
      for (let i = fixed * a.itemSize; i < data.length; i++) a.array[i] = data[i];
      mark(a, fixed, n);
    }
    write(geo.attributes.position, bulbs);
    write(geo.attributes.aCol, bulbCol);
    write(geo.attributes.aSize, bulbSize);
    // Sort transparent objects by the active positions only.
    lampBox.setFromBufferAttribute(new THREE.BufferAttribute(batch.pos.subarray(0, 3 * n), 3));
    lampBox.getBoundingSphere(geo.boundingSphere ||= new THREE.Sphere());
    pools.boundingSphere = null;
    for (let i = fixedPools; i < np; i++) {
      m.makeScale(poolM[i * 4 + 3], 1, poolM[i * 4 + 3]).setPosition(poolM[i * 4], poolM[i * 4 + 1], poolM[i * 4 + 2]);
      m.elements[1] = poolTilt[i * 2] * m.elements[0];
      m.elements[9] = poolTilt[i * 2 + 1] * m.elements[10];
      pools.setMatrixAt(i, m); pools.setColorAt(i, col.setRGB(poolC[i * 3], poolC[i * 3 + 1], poolC[i * 3 + 2]));
    }
    mark(pools.instanceMatrix, fixedPools, np);
    if (pools.instanceColor) mark(pools.instanceColor, fixedPools, np);
    return batch;
  }

  // ------------------------------------------------------------------------------------------ the light field round the camera
  // The field above covers the baked centro (D.roads). The rest of the city streams in 500 m tiles that carry their own roads (world.tileData), and props.js
  // puts lamps on them, so beyond the centro the shader reads a second field of the same scale that follows the camera: 1024 px (about 2 km), 16 x 16 cells
  // of 64 px addressed modulo the texture (RepeatWrapping), so moving on repaints only the row or column of cells that comes in, and a city-wide field
  // (20 km at 2 m a pixel) is never needed. A cell is painted on a small canvas from everything known and copied to its place in the texture
  // (copyTextureToTexture: one 16 KB texSubImage2D), nearest first and a few a frame; with every cell up to date nothing is painted or uploaded.
  // tools/tiles.py cuts every road at the tile borders: there the two halves end square (a round cap each would add up to a bright spot on every border, the
  // 'lighter' paint counts both), and every other end gets the round cap the centro field's streets have, as a half disc of its own.
  const WN = 16, WC = 64, WT = 500, WS = 1024 / Math.max(D.bounds[2] - D.bounds[0] + 80, D.bounds[3] - D.bounds[1] + 80), WM = WC / WS;   // WS: the centro field's scale (px a metre), WM: a cell's side (m)
  const WIN_K = new Set([...DRIVE, 'motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);   // and the fast roads, under the double-arm poles of src/props/props.js
  const BANDS = [2.6, 1.7, 1.0];   // the street's three soft bands, 0.16 each, as in the centro field
  const CB = [D.bounds[0] - 40, D.bounds[1] - 40, D.bounds[2] + 40, D.bounds[3] + 40];   // the centro field's box: the shader never reads this one there
  const wLamps = new Map(), wSeen = new Set();   // lamp pools by cell (x, z, r, ...), and every pool met so far
  const ck = (i, j) => (i + 4096) * 8192 + j + 4096, ci = c => Math.floor(c / 8192) - 4096, cj = c => c % 8192 - 4096, slot = (i, j) => (i & 15) * 16 + (j & 15);
  let win = null;   // { tex, ox, oz (the window's first cell), dirty: Set of cell keys, lit: per texture slot, painted, roads: tile key -> streets, g, src, black, at, poll }
  function winLamp(x, z, r) {
    const k = Math.round(x * 10) * 4e5 + Math.round(z * 10);   // the same lamp every time its tile comes back (tiles are seeded)
    if (wSeen.has(k)) return;
    wSeen.add(k);
    const e = r * 1.1;
    for (let i = Math.floor((x - e) / WM); i <= Math.floor((x + e) / WM); i++) for (let j = Math.floor((z - e) / WM); j <= Math.floor((z + e) / WM); j++) {
      const c = ck(i, j); let a = wLamps.get(c); if (!a) wLamps.set(c, a = []); a.push(x, z, r);
      if (win && i >= win.ox && j >= win.oz && i < win.ox + WN && j < win.oz + WN) win.dirty.add(c);
    }
  }
  const RE = 30;   // the most a street's bands reach from its centre line (m): half the widest band of the widest road, (14 + 5) * 1.3
  const winRoads = (d, ti, tj) => {   // a tile's streets, with their reach as a box; the paths in field pixels are made at the first paint
    const out = [], onEdge = (x, z) => Math.min(Math.abs(x - ti * WT), Math.abs(x - ti * WT - WT), Math.abs(z - tj * WT), Math.abs(z - tj * WT - WT)) < 0.05;
    for (const r of d.roads || []) {
      if (!WIN_K.has(r.k) || r.tn || !r.p || r.p.length < 4) continue;   // (not the tunnels: the hillside over them would glow)
      const p = r.p, n = p.length, e = (r.w + 5) * 1.3; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (let i = 0; i < n; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
      const caps = [];   // x, z (px) and the outward heading of each end that gets a round cap
      for (const [a, step] of [[0, 2], [n - 2, -2]]) {
        if (onEdge(p[a], p[a + 1])) continue;
        let b = a + step; while (b + step >= 0 && b + step < n && Math.abs(p[b] - p[a]) + Math.abs(p[b + 1] - p[a + 1]) < 1e-3) b += step;
        caps.push(p[a] * WS, p[a + 1] * WS, Math.atan2(p[a + 1] - p[b + 1], p[a] - p[b]));
      }
      out.push({ p, caps, w: (r.w + 5) * WS, path: null, x0: x0 - e, z0: z0 - e, x1: x1 + e, z1: z1 + e });
    }
    return out;
  };
  function winPaint(i, j) {   // one cell, as the centro field paints it: streets in green, lamp discs in red, added ('lighter')
    const g = win.g, x0 = i * WM, z0 = j * WM, x1 = x0 + WM, z1 = z0 + WM, s = slot(i, j);
    if (x0 > CB[0] && z0 > CB[1] && x1 < CB[2] && z1 < CB[3]) return;   // all inside the centro field (its slot was cleared when the cell came in)
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, WC, WC);
    g.globalCompositeOperation = 'lighter'; g.setTransform(1, 0, 0, 1, -i * WC, -j * WC); g.strokeStyle = g.fillStyle = 'rgba(0,255,0,0.16)';
    let any = false;
    for (let ti = Math.floor((x0 - RE) / WT); ti <= Math.floor((x1 + RE) / WT); ti++) for (let tj = Math.floor((z0 - RE) / WT); tj <= Math.floor((z1 + RE) / WT); tj++) {
      const rs = win.roads.get((ti + 200) * 1000 + tj + 200); if (!rs) continue;
      for (const r of rs) {
        if (r.x1 < x0 || r.x0 > x1 || r.z1 < z0 || r.z0 > z1) continue;
        if (!r.path) { r.path = new Path2D(); for (let k = 0; k < r.p.length; k += 2) r.path[k ? 'lineTo' : 'moveTo'](r.p[k] * WS, r.p[k + 1] * WS); }
        for (const wk of BANDS) {
          const w = r.w * wk; g.lineWidth = w; g.stroke(r.path);
          if (r.caps.length) { g.beginPath(); for (let k = 0; k < r.caps.length; k += 3) { const x = r.caps[k], z = r.caps[k + 1], a = r.caps[k + 2]; g.moveTo(x, z); g.arc(x, z, w / 2, a - Math.PI / 2, a + Math.PI / 2); g.closePath(); } g.fill(); }
        }
        any = true;
      }
    }
    const L = wLamps.get(ck(i, j));
    if (L) for (let k = 0; k < L.length; k += 3) {
      const x = L[k] * WS, z = L[k + 1] * WS, rad = L[k + 2] * 1.1 * WS, gr = g.createRadialGradient(x, z, 0, x, z, rad);
      gr.addColorStop(0, 'rgba(255,0,0,0.5)'); gr.addColorStop(0.5, 'rgba(255,0,0,0.2)'); gr.addColorStop(1, 'rgba(255,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - rad, z - rad, rad * 2, rad * 2); any = true;
    }
    if (any || win.lit[s]) { renderer.copyTextureToTexture(win.src, win.tex, null, win.at.set((i & 15) * WC, (j & 15) * WC)); win.lit[s] = any ? 1 : 0; }   // (a cell with nothing on it is already black)
    win.painted++;
  }
  function tickWin(now) {
    if (win === false || !world || !world.tileData) return;
    try {
      if (!win) {
        const tex = new THREE.DataTexture(null, WN * WC, WN * WC); tex.source.dataReady = false;   // no pixels on the CPU side: the GPU texture starts black and the cells are copied in
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.colorSpace = THREE.NoColorSpace; tex.needsUpdate = true;
        const cv = () => { const c = document.createElement('canvas'); c.width = c.height = WC; return c; }, a = cv(), b = cv(), g = a.getContext('2d');
        b.getContext('2d').fillRect(0, 0, WC, WC); g.lineCap = 'butt'; g.lineJoin = 'round';   // (the round ends are drawn apart, above)
        win = { tex, ox: -1e6, oz: -1e6, dirty: new Set(), lit: new Uint8Array(WN * WN), painted: 0, roads: new Map(), g, src: new THREE.Texture(a), black: new THREE.Texture(b), at: new THREE.Vector2(), poll: -9, lost: false };
        renderer.initTexture(tex); LW.value = tex;
        renderer.domElement.addEventListener('webglcontextrestored', () => { win.lost = true; });   // three makes the texture again, empty: every cell is painted again
      }
      const fi = Math.floor(camera.position.x / WM), fj = Math.floor(camera.position.z / WM);   // follow what is seen: the camera, by a cell either side of the window's middle
      let ox = win.ox, oz = win.oz;
      if (fi < ox + 7 || fi > ox + 8) ox = fi - (fi < ox + 7 ? 7 : 8);
      if (fj < oz + 7 || fj > oz + 8) oz = fj - (fj < oz + 7 ? 7 : 8);
      if (ox !== win.ox || oz !== win.oz || win.lost) {
        const jump = win.lost || Math.abs(ox - win.ox) >= WN || Math.abs(oz - win.oz) >= WN;
        if (jump && !win.lost && win.ox > -1e5) { win.tex.dispose(); renderer.initTexture(win.tex); }   // somewhere else entirely: a new, black texture rather than 256 cells cleared one by one
        if (jump) { win.lit.fill(0); win.dirty.clear(); win.lost = false; }
        for (const c of win.dirty) if (ci(c) < ox || cj(c) < oz || ci(c) >= ox + WN || cj(c) >= oz + WN) win.dirty.delete(c);
        for (let i = ox; i < ox + WN; i++) for (let j = oz; j < oz + WN; j++) {
          if (!jump && i >= win.ox && j >= win.oz && i < win.ox + WN && j < win.oz + WN) continue;   // in the window already
          const s = slot(i, j);
          if (win.lit[s]) { renderer.copyTextureToTexture(win.black, win.tex, null, win.at.set((i & 15) * WC, (j & 15) * WC)); win.lit[s] = 0; }   // the slot still shows the cell that left
          win.dirty.add(ck(i, j));
        }
        win.ox = ox; win.oz = oz;
        LWK.value.set((ox + WN / 2) * WM, (oz + WN / 2) * WM, WS / (WN * WC), WN / 2 * WM);
      }
      if (now - win.poll > 0.25) {   // the tiles' streets as they stream in (kept while their tile is near the window, so a repaint never loses a street whose tile left the cache)
        win.poll = now;
        const x0 = ox * WM, z0 = oz * WM, x1 = x0 + WN * WM, z1 = z0 + WN * WM;
        for (const k of win.roads.keys()) { const ti = Math.floor(k / 1000) - 200, tj = k % 1000 - 200; if ((ti + 2) * WT < x0 || (ti - 1) * WT > x1 || (tj + 2) * WT < z0 || (tj - 1) * WT > z1) win.roads.delete(k); }
        for (let ti = Math.floor((x0 - RE) / WT); ti <= Math.floor((x1 + RE) / WT); ti++) for (let tj = Math.floor((z0 - RE) / WT); tj <= Math.floor((z1 + RE) / WT); tj++) {
          const k = (ti + 200) * 1000 + tj + 200; if (win.roads.has(k)) continue;
          const d = world.tileData(ti, tj); if (!d) continue;
          const rs = winRoads(d, ti, tj); win.roads.set(k, rs); if (!rs.length) continue;
          for (let i = Math.max(ox, Math.floor((ti * WT - RE) / WM)); i <= Math.min(ox + WN - 1, Math.floor(((ti + 1) * WT + RE) / WM)); i++)
            for (let j = Math.max(oz, Math.floor((tj * WT - RE) / WM)); j <= Math.min(oz + WN - 1, Math.floor(((tj + 1) * WT + RE) / WM)); j++) win.dirty.add(ck(i, j));
        }
      }
      const t0 = performance.now(), px = camera.position.x / WM - 0.5, pz = camera.position.z / WM - 0.5;
      for (let n = 0; n < 6 && win.dirty.size && performance.now() - t0 < 1; n++) {   // nearest first, a millisecond a frame at most
        let best = 0, bd = 1e9;
        for (const c of win.dirty) { const d = (ci(c) - px) ** 2 + (cj(c) - pz) ** 2; if (d < bd) { bd = d; best = c; } }
        win.dirty.delete(best); winPaint(ci(best), cj(best));
      }
    } catch (e) { console.warn('[daynight] light field round the camera skipped', e); win = false; LW.value = LW0; LWK.value.set(0, 0, 0, 1); }   // (the shader then reads black beyond the centro)
  }

  // ------------------------------------------------------------------------------------------ the player's lights
  // Cheap: two soft cones and two ground decals riding the car's heading, tail glow via the shared lamp materials.
  const beamT = beamTex();
  const beamGroup = new THREE.Group(); beamGroup.visible = false;
  const ground = new THREE.BufferGeometry();
  ground.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 0, 1, -0.5, 0, 1], 3));
  ground.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  ground.setIndex([0, 2, 1, 0, 3, 2]);
  const decalMat = new THREE.MeshBasicMaterial({ map: beamT, color: '#ffe9b8', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, opacity: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  const coneLen = 13, coneGeo = new THREE.ConeGeometry(2.4, coneLen, 18, 1, true);
  coneGeo.translate(0, -coneLen / 2, 0); coneGeo.rotateX(-Math.PI / 2); // apex at the origin, opening towards +z
  { const pos = coneGeo.attributes.position, cc = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const t = clamp(pos.getZ(i) / coneLen, 0, 1), a = (1 - t) * (1 - t) * 0.9; cc[i * 3] = cc[i * 3 + 1] = cc[i * 3 + 2] = a; }
    coneGeo.setAttribute('color', new THREE.BufferAttribute(cc, 3)); }
  const coneMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: '#ffeccc', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, opacity: 0 });
  const heads = [0, 1].map(() => {
    const pivot = new THREE.Group(), cone = new THREE.Mesh(coneGeo, coneMat), decal = new THREE.Mesh(ground, decalMat);
    cone.scale.set(0.55, 0.55, 1); cone.frustumCulled = false; decal.frustumCulled = false; pivot.add(cone); beamGroup.add(pivot);
    const floor = new THREE.Group(); floor.add(decal); beamGroup.add(floor);
    return { pivot, floor, decal };
  });
  scene.add(beamGroup);
  function updateHeadlights(on) {
    if (!car) return;
    if (car.stripped || car.kind === 'horse' || car.onFoot) on = 0; // the ZEN gag strips the lights, the race sulky has none, and a player on foot carries no headlights (the owner, 6 December 2026)
    beamGroup.visible = on > 0.01;
    if (!beamGroup.visible) return;
    decalMat.opacity = on * 1.0; coneMat.opacity = on * 0.1;
    const rig = vehicle?.rig, len = rig?.tpl?.spec?.len ?? 3.1, kind = car.kind || 'lapa';
    const bm = rig?.A?.beam;   // a model that says where its lamps are (the lorry)
    const bike = kind === 'bike', hx = bm ? bm.x : bike ? 0 : kind === 'car' ? 0.52 : 0.27, hy = bm ? bm.y : bike ? 0.95 : kind === 'car' ? 0.62 : 0.88, hz = bm ? bm.z : len * 0.43;
    const sn = Math.sin(car.th), cs = Math.cos(car.th), gy = groundY(car.x, car.z) + (car.lift || 0);
    heads.forEach((h, i) => {
      const side = bike ? 0 : i ? 1 : -1;
      h.pivot.visible = h.floor.visible = !(bike && i);
      const lx = hx * side, ox = car.x + cs * lx + sn * hz, oz = car.z - sn * lx + cs * hz;
      const yaw = car.th + side * 0.045;
      h.pivot.position.set(ox, gy + hy, oz); h.pivot.rotation.set(0.09, yaw, 0, 'YXZ');
      h.floor.position.set(ox + sn * 0.2, gy + 0.09, oz + cs * 0.2); h.floor.rotation.set(0, yaw, 0);
      h.floor.scale.set(bike ? 3.8 : 4.4, 1, 17);
    });
  }
  let lampMatOn = -1;
  function setVehicleLamps(on) { // headlamp glass and tail lamps are shared vehicle materials
    if (Math.abs(on - lampMatOn) < 0.01) return;
    lampMatOn = on;
    MAT.lamp.emissiveIntensity = 0.55 + 3.4 * on; MAT.tail.emissiveIntensity = 0.5 + 1.1 * on;
    VEH_LAMPS.value = on;   // the lamp lenses in the traffic's vertices (src/vehicles/surface.js)
  }

  // ------------------------------------------------------------------------------------------ a handful of real lights
  // Two point lights ride the nearest street lamps and one spot the car's nose, never on Low quality. They are in the scene from the start, dark by day:
  // the number of lights is part of every program (three.js keys its shaders on it), so adding them at the first dusk recompiled every material in view at
  // once (a 0.34 to 0.56 s freeze in headless Chrome on a fast Mac at 4x CPU, and about 30 programs kept twice). A light at intensity 0 skips its BRDF in
  // src/render/shading.js, so by day it costs a branch on the GPU and its uniforms on the CPU.
  let rl = null, rlAcc = 0, holdLights = params.get('lighthold') !== 'off';   // ?lighthold=off: the dark lights' uniforms follow the camera as three.js has them (for comparing)
  if (st.quality !== 'low') {
    const pts = [0, 1].map(() => { const l = new THREE.PointLight('#ff9a3c', 0, 38, 1.5); l.castShadow = false; scene.add(l); return { l, tx: 0, ty: 0, tz: 0, k: 0 }; });
    const spot = new THREE.SpotLight('#fff0cf', 0, 42, 0.5, 0.75, 1.5); spot.castShadow = false; scene.add(spot, spot.target);
    rl = { pts, spot };
  }
  // Dark, they must not cost uniforms either. three.js works each light's place out in view space every frame and sends it to every program whose copy differs: with the
  // camera moving that is a uniform3f for the two lamps' positions and the headlight's position and direction in each program of the frame, about 110 calls by day for values
  // no pixel reads (src/render/shading.js skips a dark light whole). While a light is at intensity 0 the vectors three keeps for it take no new value, so every program's copy stays
  // as it is; the frame it comes on they follow it again. The vectors are found through a drawn material's uniforms, by our lights' own range and decay (the Garage's scene
  // has lights of its own). Private to three.js r187: where it is not as expected, nothing is held and the lights work as before.
  const HOLD = ['setFromMatrixPosition', 'applyMatrix4', 'sub', 'transformDirection'], held = function () { return this; };
  let rlU = null, rlTry = 0;   // rlU: { pts: [uniforms, uniforms], spot: uniforms, on: [bool, bool] }
  function holdDark() {
    if (!rlU) {
      if (!litMat || ++rlTry % 30 !== 1) return;
      const u = renderer.properties.get(litMat).uniforms, P = u && u.pointLights && u.pointLights.value, S = u && u.spotLights && u.spotLights.value;
      const ok = (a, n, l) => Array.isArray(a) && a.length === n && a.every(q => q && q.position && q.position.isVector3 && q.distance === l.distance && q.decay === l.decay);
      if (!ok(P, 2, rl.pts[0].l) || !ok(S, 1, rl.spot) || !S[0].direction || !S[0].direction.isVector3) return;   // (a material last drawn in the Garage, or one since disposed: another try in half a second)
      rlU = { pts: P.slice(), spot: S[0], on: [true, true] };
    }
    const set = (i, vs, dark) => {
      if (rlU.on[i] === !dark) return;
      rlU.on[i] = !dark;
      for (const v of vs) for (const k of HOLD) { if (dark) v[k] = held; else delete v[k]; }
    };
    set(0, [rlU.pts[0].position, rlU.pts[1].position], rl.pts[0].l.intensity === 0 && rl.pts[1].l.intensity === 0);
    set(1, [rlU.spot.position, rlU.spot.direction], rl.spot.intensity === 0);
  }
  function updateRealLights(dt, lampOn, headOn) {
    if (!rl) return;
    rlAcc -= dt;
    if (rlAcc <= 0 && car && lamps && !lamps.none) { // re-pick the two closest bulbs a few times a second
      rlAcc = 0.25;
      const a = lamps.pos; let b0 = -1, d0 = 1e9, b1 = -1, d1 = 1e9;
      for (let i = 0; i < lamps.n; i++) {
        const dx = a[i * 3] - car.x, dz = a[i * 3 + 2] - car.z, d = dx * dx + dz * dz;
        if (d < d0) { b1 = b0; d1 = d0; b0 = i; d0 = d; } else if (d < d1) { b1 = i; d1 = d; }
      }
      [[b0, d0], [b1, d1]].forEach(([b, d], i) => { const p = rl.pts[i]; if (b < 0) return; p.tx = a[b * 3]; p.ty = a[b * 3 + 1] - 0.4; p.tz = a[b * 3 + 2]; p.k = 1 - ss(28, 52, Math.sqrt(d)); });
    }
    const f = 1 - Math.exp(-dt * 6);
    for (const p of rl.pts) {
      if (p.l.intensity === 0 && p.k === 0) { p.l.position.set(p.tx, p.ty, p.tz); }
      p.l.position.x += (p.tx - p.l.position.x) * f; p.l.position.y += (p.ty - p.l.position.y) * f; p.l.position.z += (p.tz - p.l.position.z) * f;
      p.l.intensity = 55 * lampOn * p.k;
    }
    if (car) {
      const sn = Math.sin(car.th), cs = Math.cos(car.th), gy = groundY(car.x, car.z);
      rl.spot.position.set(car.x + sn * 1.3, gy + 0.9, car.z + cs * 1.3); rl.spot.target.position.set(car.x + sn * 14, gy - 0.2, car.z + cs * 14);
      rl.spot.intensity = (car.stripped || car.kind === 'horse' || car.onFoot) ? 0 : 90 * headOn;
    }
    if (holdLights) holdDark();
  }
  function setLightHold(v) {   // tests: off lets go of the vectors at once
    holdLights = !!v;
    if (!v && rlU) { for (const q of [rlU.pts[0].position, rlU.pts[1].position, rlU.spot.position, rlU.spot.direction]) for (const k of HOLD) delete q[k]; rlU.on[0] = rlU.on[1] = true; }
  }

  // ------------------------------------------------------------------------------------------ per frame
  let lastEvent = -1, realNow = 0, firstFrame = true;
  const _sz = new THREE.Vector2();
  function dispatch() {
    lastEvent = hour;
    dispatchEvent(new CustomEvent('pd-time', { detail: { hour, isNight: time.isNight, night: time.night, dusk: time.dusk } }));
  }

  function update(dt) {
    realNow += dt;
    const shared = !!game.onlineClock?.();
    if (shared !== time.shared) {
      lastEvent = -1;
      time.shared = shared;
    }
    if (shared) {
      // Never integrate a peer's local dt or honour a private time override.
      // A menu can pause this player without pausing the city.
      time.speed = 1000 / HOUR_MS;
      const now = streetNow();
      // Count from evening so midnight never resets an ongoing dancehall.
      const evening = Math.floor((now - NIGHT_HOURS[0] * HOUR_MS) / DAY_MS);
      if (evening !== time.evening) lastEvent = -1;
      time.evening = evening;
      hour = vis = worldHour(now);
      jump = null;
      if (game.state === 'play') awaitingEntry = false;
    } else {
      time.evening = null;
      // -- settings and state changes
      if (!forced && st.timeStart !== seenStart) { seenStart = st.timeStart; if (START_HOURS[seenStart] !== undefined) jumpTo(START_HOURS[seenStart]); }
      if (game.state === 'play' && awaitingEntry && !forced) {
        awaitingEntry = false;
        hour = vis = START_HOURS[st.timeStart] ?? palermoHour();
        jump = null;
        lastEvent = -1;
      }
      // -- advance (the game clock only runs while playing: pause and the title screen freeze it)
      const mpd = minutesPerDay();
      time.speed = mpd > 0 ? 24 / (mpd * 60) : 0;
      if (game.state === 'play' && time.speed > 0) { hour = (hour + dt * time.speed) % 24; if (!jump) vis = hour; }
    }
    if (jump) {
      jump.t = Math.min(1, jump.t + dt / 1.3); const e = jump.t * jump.t * (3 - 2 * jump.t);
      vis = (jump.from + jump.delta * e + 48) % 24;
      if (jump.t >= 1) { jump = null; vis = hour; lastEvent = -1; }   // tell the others again when it lands: with the clock frozen no 'pd-time' would follow the stale one sent as it left
    }

    // -- sun, moon, palette, weather
    weather?.update(dt, vis);
    const alt = sunVector(vis, sunV);
    moonV.copy(sunV).negate();
    palette(vis);
    const altD = alt / DEG;
    const night = ss(2.5, -9.5, altD);                // 0 in daylight, 1 once the sun is 9 degrees under
    const sunI0 = P.sunI;                             // (the sun's share of the light's direction stays the clock's)
    weatherPalette(night);
    const dusk = Math.exp(-Math.pow((altD + 2) / 6.5, 2));     // peaks as the sun meets the sea
    const sunUp = altD > -0.6;
    time.hour = vis; time.night = night; time.day = 1 - night; time.dusk = dusk; time.isNight = night > 0.5; time.sunUp = sunUp;
    const moonI0 = 0.5 * ss(-1, -9, altD) * ss(0.02, 0.14, moonV.y), moonI = moonI0 * (1 - WX.dark);
    const wS = sunI0 / 2.9, wM = moonI0 / 0.5 * 0.75;
    lightDir.copy(sunV).multiplyScalar(wS + 1e-4).addScaledVector(moonV, wM);
    if (lightDir.lengthSq() < 1e-8) lightDir.copy(moonV);
    lightDir.normalize();
    seaDir.copy(lightDir);
    if (lightDir.y < 0.07) { const h = Math.hypot(lightDir.x, lightDir.z) || 1, k = Math.sqrt(1 - 0.0049) / h; lightDir.set(lightDir.x * k, 0.07, lightDir.z * k); } // never grazing: keeps shadows sane
    { const mS = wS, mM = wM * 0.5, tw = mS + mM + 1e-4; sun.color.setRGB((P.sun.r * mS + MOON.r * mM) / tw, (P.sun.g * mS + MOON.g * mM) / tw, (P.sun.b * mS + MOON.b * mM) / tw); }
    sun.intensity = P.sunI + moonI;

    // the street the vehicles mirror (src/vehicles/surface.js): five shared vectors
    vehEnvIn.dir = lightDir; vehEnvIn.col = sun.color; vehEnvIn.sunI = sun.intensity * (1 - 0.9 * WX.hide); vehEnvIn.lamps = ss(3.5, -6.5, altD); setVehEnv(vehEnvIn);

    hemi.color.copy(P.hemiS); hemi.groundColor.copy(P.hemiG); hemi.intensity = P.hemiI;
    renderer.toneMappingExposure = P.expo;
    const base = 0.00014 / (st.drawDistance || 1);
    // x2: from a high camera the same ground-level haze piles up over kilometres of air and flattens the city (title flyover, aerial shots): thin it with the height above the ground
    // (nothing below 30 m, 0.8 at the 100 m of the title flyover, 0.3 at 650 m) and let the day sky go bluer with it; the driving cameras (3 to 15 m) keep the old haze
    const camH = Math.max(0, camera.position.y - groundY(camera.position.x, camera.position.z));
    scene.fog.color.copy(P.fog); scene.fog.density = base * P.fogK / (1 + Math.max(0, camH - 30) / 260);
    U.uDayG.value = lerp(0.4, 0.92, ss(20, 120, camH));
    if (scene.background && scene.background.isColor) scene.background.copy(P.fog);

    // sky
    const mixG = ss(11, 3, altD);
    U.sunPosition.value.copy(sunV);
    U.uMix.value = Math.max(mixG, night); U.uTime.value = realNow;
    U.uSkyH.value.copy(P.skyH); U.uSkyZ.value.copy(P.skyZ); U.uGlow.value.copy(P.glow); U.uDome.value.copy(P.dome);
    U.uSunV.value.copy(sunV); U.uSunVis.value = ss(-2.5, 0.5, altD);
    U.uMoonV.value.copy(moonV); U.uMoon.value = ss(-3, -11, altD) * ss(0, 0.08, moonV.y) * WX.stars;
    U.uStars.value = ss(-6, -15, altD) * WX.stars;
    weatherSky(mixG, night, altD);

    // environment map
    {
      const need = firstFrame || colDiff(baked.Z, P.envZ) + colDiff(baked.H, P.envH) + colDiff(baked.B, P.envB) > 0.012;
      if (need && (firstFrame || realNow - lastBake > 1)) bakeEnv(realNow);
    }

    // sea
    if (!seaU && seaTries < 600) {
      seaTries++;
      scene.traverse(o => { if (!seaU && o.material && o.material.uniforms && o.material.uniforms.uSunDir && o.material.uniforms.uHorizon) seaU = o.material.uniforms; });
    }
    if (seaU) {
      seaU.uSunDir.value.copy(seaDir);
      _seaSun.copy(P.sun).multiplyScalar(Math.min(1, P.sunI / 2.5) * (1 - 0.9 * WX.hide + 0.25 * WX.disc)).add(_c.copy(MOON).multiplyScalar(0.45 * moonI / 0.5));   // (a hidden sun leaves no glint)
      seaU.uSunCol.value.copy(_seaSun);
      seaU.uHorizon.value.copy(DAY_SEA_H).lerp(P.skyH, Math.max(mixG, night)); seaU.uZenith.value.copy(DAY_SEA_Z).lerp(P.skyZ, Math.max(mixG, night));
      if (U.uWx.value.x > 0.001) {   // the sea mirrors the weather's sky, at the brightness of the one it mirrored
        const k = U.uWx.value.x * 0.85, h = seaU.uHorizon.value, z = seaU.uZenith.value;
        h.lerp(_w.copy(WX.skyH).multiplyScalar(LUM(h) / LUM(DAY_SEA_H)), k); z.lerp(_w.copy(WX.skyZ).multiplyScalar(LUM(z) / LUM(DAY_SEA_Z)), k);
      }
      if (seaU.uAmb) { seaU.uAmb.value.copy(P.amb); if (WX.seaM > 0) seaU.uAmb.value.multiply(_c.setRGB(1, 1, 1).lerp(WX.sea, WX.seaM * (1 - 0.9 * night))); }   // under a grey or dusty sky the water's own colour dulls
    }

    // lamps, windows, vehicle lights
    const lampOn = ss(3.5, -6.5, altD);                       // street lamps fade in from the moment the sun touches the sea
    const headOn = ss(5, -4, altD);
    NIGHT.win.value = lampOn * P.win;
    NK.value.x = lampOn;
    if (car) NK.value.z = groundY(car.x, car.z); // street level near the player: the wash fades with height above it
    if (lampOn > 0.003) {
      if (!lamps || (lampsStale && realNow - lampsAt > 1.5)) { lamps = buildLamps(); lampsAt = realNow; lampsStale = false; }
      if (lamps && !lamps.none) {
        lamps.halo.visible = lamps.pools.visible = true;
        renderer.getDrawingBufferSize(_sz);
        lamps.haloMat.uniforms.uScale.value = _sz.y / (2 * Math.tan(camera.fov * DEG / 2));
        lamps.haloMat.uniforms.uAmt.value = lampOn * 1.15;
        lamps.poolMat.opacity = lampOn * 0.36;
      }
      tickWin(realNow);
    } else if (lamps && !lamps.none) lamps.halo.visible = lamps.pools.visible = false;
    updateHeadlights(headOn);
    if (car) car.tailGlow = headOn;
    setVehicleLamps(headOn);
    updateRealLights(dt, lampOn, headOn);

    showClock();
    if (lastEvent < 0 || ((hour - lastEvent + 24) % 24) >= 2 / 60 || inNightHours(lastEvent) !== inNightHours(hour)) dispatch();   // every two game minutes
    firstFrame = false;
  }

  // The night-only materials (lamp glows and pools, headlight cones and decals) compile now, while the game loads, instead of in the first frame after dusk
  // (each one a compile and link that the frame waits for). With the parallel compile extension the linking finishes in the background.
  try {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute([1, 1, 1], 3)); g.setAttribute('aSize', new THREE.Float32BufferAttribute([1], 1));
    const ip = new THREE.InstancedMesh(poolGeo, poolMat, 1); ip.setColorAt(0, _c.setRGB(1, 1, 1));
    const w = new THREE.Group(); w.add(new THREE.Points(g, haloMat), ip);
    renderer.compile(w, camera, scene); renderer.compile(beamGroup, camera, scene);
    g.dispose(); ip.dispose();
  } catch (e) { console.warn('[daynight] night materials not compiled ahead', e); }

  update(0); // first frame: everything in place before the title flyover renders
  return { update, time, jumpTo, prewash, get lampsBuilt() { return !!lamps; }, bakeEnv: () => bakeEnv(realNow), setLightHold };
}

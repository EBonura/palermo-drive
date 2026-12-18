import { streetNow } from '../online/street-clock.js';
import * as THREE from 'three';

import { PLAN } from './signal-sites.js';
export { PLAN, signalSites, STOP_BACK } from './signal-sites.js';
export const clock = { now: () => streetNow() / 1000 };   // seconds; ?debug lets a test replace it

// the point d metres along a leg from the junction, following the road's own line, and the unit direction there (away from the junction): [x, z, tx, tz]
export function legPoint(leg, site, d) {
  const q = leg.pts; let rem = d;
  for (let i = 0; i + 3 < q.length; i += 2) {
    const dx = q[i + 2] - q[i], dz = q[i + 3] - q[i + 1], l = Math.sqrt(dx * dx + dz * dz);
    if (l >= rem || i + 5 >= q.length) { const f = Math.min(rem, l) / (l || 1); return [q[i] + dx * f, q[i + 1] + dz * f, dx / (l || 1), dz / (l || 1)]; }
    rem -= l;
  }
  return [site.x + leg.ax * d, site.z + leg.az * d, leg.ax, leg.az];
}

// 0 green, 1 amber, 2 red, for phase group g of a site at clock time t (seconds)
export function light(site, g, t) {
  if (site.cross) {
    const C = PLAN.crossCycle, u = (((t + site.off * C) % C) + C) % C;
    return u < PLAN.crossGreen ? 0 : u < PLAN.crossGreen + PLAN.A ? 1 : 2;
  }
  const H = PLAN.G + PLAN.A + PLAN.R, C = 2 * H, u = ((((t + site.off * C) - g * H) % C) + C) % C;
  return u < PLAN.G ? 0 : u < PLAN.G + PLAN.A ? 1 : 2;
}

// The lit lamp of every signal head standing in the scene. A head's InstancedMesh carries its state in the red channel of the instance colour (0 dark, 1 red, 2 amber,
// 3 green: the material of src/props/props.js reads it), so a state change is a few floats in a small buffer, no light, no extra draw call.
export function createSignalLamps() {
  const items = []; let lastQ = -1;
  return {
    items,
    add(mesh, i, site, g, coll) { items.push({ mesh, i, site, g, coll, code: -1 }); lastQ = -1; },
    drop(meshes) { for (let k = items.length - 1; k >= 0; k--) if (meshes.has(items[k].mesh)) items.splice(k, 1); },
    update() {
      const t = clock.now(), q = Math.floor(t * 4); if (q === lastQ) return; lastQ = q;
      for (let k = 0; k < items.length; k++) {
        const s = items[k], code = s.coll && s.coll.st !== 0 ? 0 : 3 - light(s.site, s.g, t);   // a signal that has been knocked down is dark
        if (code !== s.code) { s.code = code; s.mesh.instanceColor.array[s.i * 3] = code; s.mesh.instanceColor.needsUpdate = true; }
      }
    },
  };
}

// The material of the heads: the housing is vertex-coloured like every prop, and the lens vertices (attribute lamp 1 red, 2 amber, 3 green; lampC their centre) glow when
// their colour is the one the instance shows. The lit lens also grows with the distance (up to 6 times, from 30 m on) so that a 25 cm lamp still reads at a hundred metres;
// that is a vertex shader line, not geometry. Unlit lenses are dark tinted glass; matte housing and visors keep day/night contrast sharp without extra dynamic lights.
export function signalMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float lamp;\nattribute vec3 lampC;\nvarying vec4 vOptics;')
      .replace('#include <color_vertex>', `vColor = vec4( 1.0 );
#ifdef USE_COLOR
vColor.rgb *= color;
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vOptics = vec4(0.);
if (lamp > .5) {
  float dl = length((modelViewMatrix * instanceMatrix * vec4(lampC, 1.)).xyz);
  float lit = abs(lamp - instanceColor.r) < .5 ? 1. : 0.;
  vOptics = vec4((position.xy - lampC.xy) * 8., 1. + lit, 1. - smoothstep(3., 11., dl));
  if (lit > .5) {
    float grow = clamp(dl / 30., 1., 6.);
    transformed.xy = lampC.xy + (position.xy - lampC.xy) * grow;
    transformed.z += (grow - 1.) * .03;
  }
} else if (position.y < 2.5) {
  // Darker splash zone on the foot of the galvanized post.
  vColor.rgb *= mix(vec3(.59,.54,.49),vec3(1.),smoothstep(.0,.52,position.y));
}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vOptics;')
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 lensCol = diffuseColor.rgb;
vec2 lensPx = fwidth(vOptics.xy);
float lensRadius = length(vOptics.xy);
float aperture = 1. - smoothstep(.78,.88,lensRadius);
if (vOptics.z > .5) {
  // The aperture fits inside the six-sided low-cost lens. The unlit
  // reflector shows a weak glass highlight, never a second bright lamp.
  float ridge = smoothstep(.85,.92,lensRadius) * (1.-smoothstep(.92,1.,lensRadius));
  float glint = max(0.,1. - 8. * abs(dot(vOptics.xy,vec2(.32,.94))-.34));
  diffuseColor.rgb = mix(vec3(.012+.045*ridge),lensCol*.032+vec3(.009+.062*glint*vOptics.w),aperture);
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
if (vOptics.z > .5) roughnessFactor = mix(.54,.28,aperture);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (vOptics.z > 1.5) {
  float core = 1. - smoothstep(.0,.92,lensRadius);
  float intensity = mix(1.,aperture,vOptics.w);
  // Resolve individual diodes only close enough to avoid crawling when driving.
  if (vOptics.w > .0) {
    float detail = vOptics.w * (1. - smoothstep(.038,.075,max(lensPx.x,lensPx.y)));
    vec2 cell = fract(vOptics.xy * 6.5) - .5;
    float diode = 1. - smoothstep(.05,.23,dot(cell,cell));
    intensity *= mix(1.,.49+.94*diode,detail);
  }
  vec3 litCol = mix(lensCol,vec3(1.),mix(.22,.09,vOptics.w)*core);
  totalEmissiveRadiance += litCol * (2.2 + .9 * core) * intensity;
}`);
  };
  m.customProgramCacheKey = () => 'signal-optics-v2';
  return m;
}

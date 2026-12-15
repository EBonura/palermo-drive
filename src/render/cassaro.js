// Street-level materials and streamed sky visibility for the city.
// ?realism=off leaves the original shaders and geometry intact for A/B runs.
import { SKY_PAGES } from './sky-pages.js';
import * as THREE from 'three';
import { assetUrl } from '../core/asset-url.js';

export const CASSARO = typeof document !== 'undefined' && new URLSearchParams(location.search).get('realism') !== 'off';
const footprint = { value: new THREE.Vector4(0,0,0,0) };
const forward = { value: new THREE.Vector2() };
const dimensions = {};
export function cassaroContact(car, vehicle, onFoot) {
  if (!CASSARO) return;
  updateSky(car.x, car.z);
  if (onFoot || car.flying || car.agl > 0.5) {
    footprint.value.z = 0;
    return;
  }
  const { width, length } = vehicle.getDimensions(dimensions);
  footprint.value.set(car.x, car.z, 2/width, 2/length);
  forward.value.set(Math.sin(car.th), Math.cos(car.th));
}

// Each 1 km square includes a 220 m border baked from the same grid. Keep
// the last texture until its replacement is decoded, even across a teleport.
// The 35 m hysteresis prevents repeated requests at a boundary.
const sky = { value: null };
const origin = { value: new THREE.Vector2(1e6, 1e6) };
const loader = new THREE.TextureLoader();
// A turn back across the boundary does not cancel a browser image load.
// Track its request independently of which square the player wants now.
const loading = new Set(), retryAt = new Map();
// The outgoing page is useful on a U-turn, but only while still in its
// baked border. Bound retention to one RGBA page and 20 s of idle time.
let candidate = null, settled = 0, previous = null, playerX, playerZ;
function withinPage(x, z) {
  return Math.abs(playerX-x) <= 720 && Math.abs(playerZ-z) <= 720;
}
function activate(texture, x, z) {
  const old = sky.value, ox = origin.value.x, oz = origin.value.y;
  if (previous && previous.texture !== texture) previous.texture.dispose();
  previous = null;
  if (old) {
    if (withinPage(ox, oz)) previous = {texture:old, x:ox, z:oz, until:performance.now()+20000};
    else old.dispose();
  }
  sky.value = texture;
  origin.value.set(x,z);
}
function updateSky(x, z) {
  playerX = x;
  playerZ = z;
  if (previous && (!withinPage(previous.x,previous.z) || performance.now() >= previous.until)) {
    previous.texture.dispose();
    previous = null;
  }
  if (Math.abs(x-origin.value.x) <= 535 && Math.abs(z-origin.value.y) <= 535) {
    candidate = null;
    return;
  }
  const i = Math.round(x/1000), j = Math.round(z/1000), key = i*100+j;
  // Teleports briefly pass through a temporary spawn. Avoid loading its page.
  if (candidate !== key) {
    candidate = key;
    settled = 0;
  }
  if (settled < 6) { settled++; return; }
  if (previous && previous.x === i*1000 && previous.z === j*1000) {
    activate(previous.texture, previous.x, previous.z);
    return;
  }
  if (loading.has(key) || !SKY_PAGES.has(key)) return;
  const retry = retryAt.get(key);
  if (retry && performance.now() < retry) return;
  loading.add(key);
  loader.load(assetUrl('textures/detail/sky/' + i + '_' + j + '.webp'), t => {
    loading.delete(key);
    retryAt.delete(key);
    if (candidate !== key) { t.dispose(); return; }
    t.flipY = false;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    activate(t, i*1000, j*1000);
  }, undefined, () => {
    loading.delete(key);
    retryAt.set(key, performance.now() + 10000);
  });
}

const maps = new Map();
function map(name) {
  if (!maps.has(name)) {
    const file = typeof __PD_GRAIN__ === 'undefined' ? 'cassaro-' + name + '.png'
      : name === 'basole' ? __PD_BASOLE__ : __PD_GRAIN__;
    const t = loader.load(assetUrl('textures/detail/' + file));
    t.flipY = false;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 2;
    maps.set(name, { value: t });
  }
  return maps.get(name);
}

const field = `
uniform sampler2D uCassaro;
uniform vec2 uSkyOrigin;
// Fade to ordinary scene lighting at the edge of a page if loading lags.
float skyWeight(vec3 p) {
  vec2 d = abs(p.xz-uSkyOrigin);
  return 1.0 - smoothstep(645.,690.,max(d.x,d.y));
}
vec3 streetSample(vec2 p) {
  vec4 s = textureLod(uCassaro,(p-uSkyOrigin)/1440.+.5,0.);
  return vec3(s.r, (s.g + (1.-s.a)*256.)*63.75-32., s.b*63.75);
}
// Roof-height samples give a blurred silhouette, not a second render of the scene.
float skyline(vec3 p, vec3 ray) {
  vec2 dir = ray.xz / max(0.12,length(ray.xz));
  vec3 nearRoof = streetSample(p.xz + dir*9.0);
  vec3 farRoof = streetSample(p.xz + dir*25.0);
  float slope = max((nearRoof.b + nearRoof.g - p.y)/9.0,
                    (farRoof.b + farRoof.g - p.y)/25.0);
  return smoothstep(-0.12,0.12,ray.y/max(0.12,length(ray.xz))-max(0.0,slope));
}`;

export function cassaroVehicle(sh) {
  if (!CASSARO) return;
  sh.uniforms.uCassaro = sky;
  sh.uniforms.uSkyOrigin = origin;
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + field)
    .replace('vec3 vehE = vehEnv();', `vec3 vehE = vehEnv();
      vec3 carP = cameraPosition - vViewPosition * mat3(viewMatrix);
      float area = skyWeight(carP)*(1.0-smoothstep(24.,60.,length(vViewPosition)));
      if (area > 0.) {
        float sky = skyline(carP, vehR);
        vec3 stone = uVehEnv[1].rgb * vec3(.46,.36,.29) * (.55+.45*max(0.,vehR.y));
        vehE = mix(vehE, mix(stone,vehE,sky), area*smoothstep(-.24,.0,vehR.y));
        vehW = mix(vehW, min(.65,vehW*1.55+.12),area*vehT*(1.-vehC));
        vehG = mix(vehG,.78,area*vehT*(1.-vehC));
      }`);
}

// Runs after the standard night and rain hooks. Only the tagged street, wall and
// landmark materials participate. RG is a tangent slope, B is material variation.
export function cassaroSurface(sh, kind) {
  if (!CASSARO || !kind) return;
  const road = ['asphalt', 'paving', 'raised'].includes(kind);
  const facade = kind === 'facade';
  sh.uniforms.uCassaro = sky;
  sh.uniforms.uSkyOrigin = origin;
  // Resolve the material once per mesh. Asphalt must never sample slab joints,
  // including the second, larger-scale sample used for rain.
  const stone = kind === 'paving' || kind === 'raised';
  sh.uniforms.uRelief = map(stone ? 'basole' : 'grain');
  const decl = field + '\nuniform sampler2D uRelief;\n';
  const paving = `
    vec2 corso = mat2(.892,.452,-.452,.892)*(cp.xz-vec2(17.5,4.));
    vec3 detailSample = texture(uRelief,corso/${stone ? (kind === 'raised' ? '3.2' : '4.0') : '2.4'}).rgb;
    float paved = ${stone ? '1.' : '0.'};
    float polish = smoothstep(.24,.52,detailSample.b);
    vec2 tilt = mat2(.892,-.452,.452,.892)*(detailSample.rg-.5);
    float damp = 0.;
    if (uWet > .001) damp = uWet * smoothstep(.18,.8,texture(uRelief,corso/21.).b);
    normal = normalize(normal + mat3(viewMatrix)*vec3(tilt.x,0.,tilt.y)*nearK*(.83-.47*damp));
    vec3 baseStone = mix(diffuseColor.rgb,vec3(.255,.237,.207),paved*.66);
    diffuseColor.rgb = mix(diffuseColor.rgb,baseStone*clamp(1.+(detailSample.b-.5)*1.65,.36,1.45)*(.91-.26*damp),nearK);
    roughnessFactor = mix(roughnessFactor,mix(.91,.58,polish*paved)-.37*damp,nearK);
    if (damp > .01) {
      vec3 ray = reflect(normalize(cp-cameraPosition),normal*mat3(viewMatrix));
      float fresnel = pow(1.-clamp(ray.y,0.,1.),3.);
      float gap = skyline(cp,ray);
      float glint = (.02+.38*gap)*fresnel*damp*polish*nearK;
      totalEmissiveRadiance += glint*mix(vec3(.66,.75,.83),vec3(.16,.14,.18),uNightK.x);
    }`;
  const masonry = `
    vec2 uv = vec2(abs(cn.x)>abs(cn.z) ? cp.z : cp.x, cp.y);
    if(abs(cn.y)>.7) uv = cp.xz;
    vec3 grit = texture(uRelief,uv/2.85).rgb;
    float stain = texture(uRelief,uv*vec2(.24,.058)).b;
    float base = (1.-smoothstep(.04,1.1+stain,above))*wall;
    float glass = 0.;
    ${facade ? `
    glass = (1.-smoothstep(.13,.19,lum))*step(tc.r*1.35,tc.b)*step(tc.g*1.06,tc.b)*wall;
    if (glass>.01) {
      vec3 ray = reflect(normalize(cp-cameraPosition),cn);
      float sky = uNightK.x < .99 ? skyline(cp,ray) : 0.;
      float curtain = smoothstep(.18,.31,abs(fract(vTileUv.x+ray.x*.04)-.5));
      float blind = .53+.47*smoothstep(.34,.4,fract(vTileUv.y));
      totalEmissiveRadiance += glass*nearK*(1.-uNightK.x)*blind*
        mix(vec3(.036,.029,.021),vec3(.17,.23,.31),sky)*(1.-.52*curtain);
      winGlow *= mix(1.,blind*(1.-.6*curtain),glass*nearK);
    }` : ''}
    float k = nearK*(1.-glass);
    vec3 tangent = abs(cn.x)>abs(cn.z) ? vec3(0,0,1) : vec3(1,0,0);
    normal = normalize(normal + mat3(viewMatrix)*(tangent*(grit.r-.5)+vec3(0,grit.g-.5,0))*.66*k*wall);
    vec3 tint = mix(vec3(1.),vec3(.68,.62,.56),base);
    diffuseColor.rgb *= mix(vec3(1.),tint*clamp(1.+.95*(grit.b-.5)+.52*(stain-.5),.6,1.38),k);
    roughnessFactor = mix(roughnessFactor,.38,nearK*glass);`;
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n'+decl)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    vec3 cp = cameraPosition - vViewPosition * mat3(viewMatrix);
    float nearK = skyWeight(cp)*(1.-smoothstep(36.,84.,length(vViewPosition)));
    vec3 ambientK = vec3(1.);
    if (nearK > 0.) {
      vec3 cn = normal * mat3(viewMatrix);
      float wall = 1.-abs(cn.y);
      vec3 localSky = streetSample(cp.xz+cn.xz*1.25);
      float above = max(0.,cp.y-localSky.g);
      float openSky = mix(localSky.r,1.,smoothstep(1.,22.,above));
      float contact = (1.-smoothstep(.0,.46,above))*wall;
      ambientK = mix(vec3(1.),mix(vec3(.54,.59,.68),vec3(1.08),sqrt(openSky))*(1.-.39*contact),nearK);
      ${sh.uniforms.gMask && kind === 'raised' ? `
        // Keep ambient light and the contact shadow on the lawn. Stone
        // normals, tint and puddles belong only to the pavement.
        float stoneK = nearK * (1. - gk);
        if (stoneK > 0.) { ${paving.replaceAll('nearK', 'stoneK')} }` : road ? paving : masonry}
    }`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.indirectDiffuse *= ambientK;
      reflectedLight.indirectSpecular *= ambientK;`);
  if (road) {
    sh.uniforms.uFootprint = footprint;
    sh.uniforms.uForward = forward;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec4 uFootprint;
      uniform vec2 uForward;`)
      .replace('#include <opaque_fragment>', `
        if (nearK > 0.) {
          outgoingLight *= mix(vec3(1.),vec3(.52,.66,.83),nearK*uNightK.x);
          if (uFootprint.z > 0.) {
            vec2 delta = cp.xz-uFootprint.xy;
            vec2 q = vec2(dot(delta,vec2(uForward.y,-uForward.x)),dot(delta,uForward))*uFootprint.zw;
            outgoingLight *= 1.-.78*nearK*(1.-smoothstep(.06,.92,length(max(abs(q)-.55,0.))));
          }
        }
        #include <opaque_fragment>`);
  }
}

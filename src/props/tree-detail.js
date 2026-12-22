// A detail texture for the trees: one small tiling canvas of leaf-sized dabs, sampled in world space from two sides, multiplied into the
// vertex colour. It breaks the flat facets of a crown into clusters of leaves and the bark into mottled patches, at the price of two texture reads per pixel of a tree and no geometry.
// It fades out with distance (where a texel is smaller than a pixel it is only noise). Used by the tree materials of src/props/props.js and src/city/world.js (the woods and the street trees of the tiles).
import { paintSprays } from './tree-accent.js';
import { paintBark } from './tree-bark.js';
import * as THREE from 'three';
import { freeCanvas } from '../render/texture-engine.js';

let tex = null;
// The trees near the lens fade out (the owner, 8 Dec: a crown right in front of the camera hides the street). Two tests, both in the shader, with a 4 x 4 ordered dither (no blending, no sorting,
// and the shadow pass keeps the whole tree): within NEAR metres of the camera, and in the line of sight from the camera to the lapa (FOCUS, set every frame by src/main.js; y below -1e4 = none).
const FOCUS = { value: new THREE.Vector3(0, -1e5, 0) };
export function setTreeFocus(x, y, z) { FOCUS.value.set(x, y, z); }
function detailTexture() {
  if (tex || typeof document === 'undefined') return tex;
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const paint = g => {   // (again after a lost context: the canvas goes once the picture is on the GPU)
  let s = 12345; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  g.fillStyle = '#808080'; g.fillRect(0, 0, N, N);
  const dab = (x, y, rx, ry, a, v) => {
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.fill();
    // Opposing leaves and a brighter folded blade. Bake into the existing
    // single-channel tile so woods and garden shrubs share the same cost.
    if (rx < 14) {
      g.beginPath();
      g.ellipse(-rx*.28, -ry*.9, rx*.63, ry*.51, .69, 0, 7);
      g.fill(); g.beginPath();
      g.ellipse(rx*.26, ry*.88, rx*.68, ry*.48, -.8, 0, 7);
      g.fill();
      const hi = Math.min(255,v+32);
      g.fillStyle = `rgb(${hi},${hi},${hi})`;
      g.beginPath(); g.moveTo(-rx,0); g.quadraticCurveTo(0,-ry*1.75,rx,0); g.fill();
    }
    g.restore();
  };
  for (let layer = 0; layer < 3; layer++) {   // big soft patches first, then leaf dabs, then fine specks: three scales so it reads at every distance
    const n = [40, 150, 330][layer], sz = [44, 20, 8][layer], spread = [46, 64, 80][layer];
    for (let i = 0; i < n; i++) {
      const x = rnd() * N, y = rnd() * N, rx = sz * (0.6 + 0.8 * rnd()), ry = rx * (0.35 + 0.3 * rnd()), a = rnd() * 3.1416, v = 128 + (rnd() - 0.5) * 2 * spread + (rnd() < 0.18 ? -45 : 0);
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) if (x + ox > -sz * 2 && x + ox < N + sz * 2 && y + oy > -sz * 2 && y + oy < N + sz * 2) dab(x + ox, y + oy, rx, ry, a, Math.max(30, Math.min(230, v)));
    }
  }
  };
  paint(cv.getContext('2d'));
  tex = new THREE.CanvasTexture(cv); tex.format = THREE.RedFormat; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 2; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  return freeCanvas(tex, paint, false);
}


// The leaf atlas: one 1024 x 512 canvas painted here in code, eight cells of 256 px (4 across, 2 down). 0: broad lobed leaves (the plane), 1: small oval leaves in clusters (holm oak, citrus, carob, olive,
// oleander, jacaranda), 2: tufts of needles (the pines), 3: big glossy oval leaves (the ficus), 4: a feather palm frond seen flat (the Canary date palm: a rachis down the middle and narrow leaflets on both
// sides, base at the bottom), 5: bark, 6: palm scars, 7: fruit and flowers around the white centre for solid surfaces. Ordinary leaves are grey with alpha: the vertex colour of a card is multiplied
// by them, so one atlas serves every species. Leaves behind are painted darker than the ones in front, so a single card already has depth.
let atlas = null;
export const ATLAS_W = 1024, ATLAS_H = 512;
export function leafAtlas() {
  if (atlas || typeof document === 'undefined') return atlas;
  const H = 256, cv = document.createElement('canvas'); cv.width = ATLAS_W; cv.height = ATLAS_H;
  const paint = g => {
  let s = 777; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  g.clearRect(0, 0, ATLAS_W, ATLAS_H);
  paintBark(g);
  paintSprays(g);
  const grey = v => { const q = Math.max(0, Math.min(255, Math.round(v * 255))); return `rgb(${q},${q},${q})`; };
  const cellXY = c => [(c % 4) * H, Math.floor(c / 4) * H];
  const leaf = (x, y, a, L, v, lobed, wide = 0.3) => {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = grey(v); g.beginPath();
    if (lobed) {   // five pointed lobes round a centre: the maple-like outline of a plane leaf
      const w = L * 0.5;
      g.moveTo(0, 0);
      for (let k = 0; k <= 5; k++) { const t = -1.25 + 2.5 * k / 5, rr = k === 0 || k === 5 ? 0.55 : k === 2 || k === 3 ? 1.0 : 0.85; g.lineTo(Math.cos(t) * L * rr, Math.sin(t) * w * 1.6 * rr); const t2 = t + 1.25 / 5; if (k < 5) g.lineTo(Math.cos(t2) * L * 0.5, Math.sin(t2) * w * 0.9); }
      g.closePath();
    } else { g.moveTo(0, 0); g.quadraticCurveTo(L * 0.45, -L * wide, L, 0); g.quadraticCurveTo(L * 0.45, L * wide, 0, 0); }
    // Fold at the midrib, with palmate veins on planes and finer
    // secondary veins on the glossy ficus leaves. Keep the same outline.
    const spread = L*(lobed ? .52 : wide*.48);
    const light = g.createLinearGradient(0,-spread,0,spread);
    for(const [t,k] of [[0,.94],[.46,1.17],[.51,.81],[1,1.02]]) light.addColorStop(t,grey(v*k));
    g.fillStyle=light; g.fill();
    if (L>25) {
      g.save();g.clip();g.strokeStyle=grey(v*1.16);g.lineWidth=.85;
      g.beginPath();
      for (let j=1;j<5;j++) for(const sign of [-1,1]) {
        g.moveTo(lobed?0:j*L*.15,0);
        g.lineTo(lobed?L*(1-j*.14):L*(j*.15+.18),sign*spread*(lobed?j*.33:.85));
      }
      g.stroke();g.restore();
    }
    g.strokeStyle = grey(Math.min(1, v * 1.18)); g.lineWidth = Math.max(0.6, L * 0.04); g.beginPath(); g.moveTo(L * 0.05, 0); g.lineTo(L * 0.85, 0); g.stroke();   // the midrib catches the light
    g.restore();
  };
  const twig = (x0, y0, x1, y1, w) => { g.strokeStyle = grey(0.32); g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  // cells 0, 1, 3: a spray of twigs from the bottom middle, leaves along them, the back layer dark and the front one light (the glossy ficus leaves get a bright sheen on the front layer)
  for (const [cell, lobed, nLeaf, Lmin, Lmax, wide] of [[0, true, 26, 30, 46, 0.3], [1, false, 70, 18, 30, 0.3], [3, false, 34, 34, 52, 0.36]]) {
    const [ox, oy] = cellXY(cell), cx = ox + H / 2, cy = oy + H / 2;
    g.save(); g.beginPath(); g.rect(ox + 2, oy + 2, H - 4, H - 4); g.clip();
    const tips = [];
    for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * 0.5 + (rnd() - 0.5) * 0.3, L = H * (0.3 + 0.12 * rnd()); const x1 = cx + Math.cos(a) * L, y1 = cy + 40 + Math.sin(a) * L; twig(cx, oy + H - 12, x1, y1, 3.2); tips.push([cx, oy + H - 12, x1, y1]); }
    for (let layer = 0; layer < 3; layer++) {
      for (let i = 0; i < nLeaf / 3; i++) {
        const t = tips[Math.floor(rnd() * tips.length)], f = 0.25 + 0.75 * rnd(), x = t[0] + (t[2] - t[0]) * f, y = t[1] + (t[3] - t[1]) * f, base = Math.atan2(t[3] - t[1], t[2] - t[0]);
        const a = base + (rnd() < 0.5 ? -1 : 1) * (0.5 + 0.9 * rnd()), L = Lmin + (Lmax - Lmin) * rnd(), v = [0.5, 0.72, 0.92][layer] + (rnd() - 0.5) * 0.14 + (cell === 3 && layer === 2 && rnd() < 0.4 ? 0.08 : 0);
        if (Math.hypot(x + Math.cos(a) * L - cx, y + Math.sin(a) * L - cy) > H * 0.5) continue;
        leaf(x, y, a, L, v, lobed, wide);
      }
    }
    g.restore();
  }
  { // cell 2: needle tufts, bundles of thin strokes fanning from short twigs
    const [ox, oy] = cellXY(2), cx = ox + H / 2;
    g.save(); g.beginPath(); g.rect(ox + 2, oy + 2, H - 4, H - 4); g.clip(); g.lineCap = 'round';
    for (let layer = 0; layer < 3; layer++) for (let k = 0; k < 9; k++) {
      const bx = cx + (rnd() - 0.5) * H * 0.55, by = oy + H * (0.3 + 0.45 * rnd()), v = [0.5, 0.72, 0.92][layer];
      twig(cx + (bx - cx) * 0.3, oy + H - 14, bx, by, 2.2);
      for (let j = 0; j < 22; j++) { const a = -Math.PI / 2 + (rnd() - 0.5) * 2.6, L = 26 + 26 * rnd(); g.strokeStyle = grey(v + (rnd() - 0.5) * 0.15); g.lineWidth = 2 + rnd(); g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + Math.cos(a)*L*.52, by + Math.sin(a)*L*.64, bx + Math.cos(a)*L, by + Math.sin(a)*L); g.stroke(); }
    }
    g.restore();
  }
  { // cell 4: a feather frond, base at the bottom of the cell and tip at the top: a rachis up the middle, narrow leaflets angled forward on both sides, longest in the middle of the frond
    const [ox, oy] = cellXY(4), cx = ox + H / 2;
    g.save(); g.beginPath(); g.rect(ox + 1, oy + 1, H - 2, H - 2); g.clip(); g.lineCap = 'round';
    for (let i = 0; i < 32; i++) {
      const t = i / 32, y = oy + H - 4 - t * (H - 10), L = (H * 0.47) * Math.sin(Math.PI * (0.08 + 0.9 * t)) * (0.85 + 0.25 * rnd());
      for (const sg of [-1, 1]) { g.strokeStyle = grey((sg > 0 ? 0.85 : 0.68) + (rnd() - 0.5) * 0.18); g.lineWidth = 2.6 - 1.2 * t; const a = sg * (0.55 + 0.25 * rnd()); g.beginPath(); g.moveTo(cx, y); g.quadraticCurveTo(cx + Math.sin(a)*L*.56, y - Math.cos(a)*L*.42, cx + Math.sin(a)*L, y - Math.cos(a)*L*.55); g.stroke(); }
    }
    g.strokeStyle = grey(0.7); g.lineWidth = 4; g.beginPath(); g.moveTo(cx, oy + H - 2); g.lineTo(cx, oy + 6); g.stroke();
    g.restore();
  }
  };
  paint(cv.getContext('2d'));
  atlas = new THREE.CanvasTexture(cv); atlas.colorSpace = THREE.NoColorSpace; atlas.anisotropy = 2; atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.name = 'leaves';
  return freeCanvas(atlas, paint, false);
}

// the wind: src/main.js (or anyone) moves treeWind.value on, in seconds; the crowns sway a few centimetres and the leaf cards flutter
export const treeWind = { value: 0 };

// strength: how far the dabs pull the colour (0 none, 1 full); the mean is kept at 1 so the trees do not get darker or lighter overall
export function treeDetail(mat, strength = 0.85) {
  const t = detailTexture(); if (!t) return mat;
  const la = leafAtlas(); if (la) { mat.map = la; mat.alphaTest = 0.5; }
  mat.onBeforeCompile = function (sh) {
    sh.uniforms.tBark = { value: la }; sh.uniforms.tDetail = { value: t }; sh.uniforms.uDetail = { value: strength }; sh.uniforms.uWind = treeWind; sh.uniforms.uFocus = FOCUS; sh.uniforms.uLodA = (this.userData.lodA ||= { value: 1 });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTP; varying vec2 vWood; uniform float uWind; ')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      {   // wind: the whole crown sways with height (a slow swing, its phase from where the tree stands), the leaf cards (uv outside the opaque cell) flutter a little faster
        vWood = uv;
        vec3 o0 = vec3(0.0);
        #ifdef USE_INSTANCING
          o0 = instanceMatrix[3].xyz;
        #endif
        float ph = dot(o0.xz, vec2(0.13, 0.17)), hh = smoothstep(1.5, 9.0, transformed.y), leafy = 0.0;
        #ifdef USE_MAP
          leafy = (vMapUv.x < 0.25 || vMapUv.y > 0.5) ? 1.0 : 0.0;
        #endif
        transformed.xz += hh * 0.07 * vec2(sin(uWind * 1.1 + ph), cos(uWind * 0.9 + ph * 1.3));
        transformed += leafy * 0.035 * sin(uWind * 4.3 + dot(transformed, vec3(1.7, 2.3, 1.9))) * vec3(0.6, 1.0, 0.6);
      }
      vec4 tw = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        tw = instanceMatrix * tw;
      #endif
      vTP = (modelMatrix * tw).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTP; varying vec2 vWood; uniform sampler2D tBark; uniform float uLodA; uniform sampler2D tDetail; uniform float uDetail; uniform vec3 uFocus;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
      {   // keep the cut-out leaves from thinning into nothing far away (the mipmaps average the alpha down): scale the alpha up with the mip level, then sharpen the edge to about one pixel
        vec2 tsz = vMapUv * vec2(1024.0, 512.0); float lod = max(0.0, 0.5 * log2(max(dot(dFdx(tsz), dFdx(tsz)), dot(dFdy(tsz), dFdy(tsz)))));
        diffuseColor.a *= 1.0 + lod * 0.28;
        if (vMapUv.x < 0.25 || vMapUv.y > 0.5) {   // a leaf card seen edge-on is a streak, not leaves: fade it out as it turns away (its true facing from the screen-space derivatives of the position)
          vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          diffuseColor.a *= smoothstep(0.1, 0.38, abs(dot(fn, normalize(vViewPosition))));
        }
        // A hard cut at 0.5 gives the same result before and after sharpening.
        #ifdef ALPHA_TO_COVERAGE
          diffuseColor.a = clamp((diffuseColor.a - 0.5) / max(fwidth(diffuseColor.a), 0.0001) + 0.5, 0.0, 1.0);
        #endif
      }
      #endif`)
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
      {
        vec3 delta = vTP - cameraPosition;
        float dist = length(delta);
        float keep = smoothstep(3.5, 8.0, dist);   // right at the lens
        keep = min(keep, uLodA);   // a level of detail that is fading in (src/props/props.js): dithered in over a few tenths of a second, never by distance, so a parked camera sees it still
        if (uFocus.y > -1e4) {   // between the camera and the lapa
          vec3 ab = uFocus - cameraPosition; float l2 = max(dot(ab, ab), 1e-3), tt = dot(delta, ab) / l2;
          if (tt > 0.0 && tt < 0.92) keep = min(keep, smoothstep(1.4, 3.2, distance(vTP, cameraPosition + ab * tt)));
        }
        if (keep < 0.999) {
          vec2 q1 = floor(gl_FragCoord.xy), q2 = floor(q1 * 0.5);
          float b = fract(dot(q2, vec2(0.5, q2.y * 0.75))) * 0.25 + fract(dot(q1, vec2(0.5, q1.y * 0.75))) + 0.03125;   // a 4 x 4 Bayer threshold
          if (keep < b) discard;
        }
        // The card material has already sampled the bark in map_fragment.
        // Opaque-only models have no map or alpha test. Fetch just the bark
        // on their trunks, skipping the two overlapping crown detail reads.
        if (vWood.y < .5 && vWood.x > .25 && vWood.x < .75) {
          #ifndef USE_MAP
            diffuseColor.rgb *= texture2D(tBark, vWood).rgb;
          #endif
          diffuseColor.rgb *= 1.23;
        } else if (dist < 190.0) {
          float d1 = texture2D(tDetail, vTP.xz * 0.2 + vTP.y * 0.09).r;
          float d2 = texture2D(tDetail, (vTP.xy + vTP.zy) * 0.32 + 0.37).r;
          float fade = 1.0 - smoothstep(70.0, 190.0, dist);
          diffuseColor.rgb *= mix(1.0, clamp(d1 + d2, 0.25, 1.9), uDetail * fade);
        }
      }`);
  };
  mat.customProgramCacheKey = () => 'treedetail3-bark';
  return mat;
}

// Only the cloth uses this material. Keep the table, its goods and the
// shadow pass opaque. Reuse the tree focus without a raycast or extra pass.
export function canopyFade(material) {
  material.customProgramCacheKey=()=> 'street-canopy-v1';
  material.onBeforeCompile=sh=>{
    sh.uniforms.uFocus=FOCUS;
    sh.vertexShader='varying vec3 vCloth;\n'+sh.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      vec4 cloth=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        cloth=instanceMatrix*cloth;
      #endif
      vCloth=(modelMatrix*cloth).xyz;`);
    sh.fragmentShader='varying vec3 vCloth; uniform vec3 uFocus;\n'+sh.fragmentShader.replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
      if(uFocus.y > -1e4) {
        vec3 ray=uFocus-cameraPosition, v=vCloth-cameraPosition;
        float t=clamp(dot(v,ray)/max(dot(ray,ray),.001),0.,1.);
        float keep=min(smoothstep(1.,3.6,length(v)),smoothstep(1.15,2.7,length(v-t*ray)));
        if(keep<.999) {
          vec2 q=floor(gl_FragCoord.xy), p=floor(q*.5);
          float b=fract(dot(p,vec2(.5,p.y*.75)))*.25+fract(dot(q,vec2(.5,q.y*.75)))+.03125;
          if(keep<b)discard;
        }
      }`);
  };
  return material;
}

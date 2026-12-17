// A tile at low detail gets a stand-in for each mapped tree plus representative
// street rows, parks and woods. One opaque cutout draw, using the near models
// photographed by tools/textures/treefar.mjs. src/city/world.js fades them away
// as soon as that tile's actual trees stand. Keep the GL resources tile-local
// except the single shared atlas.
import { WOOD_STEP, WOOD_SPECIES, woodRate, woodX, woodZ, woodDensity, woodScale, woodKind } from './tree-wood.js';
import { portraits } from './tree-portraits.js';
import { hash01, speciesFor } from './species.js';
import { onPellegrino } from '../landmarks/lmc-out-pins-centro.js';
import { plantingMask } from './planting-mask.js';
import { channelClearance } from './channel-clearance.js';
import { treeCleared } from './tree-clear.js';
import { assetUrl } from '../core/asset-url.js';
import * as THREE from 'three';
import { pairs, inPoly, groundY } from '../core/core.js';
import { sliceOver } from '../core/slice.js';
import { crossingGap, carriageway, TRUNK_CLEAR } from './tree-road.js';

const T = 500, CAP = 260, NEAR_OUT = 40, NEAR_IN = 70;
const hash = (x, z, k) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
const MIX = {
  main: [['plane', 36], ['ficus', 22], ['carob', 16], ['stone', 8], ['holm', 6], ['palm', 12]], town: [['ficus', 24], ['carob', 22], ['citrus', 22], ['plane', 14], ['olive', 8], ['palm', 10]],
  edge: [['plane', 14], ['carob', 22], ['stone', 16], ['aleppo', 14], ['olive', 14], ['ficus', 10], ['holm', 10]], open: [['stone', 24], ['aleppo', 24], ['olive', 22], ['carob', 16], ['holm', 14]], fast: [['stone', 70], ['aleppo', 12], ['holm', 8], ['carob', 10]],
};
const pickMix = (mix, u) => { let s = 0; for (const m of mix) s += m[1]; u *= s; for (const m of mix) { if ((u -= m[1]) < 0) return m[0]; } return mix[0][0]; };
const STREET = { primary: [11, 0.75], secondary: [11, 0.75], tertiary: [11, 0.7], unclassified: [12, 0.5], residential: [12, 0.5], living_street: [14, 0.3], service: [18, 0.12] };   // [spacing, chance], as the props job
const OLD_ZONES = new Set(['corso', 'roma', 'old', 'alberg', 'kalsa', 'centro', 'politeama', 'viaLib', 'sacco', 'avenue', 'calat', 'fiera', 'resut', 'stazione', 'porto']);
const CANOPY = [[/Ruggero Settimo|^Viale Lazio$|Imperatore Federico/, 'plane', 1.55], [/^Viale Michelangelo$/, 'plane', 1.55], [/Ernesto Basile/, 'plane', 1.15], [/Filippo Paruta/, 'plane', 1.55], [/Domenico Costantino/, 'ficus', 1.1], [/Regione Siciliana/, 'stone', 1.15]];
const AVENUE = /^(Via|Viale) della Libertà$/, FRONT = /Regina Elena|Lungomare|Foro Italico|Piano di Gallo|Viale Marina|Lido/;

// [portrait slot, nominal crown radius, nominal height]. Match the mapped
// tree sizing in props.js. Nominal dimensions differ from the full extent
// of each portrait (the outermost sprays and the tips of palm fronds).
const TYPES = {
  stone: [0,4.5,11], aleppo: [2,2.6,8.5], holm: [3,4.8,8.5],
  plane: [4,4,11], bare: [6,3.4,7], ficus: [7,4.8,9], carob: [8,3.4,6],
  olive: [8,3.4,6], citrus: [9,1.8,4.5], oleander: [10,1,2],
  wash: [12,2.5,9], canary: [14,2.5,7.5], palm: [14,2.5,7.5],
};
const isPalm = s => s === 'wash' || s === 'canary' || s === 'palm';
let MAT = null;
const ready = { value: 0 };
function material() {
  if (MAT) return MAT;
  const map = typeof document === 'undefined' ? new THREE.Texture() :
    new THREE.TextureLoader().load(assetUrl('textures/sprites/treefar.webp'), () => { ready.value = 1; });
  map.colorSpace = THREE.SRGBColorSpace;
  return MAT = new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.26 });
}
// Keep the foot on the ground and the crown upright. At steep camera pitches
// progressively tip the card towards the screen so it never goes edge-on.
// Mirroring only the UVs leaves the winding stable. A 16px guard and capped
// mip level isolate each portrait at the horizon.
function tileMaterial(fade) {
  const m = material().clone();
  m.onBeforeCompile = sh => {
    sh.uniforms.uFade = fade;
    sh.uniforms.uAtlasReady = ready;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 foot; attribute vec2 span; attribute float portrait; varying float vKeep; uniform float uFade; uniform float uAtlasReady;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        float slot = mod(portrait, 16.0);
        vec2 cell = vec2(mod(slot, 4.0), floor(slot * 0.25));
        vec2 xy = vec2(portrait >= 16.0 ? 1.0 - uv.x : uv.x, uv.y);
        vMapUv = (cell + 0.125 + 0.75 * xy) * 0.25;`)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
        transformedNormal = viewMatrix[1].xyz;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = foot + position * span.xyx;')
      .replace('#include <project_vertex>', `
        vec4 root = modelViewMatrix * vec4(foot, 1.);
        vec3 up = normalize(mix(viewMatrix[1].xyz, vec3(0., 1., 0.), smoothstep(.55, .98, abs(viewMatrix[1].z))));
        vec3 right = normalize(vec3(up.y, -up.x, 0.));
        vec4 mvPosition = root + vec4(right * position.x * span.x + up * position.y * span.y, 0.);
        gl_Position = projectionMatrix * mvPosition;
        vKeep = uFade * uAtlasReady * smoothstep(${NEAR_OUT.toFixed(1)}, ${NEAR_IN.toFixed(1)}, length(root.xyz));
        if (vKeep == 0.) gl_Position = vec4(2., 2., 2., 1.);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vKeep;')
      .replace('#include <map_fragment>', `
        vec2 dx = clamp(dFdx(vMapUv), -.022, .022);
        vec2 dy = clamp(dFdy(vMapUv), -.022, .022);
        diffuseColor *= textureGrad(map, vMapUv, dx, dy);
      `)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vKeep < 0.999) {
          vec2 q1 = floor(gl_FragCoord.xy), q2 = floor(q1 * 0.5);
          float b = fract(dot(q2, vec2(0.5, q2.y * 0.75))) * 0.25 + fract(dot(q1, vec2(0.5, q1.y * 0.75))) + 0.03125;
          if (vKeep < b) discard;
        }`);
  };
  m.customProgramCacheKey = () => 'treefar-portrait';
  return m;
}

// a generator (stepped by the tile's build slices): returns a Group holding one instanced mesh, or null when the tile plants nothing
export function* buildFarTrees(t, zoneAt, tileData = null) {
  const d = t.data; if (!d) return null;
  const x0 = t.i * T, z0 = t.j * T, x1 = x0 + T, z1 = z0 + T, inT = (x, z) => x >= x0 && x < x1 && z >= z0 && z < z1;
  const out = [];   // x, z, crown radius, crown height, species
  // the houses: a tree does not stand in one
  const BC = 30, bg = new Map();
  for (const b of d.buildings || []) {
    const pts = pairs(b.p); let a0 = 1e9, c0 = 1e9, a1 = -1e9, c1 = -1e9;
    for (const p of pts) { if (p[0] < a0) a0 = p[0]; if (p[0] > a1) a1 = p[0]; if (p[1] < c0) c0 = p[1]; if (p[1] > c1) c1 = p[1]; }
    const e = { pts, x0: a0, z0: c0, x1: a1, z1: c1 };
    for (let cx = Math.floor(a0 / BC); cx <= Math.floor(a1 / BC); cx++) for (let cz = Math.floor(c0 / BC); cz <= Math.floor(c1 / BC); cz++) { const k = cx * 100003 + cz; let l = bg.get(k); if (!l) bg.set(k, l = []); l.push(e); }
    if (sliceOver()) yield;
  }
  const inBld = (x, z) => { const l = bg.get(Math.floor(x / BC) * 100003 + Math.floor(z / BC)); if (!l) return false; for (const e of l) if (x >= e.x0 && x <= e.x1 && z >= e.z0 && z <= e.z1 && inPoly(e.pts, x, z)) return true; return false; };
  // a crown stands over its trunk, and a trunk keeps off the drawn carriageway (src/props/tree-road.js: the tile's asphalt and its neighbours'); a tree that would stand on the road is moved to the kerb side
  // when it is a street row, else left out. The trunk of a tree is taken as 0.5 m, the crown may lean over.
  const nbAsph = []; if (tileData) for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (di || dj) { const o = tileData(t.i + di, t.j + dj); if (o && o.streets && o.streets.asphalt) nbAsph.push(o.streets.asphalt); }
  const cw = carriageway(d.streets && d.streets.asphalt, nbAsph, [x0, z0, x1, z1]), TR = 0.5 + TRUNK_CLEAR, tag = [];
  const inChannel = channelClearance(d);
  const add = (x, z, r, h, sp, src = 'mapped', row = false) => {
    if (!inT(x, z)) return;
    const tr = TR + Math.min(1.5, 0.3 * r);   // (the bigger the crown, the further its centre stays from the asphalt: a 5 m tree right at the kerb is a tree in the road from above)
    if (cw.count && cw.near(x, z, tr)) {
      if (!row) return;
      const [ax, az] = cw.away(x, z, 12); if (!ax && !az) return;
      let k = 0; while (k < 8 && cw.near(x, z, tr)) { x += ax * 0.6; z += az * 0.6; k++; }
      if (k >= 8 || !inT(x, z)) return;
    }
    if (inBld(x, z) || treeCleared(x, z) || inChannel?.(x,z)) return;
    if (isPalm(sp) && onPellegrino(x,z)) { sp = 'stone'; r = 4.5; h = 11; }
    out.push(x, z, r, h, sp); tag.push(src);
  };
  // Match the cell size used by zoneOf in props.js. Street names aren't
  // available for isolated lidar points without a nearest-road search.
  const zones = new Map();
  function zoneFor(x,z) {
    if (!zoneAt) return '';
    const k = Math.floor(x / 40) * 4096 + Math.floor(z / 40);
    let zn = zones.get(k);
    if (zn === undefined) { zn = zoneAt(x,z,'',1e9); zones.set(k,zn); }
    return zn;
  }
  // 1. named trees (including palms) and lidar crowns. Use the same
  // neighbourhood mixtures and scale limits as the full-detail props.
  for (const it of (d.props && d.props.items) || []) if (it.k === 'tree') {
    const { x,z } = it;
    const zn = zoneFor(x,z);
    let sp = speciesFor(x,z,groundY(x,z),zn,it);
    if (sp === 'plane' && Math.hypot(x+795.7,z-576.4)<140) sp='bare';
    const [,r,h] = TYPES[sp];
    const k = !it.r ? .95 : isPalm(sp) && it.h ? Math.max(.6,Math.min(1.6,it.h/h)) : Math.max(.55,Math.min(2.4,it.r/r));
    add(x,z,r*k,h*k,sp);
    if (sliceOver()) yield;
  }
  // 2. Keep two in five positions of the near woodland's 14 m lattice.
  // Test the density and polygon only at those sites. Park and forest
  // polygons can overlap, so claim each accepted lattice point once.
  const planted = new Set();
  for (const a of d.areas || []) {
    if (a.k !== 'green' && a.k !== 'forest' && a.k !== 'orchard' && a.k !== 'olive') continue;
    const pts = pairs(a.p); if (pts.length < 3) continue;
    let bx0 = 1e9, bz0 = 1e9, bx1 = -1e9, bz1 = -1e9; for (const p of pts) { if (p[0] < bx0) bx0 = p[0]; if (p[0] > bx1) bx1 = p[0]; if (p[1] < bz0) bz0 = p[1]; if (p[1] > bz1) bz1 = p[1]; }
    const rate = woodRate(a.k, bx1-bx0, bz1-bz0, t.i, t.j);
    if (rate) {
      const col0 = Math.max(0, Math.floor((bx0-x0)/WOOD_STEP));
      const row0 = Math.max(0, Math.floor((bz0-z0)/WOOD_STEP));
      for (let row=row0; z0+row*WOOD_STEP < Math.min(z1,bz1); row++) {
        const gz = z0+row*WOOD_STEP;
        for (let col=col0; x0+col*WOOD_STEP < Math.min(x1,bx1); col++) {
          const cell = row*64 + col;
          if ((row + col*2) % 5 >= 2 || planted.has(cell)) continue;
          const gx = x0+col*WOOD_STEP, x = woodX(gx,gz), z = woodZ(gx,gz);
          if (!inT(x,z) || woodDensity(x,z) > rate || !inPoly(pts,x,z)) continue;
          planted.add(cell);
          const zone = zoneAt ? zoneAt(x,z,'',1e9) : '';
          const code = WOOD_SPECIES[woodKind(x,z,zone)], [,r,h] = TYPES[code], k = woodScale(x,z);
          add(x,z,r*k,h*k,code,'wood');
        }
        if (sliceOver()) yield;
      }
      continue;
    }
    const sp = a.k === 'green' ? 19 : 12, kind = a.k === 'green' ? 'park' : a.k === 'olive' ? 'olive' : 'citrus';
    for (let gz = Math.max(z0, Math.floor(bz0 / sp) * sp); gz < Math.min(z1, bz1); gz += sp) for (let gx = Math.max(x0, Math.floor(bx0 / sp) * sp); gx < Math.min(x1, bx1); gx += sp) {
      const x = gx + hash(gx, gz, 2) * sp, z = gz + hash(gz, gx, 3) * sp;
      if (hash(x, z, 4) > 0.5 || !inPoly(pts, x, z)) continue;
      // The palms and stone pines are tall; orchards stay low.
      const hill = groundY(x,z) > 90, u = hash(x,z,5);
      const code = kind === 'park' ? (hill ? u < .6 ? 'aleppo' : 'carob' : u < .5 ? 'holm' : u < .75 ? 'stone' : 'carob') : hill ? 'olive' : kind;
      const [,r,h] = TYPES[code], k = .82 + .35 * hash(z,x,6);
      add(x,z,r*k,h*k,code,'area-' + a.k);
    }
    if (sliceOver()) yield;
  }
  // 3. the rows of the tile data
  for (const a of (d.props && d.props.areas) || []) {
    if (a.k !== 'tree_row') continue;
    const p = pairs(a.p);
    for (let i = 0; i < p.length - 1; i++) { const L = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); for (let s = 2; s < L; s += 11) add(p[i][0] + (p[i + 1][0] - p[i][0]) * s / L, p[i][1] + (p[i + 1][1] - p[i][1]) * s / L, 5, 9, 'plane', 'tree_row', true); }
  }
  // 4. along the streets
  const street = [];
  for (const r of d.roads || []) {
    if (r.br || r.tn || r.j === 'roundabout' || !r.p || r.p.length < 4) continue;
    const nm = r.n || '', lib = AVENUE.test(nm), front = FRONT.test(nm) && (r.k === 'primary' || r.k === 'secondary' || r.k === 'tertiary'), can = !lib && !front ? CANOPY.find(c => c[0].test(nm)) : null, cl = STREET[r.k];
    if (!lib && !front && !can && !cl) continue;
    const p = pairs(r.p), mid = p[p.length >> 1], zn = zoneAt ? zoneAt(mid[0], mid[1], '', 1e9) : '';
    const old = Math.hypot(mid[0], mid[1]) < 2000 || OLD_ZONES.has(zn);
    if (!lib && !front && !can && old) continue;   // the centre and its belts have the trees of their own rules
    const fast = (r.ms || 0) >= 60;
    const mix = fast ? MIX.fast : zn && !OLD_ZONES.has(zn) && Math.hypot(mid[0], mid[1]) < 6000 ? (r.k === 'residential' || r.k === 'unclassified' || r.k === 'living_street' || r.k === 'service' ? MIX.town : MIX.main) : MIX.open;
    const step = lib ? 21 : front ? 26 : can ? 22 : cl[0] * 1.8, chance = lib || front || can ? 1 : cl[1] * (fast ? 0.7 : 1), half = (r.w || 6) / 2;
    const scale = lib ? 1.45 : can ? can[2] : front ? 0.8 : 1.05;
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 3) continue;
      const nx = -dz / L, nz = dx / L;
      for (let s = step * (0.3 + 0.7 * hash(a[0], a[1], 7)); s < L; s += step) {
        const cx = a[0] + dx * s / L, cz = a[1] + dz * s / L;
        for (const sg of [1, -1]) {
          if (hash(cx, cz, sg + 11) > chance) continue;
          const off = half + (fast ? 3.5 : 2.2), x = cx + nx * sg * off, z = cz + nz * sg * off;
          const sp = lib || can ? can ? can[1] : 'plane' : front ? 'palm' : pickMix(mix, hash(x, z, 5));
          const [,r,h] = TYPES[sp], k = scale * (.9 + hash(x,z,9) * .25);
          street.push(x,z,r*k,h*k,sp);
        }
      }
    }
    if (sliceOver()) yield;
  }
  // thin the street rows evenly when they would fill more than the cap
  const room = Math.max(0, CAP - out.length / 5), n5 = street.length / 5, keep = n5 > room ? room / n5 : 1;
  for (let i = 0; i < street.length; i += 5) { if (keep < 1 && hash(street[i], street[i + 1], 13) > keep) continue; add(street[i], street[i + 1], street[i + 2], street[i + 3], street[i + 4], 'street-row', true); }
  let n = out.length / 5; if (!n) return null;
  if (n > CAP + 120) { const sk = (CAP + 120) / n; const o2 = [], t2 = []; for (let i = 0; i < out.length; i += 5) if (hash(out[i], out[i + 1], 17) < sk) { o2.push(out[i], out[i + 1], out[i + 2], out[i + 3], out[i + 4]); t2.push(tag[i / 5]); } out.length = 0; out.push(...o2); tag.length = 0; tag.push(...t2); n = out.length / 5; }
  // Filter after thinning so a corrected field doesn't reshuffle trees
  // elsewhere in the tile. Compact the existing arrays without allocation.
  const noPlants = plantingMask(d,x0,z0);
  const onCrossing = crossingGap(d,cw,[x0,z0,x1,z1]);
  if (noPlants || onCrossing) {
    let kept = 0;
    for (let i=0; i<n; i++) {
      if (noPlants?.(out[5*i],out[5*i+1]) || onCrossing?.(out[5*i],out[5*i+1])) continue;
      if (i !== kept) {
        for (let j=0; j<5; j++) out[5*kept+j] = out[5*i+j];
        tag[kept] = tag[i];
      }
      kept++;
    }
    n = kept;
    if (!n) return null;
  }
  if (globalThis.__treeAudit) for (let i = 0; i < n; i++) globalThis.__treeAudit.push([t.k, 'far_' + out[i * 5 + 4], out[i * 5], out[i * 5 + 1], out[i*5+2]/TYPES[out[i*5+4]][1], 'far:' + tag[i]]);   // (measuring hook of tools)
  yield;
  // A card never rotates in model space. Store just the root, dimensions
  // and linear tint, retaining Float32 precision for the distant horizon.
  const plane = new THREE.PlaneGeometry(1,1).translate(0,.5,0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(plane.index);
  for (const [key, attr] of Object.entries(plane.attributes)) geo.setAttribute(key, attr);
  geo.instanceCount = n;
  const data = new Float32Array(n * 8), cards = new THREE.InstancedInterleavedBuffer(data, 8);
  geo.setAttribute('foot', new THREE.InterleavedBufferAttribute(cards, 3, 0));
  geo.setAttribute('span', new THREE.InterleavedBufferAttribute(cards, 2, 3));
  geo.setAttribute('color', new THREE.InterleavedBufferAttribute(cards, 3, 5));
  const slots = new Uint8Array(n);
  geo.setAttribute('portrait', new THREE.InstancedBufferAttribute(slots, 1));
  const fade = { value: 1 }, mesh = new THREE.Mesh(geo, tileMaterial(fade)), col = new THREE.Color();
  const box = geo.boundingBox = new THREE.Box3(), point = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const x = out[i*5], z = out[i*5+1], r = out[i*5+2], h = out[i*5+3], sp = out[i*5+4];
    const [base, radius, height] = TYPES[sp], u = hash(x,z,23);
    const wood = tag[i] === 'wood';
    let id = base;
    if (wood && sp === 'stone') {
      // props.js chooses the pine variant after packing to Float32.
      const seed = Math.sin(Math.fround(x)*.73*127.1 + Math.fround(z)*.41*311.7 + 3.7*74.7)*43758.5453;
      if (seed - Math.floor(seed) < .5) id++;
    } else if (!wood && u < .5) {
      if (sp === 'stone' || sp === 'plane' || sp === 'wash') id++;
      else if (sp === 'holm') id = 11;
      else if (sp === 'palm') id = 12;
    }
    slots[i] = id + ((u * 2) % 1 < .5 ? 0 : 16);
    const [,w,H] = portraits[id], width = w * r / radius;
    const k = i * 8;
    data[k] = x; data[k+1] = groundY(x,z) - .1; data[k+2] = z;
    data[k+3] = width; data[k+4] = H * h / (id === 13 && tag[i] === 'mapped' ? 13 : height);
    // Enclose all camera-facing orientations, including a top-down view.
    const extent = Math.sqrt(.25 * data[k+3] ** 2 + data[k+4] ** 2);
    point.fromArray(data, k);
    box.expandByPoint(point.addScalar(-extent));
    box.expandByPoint(point.addScalar(2 * extent));
    const v = .88 + hash(x,z,21) * .24;
    col.setRGB(v, v, v);
    if (wood) {
      const shade = .78 + hash01(x-5.5,z+2.2)*.4;
      col.setRGB(shade*(1+hash01(z,x)*.12), shade*(.96+hash01(z,z)*.1), shade*.9);
    }
    if (sp === 'olive') col.setRGB(v * 1.2, v * 1.1, v * 1.5);
    col.toArray(data, k + 5);
    if (sliceOver()) yield;
  }
  geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  // The main camera can concatenate opaque stands. A fading stand keeps
  // its own material so its hand-off to nearby trees stays independent.
  mesh.userData.viewMaterial = mesh.material;
  mesh.userData.groveFade = fade;
  mesh.name = 'trees_far'; mesh.castShadow = false; mesh.receiveShadow = false;
  const gr = new THREE.Group(); gr.name = 'treefar'; gr.add(mesh); gr.userData.tris = n * 2; gr.userData.fade = fade;
  return gr;
}

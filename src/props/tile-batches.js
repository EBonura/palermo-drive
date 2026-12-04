import * as THREE from 'three';
import { hash3 } from '../geometry/mesh-builder.js';

const PFAR = 0.85;
const LOD_SPECIES = new Set(['ficus', 'palm_date_a', 'palm_date_b', 'pine', 'pine_b', 'holm']);
const SHADOW_D = { panda: 60, punto: 60, smart: 60, van: 60,
  utility_pole: 60, bollard: 60, hydrant: 60, phone: 60, postbox: 60, cabinet: 60, bin_small: 60, fontanella: 60, litter0: 60, litter1: 60, litter_cafe: 60, cardboard: 60, mwaste0: 60, mwaste1: 60, mcrates: 60, busstop: 60,
  bag_pile0: 80, bag_pile1: 80, bag_pile2: 80, bag_pile3: 80, bin_big: 80, bin_over: 80, scooter: 80, cafe_set: 80, cafe_set_b: 80, bench: 80, stall_table: 80, planter0: 60, planter1: 60, planter2: 60, pot0: 50, pot1: 50, pot2: 60, pot3: 60 };
const FAR = { bag_pile3: 260, mega0: 420, mega1: 420, mega2: 420, mega_burnt0: 420, mega_burnt1: 420, bag_pile0: 220, bag_pile1: 220, bag_pile2: 220, bin_over: 380, cardboard: 220, dump_mattress: 260, dump_fridge: 260, dump_chair: 260, dump_sofa: 260, dump_wreck: 260, litter0: 110, litter1: 110, litter_cafe: 110, mwaste0: 160, mwaste1: 160, mcrates: 200, cafe_set: 280, cafe_set_b: 280, planter0: 200, planter1: 200, planter2: 200, pot0: 160, pot1: 160, pot2: 200, pot3: 200, scooter: 300, bin_small: 250, bags: 250, bollard: 280, hydrant: 200, phone: 250, postbox: 200, cabinet: 200, bench: 300, lamp_wall: 320, awning: 300, stall_table: 320, umbrella: 340,
  signal: 350, signal_arm: 380, busstop: 300, bin_big: 380, panda: 130, punto: 130, smart: 130, van: 130, ape: 500, apetaxi: 500, lamp_pole: 650, utility_pole: 500, candelabra: 450, monument: 600, monument_s: 600, shelter: 350, fountain: 600,
  shrub: 350, ficus: 1300, holm_b: 1100, jacaranda: 1000, tree: 1000, holm: 1100, orange: 800, pine: 1100, pine_b: 1100, plane: 1100, plane_b: 1100, plane_bare: 1100, plane_bare_b: 1100, aleppo: 1100, palm_fan_a: 1300, palm_fan_b: 1500, palm_fan_c: 1100, palm_date_a: 1100, palm_date_b: 1200,
  beach_umbrella: 420, sunbed: 220, kiosk: 450, hedge: 260 };
const WHITE_IC = new THREE.Color(1, 1, 1);
let ZEBRA_MAT = null, PANEL_MAT = null;
const zebraMat = () => ZEBRA_MAT ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
const panelMat = () => {
  if (PANEL_MAT) return PANEL_MAT;
  const cv = document.createElement('canvas'); cv.width = 8; cv.height = 8; const g = cv.getContext('2d');
  g.fillStyle = '#26272b'; g.fillRect(3, 0, 2, 8); g.fillRect(0, 3, 8, 0);
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.NearestFilter;
  return PANEL_MAT = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.4, transparent: false, side: THREE.DoubleSide, roughness: 0.8 });
};

// Turns the generated buckets into InstancedMeshes (one per model and 250 m cell) under `parent`.
export function* buildPropBatches(res, parent, BUD, { models, materials, signMaterial, billboardModel }) {
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const meshes = [], meshOf = {}; let tris = 0, total = 0;
  for (const [name, cells] of Object.entries(res.buckets)) {
    const M = models[name], per = M.geo.attributes.position.count / 3;
    for (const [ckey, e] of cells.entries()) {
      const n = e.m.length / 5;
      const im = new THREE.InstancedMesh(M.geo, materials[M.mat], n); im.name = 'prop_' + name; im.matrixAutoUpdate = false;
      if (M.lod2 || M.lod3 || LOD_SPECIES.has(M.base || name)) im.userData.lodModel = M;   // [perf pass] a cell never moves (its instances do, through the instance matrices); a frozen matrix is not composed and multiplied every frame
      for (let i = 0; i < n; i++) {
        q4.setFromAxisAngle(up, e.m[i * 5 + 3]);
        if (M.mat === 'tree') { const k = e.m[i * 5 + 4], px = e.m[i * 5], pz = e.m[i * 5 + 2]; s3.set(k * (0.86 + 0.28 * hash3(px, pz, 1.7)), k * (0.82 + 0.36 * hash3(px, pz, 5.9)), k * (0.86 + 0.28 * hash3(px, pz, 3.3))); }   // no two trees of one species are one shape: wider or narrower, taller or squatter
        else s3.setScalar(e.m[i * 5 + 4]);
        m4.compose(p3.set(e.m[i * 5], e.m[i * 5 + 1], e.m[i * 5 + 2]), q4, s3); im.setMatrixAt(i, m4);
        // [perf pass] every pooled mesh gets an instance colour (white when untinted): the shared materials otherwise flip between
        // 'with / without instanceColor' from one mesh to the next and three re-derives the program parameters (a few MB of garbage per frame).
        im.setColorAt(i, M.tint ? (M.mat === 'tree' ? col.setRGB(e.c[i * 3] * (0.93 + 0.14 * hash3(e.m[i * 5], e.m[i * 5 + 2], 8.8)), e.c[i * 3 + 1] * (0.95 + 0.1 * hash3(e.m[i * 5], e.m[i * 5 + 2], 2.2)), e.c[i * 3 + 2] * (0.9 + 0.2 * hash3(e.m[i * 5], e.m[i * 5 + 2], 6.1))) : col.setRGB(e.c[i * 3], e.c[i * 3 + 1], e.c[i * 3 + 2])) : WHITE_IC);   // (trees also differ a little in hue from one to the next)
      }
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      im.castShadow = !/^(bags)$/.test(name); im.receiveShadow = true;
      im.userData.kind = name; /* [day/night] src/daynight.js finds the lamps by kind */ const base = M.base ?? name; im.userData.maxd = (FAR[base] ?? 450) * PFAR; if (SHADOW_D[base]) im.userData.shadowd = SHADOW_D[base];
      if (name === 'billboard') {   // its two lamps light at night like the lamps on wires (src/daynight.js reads userData.lampPts: x, ground y, z, height of the lens)
        const lp = [];
        for (let i = 0; i < n; i++) { const r = e.m[i * 5 + 3], c = Math.cos(r), s = Math.sin(r); for (const lx of billboardModel.lampOffsets) lp.push(e.m[i * 5] + lx * c + billboardModel.lampProjection * s, e.m[i * 5 + 1], e.m[i * 5 + 2] - lx * s + billboardModel.lampProjection * c, billboardModel.lampHeight); }
        im.userData.lampPts = new Float32Array(lp);
      }
      meshes.push(im); meshOf[name + '|' + ckey] = im; parent.add(im); tris += per * n; total += n;
      if (BUD.over()) yield;
    }
  }
  function append(geometry, material, { name = '', castShadow = false, receiveShadow = true, cull } = {}) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    if (cull) {
      geometry.computeBoundingSphere();
      mesh.boundingSphere = geometry.boundingSphere;
      Object.assign(mesh.userData, cull);
      meshes.push(mesh);
    }
    parent.add(mesh);
    tris += geometry.attributes.position.count / 3;
  }
  for (const geometry of res.decals) append(geometry, zebraMat(), { name: 'road_zebras' });
  if (res.wires) {
    const cull = { kind: 'wires', maxd: 450 * PFAR };
    if (res.wireLamps) cull.lampPts = res.wireLamps;
    append(res.wires, materials.dbl, { name: 'prop_wires', receiveShadow: false, cull });
  }
  if (res.smk) {
    const cull = { kind: 'supermarkets', maxd: 700 * PFAR, lampPts: res.smk.lamps, fronts: res.smk.fronts };
    append(res.smk.geo, signMaterial(), { name: 'prop_supermarkets', cull });
  }
  if (res.rails) {
    append(res.rails.posts, materials.dbl, { castShadow: true });
    append(res.rails.panels, panelMat(), { castShadow: true });
  }
  return { meshes, meshOf, geos: tileGeometries(res), tris, total };
}

function tileGeometries({ decals, wires, smk, rails }) {
  const geometries = [...decals];
  if (wires) geometries.push(wires);
  if (smk) geometries.push(smk.geo);
  if (rails) geometries.push(rails.posts, rails.panels);
  return geometries;
}

/** Release instance buffers and tile-owned geometry. Model geometry and materials outlive tiles. */
export function disposePropBatches(group, installed, pending) {
  group.traverse(object => { if (object.isInstancedMesh) object.dispose(); });
  const geometries = installed?.geos ?? (pending ? tileGeometries(pending) : []);
  for (const geometry of geometries) geometry.dispose();
}

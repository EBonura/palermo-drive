// The parked lookout and on-foot encounters share an empty city hatchback.
// Reference https://commons.wikimedia.org/wiki/File:Fiat_Panda_1.1_Fire_Active_2005.jpg
import * as THREE from 'three';
import { hatch, makeMaterial, PANDA } from '../../assets/traffic/models.js';
import { weldModel } from '../core/core.js';
import { vehicleTier, distanceMesh, budgets } from '../vehicles/detail.js';
import { SURF } from '../vehicles/surface.js';

function condensation() {
  const c = document.createElement('canvas');
  c.width = 192; c.height = 80;
  const g = c.getContext('2d');
  const fog = g.createLinearGradient(0, 0, 0, 80);
  fog.addColorStop(0, '#869caa86'); fog.addColorStop(.35, '#d7e8eae5');
  fog.addColorStop(.8, '#c6d9e0d9'); fog.addColorStop(1, '#73869480');
  g.fillStyle = fog; g.fillRect(0, 0, 192, 80);
  let seed = 37;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 340; i++) {
    const x = rand() * 192, y = 3 + rand() * 73, r = .3 + rand();
    g.fillStyle = '#6d8a9e70'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.fillStyle = '#ffffff90'; g.fillRect(x - r, y - r, r, r);
    if (i % 13 === 0) { g.fillStyle = '#7493a044'; g.fillRect(x, y, 1, -rand() * y); }
  }
  // Right-hand cell only, so one pane gets the finger-drawn heart.
  g.translate(144, 40); g.beginPath(); g.moveTo(0, 23);
  g.bezierCurveTo(-40, -1, -14, -31, 0, -12);
  g.bezierCurveTo(14, -31, 40, -1, 0, 23);
  g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = '#ffffff96'; g.stroke();
  g.globalCompositeOperation = 'destination-out'; g.lineWidth = 5; g.strokeStyle = '#000'; g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function buildKit() {
  const b = hatch({ ...PANDA, cab: null });
  const split = b.axles[0][0], p = [], uv = [];
  // Copy the actual glass triangles before welding. All windows use the same
  // overlay material and remain backed by the car's opaque tinted glass.
  for (let i = 0; i < split; i++) {
    const k = b.s[i];
    if (k === SURF.head) b.s[i] = SURF.steel; // parked with lamps off
    if (k === SURF.tail || k === SURF.amber) b.s[i] = SURF.paint;
    if (k !== SURF.glass) continue;
    const x = b.p[i*3], y = b.p[i*3+1], z = b.p[i*3+2];
    const side = Math.abs(x) > .68 && z < .9 && z > -1.55;
    const heart = side && x < 0 && z > -.14;
    const u = side ? heart ? .5 + (z - .24) * .93 : (z + 1.5) * .4 : .5 + x * .6;
    p.push(x, y, z);
    uv.push((heart ? .5 : 0) + .5 * THREE.MathUtils.clamp(u, .03, .97), (y - .89) * 1.58);
  }
  const panes = new THREE.BufferGeometry();
  panes.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  panes.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  panes.computeVertexNormals(); weldModel(panes);
  const whole = b.geometry();
  whole.deleteAttribute('wheelPivot');
  function part(first, last) {
    const g = new THREE.BufferGeometry();
    for (const [key, a] of Object.entries(whole.attributes)) {
      const n = a.itemSize;
      g.setAttribute(key, new THREE.BufferAttribute(a.array.slice(first*n, last*n), n));
    }
    return weldModel(g);
  }
  const shell = part(0, split), wheels = part(split, b.t.length);
  return { whole: weldModel(whole), shell, wheels, panes, map: condensation(), material: makeMaterial() };
}

let shared;
export function lookoutCar(colour, receiveShadow = false) {
  const kit = shared ||= buildKit();
  const root = new THREE.Group(), body = new THREE.Group();
  const paint = new THREE.InstancedMesh(kit.shell, kit.material, 1);
  paint.setColorAt(0, new THREE.Color(colour));
  paint.castShadow = true;
  const wheels = new THREE.Mesh(kit.wheels, kit.material);
  paint.receiveShadow = wheels.receiveShadow = receiveShadow;
  const glass = new THREE.MeshStandardMaterial({ map: kit.map, color: '#e4edf0', transparent: true, opacity: .3,
    roughness: .35, emissive: '#8fa6b0', emissiveIntensity: .1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const windows = new THREE.Mesh(kit.panes, glass);
  body.add(paint, windows); root.add(body, wheels);
  let tier = -1;
  function detail(camera) {
    const next = vehicleTier(tier, PANDA.L, root.position.x, root.position.y + .75, root.position.z, camera);
    if (next === tier) return;
    tier = next;
    // At under four percent of viewport height the fitted panes and separate
    // axles give way to one complete silhouette. The same levels serve all sites.
    windows.visible = wheels.visible = tier < 3;
    paint.geometry = tier < 3 ? kit.shell : distanceMesh(kit.whole, budgets[tier]);
    if (tier < 3) wheels.geometry = tier < 2 ? kit.wheels : distanceMesh(kit.wheels, 200);
    paint.boundingSphere = null;
  }
  // Geometry, traffic material and map live for the session. The temporary
  // encounters own just the one-instance colour/matrix buffers and glass.
  return { root, body, glass, detail, dispose() { paint.dispose(); glass.dispose(); } };
}

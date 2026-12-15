// Extra traffic models for the police, the lookouts and the team bus (src/police/police.js, src/traffic/gags.js).
// Same conventions as models.js: +z forward, y up, one non-indexed geometry with per-vertex colour and a `tint`
// attribute (1 = multiplied by the per-instance colour). Generic liveries only: no crests, names or real logos.
import * as THREE from 'three';
import { kind, MB, col, wheel, hatch, coach, apePick, SEDAN, DARK, GLASS, WHITE, BLACK, LAMP, CREW } from './models.js';
import { SURF } from '../../src/vehicles/surface.js';
import { cabinTris } from '../../src/vehicles/cabin.js';

const BLUE = col('#1b3f94'), RED = col('#b3202a'), BAR = col('#1a1b1e'), LBLUE = col('#2f62ff'), LRED = col('#ff3030');
const PINK_BLACK = col('#141214');
kind(SURF.paint, '#1b3f94', '#b3202a', '#2f62ff', '#ff3030');   // the liveries' bands, and the light bar's lenses: they shine and do not glow (src/police/police.js draws their light)

// Where the flashing light bar sits on each model (local metres): glow points are drawn here by src/police/police.js.
export const LIGHTBARS = {
  polizia: { y: SEDAN.H + 0.16, z: 0.0, x: 0.32 },
  carab: { y: SEDAN.H + 0.16, z: 0.0, x: 0.32 },
  apePol: { y: 1.79, z: 0.25, x: 0.3 },
};

function bar(b, y, z, hw) {
  b.box(-hw - 0.04, hw + 0.04, y, y + 0.05, z - 0.14, z + 0.14, BAR);
  b.box(-hw, -0.02, y + 0.05, y + 0.14, z - 0.1, z + 0.1, LBLUE);
  b.box(0.02, hw, y + 0.05, y + 0.14, z - 0.1, z + 0.1, LRED);
}

// The stripe over the bonnet of a patrol car, lying on its slope (the saloon of src/vehicles/period-cars.js: the bonnet falls from the screen to the nose).
function bonnetStripe(b, hw, c) {
  const z0 = SEDAN.wheelbase / 2 - 0.46, z1 = SEDAN.L / 2 - 0.12, y0 = SEDAN.beltlineHeight + 0.02, y1 = 0.762;
  b.hexa([[-hw, y0 - 0.01, z0], [hw, y0 - 0.01, z0], [hw, y1 - 0.01, z1], [-hw, y1 - 0.01, z1], [-hw, y0 + 0.008, z0], [hw, y0 + 0.008, z0], [hw, y1 + 0.008, z1], [-hw, y1 + 0.008, z1]], c, 0);
}
const FLANK = SEDAN.trackWidth / 2 + SEDAN.wheelWidth / 2 - 0.005;   // just proud of the doors
// Polizia: white body, blue band on the doors and a blue stripe over the bonnet. Instance colour stays white-ish.
function polizia() {
  const b = hatch(SEDAN); b.crew = CREW.law;   // two officers in front (src/vehicles/cabin.js), when the traffic builds it with its cabin
  for (const s of [1, -1]) {
    b.box(s * FLANK - 0.006, s * FLANK + 0.006, 0.7, 0.8, -2.0, 1.7, BLUE);
    b.box(s * FLANK - 0.006, s * FLANK + 0.006, 0.8, 0.82, -2.0, 1.55, WHITE);
  }
  bonnetStripe(b, 0.2, BLUE);
  bar(b, SEDAN.H, 0, 0.36);
  return b;
}
// Carabinieri-style: dark blue body (instance colour) with one red stripe along the flanks.
function carab() {
  const b = hatch(SEDAN); b.crew = CREW.law;   // two officers in front (src/vehicles/cabin.js), when the traffic builds it with its cabin
  for (const s of [1, -1]) b.box(s * FLANK - 0.006, s * FLANK + 0.006, 0.71, 0.8, -2.0, 1.7, RED);
  bonnetStripe(b, 0.04, RED);
  bar(b, SEDAN.H, 0, 0.36);
  return b;
}
// The comic police lapino: a pickup lapa with a light bar on the cab and a blue band; the word comes from the decal.
function apePol() {
  const b = apePick('');
  if (b.cab) { b.cab = cabinTris({ front: true, eye: [0.2, 1.36, 0.22], halfWidth: 0.46, yFoot: 0.89, z0: -0.08, z1: 0.8 }); b.crew = CREW.law; }   // two officers side by side, close in the narrow cab
  for (const s of [1, -1]) b.box(s * 0.74 - 0.008, s * 0.74 + 0.008, 0.48, 0.52, -1.58, -0.12, BLUE);
  b.face([[-0.5, 0.955, 0.92], [0.5, 0.955, 0.92], [0.2, 0.905, 1.25], [-0.2, 0.905, 1.25]], [0, 0, 1], BLUE, 0);   // the prow's top in blue
  bar(b, 1.615, 0.25, 0.34);
  return b;
}
// "POLIZIA" on both sides of the bed: two quads, textured by makePoliceDecal.
function decalGeometry() {
  const p = [], uv = [];
  const quad = (a, b, c, d) => { p.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); };
  const x = 0.752;
  quad([x, 0.54, -1.5], [x, 0.54, -0.2], [x, 0.84, -0.2], [x, 0.84, -1.5]);        // +x side, faces +x
  quad([-x, 0.54, -0.2], [-x, 0.54, -1.5], [-x, 0.84, -1.5], [-x, 0.84, -0.2]);    // -x side, faces -x
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
export function makePoliceDecal(model, cap) {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 32;
  const g = cv.getContext('2d');
  g.fillStyle = '#1b3f94'; g.fillRect(0, 0, 128, 32);
  g.fillStyle = '#f2f2f0'; g.fillRect(0, 0, 128, 3); g.fillRect(0, 29, 128, 3);
  g.fillStyle = '#ffffff'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('POLIZIA', 64, 17);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.InstancedMesh(decalGeometry(), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, side: THREE.DoubleSide }), cap);
  m.instanceMatrix = model.instanceMatrix; m.count = 0; m.frustumCulled = false;
  return m;
}

// An electric stand-up scooter (monopattino), the lookouts' and the ambient ones: the rider is a sprite of the crowd on the deck (src/traffic/traffic.js placeRider), not part of this model. The body takes the instance colour.
// A long low deck between two small wheels, the battery in it, a mudguard over each wheel, the stem leaning back from the front wheel to a T bar with a lamp.
function monopattino() {
  const b = new MB({ dust: 0, cell: 0.04, grad: 0 }), alu = col('#c9ccd0');
  for (const [z, r, w] of [[0.46, 0.11, 0.05], [-0.44, 0.1, 0.06]]) {
    const start=b.t.length;
    b.cyl(0, r, z, r, w, col('#151517'), 0, 16); b.cyl(0, r, z, r * 0.5, w + 0.02, col('#a7aaae'), 0, 12);
    b.axle(start,0,z,r);
  }
  b.hexa([[-0.07, 0.1, -0.3], [0.07, 0.1, -0.3], [0.07, 0.1, 0.28], [-0.07, 0.1, 0.28], [-0.09, 0.19, -0.36], [0.09, 0.19, -0.36], [0.09, 0.19, 0.34], [-0.09, 0.19, 0.34]], WHITE, 1);   // deck (its top 0.19 up)
  b.hexa([[-0.05, 0.19, -0.36], [0.05, 0.19, -0.36], [0.05, 0.21, -0.3], [-0.05, 0.21, -0.3], [-0.05, 0.2, -0.6], [0.05, 0.2, -0.6], [0.05, 0.24, -0.58], [-0.05, 0.24, -0.58]], DARK, 0);   // rear mudguard
  b.hexa([[-0.03, 0.13, 0.3], [0.03, 0.13, 0.3], [0.03, 0.13, 0.4], [-0.03, 0.13, 0.4], [-0.03, 0.26, 0.4], [0.03, 0.26, 0.4], [0.03, 0.26, 0.5], [-0.03, 0.26, 0.5]], WHITE, 1);          // the neck up to the head tube
  b.hexa([[-0.025, 0.22, 0.44], [0.025, 0.22, 0.44], [0.025, 0.22, 0.5], [-0.025, 0.22, 0.5], [-0.022, 1.12, 0.4], [0.022, 1.12, 0.4], [0.022, 1.12, 0.45], [-0.022, 1.12, 0.45]], alu, 0);   // stem
  b.hexa([[-0.04, 0.2, 0.42], [0.04, 0.2, 0.42], [0.04, 0.22, 0.6], [-0.04, 0.22, 0.6], [-0.04, 0.24, 0.42], [0.04, 0.24, 0.42], [0.04, 0.25, 0.58], [-0.04, 0.25, 0.58]], DARK, 0);         // front mudguard
  b.box(-0.29, 0.29, 1.10, 1.15, 0.39, 0.45, DARK);                                    // handlebar
  b.box(-0.03, 0.03, 0.96, 1.03, 0.43, 0.48, LAMP);                                    // head lamp
  b.face([[-0.05, 0.2, -0.602], [0.05, 0.2, -0.602], [0.05, 0.24, -0.602], [-0.05, 0.24, -0.602]], [0, 0.2, 0], col('#9a1b1b'), 0);
  b.box(-.079,.079,.19,.195,-.315,.268,DARK);
  b.box(-.036,.036,1.074,1.154,.381,.461,alu);
  for(const s of [-1,1]){
    const x=s*.044;
    const fork=b.t.length;
    b.box(x-.009,x+.009,.106,.223,.432,.479,alu);
    b.axle(fork,0,.46,.11,2);
    b.box(x-.009,x+.009,.087,.168,-.465,-.26,DARK);
    b.cyl(s*.221,1.125,.42,.037,.121,col('#222226'),0,10);
    b.cyl(x,.11,.46,.024,.022,col('#e8891c'),0,8);
    b.box(s*.081-.006,s*.081+.006,.148,.164,-.236,.185,alu);
  }
  return b;
}

// The team bus: the team's coach (assets/traffic/models.js coach), matt black with its pink slashes.
const teamBus = coach;

// the parked patrol car of Piazza Bellini (src/streetlife/dancers.js): the polizia model on its own, no light bar glow, no chase
export const buildPolizia = () => polizia().geometry();

// One patrol car on its own, without a cabin: the one the player has taken (src/traffic/traffic.js takeVehicle).
export function buildPoliceModel(name) { return name === 'polizia' ? polizia().geometry() : name === 'carab' ? carab().geometry() : null; }
export function buildPoliceModels() {
  return { polizia: polizia().geometry(), carab: carab().geometry(), apePol: apePol().geometry(), monopattino: monopattino().geometry(), teamBus: teamBus().geometry(), tourCoach: coach(true).geometry() };
}

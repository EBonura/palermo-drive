// Acquasanta and Arenella. One indexed template per kind and a single
// 256×128 canvas (~171 KiB with mipmaps) shared by all moorings.
import * as THREE from 'three';
import { freeCanvas } from '../render/texture-engine.js';
import { Freight, NEUTRAL } from './freight-geometry.js';

let material;
export function marinaMaterial() {
  if (material) return material;
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 128;
  paint(cv.getContext('2d'));
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return material = new THREE.MeshStandardMaterial({ map: freeCanvas(map, paint), vertexColors: true, roughness: .51 });
}

function paint(g) {
  const box = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  const gradient = (y, h, colors) => {
    const ramp = g.createLinearGradient(0, y, 0, y + h);
    colors.forEach((v, i) => ramp.addColorStop(i / (colors.length - 1), v));
    return ramp;
  };
  const navy = '#1a354d', white = '#fffef9', cream = '#e0dbd2';
  const hatch = (x, y, w, h) => {
    box(x - 2, y - 2, w + 4, h + 4, '#a3a5a5');
    box(x - 1, y - 1, w + 2, h + 2, white);
    box(x, y, w, h, gradient(y, h, ['#6794a3', navy]));
  };
  // Port and starboard share continuous UVs. Rub rail, portlights, boot stripe.
  box(0, 0, 256, 128, white);
  box(0, 0, 256, 32, gradient(0, 32, [white, '#f9f7f3', '#b3c4c2', '#488391']));
  box(0, 4, 256, 1, '#677277');
  box(0, 6, 256, 1, navy); box(0, 14, 256, 2, navy);
  box(0, 18, 256, 14, '#275062');
  for (const x of [51, 77, 103, 152, 177]) {
    box(x, 8, 12, 5, '#b4b5ad'); box(x + 1, 9, 10, 3, navy);
  }
  // Teak aft cockpit, perimeter coaming, benches, forward hatch.
  box(0, 32, 256, 64, cream); box(5, 35, 246, 58, white);
  box(10, 39, 228, 50, '#aa784e');
  for (let y = 40; y <= 88; y += 3) box(10, y, 228, 2, '#dba978');
  for (const x of [26, 66, 142, 210]) box(x, 39, 1, 50, '#905f42');
  for (const y of [44, 75]) {
    box(13, y, 43, 11, '#846248'); box(14, y, 43, 9, cream);
    for (let x = 15; x < 55; x += 14) box(x, y, 13, 7, white);
  }
  box(61, 42, 104, 44, '#986c47'); hatch(176, 57, 16, 14);
  box(214, 62, 14, 4, '#63686a');
  // Continuous glazed wheelhouse and raked windshield, roof and skylight.
  for (const [x, w] of [[4, 100], [112, 54]]) {
    box(x, 118, w, 9, gradient(118, 9, [white, '#c2bfb6']));
    box(x, 103, w, 15, '#1c2a33');
    box(x + 2, 104, w - 4, 12, gradient(104, 12, ['#284258', '#6695ad', navy]));
    for (let i = 0; i < 12; i++) box(x + w / 2 + 3 - i * .45, 104 + i, 3, 1, navy);
    box(x - 1, 101, w + 2, 1, '#72828a');
  }
  box(175, 98, 56, 29, cream); box(177, 100, 52, 25, white); hatch(204, 107, 12, 11);
  box(237, 96, 19, 32, gradient(96, 32, ['#46617c', navy, '#18232f']));
}

const uv = (x, y) => [x / 256, 1 - y / 128];
const panel = (x, y, w, h) => [...uv(x, y + h), ...uv(x + w, y + h), ...uv(x + w, y), ...uv(x, y)];
const blank = panel(2, 34, 1, 1);
export function boatGeo(sail) {
  const m = new Freight();
  m.at(0, 0, 0);
  const h = sail ? 4.2 : 4, w = sail ? 1.05 : 1.3, stern = sail ? .82 : .91;
  const outline = [[-stern, -1], [stern, -1], [1, -.18], [.72, .54], [0, 1], [-.72, .54], [-1, -.18]];
  const deck = outline.map(([x, z]) => [x * w, .54, z * h]);
  const keel = outline.map(([x, z]) => [x * w * .72, -.46, z * h * .9]);
  for (let i = 0; i < deck.length; i++) {
    const j = (i + 1) % deck.length;
    const a = i ? 128 + outline[i][1] * 124 : 4, b = i ? 128 + outline[j][1] * 124 : 40;
    m.face('', NEUTRAL, [keel[j], keel[i], deck[i], deck[j]], panel(b, 3, a - b, 27));
  }
  m.face('', NEUTRAL, deck.reverse(), deck.flatMap(([x, , z]) => uv(128 + z / h * 124, 64 + x / w * 30)));

  const r = sail ? .69 : .94, top = sail ? 1.02 : 1.58;
  const base = [[-r, .54, -1.85], [-r, .54, 1.25], [r, .54, 1.25], [r, .54, -1.85]];
  const roof = base.map(([x, , z]) => [x * .82, top, z > 0 ? .38 : -1.64]);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    m.face('', NEUTRAL, [base[i], base[j], roof[j], roof[i]], i % 2 ? panel(111, 99, 56, 26) : panel(3, 99, 102, 26));
  }
  m.face('', NEUTRAL, roof, panel(176, 99, 54, 27));
  if (sail) {
    // A triangular spar and a canvas-covered boom. The ends meet the mast.
    const spar = [[-.053, top, .29], [0, top, .38], [.053, top, .29]];
    for (let i = 0; i < 3; i++) {
      const a = spar[i], b = spar[(i + 1) % 3];
      m.face('', [.55, .61, .64], [a, b, [b[0], 11.5, b[2]], [a[0], 11.5, a[2]]], blank);
    }
    const cover = panel(240, 100, 12, 24);
    const left = [-.115, 1.16, -2.72], right = [.115, 1.16, -2.72], ridge = [0, 1.45, -2.72];
    for (const [a, b] of [[left, ridge], [ridge, right], [right, left]]) {
      m.face('', NEUTRAL, [a, [a[0], a[1], .29], [b[0], b[1], .29], b], cover);
    }
    m.face('', NEUTRAL, [left, ridge, right], cover);
  }
  return m.geo();
}

// One immutable atlas for the whole network. Panel identity depends on the
// destinations and lane count, never on tile order, surveyed width or elevation.
import * as THREE from 'three';
import { freeCanvas } from '../render/texture-engine.js';
import SIGNS from './expressway-signs.js';

const W = 288, H = 144, COLS = 4, PAD = 5;
const key = p => [p.n || 0, p.t.join(';'), p.r.join(';')].join('|');

function badge(g, ref, x, y, w, h) {
  const motorway = ref.startsWith('A');
  g.save(); g.translate(x, y); g.scale(w / 74, h / 32);
  g.fillStyle = motorway ? '#006b43' : '#12539b';
  g.beginPath();
  if (motorway) {
    g.moveTo(-36, 0); g.lineTo(-29, -15); g.lineTo(29, -15);
    g.lineTo(36, 0); g.lineTo(29, 15); g.lineTo(-29, 15); g.closePath();
  } else g.roundRect(-36, -15, 72, 30, 4);
  g.fill(); g.lineWidth = 2; g.stroke();
  g.fillStyle = '#fff'; g.font = 'bold 25px Arial, sans-serif'; g.fillText(ref, 0, 1, motorway ? 52 : 64);
  g.restore();
}

function arrow(g, x, y, exit) {
  g.save(); g.translate(x, y);
  if (exit) { g.rotate(-Math.PI * 3 / 4); g.scale(1.12, 1.25); }
  g.beginPath(); g.moveTo(-5, -13); g.lineTo(5, -13); g.lineTo(5, -2);
  g.lineTo(17, -2); g.lineTo(0, 13); g.lineTo(-17, -2); g.lineTo(-5, -2);
  g.fill(); g.restore();
}

// A19 westbound Villabate gantry: Palermo straight, Agrigento via right exit.
// https://assets.gds.it/2017/11/autostrada-villabate-970x485.jpg
function face(g, p, w, h) {
  const turn = p.n === 1 && ['Villabate','Carini','Tommaso Natale'].includes(p.t[0]);
  if (turn && p.t[0] === 'Villabate' && p.r.includes('SS189'))
    p = {...p, t: ['Villabate','Agrigento']};
  const green = g.createLinearGradient(0, 0, 0, h);
  green.addColorStop(0, '#00603e'); green.addColorStop(.22, '#007849'); green.addColorStop(1, '#006741');
  g.fillStyle = green; g.fillRect(-PAD, -PAD, w + PAD * 2, h + PAD * 2);
  g.strokeStyle = g.fillStyle = '#f7fbf4'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(5, 5, w - 10, h - 10, 8); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  // Exit has a dedicated arrow margin. Overhead arrows line up with the
  // individual lanes, leaving the central text clear above the arrow row.
  const limit = w - (p.n ? 14 : 61), bottom = h - (p.n ? 38 : 13);
  const refs = p.r.length, band = refs ? (p.t.length > 1 ? 26 : 34) : 0;
  const step = (bottom - 12 - band) / p.t.length;
  const fs = Math.min(p.n ? 58 : 44, step * .85);
  g.font = 'bold ' + fs + 'px Arial, sans-serif';
  p.t.forEach((t, i) => {
    const text = t.toUpperCase();
    // Condensed road lettering, while preserving the x-height of long names.
    const width = Math.min(limit - 14, g.measureText(text).width * (p.n ? .8 : .76));
    g.fillText(text, (limit + 14) / 2, 12 + (i + .54) * step, width);
  });
  for (let i = 0; i < refs; i++) {
    badge(g, p.r[i], (limit + 14) / 2 + (i - (refs - 1) / 2) * 77, bottom - band / 2, 69, band - 2);
  }
  if (p.n) for (let i = 0; i < p.n; i++) arrow(g, w * (i + .5) / p.n, h - 23, turn);
  else arrow(g, w - 36, h / 2, true);
  for (const x of [12, w - 12]) for (const y of [12, h - 12]) {
    g.fillStyle = '#124939'; g.fillRect(x - 1, y - 1, 3, 3);
    g.fillStyle = '#bacccc'; g.fillRect(x - 1, y - 1, 2, 2);
  }
}

// Folded galvanised sheet, stiffening channels on panel backs and a
// flanged crossbeam. Shade changes and fasteners stay inside the same draw.
function metal(g, kind, w, h) {
  const post = kind === 'post', grad = g.createLinearGradient(0, 0, post ? w : 0, post ? 0 : h);
  for (const [t, c] of [[0,'#6e757a'], [.06,'#e4e7e3'], [.12,'#b3b9b9'], [.76,'#90989e'], [.94,'#798185'], [1,'#525b61']]) grad.addColorStop(t, c);
  g.fillStyle = grad; g.fillRect(-PAD, -PAD, w + PAD * 2, h + PAD * 2);
  if (post) {
    g.fillStyle = '#40474666'; g.fillRect(0, h - 12, w, 12);
    g.fillStyle = '#5d6163'; g.fillRect(0, h - 12, w, 1);
    return;
  }
  for (const y of kind === 'back' ? [19, 62, 105] : [8, 117]) {
    g.fillStyle = '#4c555b'; g.fillRect(0, y, w, 10);
    g.fillStyle = '#dfe4de'; g.fillRect(0, y, w, 3);
    g.fillStyle = '#99a4ab'; g.fillRect(0, y + 3, w, 4);
    for (let x = 6; x < w; x += 24) {
      g.fillStyle = '#4f5557'; g.fillRect(x, y + 3, 2, 3);
    }
  }
}

export function directionAtlas() {
  const boards = new Map();
  for (const s of SIGNS) for (const p of s.p || [s]) if (p) boards.set(key(p), p);
  const cells = new Map(), slots = [];
  let at = 0;
  function add(id, n, panel) {
    if (at % COLS + n > COLS) at += COLS - at % COLS;
    slots.push({ id, panel, x: (at % COLS) * W + PAD, y: Math.floor(at / COLS) * H + PAD, w: W * n - 2 * PAD, h: H - 2 * PAD });
    at += n;
  }
  for (const [id, p] of [...boards].sort((a, b) => (b[1].n || 1) - (a[1].n || 1))) add(id, p.n || 1, p);
  for (const id of ['post', 'beam', 'back']) add(id, 1);
  const cv = document.createElement('canvas');
  cv.width = COLS * W; cv.height = Math.ceil(at / COLS) * H;
  for (const { id, x, y, w, h } of slots) cells.set(id, [x / cv.width, 1 - (y + h) / cv.height, (x + w) / cv.width, 1 - y / cv.height]);
  const paint = g => {
    for (const { id, panel, x, y, w, h } of slots) {
      g.save(); g.translate(x, y);
      if (panel) face(g, panel, w, h); else metal(g, id, w, h);
      g.restore();
    }
  };
  paint(cv.getContext('2d'));
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  freeCanvas(tex, paint);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: .55, emissiveMap: tex, emissive: 0x2a2a2a });
  return { mat, rect: id => cells.get(typeof id === 'string' ? id : key(id)) };
}

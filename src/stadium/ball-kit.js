// One printed triangle is shared by all 20 faces. Cutting a third off each
// corner joins five black wedges into a pentagon around each original vertex.
// Project the subdivided faces back onto the sphere so seams meet even at the
// poles. The spare corner of the same texture carries the soft contact shadow.
import * as THREE from 'three';

const W = 192, H = 168, EDGE = 168, TOP = 10, ALT = EDGE * Math.sqrt(3) / 2;
const SHADE = 22, HALF = 19;

function print() {
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#f6f0e8'; g.fillRect(0, 0, W, H);
  g.save(); g.translate(W / 2, TOP + ALT * 2 / 3);
  for (let k = 0; k < 3; k++) {
    g.save(); g.translate(0, -ALT * 2 / 3);
    const h = ALT / 3, w = EDGE / 6;
    // The small end of the wedge extends into the bleed outside the triangle.
    g.fillStyle = '#191522'; g.fillRect(-w - 4, -8, 2 * w + 8, h + 8);
    g.fillStyle = '#eb79ab'; g.fillRect(-w - 3, h - 9, 2 * w + 6, 3);
    g.strokeStyle = '#cbc0c1'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-w - 2, h); g.lineTo(w + 2, h); g.stroke();
    g.strokeStyle = '#44333e'; g.lineWidth = 1.6; g.stroke();
    g.setLineDash([2, 2]); g.strokeStyle = '#86747e'; g.lineWidth = .8;
    g.beginPath(); g.moveTo(-w, h - 3); g.lineTo(w, h - 3); g.stroke(); g.setLineDash([]);
    for (const side of [-1, 1]) {
      g.save(); g.scale(side, 1);
      g.strokeStyle = '#635257'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(w, h); g.lineTo(EDGE / 4 + 1, ALT / 2 + Math.sqrt(3)); g.stroke();
      g.fillStyle = '#e4508b';
      g.beginPath(); g.moveTo(0, h + 3); g.lineTo(w - 3, h + 3);
      g.lineTo(EDGE / 4 - 6, ALT / 2); g.lineTo(EDGE / 4 - 16, ALT / 2);
      g.lineTo(15, h + 11); g.fill();
      g.restore();
    }
    g.restore(); g.rotate(Math.PI * 2 / 3);
  }
  g.restore();
  const s = g.createRadialGradient(SHADE, SHADE, 0, SHADE, SHADE, HALF);
  s.addColorStop(0, '#fff'); s.addColorStop(.35, '#ffffffd8');
  s.addColorStop(.72, '#ffffff63'); s.addColorStop(1, '#ffffff00');
  g.clearRect(0, 0, SHADE * 2, SHADE * 2);
  g.fillStyle = s; g.fillRect(0, 0, SHADE * 2, SHADE * 2);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function ballKit(radius) {
  const base = new THREE.IcosahedronGeometry(1, 0), p = base.attributes.position;
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone(), v = a.clone();
  const position = [], uv = [], normal = [], index = [], N = 5;
  for (let face = 0; face < p.count; face += 3) {
    a.fromBufferAttribute(p, face); b.fromBufferAttribute(p, face + 1); c.fromBufferAttribute(p, face + 2);
    for (let r = 0; r <= N; r++) for (let j = 0; j <= r; j++) {
      const i = position.length / 3;
      v.copy(a).multiplyScalar(N - r).addScaledVector(b, r - j).addScaledVector(c, j).normalize();
      normal.push(Math.round(v.x * 127), Math.round(v.y * 127), Math.round(v.z * 127));
      position.push(v.x * radius, v.y * radius, v.z * radius);
      uv.push(Math.round((W / 2 + EDGE * (j - r / 2) / N) / W * 65535), Math.round((1 - (TOP + ALT * r / N) / H) * 65535));
      if (j < r) index.push(i - r, i, i + 1);
      if (j < r - 1) index.push(i - r, i + 1, i - r + 1);
    }
  }
  base.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Int8BufferAttribute(normal, 3, true));
  geometry.setAttribute('uv', new THREE.Uint16BufferAttribute(uv, 2, true));
  geometry.setIndex(index);
  const shadow = new THREE.PlaneGeometry(2.4, 2.4), st = shadow.attributes.uv;
  for (let i = 0; i < st.count; i++) st.setXY(i, (SHADE + (st.getX(i) * 2 - 1) * HALF) / W, 1 - (SHADE + (st.getY(i) * 2 - 1) * HALF) / H);
  return { geometry, shadow, map: print() };
}

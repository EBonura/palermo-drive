// The old furnace at Palermo's Fornaci Maiorana is a material reference,
// not a survey of the two stacks. Keep the silhouettes from skyline-data.
// https://www.frammentipensierisparsi.net/2015/12/le-antiche-fornaci-maiorana-a-palermo-un-pregevole-esempio-di-archeologia-industriale-salvato-dall-abbandono-e-reso-fruibile.html
import * as THREE from 'three';

export function skylineMap() {
  const c = document.createElement('canvas');
  c.width = 48; c.height = 128;
  const g = c.getContext('2d');
  const rect = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  rect(0, 0, 48, 96, '#ac8468');
  let seed = 731;
  const brick = ['#90503a', '#934e34', '#8e5840', '#814932', '#a46848'];
  for (let y = 0; y < 96; y += 2) {
    for (let x = y % 4 ? -2 : 0; x < 48; x += 4) {
      seed = seed * 16807 % 2147483647;
      rect(x, y, 3.65, 1.7, brick[seed % brick.length]);
    }
  }
  for (let y = 10; y < 90; y += 14) {
    rect(0, y, 48, 1, '#402e28');
    rect(0, y + 1, 48, 1, '#d787554f');
  }
  const soot = g.createLinearGradient(0, 0, 0, 96);
  soot.addColorStop(0, '#231914bb'); soot.addColorStop(.18, '#22151108'); soot.addColorStop(.85, '#33231900'); soot.addColorStop(1, '#33231999');
  rect(0, 0, 48, 96, soot);
  rect(0, 96, 48, 32, '#c6beaf');
  for (let x = 0; x < 48; x += 8) {
    rect(x, 96, 1, 32, '#a1988b');
    rect(x + 1, 96, 1, 32, '#d3ccbc');
    rect(x + 2, 97, 2, 5 + (x * 7 % 13), '#7f65553d');
  }
  for (const y of [98, 107, 116, 124]) {
    rect(0, y, 48, 1, '#908777'); rect(0, y + 1, 48, 1, '#ded4c4');
  }
  rect(0, 126, 48, 2, '#4c4742');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}

// Preserve cap normals and UV seams, drop the buried base of the
// chimney and pack all the cylinders into a single indexed surface.
export function skylineSolid(parts) {
  const p = [], n = [], uv = [], index = [];
  for (const [rt, rb, height, sides, y, from, to, cap] of parts) {
    const g = new THREE.CylinderGeometry(rt, rb, height, sides, 1, !cap);
    const start = p.length / 3;
    g.translate(0, y + height / 2, 0);
    p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.uv.count; i++) {
      const u = g.attributes.uv.getX(i), v = g.attributes.uv.getY(i);
      uv.push(u * 2, 1 - (from + (to - from) * v) / 128);
    }
    for (const i of g.index.array) index.push(start + i);
  }
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  result.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  result.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  result.setIndex(index);
  return result;
}

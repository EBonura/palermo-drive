import * as THREE from 'three';
import { compactIds, compactUnit16 } from '../render/compact.js';

// Only for the dedicated kerb copies. The shared traffic material reads
// paint, tint and surface, while a moving or borrowed vehicle uses its
// own articulated model. Keep positions at full precision for LOD cells.
export function compactParked(g) {
  g.deleteAttribute('wheelPivot');
  g.deleteAttribute('panelSlot');
  for (const name of ['normal', 'color', 'tint']) {
    const attr = g.attributes[name];
    if (!attr || !(attr.array instanceof Float32Array) || attr.normalized) continue;
    const data = name === 'tint' ? compactIds(attr.array) : compactUnit16(attr.array, name === 'normal');
    if (data !== attr.array) g.setAttribute(name,new THREE.BufferAttribute(data,attr.itemSize,name !== 'tint'));
  }
  return g;
}

// Packing can turn the two halves of a quad into an exact match along
// the diagonal. Redirect just these indices so the GPU can reuse those
// vertices, leaving the original LOD sampling and triangle order intact.
export function shareParkedCorners(levels) {
  for (const g of new Set(levels)) {
    const { position, color, tint, normal, surf } = g.attributes;
    // Reduced meshes below 800 triangles rarely retain complete quads.
    if (!g.index || g.index.count < 800*3 || Object.keys(g.attributes).length !== 5 ||
        position?.itemSize !== 3 || color?.itemSize !== 3 || tint?.itemSize !== 1 ||
        normal?.itemSize !== 3 || surf?.itemSize !== 2) continue;
    const p = words(position), c = words(color), t = words(tint), n = words(normal), s = words(surf);
    const a = g.index.array;
    // A B C / A C D is the vehicle builder's quad winding.
    for (let i=3; i<a.length; i+=3) {
      if (a[i]!==a[i-3] && identical(a[i],a[i-3],p,c,t,n,s)) a[i]=a[i-3];
      if (a[i+1]!==a[i-1] && identical(a[i+1],a[i-1],p,c,t,n,s)) a[i+1]=a[i-1];
    }
  }
}

function words(attr) {
  const a = attr.array;
  return a instanceof Float32Array ? new Uint32Array(a.buffer,a.byteOffset,a.length) : a;
}

function identical(i,j,p,c,t,n,s) {
  const u=i*3, v=j*3;
  return p[u]===p[v] && p[u+1]===p[v+1] && p[u+2]===p[v+2] &&
         n[u]===n[v] && n[u+1]===n[v+1] && n[u+2]===n[v+2] &&
         c[u]===c[v] && c[u+1]===c[v+1] && c[u+2]===c[v+2] &&
         t[i]===t[j] && s[2*i]===s[2*j] && s[2*i+1]===s[2*j+1];
}

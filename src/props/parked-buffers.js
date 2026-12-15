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

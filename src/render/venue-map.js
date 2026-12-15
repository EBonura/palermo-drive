import * as THREE from 'three';
import { freeCanvas } from './texture-engine.js';

// Let the venue own upload timing (notably Magione's one-per-frame queue).
// Temporary sets must call releaseCanvas when permanently removed.
export function venueMap(w, h, paint, anisotropy = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return freeCanvas(t, paint, false);
}

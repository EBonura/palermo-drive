// Asks src/vehicles/car-worker.js for a car family's whole model ahead of time. The game never depends on it: with no worker (an old engine, ?workers=off, the unbundled
// game, whose worker could not resolve three), or when the answer is not in yet, the caller builds the model itself as before.
import * as THREE from 'three';

const OFF = /[?&]workers=off(&|$)/.test(location.search);
let worker = null, dead = OFF || typeof Worker === 'undefined' || typeof __PD_CAR_WORKER__ === 'undefined';
const asked = new Map();   // id -> what to do with the answer

export function prebake(id, done) {
  if (dead || asked.has(id)) return;
  try {
    if (!worker) {
      worker = new Worker(new URL(__PD_CAR_WORKER__, import.meta.url), { type: 'module' });
      worker.onmessage = e => {
        const { id: got, attributes, error } = e.data;
        if (error) { console.warn('car worker', error); return; }
        const g = new THREE.BufferGeometry();
        for (const [name, array, size] of attributes) g.setAttribute(name, new THREE.BufferAttribute(array, size));
        g.computeBoundingBox(); g.computeBoundingSphere();
        asked.get(got)?.(g);
      };
      worker.onerror = e => { e.preventDefault(); dead = true; };
    }
    asked.set(id, done);
    worker.postMessage(id);
  } catch (e) { dead = true; }
}

// The whole model of a car family (cabin, spokes, discs), built off the main thread: building it at the moment of the theft was most of a stall (src/vehicles/car-prebake.js).
import { buildParametricTrafficGeometry } from './parametric-vehicles.js';

self.document = { createElement: () => new OffscreenCanvas(1, 1) };
self.onmessage = e => {
  const id = e.data;
  try {
    const g = buildParametricTrafficGeometry(id, { lodLevel: 0 });
    const attributes = Object.entries(g.attributes).map(([name, a]) => [name, a.array, a.itemSize]);
    self.postMessage({ id, attributes }, attributes.map(a => a[1].buffer));
  } catch (err) { self.postMessage({ id, error: String(err && err.stack || err) }); }
};

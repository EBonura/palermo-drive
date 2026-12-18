import { shopOpen } from './shops.js';

// Use the same road points as the map. Moving sellers are visible on the
// minimap, but cannot be destinations for a persistent gold pin.
export function nearestCounters(shops, car, night, hour) {
  const offers = new Map();
  for (const shop of shops) {
    if (!shopOpen(shop, night, hour)) continue;
    const distance = Math.hypot(shop.x-car.x, shop.z-car.z);
    for (const id of shop.items) {
      if (!offers.has(id) || distance < offers.get(id).distance) offers.set(id, {shop, distance});
    }
  }
  return offers;
}

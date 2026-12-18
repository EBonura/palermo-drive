// The player's own pin and "Pòrtami ddà" (drive me there): one gold pin at a time, set from the big map (src/ui/startmap.js) on an empty spot, or on a place,
// an event or a thing; with the way there on, the guide (src/guide/route-guide.js, the city-wide graph of src/guide/nav-graph.js) plans it from the car the same way the
// missions' guide.to does, and keeps replanning when the lapa strays. Gold on the minimap and the big map, gold marks on the road (src/guide/ground-guide.js),
// and a chip under the map capsule with the metres left and the place's name.
// A mission's own way wins while a mission runs (its pink route is the one to follow): the gold one is put away and planned again from where the car is after.
// The way ends by itself on arrival. Players cannot jump to their own pin (the owner, 6 Dec 2026: own pins are drive only; places, events and memorials keep the jump).
// The pin is kept across reloads (localStorage), the way there too.
//
//   const pin = createMapPin({ car, traffic, missions, pinRoute, mapRoute, mapMarkers, host });
//   pin.set(x, z, name)   drop (or move) the pin; no way yet           pin.go(x, z, name)   drop it there and turn the way on
//   pin.drive()           turn the way on to the pin there is          pin.clear()          remove the pin (and its way)
//   pin.get()             { x, z, name, on } | null                    pin.update(dt)       every frame of play
import { createGuide, GUIDE } from './route-guide.js';
import { navGraph, navRoute } from './nav-graph.js';
import { toast } from '../city/danger.js';

const KEY = 'palermoDrive.pin.v1';
export const PIN_GOLD = '#ffc93c';
const ARRIVE = 28;   // m from the pin that count as there
const L = {
  arrived: ['Arrivasti!', 'You made it!'], pin: ['Puntu signatu', 'Your pin'],
};
const li = () => (document.documentElement.lang === 'en' ? 1 : 0);
const km = m => m >= 950 ? (m / 1000).toFixed(1).replace('.', li() ? '.' : ',') + ' km' : Math.max(10, Math.round(m / 10) * 10) + ' m';

export function createMapPin({ car, traffic, missions, pinRoute, mapRoute, mapMarkers, host }) {
  const guide = createGuide({ car, mapRoute: pinRoute, pin: true, graph: () => traffic && traffic.graph });
  let pin = null, held = false, chipT = 0;
  const marker = { x: 0, z: 0, icon: 'waypoint', size: 6 };

  // the chip under the map capsule: a gold pin, the distance left, the place's name
  const chip = document.createElement('div'); chip.className = 'pd-pinchip'; chip.hidden = true;
  chip.innerHTML = '<i></i><b></b><span></span>';
  if (host) host.appendChild(chip);
  const chipB = chip.querySelector('b'), chipS = chip.querySelector('span');

  function save() { try { if (pin) localStorage.setItem(KEY, JSON.stringify(pin)); else localStorage.removeItem(KEY); } catch (e) { /* private mode */ } }
  function showMarker(on) { const i = mapMarkers.indexOf(marker); if (on && i < 0) mapMarkers.push(marker); else if (!on && i >= 0) mapMarkers.splice(i, 1); }
  function sync() {
    if (pin) { marker.x = pin.x; marker.z = pin.z; }
    showMarker(!!pin);
    if (!pin || !pin.on) { guide.off(); held = false; }
    chip.hidden = !(pin && pin.on);
    if (pin) chipS.textContent = pin.name || L.pin[li()];
    save();
  }
  function set(x, z, name) { pin = { x, z, name: name || '', on: false }; sync(); }
  function go(x, z, name, shop = false) { pin = { x, z, name: name || '', on: true, shop }; held = false; guide.to(x, z); sync(); chipT = 0; }
  function drive() { if (pin) go(pin.x, pin.z, pin.name, pin.shop); }
  function clear() { pin = null; sync(); }

  function update(dt) {
    if (!pin || !pin.on) return;
    // a mission's own way first: the gold one waits, and comes back planned from wherever the car is then
    const busy = !!(missions && missions.busy && missions.busy()) || mapRoute.length > 1;
    if (busy) { if (!held) { held = true; guide.off(); chip.hidden = true; } return; }
    if (held) { held = false; guide.to(pin.x, pin.z); chip.hidden = false; }
    guide.update(dt);
    const straight = Math.hypot(pin.x - car.x, pin.z - car.z);
    if (straight < (pin.shop ? 10 : ARRIVE) && !car.flying) { toast(L.arrived[li()], pin.name || ''); clear(); return; }
    if ((chipT -= dt) <= 0) { chipT = 0.25; chipB.textContent = km(guide.left(pin.x, pin.z)); }
  }

  // a way from the car to (x, z) for the big map to show before it is chosen (the city-wide graph only: null while it downloads)
  function preview(x, z) {
    if (car.flying) return [car.x, car.z, x, z];
    if (!navGraph()) return null;
    const r = navRoute(car.x, car.z, Math.sin(car.th), Math.cos(car.th), x, z, { pin: true });
    if (!r || r.pts.length < 4) return null;
    const p = r.pts, gap = Math.hypot(p[p.length-2] - x, p[p.length-1] - z);
    if (gap >= GUIDE.NAV_FAR) p.tail = { x, z };
    else if (gap > 2) p.push(x,z);
    return p;
  }

  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && Number.isFinite(s.x) && Number.isFinite(s.z)) { pin = { x: s.x, z: s.z, name: String(s.name || '').slice(0, 60), on: !!s.on, shop: s.shop === true }; if (pin.on) { held = true; } sync(); } } catch (e) { /* a broken value: no pin */ }

  addEventListener('pd-lang', () => { if (pin) chipS.textContent = pin.name || L.pin[li()]; chipT = 0; });
  return { set, go, drive, clear, update, preview, get: () => pin && { ...pin }, route: pinRoute, guide };
}

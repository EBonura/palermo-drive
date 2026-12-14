// What other players see of a player beyond the vehicle's name, kind, finish and parts (the owner, 11 Dec 2026: the characters of other players still looked a little different from the real ones).
// Two direct messages (a TO frame, 8 bytes at most, only to a player near enough to be held), nothing changes on the relay; a game from before drops them as unknown.
//   LOOK  [26, 7 bytes]   the sender's Autista (src/sciarra/look-wire.js packLook): drawn on foot as that person and in a vehicle as the driver in the seat. Until it comes the walker is made up from the name and the driver is the stock man.
//   PAINT [27, flags, body r g b, trim r g b]   a custom paint of the sender's vehicle (the finish list holds only the stock ones, so it went out as the first stock finish). flags: bit 0 custom, bit 1 a trim colour follows
// The look goes to each player we draw when they first show up, whenever ours changes, once more ten seconds later (the relay drops a direct message to a player that does not hold us yet)
// and then every two minutes. The paint goes the same way, but only when there is one to tell: a custom one, or that the custom one they were told is gone.
// send() refuses while the allowance of direct messages is not nearly whole (src/online/online.js direct): the looks wait, they never take a slap's or a Sciarra's place.
import { driver } from '../garage/driver.js';
import { packLook, LOOK_BYTES } from '../sciarra/look-wire.js';
import { customLivery, isCustomLivery, parseLivery, VEHICLES } from '../garage/garage.js';

export const APP = { LOOK: 26, PAINT: 27 };
const SOON_MS = 10000, REPEAT_MS = 120000;
const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const hex = (r, g, b) => '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');

export function createAppearance({ others, car, send, show }) {   // show(p): draw p again with what it now has
  let ver = 0, bytes = null, bytesFor = undefined, packing = false;
  driver.onChange(() => { ver++; });
  const pack = () => {   // my Autista once the creator's lists have loaded (the default man for a player who never made one)
    const spec = driver.spec(); if (bytes && bytesFor === spec) return true;
    if (!packing) { packing = true; import('../garage/driver-compose.js').then(async c => { const m = await c.loadManifest(); bytes = packLook(c.cleanSpec(spec || c.defaultSpec()), m); bytesFor = spec; }).catch(() => {}).finally(() => { packing = false; }); }
    return false;
  };
  const paint = () => {
    if (car.onFoot || !VEHICLES.some(v => v.id === car.type) || !isCustomLivery(car.livery)) return [APP.PAINT, 0, 0, 0, 0, 0, 0, 0];
    const p = parseLivery(car.livery), t = p.trim ? rgb(p.trim) : [0, 0, 0];
    return [APP.PAINT, 1 | (p.trim ? 2 : 0), ...rgb(p.body), ...t];
  };
  let cached;
  function payload() {
    if (cached && cached.ver === ver && cached.onFoot === car.onFoot && cached.type === car.type && cached.livery === car.livery && cached.bytes === bytes) return cached;
    const key = ver + '|' + car.onFoot + '|' + car.type + '|' + car.livery, look = Uint8Array.from([APP.LOOK, ...bytes]), pb = paint(), custom = !!(pb[1] & 1);
    return cached = { ver, onFoot: car.onFoot, type: car.type, livery: car.livery, bytes, key, look, pb: Uint8Array.from(pb), custom };
  }
  function update(now) {
    let packet;
    for (const p of others.values()) {
      if (!p.shown) continue;
      // Map dots need no driver or paint. Start 200 m before the car appears,
      // including for asymmetric sets where the other phone draws us first.
      if (p.far && (p.x - car.x) ** 2 + (p.z - car.z) ** 2 > 600 ** 2) continue;
      if (!packet) {
        if (!pack()) return;
        packet = payload();
      }
      const { key, look, pb, custom } = packet;
      if (p.appKey !== key) { p.appKey = key; p.appAt = 0; p.appN = 0; p.appPaintAt = 0; p.appClear = 0; }
      const wait = p.appN < 2 ? SOON_MS : REPEAT_MS;
      if (!p.appAt || now - p.appAt >= wait) { if (!send(p.handle, look)) return; p.appAt = now; p.appN++; }
      if ((custom || p.appCustom) && (!p.appPaintAt || now - p.appPaintAt >= wait)) {
        if (!send(p.handle, pb)) return;
        p.appPaintAt = now; if (custom) p.appCustom = true; else if (++p.appClear >= 2) p.appCustom = false;   // "no custom paint any more" is said twice, then no more
      }
    }
  }
  // b: the direct bytes from player p (first byte 26 or 27). False when it is not one a real game sends. Nothing here may throw.
  function receive(p, b) {
    if (b[0] === APP.LOOK) {
      if (b.length !== 1 + LOOK_BYTES) return false;
      const look = b.slice(1);
      if (!p.look || p.look.some((v, i) => v !== look[i])) { p.look = look; if (p.shown) show(p); }
      return true;
    }
    if (b[0] === APP.PAINT) {
      if (b.length !== 8 || (b[1] & ~3)) return false;
      const id = b[1] & 1 ? customLivery(hex(b[2], b[3], b[4]), b[1] & 2 ? hex(b[5], b[6], b[7]) : null) : null;
      if (id !== (p.paint || null)) { p.paint = id; if (p.shown) show(p); }
      return true;
    }
    return false;
  }
  return { update, receive };
}

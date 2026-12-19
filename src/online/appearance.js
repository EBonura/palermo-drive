// What other players see of a player beyond the vehicle's name, kind, finish and parts (the owner, 11 Dec 2026: the characters of other players still looked a little different from the real ones).
// Direct messages (a TO frame, 8 bytes at most, only to a player near enough to be held), nothing changes on the relay; a game from before drops them as unknown.
//   LOOK  [26, 7 bytes]   the sender's Autista (src/sciarra/look-wire.js packLook): drawn on foot as that person and in a vehicle as the driver in the seat. Until it comes the walker is made up from the name and the driver is the stock man.
//   PAINT [27, flags, body r g b, trim r g b]   a custom paint of the sender's vehicle (the finish list holds only the stock ones, so it went out as the first stock finish). flags: bit 0 custom, bit 1 a trim colour follows
//   INK   [33, 4 bytes]   custom tattoos only. A zero payload clears previously sent ink.
// The look goes to each player we draw when they first show up, whenever ours changes, once more ten seconds later (the relay drops a direct message to a player that does not hold us yet)
// and then every two minutes. The paint goes the same way, but only when there is one to tell: a custom one, or that the custom one they were told is gone.
// send() refuses while the allowance of direct messages is not nearly whole (src/online/online.js direct): the looks wait, they never take a slap's or a Sciarra's place.
import { driver } from '../garage/driver.js';
import { packLook, LOOK_BYTES, INK_BYTES } from '../sciarra/look-wire.js';
import { customLivery, isCustomLivery, parseLivery, VEHICLES } from '../garage/garage.js';

export const APP = { LOOK: 26, PAINT: 27, INK: 33 };
const SOON_MS = 10000, REPEAT_MS = 120000;
const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const hex = (r, g, b) => '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');

export function createAppearance({ others, car, send, show }) {   // show(p): draw p again with what it now has
  // The 3D wardrobe is already in the game. No request for the 2D sheet
  // manifest and no asynchronous race with accepting a challenge.
  const clearInk = new Uint8Array(1 + INK_BYTES);
  clearInk[0] = APP.INK;
  const paint = () => {
    if (car.onFoot || !VEHICLES.some(v => v.id === car.type) || !isCustomLivery(car.livery)) return [APP.PAINT, 0, 0, 0, 0, 0, 0, 0];
    const p = parseLivery(car.livery), t = p.trim ? rgb(p.trim) : [0, 0, 0];
    return [APP.PAINT, 1 | (p.trim ? 2 : 0), ...rgb(p.body), ...t];
  };
  let cached;
  function payload() {
    const spec = driver.spec();
    if (cached && cached.spec === spec && cached.onFoot === car.onFoot && cached.type === car.type && cached.livery === car.livery) return cached;
    const bytes = packLook(spec);
    const look = Uint8Array.from([APP.LOOK, ...bytes.subarray(0, LOOK_BYTES)]);
    const ink = bytes.length > LOOK_BYTES ? Uint8Array.from([APP.INK, ...bytes.subarray(LOOK_BYTES)]) : clearInk;
    const pb = Uint8Array.from(paint());
    return cached = { spec, onFoot: car.onFoot, type: car.type, livery: car.livery,
      look, ink, pb, baseKey: look.join(), inkKey: ink === clearInk ? '' : ink.join(), paintKey: (pb[1]&1) ? pb.join() : '' };
  }
  // Each channel repeats independently. Getting out, changing a paint colour
  // or switching vehicles must not rebroadcast a player's clothes or ink.
  function share(p, channel, key, msg, now) {
    const last = p[channel];
    if (!last && !key) return true;
    const changed = !last || key !== last.key;
    if (!changed && (now < last.next || (!key && last.retried))) return true;
    if (!send(p.handle, msg)) return false;
    p[channel] = {key, next: now + (changed ? SOON_MS : REPEAT_MS), retried: !changed};
    return true;
  }
  function battleLook(handle) {
    const packet = payload(), p = others.get(handle);
    // A challenge can precede the first street update. Any missing ink still
    // uses the low priority cosmetics budget, leaving the handshake its slots.
    if (p) share(p, 'sentInk', packet.inkKey, packet.ink, performance.now());
    return packet.look.subarray(1);
  }
  function update(now) {
    let packet;
    for (const p of others.values()) {
      if (!p.shown) continue;
      // Map dots need no driver or paint. Start 200 m before the car appears,
      // including for asymmetric sets where the other phone draws us first.
      if (p.far && (p.x - car.x) ** 2 + (p.z - car.z) ** 2 > 600 ** 2) continue;
      packet ||= payload();
      if (!share(p, 'sentInk', packet.inkKey, packet.ink, now) ||
          !share(p, 'sentLook', packet.baseKey, packet.look, now) ||
          !share(p, 'sentPaint', packet.paintKey, packet.pb, now)) return;
    }
  }
  function applyLook(p, base) {
    const ink = p.ink;
    const next = ink ? Uint8Array.from([...base, ...ink]) : base.slice();
    if (p.look && p.look.length === next.length && p.look.every((v,i) => v === next[i])) return;
    p.look = next;
    if (p.shown) show(p);
  }
  // Both PVP.LOOK and APP.LOOK carry the same base bytes. Ink may arrive
  // before either or remain unchanged across a wardrobe update.
  function receiveLook(p, b) {
    if (b.length !== 1 + LOOK_BYTES) return false;
    applyLook(p, b.subarray(1));
    return true;
  }
  function receive(p, b) {
    if (b[0] === APP.LOOK) return receiveLook(p, b);
    if (b[0] === APP.INK) {
      if (b.length !== 1 + INK_BYTES || (b[4] & 0xc0)) return false;
      const ink = b.slice(1);
      p.ink = ink.some(Boolean) ? ink : null;
      if (p.look) applyLook(p, p.look.subarray(0, LOOK_BYTES));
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
  return { update, receive, receiveLook, battleLook };
}

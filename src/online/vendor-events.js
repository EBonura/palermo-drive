// The relay already forwards up to eight direct bytes to a nearby watcher.
// Only local interactions go over the wire. Position comes from the last
// accepted player state, never an arbitrary point supplied in this message.
export const TAKEN = 30, LAUNCH = 31;
const validId = id => Number.isInteger(id) && id >= 0 && id < 65535;
const validSpeed = (x,z,y) => Math.hypot(x,z) <= 32 && y >= 0 && y <= 16;

export function vendorFrame(id, kind, vx, vz, vy) {
  if (!validId(id)) return null;
  if (kind === 'taken') return Uint8Array.of(TAKEN, id, id >> 8);
  if (kind !== 'launch' || ![vx,vz,vy].every(Number.isFinite) || !validSpeed(vx,vz,vy)) return null;
  // Truncate towards zero so rounding cannot exceed the accepted speed.
  return Uint8Array.of(LAUNCH, id, id >> 8, 128 + Math.min(127, Math.trunc(vx * 4)), 128 + Math.min(127, Math.trunc(vz * 4)), Math.round(vy * 8));
}

function near(p, center, max, now) {
  return p.shown && now >= p.lastRx && now - p.lastRx <= (p.parked ? 16000 : 5000) &&
    Math.hypot(p.x - center.x, p.z - center.z) <= max;
}

export function vendorEvents(traffic, others, car, send, active) {
  let last = -Infinity, applying = false;
  traffic.onVendorEvent = (v, kind, vx, vz, vy) => {
    if (applying || !active() || !others.size || !(Math.hypot(v.x-car.x,v.z-car.z) <= 15)) return;
    const now = performance.now();
    if (now - last < 500) return;
    const bytes = vendorFrame(v.vendorId, kind, vx, vz, vy);
    if (!bytes) return;
    const peers = [];
    for (const p of others.values()) if (near(p,v,100,now)) peers.push(p);
    const dist = p => (p.x-v.x)**2 + (p.z-v.z)**2;
    peers.sort((a,b) => dist(a)-dist(b));
    for (let i=0; i<peers.length && i<4; i++) {
      if (!send(peers[i].handle, bytes)) break;
      last = now;
    }
  };
  return (p, bytes, now) => {
    if (!active() || !near(p,car,120,now) || now - (p.lastVendor ?? -Infinity) < 450) return false;
    const taken = bytes[0] === TAKEN;
    if ((!taken && bytes[0] !== LAUNCH) || bytes.length !== (taken ? 3 : 6)) return false;
    const id = bytes[1] | bytes[2] << 8;
    if (!validId(id)) return false;
    const vx = taken ? 0 : (bytes[3]-128)/4, vz = taken ? 0 : (bytes[4]-128)/4, vy = taken ? 0 : bytes[5]/8;
    if (!validSpeed(vx,vz,vy)) return false;
    p.lastVendor = now;
    applying = true;
    try {
      return traffic.receiveVendorEvent?.(id, taken ? 'taken' : 'launch', p.x,p.z,vx,vz,vy,p) !== false;
    } finally { applying = false; }
  };
}

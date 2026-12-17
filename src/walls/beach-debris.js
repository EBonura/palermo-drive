import { startSweep, sweepDebris } from './street-impact.js';
// The door keeps its number, gables travel with the end walls, and the
// soffit stays with the roof. The low concrete doorstep stays on the sand.
// Ranges are triangle offsets in cabinGeos(), before the renderer sorts them.
const groups = [
  [
    [0, 0, 6],
    [0, 24, 3],
    [0, 72, 6],
  ],
  [[0, 6, 6]],
  [[0, 12, 6]],
  [
    [0, 18, 6],
    [0, 27, 3],
  ],
  [
    [0, 30, 18],
    [1, 0, 12],
  ],
];
const active = new Set();
const LIMIT = 16;
const G = 15;

function vertices(range, offset, count) {
  const { geometry: g, start } = range;
  const ids = range.linear ? Array.from({length:count},(_,i)=>start+i) : [...new Set(g.partIndex.subarray(start + offset, start + offset + count))];
  const { position: p, normal: n } = g.attributes;
  const data = new Float32Array(ids.length * 6);
  let lo = Infinity,
    hi = -1;
  for (let i = 0; i < ids.length; i++) {
    const j = ids[i];
    lo = Math.min(lo, j);
    hi = Math.max(hi, j);
    data.set(p.array.subarray(j * 3, j * 3 + 3), 6 * i);
    data[6*i+3]=n.getX(j); data[6*i+4]=n.getY(j); data[6*i+5]=n.getZ(j);
  }
  return { ids, p, n, data, lo, hi };
}

export function launchBeachDebris(f, speed) {
  // Bound the cost of driving lengthwise through several rows.
  if (active.size >= LIMIT) land(active.values().next().value);
  const v = Math.min(speed, 24);
  if (f.kind !== 'cabin') {
    if(f.localYaw !== undefined) {
      const c=Math.cos(f.localYaw), s=Math.sin(f.localYaw), {dx,dz}=f;
      f.dx=c*dx-s*dz;
      f.dz=s*dx+c*dz;
    }
    const umbrella = f.kind === 'parasol';
    const start = f.height ? f.height / 2 : umbrella ? 1.55 : .2, end = .025;
    const seed = Math.sin(f.x * 31 + f.z * 17);
    const up = f.kind === 'lamp' ? 1 : (umbrella ? 6 : 3) + v * .23 + seed;
    const duration = (up + Math.sqrt(up * up + 2 * G * (start - end))) / G;
    f.motion = [{
      runs: f.ranges.map(r => vertices(r, 0, r.count)),
      ax: f.dx, az: f.dz, x: f.x, z: f.z, start, end, up, duration,
      vx: f.dx * (3 + v * .4) - f.dz * seed * 3,
      vz: f.dz * (3 + v * .4) + f.dx * seed * 3,
      spin: (f.kind === 'lamp' ? .5 : umbrella ? 2.5 : 2) * Math.PI, yaw: seed * 5
    }];
    if (f.localYaw === undefined) startSweep(f.motion[0],f.x,f.z);
    else if (f.worldX !== undefined) {
      const b=f.motion[0], c=Math.cos(f.localYaw), s=Math.sin(f.localYaw);
      b.local={c,s,vx:c*b.vx+s*b.vz,vz:c*b.vz-s*b.vx};
      startSweep(b,f.worldX+c*f.x+s*f.z,f.worldZ+c*f.z-s*f.x);
    }
    active.add(f);
    return;
  }
  f.motion = groups.map((parts, i) => {
    const runs = parts.map(([r, o, n]) => vertices(f.ranges[r], o, n));
    const roof = i === 4,
      normal = runs[0].data;
    const ax = roof ? f.dx : normal[3],
      az = roof ? f.dz : normal[5];
    const side = roof ? 0 : i % 2 ? 0.64 : 0.68;
    const start = roof ? 2.12 : 1.06;
    const seed = Math.sin(f.x * 31 + f.z * 17 + i * 4);
    const up = (roof ? 6 : 4) + v * 0.19 + seed;
    const end = roof ? 0.11 : 0.04 + 0.025 * i;
    const duration = (up + Math.sqrt(up * up + 2 * G * (start - end))) / G;
    const lateral = seed * 2.6;
    return {
      runs,
      ax,
      az,
      x: f.x + side * ax,
      z: f.z + side * az,
      start,
      end,
      up,
      duration,
      vx: f.dx * (2 + v * 0.29) + ax * 2.8 - f.dz * lateral,
      vz: f.dz * (2 + v * 0.29) + az * 2.8 + f.dx * lateral,
      spin: (roof ? 2 : 1.5) * Math.PI,
      yaw: seed * 4.3,
    };
  });
  for (const b of f.motion) startSweep(b,b.x,b.z);
  active.add(f);
}

function move(f, b, t) {
  const { ax, az, x, z, runs, duration } = b;
  const u = Math.min(1, t / duration),
    bounce = Math.min(1, Math.max(0, (t - duration) / 0.32));
  const a = b.spin * u + 0.25 * Math.sin(Math.PI * bounce),
    s = Math.sin(a),
    c = Math.cos(a);
  const yaw = b.yaw * (u + 0.09 * bounce),
    cy = Math.cos(yaw),
    sy = Math.sin(yaw);
  const travel = duration * (u - 0.24 * u * u) + 0.12 * bounce;
  const ox = x + b.vx * travel,
    oz = z + b.vz * travel;
  let floor = Infinity;
  for (const { ids, p, n, data } of runs) {
    for (let j = 0; j < ids.length; j++) {
      const k = j * 6,
        id = ids[j];
      for (let r = 0; r <= 3; r += 3) {
        const dx = data[k + r] - (r ? 0 : x),
          dy = data[k + r + 1] - (r ? 0 : f.y + b.start),
          dz = data[k + r + 2] - (r ? 0 : z);
        const depth = ax * dx + az * dz,
          shift = (c - 1) * depth + s * dy;
        const X = dx + shift * ax,
          Y = c * dy - s * depth,
          Z = dz + shift * az;
        if (r) n.setXYZ(id, cy * X - sy * Z, Y, sy * X + cy * Z);
        else {
          p.setXYZ(id, ox + cy * X - sy * Z, Y, oz + sy * X + cy * Z);
          floor = Math.min(floor, Y);
        }
      }
    }
  }
  const y =
    f.y + Math.max(-floor + b.end, b.start + b.up * t - 0.5 * G * t * t) + 0.23 * 4 * bounce * (1 - bounce);
  if (b.fromX !== undefined && t <= duration) {
    if (b.local) {
      const {c,s,vx,vz}=b.local;
      sweepDebris(b,f.worldX+c*ox+s*oz,f.worldY+y,f.worldZ+c*oz-s*ox,vx,vz);
    } else sweepDebris(b,ox,y,oz,b.vx,b.vz);
  }
  for (const { ids, p, n, lo, hi } of runs) {
    for (const id of ids) p.setY(id, p.getY(id) + y);
    for (const attr of [p, n]) {
      attr.addUpdateRange(lo * 3, (hi - lo + 1) * 3);
      attr.needsUpdate = true;
    }
  }
  return bounce === 1;
}

export function detachBeachDebris(f) {
  active.delete(f);
  f.motion = null;
}
function land(f) {
  for (const b of f.motion) if (!b.done) move(f, b, 10);
  detachBeachDebris(f);
}
export function tickBeachDebris(dt) {
  if (!active.size) return;
  for (const f of active) {
    f.elapsed += dt;
    let done = true;
    for (const b of f.motion) {
      if (!b.done) b.done = move(f, b, f.elapsed);
      if (!b.done) done = false;
    }
    if (done) detachBeachDebris(f);
  }
}

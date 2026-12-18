// Impact-only broad phase. A thrown piece sweeps its recent path in the existing
// wall grid. Never recurse while the grid, flyer pool or animation set is iterating.
let hooks,
  grid,
  secondary = false,
  budget = 0;
const pending = [];
let onBreak;
export function shareBreaks(callback){onBreak=callback;}
// Only loose props with registered edges. Never invoke fence or market
// handlers that could grant a reward or trigger an unrelated local mission.
function fingerprint(s){
  const kind=s.fn.kind;
  let h=Math.round((s[2]-s[0])*16)*17+Math.round((s[3]-s[1])*16);
  for(let i=0;i<kind.length;i++)h=(h*31+kind.charCodeAt(i))|0;
  return h&255;
}
export function replayBreak(x,z,vx,vz,key,px,pz){
  const speed=Math.hypot(vx,vz);
  if(!grid || secondary || !(speed>=1 && speed<=65) || !((x-px)**2+(z-pz)**2<=16**2))return false;
  let target;
  grid.query(x-.1,z-.1,x+.1,z+.1,s=>{
    const f=s.fn;
    if(!target && f?.edges && !f.gone && Math.abs((s[0]+s[2])*.5-x)<.04 &&
       Math.abs((s[1]+s[3])*.5-z)<.04 && f.edges.includes(s) && fingerprint(s)===key)target=s;
  });
  if(!target)return false;
  secondary=true;
  try{return hooks.breakFence(target,speed,-vx/speed,-vz/speed,{vx,vz});}
  finally{secondary=false;}
}
const light = new Set(['parasol', 'lounger', 'table', 'chair', 'planter', 'cone', 'bench']);
export function installImpacts(api, walls) {
  hooks = api;
  grid = walls;
  const hit = api.breakFence;
  api.breakFence = (s, speed, nx, nz, car) => {
    const x = (s[0] + s[2]) * 0.5,
      z = (s[1] + s[3]) * 0.5;
    // strike clears its edges and slows the caller.
    const key=onBreak && !secondary && s.fn?.edges ? fingerprint(s) : -1;
    const vx=car.vx,vz=car.vz;
    const broken = hit(s, speed, nx, nz, car);
    if (broken && s.fn?.gone) streetImpact(x, z, Math.max(speed, Math.hypot(car.vx, car.vz) * 0.5));
    if(broken && s.fn?.gone && key>=0)onBreak(x,z,vx,vz,key);
    return broken;
  };
}

export function streetImpact(x, z, speed) {
  if (hooks && speed >= 2) hooks.streetImpact = { x, z, speed, seq: (hooks.streetImpact?.seq || 0) + 1 };
}

export function startSweep(body, x, z) {
  body.spent = secondary;
  body.fromX = x;
  body.fromZ = z;
  body.travelled = 0;
}

export function sweepDebris(body, x, y, z, vx, vz) {
  if (!grid || body.spent) return;
  const a = body.fromX,
    b = body.fromZ,
    dx = x - a,
    dz = z - b,
    d2 = dx * dx + dz * dz;
  if (d2 < 0.09) return;
  body.fromX = x;
  body.fromZ = z;
  body.travelled += Math.sqrt(d2);
  if (body.travelled > 7 || vx * vx + vz * vz < 25) {
    body.spent = true;
    return;
  }
  if (!budget || pending.length >= 3) return;
  budget--;
  let target,
    first = Infinity,
    stop = Infinity;
  grid.query(
    Math.min(a, x) - 0.35,
    Math.min(b, z) - 0.35,
    Math.max(a, x) + 0.35,
    Math.max(b, z) + 0.35,
    (s) => {
      const f = s.fn;
      if (f?.gone) return;
      const rx = s[0] - a,
        rz = s[1] - b,
        ex = s[2] - s[0],
        ez = s[3] - s[1];
      const den = dx * ez - dz * ex;
      const t = (rx * ez - rz * ex) / den,
        u = (rx * dz - rz * dx) / den;
      const crosses = t >= 0 && t <= 1 && u >= 0 && u <= 1;
      const stall = f?.mk && f.part === 2;
      if (!stall && !(f?.edges && light.has(f.kind))) {
        if (crosses && y < (s.top ?? Infinity)) stop = Math.min(stop, t);
        return;
      }
      const floor = stall ? f.mk.y[f.i] : s.crest - (f.height ?? (f.kind === 'parasol' ? 2.5 : 0.65));
      const top = stall ? floor + 0.85 : s.crest;
      if (!(y > floor - 0.35 && y < top + 0.35)) return;
      // The centre can narrowly miss a chair or a stack of crates.
      const q = Math.max(0, Math.min(1, ((dx - rx) * ex + (dz - rz) * ez) / (ex * ex + ez * ez || 1)));
      if (!crosses && (dx - rx - q * ex) ** 2 + (dz - rz - q * ez) ** 2 > 0.35 ** 2) return;
      const contact = crosses ? t : 1;
      if (contact < first) {
        first = contact;
        target = s;
      }
    },
  );
  if (stop < first) body.spent = true;
  else if (target) {
    body.spent = true;
    pending.push({ target, vx, vz, x: target[0], z: target[1] });
  }
}

export function beginImpactFrame() {
  budget = 8;
  if (!pending.length) return;
  secondary = true;
  try {
    for (const { target: s, vx, vz, x, z } of pending) {
      if (s.fn.gone || s[0] !== x || s[1] !== z || (s.fn.edges && !s.fn.edges.includes(s))) continue;
      const v = Math.hypot(vx, vz),
        speed = Math.min(13, v * 0.58);
      hooks.breakFence(s, speed, -vx / v, -vz / v, { vx: (vx / v) * speed, vz: (vz / v) * speed });
    }
  } finally {
    pending.length = 0;
    secondary = false;
  }
}

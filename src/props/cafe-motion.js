// The table and each seat have their own slot in the existing instanced prop
// batches. Keep the old terrace layouts, including the slightly skew seats.
const cafeSeats = {
  cafe_table: [[-.56, 0, Math.PI / 2 + .06], [.56, 0, -Math.PI / 2 - .05], [.04, .56, Math.PI + .08]],
  cafe_table_b: [[-.58, .02, Math.PI / 2], [.58, -.02, -Math.PI / 2]],
};

export function placeSeats(put, model, x, y, z, rot, s) {
  const sn = Math.sin(rot) * s, cs = Math.cos(rot) * s;
  const chair = model === 'cafe_table' ? 'cafe_chair' : 'cafe_chair_b';
  for (const [a, b, yaw] of cafeSeats[model]) {
    put(chair, x + cs*a + sn*b, y, z - sn*a + cs*b, rot + yaw, s);
  }
}

// Sleep at rest, including after a shove. Reuse the 8 m collision grid so
// that only furniture currently moving in the player's vicinity costs time.
export function cafeMotion({grid, cellIJ, cellK, gAdd, gDel, gy, inB, touch, sound}) {
  const active = new Set();
  const maxOffset = 125 / 16;
  let send, time = 0, lastSound = -1;
  const registerStreetImpact = cb => { send = cb; };

  function push(c, nx, nz, speed, car = false) {
    if (!(speed >= .05)) return;
    const table = c.sp.table;
    const target = Math.min(car ? 10 : 6, speed * (car ? 1.18 : table ? .64 : .97));
    const impulse = target - (c.vx || 0)*nx - (c.vz || 0)*nz;
    if (impulse <= 0) return;
    if (speed > 1.8 && time - lastSound > .14 && !active.has(c)) {
      sound('tock', Math.min(.76, .12 + speed*.05));
      lastSound = time;
    }
    c.vx = (c.vx || 0) + impulse*nx;
    c.vz = (c.vz || 0) + impulse*nz;
    if (car && speed > 5 && !active.has(c)) c.vy = Math.min(table ? 2 : 2.75, speed*.28);
    active.add(c);
    return true;
  }

  function place(c, x, z, y) {
    const changed = cellK(x,z) !== c.gk;
    if (changed) gDel(c);
    c.x = x; c.z = z; c.y = y;
    // Derive the twist from displacement so remote poses need no angle byte.
    c.rot = c.rot0 + ((x-c.x0)*.83 + (z-c.z0)*.59) * (c.sp.table ? .34 : 1);
    if (changed) gAdd(c);
    touch(c);
  }

  // Resolve contacts locally, deferring neighbours to the next tick. Never
  // recurse through a packed terrace or mutate a cell while walking it.
  function slide(c, dt) {
    const r = c.sp.c[0][2]*c.s;
    let x = c.x + c.vx*dt, z = c.z + c.vz*dt;
    for (let i=Math.floor((x-1)/8); i<=Math.floor((x+1)/8); i++)
      for (let j=Math.floor((z-1)/8); j<=Math.floor((z+1)/8); j++) {
        const list = grid.get(cellIJ(i,j));
        if (!list) continue;
        for (const b of list) {
          if (b===c || b.dead || b.st!==0 || !b.sp?.cafe || Math.abs(c.y-b.y)>.88) continue;
          const dx=x-b.x, dz=z-b.z, gap=r+b.sp.c[0][2]*b.s, d2=dx*dx+dz*dz;
          if (d2>=gap*gap || d2<1e-9) continue;
          const d=Math.sqrt(d2), nx=dx/d, nz=dz/d;
          const share=b.sp.m/(c.sp.m+b.sp.m);
          const closing=((b.vx||0)-c.vx)*nx+((b.vz||0)-c.vz)*nz;
          if (closing>0) {
            const impulse=closing*1.22;
            c.vx+=nx*impulse*share; c.vz+=nz*impulse*share;
            if (impulse*(1-share)>.08) {
              b.vx=(b.vx||0)-nx*impulse*(1-share);
              b.vz=(b.vz||0)-nz*impulse*(1-share);
              active.add(b);
            }
          }
          x+=nx*(gap-d); z+=nz*(gap-d);
        }
      }
    // Keep the prop inside its streamed cell's padding and the signed
    // 1/16 m offset range used for neighbouring players.
    let ground=gy(x,z);
    if (!Number.isFinite(ground) || Math.abs(x-c.x0)>maxOffset || Math.abs(z-c.z0)>maxOffset ||
        ground>c.y+.3 || inB(x,z)) {
      c.vx*=-.25; c.vz*=-.25;
      x=c.x; z=c.z; ground=gy(x,z);
      if (!Number.isFinite(ground)) ground=c.y;
    }
    c.vy=(c.vy||0)-9.8*dt;
    const y=Math.max(ground,c.y+c.vy*dt);
    if (y<=ground) c.vy=c.vy< -1.2 ? -c.vy*.19 : 0;
    const drag = Math.exp(-dt * (y>ground ? .9 : c.sp.table ? 6.5 : 5));
    c.vx*=drag; c.vz*=drag;
    place(c,x,z,y);
    const asleep = y===ground && !c.vy && c.vx*c.vx+c.vz*c.vz<.05**2;
    if (asleep) {
      c.vx=c.vz=0;
      active.delete(c);
    }
    if (send && (asleep || time >= (c.nextSend || 0))) {
      const dx=Math.round((x-c.x0)*16), dz=Math.round((z-c.z0)*16);
      if (dx!==(c.sentX||0) || dz!==(c.sentZ||0)) {
        send(c.x0,c.z0,x-c.x0,z-c.z0,c.model,c);
        c.sentX=dx; c.sentZ=dz;
      }
      c.nextSend=time+.25;
    }
  }

  function step(dt) {
    time+=dt;
    let n=active.size;
    if (!n) return;
    for (const c of active) {
      if (c.dead || c.st!==0) { active.delete(c); c.vx=c.vy=c.vz=0; }
      else slide(c,dt);
      if (!--n) break;
    }
  }

  // Relay positions are absolute offsets from the authored slot, so a
  // dropped update does not accumulate drift. Never reflect a replay back.
  function applyStreetImpact(x,z,dx,dz,model) {
    if (!Number.isFinite(x+z+dx+dz) || Math.abs(x)>20000 || Math.abs(z)>20000 || Math.abs(dx)>maxOffset || Math.abs(dz)>maxOffset) return false;
    const a=Math.floor(x/8), b=Math.floor(z/8);
    for (let i=a-1;i<=a+1;i++) for (let j=b-1;j<=b+1;j++) {
      const list=grid.get(cellIJ(i,j));
      if (!list) continue;
      for (const c of list) {
        if (c.model!==model || c.dead || c.st!==0 || !c.sp?.cafe ||
            (c.x0-x)**2+(c.z0-z)**2>.05**2) continue;
        const px=c.x0+dx, pz=c.z0+dz, y=gy(px,pz);
        if (!Number.isFinite(y) || inB(px,pz)) return false;
        active.delete(c);
        c.vx=c.vy=c.vz=0;
        c.sentX=Math.round(dx*16); c.sentZ=Math.round(dz*16);
        place(c,px,pz,y);
        return true;
      }
    }
    return false;
  }

  // Crowd contacts are passive. Only a local player can set a table in motion.
  function avoidCafe(p, radius=.25) {
    let hit=false;
    const r=radius+.4;
    const hiX=Math.floor((p.x+r)/8), hiZ=Math.floor((p.z+r)/8);
    for (let i=Math.floor((p.x-r)/8);i<=hiX;i++) for(let j=Math.floor((p.z-r)/8);j<=hiZ;j++) {
      const list=grid.get(cellIJ(i,j));
      if (!list) continue;
      for (const c of list) {
        if (!c.sp?.cafe || c.st!==0 || c.dead || Math.abs(p.footY-c.y)>2.6) continue;
        const dx=p.x-c.x,dz=p.z-c.z,d2=dx*dx+dz*dz,gap=radius+c.sp.c[0][2]*c.s;
        if (d2>=gap*gap) continue;
        const d=Math.sqrt(d2);
        const push=Math.min(.1,gap-d);
        if (d>1e-6) {p.x+=dx/d*push; p.z+=dz/d*push;}
        else p.x+=push;
        hit=true;
      }
    }
    return hit;
  }

  return {push,step,avoidCafe,registerStreetImpact,applyStreetImpact};
}

// Bend a shared walk around a player, then rejoin the original path.
// The lateral axis comes from the outbound leg even on the way home.
// A walker turning around next to you should stay on the same side.
const SHOULDER = .79, LEAD = 2.35, STRAIGHT = .62;
// Mask 1 is pavement, 2 is a carriageway or grass, 3 a crossing.
// Check the whole shoulder before starting, while there is room to turn.
function room(x,z,rx,rz,delta,clear,pavement) {
  const cell = clear(x+rx*delta,z+rz*delta);
  return cell && (!pavement || cell!==2);
}

export function stepAside(pose, path, id, local, peers, dt, clear) {
  const old = path.sideStep || 0;
  if (path.seat || !path.travel) return;
  const x = pose.x, z = pose.z, rx = path.dz, rz = -path.dx;
  let leftEdge = 0, rightEdge = 0;
  let left = 0, right = 0, leftLimit = -1.1, rightLimit = 1.1;
  // Consider both shoulders before choosing, irrespective of which player
  // is local. The nearer edge of the occupied strip is the shorter detour.
  for (let i = -1; i < peers.length; i++) {
    const p = i < 0 ? local : peers[i];
    if (!p) continue;
    const dx = p.x-x, dz = p.z-z;
    if (Math.abs(dx)>2.6 || Math.abs(dz)>2.6) continue;
    const along = Math.abs(dx*path.dx + dz*path.dz);
    if (along>=LEAD) continue;
    const across = dx*rx + dz*rz;
    // Someone already standing beside the path can block an escape
    // without forcing a detour on an otherwise empty pavement.
    if (across>=SHOULDER) {
      rightLimit = Math.min(rightLimit, across-SHOULDER);
      continue;
    }
    if (across<=-SHOULDER) {
      leftLimit = Math.max(leftLimit, across+SHOULDER);
      continue;
    }
    const f = Math.min(1, (LEAD-along)/(LEAD-STRAIGHT));
    const w = f*f*(3-2*f);
    leftEdge = Math.min(leftEdge,across-SHOULDER);
    rightEdge = Math.max(rightEdge,across+SHOULDER);
    left = Math.min(left, w*(across-SHOULDER));
    right = Math.max(right, w*(across+SHOULDER));
  }
  if (!old && !right) return;
  const pavement = clear(x,z)===1;
  let goal = 0;
  if (right) {
    // Keep the chosen shoulder through small position corrections. On a
    // centreline tie the walker's street id picks the passing side.
    const bias = Math.abs(old)>.04 ? Math.sign(old)*.24 : (id&1 ? .08 : -.08);
    const preferRight = rightEdge+leftEdge < bias;
    for(let i=0;i<2;i++) {
      const positive = i===0 ? preferRight : !preferRight;
      const edge = positive ? rightEdge : leftEdge;
      // Settle back onto the path first when a new blocker closes the gap.
      if (edge<leftLimit || edge>rightLimit || old*edge<-.05 ||
          !room(x,z,rx,rz,edge,clear,pavement)) continue;
      goal = positive ? right : left;
      break;
    }
  }
  const limit = (goal ? 2.65 : 1.55)*dt;
  const step = old+Math.min(limit,Math.max(-limit,goal-old));
  const nx = x+rx*step, nz = z+rz*step;
  if (!step || !room(x,z,rx,rz,step,clear,pavement) || !room(x,z,rx,rz,step*.5,clear,pavement)) {
    path.sideStep = 0;
    return;
  }
  path.sideStep = step;
  pose.x = nx;
  pose.z = nz;
  if (pose.v && dt>0) {
    const outward = pose.h===path.h;
    const turn = Math.atan2((step-old)*(outward?1:-1),pose.v*dt);
    pose.h += Math.max(-.66, Math.min(.66, turn));
  }
}

// A day/night change or blocked path must not recycle a shared walker
// beside another player. Drivers watch the pavement too, even though
// they do not belong in the list of bodies that pedestrians step around.
export function walkerWatched(x,z,local,viewers,radius){
  const r2=radius*radius;
  if((local.x-x)**2+(local.z-z)**2<=r2)return true;
  for(let i=0;i<viewers.length;i++){
    const p=viewers[i];
    if((p.x-x)**2+(p.z-z)**2<=r2)return true;
  }
  return false;
}

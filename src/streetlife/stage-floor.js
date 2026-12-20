// Coordinates in metres, f towards the back, negative r to the audience's right.
// The deck, slope and obstacles use the same axes as the baked stage rig.
export const STAGE_D = 9.5, STAGE_W = 7.5, STAGE_DEEP = 3.6, STAGE_H = 1.1;
// Along the right-hand side between the side speaker and the back edge.
export const RAMP_F = STAGE_D + .95, RAMP_W = 1.56, RAMP_L = 4.2;
export const DJ_GAP = .5;  // half-width of the space between the rear cabinets
const front = STAGE_D - STAGE_DEEP / 2, rear = front + STAGE_DEEP, half = STAGE_W / 2;
const clamp = (x,a,b) => Math.max(a, Math.min(x,b));

export function stageFloor(cx,cz,fx,fz,base) {
  const along = (x,z) => (x-cx)*fx + (z-cz)*fz;
  const across = (x,z) => (x-cx)*fz - (z-cz)*fx;
  const ramp = (f,r) => r >= -half-RAMP_L && r < -half && Math.abs(f-RAMP_F)<=RAMP_W/2;
  function floor(x,z) {
    const f=along(x,z), r=across(x,z);
    if (f>=front && f<=rear && Math.abs(r)<=half) return base+STAGE_H;
    if (ramp(f,r)) return base+STAGE_H*(1+(r+half)/RAMP_L);
    return -Infinity;
  }
  // Circle against oriented rectangles in the stage's reference frame.
  let f,r;
  function block(a,b,l,h) {
    const u=clamp(f,a,b), v=clamp(r,l,h), df=f-u, dr=r-v, d2=df*df+dr*dr;
    if (d2>=.28*.28) return;
    if (d2>1e-10) {
      const k=.28/Math.sqrt(d2);
      f=u+k*df; r=v+k*dr;
    } else {
      const side=Math.min(f-a,b-f,r-l,h-r);
      if (side===f-a) f=a-.28;
      else if (side===b-f) f=b+.28;
      else if (side===r-l) r=l-.28;
      else r=h+.28;
    }
  }
  function resolve(c,feet,stacks) {
    const of=f=along(c.x,c.z), or=r=across(c.x,c.z);
    const y=feet-base;
    if (y>6 || y< -2) return false;
    if (y<STAGE_H-.055) {
      // A walker on the final section of ramp passes through the side lip.
      if (Math.abs(f-RAMP_F)>RAMP_W/2 || r>-half+.16 || y<STAGE_H-.14)
        block(front,rear,-half,half);
      // Block only the steep part of each side, leaving a small step at the toe.
      const edge=-half-RAMP_L+RAMP_L*Math.max(0,y+.14)/STAGE_H;
      if (edge< -half && (Math.abs(f-RAMP_F)>RAMP_W/2 || r>edge+.1))
        block(RAMP_F-RAMP_W/2,RAMP_F+RAMP_W/2,edge,-half);
    }
    for (let sign=-1;sign<=1;sign+=2) {
      const post=sign*(half+.3);
      if (y<5.2) block(front+.035,front+.365,post-.165,post+.165);
      const stack=sign*(half+.9);
      if (stacks && y<3.8) block(STAGE_D-1.05,STAGE_D-.15,stack-.65,stack+.65);
    }
    if (y<STAGE_H+.95) block(STAGE_D+.375,STAGE_D+1.125,-.9,.9);
    if (stacks && y<STAGE_H+1.8) {
      block(rear-.85,rear-.05,-2.5-DJ_GAP,-DJ_GAP);
      block(rear-.85,rear-.05,DJ_GAP,2.5+DJ_GAP);
    }
    if (f===of && r===or) return false;
    c.x=cx+f*fx+r*fz; c.z=cz+f*fz-r*fx;
    return true;
  }
  return {floor,resolve};
}

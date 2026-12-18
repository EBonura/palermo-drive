// Each direction has an analytic stop-to-stop profile. Sample by relay time,
// so entering mid-trip or dropping frames never requires simulating past ticks.
const speed=9, acc=.9, dec=1.1;
export function tramSchedule(pt) {
  const legs=[];
  let from=4, period=0;
  function leg(to,dwell) {
    const d=to-from;
    if(d<=0)return;
    const v=Math.min(speed,Math.sqrt(2*d/(1/acc+1/dec)));
    const up=v/acc, down=v/dec, cruise=Math.max(0,d/v-(up+down)/2);
    const arrival=period+up+cruise+down;
    legs.push({from,to,v,up,cruise,start:period,arrival,end:arrival+dwell});
    period=arrival+dwell;
    from=to;
  }
  for(const st of pt.stops)if(st.s>from+5 && st.s<pt.L-7)leg(st.s-1,9);
  leg(pt.L-2,6);
  return {legs,period};
}
export function tramAt(out,a,b,seconds) {
  let t=seconds%(a.schedule.period+(b?.schedule.period||0));
  if(t>=a.schedule.period && b){ t-=a.schedule.period;a=b; }
  const {legs}=a.schedule;
  let i=0,j=legs.length-1;
  while(i<j){
    const k=(i+j)>>1;
    if(t<legs[k].end)j=k;else i=k+1;
  }
  const leg=legs[i],dt=t-leg.start;
  out.pt=a;out.dwell=t>=leg.arrival ? leg.end-t : 0;
  if(t>=leg.arrival){out.s=leg.to;out.v=0;}
  else if(dt<leg.up){out.s=leg.from+.5*acc*dt*dt;out.v=dt*acc;}
  else if(dt<leg.up+leg.cruise){out.s=leg.from+leg.v*(dt-leg.up*.5);out.v=leg.v;}
  else { const left=leg.arrival-t;out.s=leg.to-.5*dec*left*left;out.v=left*dec; }
}

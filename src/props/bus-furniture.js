// AMAT shelter and stop. Green frame, light roof, separate blue-white table.
// https://palermo.repubblica.it/cronaca/2024/06/21/news/bus_amat_palermo_ritardi-423267541/
// https://palermo.mobilita.org/2016/07/22/arrivano-le-nuove-tabelle-amat-presso-le-fermate/
// https://4travel.jp/travelogue/11245235
import { Color } from 'three';

const paint = new Color('#21574e'), edge = new Color('#497971'), foot = new Color('#263935');
const enamel = new Color('#e9e2c9'), silver = new Color('#b8c2c0');
const blue = new Color('#194d85'), gold = new Color('#eda735');

// Both boards replace a length of mast. Print the flag directly on the
// casing and leave a narrow dark frame around the timetable.
export function stopPole(m, slab, detail) {
  function casework(w,y,h,d,col,print) {
    m.ctr=[0,y+h/2,0];
    for(const k of [-1,1]){
      const x=w*k,z=d*k;
      const board = print==='routes';
      if(detail && !board)m.swatch(print);
      m.face(detail && !board ? enamel : col,[[-x,y,z],[x,y,z],[x,y+h,z],[-x,y+h,z]]);
      m.face(col,[[x,y,-d],[x,y,d],[x,y+h,d],[x,y+h,-d]]);
    }
    for(const h1 of [y,y+h])m.face(col,[[-w,h1,-d],[w,h1,-d],[w,h1,d],[-w,h1,d]]);
    m.ctr=null;
    if(detail && print==='routes')for(const k of [-1,1]){
      const x=k*(w-.015);
      m.panel(-x,y+.018,x,y+h-.018,k*(d+.003),print);
    }
  }
  slab(m,-.035,-.07,-.035,.035,1.24,.035,foot);
  casework(.181,1.24,.746,.052,foot,'routes');
  slab(m,-.035,1.986,-.035,.035,2.38,.035,foot);
  casework(.255,2.38,.51,.031,blue,'bus');
}

// The shelter is paired with the stop at the same anchor. Keep the mast in
// the central gap between seats, with the flag clearing even the crown of
// the roof. Use opaque tinted panes to avoid transparency sorting per stop.
export function stopShelter(m, slab, detail) {
  const panel=(x0,y0,x1,y1,z,color)=>m.face(color,[[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]]);
  const glass = new Color('#91b6b3'), glint = new Color('#d5e3de');
  const span=1.434;
  const arc=[[-.55,2.195],[-.29,2.293],[.24,2.319],[.53,2.233]];
  for(let i=1;i<arc.length;i++){
    const [a,y]=arc[i-1],[b,h]=arc[i];
    m.face(i===2?edge:paint,[[-span,y,a],[-span,h,b],[span,h,b],[span,y,a]]);
    for(const x of [-span,span])m.face(paint,[[x,y,a],[x,h,b],[x,h-.072,b],[x,y-.072,a]]);
  }
  panel(-span,2.127,span,2.235,.53,paint);
  panel(-span,2.151,span,2.18,.535,enamel);
  panel(-span,2.11,span,2.20,-.55,paint);

  for(const x of [-1.34,1.34]) {
    slab(m,x-.047,-.05,-.499,x+.047,2.216,-.395,paint);
    const k=Math.sign(x);
    m.face(edge,[[x,1.92,-.404],[x,2.22,-.404],[x,2.23,.382]]);
    // Pressed seats and a folded front lip on cantilevers.
    const a=k*.19, b=k*1.19;
    m.face(silver,[[a,.44,-.39],[a,.47,.03],[b,.47,.03],[b,.44,-.39]]);
    panel(a,.414,b,.47,.03,edge);
    for(const z of [-.27,-.13]) {
      const y=.444+(z+.39)/14;
      m.face(foot,[[a,y,z],[a,y+.001,z+.012],[b,y+.001,z+.012],[b,y,z]]);
    }
    slab(m,k*.69-.038,-.05,-.25,k*.69+.038,.45,-.18,paint);
  }
  // Safety band and transoms on the windscreen. The full-height verticals
  // divide the reflections and hold the printed departures case.
  m.face(glass,[[-1.33,.41,-.454,.48],[1.33,.41,-.454,.56],[1.33,2.19,-.454,.92],[-1.33,2.19,-.454,.72]]);
  for(const x of [-1.27,-1.01,-.25,.17,.81]){
    const w=x===-1.27 ? .21 : .07;
    m.face(glint,[[x,.53,-.449],[x+w,.53,-.449],[x+w+.37,2.15,-.449],[x+.37,2.15,-.449]],.59);
  }
  for(const z of [-.444,-.461]){
    panel(-1.33,.389,1.33,.49,z,paint);
    panel(-1.33,1.125,1.33,1.22,z,paint);
    panel(-1.33,1.225,1.33,1.256,z,gold);
    panel(-1.33,2.13,1.33,2.21,z,edge);
    for(const x of [-.64,.64])panel(x-.028,.49,x+.028,2.13,z+(z<-.45?-.004:.004),paint);
  }
  // Print the route table on both sides of the windscreen.
  m.box(.718,.845,-.502,1.246,1.902,-.356,foot,1,1);
  if(detail){
    m.panel(.742,.875,1.222,1.872,-.352,'routes');
    m.panel(1.222,.875,.742,1.872,-.506,'routes');
  } else panel(.742,.875,1.222,1.872,-.352,enamel);
}

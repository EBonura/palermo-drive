// Hardware only. Keep the lens and globe positions of environment/daynight.js.
// https://panormus.es/Palermo/Via-Vittorio-Emanuele/Piazza-Marina.html
// https://palermo.gds.it/articoli/cronaca/2024/12/09/amg-a-palermo-nuovi-proiettori-a-led-per-gli-spazi-esterni-di-sette-chiese-e-per-la-villetta-di-via-trabucco-a94dec31-d7dc-40c4-90a8-40c9916f220f/
import * as THREE from 'three';
const colour=h=>new THREE.Color(h);
const cast=colour('#2b3938'), steel=colour('#939ca0'), lens=colour('#fff2cf');

// Twin upturned outriggers. A triangular section closes the underside as
// seen from a car without adding end caps hidden inside the head and stem.
export function streetLight(m){
  m.prism(0,0,-.06,.64,.18,.13,5,cast,{k0:.65});
  m.prism(0,0,.64,8.44,.115,.065,5,steel,{cap:false});
  for(const k of [-1,1]){
    const x=1.45*k;
    m.ctr=[.59*k,8.58,0];
    const ring=(a,y,w)=>[[a*k,y-w,-w],[a*k,y-w,w],[a*k,y+w,0]];
    const A=ring(0,8.36,.077), B=ring(1.17,8.84,.046);
    for(let i=0;i<3;i++) {
      const j=(i+1)%3;
      m.face(steel,[A[i],A[j],B[j],B[i]]);
    }
    const rim=[[x-.37,8.76,-.165],[x+.37,8.76,-.165],[x+.37,8.76,.165],[x-.37,8.76,.165]];
    const cap=rim.map(([a,,b])=>[x+(a-x)*.76,8.91,b*.81]);
    m.ctr=[x,8.83,0];
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      m.face(cast,[rim[i],rim[j],cap[j],cap[i]]);
    }
    m.face(steel,cap);
    m.face(lens,rim);
    m.ctr=null;
  }
}

// Five milk-glass globes, with one flared iron socket per branch. All the
// branches start in the shaft, including the taller central fixture.
export function squareLight(m) {
  const brass=colour('#96784d');
  function globe(x,y,z,r,h) {
    const equator=[[x+r,y,z],[x,y,z+r],[x-r,y,z],[x,y,z-r]];
    m.ctr=[x,y,z];
    for(let i=0;i<4;i++){
      const a=equator[i], b=equator[(i+1)%4];
      m.face(lens,[a,b,[x,y+h,z,1.1]]);
      m.face(lens,[a,b,[x,y-h,z,.55]]);
    }
    m.ctr=null;
  }
  m.prism(0,0,-.05,.9,.22,.14,4,cast,{k0:.55});
  m.prism(0,0,.9,4.18,.081,.045,5,cast,{cap:false});
  m.prism(0,0,3.38,3.5,.084,.144,4,brass,{cap:false});
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2+.78, x=Math.cos(a)*.4, z=Math.sin(a)*.4;
    m.ctr=[x*.5,3.74,z*.5];
    const stem=[[-.04,-.04],[.04,-.04],[.04,.04],[-.04,.04]];
    const seat=stem.map(([a,b])=>[x+a*1.42,4.017,z+b*1.42]);
    for(let j=0;j<4;j++){
      const n=(j+1)%4, A=stem[j], B=stem[n];
      m.face(cast,[[A[0],3.49,A[1]],[B[0],3.49,B[1]],seat[n],seat[j]]);
    }
    globe(x,4.15,z,.17,.2);
  }
  globe(0,4.35,0,.18,.22);
}

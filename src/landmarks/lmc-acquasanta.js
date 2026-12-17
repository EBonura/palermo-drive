// Piazza Acquasanta, Madonna della Lettera. Front, side and aerial views:
// https://pasqualinonet.wixsite.com/acquasanta/madonnadeellalettera
// OSM w1327184632. Local +Z faces the piazza. The roofs meet at right angles
// behind the entrance; the two lunette windows face the flat terrace.
import { PI, begin, end, defMat, initShared, groundY, bx, frame, mul, tr, rotY, prism,
  panel, gable, lathe, archShape, extrude, cyl, rail } from './lmc-kit.js';

const name = 'Madonna della Lettera (Acquasanta)';
const cream = '#f4d99e', trim = '#fff5e5';

function facade(g,w,h) {
  g.scale(w/16,h/11);
  function fill(x,y,a,b,c) { g.fillStyle=c;g.fillRect(x,y,a,b); }
  function arch(x,y,r,c) {
    g.beginPath();g.arc(x,y,r,PI,2*PI);g.fillStyle=c;g.fill();
  }
  fill(0,0,16,11,cream);
  for(let y=.25;y<10;y+=.46){
    fill(0,y,5.4,.04,'#b59a70');
    fill(13,y,3,.04,'#b59a70');
  }
  fill(0,9.75,16,1.25,'#766b62');
  for(let x=.05;x<16;x+=.87)fill(x,9.75,.03,1.25,'#534c47');
  fill(0,3.98,16,.2,'#a28c6b');
  for(const x of [2.7,7.32,11.1]){
    fill(x-.75,.95,1.5,2.41,trim);
    fill(x-.62,1.06,1.24,2.17,'#482422');
    for(let i=0;i<13;i++)fill(x-.59,1.14+i*.155,1.18,.04,'#734037');
    fill(x-.035,1,.07,2.15,'#2a1e17');
  }
  arch(2.7,.93,.77,trim);arch(2.7,.93,.59,'#a99b86');
  for(const x of [7.32,11.1]){
    arch(x,6.32,1.83,trim);arch(x,6.32,1.58,'#847965');arch(x,6.32,1.46,'#292529');
    for(let a=.15;a<PI;a+=.29){
      g.save();g.translate(x,6.32);g.rotate(-a);fill(0,-.02,1.45,.04,'#736960');g.restore();
    }
    fill(x-1.87,6.31,3.74,.21,trim);
    fill(x-1.87,6.52,3.74,.08,'#b59a70');
  }
  fill(1,4.13,3.4,1.31,trim);
  fill(1.55,5.5,2.3,5.3,'#472821');
  fill(1.89,5.97,1.62,4.78,'#24191a');
  for(const x of [2,2.78])for(const y of [6.15,8.28])fill(x,y,.63,1.96,'#462423');
  for(let i=0;i<4;i++) {
    g.beginPath();g.arc(14.5,2,1.09-i*.09,0,2*PI);
    g.fillStyle=[trim,'#998c73','#cdbfaa',trim][i];g.fill();
  }
  for(let i=0;i<12;i++){
    g.save();g.translate(14.5,2);g.rotate(i*PI/6);fill(-.03,-.78,.06,.14,'#42342d');g.restore();
  }
  fill(14.47,1.55,.07,.52,'#332835');fill(14.47,1.96,.67,.08,'#332835');
  arch(14.5,5.47,.43,'#302835');fill(14.07,5.47,.86,1.5,'#302835');
}

function build() {
  initShared();
  defMat('aqLettera',512,384,[16,11],facade);
  const floor=groundY(513,-3130);
  begin(floor);
  const M=frame(511.1,floor,-3126.9,.877,.48);
  const block=(x1,x2,y1,y2,z1,z2,c=trim)=>bx('flat',M,x1,x2,y1,y2,z1,z2,{c});
  // The chamfer is the short return facing the side street.
  prism('flat',[[0,.35],[16,.35],[16,-2.5],[19.7,-2.5],[24.2,-7.3],[23.4,-14.2],
    [16.7,-13.7],[16.6,-15.1],[1.5,-14.4],[1.4,-12],[0,-12]],-3,11,{M,c:cream});
  panel('aqLettera',16,11,{M,p:[8,0,.385]});
  block(0,16,10.83,11.1,.34,.58);
  block(0,16,6.99,7.18,.34,.56);
  block(0,5.4,6.8,6.99,.34,.65);
  for(const x of [.34,1.25,4.15,5.06]){
    block(x-.13,x+.13,7.18,10.84,.36,.49);
    block(x-.21,x+.21,7.18,7.37,.36,.54);
  }
  for(const x of [.34,5.06,1.32,4.08]){
    block(x-.2,x+.2,.38,5.53,.36,.61);
    block(x-.27,x+.27,.35,1.18,.36,.71);
    block(x-.26,x+.26,5.36,5.56,.36,.7);
  }
  block(.98,4.42,5.55,5.8,.36,.77);
  for(let i=0;i<3;i++)block(1,4.4,-.3,.17*(i+1),.36,1.58-.32*i,'#b6aa99');
  gable('tile','flat',mul(M,tr(2.7,0,-5.65)),5.4,12.3,11.08,1.36,{ov:.13,wc:cream});
  gable('tile','flat',mul(mul(M,tr(11.6,0,-10)),rotY(PI/2)),7.4,13,11,1.42,{ov:.11,wc:cream});
  block(2.65,2.75,12.42,13.82,.26,.36,'#413832');
  block(2.24,3.16,13.24,13.34,.26,.36,'#413832');
  // Clock tower on the right corner with a stone cap and four bell bays.
  block(13,16,11,15,-2.65,.35,cream);
  block(12.84,16.16,14.88,15.14,-2.81,.51);
  const tower=mul(M,tr(14.5,0,-1.15));
  for(let i=0;i<4;i++){
    const face=mul(tower,rotY(i*PI/2));
    extrude('flat',archShape(1.4,2.72),.09,{M:face,p:[0,11.44,1.49],c:trim});
    extrude('flat',archShape(1.12,2.44),.06,{M:face,p:[0,11.58,1.57],c:'#272128'});
    cyl('flat',.17,.36,.55,8,{M:face,p:[0,12.54,1.65],c:'#897453'});
    bx('flat',face,-.06,.06,13.09,13.97,1.6,1.7,{c:'#574c42'});
  }
  lathe('flat',[[1.42,0],[1.37,.45],[1.16,.87],[.76,1.22],[.32,1.39],[0,1.43]],14,
    {M:tower,p:[0,15.14,0],c:'#aaa8a4'});
  for(const x of [17,18.77])for(const y of [1.1,5.2,8.25])block(x-.38,x+.38,y,y+1.3,-2.52,-2.44,'#57382d');
  const side=mul(mul(M,tr(21.95,0,-4.9)),rotY(.818));
  for(const x of [-2.15,0,2.15])for(const y of [.05,5.1,8.25]){
    const door=x===0 && y!==5.1;
    bx('flat',side,x-.55,x+.55,y,y+(door?2.25:1.16),-.05,.05,{c:'#462e28'});
  }
  bx('flat',side,-1,1,8.12,8.26,-.04,.78,{c:trim});
  rail(mul(side,tr(0,8.26,.76)),2,.84);
  return end(name);
}

export const ACQUASANTA=[{name,x:510,z:-3140,radius:22,skipIds:['w1327184632'],build}];

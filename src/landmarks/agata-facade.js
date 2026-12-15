// Piazza Matrice, Villabate. The festival poster suggested a cream wall.
// The photograph shows a near-white field, ochre stone, a deep oculus
// and two pale figures flanking a single door below a gilded lunette.
// https://www.geoplan.it/mappa/5760-villabate/monumento/3477-parrocchia-di-santagata
import { noiseDots, streaks } from './lmc-kit.js';

export function paintAgataFront(g,w,h) {
  // Draw in a 310 by 400 grid at 25 units per metre.
  g.save(); g.scale(w/310,h/400);
  const rect = (x,y,a,b,c) => { g.fillStyle=c; g.fillRect(x,y,a,b); };
  const disc = (x,y,r,c) => {
    g.fillStyle=c; g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fill();
  };
  const shape = (c,...pts) => {
    g.fillStyle=c; g.beginPath();
    for (const [x,y] of pts) g.lineTo(x,y);
    g.closePath(); g.fill();
  };
  rect(0,0,310,400,'#ede8e0');
  streaks(g,310,400,65,1302,.055,108,'91,61,38');
  for (let y=198; y<366; y+=34) rect(0,y,310,1,'#88756226');
  rect(0,350,310,50,'#c5b9a6');
  for (const s of [-1,1]) {
    g.save(); g.translate(155,0); g.scale(s,1);
    // Dentils, shadow lines and the reveal on the pilaster.
    const wash = g.createLinearGradient(112,0,132,0);
    wash.addColorStop(0,'#59392200'); wash.addColorStop(1,'#59392258');
    rect(112,68,22,332,wash);
    shape('#9a7444',[0,6],[146,67],[146,86],[0,25]);
    shape('#f5e2b7',[0,7],[146,68],[146,72],[0,11]);
    for (let x=3;x<124;x+=11) {
      const y=13+x*.415;
      rect(x+1,y+2,7,8,'#68472e'); rect(x,y,7,8,'#f7e7c6');
    }
    // Marble angel with outstretched wings and pleated robe.
    g.translate(77,294);
    rect(-15,17,30,47,'#9e9383'); rect(-15,20,26,42,'#d5cbbb');
    rect(-17,14,34,5,'#fff8e4'); rect(-17,19,34,3,'#876d57');
    for (const side of [-1,1]) {
      g.save(); g.scale(side,1);
      shape('#aa9b88',[1,-20],[19,-45],[17,-22],[5,-9]);
      for (let k=0;k<4;k++)
        shape('#fff9e9',[2,-16+k*2],[17-k,-47+k*7],[14-k,-32+k*5]);
      shape('#e1d5c2',[2,-24],[6,-27],[19,-37],[17,-30],[5,-15]);
      g.restore();
    }
    shape('#a99a88',[-6,-26],[6,-26],[10,13],[-12,13]);
    shape('#fff6e6',[-5,-26],[4,-26],[-2,-12],[-8,12],[-11,12],[-4,-12]);
    shape('#eae0cc',[2,-20],[9,12],[2,11]);
    disc(0,-31,5,'#a8987f'); disc(-1,-32,4,'#fff6e2');
    g.restore();
  }
  rect(0,173,310,9,'#65422035');
  rect(0,172,310,4,'#aa814c'); rect(0,172,310,1,'#f2d598');
  for (const [r,col] of [[33,'#ad8656'],[31,'#f4d7a2'],[29,'#c6a06b'],[24,'#826443'],[21,'#372e2a'],[19,'#191b22']])
    disc(155,113,r,col);
  shape('#b49b7855',[107,229],[155,205],[203,229],[203,234],[155,210],[107,234]);
  shape('#f5e6cd',[109,229],[155,207],[201,229],[201,265],[109,265]);
  // A recessed fanlight and small devotional relief under the canopy.
  for (const [r,c] of [[31,'#bcaa8f'],[29,'#fff5dc'],[27,'#876a42'],[25,'#e3be67']]) disc(155,264,r,c);
  for (let i=1;i<16;i++) {
    const a=i*Math.PI/16;
    disc(155+23*Math.cos(a),264-23*Math.sin(a),1,'#966734');
  }
  shape('#756052',[153,241],[157,241],[166,264],[144,264]);
  shape('#faf0d5',[154,245],[159,264],[150,264]);
  disc(155,244,3,'#e1ba92');
  rect(120,264,70,102,'#93764c');
  rect(124,270,62,95,'#28201c');
  for (const x of [126,156]) {
    rect(x,272,28,91,'#4b382e');
    for (const y of [276,305,334]) {
      rect(x+3,y,22,25,'#241c19');
      rect(x+5,y+2,19,22,'#614838');
      rect(x+4,y+24,20,1,'#a27950');
    }
  }
  rect(151,316,8,3,'#c79f67');
  noiseDots(g,310,400,1850,2,1301,['#68482a15','#fffdf527']);
  g.restore();
}

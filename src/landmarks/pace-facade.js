// Santa Maria della Pace, Piazza Cappuccini. Painted from the public west
// entrance and south return, with the original coloured panes and fanlights.
// https://www.cappuccinisicilia.it/conventi/immagini_categorie/Palermo_314279704.jpg
// https://life-globe.com/image/cache/catalog/italia/catacombe-cappuccini/parrocchia-santa-maria-della-pace-915x610.jpg
import { noiseDots, streaks } from './lmc-kit.js';

export function paintPace(g) {
  const rect = (x,y,w,h,c) => { g.fillStyle=c; g.fillRect(x,y,w,h); };
  function arch(x,y,r,h,c) {
    g.beginPath();
    g.arc(x,y,r,Math.PI,2*Math.PI);
    g.lineTo(x+r,y+h); g.lineTo(x-r,y+h); g.closePath();
    g.fillStyle=c; g.fill();
  }
  function moulding(x,y,w) {
    rect(x,y,w,8,'#865c3e'); rect(x,y,w,5,'#c18d57'); rect(x,y,w,2,'#fae3ae');
  }
  function window(x,r) {
    arch(x,54,r+5,57,'#b2885c');
    arch(x,54,r+3,54,'#f3d39a');
    arch(x,54,r,52,'#29211e');
    g.save(); g.clip();
    for (let i=-2;i<2;i++) for (let k=-2;k<4;k++) {
      const fill = ['#3c4843','#433435','#2d3937','#584034'][(i+k*3+8)%4];
      rect(x+i*r/2+1,54+k*13+1,r/2-2,11,fill);
    }
    rect(x-r,53,2*r,3,'#171612'); rect(x-1,24,2,82,'#211d19');
    g.restore();
    rect(x-3,49-r,6,6,'#e8c991');
    moulding(x-r-4,106,2*r+8);
  }
  function door(x,relief) {
    arch(x,181,32,72,'#b28a60'); arch(x,181,30,72,'#f4d69d');
    arch(x,181,24,1,relief ? '#ded2b9' : '#241e1d');
    g.strokeStyle = relief ? '#c1ac8a' : '#766654';
    for (let i=1;i<8;i++) {
      const a = Math.PI*i/8;
      g.beginPath(); g.moveTo(x,181); g.lineTo(x+23*Math.cos(a),181-23*Math.sin(a)); g.stroke();
    }
    rect(x-25,182,50,75,'#462b20');
    for (const u of [x-23,x+1]) {
      rect(u,187,22,69,'#854f31');
      for (const [y,h] of [[191,13],[208,32],[244,8]]) {
        rect(u+2,y,18,h,'#5c3420'); rect(u+4,y+2,15,h-3,'#945d39');
        rect(u+3,y+h-1,17,1,'#c18c60');
      }
    }
    moulding(x-32,179,64);
    for (const dx of [-5,5]) rect(x+dx-1,220,3,5,'#c79c5b');
  }
  for (const west of [true,false]) {
    g.save(); g.translate(0,west ? 0 : 256);
    g.beginPath(); g.rect(0,0,512,256); g.clip();
    rect(0,0,512,256,'#deb67f');
    streaks(g,512,256,54,7507,.085,82,'91,56,33');
    rect(0,233,512,23,'#bfb19c');
    for (const x of west ? [9,183,329,503] : [10,176,336,502]) {
      rect(x-8,0,17,233,'#97633b55'); rect(x-8,0,13,233,'#e7be83'); rect(x-8,0,2,233,'#f2d198');
      moulding(x-11,13,20);
    }
    for (const y of [3,117,128]) moulding(0,y,512);
    rect(0,137,512,8,'#77503c42');
    for (const x of [85,256,427]) window(x,25);
    if (west) {
      for (const x of [85,256,427]) door(x,x===256);
      rect(21,197,13,24,'#4b4137'); rect(23,200,9,2,'#dfc7a1');
    } else {
      for (const x of [162,350]) {
        window(x,14);
        rect(x-20,157,40,30,'#efd099'); rect(x-16,161,32,23,'#322924');
        for (let i=-12;i<=12;i+=6) rect(x+i,161,1,23,'#8d7860');
        rect(x-17,192,34,38,'#c79b66'); rect(x-15,194,30,34,'#deb77f');
      }
      door(256,false); door(85,false);
      arch(427,181,27,50,'#c49a69'); arch(427,181,24,50,'#deb67f');
    }
    noiseDots(g,512,256,2600,2,7508,['#6c422422','#fff1c322']);
    g.restore();
  }
}

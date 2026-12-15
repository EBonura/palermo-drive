// Two 60px cells in one 128 × 64 canvas. Paint only the current errand's
// swatches. The last eight columns stay white for caps and edge trim.
import * as THREE from 'three';

export function pickupPrint() {
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 64;
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const ctx = canvas.getContext('2d');
  let last;
  return {
    material: new THREE.MeshBasicMaterial({ vertexColors: true, map }),
    set(shape) {
      if (shape === last) return;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 128, 64);
      for (let i = 0; i < 2; i++) {
        ctx.save(); ctx.translate(60*i, 0);
        ctx.beginPath(); ctx.rect(0,0,60,64); ctx.clip();
        ctx.translate(3,3); ctx.scale(54/64,58/64);
        paint(ctx,shape,i); ctx.restore();
      }
      map.needsUpdate = true; last = shape;
    }
  };
}

function paint(g,shape,cell) {
  const rect = (x,y,w,h,c) => { g.fillStyle=c; g.fillRect(x,y,w,h); };
  const dot = (x,y,r,c) => { g.fillStyle=c; g.beginPath(); g.arc(x,y,r,0,7); g.fill(); };
  const bg = c => rect(-4,-4,72,72,c);
  const stripe = (y,h,c) => rect(-4,y,72,h,c);
  const gradient = (...inks) => {
    const a=g.createLinearGradient(0,0,64,0);
    inks.forEach((ink,i)=>a.addColorStop(i/(inks.length-1),ink)); bg(a);
  };
  const steel = () => gradient('#545b72','#d9e5ef','#768294','#31374f','#758995','#fbfaff','#909db5','#384356','#545b72');
  const pale='#f7eccc', ink='#1b1620', gold='#ffcd52', pink='#ef6fa9';
  if (['crate','pcrate','beer','bottle'].includes(shape)) {
    const whisky=shape==='bottle', dark=shape==='beer', red=shape==='crate';
    const accent=whisky?ink:dark?gold:'#ae2526';
    if (cell===0) {
      bg(whisky?'#bf8f54':dark?'#252025':red?'#c92d21':'#f7f3ec');
      for (let x=3;x<64;x+=7) {
        rect(x,4,2,55,'#0000003d'); rect(x+2,4,1,55,'#ffffff36');
      }
      stripe(1,4,'#17061857'); stripe(58,3,'#17061857');
      rect(12,18,40,29,accent); rect(14,20,36,25,dark?ink:pale);
      rect(17,23,30,19,accent); rect(20,26,24,3,dark?ink:pale);
      // A small port skyline on each face.
      for(let x=20;x<44;x+=3){
        const h=x===29||x===35?7:(x%5)+2;
        rect(x,39-h,3,h,dark?ink:pale);
      }
      rect(23,6,18,7,'#261822'); rect(22,13,20,1,'#ffffff6b');
    } else if (cell===1) {
      if (red) gradient('#153d2b','#9cbf62','#327f3e','#154429','#133020','#377c41','#153d2b');
      else gradient('#492219','#de8d36','#95521e','#4f2115','#2f1510','#a75d22','#492219');
      const label=whisky?ink:dark?gold:pale;
      stripe(32,26,label); stripe(33,2,accent); stripe(54,2,accent);
      for (const x of [16,48]) {
        dot(x,43,8,whisky?gold:dark?ink:'#b92626');
        dot(x,43,5,whisky?ink:dark?gold:pale);
        rect(x-9,51,18,1,whisky?gold:ink);
      }
      stripe(5,10,accent); stripe(8,2,pale); stripe(1,4,gold);
      for(let i=0;i<64;i+=4)rect(i,0,2,5,'#723b207a');
    }
  } else if (shape==='shaker'||shape==='keg') {
    if (cell===0) {
      steel();
      for(let y=0;y<64;y+=3)stripe(y,.5,'#ffffff38');
      if(shape==='shaker'){
        stripe(10,3,'#272644'); stripe(30,8,'#435bdd'); stripe(31,1,'#abccea');
        for(const x of [16,48]){ dot(x,34,6,'#323575'); rect(x-1,30,2,8,pale); rect(x-4,33,8,2,pale); }
      } else {
        for(const x of [8,24,40,56])rect(x-4,3,8,5,'#283143');
        for(const y of [12,47]){stripe(y,6,'#0007135c');stripe(y,1,'#ecf5f9');stripe(y+4,1,'#202632');}
        stripe(24,12,'#873023');stripe(26,2,pale);stripe(33,2,pale);
      }
    }
  } else if (shape==='flask') {
    if(cell===0){
      bg('#ac773a');
      for(let x=0;x<64;x+=3){
        rect(x,0,2,65,x%2?'#edc887':'#ddb669');
        for(let y=x%2*4;y<64;y+=8) rect(x,y,2,3,'#fff2b74a');
      }
      for(const y of [2,6,55,59]){stripe(y,3,'#825128');stripe(y,1,'#ecbb76');}
    } else if(cell===1){
      gradient('#4d1027','#a52f3f','#57182a','#260c1a','#c14452','#4d1027');
      stripe(4,13,'#b99850');stripe(7,2,pale);
      for(const x of [16,48]){rect(x-7,32,14,29,pale);rect(x-6,34,12,24,'#932037');
        for(const [dx,dy] of [[-2,-4],[2,-4],[-1,1],[1,1],[0,6]])dot(x+dx,45+dy,1.6,gold);}
    }
  } else if (shape==='barrel') {
    if(cell===0){
      bg('#824931');
      for(let x=0;x<64;x+=4){
        rect(x,0,3,65,x%3?'#bb7941':'#cf9257');rect(x,0,.7,65,'#eab979');
        rect(x+1,(x*7)%42,.8,17,'#8c451f80');
      }
      for(const y of [8,47]){
        stripe(y,8,'#302834');stripe(y,1,'#c3b3a6');stripe(y+2,4,'#514c4e');
        for(let x=2;x<64;x+=4)dot(x,y+4,.8,'#e3d8ce');
      }
    } else if(cell===1){
      bg('#84542c');
      for(let i=0;i<64;i+=10){
        rect(i,0,9,64,i%3?'#cd975c':'#b37c47');rect(i+2,0,.8,64,'#8e512977');
        dot(i+5,12,1,ink);dot(i+5,52,1,ink);
      }
    }
  } else if(shape==='mug'&&cell===0){
    gradient('#8b4823','#ffdd71','#dc780c','#ffaf16','#ffe190','#ac5a10','#8b4823');
    for(let x=0;x<64;x+=8){rect(x,8,1,49,'#fff8c7a0');rect(x+2,10,1,45,'#94461048');}
    for(let i=0;i<53;i++)dot(i*17%64,6+i*i*13%51,.45+i%3*.31,'#fffbd9b5');
    stripe(0,7,'#fff2be');stripe(57,7,'#c1bbbb');stripe(57,2,'#fff6d8');
  } else if(shape==='vinyl'){
    if(cell===0){
      bg('#252137');dot(42,19,15,'#ffd784');
      for(let y=16;y<42;y+=4)stripe(y,1,'#513750');
      for(let x=0;x<64;x+=4)rect(x,35-(x*7)%11,4,22,'#101329');
      for(let y=41;y<66;y+=4) stripe(y,2,y<50?pink:'#8153ab');
      rect(3,4,23,5,pink);rect(3,11,18,1,pale);
    } else if(cell===1){
      bg('#10111a');
      for(let i=11;i<32;i+=3){g.strokeStyle='#302e3a';g.beginPath();g.arc(32,32,i,0,7);g.stroke();}
      for(const a of [.4,Math.PI+.4]){g.fillStyle='#c9d4fe40';g.beginPath();g.moveTo(32,32);g.arc(32,32,30,a,a+.25);g.fill();}
      dot(32,32,10,pink);rect(26,26,12,2,pale);dot(32,32,2,ink);
    }
  } else if(shape==='guitar'){
    if(cell===0){
      gradient('#6a1827','#cf2532','#ff6441','#bd1329','#651222');
      rect(28,10,28,31,pale);dot(44,40,12,pale);
      for(const y of [15,23,32,40]){rect(22,y,20,4,ink);rect(23,y+1,18,1,'#b5c0cb');}
      for(const x of [42,49,55])dot(x,43,2,gold);
      for(let x=27;x<=37;x+=2)rect(x,-3,.7,45,'#f5eed6a8');
    } else if(cell===1){
      bg('#593526');
      for(let y=1;y<64;y+=4){stripe(y,1,'#ffead2');if(y%12===1)dot(32,y+2,2,pale);}
      for(let x=7;x<=57;x+=10)rect(x,-3,1,70,'#ccae85');
    }
  }
}

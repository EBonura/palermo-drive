// Two unused 256px cells of the existing leaf atlas. Neutral luminance
// keeps the species' vertex colours, including the pale plane-tree patches.
export function paintBark(g) {
  let state = 731;
  const random = () => ((state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 4294967296);
  g.save();
  g.translate(256,256);
  g.fillStyle = '#d9d9d9'; g.fillRect(0,0,512,256);
  g.lineCap = 'round';
  function groove(x,y,w,h) {
    const sway = (random()-.5)*w*5;
    g.beginPath(); g.moveTo(x,y);
    g.bezierCurveTo(x+sway,y+h*.25,x-sway,y+h*.67,x+w*.2,y+h);
    g.strokeStyle = '#473c3455'; g.lineWidth = w; g.stroke();
    g.strokeStyle = '#2a21195e'; g.lineWidth = w*.3; g.stroke();
    g.save(); g.translate(-w*.55,0); g.strokeStyle = '#fff9ecae'; g.lineWidth = w*.31; g.stroke(); g.restore();
  }
  // Broadleaf bark. Long fissures split into shorter flaking plates.
  g.save(); g.beginPath(); g.rect(0,0,256,256); g.clip();
  for (let i=0; i<530; i++) {
    const x = random()*256, y = random()*300-44;
    groove(x,y,1+random()*(i<80?8:3),6+random()*(i<80?90:26));
  }
  g.restore();
  // Canary date palms have overlapping, cupped leaf bases. Fan palms have
  // shallow transverse scars. Keep both patterns continuous at the seam.
  for (let side=0; side<2; side++) {
    g.save(); g.translate(256+side*128,0);
    g.beginPath(); g.rect(0,0,128,256); g.clip();
    for (let i=0;i<180;i++) groove(random()*128,random()*256,1,3+random()*14);
    const rows = side ? 46 : 57;
    for (let row=0;row<rows;row++) {
      const y = row*256/rows;
      if (side) {
        g.beginPath(); g.moveTo(0,y); g.quadraticCurveTo(60,y+random()*6,128,y);
        g.strokeStyle='#45332899';g.lineWidth=2;g.stroke();
        g.save();g.translate(0,1.5);g.strokeStyle='#ffffffb3';g.lineWidth=1;g.stroke();g.restore();
        continue;
      }
      for(let left=-random()*12;left<128;) {
        const span = 7+random()*8, y0=y+random()*2, dip=2+random()*4;
        g.beginPath();g.moveTo(left,y0);
        g.quadraticCurveTo(left+span*.6,y0+dip,left+span,y0-.4);
        g.strokeStyle=random()<.5?'#5945369e':'#6f64519c';g.lineWidth=2.6;g.stroke();
        g.save();g.translate(0,-1.4);g.strokeStyle='#fff3d5c0';g.lineWidth=1.4;g.stroke();g.restore();
        left+=span;
      }
    }
    for (let i=0;i<1900;i++) {
      g.fillStyle = random()<.5?'#3928165f':'#ffffff86';
      g.fillRect(random()*128,random()*256,.55+random(),.3+random()*3);
    }
    g.restore();
  }
  g.restore();
}

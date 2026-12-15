const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
// Shared by every Sessanta SeCunti pickup. Use a system font so context
// restoration before or after the game's webfonts load draws the same face.
export function paintFace(g,w,h) {
  const ink='#1f1c23', paper='#f6e7c4', amber='#ffb347';
  function box(x,y,width,height,r,c) {
    g.fillStyle=c;
    rr(g,x,y,width,height,r);
    g.fill();
  }
  function dot(x,y,r,c) {
    g.fillStyle=c;
    g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fill();
  }
  function label(text,x,y,size,c) {
    g.fillStyle=c;
    g.font='bold '+size+'px Arial, sans-serif';
    g.fillText(text,x,y);
  }
  g.save();
  g.scale(w/512,h/328);
  const shell=g.createLinearGradient(0,0,95,328);
  shell.addColorStop(0,'#635b64');shell.addColorStop(.4,'#343039');shell.addColorStop(1,'#19171f');
  g.fillStyle=ink;g.fillRect(0,0,512,328);
  box(5,5,502,318,21,amber);
  box(10,10,492,308,16,shell);
  for(let y=45;y<286;y+=5)for(const x of [15,485]) {
    g.fillStyle='#15121c';g.fillRect(x,y,12,2);
    g.fillStyle='#726774';g.fillRect(x,y+2,12,1);
  }
  box(31,25,450,203,12,'#17141a');
  box(35,28,442,194,9,paper);
  box(44,37,43,41,5,ink);
  label('A',54,69,31,paper);
  label('SESSANTA SECUNTI',99,66,29,ink);
  label('C60',407,66,27,'#a03626');
  g.fillStyle='#c13e24';g.fillRect(35,82,442,12);
  g.fillStyle=amber;g.fillRect(35,96,442,6);
  box(83,108,346,87,42,'#a5947d');
  box(85,110,342,83,41,'#15141a');
  box(176,128,160,47,8,'#7e7367');
  g.save();
  rr(g,176,128,160,47,8);g.clip();
  for(const [x,r] of [[128,111],[384,69]]) {
    for(let i=r;i>38;i-=2)dot(x,152,i,i%4===1?'#402620':'#51362d');
  }
  g.restore();
  for(let i=-4;i<=4;i++){
    g.fillStyle=paper;g.fillRect(255+i*15,133,2,i%2?5:10);
  }
  for(const cx of [128,384]){
    dot(cx,152,35,'#756a63');dot(cx,151,33,paper);
    dot(cx,151,23,'#0d0c13');
    g.save();g.translate(cx,151);
    for(let k=0;k<6;k++){
      g.rotate(Math.PI/3);g.fillStyle=paper;g.fillRect(-4,-25,8,10);
    }
    g.restore();
  }
  label('DARIO CASCIO',54,215,15,ink);
  label('PALERMO',376,215,15,ink);
  for(const [x,y] of [[24,25],[488,25],[24,301],[488,301],[256,244]]) {
    dot(x,y,10,'#100f16');dot(x,y,7,'#91898a');dot(x,y-1,5,'#c9c3b6');
    g.fillStyle='#373339';g.fillRect(x-1,y-5,2,9);g.fillRect(x-5,y-2,10,2);
  }
  g.beginPath();g.moveTo(80,315);g.lineTo(107,256);g.lineTo(405,256);g.lineTo(432,315);g.closePath();
  g.fillStyle='#423c46';g.fill();g.lineWidth=3;g.strokeStyle='#756d79';g.stroke();
  for(const x of [136,196,316,376]){
    dot(x,286,13,'#908695');dot(x,284,11,'#13111a');
  }
  g.restore();
}

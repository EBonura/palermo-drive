// The host in the 2010 Zsa Zsa scene. Pixel portrait drawn into the spare
// area below the pavement glow. Shares the door's texture and lifetime.
export function paintMrPrince(g) {
  g.save();
  g.clearRect(644,772,376,248);
  g.fillStyle='#20142c';g.beginPath();g.roundRect(720,776,224,42,15);g.fill();
  g.fillStyle='#ffdd9a';g.font='bold 33px sans-serif';g.textAlign='center';
  g.textBaseline='middle';g.fillText('Mr Prince',832,798,200);
  g.translate(832,824);g.scale(4,4);
  const ink='#150f20',navy='#252437',edge='#474461',hair='#d5d1cd',silver='#85818b',skin='#da9475',warm='#f6b590';
  const box=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
  const pair=(x,y,w,h,c)=>{box(x,y,w,h,c);box(-x-w,y,w,h,c);};
  // Trousers, cuffs, shoes and the ribbed hem.
  pair(1,30,6,16,ink); pair(0,31,6,10,'#232131');
  pair(4,37,1,7,'#3b384c');pair(1,44,8,3,ink);pair(3,44,5,1,'#605966');
  box(-8,18,16,17,ink);box(-7,18,14,15,navy);box(-6,32,12,1,'#353043');
  pair(6,19,4,12,ink);pair(7,20,2,10,navy);pair(8,21,1,6,edge);
  pair(6,29,4,5,ink);pair(7,30,2,3,skin);pair(6,30,2,2,warm);
  box(-3,16,6,4,'#9f5747');box(-2,19,4,2,skin);
  pair(2,20,2,1,edge);box(-1,21,2,6,ink);
  for(const y of [21,23,25])box(0,y,1,1,'#9895a2');
  // Swept silver hair, high forehead, brows and a short white beard.
  box(-7,0,13,20,ink);box(-9,2,17,15,ink);box(-10,7,20,6,ink);
  box(-6,0,12,1,silver);box(-8,2,16,12,silver);box(-7,1,14,5,hair);
  box(-5,1,8,2,'#fff1de');box(-8,4,4,3,hair);
  box(-5,4,8,12,skin);box(-6,6,12,9,skin);box(-5,5,8,6,warm);
  box(-4,4,6,1,warm);box(3,5,2,1,skin);box(5,6,1,7,'#b26957');
  pair(8,9,1,3,skin);pair(2,8,3,1,'#735553');pair(2,10,2,2,ink);
  pair(2,10,1,1,'#fff0cc');box(-1,11,2,2,warm);box(0,13,2,1,'#a76351');
  pair(6,11,1,6,hair);pair(4,14,2,4,hair);box(-4,16,8,3,hair);
  box(-4,14,8,1,'#fff1dc');box(-3,15,6,1,'#793f3c');box(-2,16,4,1,'#efa483');
  box(-3,18,5,1,'#fff8ed');pair(5,17,1,1,silver);box(3,2,3,1,'#aaa8b0');
  g.restore();
}

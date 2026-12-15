// Entrance references, without the shop names or logos.
// https://www.bed-and-breakfast.it/it/info/centro-commerciale-forum-palermo
// https://www.centrocommercialelatorre.com/
// https://www.monnuage.fr/point-d-interet/conca-doro-a113342
// A whole doorway rather than repeating the same reflection per pane.
// The upper 24 rows double as the corridor and cinema glazing.
export function paintMallGlass(g) {
  const fill = (x,y,w,h,c) => { g.fillStyle=c; g.fillRect(x,y,w,h); };
  const glass = g.createLinearGradient(0,0,0,64);
  for (const [t,c] of [[0,'#182737'],[.31,'#86a7b5'],[.38,'#314552'],[.66,'#728993'],[.7,'#32414a'],[1,'#151e26']]) glass.addColorStop(t,c);
  fill(0,0,96,64,glass);
  for (let x=0; x<96; x+=4) {
    const dy=(x*11%7);
    fill(x,14+dy,4,10-dy,'#24394979');
    fill(x,39+dy,4,18,'#162d3c66');
    fill(x,50+dy,3,3,x%3 ? '#ceb48659' : '#85473698');
  }
  for (const x of [0,12,72,84]) {
    fill(x+1,29,10,1,'#f9edc1');
    fill(x+3,34,6,1,'#e7d4a3');
    fill(x+3,2,4,59,'#ccddef38');
  }
  // Recessed, warm-lit lobby with a pair of automatic sliding doors.
  fill(24,26,48,38,'#0d1822');
  fill(26,31,44,32,'#263337');
  for (const x of [27,38,49,60]) {
    fill(x,32,9,29,'#634938');
    fill(x,33,9,2,'#ffe4a6');
    fill(x,37,9,1,'#c4a578');
    fill(x,41,9,11,'#1c2b35');
    fill(x+1,42,3,9,'#a06e44');
    fill(x,53,9,8,'#ba9770');
    fill(x,32,9,29,x%2 ? '#15314094' : '#14374b77');
    fill(x,32,2,29,'#c5e6f237');
    fill(x,47,9,2,'#e9d6aa');
    fill(x,48,9,1,'#ac452d');
  }
  for (let x=0;x<96;x+=12) {
    const h=x>24 && x<72 ? 23 : 64;
    fill(x,0,2,h,'#16232d');
    fill(x,0,1,h,'#c7cacc');
  }
  for (const y of [0,11,22,61]) {
    fill(0,y,96,3,'#152330');
    fill(0,y,96,1,'#b6c5c7');
  }
  for (const x of [25,36,47,58,69]) fill(x,31,1,30,'#ccccc4');
  fill(23,26,50,4,'#495860');
  fill(23,26,50,1,'#e8e5d9');
  fill(46,28,4,2,'#152330');
}

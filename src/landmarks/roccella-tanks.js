// Roccella, the cream tanks by the Forum. Aerial reference: Esri World
// Imagery, 1040 px square centred on world (3750,2730), about 0.5 m/px.
// https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=13.40110802598011,38.088670967975396,13.407045267673421,38.093375147457934&bboxSR=4326&imageSR=3857&size=1040,1040&format=jpg&f=image
// Street reference: https://www.mapillary.com/app/?pKey=923870241793612
// Painted from observation. Heights, colours and fittings are approximate.
import { noiseDots, RNG } from './lmc-kit.js';

// A common metric scale for both axes and diameters, unlike the original
// stretched crop. All positions and widths were reread together.
export const TANKS = [
  // Two staggered ranks in the large enclosure.
  [627,574,48],[593,621,48],[560,676,58],[684,613,49],[651,662,56],[614,715,55],
  // Isolated southern group, on individual ochre pads.
  [401,690,42],[349,760,41],[308,832,56],[489,777,54],[428,862,53],
  // North, then the smaller groups further down the yard.
  [567,54,22],[618,80,30],[662,95,25],[647,130,39],
  [470,571,30],[440,611,33],[508,600,17],[480,638,18],
  [683,460,17],[708,479,24],[732,504,31],[660,502,23],[685,522,25],[713,540,24],[738,561,25],
  [511,477,14],[528,490,15],[551,504,17],[501,514,24],[534,537,23],
].map(([u,v,d]) => ({
  x: 3490+u/2, z:2470+v/2, r:d/4, seg:d>34 ? 14 : d>20 ? 10 : 8,
}));

// One sheet, shell above and circular lid below. Keep a gutter at both
// ends of the shell so the lid never draws a stripe along its foot.
export function paintTank(g) {
  const rect = (x,y,w,h,c) => { g.fillStyle=c; g.fillRect(x,y,w,h); };
  const r = RNG(9802);
  const shell = g.createLinearGradient(0,0,0,128);
  for (const [stop,c] of [[0,'#b2ab95'],[.12,'#ebe8da'],[.75,'#eceadf'],[1,'#a39a81']]) shell.addColorStop(stop,c);
  rect(0,0,128,128,shell);
  for (let i=0;i<35;i++) {
    const length = 10+r()*96;
    const wash = g.createLinearGradient(0,7,0,length);
    wash.addColorStop(0,'#80603933'); wash.addColorStop(1,'#80603900');
    rect(r()*128,7,1+r()*6,length,wash);
  }
  for (const y of [32,62,92]) {
    rect(0,y,128,1,'#55483830'); rect(0,y+1,128,1,'#ffffff5c');
  }
  for (const x of [8,69,106]) {
    rect(x,5,2,14+r()*18,'#8a553970'); rect(x,6,1,5,'#58332097');
  }
  rect(0,0,128,8,'#9b9482'); rect(0,5,128,1,'#fff9e9'); rect(0,8,128,2,'#584f3d94');
  rect(0,119,128,9,'#696556');
  rect(0,128,128,128,'#d5d2c0');
  g.save(); g.translate(64,192);
  for (let i=0;i<16;i++) {
    g.rotate(Math.PI/8);
    rect(4,0,56,1,'#53463848'); rect(4,1,56,1,'#fffde05a');
  }
  for (const [radius,col,width] of [[57,'#817b6b',6],[54,'#f4f2e4',2],[6,'#928a72',4],[5,'#f9f5e9',2]]) {
    g.strokeStyle=col; g.lineWidth=width;
    g.beginPath(); g.arc(0,0,radius,0,Math.PI*2); g.stroke();
  }
  rect(-1,7,5,49,'#39332b62'); rect(-3,5,5,50,'#817e6e');
  rect(-3,5,1,50,'#fffae6');
  for (let i=8;i<55;i+=4) rect(-2,i,4,1,'#bdb7a3');
  g.restore();
  noiseDots(g,128,256,460,2,9801,['#79583620','#fffdee26']);
}

// Narrow galvanized uprights rather than the heavy masonry balustrade.
// The rail batch follows the existing distance fade for cutout geometry.
export function paintRim(g,w,h) {
  g.fillStyle='#47483f';
  g.fillRect(0,0,w,2);
  g.fillRect(0,15,w,1.5);
  g.fillRect(0,h-3,w,3);
  g.fillRect(w/2,0,2,h);
}

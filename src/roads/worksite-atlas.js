// Owner's Palermo work-zone references (23 Nov): folding barriers, amber
// beacons, a wire-backed plastic net and the original hand-painted signs.
// Static wear lives in the diffuse sheet rather than seven fragment samples.
import * as THREE from 'three';
import { freeCanvas } from '../render/texture-engine.js';

const STICKER_TEXT = ['PROPERTY OF', 'EDDY'];

const cell = (x, y, w, h, pad = 3) => [x+pad, y+pad, w-2*pad, h-2*pad];
export const paint = {
  lavori: cell(0,0,128,128,1), arrow: cell(0,128,128,128,1),
  notice: cell(128,0,128,256,1), hand: cell(256,0,128,256,1),
  label: cell(384,0,128,80,1), cone: cell(384,80,32,96),
  steel: cell(416,80,32,96), post: cell(448,80,32,96), lamp: cell(480,80,32,96),
  tail: cell(384,176,128,80), ramp: cell(0,256,256,128), deck: cell(256,256,256,128),
  panel: cell(0,384,256,64), skirt: cell(256,384,256,64),
  wheel: cell(0,448,64,64), rubber: cell(64,448,64,64), plate: cell(128,448,64,64),
  bag: cell(192,448,64,64), hazard: cell(256,448,192,64), yellow: cell(448,448,64,64),
};

function signs(x) {
  x.save(); x.scale(.5, .5);
    const triPath = (cx, top, bot, half) => { x.beginPath(); x.moveTo(cx, top); x.lineTo(cx + half, bot); x.lineTo(cx - half, bot); x.closePath(); };
    const worker = (ox, oy, k) => {   // a black man bent over a shovel, and the heap
      x.save(); x.translate(ox, oy); x.scale(k, k); x.fillStyle = x.strokeStyle = '#111'; x.lineCap = 'round'; x.lineJoin = 'round';
      x.beginPath(); x.arc(-16, -40, 15, 0, 6.2832); x.fill();
      x.lineWidth = 22; x.beginPath(); x.moveTo(-18, -20); x.lineTo(-4, 16); x.stroke();                                                         // the bent back
      x.lineWidth = 18; x.beginPath(); x.moveTo(-4, 16); x.lineTo(-24, 46); x.moveTo(-4, 16); x.lineTo(18, 44); x.stroke();                        // the legs
      x.lineWidth = 15; x.beginPath(); x.moveTo(-12, -8); x.lineTo(16, 8); x.stroke();                                                           // the arm
      x.lineWidth = 8; x.beginPath(); x.moveTo(16, 8); x.lineTo(46, 44); x.stroke();                                                              // the shovel
      x.beginPath(); x.moveTo(30, 46); x.lineTo(70, 46); x.lineTo(54, 26); x.closePath(); x.fill(); x.restore(); };
    triPath(128, 10, 238, 118); x.fillStyle = '#d1261b'; x.fill(); triPath(128, 62, 214, 80); x.fillStyle = '#f5c518'; x.fill(); worker(120, 150, 0.95);   // the triangle sign
    x.fillStyle = '#1f5fb5'; x.beginPath(); x.arc(128, 384, 120, 0, 6.2832); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 6; x.beginPath(); x.arc(128, 384, 112, 0, 6.2832); x.stroke();
    x.fillStyle = '#fff'; x.save(); x.translate(128, 384); x.rotate(-0.6); x.beginPath(); x.moveTo(-80, 0); x.lineTo(-20, -44); x.lineTo(-20, -18); x.lineTo(78, -18); x.lineTo(78, 18); x.lineTo(-20, 18); x.lineTo(-20, 44); x.closePath(); x.fill(); x.restore();   // the arrow
    const plate = ox => { x.fillStyle = '#f7f6f2'; x.fillRect(ox + 4, 4, 248, 504); x.strokeStyle = '#999'; x.lineWidth = 3; x.strokeRect(ox + 4, 4, 248, 504); };
    plate(256); triPath(256 + 128, 24, 190, 86); x.fillStyle = '#d1261b'; x.fill(); triPath(256 + 128, 62, 172, 54); x.fillStyle = '#f5c518'; x.fill(); worker(256 + 124, 124, 0.6);
    x.fillStyle = '#111'; x.textAlign = 'center'; x.font = '900 52px sans-serif'; x.fillText('LAVORI', 256 + 128, 300); x.fillText('IN', 256 + 128, 372); x.fillText('CORSO', 256 + 128, 444);
    plate(512); x.strokeStyle = '#d1261b'; x.lineWidth = 16; x.beginPath(); x.arc(512 + 128, 130, 72, 0, 6.2832); x.stroke(); x.beginPath(); x.moveTo(512 + 78, 80); x.lineTo(512 + 178, 180); x.stroke();
    { const hx = 512 + 128, hy = 130; x.fillStyle = '#111';   // a raised hand
      x.beginPath(); x.roundRect(hx - 22, hy - 4, 44, 46, 10); x.fill();
      for (const [fx, fh] of [[-22, 44], [-8, 54], [6, 54], [20, 44]]) { x.beginPath(); x.roundRect(hx + fx - 6, hy - fh + 6, 12, fh, 6); x.fill(); }
      x.beginPath(); x.roundRect(hx - 38, hy + 6, 30, 12, 6); x.fill(); }
    x.fillStyle = '#111'; x.font = '800 32px sans-serif';
    ['VIETATO', 'L’INGRESSO', 'AI NON', 'ADDETTI', 'AI LAVORI'].forEach((t, i) => x.fillText(t, 512 + 128, 262 + i * 52));
  x.restore();
  x.save(); x.translate(384,0); x.scale(.5,.5);
    x.fillStyle = '#f6f2e8'; x.fillRect(0, 0, 256, 160);                                   // white label
    x.fillStyle = '#c0231c'; x.fillRect(0, 0, 256, 62);                                      // a red band across the top with the small words in white
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '800 33px sans-serif'; x.fillText(STICKER_TEXT[0], 128, 44);
    x.fillStyle = '#16161a'; x.font = '900 92px sans-serif'; x.fillText(STICKER_TEXT[1], 128, 142);   // the name big and black under it
    x.strokeStyle = '#16161a'; x.lineWidth = 8; x.strokeRect(4, 4, 248, 152);                // a black edge round all of it
  x.restore();
}

function finish(g) {
  signs(g);
  let seed = 705;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const box = (x,y,w,h,c) => { g.fillStyle = c; g.fillRect(x,y,w,h); };
  const disc = (x,y,r,c) => { g.fillStyle = c; g.beginPath(); g.arc(x,y,r,0,2*Math.PI); g.fill(); };
  const fade = (x,y,w,h,...colors) => {
    const a = g.createLinearGradient(x,y,x,y+h);
    colors.forEach((c,i) => a.addColorStop(i/(colors.length-1), c)); box(x,y,w,h,a);
  };
  const bolt = (x,y) => { disc(x,y,2.3,'#353432'); disc(x,y-.6,1.55,'#ddd7cb'); };
  const red = '#c92f21', yellow = '#fbd02d', tyre = '#212022', steel = '#63666a', white = '#f6f2e9';
  fade(384,80,32,96,'#f06511','#ff7419','#d6440b','#a34518');
  fade(384,109,32,21,'#aeb0aa',white,'#fff','#c6c3bc');
  box(384,86,32,2,'#ffb360'); box(384,158,32,1,'#fa6d11');
  fade(416,80,32,96,'#57585a','#ababaa','#797574','#494641');
  box(448,80,32,96,'#516256'); box(448,80,32,10,'#f86d13'); box(448,92,32,2,'#31332d');
  fade(480,80,32,96,'#ffb518','#ffdf5e','#ff7911','#d15113');
  for (let y=87; y<176; y+=7) box(480,y,32,2,'#ba3d1855');
  // Trailer rear, marker lights, latches and reflective strip.
  fade(384,176,128,80,'#838897',white,'#afa991');
  box(384,226,128,10,'#31598e');
  for (let x=388; x<507; x+=10) box(x,241,10,8,x%20===8 ? white : red);
  for (const x of [392,490]) {
    box(x,209,15,9,tyre); box(x+1,210,13,7,'#ffa51c');
    box(x+4,181,4,23,steel); bolt(x+6,201);
  }
  for (let i=0; i<20; i++) box(3+i*12.5,256,12.5,128,i%2 ? '#3f4042' : yellow);
  box(0,256,4,128,yellow); box(252,256,4,128,tyre);
  fade(256,256,256,128,'#5f6266','#a8a7a3','#8d8f93','#69696a');
  box(504,256,8,128,yellow);
  for (let x=2; x<508; x+=6) for (const y of [271, 335]) {
    for (let k=0; k<4; k++) {
      const a = y+k*9;
      box(x,a,4,6,'#2323226b'); box(x,a+5,4,1,'#fff9e182');
    }
  }
  for (const y of [264,315,325,374]) {
    box(0,y,512,3,'#352f2966'); box(0,y,512,1,'#ffffff9c');
    for (let x=14; x<510; x+=25) bolt(x,y+1);
  }
  for (const y of [283,347]) fade(0,y-18,512,36,'#16131100','#18120f57','#16131100');

  // Reflective diagonal panels. Feathered weathering is baked once.
  box(0,384,256,64,white);
  for (let x=0; x<=256; x+=128) {
    g.fillStyle = red; g.beginPath(); g.moveTo(x,384); g.lineTo(x+64,384);
    g.lineTo(x+121,448); g.lineTo(x+57,448); g.fill();
  }
  for (const y of [386,442]) { box(0,y,256,5,steel); box(0,y+1,256,1,'#e1e5e2'); }
  for (const x of [9,90,166,247]) for (const y of [396,436]) bolt(x,y);
  fade(256,384,256,64,'#696669',white,'#c7c6c1');
  box(256,427,256,8,'#365987'); box(256,439,256,9,steel);
  for (let x=260; x<510; x+=49) {
    box(x,386,2,57,'#646364'); box(x+2,386,1,57,white);
    box(x+5,435,9,4,'#d67408'); bolt(x+6,392);
  }
  for (let i=0; i<5000; i++) box(rand()*512,256+rand()*190,rand()*1.4+.5,rand()*1.4+.5,i%2 ? '#7c49232b':'#f8ebdf30');
  for (let i=0; i<140; i++) box(rand()*512,434+rand()*6,1+rand()*3,1+rand()*6,'#49291240');

  box(0,448,64,64,tyre);
  for (const [r,c] of [[28,'#393737'],[25,tyre],[18,'#101215'],[16,'#c0bdb6'],[13,steel],[8,'#d3d2ca'],[5,steel]]) disc(32,480,r,c);
  for (let i=0; i<8; i++) disc(32+11*Math.sin(i*Math.PI/4),480+11*Math.cos(i*Math.PI/4),1.9,tyre);
  fade(64,448,64,64,'#282728','#414045','#242123');
  for (let x=70; x<127; x+=10) box(x,448,2,64,'#201e1d');
  fade(128,448,64,64,'#8c8b87','#b3b3b1','#746d63','#4e4841');
  for (let y=452; y<512; y+=13) box(128,y,64,1,'#6e686388');
  for (let i=0; i<210; i++) box(130+rand()*58,448+rand()*56,1,rand()*8,'#69341126');
  fade(192,448,64,64,'#c35920','#fb9144','#b54a18');
  for (let x=193; x<250; x+=5) box(x,448,1,64,'#9c472440');
  box(256,448,192,64,yellow);
  for (let x=258; x<448; x+=32) box(x,448,16,64,tyre);
  fade(448,448,64,64,'#a47624',yellow,'#db941e');
}

export function worksiteAtlas() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
  finish(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return freeCanvas(map, finish);
}

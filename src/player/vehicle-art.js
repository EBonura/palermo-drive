// Materials, procedural textures and paint schemes for the vehicle models. Owned by the driving work.
// Everything is drawn in code (canvas), no external image. Shared materials are created once; the livery-dependent
// ("painted") materials exist per vehicle type and are recoloured in place (local car) or cloned per livery (remote players).
import * as THREE from 'three';
import { freeCanvas } from '../core/core.js';
import { PI, TAU, MAT_STAGE } from './vehicle-kit.js';
import { parseLivery } from '../garage/garage.js';
import { SURF_PAL, SURF_PAL_KEY, surfPalette, surfGlass, SURF, mirrorOf } from '../vehicles/surface.js';

// ---------- canvas textures ----------
const rngOf = seed => { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; };
export function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
const artTex = (w, h, draw, repeat) => freeCanvas(canvasTex(w, h, draw, repeat), draw);   // this file's textures live for good, so they free their canvas after upload (the Garage makes and disposes its own with canvasTex)
const FOLK = { yellow: '#f2c200', red: '#d42a1f', blue: '#1c4fb8', green: '#1f9a4a', cream: '#fff0cf', orange: '#ec7a1c', dark: '#2a1a10' };
function flower(g, x, y, r, petal, centre, n = 8) {
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU; g.fillStyle = petal; g.beginPath();
    g.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.4, r * 0.2, a, 0, TAU); g.fill();
  }
  g.fillStyle = centre; g.beginPath(); g.arc(x, y, r * 0.3, 0, TAU); g.fill();
  g.fillStyle = FOLK.cream; g.beginPath(); g.arc(x, y, r * 0.12, 0, TAU); g.fill();
}
function scroll(g, x, y, r, col, dir) {
  g.strokeStyle = col; g.lineWidth = Math.max(2, r * 0.2); g.lineCap = 'round'; g.beginPath();
  for (let t = 0; t < 3.4 * PI; t += 0.12) { const rad = r * (1 - t / (3.8 * PI)); const px = x + dir * rad * Math.cos(t), py = y + rad * Math.sin(t); t === 0 ? g.moveTo(px, py) : g.lineTo(px, py); }
  g.stroke();
}
function teeth(g, x, y, w, h, n, c1, c2, down) {
  const tw = w / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 2 ? c1 : c2; g.beginPath();
    if (down) { g.moveTo(x + i * tw, y); g.lineTo(x + (i + 1) * tw, y); g.lineTo(x + (i + 0.5) * tw, y + h); }
    else { g.moveTo(x + i * tw, y + h); g.lineTo(x + (i + 1) * tw, y + h); g.lineTo(x + (i + 0.5) * tw, y); }
    g.fill();
  }
}
// Hand-painted folk-art panel in the spirit of the Sicilian cart: bright fields, scrolls, flowers, borders.
function folkPanel(g, w, h, seed) {
  const R = rngOf(seed), C = FOLK;
  g.fillStyle = C.yellow; g.fillRect(0, 0, w, h);
  const band = h * 0.14;
  g.fillStyle = C.red; g.fillRect(0, 0, w, band * 0.5); g.fillRect(0, h - band * 0.5, w, band * 0.5);
  teeth(g, 0, band * 0.5, w, band * 0.5, Math.round(w / 26), C.blue, C.cream, true);
  teeth(g, 0, h - band, w, band * 0.5, Math.round(w / 26), C.green, C.cream, false);
  const n = Math.max(2, Math.round(w / (h * 1.05))), pw = w / n, py = band * 1.15, ph = h - band * 2.3;
  const fields = [C.red, C.blue, C.green, C.orange], petals = [C.yellow, C.cream, C.orange, C.red];
  for (let i = 0; i < n; i++) {
    const x = i * pw + pw * 0.06, fw = pw * 0.88, f = (i + (R() * 4 | 0)) % 4;
    g.fillStyle = C.dark; g.fillRect(x - 3, py - 3, fw + 6, ph + 6);
    g.fillStyle = fields[f]; g.fillRect(x, py, fw, ph);
    g.strokeStyle = C.cream; g.lineWidth = 2; g.strokeRect(x + 5, py + 5, fw - 10, ph - 10);
    const cx = x + fw / 2, cy = py + ph / 2, r = Math.min(fw, ph) * 0.34;
    scroll(g, cx - r * 1.25, cy - r * 0.35, r * 0.55, C.cream, 1); scroll(g, cx + r * 1.25, cy + r * 0.35, r * 0.55, C.cream, -1);
    flower(g, cx, cy, r, petals[f], f === 1 ? C.red : C.blue, 8 + (i % 2) * 4);
    for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? C.yellow : C.cream; g.beginPath(); g.arc(x + fw * (0.15 + 0.14 * k), py + ph * 0.1, 3, 0, TAU); g.arc(x + fw * (0.15 + 0.14 * k), py + ph * 0.9, 3, 0, TAU); g.fill(); }
    if (i < n - 1) {
      for (let k = 0; k < 4; k++) { const dx = x + fw + pw * 0.06, dy = py + ph * (0.12 + 0.25 * k); g.fillStyle = k % 2 ? C.red : C.blue; g.beginPath(); g.moveTo(dx, dy - 7); g.lineTo(dx + 6, dy); g.lineTo(dx, dy + 7); g.lineTo(dx - 6, dy); g.fill(); }
    }
  }
}
export const T_FOLK_REAR = artTex(512, 200, (g, w, h) => folkPanel(g, w, h, 11));
export const T_FOLK_CAB = artTex(384, 190, (g, w, h) => folkPanel(g, w, h, 29));
export const T_CHECK = artTex(64, 64, g => { for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? '#fdfbf2' : '#1c4fb8'; g.fillRect(x * 32, y * 32, 32, 32); } }, [1, 12]);
// A painted pressing, laid out across the cab's half-ellipse. The lower lip
// catches road dust. UV rows follow the body stations, not world height.
function pressing(g,w,h) {
  const rand=rngOf(284);
  const shade=g.createLinearGradient(0,0,0,h);
  for(const [t,c] of [[0,'#737574'],[.075,'#c4c4bd'],[.19,'#fefdfa'],[.37,'#eeeeed'],[.6,'#dddeda'],[.76,'#bbb8aa'],[.95,'#77746c'],[1,'#655f55']]) shade.addColorStop(t,c);
  g.fillStyle=shade;g.fillRect(0,0,w,h);
  for(const x of [0,w]) {
    const edge=g.createLinearGradient(x,0,x===0?58:w-58,0);
    edge.addColorStop(0,'#342b2499');edge.addColorStop(1,'#342b2400');g.fillStyle=edge;
    g.fillRect(x?x-58:0,0,58,h);
  }
  for(const [x,y,r] of [[256,153,48],[119,151,22],[393,151,22]]) {
    const shadow=g.createRadialGradient(x,y,r*.52,x,y,r);
    shadow.addColorStop(0,'#20190ecc');shadow.addColorStop(1,'#20190e00');
    g.fillStyle=shadow;g.fillRect(x-r,y-r,2*r,2*r);
  }
  for(const x of [12,w-15]) {
    g.fillStyle='#322f2c88';g.fillRect(x,0,2,h);
    g.fillStyle='#ffffff9a';g.fillRect(x+2,0,1,h);
    for(let y=36;y<h;y+=52) {
      g.fillStyle='#514838';g.fillRect(x+6,y,4,4);
      g.fillStyle='#eeeadf';g.fillRect(x+6,y,3,2);
    }
  }
  for(let i=0;i<700;i++) {
    const x=rand()*w,y=h*(1-rand()**3);
    g.fillStyle=i%4?'#60473437':'#fff5c656';
    g.fillRect(x,y,rand()*2+.45,rand()*1.6+.3);
  }
  const pixels=g.getImageData(0,0,w,h);
  for(let i=0;i<pixels.data.length;i+=4) {
    const n=(rand()-.5)*18;
    for(let j=0;j<3;j++) pixels.data[i+j]+=n;
  }
  g.putImageData(pixels,0,0);
}
const ENAMEL=artTex(512,256,pressing);
export const T_CANVAS = artTex(256, 256, (g, w, h) => {
  const R = rngOf(5); g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  for (let i=0; i<w; i+=3) {
    g.fillStyle = `rgba(83,64,44,${.06+R()*.1})`;
    g.fillRect(i,0,1,h); g.fillRect(0,i,w,1);
    for(let y=0;y<h;y+=6) {
      g.fillStyle=R()<.5?'#eee3cd56':'#705f451e';
      g.fillRect(i+(y%12?1:0),y,2,3);
    }
  }
  for (let i=0; i<5; i++) {
    const x = w*(i+.5)/5, fold = g.createLinearGradient(x-24,0,x+24,0);
    fold.addColorStop(0,'#48321a00'); fold.addColorStop(.4,'#48321a18'); fold.addColorStop(.63,'#ffffff26'); fold.addColorStop(1,'#48321a00');
    g.fillStyle=fold; g.fillRect(x-24,0,48,h);
  }
  // Bound edges, double stitching, and the uneven colour of unbleached canvas.
  for (let y=0;y<h;y+=16) {
    const x=R()*w;
    g.fillStyle='#94744714';g.fillRect(x,y,1,16);
  }
  for (const y of [1,7,248,254]) {
    g.fillStyle='#75543846';g.fillRect(0,y,w,1.5);
    g.fillStyle='#fff9eb';for(let x=0;x<w;x+=6) g.fillRect(x,y,4,.9);
  }
  const shade=g.createLinearGradient(0,0,0,h);
  shade.addColorStop(0,'#66411b44');shade.addColorStop(.08,'#66411b00');
  shade.addColorStop(.91,'#66411b00');shade.addColorStop(1,'#66411b55');
  g.fillStyle=shade;g.fillRect(0,0,w,h);
}, [1, 1]);
export const T_WOOD = artTex(512, 256, (g, w, h) => {
  const R = rngOf(3), n = 6, sh = h / n;
  for (let i = 0; i < n; i++) {
    const l = 36 + R() * 8; g.fillStyle = `hsl(28,62%,${l}%)`; g.fillRect(0, i * sh, w, sh);
    g.save(); g.beginPath(); g.rect(0,i*sh,w,sh); g.clip();
    const knot = w*(.16+.68*R());
    for (let k=0; k<48; k++) {
      const y = (i+R())*sh, bend = (y-(i+.5)*sh)*.6;
      g.strokeStyle = R()<.4 ? '#ffe0a520' : '#36160836';
      g.lineWidth=.5+R(); g.beginPath(); g.moveTo(0,y);
      g.bezierCurveTo(knot*.6,y+3,knot-24,y+bend,knot,y+bend);
      g.bezierCurveTo(knot+24,y+bend,knot+.25*w,y-3,w,y);
      g.stroke();
    }
    g.restore();
    g.fillStyle = 'rgba(255,230,170,0.22)'; g.fillRect(0, i * sh + 2, w, 3);
    g.fillStyle = '#2e1a0c'; g.fillRect(0, i * sh, w, 2);
    for(const x of [12,w-12]) {
      g.fillStyle='#402c1b';g.beginPath();g.arc(x,(i+.5)*sh,3,0,TAU);g.fill();
      g.fillStyle='#d7c5ab';g.fillRect(x-2,(i+.5)*sh-2,4,1.5);
    }
  }
});

// ---------- sticker atlas (original designs) ----------
// 1024 x 512. Rects in pixels: [x, y, w, h]. Alpha-tested decals, so the edges stay crisp (PS2 look).
export const STK = {
  palermo: [0, 0, 1024, 200],
  stripe: [0, 210, 1024, 110],
  sun: [0, 330, 256, 180],        // Trinacria-like generic sun: disc, rays, three bent legs
  flames: [270, 330, 750, 180],
  chequer: [0, 520, 1024, 110],   // chequered stripe
  numero: [0, 640, 128, 128],     // race-number roundel
  taxi: [140, 640, 300, 110],     // roof sign lettering
  invidia: [0, 776, 640, 248],    // «La tua invidia / è la mia forza», on two lines (the owner, 9 Dec 2026: bigger, so it reads)
  tag800: [660, 776, 320, 114],   // the 800A tag
};
const ATLAS_H = 1024;
const PINK = '#f27aa8', PINK_D = '#b83a6e', INK = '#16101a';
let _stk = null;
export function stickerAtlas() {
  if (_stk) return _stk;
  _stk = artTex(1024, ATLAS_H, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    // PALERMO: chunky italic block letters, pink with a black outline and a pink drop
    { const [x, y, w, h] = STK.palermo; g.save(); g.translate(x + w / 2, y + h / 2);
      g.font = `italic 900 150px "Racing Sans One","Barlow Condensed",Impact,"Arial Black",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.transform(1, 0, -0.18, 1, 0, 0);
      g.lineWidth = 26; g.strokeStyle = INK; g.strokeText('PALERMO', 6, 8);
      g.lineWidth = 22; g.strokeStyle = INK; g.strokeText('PALERMO', 0, 0);
      g.fillStyle = PINK; g.fillText('PALERMO', 0, 0);
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-w / 2, -h / 2, w, h * 0.38);
      g.restore(); }
    // rosanero stripe: pink, thin ink, pink, with a hard edge
    { const [x, y, w, h] = STK.stripe;
      g.fillStyle = PINK; g.fillRect(x, y, w, h * 0.42); g.fillStyle = INK; g.fillRect(x, y + h * 0.42, w, h * 0.16); g.fillStyle = PINK; g.fillRect(x, y + h * 0.58, w, h * 0.42); }
    // sun with legs: an original "three legs and a sun" mark (no face), gold on ink
    { const [x, y, w, h] = STK.sun, cx = x + w / 2, cy = y + h / 2, R = h * 0.46;
      g.fillStyle = INK; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
      g.strokeStyle = '#ffc928'; g.lineWidth = 7; g.lineCap = 'round';
      for (let i = 0; i < 3; i++) { // three legs spiralling out of the middle, each a bent limb with a foot
        const a = i * TAU / 3 - PI / 2; g.save(); g.translate(cx, cy); g.rotate(a);
        g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(R * 0.28, -R * 0.1, R * 0.5, R * 0.2); g.quadraticCurveTo(R * 0.66, R * 0.42, R * 0.84, R * 0.28); g.stroke();
        g.fillStyle = '#ffc928'; g.beginPath(); g.ellipse(R * 0.88, R * 0.3, R * 0.1, R * 0.05, 0.4, 0, TAU); g.fill(); g.restore();
      }
      g.fillStyle = '#ffc928'; g.beginPath(); g.arc(cx, cy, R * 0.2, 0, TAU); g.fill();
      g.strokeStyle = PINK; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
      for (let i = 0; i < 12; i++) { const a = i * TAU / 12; g.fillStyle = PINK; g.beginPath(); g.moveTo(cx + Math.cos(a - 0.08) * R * 1.02, cy + Math.sin(a - 0.08) * R * 1.02); g.lineTo(cx + Math.cos(a) * R * 1.2, cy + Math.sin(a) * R * 1.2); g.lineTo(cx + Math.cos(a + 0.08) * R * 1.02, cy + Math.sin(a + 0.08) * R * 1.02); g.fill(); } }
    // flames licking backwards (to the left of the decal = towards the tail when read left to right)
    { const [x, y, w, h] = STK.flames;
      const tongue = (x0, y0, len, hh, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x0, y0 + hh);
        g.bezierCurveTo(x0 + len * 0.35, y0 + hh * 0.9, x0 + len * 0.55, y0 + hh * 0.4, x0 + len, y0); g.bezierCurveTo(x0 + len * 0.7, y0 + hh * 0.5, x0 + len * 0.8, y0 + hh * 0.9, x0 + len * 0.45, y0 + hh * 1.05);
        g.lineTo(x0, y0 + hh * 1.05); g.closePath(); g.fill(); };
      for (let k = 0; k < 4; k++) { const yy = y + h * (0.06 + k * 0.2), len = w * (0.94 - k * 0.07);
        tongue(x, yy, len, h * 0.34, '#d6261a'); tongue(x, yy + h * 0.04, len * 0.8, h * 0.26, '#ff8a1c'); tongue(x, yy + h * 0.08, len * 0.55, h * 0.18, '#ffe45a'); } }
    // chequered stripe: two rows of black and white squares, ink edges
    { const [x, y, w, h] = STK.chequer, n = Math.round(w / (h / 2));
      const sq = w / n; g.fillStyle = INK; g.fillRect(x, y, w, h);
      for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) { g.fillStyle = (i + r) % 2 ? '#f6f3ee' : INK; g.fillRect(x + i * sq, y + r * (h / 2) + 3, sq, h / 2 - 6); }
      g.fillStyle = PINK; g.fillRect(x, y, w, 3); g.fillRect(x, y + h - 3, w, 3); }
    // race number roundel: white disc, ink ring, pink 69-free number "77"
    { const [x, y, w, h] = STK.numero, cx = x + w / 2, cy = y + h / 2, R = w * 0.47;
      g.fillStyle = INK; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
      g.fillStyle = '#f6f3ee'; g.beginPath(); g.arc(cx, cy, R * 0.86, 0, TAU); g.fill();
      g.font = `italic 900 ${Math.round(R * 1.15)}px "Racing Sans One","Barlow Condensed",Impact,"Arial Black",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 7; g.strokeStyle = INK; g.lineJoin = 'round'; g.strokeText('77', cx, cy + 3); g.fillStyle = PINK; g.fillText('77', cx, cy + 3); }
    // roof sign lettering
    { const [x, y, w, h] = STK.taxi;
      g.font = `900 ${Math.round(h * 0.95)}px "Racing Sans One","Barlow Condensed",Impact,"Arial Black",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = INK; g.fillText('TAXI', x + w / 2, y + h / 2 + 4); }
    // the phrase off the back of many a Palermo vehicle, and the 800A tag; both with a dark edge so they read on any paint
    { const [x, y, w, h] = STK.invidia, lines = ['La tua invidia', 'è la mia forza'];
      g.save(); g.translate(x + w / 2, y + h / 2); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.font = '400 104px "Mr Dafoe","Brush Script MT",cursive'; g.scale(Math.min(1, (w - 40) / Math.max(...lines.map(t => g.measureText(t).width))), 1);
      g.lineWidth = 16; g.strokeStyle = INK; lines.forEach((t, i) => g.strokeText(t, 0, (i - 0.5) * 108 + 4));
      g.fillStyle = '#f6f3ee'; lines.forEach((t, i) => g.fillText(t, 0, (i - 0.5) * 108 + 4)); g.restore(); }
    { const [x, y] = STK.tag800;   // a tag by hand, one spray can: leaning loops and a drip or two
      g.save(); g.translate(x, y); g.lineCap = g.lineJoin = 'round';
      const draw = () => { g.beginPath();
        g.ellipse(52, 34, 22, 20, -0.15, 0, TAU); g.moveTo(74, 76); g.ellipse(46, 76, 28, 23, -0.1, 0, TAU);
        g.moveTo(138, 56); g.ellipse(112, 56, 25, 42, 0.16, 0, TAU);
        g.moveTo(198, 56); g.ellipse(172, 56, 25, 42, 0.16, 0, TAU);
        g.moveTo(206, 100); g.lineTo(256, 12); g.lineTo(292, 100); g.moveTo(224, 70); g.lineTo(304, 62);
        g.moveTo(60, 96); g.lineTo(60, 108); g.moveTo(292, 100); g.lineTo(292, 111); g.stroke(); };
      g.strokeStyle = INK; g.lineWidth = 19; draw(); g.strokeStyle = '#f6f3ee'; g.lineWidth = 9; draw(); g.restore(); }
  });
  // the phrase needs its script font: painted again (dispose runs the painter) if it was not there yet
  const F = '400 96px "Mr Dafoe"';
  if (document.fonts?.load && !document.fonts.check(F)) document.fonts.load(F).then(() => _stk.dispose(), () => {});
  return _stk;
}
// uv rect of a sticker: [u0, v0, u1, v1] (canvas y runs down, flipY makes v run up)
export const stkUV = key => { const [x, y, w, h] = STK[key]; return [x / 1024, 1 - (y + h) / ATLAS_H, (x + w) / 1024, 1 - y / ATLAS_H]; };

// soft rounded glow for the underglow decal on the road
export const GLOW_TEX = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();

// ---------- shared materials ----------
const std = (c, r = 0.5, m = 0, extra) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...extra });
const tiny = m => { m.userData.noShadow = true; return m; };
export const MAT = {
  chrome: tiny(std('#e4e8ec', 0.25, 0.6)), gold: tiny(std('#d9a62e', 0.3, 0.8)), alu: tiny(std('#a9aeb4', 0.4, 0.6)),
  glass: tiny(new THREE.MeshStandardMaterial({ color: '#8fb4c8', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.35, depthWrite: false })),
  tint: tiny(new THREE.MeshStandardMaterial({ color: '#0d1218', roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.82, depthWrite: false })),
  plastic: tiny(new THREE.MeshStandardMaterial({ color: '#dfe8ee', roughness: 0.2, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })),
  tyre: std('#1a1a1c', 0.9), white: tiny(std('#f3f1e8', 0.7)), seat: std('#efe6cf', 0.8), dark: tiny(std('#1d1c1e', 0.8)), black: tiny(std('#0f0f12', 0.55, 0.2)),
  floor: std('#3a3430', 0.9),
  lamp: tiny(new THREE.MeshStandardMaterial({ color: '#fff7dc', emissive: '#ffe9a8', emissiveIntensity: 0.55, roughness: 0.2 })),
  tail: tiny(new THREE.MeshStandardMaterial({ color: '#a01410', emissive: '#6a0a06', emissiveIntensity: 0.5, roughness: 0.4 })),
  wood: std('#ffffff', 0.45, 0, { map: T_WOOD }),
  orange: tiny(std('#ee8a1c', 0.7)), lemon: tiny(std('#e6d23a', 0.7)), leaf: tiny(std('#3f8a3a', 0.8)),
  sticker: tiny(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, metalness: 0, alphaTest: 0.45, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })),
};
MAT.sticker.map = stickerAtlas();
// Glazing for the vehicles moved over to src/vehicles/surface.js: a darker pane that mirrors the sky at a glancing look and lets less through there (one program for all of
// it; with ?vsurf=off it is the plain glass above).
MAT.glaze = surfGlass(() => tiny(new THREE.MeshStandardMaterial({ color: '#1c2a33', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.42, depthWrite: false }))) || MAT.glass;
// The tinted glass you can see into (the Macchina tascia, whose cabin is modelled: src/player/vehicle-models.js tasciaCabin): the same program as MAT.glaze, darker. It is one
// merged mesh a vehicle, drawn after everything opaque (the driver's picture is alpha tested, so opaque too) and writes no depth: nothing to sort inside the car.
// With ?vsurf=off it is the old near-black MAT.tint, and the cabin is not built.
MAT.smoke = surfGlass(() => tiny(new THREE.MeshStandardMaterial({ color: '#0c1115', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.6, depthWrite: false }))) || MAT.tint;
export const SEE_IN = MAT.smoke !== MAT.tint;
for (const m of [MAT.smoke, MAT.glaze, MAT.glass, MAT.tint, MAT.plastic, MAT.lamp, MAT.tail, MAT.sticker, MAT.seat, MAT.wood, MAT.orange, MAT.lemon, MAT.leaf]) MAT_STAGE.set(m, 1);
const colMats = new Map();
export const colMat = (c, r = 0.8, m = 0) => { const k = `${c}|${r}|${m}`; let x = colMats.get(k); if (!x) { x = std(c, r, m); x.userData.noShadow = true; colMats.set(k, x); } return x; };

// ---------- one paint material for the plain surfaces of a vehicle ----------
// A vehicle is about 28 runs of one material and each run costs three.js 70 to 85 microseconds on a phone, so the plain materials (no texture, opaque, front
// side, only colour, roughness, metalness and emissive differ) are drawn through one material per vehicle instance: each vertex carries the slot of its source
// material (aPal), and the fragment shader reads the four values from a uniform array. The array is filled from the source materials once a frame (tickShared),
// so whatever recolours them in place (the garage, liveries, the night lamps) keeps working. LAPAMAT is the old way (?lapamat=off), only to compare pictures.
export const LAPAMAT = new URLSearchParams(location.search).get('lapamat') !== 'off';
const mapMats = new Set();   // the calessino's painted materials but its body: a livery gives them a texture or a second side later, so they never join
const NOTEX = ['map', 'lightMap', 'aoMap', 'emissiveMap', 'bumpMap', 'normalMap', 'displacementMap', 'roughnessMap', 'metalnessMap', 'alphaMap', 'envMap'];
export const plainMat = m => LAPAMAT && m.constructor === THREE.MeshStandardMaterial && !mapMats.has(m) && NOTEX.every(k => !m[k]) && !m.transparent && m.alphaTest === 0 && m.opacity === 1
  && m.side === THREE.FrontSide && !m.polygonOffset && m.depthTest && m.depthWrite && m.colorWrite && m.blending === THREE.NormalBlending && m.fog && m.envMapIntensity === 1
  && !m.flatShading && !m.vertexColors && !m.wireframe && !m.dithering && m.visible && !Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');
const palettes = new Set();
const ROOM = 8;   // free slots for the plain pieces that are mounted on a finished vehicle (paletteSlot)
export function makePalette(src) {   // src: the materials, in the order of the slots
  const n = Math.ceil((src.length + ROOM) / 8) * 8, P = { src, n, v: new Float32Array(n * 8) };   // the slot count is part of the program, so it moves in steps
  palettes.add(P); syncPalette(P); return P;
}
export function paletteSlot(P, m) {   // the slot of a plain material, a new one if there is room; -1: it stays a draw of its own
  let i = P.src.indexOf(m);
  if (i < 0 && P.src.length < P.n && plainMat(m)) { i = P.src.push(m) - 1; syncPalette(P); }
  return i;
}
export const dropPalette = P => { palettes.delete(P); };
function syncPalette(P) {
  const v = P.v;
  for (let i = 0; i < P.src.length; i++) {
    const m = P.src[i], k = i * 8, e = m.emissive, ei = m.emissiveIntensity;
    v[k] = m.color.r; v[k + 1] = m.color.g; v[k + 2] = m.color.b; v[k + 3] = m.roughness;
    v[k + 4] = e.r * ei; v[k + 5] = e.g * ei; v[k + 6] = e.b * ei; v[k + 7] = m.metalness;
  }
}
const syncPalettes = () => { for (const P of palettes) syncPalette(P); };
// the material: P is shared by clones (src/online/remotes.js clones a material to fade a car in and out)
export function paintMaterial(P) {
  const m = new THREE.MeshStandardMaterial();
  // SURF_PAL (src/vehicles/surface.js): aPal is (slot, darkening, clear coat, wear) and not the slot alone. The three are baked into the vertices of a vehicle that has
  // its knobs in SURFACE below and are zeros on the others, which this same program then draws as before.
  m.onBeforeCompile = sh => {
    sh.uniforms.uPal = { value: P.v };
    sh.vertexShader = sh.vertexShader.replace('void main() {', SURF_PAL ? 'attribute vec4 aPal;\nflat varying float vPal;\nvarying vec3 vPalS;\nvoid main() {\n\tvPal = aPal.x; vPalS = aPal.yzw;'
      : 'attribute float aPal;\nflat varying float vPal;\nvoid main() {\n\tvPal = aPal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('uniform vec3 diffuse;', `uniform vec4 uPal[${P.n * 2}];\nflat varying float vPal;\n${SURF_PAL ? 'varying vec3 vPalS;\n' : ''}vec3 diffuse;`)
      .replace('uniform vec3 emissive;', 'vec3 emissive;').replace('uniform float roughness;', 'float roughness;').replace('uniform float metalness;', 'float metalness;')
      .replace('void main() {', 'void main() {\n\tint pi = int(vPal + 0.5) * 2; vec4 pa = uPal[pi], pb = uPal[pi + 1];\n\tdiffuse = pa.rgb; roughness = pa.a; emissive = pb.rgb; metalness = pb.a;'
        + (SURF_PAL ? '\n\tfloat vehWear = clamp( vPalS.z, 0.0, 1.0 ), vehCoatK = vPalS.y * ( 1.0 - vehWear );\n\troughness = vehWear > 0.5 ? 0.92 : roughness; metalness *= 1.0 - vehWear;' : ''));
    if (SURF_PAL) surfPalette(sh);
  };
  m.customProgramCacheKey = () => 'vehiclepal' + P.n + SURF_PAL_KEY;
  m.clone = () => paintMaterial(P);
  return m;
}
// The surface knobs of the vehicles moved over to src/vehicles/surface.js (SURFACE_DEFAULTS there says what each does). A type that is not here is built as before.
// `coat`: how much of a mirror each of the type's painted materials is, where it is not paintwork (the Vespa's trim is its saddle, the sulky's body its horse).
export const SURFACE = SURF_PAL ? {
  calessino: { ao: 0.72, grad: 0.14, top: 0.16, dust: 0.16, dustTop: 0.45, fade: 0.04, age: 0.2 },
  cassone: { ao: 0.75, grad: 0.16, top: 0.18, dust: 0.24, dustTop: 0.5, fade: 0.1, age: 0.5 },      // a working pickup
  lapa50: { ao: 0.75, grad: 0.16, top: 0.18, dust: 0.22, dustTop: 0.5, fade: 0.1, age: 0.55 },   // a working van: dust up to the sills, a roof the sun has had for years
  vespa: { ao: 0.7, grad: 0.1, top: 0.16, dust: 0.06, dustTop: 0.3, fade: 0, age: 0.1, cell: 0.05, coat: { trim: 0 } },
  scooterone: { ao: 0.7, grad: 0.1, top: 0.16, dust: 0.05, dustTop: 0.3, fade: 0, age: 0, cell: 0.05 },
  motorino: { ao: 0.7, grad: 0.1, top: 0.16, dust: 0.12, dustTop: 0.35, fade: 0.04, age: 0.35, cell: 0.05 },
  tascia: { ao: 0.75, grad: 0.2, top: 0.18, dust: 0.04, dustTop: 0.35, fade: 0, age: 0 },           // waxed every Sunday
  sulky: { ao: 0.6, grad: 0.06, top: 0.16, dust: 0, fade: 0, age: 0, cell: 0.05, coat: { body: 0 } },
  camion: { ao: 0.75, grad: 0.12, top: 0.18, dust: 0.3, dustTop: 0.7, fade: 0.14, age: 0.7, cell: 0.09 },   // thirty summers
  autobus: { ao: 0.7, grad: 0.08, top: 0.16, dust: 0.16, dustTop: 0.6, fade: 0, age: 0.1, cell: 0.12 },
} : {};
export const BRIGHT_TRIM = SURF_PAL ? MAT.chrome : MAT.dark;   // lamp rims, bumper bars, handles, mirror backs: chrome, and the old dark plastic with ?vsurf=off
// How much of a mirror a plain material is (src/vehicles/surface.js CLASS; the painted ones are PAINT_MIRROR, src/player/vehicle-models.js packPlain).
export const PAINT_MIRROR = mirrorOf(SURF.paint);
const COATS = new Map();
export const setCoat = (m, k) => { COATS.set(m, k); return m; };   // a material of one model's own (the bus's bonded glass, a steel rim)
export const coatOf = m => COATS.has(m) ? COATS.get(m) : m === MAT.chrome ? mirrorOf(SURF.chrome) : m === MAT.gold || m === MAT.alu ? 3 : m === MAT.lamp ? mirrorOf(SURF.head) : m === MAT.tail ? mirrorOf(SURF.tail) : m === MAT.black ? 0.5 : 0;

// neon: self-lit tube material per colour (toneMapped off so it stays saturated), plus the additive glow decal on the road
const neonTube = new Map(), neonGlow = new Map();
function neonColor(hex) { return new THREE.Color(hex); }
export function neonMats(id, hex) {
  let t = neonTube.get(id);
  if (!t) {
    t = tiny(new THREE.MeshBasicMaterial({ color: neonColor(hex), toneMapped: false }));
    const g = new THREE.MeshBasicMaterial({ map: GLOW_TEX, color: neonColor(hex), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    MAT_STAGE.set(t, 1);
    neonTube.set(id, t); neonGlow.set(id, g);
  }
  return { tube: t, glow: neonGlow.get(id) };
}
// call once per frame: the rainbow neon walks round the hue wheel (shared by every vehicle wearing it)
export function tickShared(t) {
  syncPalettes();
  const n = neonTube.get('arcobaleno'); if (!n) return;
  n.color.setHSL((t * 0.35) % 1, 1, 0.55); neonGlow.get('arcobaleno').color.copy(n.color);
}

// ---------- paint ----------
// Calessino: its seven painted materials (original liveries). Other vehicles: body + trim.
const LIV_CAL = {
  blu:      { body: '#265681', arch: '#265681', roof: '#ebddc0', door: '#ebddc0', pillar: '#265681', cab: '#265681', rear: 'wood' },
  bianco:   { body: '#f1efe8', arch: '#f1efe8', roof: '#7a1830', door: '#7a1830', pillar: '#f1efe8', cab: '#f1efe8', rear: 'wood' },
  carretto: { body: '#f0c000', arch: '#d42a1f', roof: '#74182c', door: '#74182c', pillar: 'check', cab: 'folk', rear: 'folk' },
  rosanero: { body: '#f08cb4', arch: '#17131a', roof: '#17131a', door: '#17131a', pillar: '#17131a', cab: '#f08cb4', rear: 'wood' },
  verde:    { body: '#2f7a52', arch: '#2f7a52', roof: '#f3efe4', door: '#f3efe4', pillar: '#2f7a52', cab: '#2f7a52', rear: 'wood' },
  rosso:    { body: '#c42f2a', arch: '#c42f2a', roof: '#f3efe4', door: '#25262a', pillar: '#c42f2a', cab: '#c42f2a', rear: 'wood' },
  nero:     { body: '#25262a', arch: '#25262a', roof: '#d8c28a', door: '#d8c28a', pillar: '#25262a', cab: '#25262a', rear: 'wood' },
};
const PAINT = {
  cassone: { verde: ['#4f8a55', '#ece6d0'], azzurro: ['#6aa7d8', '#f1efe8'], giallo: ['#f0c92a', '#2f2f33'], rosanero: ['#f08cb4', '#17131a'], rosso: ['#c9342a', '#ece6d0'], arancio: ['#ee7a1e', '#2f2f33'], crema: ['#efe2bf', '#7a2b2b'] },
  lapa50: { bianco: ['#f1efe8', '#2a63b0'], rosso: ['#c9342a', '#f1efe8'], azzurro: ['#6aa7d8', '#f1efe8'], rosanero: ['#f08cb4', '#17131a'], verde: ['#4f8a55', '#f1efe8'], giallo: ['#f0c92a', '#2a63b0'], nero: ['#25262a', '#c9a23a'] },
  vespa: { menta: ['#8fd0b0', '#5a3d2b'], crema: ['#efe2bf', '#7a2b2b'], rosso: ['#c42f2a', '#222225'], azzurro: ['#5aa0d8', '#e8e2cc'], rosanero: ['#f08cb4', '#17131a'], nero: ['#25262a', '#c9a23a'], giallo: ['#f0c92a', '#222225'], bianco: ['#f2f0ea', '#c42f2a'] },
  scooterone: { grigio: ['#8e949b', '#1b1b1e'], nero: ['#25262a', '#1b1b1e'], perla: ['#f2f0ea', '#25252a'], rosso: ['#c42f2a', '#1b1b1e'], rosanero: ['#f08cb4', '#17131a'], blu: ['#1d3f8a', '#1b1b1e'], verde: ['#2f6b4a', '#d8d0b8'], oro: ['#c9a23a', '#1b1b1e'] },
  motorino: { nero: ['#2a2b2e', '#c9a23a'], rosso: ['#c42f2a', '#1f1f22'], arancio: ['#ee7a1e', '#1f1f22'], verde: ['#9ad12e', '#1f1f22'], rosanero: ['#f08cb4', '#17131a'], bianco: ['#f2f0ea', '#c42f2a'], blu: ['#1d4fd0', '#1f1f22'], viola: ['#7a3bc0', '#1f1f22'] },
  sulky: { baio: ['#7a4a2a', '#e04a2a'], sauro: ['#a8582a', '#f2c200'], morello: ['#26262a', '#f27aa8'], grigio: ['#aaaaaa', '#1d6fd0'] },
  camion: { blu: ['#5f90b8', '#e9e2cc'], rosso: ['#b3382c', '#ece6d0'], verde: ['#3f7a4e', '#e6c74a'], bianco: ['#ece9de', '#b3382c'], rosanero: ['#f08cb4', '#17131a'] },
  autobus: { amat: ['#f4f3ee', '#1b2f96'], crema: ['#ece3c2', '#22389c'], rosanero: ['#f08cb4', '#17131a'], giallo: ['#f0c92a', '#2f2f33'], verde: ['#3f7a4e', '#e6c74a'] },   // the flanks, and the skirt and bumpers
  tascia: { viola: ['#7a3bc0', '#1b1320'], arancio: ['#f07a14', '#1b1b1e'], giallo: ['#f2d020', '#1b1b1e'], nero: ['#1b1b20', '#c9a23a'], rosanero: ['#f08cb4', '#17131a'], rosso: ['#c9342a', '#1b1b1e'], azzurro: ['#2aa6e0', '#1b1b20'], bianco: ['#f2f0ea', '#1b1b20'] },
};
const makeSet = type => {
  if (type === 'calessino') {
    const m = { body: std('#1d4fd0', 0.32, 0.15), arch: std('#1d4fd0', 0.32, 0.15), cab: std('#1d4fd0', 0.32, 0.15), rear: std('#ffffff', 0.45), roof: std('#f3efe4', 0.9), door: std('#f3efe4', 0.9), pillar: std('#1d4fd0', 0.32, 0.15) };
    m.cab.roughness=.31; m.cab.metalness=.43;
    m.cab.roughnessMap=ENAMEL;
    m.body.roughness=.29; m.body.metalness=.34;
    m.arch.roughness=.28; m.arch.metalness=.38;
    m.rear.roughness=.61;
    m.roof.bumpMap=m.door.bumpMap=T_CANVAS;
    m.roof.bumpScale=m.door.bumpScale=.00065;
    m.roof.map = m.door.map = T_CANVAS; m.roof.side = THREE.DoubleSide; m.arch.side = THREE.DoubleSide;
    return m;
  }
  const gloss = type === 'tascia' ? [0.18, 0.5] : type === 'motorino' ? [0.4, 0.2] : type === 'camion' ? [0.5, 0.12] : type === 'autobus' ? [0.42, 0.12] : [0.34, 0.25];   // (the lorry's paint has seen thirty summers)
  return { body: std('#888888', gloss[0], gloss[1]), trim: std('#222222', 0.7) };
};
const sets = {};
export const paintedSet = type => { if (!sets[type]) { sets[type] = makeSet(type); for (const k in sets[type]) { MAT_STAGE.set(sets[type][k], 1); if (type === 'calessino' && k !== 'body') mapMats.add(sets[type][k]); } } return sets[type]; };
export function paintSet(type, set, id) {
  const cu = parseLivery(id);   // a custom colour: body and details picked in the garage
  if (type === 'calessino') {
    const L = cu ? { body: cu.body, arch: cu.body, roof: cu.trim || '#f3efe4', door: cu.trim || '#f3efe4', pillar: cu.body, cab: cu.body, rear: 'wood' } : LIV_CAL[id]; if (!L) return false;
    const paint = (m, c, map) => { m.color.set(map ? '#ffffff' : c); if (m.map !== (map || null)) { m.map = map || null; m.needsUpdate = true; } };
    paint(set.body, L.body); paint(set.arch, L.arch);
    paint(set.roof, L.roof, T_CANVAS); set.roof.color.set(L.roof); paint(set.door, L.door, T_CANVAS); set.door.color.set(L.door);
    L.pillar === 'check' ? paint(set.pillar, null, T_CHECK) : paint(set.pillar, L.pillar);
    if (L.cab === 'folk') paint(set.cab,null,T_FOLK_CAB);
    else { paint(set.cab,null,ENAMEL); set.cab.color.set(L.cab); }
    paint(set.rear, null, L.rear === 'folk' ? T_FOLK_REAR : T_WOOD);
    return true;
  }
  const p = cu ? [cu.body, cu.trim || Object.values(PAINT[type] || {})[0][1]] : PAINT[type] && PAINT[type][id]; if (!p) return false;
  set.body.color.set(p[0]); set.trim.color.set(p[1]);
  return true;
}
// a private copy of the painted materials for one livery (remote players): Map(base material -> copy)
const clones = new Map();
export function clonedSet(type, id) {
  const k = type + '|' + id; let m = clones.get(k);
  if (!m) {
    const base = paintedSet(type), copy = {}; m = new Map();
    for (const key in base) { copy[key] = base[key].clone(); m.set(base[key], copy[key]); }
    paintSet(type, copy, id);
    clones.set(k, m);
  }
  return m;
}

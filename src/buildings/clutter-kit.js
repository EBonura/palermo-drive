// The street clutter's own tile of the wall atlas (src/buildings/atlas-layers.js registers it as the one-layer group 'kit'): four 128 px pictures that the clutter of
// src/buildings/clutter.js maps onto its faces. Canvas 2D only, so it runs in the atlas workers too. v runs up the tile (v = 1 - y / 256), as on every atlas layer.
//   top left      the front of a split air-conditioner unit (fan grille, vents)          u 0 to 0.5, v 0.5 to 1   opaque
//   top right     washing on a line (shirts, towels, sheets, pegs) on transparent        u 0.5 to 1, v 0.5 to 1   cutout
//   bottom left   a potted plant's leaves (geranium, basil, a trailing plant)            u 0 to 0.5, v 0 to 0.5   cutout
//   bottom right  the face of a terracotta pot                                          u 0.5 to 1, v 0 to 0.5   opaque
// Colours are painted as they are (the clutter's vertex colour is white), and no dark texel is bluish, so nothing here lights up as a window at night.
export const KIT_UV = {
  ac: [0.02, 0.52, 0.48, 0.98],
  wash: [0.51, 0.51, 0.99, 0.99],
  leaf: [0.01, 0.01, 0.49, 0.49],
  pot: [0.52, 0.02, 0.98, 0.48],
};

export function paintKit(g, r) {
  g.clearRect(0, 0, 256, 256);
  // ---- air conditioner front (0..128, 0..128)
  g.fillStyle = '#e6e4dc'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, 0, 128, 5);
  g.fillStyle = 'rgba(60,54,44,.25)'; g.fillRect(0, 122, 128, 6); g.fillRect(124, 0, 4, 128);
  for (let y = 18; y < 112; y += 9) { g.fillStyle = '#b9b7ae'; g.fillRect(10, y, 26, 4); g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(10, y + 4, 26, 1.5); }   // side vents
  g.fillStyle = '#c9c7bf'; g.beginPath(); g.arc(82, 64, 46, 0, 6.283); g.fill();
  g.fillStyle = '#3c3b39'; g.beginPath(); g.arc(82, 64, 41, 0, 6.283); g.fill();
  g.strokeStyle = '#7d7b75'; g.lineWidth = 2.2;
  for (let rr = 9; rr <= 39; rr += 6) { g.beginPath(); g.arc(82, 64, rr, 0, 6.283); g.stroke(); }
  g.lineWidth = 2; for (let a = 0; a < 4; a++) { g.beginPath(); g.moveTo(82 + Math.cos(a * 0.785) * 40, 64 + Math.sin(a * 0.785) * 40); g.lineTo(82 - Math.cos(a * 0.785) * 40, 64 - Math.sin(a * 0.785) * 40); g.stroke(); }
  g.fillStyle = '#8f8d86'; g.beginPath(); g.arc(82, 64, 7, 0, 6.283); g.fill();
  g.fillStyle = 'rgba(90,70,40,.22)'; for (let i = 0; i < 6; i++) g.fillRect(4 + r() * 118, 100 + r() * 20, 1.5, 6 + r() * 14);   // rust and drip streaks below
  // ---- washing on a line (128..256, 0..128)
  g.strokeStyle = '#d8d8d2'; g.lineWidth = 2; g.beginPath(); g.moveTo(128, 9); g.lineTo(256, 9); g.stroke();
  // The four slots line up with the UV cuts in washing(). Give each
  // silhouette a clear gutter, so even a reversed piece has both sleeves.
  for (let i = 0; i < 4; i++) {
    const x = 130 + i*31;
    const hem = [85,104,77,118][i];
    const cloth = g.createLinearGradient(x,0,x+29,0);
    for (const [t,c] of [[0,'#807771'],[.18,'#fff7eb'],[.35,'#cec9c5'],[.58,'#f7f5f2'],[.74,'#a39f9b'],[.9,'#e9eae9'],[1,'#978984']])
      cloth.addColorStop(t,c);
    g.fillStyle = cloth;
    if (i === 0 || i === 2) {
      g.beginPath();
      for (const [u,v] of [[4,10],[10,10],[14,16],[19,10],[25,10],[29,35],[24,39],[23,30],[24,hem],[5,hem-2],[6,30],[1,39],[0,35]])
        g.lineTo(x+u,v);
      g.fill();
      g.fillStyle = '#51443988'; g.fillRect(x+6,hem-6,17,2);
      if (i === 2) for (let y = 23; y < hem-7; y += 9) g.fillRect(x+6,y,17,4);
    } else if (i === 3) {
      g.fillRect(x+2,10,25,33);
      g.fillRect(x+2,43,10,hem-43); g.fillRect(x+17,43,10,hem-48);
      g.fillStyle = '#30292077'; g.fillRect(x+2,16,25,4); g.fillRect(x+13,20,2,19);
    } else {
      g.fillRect(x+1,10,27,hem-10);
      g.fillStyle = '#4b403ca0'; g.fillRect(x+1,hem-17,27,6); g.fillRect(x+1,hem-8,27,2);
    }
    for (const pin of [4,22]) {
      g.fillStyle = '#533924'; g.fillRect(x+pin,6,3,10);
      g.fillStyle = '#f1bc75'; g.fillRect(x+pin,6,2,8);
    }
  }
  // ---- leaves of a potted plant (0..128, 128..256), a soft bush against transparent
  const greens = ['#3f6a2c', '#4f7f35', '#2f5524', '#5e8c3e', '#6f9a48'];
  for (let i = 0; i < 260; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 50, lx = 64 + Math.cos(a) * d * 1.1, ly = 196 + Math.sin(a) * d * 0.9 - (1 - d / 50) * 12;
    if (ly > 250) continue;
    g.fillStyle = greens[(r() * greens.length) | 0]; g.beginPath(); g.ellipse(lx, ly, 5 + r() * 5, 3 + r() * 3, r() * 3.14, 0, 6.283); g.fill();
  }
  for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 40; g.fillStyle = r() < 0.7 ? '#c8323a' : '#e86f8a'; g.beginPath(); g.arc(64 + Math.cos(a) * d, 186 + Math.sin(a) * d * 0.8, 3 + r() * 2.5, 0, 6.283); g.fill(); }   // geranium flowers
  // Warm light on the petal edges and shadow inside each flower cluster.
  g.save(); g.globalCompositeOperation = 'source-atop';
  const sun = g.createLinearGradient(0,135,0,240);
  sun.addColorStop(0,'#ffe58a4a'); sun.addColorStop(.46,'#30261300'); sun.addColorStop(1,'#16200ac2');
  g.fillStyle = sun; g.fillRect(0,128,128,128); g.restore();
  // ---- terracotta pot face (128..256, 128..256)
  g.fillStyle = '#b4653f'; g.fillRect(128, 128, 128, 128);
  g.fillStyle = '#c87a50'; g.fillRect(128, 128, 128, 22); g.fillStyle = 'rgba(70,30,15,.35)'; g.fillRect(128, 150, 128, 5);
  const clay = g.createLinearGradient(128,0,256,0);
  clay.addColorStop(0,'#31190c95'); clay.addColorStop(.32,'#ffd29c43'); clay.addColorStop(.72,'#6b250e18'); clay.addColorStop(1,'#321709c0');
  g.fillStyle = clay; g.fillRect(128,128,128,128);
  g.fillStyle = '#ffca9566'; g.fillRect(128,134,128,3); g.fillRect(128,233,128,3);
  g.fillStyle = '#44160670'; g.fillRect(128,237,128,5);
  g.fillStyle = 'rgba(255,240,220,.18)'; for (let i = 0; i < 40; i++) g.fillRect(128 + r() * 128, 160 + r() * 90, 2 + r() * 6, 1.5);
  g.fillStyle = 'rgba(240,235,225,.35)'; for (let i = 0; i < 5; i++) g.fillRect(128 + r() * 120, 200 + r() * 50, 10 + r() * 20, 3);   // lime bloom
}

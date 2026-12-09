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
  const cloth = ['#f4f2ec', '#3f78c8', '#e2557a', '#f0c23a', '#2f3f6e', '#d83a32', '#5aa04a', '#f4f2ec', '#8a5bb0', '#f08a3a', '#26262c', '#7fc0e0', '#e9e4d6'];   // a real line is mostly colour: blues, reds, yellows, a few whites
  // every balcony's line is cut from this one strip, so it must hold many pieces of many colours: the colours are dealt from a shuffled deck (no colour twice
  // until the deck runs out) and the pieces are narrow enough for seven or eight of them (the owner, 9 Dec 2026: the strip had come out as a big light-blue sheet,
  // two blue pieces and one pink shirt, so every balcony's washing was bluish)
  const deck = cloth.filter((c, i) => cloth.indexOf(c) === i); for (let i = deck.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [deck[i], deck[j]] = [deck[j], deck[i]]; }
  let x = 130, di = 0;
  while (x < 252) {   // pieces side by side with small gaps, so the line reads as washing and not as bunting
    const kind = r(), c = deck[di++ % deck.length];
    const w = Math.min(kind < 0.35 ? 18 + r() * 6 : kind < 0.65 ? 14 + r() * 6 : kind < 0.85 ? 24 + r() * 8 : kind < 0.95 ? 15 : 7, 254 - x);
    if (w < 6) break;
    g.fillStyle = c;
    if (kind < 0.35) { g.fillRect(x + w * 0.16, 10, w * 0.68, 62 + r() * 16); g.fillRect(x, 10, w, 14); g.fillRect(x, 10, w * 0.22, 32); g.fillRect(x + w * 0.78, 10, w * 0.22, 32); }   // a shirt: body and sleeves
    else if (kind < 0.65) g.fillRect(x, 10, w, 56 + r() * 30);   // a towel
    else if (kind < 0.85) { g.fillRect(x, 10, w, 92 + r() * 22); g.fillStyle = 'rgba(0,0,0,.09)'; g.fillRect(x + w * 0.5, 10, 2, 96); }   // a sheet, folded over
    else if (kind < 0.95) { g.fillRect(x, 10, w, 12); g.fillRect(x, 10, w * 0.44, 74 + r() * 10); g.fillRect(x + w * 0.56, 10, w * 0.44, 74 + r() * 10); }   // trousers
    else g.fillRect(x, 10, w, 26);   // a sock
    g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x, 10, w, 3); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x, 13, 2, 40);
    g.fillStyle = '#4f7fbf'; g.fillRect(x + 1, 6, 3, 8); g.fillRect(x + w - 4, 6, 3, 8);   // pegs
    x += w + 2 + r() * 3;
  }
  // ---- leaves of a potted plant (0..128, 128..256), a soft bush against transparent
  const greens = ['#3f6a2c', '#4f7f35', '#2f5524', '#5e8c3e', '#6f9a48'];
  for (let i = 0; i < 260; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 50, lx = 64 + Math.cos(a) * d * 1.1, ly = 196 + Math.sin(a) * d * 0.9 - (1 - d / 50) * 12;
    if (ly > 250) continue;
    g.fillStyle = greens[(r() * greens.length) | 0]; g.beginPath(); g.ellipse(lx, ly, 5 + r() * 5, 3 + r() * 3, r() * 3.14, 0, 6.283); g.fill();
  }
  for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 40; g.fillStyle = r() < 0.7 ? '#c8323a' : '#e86f8a'; g.beginPath(); g.arc(64 + Math.cos(a) * d, 186 + Math.sin(a) * d * 0.8, 3 + r() * 2.5, 0, 6.283); g.fill(); }   // geranium flowers
  // ---- terracotta pot face (128..256, 128..256)
  g.fillStyle = '#b4653f'; g.fillRect(128, 128, 128, 128);
  g.fillStyle = '#c87a50'; g.fillRect(128, 128, 128, 22); g.fillStyle = 'rgba(70,30,15,.35)'; g.fillRect(128, 150, 128, 5);
  g.fillStyle = 'rgba(255,240,220,.18)'; for (let i = 0; i < 40; i++) g.fillRect(128 + r() * 128, 160 + r() * 90, 2 + r() * 6, 1.5);
  g.fillStyle = 'rgba(240,235,225,.35)'; for (let i = 0; i < 5; i++) g.fillRect(128 + r() * 120, 200 + r() * 50, 10 + r() * 20, 3);   // lime bloom
}

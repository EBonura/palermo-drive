// Outskirts, lane ovest: the glazed front of the big retail boxes of the west (showrooms and shopping centres) and two more wall finishes for the plain sheds, drawn in code on the tiles of
// the facade atlas like src/buildings/uni-facades.js. Registered at the end of src/buildings/atlas-layers.js, each as a group of one (the shader reads layer ids from 200 up as groups).
// A front tile is one bay (7 m) wide and 4 m high on the wall: a pale fascia band over a glazed shopfront with an entrance of automatic doors and a plinth. No lettering and no brand colours here:
// the chains' signs are the parodies that src/props/props.js (2b) hangs on their buildings, and the other shops have no sign the game may copy.
export function retailLayers({ T }) {
  const out = [], add = (name, fn) => out.push([name, fn]);
  const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  // the shopfront: o.fascia (colour of the band), o.door (entrance of two sliding doors in the middle), o.sign(g) (what goes on the band)
  const front = (o) => (g, r) => {
    R(g, '#dcdad2', 0, 0, T, T);
    for (let i = 0; i < 160; i++) R(g, r() < .5 ? 'rgba(255,255,250,.08)' : 'rgba(80,70,60,.06)', r() * T, r() * T, 6 + r() * 30, 2 + r() * 8);
    R(g, o.fascia || '#e2e0d8', 0, 0, T, 58); R(g, 'rgba(0,0,0,.28)', 0, 58, T, 5); R(g, 'rgba(255,255,255,.18)', 0, 0, T, 3);   // the fascia and its shadow line
    if (o.sign) o.sign(g);
    // glazing: dark bluish glass with a sky reflection, aluminium mullions every 1.2 m, a transom
    R(g, '#8e908e', 0, 66, T, 164); R(g, '#1c2d3c', 0, 70, T, 156);
    const gr = g.createLinearGradient(0, 70, 0, 226); gr.addColorStop(0, 'rgba(150,185,210,.38)'); gr.addColorStop(1, 'rgba(30,50,64,.05)'); R(g, gr, 0, 70, T, 156);
    g.fillStyle = 'rgba(210,228,240,.13)'; g.beginPath(); g.moveTo(20, 226); g.lineTo(70, 70); g.lineTo(110, 70); g.lineTo(60, 226); g.fill(); g.beginPath(); g.moveTo(150, 226); g.lineTo(200, 70); g.lineTo(226, 70); g.lineTo(176, 226); g.fill();
    for (let x = 0; x < T; x += 43) R(g, '#a9aba9', x, 66, 4, 164);
    R(g, '#a9aba9', 0, 140, T, 4);
    if (o.door) {
      R(g, '#6f7270', 76, 62, 104, 12);   // the canopy over the entrance, in shadow below
      R(g, '#8e908e', 76, 70, 104, 160); R(g, '#0e1822', 82, 76, 92, 150);
      R(g, 'rgba(236,208,140,.20)', 82, 150, 92, 76);   // the lit hall behind
      R(g, '#b9bbb9', 126, 76, 4, 150); R(g, '#b9bbb9', 82, 140, 92, 3);
      R(g, '#cfd1cf', 114, 150, 3, 30); R(g, '#cfd1cf', 139, 150, 3, 30);   // the push bars
      R(g, '#5d605e', 72, 226, 112, 4);
    }
    R(g, '#9b9992', 0, 230, T, 26); R(g, 'rgba(0,0,0,.22)', 0, 230, T, 3); R(g, 'rgba(255,255,255,.14)', 0, 233, T, 2);   // the plinth
    for (let i = 0; i < 6; i++) { const gx = r() * T; const gg = g.createLinearGradient(0, 230, 0, 256); gg.addColorStop(0, 'rgba(60,54,46,.25)'); gg.addColorStop(1, 'rgba(60,54,46,0)'); R(g, gg, gx, 230, 8 + r() * 16, 26); }
  };
  add('ret_glass', front({}));
  add('ret_door', front({ door: true }));
  // sheds: white sandwich panel (fine vertical ribs, a joint every 1.2 m, a dark plinth) and a cement block wall (courses, a plastered band under the roof, a darker foot)
  add('ind_pan', (g, r) => {
    R(g, '#e4e6e3', 0, 0, T, T);
    for (let x = 0; x < T; x += 6) { R(g, 'rgba(255,255,255,.35)', x, 0, 2, T); R(g, 'rgba(60,66,70,.14)', x + 3, 0, 2, T); }
    for (let y = 40; y < T; y += 54) R(g, 'rgba(40,44,48,.22)', 0, y, T, 2);
    R(g, 'rgba(50,56,60,.30)', 0, 0, T, 10); R(g, '#8d908e', 0, T - 30, T, 30); R(g, 'rgba(0,0,0,.25)', 0, T - 30, T, 3);
    for (let i = 0; i < 14; i++) { const x = r() * T, gr = g.createLinearGradient(0, 0, 0, 150); gr.addColorStop(0, 'rgba(70,60,50,.22)'); gr.addColorStop(1, 'rgba(70,60,50,0)'); R(g, gr, x, 0, 3 + r() * 9, 150); }
  });
  add('ind_blk', (g, r) => {
    R(g, '#d6d2c8', 0, 0, T, T);
    for (let y = 60; y < T - 40; y += 16) { R(g, 'rgba(60,54,46,.30)', 0, y, T, 2); for (let x = ((y / 16) % 2) * 32; x < T; x += 64) R(g, 'rgba(60,54,46,.30)', x, y, 2, 16); }
    for (let i = 0; i < 70; i++) R(g, r() < .5 ? 'rgba(255,255,250,.14)' : 'rgba(70,60,50,.12)', r() * T, 60 + r() * 150, 20 + r() * 40, 8 + r() * 16);
    R(g, '#e2ded2', 0, 0, T, 60); R(g, 'rgba(0,0,0,.2)', 0, 58, T, 3); R(g, 'rgba(60,54,46,.22)', 0, T - 42, T, 42); R(g, 'rgba(0,0,0,.2)', 0, T - 42, T, 2);
  });
  // the long office slab along Via Ugo La Malfa (Mapillary 295770655353830, 292039389067636, April 2017 and later): salmon-pink render, tall glazed bays between diagonal steel braces, dark blue glass wings
  // further along. One tile is one bay and one storey; the wall colour is in the tile, so the specs that use them (src/city/height-fix-ind.js) are white.
  const pink = (g, r) => { R(g, '#e0a07f', 0, 0, T, T); for (let i = 0; i < 200; i++) R(g, r() < .5 ? 'rgba(255,235,220,.10)' : 'rgba(120,60,40,.08)', r() * T, r() * T, 4 + r() * 30, 2 + r() * 10); };
  add('cop_up', (g, r) => {
    pink(g, r); R(g, '#f1c4a8', 14, 10, 228, 236); R(g, '#101f33', 26, 22, 204, 212);
    const gr = g.createLinearGradient(0, 22, 0, 234); gr.addColorStop(0, 'rgba(150,185,215,.30)'); gr.addColorStop(1, 'rgba(20,40,60,.0)'); R(g, gr, 26, 22, 204, 212);
    for (const x of [77, 128, 179]) R(g, '#aeb3b6', x - 2, 22, 4, 212);
    g.strokeStyle = '#f1c4a8'; g.lineWidth = 12; g.beginPath(); g.moveTo(14, 246); g.lineTo(128, 10); g.lineTo(242, 246); g.stroke();   // the diagonal brace over the bay
    g.strokeStyle = 'rgba(110,50,30,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(20, 246); g.lineTo(128, 22); g.lineTo(236, 246); g.stroke();
  });
  add('cop_glass', (g, r) => {
    R(g, '#b9bec2', 0, 0, T, T); R(g, '#14263e', 8, 10, 240, 236);
    const gr = g.createLinearGradient(0, 10, 0, 246); gr.addColorStop(0, 'rgba(140,175,205,.34)'); gr.addColorStop(1, 'rgba(20,40,60,.0)'); R(g, gr, 8, 10, 240, 236);
    for (const x of [68, 128, 188]) R(g, '#9aa0a4', x - 2, 10, 4, 236); R(g, '#9aa0a4', 8, 128, 240, 4);
    for (let i = 0; i < 40; i++) R(g, 'rgba(255,255,255,.05)', r() * T, r() * T, 10 + r() * 30, 3);
  });
  add('cop_g', (g, r) => {
    R(g, '#a8a398', 0, 0, T, T); for (let i = 0; i < 120; i++) R(g, r() < .5 ? 'rgba(255,255,250,.10)' : 'rgba(60,50,40,.10)', r() * T, r() * T, 6 + r() * 30, 3 + r() * 9);
    R(g, '#16212e', 24, 70, 208, 150); for (const x of [76, 128, 180]) R(g, '#7e8386', x - 2, 70, 4, 150); R(g, '#8c8a82', 0, 0, T, 14); R(g, 'rgba(0,0,0,.25)', 0, T - 12, T, 12);
  });
  return out;
}

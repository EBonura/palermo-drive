// The fronts of the university campus (Viale delle Scienze), drawn in code on the tiles of the facade atlas like src/buildings/hero-facades.js: one tile per bay and floor, layers named un_*,
// used by the specs in assets/facades/specs.js (`bl`). Proportions and colours measured by eye from street-level photos (study only: nothing sampled or traced). Walls are painted near
// white and take the building's colour (spec.col); glass is dark and bluish so it lights up at night like every other window.
// https://www.unipa.it/dipartimenti/ingegneria
// https://www.unipa.it/dipartimenti/sc.psicol.pedag.edellaformazione/cds/scienzepedagogiche2067/luoghi.html
import { tools } from './shopfronts.js';
import { slabEdge } from './estate-layers.js';

export function uniLayers({ T, glazing }) {
  const out = [], add = (name, fn) => out.push([name, fn]);
  const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  function wall(g, r, c = '#e6e3da') {
    const { box, ramp } = tools(g);
    box(0, 0, T, T, c);
    for (let i = 0; i < 160; i++) box(r() * T, r() * T, 1 + r() * 9, 1 + r() * 3, r() < .5 ? '#fffeef28' : '#51413918');
    for (let i = 0; i < 9; i++) ramp(r() * T, 0, 2 + r() * 12, 32 + r() * 95, '#654d3a29', '#654d3a00');
    ramp(0, 0, T, 45, '#473e3564', '#453c3300');
    box(0, 0, 2, T, '#51403350'); box(2, 0, 2, T, '#f8f6e95c');
    slabEdge(g, 0, 241, T, 15, c);
  }
  function glass(g, x, y, w, h, mull = 1, metal = '#8d8f90') {
    const { frame, ramp, box } = tools(g);
    frame(x - 4, y - 4, w + 8, h + 8, metal);
    ramp(x, y, w, h, '#394957', '#101921');
    // Deep-set panes with fluorescent strips and desks behind their reflections.
    const bay = w / mull;
    for (let i = 0; i < mull; i++) {
      const left = x + bay * i;
      if (i % 3 === 1) box(left, y, bay, h, '#d3d5c117');
      if (h > 85 && bay > 30) {
        box(left + bay * .16, y + h * .15, bay * .68, 3, '#f9eec985');
        box(left + 4, y + h * .72, bay - 8, h * .28, '#10121683');
        box(left + 4, y + h * .72, bay - 8, 2, '#bba17990');
      }
    }
    glazing(g, x, y, w, h);
    if (h > 110) frame(x, y + h * .28, w, 4, metal);
    for (let i = 1; i < mull; i++) {
      const u = x + i * bay;
      box(u - 3, y, 6, h, '#151514b3');
      box(u - 2, y, 4, h, metal); box(u - 2, y, 1, h, '#ffffff8d');
    }
    ramp(x, y, w, h * .24, '#100e0c8a', '#100e0c00');
    ramp(x, y, Math.min(14, w * .18), h, '#1a171375', '#1a171300', true);
    box(x, y + h - 3, w, 3, '#ece9d73e');
  }
  const sill = (g, x, y, w) => slabEdge(g, x, y, w, 8, '#f4f2ea');
  function blind(g, x, y, w, h) {
    const { box, ramp } = tools(g);
    ramp(x, y, w, h, '#968e7f', '#dfded6');
    for (let v = y + 3; v < y + h - 3; v += 5) {
      box(x, v, w, 2, '#f6f3e7a6'); box(x, v + 2, w, 1, '#786e5978');
    }
    box(x, y + h - 4, w, 4, '#8d8b83');
  }
  // Edificio 6: a white concrete grid, every window deep in its own square cell
  add('un_grid', (g, r) => {
    wall(g, r);
    const { ramp, frame } = tools(g);
    frame(16, 16, 224, 216, '#d8d5cb');
    ramp(20, 20, 216, 208, '#353127', '#a79f90');
    glass(g, 40, 62, 188, 150, 3);
    ramp(20, 20, 20, 192, '#6f695d', '#413d36', true);
    ramp(20, 212, 216, 16, '#9a9387', '#e9e4d9');
    blind(g, 42, 63, 58, 51);
  });
  add('un_grid_g', (g, r) => { wall(g, r, '#d4d0c6'); glass(g, 24, 70, 208, 110, 4); R(g, '#9a968c', 0, T - 26, T, 26); });
  // Edifici 7 and 8: white blocks with long ribbon windows
  add('un_rib', (g, r) => { wall(g, r, '#ecebe4'); glass(g, 3, 78, 250, 104, 4); R(g, '#ecebe4', 0, 75, 3, 110); sill(g, 0, 186, T); R(g, 'rgba(40,30,20,.18)', 0, 70, T, 5); });
  add('un_rib_g', (g, r) => { wall(g, r, '#cfccc2'); glass(g, 20, 60, 216, 130, 3); R(g, '#8f8b82', 0, T - 24, T, 24); });
  // Edifici 9 and 10: ochre plaster, wide windows in reddish frames, a brown plinth storey
  add('un_ing', (g, r) => { wall(g, r, '#efe9da'); glass(g, 48, 70, 160, 126, 3, '#8a4a36'); sill(g, 40, 200, 176); });
  add('un_ing_g', (g, r) => { R(g, '#a07c5a', 0, 0, T, T); for (let y = 0; y < T; y += 32) R(g, 'rgba(50,30,16,.3)', 0, y, T, 2); R(g, '#e8e0cc', 0, 0, T, 12); glass(g, 40, 70, 176, 80, 4, '#5a4636'); });
  // the hall beside them: tall slots of glass in a plain yellow wall, a stone base
  add('un_hall', (g, r) => { wall(g, r, '#efe9da'); for (const x of [58, 112, 166]) { R(g, '#d8d2c2', x - 6, 0, 44, T); glass(g, x, 0, 32, T, 1, '#cfc8b8'); R(g, '#9a968c', x, T / 2 - 3, 32, 6); R(g, '#9a968c', x, 0, 32, 5); } });
  add('un_hall_g', (g, r) => { R(g, '#a89a80', 0, 0, T, T); for (let y = 0; y < T; y += 42) { R(g, 'rgba(50,40,28,.35)', 0, y, T, 2); for (let x = (y / 42 % 2) * 32; x < T; x += 64) R(g, 'rgba(50,40,28,.3)', x, y, 2, 42); } R(g, '#e8e0cc', 0, 0, T, 14); tools(g).ramp(0, 14, T, 95, '#3226198d', '#32261900'); });
  // Edificio 11: a grey concrete frame filled in with cream, one window to a bay
  const frame = g => { R(g, '#a7a69e', 0, 0, 20, T); R(g, '#a7a69e', 0, T - 26, T, 26); R(g, 'rgba(255,255,250,.35)', 0, 0, 3, T); R(g, 'rgba(40,30,20,.3)', 17, 0, 3, T); };
  add('un_frame', (g, r) => { wall(g, r, '#eee6d2'); glass(g, 92, 62, 92, 112, 2, '#e8e6de'); blind(g, 92, 62, 92, 36); sill(g, 82, 178, 112); frame(g); });
  add('un_frame_g', (g, r) => { wall(g, r, '#e4dcc6'); glass(g, 92, 80, 92, 100, 2, '#8d8f90'); frame(g); });
  // Edificio 15: the tall beige tower, narrow windows in pairs, and ribbons on its long sides
  add('un_slit', (g, r) => { wall(g, r, '#ece4d2'); for (const x of [62, 154]) { glass(g, x, 50, 40, 150, 1); R(g, '#b9b4a6', x, 100, 40, 5); } R(g, 'rgba(40,30,20,.2)', 0, T - 5, T, 5); });
  add('un_towr', (g, r) => { wall(g, r, '#ece4d2'); glass(g, 3, 96, 250, 84, 4, '#77736a'); R(g, '#ece4d2', 0, 93, 3, 90); sill(g, 0, 184, T); });
  // Edificio 12, Lettere: a ground floor of red-brown posts and dark glazing under a green band; plain beige above
  add('un_let_g', (g, r) => { R(g, '#10161e', 0, 0, T, T); glass(g, 22, 62, 212, 156, 4, '#7c4030'); R(g, '#a4503a', 0, 0, 18, T); R(g, '#a4503a', T - 18, 0, 18, T); R(g, '#6f8f66', 0, 0, T, 46); R(g, 'rgba(255,255,255,.3)', 0, 0, T, 4); R(g, 'rgba(20,20,10,.4)', 0, 46, T, 8); R(g, '#9a8f80', 0, T - 20, T, 20); });
  add('un_let', (g, r) => { wall(g, r, '#e9dfc8'); glass(g, 70, 76, 116, 104, 2, '#8a5a44'); sill(g, 62, 184, 132); });
  // Edificio 13: cream render, strips of small windows; its front has tall concrete fins before the glass
  add('un_eco', (g, r) => { wall(g, r, '#ece2c8'); glass(g, 26, 92, 204, 70, 4, '#8a857a'); sill(g, 20, 166, 216); });
  add('un_eco_fin', (g, r) => { wall(g, r, '#e4dac0'); glass(g, 6, 30, 244, 196, 3, '#77736a'); R(g, '#e4dac0', 0, T - 26, T, 18); R(g, '#d6d2c6', 96, 0, 52, T); R(g, 'rgba(255,255,250,.5)', 96, 0, 12, T); R(g, 'rgba(40,30,20,.38)', 148, 0, 26, T); });
  add('un_eco_g', (g, r) => { R(g, '#c9c0aa', 0, 0, T, T); for (let y = 0; y < T; y += 36) R(g, 'rgba(60,50,36,.25)', 0, y, T, 2); glass(g, 80, 70, 96, 70, 2); });
  // Edificio 14, Architettura: a white modern block with wide, deep windows
  add('un_arch', (g, r) => { wall(g, r, '#f2f1ec'); R(g, '#a6a49c', 18, 56, 220, 136); glass(g, 30, 68, 206, 118, 3, '#c8c8c4'); sill(g, 18, 192, 220); });
  add('un_arch_g', (g, r) => { wall(g, r, '#f2f1ec'); glass(g, 40, 40, 176, T - 66, 4, '#b0b0ac');
    const { frame, box } = tools(g);
    frame(84, 96, 88, 4, '#dbd8cc');
    box(113, 154, 4, 32, '#ccc7b6'); box(139, 154, 4, 32, '#ccc7b6');
    slabEdge(g, 23, 22, 210, 14, '#e4e1d7');
    R(g, '#8f8e88', 0, T - 18, T, 18); });
  // the glass block beside Architettura: a curtain wall with grey floor bands
  add('un_curt', g => {
    glass(g, 0, 0, T, T, 4, '#788992');
    tools(g).ramp(0, 0, T, 70, '#63717d', '#36414c');
    slabEdge(g, 0, T - 52, T, 52, '#c8ccce');
  });
  // Edifici 16 to 18: bare concrete walls, few openings
  const beton = (g, r) => { wall(g, r, '#d8d4c8'); for (let y = 0; y < T; y += 64) R(g, 'rgba(60,56,48,.18)', 0, y, T, 2); R(g, 'rgba(60,56,48,.2)', 0, 0, 2, T); for (let i = 0; i < 14; i++) R(g, 'rgba(70,64,52,.09)', r() * T, 0, 3 + r() * 8, 40 + r() * 180); };
  add('un_bet', beton);
  add('un_bet_s', (g, r) => { beton(g, r); for (let x = 26; x < T - 20; x += 36) glass(g, x, 108, 20, 30, 1, '#666459'); });
  add('un_bet_w', (g, r) => { beton(g, r); glass(g, 58, 30, 140, 190, 3, '#6e6c66'); R(g, '#8c8a82', 58, 122, 140, 8); });
  // Edificio 19, Polididattico: glazed floors on white round columns, blind terracotta volumes above (the terracotta is painted here, so the spec's colour stays pale and the columns white)
  add('un_pol_g', (g, r) => { R(g, '#10161e', 0, 0, T, T); glass(g, 6, 30, 244, 200, 4, '#3a3e44'); const gr = g.createLinearGradient(104, 0, 156, 0); gr.addColorStop(0, '#fbfaf4'); gr.addColorStop(1, '#bab6aa'); R(g, gr, 104, 0, 52, T); R(g, '#eeeae0', 0, 0, T, 22); });
  add('un_pol', g => {
    glass(g, 0, 0, T, T - 30, 6, '#494e56');
    R(g, '#4a5262', 0, 110, T, 4);
    slabEdge(g, 0, T - 30, T, 30, '#eeeae0');
  });
  add('un_pol_t', (g, r) => { wall(g, r, '#d09274'); for (let x = 0; x < T; x += 64) R(g, 'rgba(70,36,24,.25)', x, 0, 2, T); for (let y = 0; y < T; y += 64) R(g, 'rgba(70,36,24,.22)', 0, y, T, 2); });
  // Edificio 1, the students' residence: white floors of paired windows between orange brick ends
  add('un_res', (g, r) => { wall(g, r, '#efede6'); for (const x of [34, 150]) { glass(g, x, 66, 72, 112, 2); blind(g, x, 66, 72, x === 34 ? 60 : 23); } sill(g, 0, 188, T); R(g, '#d8d4ca', 0, 0, 12, T); });
  add('un_res_end', (g, r) => {
    wall(g, r, '#c9855a');
    for (let y = 0; y < T; y += 16) {
      R(g, '#64290e69', 0, y, T, 2); R(g, '#ffe9ce72', 0, y + 2, T, 1);
      for (let x = y % 32; x < T; x += 32) {
        R(g, '#5e301858', x, y, 2, 16);
        R(g, r() < .5 ? '#7435142d' : '#ffdcb230', x + 2, y + 3, 30, 13);
      }
    }
  });
  add('un_res_g', (g, r) => { wall(g, r, '#c8c2b4'); glass(g, 20, 70, 216, 120, 4); R(g, '#8f8b82', 0, T - 22, T, 22); });
  // Edificio 2: cream stone panels, a window with a white blind in every other one
  add('un_pan', (g, r) => { wall(g, r, '#eadfc6'); R(g, 'rgba(70,54,30,.3)', 0, 0, 3, T); R(g, '#f4f1e6', 0, T - 22, T, 16); R(g, 'rgba(40,30,20,.3)', 0, T - 6, T, 6); glass(g, 138, 46, 84, 140, 1, '#e8e6de'); blind(g, 138, 46, 84, 70); });
  add('un_pan_g', (g, r) => { wall(g, r, '#d8ccb0'); glass(g, 50, 70, 156, 110, 3); R(g, '#9a907c', 0, T - 22, T, 22); });
  // Edificio 4, Agraria: cream, long windows between flat pilasters
  add('un_agr', (g, r) => { wall(g, r, '#e8dec6'); glass(g, 30, 80, 196, 100, 4, '#9a968a'); sill(g, 24, 184, 208); R(g, '#f2ecda', 0, 0, 20, T); R(g, 'rgba(40,30,20,.28)', 20, 0, 4, T); R(g, '#f2ecda', 0, 0, T, 18); });
  add('un_agr_g', (g, r) => { wall(g, r, '#d6cab0'); glass(g, 44, 70, 168, 106, 3, '#8a8478'); R(g, '#f2ecda', 0, 0, 20, T); R(g, '#a09680', 0, T - 22, T, 22); });
  return out;
}

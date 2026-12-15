// Hand-drawn facades of the buildings the game knows best, drawn in code on the 256 px tile of the facade atlas, one tile per bay and floor, like the old-town tiles of
// src/buildings/buildings.js and in the same style (same render, same moulded surrounds, same shutters, so a drawn palace no longer stands out from its street).
// Each is drawn from a reference photo (Wikimedia Commons, study only: proportions and colours measured by eye, nothing sampled or traced), keeps what makes the building
// recognisable, and its windows are drawn dark glass, so they light up at night like every other window.
// assets/facades/specs.js names the layers of a wall: walls: { <edge>: { bays: n, bl: { ground: [layer per bay], nob: [...], up: [...], top: [...] } } } (src/buildings/buildings.js, `bl`).
// Tile units: x across the bay (a bay is 3 to 6 m, so a tile is stretched to it), y down the storey; the string course at the bottom is drawn by ofloor.
export function heroLayers(H) {
  const { T, obase, opatch, ofloor, owin, orust, ovouss, oskirt, archPath, oleaf, oshut, oshutOpen, oped, softNoise, wash, streak, SH } = H;
  const out = [];
  // a tile is drawn as the viewer reads the wall (left to right); the strips of the facade run the other way (right to left), so it is mirrored on the way into the atlas, lettering included
  const add = (name, fn) => out.push([name, (g, r) => { const c = document.createElement('canvas'); c.width = c.height = T; fn(c.getContext('2d'), r); g.save(); g.translate(T, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); g.restore(); c.width = c.height = 0; }]);   // (on iOS a canvas nobody holds still counts until the collector finds it)
  const dk = 'rgba(50,38,24,.34)', lt = 'rgba(255,252,238,.5)';
  const pier = (g, x, w, cap = true) => {   // a pilaster at the edge of the bay (the neighbour tile draws the other half): lit left edge, shaded right edge, a capital with two volutes
    g.fillStyle = 'rgba(255,250,236,.20)'; g.fillRect(x, 0, w, T); g.fillStyle = lt; g.fillRect(x, 0, 2, T); g.fillStyle = dk; g.fillRect(x + w - 3, 0, 3, T);
    if (cap) { g.fillStyle = 'rgba(255,250,236,.45)'; g.fillRect(x - 3, 8, w + 6, 12); g.fillStyle = dk; g.fillRect(x - 3, 20, w + 6, 3); g.strokeStyle = 'rgba(50,38,24,.5)'; g.lineWidth = 2; for (const cx of [x + 4, x + w - 4]) { g.beginPath(); g.arc(cx, 14, 4, 0, 7); g.stroke(); } }
  };
  const rail = (g, x0, x1, y, h, col = '#26262c') => {   // an iron rail: bars and two rails over a slab on two brackets
    g.fillStyle = '#ddd4bf'; g.fillRect(x0 - 4, y, x1 - x0 + 8, 8); g.fillStyle = 'rgba(255,255,250,.5)'; g.fillRect(x0 - 4, y, x1 - x0 + 8, 1.6); g.fillStyle = 'rgba(30,20,10,.4)'; g.fillRect(x0 - 4, y + 8, x1 - x0 + 8, 4);
    g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y - h); g.lineTo(x1, y - h); g.moveTo(x0, y - 2); g.lineTo(x1, y - 2); for (let x = x0 + 3; x < x1; x += 7) { g.moveTo(x, y - h); g.lineTo(x, y - 2); } g.stroke();
    for (const bx of [x0 + 6, x1 - 16]) { g.fillStyle = '#d4cab4'; g.beginPath(); g.moveTo(bx, y + 12); g.lineTo(bx + 10, y + 12); g.lineTo(bx + 6, y + 26); g.lineTo(bx + 2, y + 20); g.closePath(); g.fill(); }
  };
  const shield = (g, cx, cy, s) => {   // a coat of arms in stone: a shield with a crown and two scrolls
    g.fillStyle = '#e6dfcc'; g.strokeStyle = 'rgba(50,38,24,.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx - s, cy - s * .7); g.lineTo(cx + s, cy - s * .7); g.lineTo(cx + s, cy + s * .2); g.quadraticCurveTo(cx + s, cy + s * 1.1, cx, cy + s * 1.3); g.quadraticCurveTo(cx - s, cy + s * 1.1, cx - s, cy + s * .2); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = 'rgba(60,46,30,.25)'; g.fillRect(cx - s * .8, cy - s * .5, s * 1.6, s * .6); g.fillStyle = '#e6dfcc'; g.fillRect(cx - s * .6, cy - s * 1.15, s * 1.2, s * .35); g.stroke(); for (const sg of [-1, 1]) { g.beginPath(); g.arc(cx + sg * (s + 6), cy + s * .2, 7, 0, 7); g.stroke(); }
  };
  const col = (g, x, w, y0, y1) => {   // a round column: a lit and a shaded side, a capital and a base
    const gr = g.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, '#f3eddc'); gr.addColorStop(.35, '#e9e2cf'); gr.addColorStop(1, '#a89f8a'); g.fillStyle = gr; g.fillRect(x, y0, w, y1 - y0);
    g.fillStyle = '#e6dfcb'; g.fillRect(x - 4, y0, w + 8, 10); g.fillStyle = dk; g.fillRect(x - 4, y0 + 10, w + 8, 3); g.fillStyle = '#d8d0bb'; g.fillRect(x - 4, y1 - 10, w + 8, 10); g.fillStyle = 'rgba(50,38,24,.3)'; g.fillRect(x - 4, y1 - 2, w + 8, 2);
  };

  // Paint the depth of the entrance into the existing bay. The reflected
  // skyline sits above street level and the soffit darkens the top pane.
  function panes(g, x, y, w, h, warm = false) {
    const glass = g.createLinearGradient(0, y, 0, y + h);
    const tones = warm ? ['#231a19', '#c49251', '#ecd498', '#895536', '#342521'] : ['#151d27', '#425d6d', '#78909a', '#453d38', '#1c2128'];
    [0, .3, .53, .56, 1].forEach((stop, i) => glass.addColorStop(stop, tones[i]));
    g.fillStyle = glass; g.fillRect(x, y, w, h);
    g.fillStyle = '#120e134d';
    for (const [u, v, dx] of [[0, .4, .27], [.25, .46, .24], [.66, .45, .34], [.78, .37, .12]])
      g.fillRect(x + u * w, y + v * h, dx * w, (.94 - v) * h);
    g.fillStyle = '#ffe5aa4f'; g.beginPath(); g.moveTo(x, y + .7 * h); g.lineTo(x + w * .42, y);
    g.lineTo(x + w * .56, y); g.lineTo(x, y + .92 * h); g.fill();
  }
  function fan(g, x, y, r, frame, divisions) {
    // Fill the arch directly. Canvas clip() moves this entire atlas layer
    // back onto the main thread on browsers with different worker rasterisers.
    g.save();
    const glass = g.createLinearGradient(0, y - r, 0, y);
    glass.addColorStop(0, '#14212b'); glass.addColorStop(.8, '#526c78'); glass.addColorStop(1, '#344953');
    g.fillStyle = glass; archPath(g, x, y, r, y); g.fill();
    g.strokeStyle = frame; g.lineWidth = 3; g.beginPath();
    for (let i = 1; i < divisions; i++) {
      const a = Math.PI * i / divisions;
      g.moveTo(x, y); g.lineTo(x + r * Math.cos(a), y - r * Math.sin(a));
    }
    g.moveTo(x - .32 * r, y); g.arc(x, y, .32 * r, Math.PI, Math.PI * 2); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.arc(x, y, r - 3, Math.PI, Math.PI * 2); g.stroke();
    g.restore();
    g.fillStyle = frame; g.fillRect(x - r, y - 2, r * 2, 5);
    g.fillStyle = '#e4cd9496'; g.fillRect(x - r, y + 1, r * 2, 1);
  }
  // Receding vault and two open, coffered timber leaves. Keep the centre
  // brightly lit by the courtyard, even under the shaded cornice.
  function passage(g, r, spring, radius, foot, garden = false) {
    const w = Math.round(radius * .42), y = spring + 34;
    const wash = g.createLinearGradient(0, spring, 0, foot);
    wash.addColorStop(0, '#201a16'); wash.addColorStop(.7, '#8a6643'); wash.addColorStop(1, '#c8af85');
    g.fillStyle = wash; g.fillRect(128 - radius, spring, radius * 2, foot - spring);
    g.fillStyle = '#d4e4da'; archPath(g, 128, y, w, foot - 22); g.fill();
    if (garden) {
      g.fillStyle = '#aeaa85'; g.fillRect(128 - w, y + 20, w * 2, 43);
      g.fillStyle = '#7e875a'; g.fillRect(128 - w, y + 32, w * 2, 30);
      for (const x of [113, 120, 145]) {
        g.fillStyle = '#67523b'; g.fillRect(x - 2, y - 4, 4, 65);
        g.fillStyle = '#4a6039'; g.beginPath(); g.ellipse(x, y + 5, 8, 20, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#80954e'; g.beginPath(); g.arc(x - 1, y - 7, 6, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = '#3e5833'; g.fillRect(104, y + 43, 47, 14);
    } else {
      g.fillStyle = '#e0bf8a'; g.fillRect(128 - w + 2, y - 6, w * 2 - 4, 66);
      g.fillStyle = '#8e6941'; g.fillRect(128 - w + 2, y - 10, w * 2 - 4, 5);
      for (const x of [97, 121, 145]) {
        g.fillStyle = '#564830'; g.fillRect(x, y, 13, 16);
        g.fillStyle = '#fff3ce'; g.fillRect(x - 2, y + 16, 17, 2);
        g.fillStyle = '#463826'; archPath(g, x + 7, y + 34, 9, y + 60); g.fill();
      }
      g.fillStyle = '#ac8a59'; g.fillRect(128 - w, y + 20, w * 2, 3);
    }
    g.fillStyle = '#ede1bd'; g.fillRect(128 - w, y + 60, w * 2, 15);
    for (const dy of [19, 12, 3]) {
      g.fillStyle = '#73533782'; g.fillRect(128 - w * 1.3, foot - dy, w * 2.6, 1.75);
    }
    for (const side of [-1, 1]) {
      const x = 128 + radius * side;
      g.fillStyle = '#1f160f6b'; g.beginPath(); g.moveTo(x, foot); g.lineTo(128 + side * w, foot - 22);
      g.lineTo(128 + side * w, y); g.lineTo(x, spring); g.fill();
      oleaf(g, r, side < 0 ? x : x - 23, spring + 3, 23, foot - spring - 3, '#523321');
      g.fillStyle = '#ca9f56'; g.fillRect(side < 0 ? x + 17 : x - 20, foot - 56, 3, 12);
    }
    fan(g, 128, spring, radius, '#3f3027', 10);
  }
  function transom(g, x, y, w, h, posts, trim) {
    g.fillStyle = trim;
    for (let i = 0; i <= posts; i++) g.fillRect(x + i * (w - 4) / posts, y, 4, h);
    g.fillRect(x, y + h * .32, w, 4); g.fillRect(x, y + h - 8, w, 8);
    g.fillStyle = '#f3d7a575'; g.fillRect(x, y + h * .32, w, 1);
  }

  // ============================== Palazzo Belmonte Riso (Corso Vittorio Emanuele): golden stone, a rusticated arcade of five arches, a central portal between two columns, tall pedimented windows over a continuous balcony, smaller windows with iron balconies under a deep cornice
  add('hr_riso_ga', (g, r) => {   // a glazed arch of the arcade
    obase(g); orust(g, r, 0, 0, T, T, '#e6dbbd'); g.fillStyle = 'rgba(40,30,20,.3)'; g.fillRect(0, T - 24, T, 24);
    g.fillStyle = '#d8cba6'; archPath(g, 128, 112, 86, T - 24); g.fill(); ovouss(g, 128, 112, 72, 86);
    panes(g, 56, 114, 144, 118); transom(g, 56, 114, 144, 118, 3, '#514437');
    fan(g, 128, 114, 72, '#564a3c', 6);
    streak(g, 40, 130, 70, 10, .12);
  });
  add('hr_riso_gp', (g, r) => {   // the central portal: a wide arch with a fan light, a dark passage, two slender columns in front
    obase(g); orust(g, r, 0, 0, T, T, '#e6dbbd'); g.fillStyle = 'rgba(40,30,20,.3)'; g.fillRect(0, T - 24, T, 24);
    g.fillStyle = '#d8cba6'; archPath(g, 128, 104, 98, T - 24); g.fill(); ovouss(g, 128, 104, 84, 98);
    g.fillStyle = '#17130f'; archPath(g, 128, 106, 84, T - 24); g.fill();
    passage(g, r, 106, 84, T - 24);
    col(g, 34, 20, 70, T - 24); col(g, 202, 20, 70, T - 24);
  });
  const risoN = (name, ped, arms) => add(name, (g, r) => {
    ofloor(g, r); pier(g, 0, 16); pier(g, T - 16, 16);
    owin(g, r, 92, 60, 72, 150, { st: 'closed', sh: 'b', ped, fr: 10, sill: 0 });
    g.fillStyle = 'rgba(70,58,44,.12)'; g.fillRect(24, 214, T - 48, 20);
    if (arms) { shield(g, 128, 24, 12); }
    g.strokeStyle = '#26262c'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 226); g.lineTo(T, 226); g.moveTo(0, 214); g.lineTo(T, 214); for (let x = 3; x < T; x += 7) { g.moveTo(x, 214); g.lineTo(x, 226); } g.stroke();   // the balustrade of the continuous balcony
  });
  risoN('hr_riso_nt', 'tri', false); risoN('hr_riso_ns', 'seg', false); risoN('hr_riso_na', 'tri', true);
  add('hr_riso_t', (g, r) => {   // the top floor: a smaller window with an iron balcony on two brackets, the volute capitals of the piers
    ofloor(g, r, false); const gr = g.createLinearGradient(0, 0, 0, 40); gr.addColorStop(0, 'rgba(40,30,20,.32)'); gr.addColorStop(1, 'rgba(40,30,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, T, 40);
    pier(g, 0, 16); pier(g, T - 16, 16);
    owin(g, r, 102, 54, 52, 92, { st: 'closed', sh: 'b', fr: 8, hood: 1 }); rail(g, 78, 178, 172, 26);
  });

  // ============================== Palazzo Valguarnera-Gangi (Piazza Croce dei Vespri): cream plaster, terracotta pilasters and window frames, pedimented windows over iron balconies, a central portal with coat of arms and columns, a terracotta frieze with white swags
  const TC = '#bd6a48', TCD = '#8e4a32';
  const gFrame = (g, x, y, w, h) => { g.fillStyle = TC; g.fillRect(x - 10, y - 10, w + 20, h + 14); g.fillStyle = 'rgba(255,230,200,.3)'; g.fillRect(x - 10, y - 10, 2.5, h + 14); g.fillStyle = 'rgba(40,20,10,.3)'; g.fillRect(x + w + 7.5, y - 10, 2.5, h + 14); };
  const gBase = (g, r, plinth = true) => { obase(g); g.fillStyle = 'rgba(255,244,214,.35)'; g.fillRect(0, 0, T, T); if (plinth) { g.fillStyle = 'rgba(90,86,80,.55)'; g.fillRect(0, T - 22, T, 22); g.fillStyle = 'rgba(255,255,250,.3)'; g.fillRect(0, T - 22, T, 2); } };
  const gPier = (g) => { for (const x of [0, T - 14]) { g.fillStyle = TC; g.fillRect(x, 0, 14, T); g.fillStyle = 'rgba(255,230,200,.3)'; g.fillRect(x, 0, 2, T); g.fillStyle = 'rgba(40,20,10,.3)'; g.fillRect(x + 11, 0, 3, T); } };
  add('hr_gangi_gs', (g, r) => {
    gBase(g, r); opatch(g, r, 1, [0, .3]);
    g.fillStyle = TC; g.fillRect(40, 60, 176, 150); g.fillStyle = '#16100c'; g.fillRect(52, 72, 152, 138);
    g.fillStyle = '#862134'; g.fillRect(50, 28, 156, 24);
    g.strokeStyle = '#d6b16c'; g.lineWidth = 1.5; g.strokeRect(54, 31, 148, 18);
    g.fillStyle = '#efd7a2'; g.beginPath(); g.arc(128, 40, 6, 0, 2 * Math.PI); g.fill();
    for (const x of [66, 144]) g.fillRect(x, 39, 46, 2);
    panes(g, 58, 77, 140, 130, true);
    for (const x of [67, 161]) {
      g.fillStyle = '#6d3027'; g.fillRect(x, 128, 27, 39);
      g.fillStyle = '#fff1c2'; g.fillRect(x + 4, 133, 19, 25);
      g.fillStyle = '#613c32'; g.fillRect(x + 7, 138, 13, 12);
    }
    transom(g, 58, 77, 140, 130, 3, '#372920'); gPier(g);
  });
  add('hr_gangi_gw', (g, r) => {
    gBase(g, r); opatch(g, r, 1, [0, .3]); gFrame(g, 92, 76, 72, 96);
    panes(g, 92, 76, 72, 96); transom(g, 92, 76, 72, 96, 2, '#51372d');
    g.fillStyle = '#242329';
    for (let x = 100; x < 164; x += 12) g.fillRect(x, 76, 3, 96);
    for (const y of [92, 150]) g.fillRect(92, y, 72, 3);
    g.fillStyle = '#ddd4bf'; g.fillRect(70, 190, 116, 22);
    g.fillStyle = '#786858'; g.fillRect(78, 196, 100, 10);
    for (let x = 79; x < 176; x += 7) g.fillRect(x, 194, 3, 14);
    gPier(g);
  });
  add('hr_gangi_gp', (g, r) => {   // the portal: a round-arched door in a stone frame with two columns and a broken pediment
    gBase(g, r); g.fillStyle = '#d8cfb6'; g.fillRect(40, 20, 176, T); g.fillStyle = 'rgba(255,255,250,.3)'; g.fillRect(40, 20, 2, T);
    col(g, 46, 18, 56, T - 22); col(g, 192, 18, 56, T - 22);
    g.fillStyle = '#d0c6ac'; archPath(g, 128, 118, 56, T - 22); g.fill(); g.fillStyle = '#14110e'; archPath(g, 128, 120, 46, T - 22); g.fill(); oleaf(g, r, 84, 120, 44, T - 142, '#3a2b22'); oleaf(g, r, 130, 120, 44, T - 142, '#3a2b22');
    // Limestone joints and a radial fanlight in the recessed arch.
    for (const [radius, width, color] of [[57, 4, dk], [54, 3, lt], [47, 3, '#796752'], [38, 2, '#9d8969'], [17, 3, '#9d8969']]) {
      g.strokeStyle = color; g.lineWidth = width;
      g.beginPath(); g.arc(128, 120, radius, Math.PI, 2 * Math.PI); g.stroke();
    }
    for (let i = 1; i < 12; i++) {
      const t = i * Math.PI / 12;
      for (const [lo, hi, color] of [[17, 45, '#998568'], [48, 55, dk]]) {
        g.strokeStyle = color; g.lineWidth = 1.7; g.beginPath();
        g.moveTo(128 + lo * Math.cos(t), 120 - lo * Math.sin(t));
        g.lineTo(128 + hi * Math.cos(t), 120 - hi * Math.sin(t)); g.stroke();
      }
    }
    for (const x of [116, 140]) {
      g.strokeStyle = '#c69b57'; g.lineWidth = 2.5;
      g.beginPath(); g.arc(x, 175, 5, 0, Math.PI * 2); g.stroke();
    }
    g.fillStyle = dk; g.fillRect(38, 46, 182, 10);
    g.fillStyle = '#c8bda2'; g.fillRect(36, 40, 184, 10);
    g.fillStyle = lt; g.fillRect(36, 40, 184, 3); shield(g, 128, 32, 17);
  });
  add('hr_gangi_gd', (g, r) => { gBase(g, r); opatch(g, r, 1, [0, .3]); gFrame(g, 100, 70, 56, 130); oleaf(g, r, 100, 70, 56, 130, '#3a2b22'); gPier(g); });
  const gN = (name, ped, mid) => add(name, (g, r) => {   // the piano nobile: terracotta pilasters, a pedimented window in a terracotta frame over an iron balcony (the middle bay: the arms and a small window over the portal)
    gBase(g, r, false); gPier(g);
    if (mid) {
      gFrame(g, 110, 100, 36, 50); panes(g, 110, 100, 36, 50); transom(g, 110, 100, 36, 50, 2, '#4b3026');
      g.fillStyle = TC; g.fillRect(89, 84, 78, 8); g.fillRect(94, 157, 68, 5);
      g.fillStyle = dk; g.fillRect(90, 92, 76, 4); g.fillRect(98, 162, 60, 4);
      shield(g, 128, 56, 14); return;
    }
    // Stepped terracotta moulding, alternating segmental and triangular crowns.
    gFrame(g, 92, 78, 72, 130);
    for (const [y, color] of [[76, dk], [71, TCD], [66, '#e0a077'], [63, TCD], [60, TC], [56, '#e9ab82']]) {
      g.beginPath(); g.moveTo(56, y);
      if (ped === 'seg') g.quadraticCurveTo(128, y - 48, 200, y);
      else { g.lineTo(128, y - 36); g.lineTo(200, y); }
      g.strokeStyle = color; g.lineWidth = 5; g.stroke();
      if (y === 60) { g.fillStyle = TC; g.fill(); }
    }
    g.fillStyle = TCD; g.fillRect(55, 65, 146, 8);
    g.fillStyle = '#ecaf87'; g.fillRect(55, 65, 146, 3);
    g.fillStyle = '#16120f'; g.fillRect(90, 76, 76, 132);
    for (const x of [93, 129]) oshut(g, x, 79, 34, 129, SH.o);
    g.fillStyle = dk; g.fillRect(92, 77, 72, 8);
    // The railing and brackets are geometry. Keep the threshold in the distant facade.
    g.fillStyle = '#d2bea1'; g.fillRect(65, 208, 126, 7);
    g.fillStyle = dk; g.fillRect(65, 215, 126, 4);
  });
  gN('hr_gangi_ns', 'seg', false); gN('hr_gangi_nt', 'tri', false); gN('hr_gangi_nm', 'tri', true);
  add('hr_gangi_u', (g, r) => {   // the top storey: plain cream wall between the pilasters under a terracotta frieze with white swags
    gBase(g, r, false); gPier(g); const sh = g.createLinearGradient(0, 0, 0, 90); sh.addColorStop(0, 'rgba(40,30,20,.20)'); sh.addColorStop(1, 'rgba(40,30,20,0)'); g.fillStyle = sh; g.fillRect(0, 0, T, 90);
    g.fillStyle = 'rgba(70,58,44,.14)'; g.fillRect(40, 0, 176, 70);
    g.fillStyle = TC; g.fillRect(0, 150, T, 76); g.fillStyle = 'rgba(255,230,200,.35)'; g.fillRect(0, 150, T, 3); g.fillStyle = 'rgba(40,20,10,.38)'; g.fillRect(0, 226, T, 5);
    g.fillStyle = '#f3ead2'; for (let x = 6; x < T; x += 62) { g.beginPath(); g.moveTo(x, 164); g.quadraticCurveTo(x + 31, 210, x + 62, 164); g.lineTo(x + 62, 174); g.quadraticCurveTo(x + 31, 222, x, 174); g.closePath(); g.fill(); }
    for (let x = 6; x < T; x += 62) {
      g.strokeStyle = '#7c433a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 175); g.quadraticCurveTo(x + 31, 224, x + 62, 175); g.stroke();
      g.fillStyle = '#f5e3c0'; g.beginPath(); g.arc(x, 167, 6, 0, 2 * Math.PI); g.fill();
      g.fillStyle = '#965340'; g.fillRect(x - 2, 165, 4, 4);
    }
  });

  // ============================== Grand Hotel Piazza Borsa (ex Cassa Centrale di Risparmio): rusticated ground floor with big round-arched windows behind iron grilles, a piano nobile of pedimented windows between pilasters over a balustrade,
  // a frieze with the bank's name in capitals, a heavy cornice with a balustrade. The name is one string drawn across six tiles, so it reads as a continuous band.
  add('hr_borsa_g', (g, r) => {
    obase(g); orust(g, r, 0, 0, T, T, '#e4dac0', 44, 64); g.fillStyle = 'rgba(40,30,20,.34)'; g.fillRect(0, T - 20, T, 20);
    g.fillStyle = '#d8cca8'; archPath(g, 128, 104, 78, T - 20); g.fill(); ovouss(g, 128, 104, 64, 78);
    panes(g, 64, 106, 128, 130); fan(g, 128, 106, 64, '#2e2925', 10);
    transom(g, 64, 106, 128, 130, 2, '#44372c');
    g.fillStyle = '#272729'; for (const y of [139, 202]) g.fillRect(64, y, 128, 4);
    g.strokeStyle = '#1a1a1e'; g.lineWidth = 3.5; for (let x = 80; x < 180; x += 13) { g.beginPath(); g.moveTo(x, 108 + Math.max(0, 60 - Math.sqrt(Math.max(0, 64 * 64 - (x - 128) * (x - 128))))); g.lineTo(x, T - 20); g.stroke(); } g.beginPath(); g.moveTo(64, 160); g.lineTo(192, 160); g.stroke();
  });
  add('hr_borsa_n', (g, r) => {
    ofloor(g, r); pier(g, 0, 14); pier(g, T - 14, 14);
    owin(g, r, 98, 70, 60, 118, { st: 'closed', sh: 'b', ped: 'tri', fr: 9 });
    g.fillStyle = '#e8e1ce'; g.fillRect(14, 206, T - 28, 22); g.strokeStyle = 'rgba(50,38,24,.4)'; g.lineWidth = 1.5; for (let x = 20; x < T - 20; x += 12) { g.beginPath(); g.moveTo(x, 208); g.lineTo(x, 226); g.stroke(); }   // a stone balustrade under the windows
    g.fillStyle = 'rgba(255,255,250,.5)'; g.fillRect(14, 206, T - 28, 2); g.fillStyle = dk; g.fillRect(14, 226, T - 28, 3);
  });
  add('hr_borsa_s', (g, r) => {   // the row of small windows under the frieze: square windows in plain frames between the pilasters
    ofloor(g, r); pier(g, 0, 14); pier(g, T - 14, 14); owin(g, r, 100, 78, 56, 74, { st: 'closed', sh: 'b', fr: 7 });
  });
  const text = 'CASSA CENTRALE DI RISPARMIO VITTORIO EMANUELE';
  for (let i = 0; i < 8; i++) add('hr_borsa_t' + i, (g, r) => {   // the frieze with the name in capitals (one string over the eight tiles, 1 px of it per metre fits the real inscription), and the cornice with its balustrade
    ofloor(g, r, false); const gr = g.createLinearGradient(0, 0, 0, 40); gr.addColorStop(0, 'rgba(40,30,20,.3)'); gr.addColorStop(1, 'rgba(40,30,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, T, 40);
    g.fillStyle = '#e8e1ce'; g.fillRect(0, 46, T, 74); g.fillStyle = 'rgba(255,255,250,.5)'; g.fillRect(0, 46, T, 2); g.fillStyle = dk; g.fillRect(0, 118, T, 4);
    if (i >= 1 && i <= 6) { g.font = '600 34px "Times New Roman", Georgia, serif'; const w = g.measureText(text).width, k = (6 * T - 36) / w; g.save(); g.beginPath(); g.rect(0, 50, T, 66); g.clip(); g.translate(-(i - 1) * T + 18, 0); g.scale(k, 1); g.fillStyle = 'rgba(46,38,28,.8)'; g.textBaseline = 'middle'; g.fillText(text, 0, 84); g.restore(); }
    g.fillStyle = '#d9d0b8'; g.fillRect(0, 134, T, 18); g.fillStyle = dk; g.fillRect(0, 150, T, 4); g.fillStyle = 'rgba(255,255,250,.5)'; g.fillRect(0, 134, T, 2);
    g.fillStyle = '#e4dcc6'; g.fillRect(0, 168, T, 60); for (let x = 5; x < T; x += 13) { g.fillStyle = 'rgba(255,255,250,.55)'; g.fillRect(x, 174, 5, 48); g.fillStyle = dk; g.fillRect(x + 5, 174, 2, 48); } g.fillStyle = '#d4ccb4'; g.fillRect(0, 164, T, 8); g.fillRect(0, 222, T, 8);   // the balustrade
  });

  // ============================== Teatro Biondo (Via Roma): grey-beige stone, a rusticated ground floor of arches (the middle one a deep entrance between two columns, the others closed by iron gates), a piano nobile of tall round-arched windows
  // between pilasters, each with an iron balcony in front of it (geometry, assets/facades/specs.js `bal`), a string course and a cornice. Drawn from the Commons photo named in specs.js and from knowledge; no street photograph of it exists in the Mapillary set.
  const bRust = (g, r) => { obase(g); orust(g, r, 0, 0, T, T, '#dcd2bb', 44, 64); g.fillStyle = 'rgba(40,30,20,.34)'; g.fillRect(0, T - 20, T, 20); };
  const bArchRing = (g, cx, y0, hw, base) => {   // a moulded arch that stands out of the rustication: a shadow on the wall to the right, a lit ring with voussoirs, the thickness of the wall (lit on the left, dark on the right and at the top)
    g.fillStyle = 'rgba(30,20,10,.24)'; archPath(g, cx + 7, y0 + 3, hw + 3, base); g.fill();
    g.fillStyle = '#d6cbae'; archPath(g, cx, y0, hw, base); g.fill(); ovouss(g, cx, y0, hw - 14, hw);
    g.fillStyle = '#a79a80'; archPath(g, cx, y0, hw - 14, base); g.fill();
    g.fillStyle = 'rgba(20,14,8,.4)'; g.save(); archPath(g, cx, y0, hw - 14, base); g.clip(); g.fillRect(cx - hw + 14 + 8, 0, hw * 2, T); g.restore();
  };
  const bGate = (g, cx, y0, hw, base) => {   // an iron gate in an arch: bars, three rails, a fan of spokes in the head, a scroll in the middle, over the dark of the hall behind (which the night shader lights like glass)
    g.save(); archPath(g, cx, y0, hw, base); g.clip();
    panes(g, cx - hw, y0 - hw, hw * 2, base - y0 + hw);
    for (const x of [cx - hw, cx + hw - 22]) {
      g.fillStyle = '#6d1728'; g.fillRect(x, y0, 22, base - y0);
      g.fillStyle = '#bd4746'; g.fillRect(x + 7, y0, 4, base - y0);
    }
    g.strokeStyle = '#1c1c21'; g.lineWidth = 2.4; g.beginPath();
    for (let x = cx - hw + 7; x < cx + hw - 3; x += 10) { g.moveTo(x, y0 - hw); g.lineTo(x, base); }
    g.moveTo(cx - hw, y0); g.lineTo(cx + hw, y0); g.moveTo(cx - hw, base - 34); g.lineTo(cx + hw, base - 34); g.moveTo(cx - hw, base - 6); g.lineTo(cx + hw, base - 6); g.stroke();
    g.lineWidth = 1.6; g.beginPath(); for (let a = 0; a <= 8; a++) { const t = Math.PI + a / 8 * Math.PI; g.moveTo(cx, y0); g.lineTo(cx + Math.cos(t) * hw, y0 + Math.sin(t) * hw); } g.stroke();
    g.beginPath(); g.arc(cx, y0 + 40, 14, 0, 7); g.stroke(); g.beginPath(); g.arc(cx - 20, y0 + 40, 9, 0, 7); g.arc(cx + 20, y0 + 40, 9, 0, 7); g.stroke();
    g.restore();
  };
  add('hr_biondo_g', (g, r) => { bRust(g, r); bArchRing(g, 128, 114, 78, T - 20); bGate(g, 134, 116, 56, T - 20); g.fillStyle = '#d8d4c6'; g.fillRect(60, T - 24, 136, 4); });
  add('hr_biondo_gc', (g, r) => {   // the entrance: a wide arch, two columns on plinths carrying an entablature, the gates open on a lit hall, steps
    bRust(g, r); bArchRing(g, 128, 108, 108, T - 20);
    g.fillStyle = '#2a2018'; archPath(g, 136, 110, 82, T - 20); g.fill();
    panes(g, 70, 112, 132, 124, true);
    fan(g, 136, 110, 81, '#46352e', 8);
    g.fillStyle = '#7e1a29'; g.fillRect(108, 146, 56, 76);
    g.fillStyle = '#25141a'; g.fillRect(119, 146, 34, 76);
    g.fillStyle = '#a72e36'; g.beginPath(); g.moveTo(119, 198); g.lineTo(153, 198); g.lineTo(182, 236); g.lineTo(90, 236); g.fill();
    g.fillStyle = '#ffedbd'; for (let x = 107; x < 179; x += 15) { g.beginPath(); g.arc(x, 130, 4, 0, 2 * Math.PI); g.fill(); }
    g.fillStyle = '#6a4e2c'; g.fillRect(70, 112, 6, T - 20 - 112); g.fillRect(199, 112, 6, T - 20 - 112); g.fillRect(133, 112, 5, T - 20 - 112); g.fillRect(70, 156, 132, 4);   // the doors, from the hall side
    g.strokeStyle = '#1c1c21'; g.lineWidth = 2.2; g.beginPath(); for (const x0 of [74, 203]) for (let k = 0; k < 3; k++) { g.moveTo(x0 + k * (x0 < 100 ? 8 : -8), 112); g.lineTo(x0 + k * (x0 < 100 ? 8 : -8), T - 20); } g.stroke();   // the two gate leaves swung back
    col(g, 48, 26, 74, T - 20); col(g, 182, 26, 74, T - 20);
    g.fillStyle = '#d8cfb8'; g.fillRect(24, 58, 208, 18); g.fillStyle = lt; g.fillRect(24, 58, 208, 2); g.fillStyle = dk; g.fillRect(24, 76, 208, 5); for (let x = 28; x < 230; x += 9) g.fillRect(x, 70, 4, 5);   // the entablature, with dentils
    g.fillStyle = '#cfc6ac'; g.fillRect(16, T - 14, 224, 6); g.fillRect(8, T - 8, 240, 8); g.fillStyle = 'rgba(255,255,250,.35)'; g.fillRect(16, T - 14, 224, 1.6); g.fillRect(8, T - 8, 240, 1.6);   // two steps
  });
  add('hr_biondo_n', (g, r) => {
    ofloor(g, r); pier(g, 0, 14); pier(g, T - 14, 14);
    g.fillStyle = 'rgba(30,20,10,.24)'; archPath(g, 135, 102, 50, 252); g.fill();                                           // the surround stands out of the wall
    g.fillStyle = '#d8ceb4'; archPath(g, 128, 98, 48, 250); g.fill(); g.strokeStyle = 'rgba(50,38,24,.45)'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#a89c82'; archPath(g, 128, 100, 40, 250); g.fill();                                                       // the reveal
    const gr = g.createLinearGradient(0, 56, 0, 248); gr.addColorStop(0, '#34414f'); gr.addColorStop(1, '#10161e'); g.fillStyle = gr; archPath(g, 132, 102, 36, 250); g.fill();   // the glass, set back: the reveal shows on the left
    g.strokeStyle = '#e4ddcc'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(132, 66); g.lineTo(132, 250); g.moveTo(96, 150); g.lineTo(168, 150); g.moveTo(96, 176); g.lineTo(168, 176); for (let a = 1; a < 5; a++) { const t = Math.PI + a / 5 * Math.PI; g.moveTo(132, 102); g.lineTo(132 + Math.cos(t) * 36, 102 + Math.sin(t) * 36); } g.stroke();   // the glazing bars and the fanlight
    g.fillStyle = 'rgba(255,255,250,.35)'; g.fillRect(88, 102, 2, 146); ovouss(g, 128, 100, 40, 50);
    g.fillStyle = '#e4dcc8'; g.fillRect(74, 96, 10, 8); g.fillRect(172, 96, 10, 8); g.fillStyle = dk; g.fillRect(74, 104, 10, 3); g.fillRect(172, 104, 10, 3);   // the imposts
  });

  add('hr_biondo_u', (g, r) => {   // the attic under the cornice: pilasters, a plain band, small square windows in plain frames, dentils
    ofloor(g, r, false); const gr = g.createLinearGradient(0, 0, 0, 50); gr.addColorStop(0, 'rgba(40,30,20,.3)'); gr.addColorStop(1, 'rgba(40,30,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, T, 50);
    pier(g, 0, 14, false); pier(g, T - 14, 14, false); owin(g, r, 104, 70, 48, 62, { st: 'closed', sh: 'b', fr: 6 });
    g.fillStyle = '#e4dcc6'; g.fillRect(0, 196, T, 22); g.fillStyle = lt; g.fillRect(0, 196, T, 2); g.fillStyle = dk; for (let x = 0; x < T; x += 10) g.fillRect(x, 218, 5, 8);
  });

  // ============================== Grand Hotel et des Palmes (Via Mariano Stabile): a cream-yellow front of five storeys. The wings (five bays each side) have a tall window with a moulded surround and a hood on two consoles
  // in every bay, and an iron balcony in front of it on the first three floors (the balconies are geometry, assets/facades/specs.js `bal`, so they stand out of the wall and throw a shadow). The centre block (six bays) has
  // pilasters, windows with pediments and one long balcony over the entrance; the entrance is a wide doorway between two columns under a glazed canopy (`canopy`, geometry), drawn across two bays.
  // From knowledge of the building and of the Palermo palaces of its time, plus Mapillary frames of the street's neighbouring fronts (2021; looked at, nothing copied): the proportions of the entrance and the canopy are an estimate.
  const CR = 'rgba(244,226,160,.34)';
  const pBase = (g, r) => { ofloor(g, r, true); g.fillStyle = CR; g.fillRect(0, 0, T, T); };
  const pHood = (g, x0, x1, y) => {   // a window hood: a moulded cornice with dentils on two scrolled consoles
    g.fillStyle = 'rgba(30,20,10,.28)'; g.fillRect(x0 - 8, y + 2, x1 - x0 + 16, 24);
    for (const cx of [x0 - 2, x1 - 10]) { g.fillStyle = '#ecdfb8'; g.beginPath(); g.moveTo(cx, y); g.lineTo(cx + 12, y); g.lineTo(cx + 10, y + 12); g.quadraticCurveTo(cx + 10, y + 24, cx + 4, y + 26); g.lineTo(cx + 1, y + 20); g.closePath(); g.fill(); g.strokeStyle = 'rgba(50,38,24,.45)'; g.lineWidth = 1.2; g.stroke(); g.fillStyle = 'rgba(50,38,24,.3)'; g.fillRect(cx + 8, y + 2, 3, 18); }
    g.fillStyle = '#f0e4be'; g.fillRect(x0 - 10, y - 12, x1 - x0 + 20, 12); g.fillStyle = 'rgba(255,255,250,.6)'; g.fillRect(x0 - 10, y - 12, x1 - x0 + 20, 2); g.fillStyle = 'rgba(50,38,24,.4)'; g.fillRect(x0 - 10, y - 2, x1 - x0 + 20, 3);
    g.fillStyle = 'rgba(50,38,24,.4)'; for (let x = x0 - 8; x < x1 + 8; x += 7) g.fillRect(x, y - 8, 3, 5);
  };
  const pWin = (g, r, o = {}) => {   // a wing window down to the floor line (the balcony rail in front of it is geometry), with its hood
    const y = o.y ?? 58, h = o.h ?? 174;
    owin(g, r, 80, y, 96, h, { st: o.st || 'closed', sh: 'b', fr: 9, sill: o.sill ? 1 : 0 }); pHood(g, 71, 185, y - 9 - 4);
    g.fillStyle = 'rgba(50,38,24,.18)'; g.fillRect(71, y + h + 9, 114, 3);
  };
  add('hr_palm_w', (g, r) => { pBase(g, r); pWin(g, r); });
  add('hr_palm_wt', (g, r) => {   // the top floor of a wing: a shorter window with a sill, no balcony, a plain frieze under the cornice
    pBase(g, r); pWin(g, r, { y: 74, h: 112, st: 'half', sill: true }); g.fillStyle = 'rgba(40,30,20,.16)'; g.fillRect(0, 0, T, 22); g.fillStyle = '#ecdfb8'; g.fillRect(0, 22, T, 4);
  });
  add('hr_palm_c', (g, r) => { pBase(g, r); pier(g, 0, 12, false); pier(g, T - 12, 12, false); owin(g, r, 78, 52, 100, 180, { st: 'half', sh: 'b', fr: 7, ped: 'tri' }); });
  add('hr_palm_cb', (g, r) => { pBase(g, r); pier(g, 0, 12, false); pier(g, T - 12, 12, false); owin(g, r, 78, 52, 100, 180, { st: 'closed', sh: 'b', fr: 7, ped: 'seg' }); });
  add('hr_palm_ct', (g, r) => {   // the top floor of the centre block: a square window in a plain frame between the pilasters, a band under the cornice
    pBase(g, r); pier(g, 0, 12, false); pier(g, T - 12, 12, false); owin(g, r, 84, 78, 88, 104, { st: 'closed', sh: 'b', fr: 7, sill: 1 });
    g.fillStyle = 'rgba(40,30,20,.16)'; g.fillRect(0, 0, T, 24); g.fillStyle = '#ecdfb8'; g.fillRect(0, 24, T, 4);
  });
  const pGround = (g, r) => { obase(g); g.fillStyle = CR; g.fillRect(0, 0, T, T); orust(g, r, 0, 0, T, T - 24, '#eadfba', 44, 64); oskirt(g, 24, '#7b7366'); };
  add('hr_palm_gw', (g, r) => { pGround(g, r); owin(g, r, 80, 62, 96, 100, { st: 'closed', sh: 'b', fr: 9, sill: 1 }); g.strokeStyle = '#26262c'; g.lineWidth = 2; g.beginPath(); for (let x = 90; x < 176; x += 12) { g.moveTo(x, 72); g.lineTo(x, 158); } g.stroke(); });
  add('hr_palm_gh', (g, r) => {   // an arched window of the ground floor, with voussoirs and a keystone
    pGround(g, r); g.fillStyle = '#eadfb8'; archPath(g, 128, 104, 66, T - 24); g.fill(); ovouss(g, 128, 104, 54, 66);
    panes(g, 74, 106, 108, 126); transom(g, 74, 106, 108, 126, 2, '#e4ddcc');
    fan(g, 128, 106, 54, '#e4ddcc', 6);
  });
  // the entrance, across two bays (drawn on a double tile and cut in half): rusticated piers, two columns, a wide doorway with a transom under a flat segmental head, bronze double doors with the lit hall behind them
  const addPair = (nL, nR, fn) => [nL, nR].forEach((name, k) => out.push([name, (g, r) => {
    const c = document.createElement('canvas'); c.width = 2 * T; c.height = T; const cg = c.getContext('2d');
    obase(cg); cg.save(); cg.translate(T, 0); obase(cg); cg.restore(); cg.fillStyle = CR; cg.fillRect(0, 0, 2 * T, T);
    fn(cg, r); g.save(); g.translate(T, 0); g.scale(-1, 1); g.drawImage(c, k * T, 0, T, T, 0, 0, T, T); g.restore();
  }]));
  addPair('hr_palm_gel', 'hr_palm_ger', (g, r) => {
    const W2 = 2 * T; orust(g, r, 0, 0, W2, T - 24, '#eadfba', 44, 64); oskirt(g, 24, '#7b7366'); g.save(); g.translate(T, 0); oskirt(g, 24, '#7b7366'); g.restore();
    g.fillStyle = 'rgba(214,204,184,.6)'; g.fillRect(0, T - 27, W2, 3);
    g.fillStyle = 'rgba(30,20,10,.3)'; g.fillRect(112, 92, 288, T - 24 - 92);   // the recess the doorway sits in
    g.fillStyle = '#e8dcb2'; g.fillRect(122, 96, 268, 6); g.fillRect(122, 96, 14, T - 24 - 96); g.fillRect(376, 96, 14, T - 24 - 96);   // the frame
    g.fillStyle = '#2a2018'; g.fillRect(142, 104, 228, T - 24 - 104);
    panes(g, 150, 112, 212, 120, true);
    for (const x of [174, 225, 287, 338]) {
      g.fillStyle = '#3c2a19'; g.fillRect(x - 1, 112, 2, 19);
      g.fillStyle = '#fff1b8'; g.beginPath(); g.arc(x, 132, 7, 0, 2 * Math.PI); g.fill();
      g.fillStyle = '#503c25'; g.fillRect(x - 2, 169, 4, 45);
      g.fillStyle = '#deb774'; g.fillRect(x - 2, 169, 2, 45);
    }
    g.fillStyle = '#6a4e2c'; g.fillRect(142, 144, 228, 6); g.fillRect(252, 144, 8, T - 24 - 144); g.fillRect(142, 104, 8, T - 24 - 104); g.fillRect(362, 104, 8, T - 24 - 104);   // bronze: transom bar, meeting stile, jambs
    g.fillStyle = '#4a3a22'; for (const x of [199, 305]) g.fillRect(x, 152, 3, T - 24 - 152); g.fillRect(150, 196, 212, 3);
    g.fillStyle = 'rgba(255,255,248,.22)'; g.beginPath(); g.moveTo(160, 230); g.lineTo(220, 152); g.lineTo(246, 152); g.lineTo(186, 230); g.fill();
    col(g, 96, 22, 94, T - 24); col(g, 394, 22, 94, T - 24);   // the two columns
    g.fillStyle = '#1d2a24'; g.fillRect(96, 4, 320, 28); g.strokeStyle = '#c9a85a'; g.lineWidth = 2; g.strokeRect(100, 8, 312, 20);   // the name over the canopy, in gold on dark green
    g.fillStyle = '#d9b862'; g.font = 'bold 17px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GRAND HOTEL ET DES PALMES', 256, 19);
    g.fillStyle = '#ddd4bf'; g.fillRect(92, T - 30, 30, 6); g.fillRect(390, T - 30, 30, 6);
  });
  const palC = 'hr_palm_c', palW = 'hr_palm_w';
  // ============================== Palazzo Jung (Via Abramo Lincoln): a long white front, brown shutters, an iron balcony on stone brackets under the windows of the first two floors, pediments over the first floor, a rusticated ground floor with green shopfronts and a central arched portal
  const jBase = (g, r) => { ofloor(g, r, true); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(0, 0, T, T); };
  add('hr_jung_n', (g, r) => { jBase(g, r); owin(g, r, 76, 52, 104, 128, { st: 'half', sh: 'b', fr: 9, ped: 'tri' }); rail(g, 44, 212, 202, 32); });
  add('hr_jung_ns', (g, r) => { jBase(g, r); owin(g, r, 76, 52, 104, 128, { st: 'half', sh: 'b', fr: 9, ped: 'seg' }); rail(g, 44, 212, 202, 32); });
  add('hr_jung_u', (g, r) => { jBase(g, r); owin(g, r, 78, 56, 100, 120, { st: 'closed', sh: 'b', fr: 8, hood: 1 }); rail(g, 50, 206, 202, 28); });
  add('hr_jung_t', (g, r) => { ofloor(g, r, false); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(0, 0, T, T); const sh = g.createLinearGradient(0, 0, 0, 40); sh.addColorStop(0, 'rgba(40,30,20,.3)'); sh.addColorStop(1, 'rgba(40,30,20,0)'); g.fillStyle = sh; g.fillRect(0, 0, T, 40); owin(g, r, 84, 66, 88, 96, { st: 'closed', sh: 'b', fr: 8, sill: 1 }); });
  const jungBase = (g, r, y, radius) => {
    obase(g); orust(g, r, 0, 0, T, T, '#efece2', 44, 64); oskirt(g, 22, '#7b7468');
    g.fillStyle = '#e6e2d4'; archPath(g, 128, y, radius, T - 22); g.fill(); ovouss(g, 128, y, radius - 13, radius);
  };
  add('hr_jung_g', (g, r) => {
    jungBase(g, r, 92, 70);
    panes(g, 70, 118, 116, 116); transom(g, 70, 118, 116, 116, 3, '#342c25');
    g.fillStyle = '#1f3a2a'; g.fillRect(70, 92, 116, 26);
    g.fillStyle = '#d3b678'; g.fillRect(73, 96, 110, 2); g.fillRect(73, 111, 110, 2);
  });
  add('hr_jung_gp', (g, r) => {
    jungBase(g, r, 100, 74); passage(g, r, 102, 60, T - 22, true);
    col(g, 30, 16, 80, T - 22); col(g, 210, 16, 80, T - 22);
  });

  // ============================== Villa Malfitano (Via Pitre): pale stone, a four-column portico with a balustraded terrace over it, shuttered windows with moulded frames and quoins in the wings
  const mW = (g, r, up) => { ofloor(g, r, true); g.fillStyle = 'rgba(255,252,240,.22)'; g.fillRect(0, 0, 10, T); g.fillStyle = dk; g.fillRect(T - 8, 0, 8, T); owin(g, r, 94, up ? 54 : 64, 68, up ? 130 : 120, { st: up ? 'half' : 'closed', sh: 'b', fr: 9, sill: up ? 0 : 1, hood: up ? 1 : 0 }); };
  add('hr_malf_w', (g, r) => mW(g, r, false)); add('hr_malf_wu', (g, r) => mW(g, r, true));
  // The three arches sit behind the four columns. Keep the setback shaded
  // and let the mouldings catch the light at the front of the portico.
  function portico(g, r, side) {
    obase(g);
    const shade = g.createLinearGradient(0, 20, 0, T);
    shade.addColorStop(0, '#33291eb8'); shade.addColorStop(.6, '#78634887'); shade.addColorStop(1, '#59493890');
    g.fillStyle = shade; g.fillRect(0, 0, T, T);
    oskirt(g, 20, '#8f8878');
    const cx = 128 - side * 9;
    g.fillStyle = '#716453'; archPath(g, cx + 3, 116, 58, 236); g.fill();
    g.fillStyle = '#d4ccb6'; archPath(g, cx, 112, 56, 236); g.fill();
    ovouss(g, cx, 112, 46, 56);
    g.fillStyle = '#17120e'; archPath(g, cx, 112, 46, 236); g.fill();
    g.fillStyle = '#475158'; archPath(g, cx, 112, 42, 112); g.fill();
    g.strokeStyle = '#bfa477'; g.lineWidth = 2;
    for (let i = 1; i < 8; i++) {
      const a = i * Math.PI / 8;
      g.beginPath(); g.moveTo(cx, 112); g.lineTo(cx + Math.cos(a) * 42, 112 - Math.sin(a) * 42); g.stroke();
    }
    g.fillStyle = '#826646'; g.fillRect(cx - 44, 111, 88, 4);
    for (const dx of [-44, 1]) oleaf(g, r, cx + dx, 117, 43, 119, '#3d2c22');
    if (side) for (const x of [8, 214]) col(g, x, 34, 22, T - 20);
    g.fillStyle = '#d4ccb6'; g.fillRect(0, 0, T, 22);
    g.fillStyle = dk; g.fillRect(0, 16, T, 3);
    g.fillStyle = lt; g.fillRect(0, 12, T, 3);
  }
  add('hr_malf_pl', (g, r) => portico(g, r, -1));
  add('hr_malf_pc', (g, r) => portico(g, r, 0));
  add('hr_malf_pr', (g, r) => portico(g, r, 1));
  const mU = (name, mode) => add(name, (g, r) => {   // the terrace over the portico: a stone balustrade, a round-arched window in the middle, pilasters at the corners
    ofloor(g, r, true); g.fillStyle = '#e4dcc6'; g.fillRect(0, 190, T, 40); g.strokeStyle = 'rgba(50,38,24,.45)'; g.lineWidth = 2; for (let x = 6; x < T; x += 13) { g.beginPath(); g.moveTo(x, 194); g.lineTo(x, 226); g.stroke(); } g.fillStyle = lt; g.fillRect(0, 190, T, 3); g.fillStyle = '#d4ccb6'; g.fillRect(0, 186, T, 8);
    if (mode === 'c') { g.fillStyle = '#d8ceb4'; archPath(g, 128, 100, 40, 186); g.fill(); const gr = g.createLinearGradient(0, 60, 0, 186); gr.addColorStop(0, '#34414f'); gr.addColorStop(1, '#10161e'); g.fillStyle = gr; archPath(g, 128, 102, 32, 186); g.fill(); g.fillStyle = '#e4ddcc'; g.fillRect(126, 70, 3, 116); }
  });
  mU('hr_malf_ul', 'l'); mU('hr_malf_uc', 'c'); mU('hr_malf_ur', 'r');
  return out;
}

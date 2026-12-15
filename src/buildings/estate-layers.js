// Outer Palermo. Each painter fills the existing single bay. References for
// massing, window proportions and everyday details only, no photographic data:
// ZEN 2 https://censimentoarchitetturecontemporanee.cultura.gov.it/scheda-opera?id=5463
// Via Centuripe https://www.immobiliare.it/annunci/119825914/
// Viale Strasburgo https://www.immobiliare.it/annunci/126091197/
import { tools } from './shopfronts.js';

// Precast strip, shadow beneath the slab and the light picked up by a
// projecting lip. The top and bottom carry across adjacent bays.
export function slabEdge(g, x, y, w, h, c) {
  const { box, ramp } = tools(g);
  ramp(x, y + h, w, 15, '#281d1690', '#281d1600');
  box(x, y, w, h, c);
  box(x, y, w, 2, '#fffae2ac');
  box(x, y + h - 3, w, 3, '#49362764');
}

export function drainpipe(g, x, h) {
  const { box, ramp, frame } = tools(g);
  ramp(x + 7, 0, 10, h, '#21191276', '#21191200', true);
  ramp(x, 0, 8, h, '#d9d8c9', '#615d54', true);
  for (const y of [36, h - 40]) {
    frame(x - 2, y, 12, 5, '#88857d');
    box(x - 4, y + 1, 16, 2, '#3d3b35');
  }
}

// Tapered terracotta pots and trailing foliage, including clear gaps in
// the alpha-tested railing. No separate transparent geometry.
export function windowBox(g, r, x, y, scale = 1) {
  const { box, oval, ramp } = tools(g);
  g.save(); g.translate(x, y); g.scale(scale, scale);
  oval(3, 2, 23, 3, '#22120669');
  ramp(-17, -13, 34, 14, '#c57e50', '#6d361e', true);
  box(-19, -15, 38, 4, '#af5733');
  box(-18, -15, 36, 1.5, '#f3af7c');
  for (let i = 0; i < 34; i++) {
    const u = r() * 42 - 21, v = -15 - r() * 13 + Math.abs(u) * .25;
    oval(u, v, 2 + r() * 2, 5, ['#254129', '#4c642d', '#749038'][i % 3], u / 12);
  }
  for (let i = 0; i < 6; i++) oval(r() * 32 - 16, -23 - r() * 7, 2.8, 2.5, i % 2 ? '#d63126' : '#fb766a');
  g.restore();
}

export function estatePainters({ concrete, glazing, tapp, pwLaundry, acUnit, dishAt,
  leaf, SH, reveal, rollShutter, tags, sillStain, dado }) {
  // Pale local render over a precast grid. Panel joints line up across
  // variants, even where a loggia and a stair tower meet.
  function shell(g, r) {
    const { box, ramp } = tools(g);
    concrete(g, r, '#dedbd1');
    for (const x of [0, 242]) {
      box(x, 0, 14, 256, '#71695d3d');
      box(x, 0, 2, 256, '#fffcec6b');
      box(x + 12, 0, 2, 256, '#372c2157');
      for (const y of [20, 184]) box(x + 5, y, 3, 3, '#46362c65');
    }
    ramp(14, 0, 228, 45, '#392a1e6b', '#392a1e00');
    ramp(14, 0, 15, 244, '#392a1e5c', '#392a1e00', true);
    slabEdge(g, 0, 237, 256, 19, '#dedacf');
    for (let j = 0; j < 8; j++) {
      const x = 15 + r() * 219;
      ramp(x, 0, 2 + r() * 5, 26 + r() * 98, '#74482a3d', '#74482a00');
    }
  }

  function panes(g, x, y, w, h, blinds) {
    const { frame, box, ramp } = tools(g), dx = w / blinds.length;
    frame(x - 6, y - 6, w + 12, h + 12, '#b4b1a4');
    ramp(x, y, w, h, '#475461', '#171c23');
    glazing(g, x, y, w, h);
    blinds.forEach((drop, i) => {
      const left = x + dx * i;
      if (drop) tapp(g, left + 2, y, dx - 4, h * drop, '#bcb5a4');
      box(left, y, 3, h, '#979387');
      box(left, y, 1, h, '#f1ead6');
    });
    reveal(g, x, y, w, h);
  }
  const ribbon = (g, r) => {
    shell(g, r);
    panes(g, 32, 79, 192, 74, [0, .79, .15]);
    slabEdge(g, 22, 156, 212, 9, '#e1d9c8');
    sillStain(g, r, 24, 166, 208);
    windowBox(g, r, 62, 156, .85);
  };
  function rail(g, x, y, w, h) {
    const { box } = tools(g);
    for (let i = x; i < x + w; i += 9) box(i, y, 2.6, h, '#322e28');
    box(x, y, w, 5, '#302820');
    box(x, y, w, 1.5, '#aa7853');
    box(x, y + h - 5, w, 3, '#302820');
  }
  const loggia = solid => (g, r) => {
    shell(g, r);
    const { box, ramp } = tools(g);
    ramp(24, 34, 208, 170, '#342d27', '#978471');
    box(37, 47, 182, 150, '#726759');
    panes(g, 52, 66, 78, 119, [0, solid ? .35 : .76]);
    if (solid) acUnit(g, 156, 67);
    else panes(g, 148, 68, 56, 65, [0]);
    reveal(g, 24, 34, 208, 164);
    if (solid) {
      pwLaundry(g, r, 90);
      box(19, 157, 218, 42, '#cbc2ad');
      slabEdge(g, 17, 153, 222, 7, '#ede7d6');
      sillStain(g, r, 30, 160, 188, .45);
    } else {
      rail(g, 24, 136, 208, 63);
      windowBox(g, r, 177, 138, 1.15);
      windowBox(g, r, 124, 138);
    }
    slabEdge(g, 16, 197, 224, 12, '#d8d2c5');
  };
  const stairs = (g, r) => {
    shell(g, r);
    const { box, line, ramp } = tools(g);
    ramp(31, 12, 194, 220, '#342e29', '#827364');
    // Two flights. The second recedes behind the nearer handrail.
    for (const [x, y, dir, col] of [[205, 117, -1, '#918878'], [50, 222, 1, '#d5cbbc']]) {
      line(x, y, x + dir * 156, y - 96, col, 12);
      for (let i = 0; i < 12; i++) {
        const u = x + dir * i * 13, v = y - i * 8;
        box(u, v - 9, dir * 13, 10, col);
        box(u, v - 9, dir * 13, 2, '#f9e9c385');
        line(u, v - 9, u, Math.max(12, v - 44), '#342e29', 2.7);
      }
      const run = Math.min(156, (y - 58) * 13 / 8);
      line(x, y - 44, x + dir * run, y - 44 - run * 8 / 13, '#302822', 4);
      line(x, y - 46, x + dir * run, y - 46 - run * 8 / 13, '#bf9e7b', 1.5);
    }
    reveal(g, 31, 12, 194, 220);
    slabEdge(g, 30, 119, 37, 12, '#cbc1ad');
    slabEdge(g, 194, 115, 34, 12, '#cbc1ad');
    slabEdge(g, 30, 221, 195, 14, '#cbc1ad');
  };
  const ground = (g, r) => {
    shell(g, r);
    const { frame, box } = tools(g);
    frame(30, 54, 196, 202, '#aaa69b');
    rollShutter(g, r, 36, 66, 184, 190, '#777970');
    tags(g, r, 47, 118, 158, 95);
    slabEdge(g, 26, 48, 204, 17, '#bcb5a3');
    for (const x of [22, 228]) box(x, 183, 6, 73, '#605848');
    dado(g, 46, .48);
  };
  const upper = [
    ribbon, loggia(false),
    (g, r) => {
      shell(g, r); panes(g, 78, 60, 100, 135, [.48, .48]);
      rail(g, 59, 144, 138, 51); slabEdge(g, 51, 195, 154, 11, '#d9d1bd');
    },
    (g, r) => {
      shell(g, r);
      for (const x of [41, 159]) {
        panes(g, x, 86, 56, 78, [0]);
        leaf(g, x, 86, 28, 78, SH.g);
        if (x > 100) leaf(g, x + 28, 86, 28, 78, SH.g);
        slabEdge(g, x - 8, 166, 72, 7, '#ded8cc');
        sillStain(g, r, x, 173, 56);
      }
      acUnit(g, 106, 110);
    },
    (g, r) => {
      shell(g, r); panes(g, 40, 76, 176, 78, [.96, 0, .46, 0]);
      slabEdge(g, 29, 156, 198, 8, '#ddd6cb'); sillStain(g, r, 34, 164, 188);
    },
    loggia(true),
    (g, r) => {
      shell(g, r); panes(g, 100, 76, 56, 80, [0, 0]);
      slabEdge(g, 90, 158, 76, 8, '#d8d2c5'); drainpipe(g, 188, 237);
      dishAt(g, 212, 75); acUnit(g, 39, 171);
    },
  ];
  return { upper, ribbon, loggia: upper[1], stairs, ground };
}

// The stacked balconies and infill panels need readable reveals even when
// only a few texels high. Keep the painted highlights neutral for district tints.
export function balconyBay(g, r, pw) {
  const { box, ramp } = tools(g);
  const w = 256 - 2 * pw;
  ramp(pw, 0, 24, 232, '#37241575', '#37241500', true);
  ramp(256 - pw - 12, 0, 12, 232, '#37241500', '#37241555', true);
  ramp(pw, 187, w, 45, '#765d4100', '#765d414f');
  for (let i = 0; i < 2; i++) {
    const x = i ? 256 - pw : pw - 1;
    box(x, 0, 2, 232, '#f8f4deae');
    for (const y of [12, 208]) {
      const u = i ? x + 6 : x - 9;
      box(u, y, 3, 4, '#544d3f72'); box(u, y + 4, 3, 1, '#f7eddb');
    }
  }
  slabEdge(g, 0, 232, 256, 24, '#eae7db');
  for (let j = 0; j < 14; j++) {
    const x = 2 + r() * 238;
    ramp(x, 234, 1.2 + r() * 8, 5 + r() * 17, '#8f673641', '#7c4a1f00');
  }
}

export function lobby(g, glazing) {
  const { box, ramp, frame, line } = tools(g);
  // Veined stone portals, bronze anodised leaves and a glazed transom.
  frame(45, 32, 166, 220, '#d0cab9');
  for (let j = 0; j < 5; j++) {
    const y = 41 + j * 41;
    box(45, y, 166, 2, '#827c6e78');
    for (const x of [46, 181]) {
      line(x, y + 29, x + 31, y + 6, '#826e5935', 2);
      line(x, y + 30, x + 31, y + 7, '#fffde45e');
    }
  }
  frame(68, 55, 120, 191, '#6a4d33');
  ramp(74, 61, 108, 178, '#27323e', '#443623');
  // The rear stair recedes into the hall under a ceiling strip.
  box(92, 103, 72, 114, '#171615');
  box(106, 112, 44, 3, '#ffe8ae');
  for (let i = 0; i < 8; i++) box(100 - i * 2, 171 + i * 6, 56 + i * 4, 3, '#a48d6d');
  glazing(g, 74, 61, 108, 178);
  frame(125, 96, 6, 144, '#926d43');
  for (const y of [92, 196]) frame(74, y, 108, 5, '#826039');
  for (const x of [113, 139]) frame(x, 135, 4, 41, '#f3ca83');
  slabEdge(g, 34, 20, 188, 15, '#e2dcca');
  slabEdge(g, 45, 241, 166, 10, '#e4e0d2');
  box(40, 252, 176, 4, '#8c8474');
}

export function arcade(g, rollShutter, r) {
  const { box, ramp, line, oval, frame } = tools(g);
  ramp(24, 34, 208, 222, '#241d17', '#564b41');
  box(46, 72, 164, 141, '#6e6355');
  rollShutter(g, r, 64, 86, 78, 127, '#585450');
  frame(151, 101, 44, 112, '#37322a');
  box(156, 105, 34, 58, '#1b2026');
  box(158, 126, 30, 3, '#74695b');
  box(154, 171, 10, 3, '#d0af74');
  ramp(24, 213, 208, 43, '#37312a', '#a19987');
  for (const x of [45, 91, 165, 211]) line(x, 213, 128 + 1.5 * (x - 128), 256, '#29232169', 2);
  // Returning beams and recessed ceiling lights.
  for (const x of [24, 220]) {
    const dir = x === 24 ? 1 : -1;
    line(x, 43, x + dir * 27, 91, '#706658', 10);
    frame(x + 22 * dir, 73, 12, 141, '#a39a88');
  }
  box(84, 49, 88, 4, '#fbe6b7');
  ramp(24, 34, 208, 78, '#231913a8', '#23191300');
  slabEdge(g, 0, 0, 256, 34, '#d5d1c6');
  for (const x of [0, 232]) {
    ramp(x, 34, 24, 222, '#c7c0af', '#837969', true);
    box(x, 210, 24, 46, '#443f3aaa');
  }
  // A small step-through scooter seen in profile. The tyres contact
  // the garage floor, casting their own shadow rather than a black block.
  oval(85, 235, 47, 5, '#221d1cb3');
  for (const x of [59, 110]) {
    oval(x, 223, 12, 12, '#181719'); oval(x, 223, 6, 6, '#867d70');
  }
  line(110, 223, 98, 183, '#282427', 5);
  line(84, 221, 101, 204, '#743a26', 9);
  line(57, 218, 90, 218, '#803723', 7);
  oval(61, 210, 19, 10, '#a14c32');
  oval(64, 199, 19, 4, '#241e1b');
  line(91, 184, 103, 184, '#211d1b', 4);
  oval(104, 184, 4, 4, '#d4c9a6');
}

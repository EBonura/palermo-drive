// Seaside houses and villini. Study the proportions, paint, sun shades and
// ironwork in the local survey (docs/faithfulness/buildings.md, mondello.md)
// and the following photos. All surfaces here are drawn in the atlas.
// Sferracavallo https://www.trip.com/moments/detail/sferracavallo-1542849-134129760/
// Arenella https://vaterfotografo.wordpress.com/2016/01/31/arenella-vergine-maria/
// Mondello https://gannet39.com/2022/07/05/palermo-mondello-going-to-the-beach/23-viale-regina-elena/
// Via Tommaso Natale https://www.immobiliare.it/annunci/119561679/
// Via Messina Marine https://www.idealista.it/geo/vendita-case/via-messina-marine-palermo-palermo/
import { tools } from './shopfronts.js';
import { slabEdge, windowBox, drainpipe } from './estate-layers.js';

const stone = '#eee6d1', iron = '#362e29', brass = '#c69851';

// Timber portoni with two leaves, a transom and a shallow marble step.
function portone(g, r, x, y, w, col, oleaf) {
  const { box, frame, oval, ramp } = tools(g);
  frame(x - 10, y - 9, w + 20, 264 - y, stone);
  frame(x, y, w, 250 - y, '#33251d');
  ramp(x + 3, y + 3, w - 6, 19, '#1b2329', '#61717a');
  for (let i = 1; i < 6; i++) box(x + w * i / 6, y + 2, 2, 22, '#322620');
  for (const left of [x, x + w / 2]) {
    oleaf(g, r, left, y + 25, w / 2, 225 - y, col);
    const u = left + w / 4;
    oval(u, 164, 5, 6, '#33271c'); oval(u, 163, 4, 4, brass);
    box(left + 4, 228, w / 2 - 8, 12, '#4633239a');
  }
  ramp(x, y + 25, w, 33, '#21171182', '#21171100');
  slabEdge(g, x - 16, 242, w + 32, 13, '#dbd3c3');
}

function balcony(g, r, plant) {
  const { box, ramp } = tools(g);
  for (const x of [69, 174]) ramp(x, 211, 12, 22, '#644633', '#eadac1');
  for (let x = 50; x <= 206; x += 12) {
    box(x, 143, 3, 58, iron); box(x, 143, 1, 58, '#826952');
    box(x - 1, 154, 5, 4, '#423328'); box(x - 1, 189, 5, 4, '#423328');
  }
  box(45, 145, 166, 4, iron); box(45, 144, 166, 1, '#b0906b');
  box(45, 187, 166, 3, iron);
  slabEdge(g, 39, 198, 178, 13, stone);
  if (plant) windowBox(g, r, 74, 154, 1.35);
}

// Round-headed arches with radiating glazing bars. The fanlight and the
// sash below share a sill line across the two bays of a bifora.
function fanlight(g, x, y, radius) {
  const { line } = tools(g);
  for (const [delta, c] of [[10, '#ac967d'], [8, stone], [2, '#503b2a'], [0, '#27333c']]) {
    g.fillStyle = c; g.beginPath(); g.arc(x, y, radius + delta, Math.PI, 2 * Math.PI); g.fill();
  }
  for (let i = 1; i < 6; i++) {
    const a = i * Math.PI / 6;
    line(x, y, x + radius * Math.cos(a), y - radius * Math.sin(a), '#af9066', 2);
  }
  line(x - radius, y, x + radius, y, '#826449', 4);
}

function frieze(g) {
  const { box, oval, ramp } = tools(g);
  for (const x of [0, 241]) ramp(x, 0, 15, 256, stone, '#ae987e', true);
  box(0, 9, 256, 23, '#276363');
  for (let x = 16; x < 256; x += 32) {
    for (let i = 0; i < 4; i++) {
      const a = (i + .5) * Math.PI / 2;
      oval(x + Math.cos(a) * 6, 20 + Math.sin(a) * 6, 6, 3, '#f5e2b2', a);
    }
    oval(x, 20, 3, 3, '#d79941');
    box(x + 14, 10, 1, 22, '#f7d5a2');
  }
  slabEdge(g, 0, 0, 256, 9, stone);
  slabEdge(g, 0, 32, 256, 5, stone);
  slabEdge(g, 0, 244, 256, 12, stone);
}

export function coastalPainters({ plaster, owin, oleaf, dado, pwLaundry, acUnit, ashlar, glazing, rollShutter }) {
  function upper(g, r, variant, sea = false) {
    plaster(g, r, sea ? '#f1eee3' : '#e9e2d2', { peel: 1 });
    const { box, ramp } = tools(g);
    ramp(0, 0, 256, 43, '#47382561', '#47382500');
    if (sea) slabEdge(g, 0, 0, 256, 10, stone);
    if (variant === 4) {
      owin(g, r, 86, 42, 84, 156, { sh: sea ? 't' : 'g', st: 'open', curt: 1, fr: 7 });
      balcony(g, r, sea);
    } else if (sea) {
      for (const x of [43, 156]) owin(g, r, x, 72, 57, 103, { sh: 'g', st: x === 43 ? 'half' : 'closed', fr: 6, sill: 1 });
      box(41, 138, 62, 3, iron);
      for (let x = 45; x < 100; x += 9) box(x, 140, 2, 39, iron);
    } else {
      owin(g, r, 89, 59, 78, 118, { sh: variant === 1 ? 'b' : 'g',
        st: ['closed', 'open', 'half', 'none'][variant], fr: 7, sill: 1,
        hood: variant < 2, curt: variant === 1, blind: variant === 3 ? '#c4b9a4' : null });
      if (variant === 1) windowBox(g, r, 121, 187, 1.5);
      if (variant === 2) pwLaundry(g, r, 120);
      if (variant === 3) {
        drainpipe(g, 14, 256);
        box(197, 147, 3, 52, '#776858');
        acUnit(g, 181, 121);
      }
    }
  }
  function entry(g, r, variant) {
    const sea = variant === 2;
    plaster(g, r, sea ? '#f1eee3' : '#e3dbcb', { peel: 1 });
    dado(g, 47, .35);
    const x = sea ? 63 : 86, y = variant === 1 ? 72 : 56, w = sea ? 88 : 84;
    portone(g, r, x, y, w, ['#69452e', '#35564a', '#32776e'][variant], oleaf);
    if (variant !== 1) slabEdge(g, x - 19, y - 17, w + 38, 10, stone);
    if (sea) {
      drainpipe(g, 19, 256);
      owin(g, r, 180, 95, 48, 76, { st: 'closed', sh: 't', sill: 1, fr: 5 });
      windowBox(g, r, 207, 180, .85);
    } else {
      const sx = variant ? 190 : 31;
      owin(g, r, sx, 100, 36, 73, { fr: 5, sill: 1, st: variant ? 'closed' : 'none' });
      if (!variant) for (let u = sx + 4; u < sx + 36; u += 9) tools(g).box(u, 99, 3, 76, iron);
    }
  }
  function liberty(g, r, kind) {
    const { frame, box, oval } = tools(g);
    if (kind === 'door') {
      ashlar(g, r, 0, 0, 256, 256, '#e0d4bd', 34, 68, .3);
      dado(g, 40, .32);
      for (const x of [53, 184]) {
        frame(x, 107, 19, 149, '#d2bfa1');
        frame(x - 5, 97, 29, 15, stone);
      }
      for (const left of [72, 128]) {
        oleaf(g, r, left, 106, 56, 141, '#71462b');
        oval(left + 28, 168, 6, 7, '#392817');
        oval(left + 28, 166, 5, 5, brass);
      }
      fanlight(g, 128, 106, 56);
      slabEdge(g, 45, 245, 166, 11, stone);
      return;
    }
    plaster(g, r, '#ebe3d0', { peel: 0 });
    frieze(g);
    if (kind === 'pair') {
      for (const x of [63, 143]) {
        frame(x - 8, 102, 66, 113, stone);
        box(x, 103, 50, 103, '#27333c');
        glazing(g, x, 103, 50, 103, .32);
        box(x + 23, 104, 4, 102, '#c1a77d');
        box(x, 135, 50, 3, '#c1a77d');
        fanlight(g, x + 25, 104, 25);
      }
      frame(122, 105, 12, 104, stone);
      for (const y of [102, 198]) frame(116, y, 24, 8, stone);
      slabEdge(g, 44, 211, 168, 12, stone);
    } else {
      const noble = kind === 'noble';
      owin(g, r, 84, 98, 88, noble ? 135 : 106, { st: 'open', sh: noble ? 'g' : 't', fr: 8, sill: !noble, curt: 1 });
      fanlight(g, 128, 98, 44);
      for (const x of [68, 168]) frame(x, 96, 20, 8, stone);
    }
  }
  const garage = (col, up) => (g, r) => {
    plaster(g, r, '#e0d9c8', { peel: 0 });
    const { frame, box, ramp, line } = tools(g);
    frame(16, 60, 224, 200, '#ebe4d2');
    if (up) {
      ramp(26, 70, 204, 186, '#120f0d', '#655646');
      for (const y of [142, 169, 196]) frame(162, y, 58, 5, '#69533c');
      for (let i = 0; i < 9; i++) {
        const x = 165 + 18 * (i % 3), y = 126 + Math.floor(i / 3) * 27;
        frame(x, y, 14, 15, ['#9b7e49', '#6d5141', '#693728'][i % 3]);
      }
      // Compact hatchback, viewed from the street.
      for (const x of [48, 126]) box(x, 217, 16, 28, '#141419');
      frame(59, 161, 72, 46, '#717678');
      ramp(63, 166, 64, 28, '#535960', '#12191e');
      line(65, 187, 122, 168, '#b5c9d347', 4);
      frame(43, 191, 104, 39, '#7b8185');
      for (const x of [47, 123]) frame(x, 198, 20, 11, '#dbb495');
      frame(71, 201, 48, 9, iron); box(83, 216, 24, 6, '#d0ccbe');
      box(43, 223, 104, 8, '#312d29');
    }
    rollShutter(g, r, 26, 70, 204, up ? 37 : 186, col);
    if (!up) {
      frame(111, 211, 34, 7, iron);
      box(114, 212, 28, 2, '#bcbdb3');
    }
    frame(23, 61, 210, 8, '#453a32');
    ramp(26, 70, 204, 39, '#241609aa', '#24160900');
    ramp(26, 70, 14, 186, '#2416098c', '#24160900', true);
  };
  return { upper, entry, liberty, garage };
}

// Mondello lido. Pairs of striped changing cabins and an open kiosk.
export function beachFront(g, r, counter) {
  const { box, ramp, frame, oval } = tools(g);
  box(0, 0, 256, 256, '#f1e9d7');
  for (let x = 0; x < 256; x += 16) {
    if (x % 32 === 0) box(x, 0, 16, 256, counter ? '#bf5d44' : '#3e949b');
    box(x, 0, 2, 256, '#3d37312f');
  }
  if (counter) {
    ramp(22, 62, 212, 131, '#261910', '#795536');
    for (const y of [131, 168]) {
      for (let x = 34; x < 220; x += 14) {
        const h = 10 + r() * 10;
        const c = ['#d8a84c', '#477a58', '#91402f', '#b09372'][Math.floor(r() * 4)];
        box(x, y - h, 9, h, c); box(x + 2, y - h - 7, 5, 7, c);
        box(x, y - 9, 9, 6, '#e8d9ad');
      }
      frame(32, y, 192, 6, '#a18564');
    }
    for (let x = 0; x < 256; x += 16) {
      const c = x % 32 ? '#f1ecdf' : '#2d7479';
      box(x, 18, 16, 60, c); oval(x + 8, 77, 8, 9, c);
    }
    ramp(0, 58, 256, 18, '#97652f00', '#43261653');
    slabEdge(g, 13, 186, 230, 14, stone);
  } else {
    for (const x of [20, 148]) {
      frame(x, 47, 88, 192, '#27626a');
      for (const y of [57, 146]) {
        for (let sy = y; sy < y + 79; sy += 8) ramp(x + 9, sy, 70, 8, '#fffbed', '#968c7a');
      }
      for (const y of [77, 202]) frame(x + 2, y, 14, 4, iron);
      frame(x + 68, 134, 12, 6, brass);
    }
  }
  slabEdge(g, 0, 0, 256, 19, '#efe7d6');
  slabEdge(g, 0, 236, 256, 20, '#296f72');
}

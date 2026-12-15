// Everyday fittings on post-war apartment blocks. Reference photographs:
// Viale Strasburgo https://www.idealista.it/geo/vendita-case/viale-strasburgo-palermo-palermo/con-appartamenti/
// Via Centuripe https://www.immobiliare.it/annunci/119825914/
// Viale Leonardo da Vinci https://www.idealista.it/geo/vendita-case/viale-leonardo-da-vinci-palermo-palermo/
// Keep every fitting on its own opaque bay. No lettering or clip paths, so the
// building worker can still paint these layers on an OffscreenCanvas.
import { tools } from './shopfronts.js';

const aluminium = '#d5d2c2', iron = '#393937', brass = '#af995d';

// Wide sliding verandas enclosed in anodised aluminium. Narrow transoms
// and insulated kick panels leave blue glass for the night window mask.
export function veranda(g, glazing, service = false) {
  const { box, frame, ramp, line, oval } = tools(g);
  const trim = service ? '#a0845a' : '#bbbdbb', bottom = service ? 188 : 229;
  const transom = service ? 98 : 83;
  frame(27, 34, 202, bottom - 30, '#5e574b');
  frame(31, 36, 194, bottom - 35, trim);
  ramp(36, 42, 184, bottom - 47, '#475a68', '#16212b');
  glazing(g, 36, 42, 184, bottom - 47, .18);
  // A slightly open sliding sash reveals the interior wall and a shelf.
  const inset = service ? 50 : 131;
  ramp(inset, transom, 38, bottom - transom - 7, '#191615', '#776049');
  box(inset + 1, transom + 7, 33, 3, '#d3c5a4');
  if (service) {
    for (let i = 0; i < 4; i++) {
      const x = inset + 4 + i * 8;
      box(x, 139 - i * 3, 6, 12 + i * 3, ['#a39061', '#bab6a1', '#905744', '#819067'][i]);
      box(x + 1, 137 - i * 3, 4, 3, aluminium);
    }
    box(inset, 151, 38, 4, '#c4ae87');
  } else {
    // A bookcase just inside the open panel.
    for (let x = inset + 4; x < inset + 30; x += 6) {
      box(x, 126 - x % 9, 5, 18 + x % 9, x % 4 === 1 ? '#a85e42' : '#b1985f');
      box(x + 1, 140, 3, 2, '#f0d4aa');
    }
    box(inset + 2, 144, 35, 3, '#c9b389');
    for (const y of [112, 169]) {
      line(inset + 7, y, inset + 35, y - 16, '#716457', 2);
      line(inset + 5, y, inset + 34, y - 16, '#c8b6a5', 1);
    }
  }
  for (const x of [80, 126, 172]) {
    frame(x - 1, 40, 5, bottom - 44, trim);
    box(x + 3, transom, 3, bottom - transom - 6, '#322b2379');
  }
  frame(35, transom - 3, 186, 6, trim);
  for (const x of [72, 134]) box(x, transom + 34, 3, 12, aluminium);
  if (!service) {
    for (let x = 36; x < 220; x += 46) {
      frame(x, 174, 45, 49, trim);
      ramp(x + 3, 177, 39, 42, '#797f78', '#d5d5ca');
    }
  } else {
    frame(23, bottom, 210, 8, aluminium);
    ramp(22, bottom + 8, 212, 26, '#261b16a6', '#261b1600');
    // Telescopic laundry rack on the outside of the sill.
    for (const x of [60, 192]) {
      line(x, 202, x + 6, 212, iron, 3);
      oval(x, 201, 3, 3, iron);
    }
    for (const y of [205, 211]) box(51, y, 154, 2, '#77736b');
  }
  frame(24, 23, 208, 12, aluminium);
  ramp(26, 35, 204, 27, '#221b14ab', '#221b1400');
}

// Wide suspended blinds on the outer edge of the balcony. The side cords
// clear the scalloped edge. Slightly darker folds break up the canvas.
export function balconyScreen(g, y, height, colour, stripe) {
  const { box, line, frame, ramp, oval } = tools(g);
  const bottom = y + height;
  ramp(24, y, 210, height + 36, '#1c180fc4', '#1c180f00');
  for (const x of [28, 228]) {
    line(x, y, x, 216, '#615a4d', 2);
    frame(x - 3, 211, 7, 6, iron);
  }
  for (let i = 0; i < 8; i++) {
    const x = 32 + i * 24, c = i % 2 ? stripe : colour;
    box(x, y, 24, height, c);
    oval(x + 12, bottom, 12, 7, c);
    ramp(x, y, 24, height, '#3c281757', '#fff6d926', true);
    box(x, y, 1.5, height, '#30251d47');
  }
  box(32, bottom - 7, 192, 3, '#fff1d694');
  box(32, bottom - 4, 192, 2, '#2b21197a');
  ramp(32, y, 192, height, '#1e211d8a', '#1e211d00');
  frame(23, y - 9, 210, 10, '#cdcaba');
}

// Decorative rails on the windows of flats without a projecting balcony.
export function sillRail(g, x, y, width) {
  const { box, line, oval, ramp } = tools(g);
  ramp(x, y, width, 43, '#19171300', '#1917137d');
  for (let u = x + 6; u < x + width; u += 13) {
    box(u, y, 3, 43, iron);
    box(u, y, 1, 43, '#b8b2a0');
    oval(u + 1.5, y + 20, 3, 4, brass);
  }
  for (const v of [y, y + 40]) {
    line(x, v, x + width, v, '#302e2a', 5);
    line(x, v - 2, x + width, v - 2, '#c7bfab', 1.5);
  }
}

// Painted roller blinds with runs of ventilation holes between the slats,
// a rigid bottom rail and a shallow shadow under the shutter box.
export function shutterDetail(g, x, y, w, h) {
  const { box, ramp } = tools(g);
  for (let v = y + 9; v < y + h - 7; v += 12) {
    for (let u = x + 7; u < x + w - 8; u += 11) box(u, v, 6, 1.7, '#1a1816a0');
  }
  ramp(x + 2, y, w - 4, Math.min(h, 32), '#261a13a7', '#261a1300');
  ramp(x + 2, y, w * .25, h, '#1e181453', '#1e181400', true);
  box(x + 3, y + h - 7, w - 6, 2, '#ece3ce90');
  for (const u of [x + 8, x + w - 13]) box(u, y + h - 5, 5, 4, '#27221c');
}

// Exterior services are mounted against the wall rather than floating in
// space. A cover runs to the nearest pier, with the drain below it.
export function condenser(g, x, y, side) {
  const { box, frame, ramp, oval, line } = tools(g);
  const a = x + (side === 1 ? 38 : 6), b = side === 1 ? 235 : 21;
  line(a + 2, y + 13, b + 2, y + 13, '#281c1775', 6);
  line(b + 2, y + 13, b + 2, 232, '#281c1775', 6);
  line(a, y + 10, b, y + 10, aluminium, 5);
  line(b, y + 10, b, 232, aluminium, 5);
  frame(b - 4, y + 28, 8, 4, '#796f5d');
  frame(b - 4, 206, 8, 4, '#796f5d');
  ramp(x + 4, y + 22, 46, 24, '#291b13a6', '#291b1300');
  frame(x, y, 46, 28, aluminium);
  oval(x + 15, y + 14, 11, 11, '#464539');
  for (let i = 0; i < 4; i++) {
    const dx = Math.cos(i * Math.PI / 4) * 10, dy = Math.sin(i * Math.PI / 4) * 10;
    line(x + 15 - dx, y + 14 - dy, x + 15 + dx, y + 14 + dy, '#998f7e', 1.6);
  }
  oval(x + 15, y + 14, 3, 3, '#cacbbf');
  for (let v = 8; v < 23; v += 4) box(x + 30, y + v, 10, 2, '#79786b');
  for (const u of [x + 4, x + 35]) frame(u, y + 27, 6, 6, '#808079');
}

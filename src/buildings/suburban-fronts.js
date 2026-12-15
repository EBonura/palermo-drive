// Outskirts, eight g_sub bays. Photo references: Via Serradifalco's mechanic
// (immobiliare.it/annunci/108386137), the striped blind on Via Marconi
// (100344570) and the closed grilles under Piazzale Ungheria (110391845).
// The same opaque textures serve both the base mesh and the night shader.
import { tools } from './shopfronts.js';

const enamel = '#dfd8c5', iron = '#362f2a', ink = '#1b1918';

function roller(g, r, colour, bottom) {
  const { box, ramp, frame } = tools(g);
  const h = bottom - 76;
  box(26, 76, 204, h, colour);
  ramp(26, 76, 89, h, '#352d255f', '#f9f4df30', true);
  ramp(115, 76, 115, h, '#f9f4df30', '#271e146e', true);
  for (let i = 0; i < 13; i++) {
    const x = 28 + r() * 186;
    ramp(x, 76, 1 + r() * 9, h * (.22 + r() * .73), '#48342270', '#48342200');
  }
  if (bottom === 256) ramp(26, 185, 204, 71, '#60391900', '#75421e75');
  for (let i = 0; i < 45; i++) {
    const x = 30 + r() * 180, y = 79 + Math.floor(r() * (h - 4) / 5) * 5;
    box(x, y, r() * 15, 1.5, i % 2 ? '#fff1c967' : '#692c2075');
  }
  for (const x of [26, 224]) frame(x, 76, 6, h, '#7c7970');
}

function slats(g, bottom) {
  const { box, frame, ramp } = tools(g);
  // The paintwork and stencils follow the grooves of the rolled metal.
  for (let y = 78; y < bottom - 5; y += 5) {
    box(32, y, 192, 1.5, '#19140e65');
    box(32, y + 2, 192, 1, '#fffbe13d');
  }
  ramp(32, 76, 19, bottom - 76, '#1c1714a8', '#1c171400', true);
  ramp(207, 76, 17, bottom - 76, '#1c171400', '#1c1714b0', true);
  frame(29, bottom - 8, 198, 7, iron);
  if (bottom < 256) return;
  for (const x of [64, 171]) {
    frame(x, 225, 21, 9, iron);
    box(x + 2, 231, 17, 2, '#c9c1b1');
  }
  frame(123, 239, 10, 16, '#554e44');
  box(126, 245, 4, 4, '#c5a462');
}

function workshop(g) {
  const { box, frame, text, oval, line, ramp } = tools(g);
  // A tyre-service bay with fluorescent strips, wheel rack, red tool chest
  // and a partially raised shutter. Keep the opening flush for collisions.
  frame(17, 21, 222, 45, '#3b505f');
  box(20, 50, 216, 13, '#f7e3bb');
  text('OFFICINA', 128, 38, 25, 151, '#fff5da');
  text('GOMMISTA    •    CARROZZERIA', 128, 57, 11, 196, iron);
  for (const x of [39, 217]) {
    oval(x, 36, 10, 10, ink); oval(x, 36, 7, 7, enamel);
    for (let i = 0; i < 3; i++) {
      const u = Math.cos(i * Math.PI / 3) * 6, v = Math.sin(i * Math.PI / 3) * 6;
      line(x - u, 36 - v, x + u, 36 + v, ink, 2);
    }
  }
  ramp(26, 112, 204, 144, '#181510', '#746959');
  box(43, 155, 167, 34, '#aea99b');
  ramp(43, 155, 167, 34, '#32211400', '#33241787');
  for (let y = 161; y < 190; y += 7) box(43, y, 167, 1, '#2d211424');
  for (const x of [32, 211]) {
    line(x, 246, 128, 174, '#d3c9ab66', 2);
    frame(x, 151, 9, 88, '#4c443a');
  }
  box(43, 183, 167, 8, '#993c28');
  for (const x of [41, 102, 163]) {
    const light = g.createRadialGradient(x + 25, 139, 1, x + 25, 139, 32);
    light.addColorStop(0, '#fff1c368'); light.addColorStop(1, '#fff1c300');
    box(x - 7, 128, 64, 45, light);
    box(x, 136, 49, 4, '#fffbe1');
    box(x + 5, 148, 39, 2, '#cecaad');
  }
  for (let i = 0; i < 2; i++) {
    const y = 195 + i * 33;
    for (const x of [54, 87, 120]) {
      oval(x, y, 17, 17, ink);
      oval(x, y, 11, 11, '#a7a599');
      oval(x, y, 8, 8, '#4a4743');
      for (let i = 0; i < 5; i++) {
        const a = i * 2 * Math.PI / 5;
        line(x, y, x + 9 * Math.cos(a), y + 9 * Math.sin(a), '#cbcbc5', 2);
      }
      oval(x, y, 3, 3, '#c1bfb1');
    }
    frame(33, y + 14, 106, 5, '#554b3d');
  }
  frame(156, 189, 56, 47, '#ae4131');
  for (let y = 197; y < 233; y += 9) box(161, y, 45, 3, '#392824');
  for (const x of [155, 205]) box(x, 236, 7, 6, ink);
  for (let x = 143; x < 216; x += 9) {
    line(x, 160, x, 173 + x % 7, '#474843', 3);
    oval(x, 160, 3, 3, '#373434');
  }
  ramp(26, 244, 204, 12, '#1a181680', '#15120f00');
}

// A folded lattice in front of a darkened storefront in the arcade. Two
// alternating rows of joints follow the louvers with no alpha or extra meshes.
function grille(g) {
  const { box, ramp, frame, line } = tools(g);
  ramp(33, 114, 190, 106, '#151918', '#6d604a');
  for (let i = 0; i < 12; i++) {
    const x = 38 + i * 15;
    box(x, 149 + i % 4 * 4, 14, 42, i % 3 ? '#454440' : '#ad8f6b');
    box(x + 2, 164 + i % 4 * 4, 9, 4, enamel);
  }
  box(33, 190, 190, 6, '#6b563d');
  frame(123, 114, 9, 106, '#88725b');
  line(45, 180, 91, 114, '#f5f0df25', 26);
  line(105, 209, 170, 114, '#f5f0df25', 14);
  g.beginPath();
  for (let i = 0; i < 7; i++) {
    const y = 114 + i * 15;
    for (let x = 33 + i % 2 * 12; x <= 223; x += 24) {
      if (x > 33) { g.moveTo(x, y); g.lineTo(x - 12, y + 15); }
      if (x < 211) { g.moveTo(x, y); g.lineTo(x + 12, y + 15); }
    }
  }
  g.lineWidth = 4; g.strokeStyle = '#231f1c'; g.stroke();
  g.lineWidth = 2; g.strokeStyle = '#acaba2'; g.stroke();
  for (const y of [111, 218]) frame(31, y, 194, 5, '#665f56');
  ramp(33, 116, 190, 24, '#1c1714a8', '#1c171400');
}

function fruitStand(g, r) {
  const { box, frame, text, oval, line, ramp } = tools(g);
  frame(21, 23, 214, 39, '#873527');
  text('ORTOFRUTTA', 128, 45, 24, 192, '#fff4dc');
  ramp(26, 92, 204, 164, '#15110e', '#826344');
  for (const x of [46, 152]) {
    ramp(x - 3, 115, 65, 46, '#fff1b555', '#fff1b500');
    box(x, 117, 58, 4, '#ffffd7');
    for (let u = x; u < x + 54; u += 12) {
      line(u, 121, u, 139, '#9b8443', 1.5);
      oval(u, 138, 6, 10, '#bca73c', .3);
      oval(u + 3, 135, 4, 8, '#839242', -.2);
    }
  }
  const colours = ['#ec7b15', '#82a132', '#e8b923', '#ad2922', '#703451', '#638439'];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) {
    const x = 36 + i * 46, y = 161 + j * 34;
    frame(x, y, 43, 22, j ? '#a88352' : '#766348');
    for (let k = 0; k < 5; k++) box(x + 4 + k * 8, y + 6, 4, 10, '#4a3727');
    for (let n = 0; n < 9; n++) {
      const u = x + (n < 4 ? 9 : 5) + n % 5 * 8, v = y + (n < 4 ? -7 : 0) + r() * 3;
      oval(u, v, 5, 5, colours[(i + 2 * j) % colours.length]);
      oval(u, v + 2, 4.6, 2.5, '#2f190c49');
      box(u - 2, v - 3, 3, 2, '#f7ecae92');
    }
    if ((j + i) % 3 === 0) {
      box(x + 8, y + 3, 26, 14, '#f4da86');
      text(['1,50', '2,00', '0,90'][j], x + 21, y + 11, 11, 24, '#432318');
    }
  }
}

// Handstyle loops, short paint runs and a scraped shadow. No copied tags.
export function spray(g, x, y, scale, colour) {
  g.save();
  g.translate(x, y); g.scale(scale, scale); g.transform(1, -.1, -.24, 1, 0, 0);
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-5, 25); g.quadraticCurveTo(49, -18, 23, 41);
  g.quadraticCurveTo(7, 58, 13, 35); g.lineTo(50, 22);
  g.bezierCurveTo(77, -33, 17, 76, 71, 35);
  g.bezierCurveTo(47, 25, 96, -8, 73, 42);
  g.lineTo(101, 9); g.lineTo(83, 49); g.lineTo(123, 22);
  g.moveTo(-4, 64); g.quadraticCurveTo(71, 42, 126, 50);
  g.lineWidth = 8; g.strokeStyle = '#261a1775'; g.stroke();
  g.lineWidth = 4; g.strokeStyle = colour; g.stroke();
  g.fillStyle = colour;
  g.fillRect(23, 39, 1.5, 18); g.fillRect(84, 48, 2, 21);
  g.restore();
}

export function shopBay(g, r, type, colour) {
  const { box, ramp, frame, text, oval } = tools(g);
  frame(18, 66, 220, 194, '#d6d0c2');
  const bottom = type === 'workshop' ? 127 : type === 'market' ? 105 : 256;
  if (type === 'workshop') workshop(g);
  if (type === 'market') fruitStand(g, r);
  roller(g, r, colour, bottom);
  if (type === 'tags') {
    spray(g, 57, 139, 1.16, '#262829');
    spray(g, 144, 186, .48, '#92372d');
  }
  if (type === 'meter') {
    frame(3, 112, 22, 38, '#c3bfb4');
    for (let y = 118; y < 134; y += 4) box(7, y, 14, 2, '#7f7668');
    oval(19, 144, 2, 2, iron);
    for (const x of [9, 17]) box(x, 150, 3, 106, '#827965');
  }
  slats(g, bottom);
  if (type === 'meter') grille(g);
  if (type === 'gate') {
    // A private driveway sign, as seen on Via Pirandello. Paint the symbol
    // directly without adding a font dependency to the painted metal.
    frame(103, 111, 50, 69, '#eeeade');
    box(110, 116, 36, 3, iron);
    oval(128, 141, 20, 20, '#b32c29');
    oval(128, 141, 15, 15, '#344d71');
    tools(g).line(116, 129, 140, 153, '#b32c29', 5);
    box(108, 164, 40, 4, iron);
    box(117, 171, 22, 2, '#796e5f');
  }
  if (type === 'lease') {
    frame(77, 135, 102, 54, '#f4d76e');
    text('AFFITTASI', 128, 152, 19, 93, '#aa2821');
    box(87, 166, 82, 3, '#413633');
    box(102, 174, 52, 3, '#413633');
    for (const x of [78, 167]) box(x, 133, 10, 9, '#d0c6a8bb');
  }
  frame(24, 68, 208, 8, '#53504a');
  ramp(26, 76, 204, 38, '#171210a8', '#17121000');
  if (bottom < 256) {
    ramp(26, bottom, 204, 11, '#100d0b99', '#100d0b00');
    ramp(29, bottom, 28, 256 - bottom, '#161310ad', '#17121000', true);
    ramp(194, bottom, 28, 256 - bottom, '#17121000', '#161310b0', true);
    for (const x of [26, 223]) frame(x, bottom, 7, 256 - bottom, '#6a685d');
  }
}

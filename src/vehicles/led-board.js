// The LED destination board of the player's bus (src/player/vehicle-models.js buildAutobus): amber dots on black, drawn once for each line chosen in the Garage (src/garage/garage.js
// PARTS 'line') and shared by every bus that shows it, the player's and the remote players'. Nothing is done per frame: it is a texture on a few quads of the model.
//   ledBoard(ref, to) -> a MeshBasicMaterial (its own light, not tone mapped: the board glows at night as the traffic's does)
//   LED.COLS x LED.ROWS dots; the line's number, twice the size, stands in the first LED.NUM columns (the board on the tail shows only those)
// The letters are the 5 x 7 matrix of the real boards. A destination that fits at twice the size is drawn so; one of two words goes on two rows; else one small row.
import * as THREE from 'three';

export const LED = { COLS: 136, ROWS: 18, NUM: 38, CELL: 3 };
// 5 x 7 glyphs: a character, then its seven rows as two hex digits each (bit 4 is the left column)
const FONT = Object.fromEntries(('00e11131519110e 1040c040404040e 20e11010204081f 31f02040201110e 402060a121f0202 51f101e0101110e 60608101e11110e 71f010204080808 80e11110e11110e 90e11110f01020c '
  + 'A0e1111111f1111 B1e11111e11111e C0e11101010110e D1c12111111121c E1f10101e10101f F1f10101e101010 G0e11101711110f H1111111f111111 I0e04040404040e J0702020202120c K11121418141211 '
  + 'L1010101010101f M111b1515111111 N11111915131111 O0e11111111110e P1e11111e101010 Q0e11111115120d R1e11111e141211 S0f10100e01011e T1f040404040404 U1111111111110e V11111111110a04 '
  + 'W1111111515150a X11110a040a1111 Y1111110a040404 Z1f01020408101f .00000000000c0c -0000001f000000 \'04040800000000').split(' ').map(s => [s[0], Array.from({ length: 7 }, (_, i) => parseInt(s.substr(1 + i * 2, 2), 16))]));
const width = (text, k) => text.length * 6 * k - k;

// the lit dots of a board, as a Uint8Array of COLS x ROWS (also what tools/tests/garage-line.mjs reads)
export function ledDots(ref, to) {
  const { COLS, ROWS, NUM } = LED, on = new Uint8Array(COLS * ROWS);
  const put = (text, x0, y0, k) => { for (let i = 0; i < text.length; i++) { const g = FONT[text[i]]; if (!g) continue;
    for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (g[r] >> (4 - c) & 1) for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) {
      const x = x0 + (i * 6 + c) * k + dx, y = y0 + r * k + dy; if (x >= 0 && x < COLS && y >= 0 && y < ROWS) on[y * COLS + x] = 1; } } };
  ref = String(ref || '').toUpperCase().slice(0, 3); to = String(to || '').toUpperCase().trim();
  put(ref, Math.max(1, (NUM - 2 - width(ref, 2)) >> 1), 2, 2);
  const x0 = NUM + 2, room = COLS - x0 - 1, mid = w => x0 + Math.max(0, (room - w) >> 1);
  if (width(to, 2) <= room) put(to, mid(width(to, 2)), 2, 2);
  else {
    const words = to.split(' '), cut = words.length > 1 ? words.map((_, i) => i).slice(1).sort((a, b) => Math.abs(words.slice(0, a).join(' ').length - to.length / 2) - Math.abs(words.slice(0, b).join(' ').length - to.length / 2))[0] : 0;
    const a = words.slice(0, cut).join(' '), b = words.slice(cut).join(' ');
    if (cut && width(a, 1) <= room && width(b, 1) <= room) { put(a, mid(width(a, 1)), 1, 1); put(b, mid(width(b, 1)), 10, 1); }
    else put(to, mid(width(to, 1)), 5, 1);
  }
  return on;
}

// One central diode with a softer amber halo behind smoked glass. The 3×3
// footprint leaves room for mipmaps inside the old 4×4, single-level budget.
function boardTexture(on) {
  const { COLS, ROWS, CELL } = LED;
  const w = COLS * CELL, h = ROWS * CELL, data = new Uint8Array(w * h * 4);
  const amber = [[78, 46, 9], [255, 165, 18], [255, 225, 123]];
  for (let y = 0; y < h; y++) {
    const glass = Math.round(12 * (1 - y / h) ** 3);
    // DataTexture rows start at the bottom, ledDots starts at the top.
    let p = (h - y - 1) * w * 4;
    const row = Math.floor(y / CELL) * COLS;
    for (let x = 0; x < w; x++) {
      const lit = on[row + Math.floor(x / CELL)];
      const weight = Number(x % CELL === 1) + Number(y % CELL === 1);
      data[p++] = lit ? amber[weight][0] : 6 + weight * 9 + glass;
      data[p++] = lit ? amber[weight][1] : 8 + weight * 6 + glass;
      data[p++] = lit ? amber[weight][2] : 10 + weight * 2 + glass;
      data[p++] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

const boards = new Map();
export function ledBoard(ref, to) {
  const key = ref + '|' + to;
  if (boards.has(key)) return boards.get(key);
  const m = new THREE.MeshBasicMaterial({ map: boardTexture(ledDots(ref, to)), toneMapped: false });
  m.name = 'bus-led-' + ref;
  m.userData.noShadow = true;
  boards.set(key, m);
  return m;
}

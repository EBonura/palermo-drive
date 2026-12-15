// Existing 256 px roof atlas. Match the original neutral bases for the
// orthophoto tint, and fit whole courses across each repeating interval.
// Coppi reference: https://www.suitettidibalarm.it/stanza-araba.html
import { tools } from './shopfronts.js';

export function coppi(g, r, colours) {
  // A 2.63 m tile spans ten channels. Dark valleys sit below half-round
  // covers, whose weather lips step over the course underneath.
  const { box } = tools(g), pitch = 256 / 10, row = 32;
  for (let i = 0; i < 10; i++) {
    const x = i * pitch;
    const curve = g.createLinearGradient(x, 0, x + pitch, 0);
    curve.addColorStop(0, '#30160524');
    curve.addColorStop(.17, '#1c100a62');
    curve.addColorStop(.24, '#ffe5c627');
    curve.addColorStop(.42, '#fff4cb5c');
    curve.addColorStop(.67, '#3f15091c');
    curve.addColorStop(.8, '#2e150655');
    curve.addColorStop(1, '#30160524');
    for (let y = 0; y < 256; y += row) {
      box(x, y, pitch + 1, row, colours[(r() * colours.length) | 0]);
      box(x, y, pitch, row, curve);
      box(x, y, pitch, 3, '#27130b61');
      const cx = x + pitch / 2;
      g.beginPath();
      g.moveTo(x + 5, y + row - 4);
      g.quadraticCurveTo(cx, y + row - 10, x + pitch - 5, y + row - 4);
      g.strokeStyle = '#ffe8b864'; g.lineWidth = 2; g.stroke();
      g.beginPath();
      g.moveTo(x + 5, y + row - 1);
      g.quadraticCurveTo(cx, y + row - 7, x + pitch - 5, y + row - 1);
      g.strokeStyle = '#2b120f98'; g.lineWidth = 3; g.stroke();
      for (let j = 0; j < 4; j++) box(x + r() * 22, y + r() * 27, 2, 1 + r() * 3, '#ffebca36');
    }
  }
}

export function seamRoof(g, r, softNoise) {
  const { box, ramp, oval } = tools(g);
  box(0, 0, 256, 256, '#adb0ae');
  // Zinc sheets with bent standing ribs and lapped ends.
  for (let y = 0; y < 256; y += 16) {
    ramp(0, y, 256, 4, '#f0efeb', '#b9bdba');
    ramp(0, y + 4, 256, 5, '#5d615f', '#a6aaa7');
    box(0, y + 9, 256, 7, '#bac0bc');
  }
  softNoise(g, r, 6, '255,255,250', .2);
  softNoise(g, r, 8, '110,70,44', .22);
  softNoise(g, r, 12, '40,40,40', .2);
  for (const x of [0, 128]) {
    box(x, 0, 2, 256, '#373a3868'); box(x + 2, 0, 2, 256, '#ffffee47');
    for (let y = 2; y < 256; y += 32) {
      if (r() < .52) ramp(x + 6, y - 1, 10 + r() * 31, 4, '#89472489', '#8c522700', true);
      oval(x + 6, y, 2, 2, '#514f48');
      oval(x + 5.5, y - .5, 1, 1, '#e9e8d4');
    }
  }
}

export function terraceJoints(g, r, pitch, membrane = false) {
  const { box, ramp } = tools(g);
  for (let x = 0; x < 256; x += pitch) {
    // Offset the short joins on neighbouring rolls of membrane.
    const step = membrane ? 256 : pitch;
    for (let y = membrane ? 32 + ((x / pitch) % 2) * 128 : 0; y < 256; y += step) {
      box(x, y, pitch, 2, '#422c193b');
      box(x, y + 2, pitch, 1.5, '#fff5d37c');
      ramp(x, y + 3, pitch, pitch * .19, '#704e2e27', '#6c502b00');
      if (!membrane) {
        const span = pitch * .56;
        ramp(x, y, pitch, pitch, '#fffff117', '#27160413');
        box(x + 2, y + pitch - 3, span * r(), 2, '#54452724');
      }
    }
    box(x, 0, 2, 256, '#281e163c');
    box(x + 2, 0, 1.5, 256, '#fff6df68');
    if (membrane) {
      ramp(x + 3, 0, 11, 256, '#231e1b6b', '#211c1800', true);
      box(x + 15, 0, 1, 256, '#d6cab83d');
    }
  }
}

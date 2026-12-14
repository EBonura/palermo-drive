// A single opaque layer in the wall atlas. Neutral values take the existing
// metal/plastic tints and keep the window lighting shader off these surfaces.
// Palermo blue drums https://palermo.repubblica.it/cronaca/2024/04/14/news/emergenza_siccita_caccia_serbatoio_impianto_palermo_agrigento-422524860/
// Sicilian solar collector https://www.trenergia.com/solare-termico-a-san-vito-lo-capo-1693581248/
import { tools } from './shopfronts.js';

const region = (x, y, w, h) => [(x + 3) / 256, 1 - (y + h - 3) / 256, (x + w - 3) / 256, 1 - (y + 3) / 256];
export const ROOF_UV = {
  upright: region(0, 0, 128, 116),
  horizontal: region(128, 0, 128, 116),
  collector: region(0, 116, 128, 140),
  lid: region(128, 116, 68, 68),
  end: region(128, 184, 68, 68),
  door: region(196, 116, 60, 140),
};

export function paintRoofKit(g, r) {
  const { box, frame, oval, ramp, line } = tools(g);
  box(0, 0, 256, 256, '#dddcd9');
  // Ribbed cistern body. The rim and the bottom darken where the
  // polyethylene curves back in, extending across all six faces.
  ramp(0, 0, 128, 116, '#fffcf7', '#c9cac7');
  for (const y of [5, 21, 44, 67, 90, 104]) {
    ramp(0, y, 128, 6, '#fffffe', '#888886');
    box(0, y + 6, 128, 2, '#6f706f');
  }
  // The horizontal tank is unrolled lengthwise. Bands and seams line up
  // across the cylinder's full circumference.
  ramp(128, 0, 128, 116, '#f0efe9', '#bebfbc', true);
  for (const x of [134, 156, 223, 245]) {
    ramp(x, 0, 7, 116, '#f9f9f6', '#737370', true);
    box(x + 6, 0, 2, 116, '#4d4d49');
  }
  box(128, 56, 128, 2, '#aaaaa6');
  // Top and end caps with a central coupling and concentric moulding.
  for (const y of [150, 218]) {
    for (const [radius, c] of [[31, '#868680'], [29, '#fafaf7'], [26, '#d3d1ca'], [19, '#c0c0bd'], [17, '#dededb']])
      oval(162, y, radius, radius, c);
    const size = y === 150 ? 13 : 6;
    oval(163, y + 2, size, size, '#40413e');
    oval(162, y, size, size, '#777875');
    oval(162, y, size - 3, size - 3, '#535452');
    box(162 - size / 2, y - 1, size, 2, '#a8a6a2');
  }
  // Metal casotto door with a small bank of weather louvres.
  frame(198, 118, 56, 136, '#888887');
  frame(202, 122, 48, 128, '#e2dfdc');
  for (let y = 132; y < 164; y += 5) {
    box(209, y, 34, 4, '#7c7b76'); box(209, y, 34, 1, '#fffefa');
  }
  frame(237, 186, 6, 14, '#888781'); box(231, 189, 12, 3, '#e7e6dd');
  box(204, 238, 43, 9, '#92928e');
  for (let i = 0; i < 100; i++) box(205 + r() * 40, 210 + r() * 34, 1, 1 + r() * 4, '#72513d45');
  // Twin flat plates with vertical absorber strips, clear glazing and
  // aluminium frames. The coloured absorber belongs in the texture so
  // that the metal edging stays bright alongside the dark panels.
  frame(1, 117, 126, 138, '#bfc1bd');
  for (const x of [7, 67]) {
    ramp(x, 122, 54, 126, '#6e8483', '#233a3b');
    for (let u = x + 5; u < x + 53; u += 7) {
      box(u, 122, 2, 126, '#141a1c9c'); box(u + 2, 122, 1, 126, '#e8ede736');
    }
    for (const y of [127, 239]) box(x, y, 54, 3, '#364244');
    line(x + 4, 186, x + 50, 150, '#f2ffe91b', 11);
    line(x + 5, 202, x + 48, 169, '#f2ffe91b', 3);
  }
}

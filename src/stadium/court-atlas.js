// Neutral linear albedo under the baked aerial colours. All sports areas
// share one small texture. The white swatch leaves paint and steel intact.
import * as THREE from 'three';
import { freeCanvas } from '../render/texture-engine.js';
import { rng } from '../core/core.js';

export const COURT_UV = {
  grass: [3, 3, 250, 118], synthetic: [259, 3, 250, 118],
  court: [3, 131, 186, 82], dirt: [195, 131, 186, 82],
  track: [388, 131, 120, 82],
  net: [5, 252, 366, -26],
};

export function courtAtlas() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 256;
  const paint = g => {   // (again after a lost context)
  const rand = rng(10918);
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 256);
  const grain = document.createElement('canvas');
  grain.width = grain.height = 128;
  const ctx = grain.getContext('2d'), img = ctx.createImageData(128, 128);
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = rand() * 72;
  ctx.putImageData(img, 0, 0);
  const noise = g.createPattern(grain, 'repeat');
  for (const kind of ['grass', 'synthetic', 'court', 'dirt']) {
    const [x, y, w, h] = COURT_UV[kind];
    g.save(); g.translate(x, y); g.beginPath(); g.rect(-3, -3, w + 6, h + 6); g.clip();
    const turf = kind === 'grass' || kind === 'synthetic';
    if (turf) {
      const pitch = w / (kind === 'grass' ? 14 : 10);
      for (let u = 0; u < w - .01; u += 2 * pitch) {
        g.fillStyle = kind === 'grass' ? '#c7d6c2' : '#d6e2dd'; g.fillRect(u, -3, pitch, h + 6);
        g.fillStyle = 'rgba(53,62,49,.16)'; g.fillRect(u + 1, 0, .75, h);
      }
    }
    // Wear behind the baselines or in the goal mouths.
    for (const side of [-1, 1]) {
      const cx = w * (.5 + side * (turf ? .48 : .36));
      g.fillStyle = 'rgba(143,113,90,.23)';
      for (let k = 0; k < 120; k++) {
        const px = cx + (rand() + rand() - 1) * 16, py = h * (.5 + (rand() - .5) * (turf ? .2 : .52));
        g.fillRect(px, py, rand() * 4, 1 + rand() * 2);
      }
    }
    g.strokeStyle = 'rgba(50,47,38,.19)'; g.lineWidth = turf ? 3 : 6; g.strokeRect(0, 0, w, h);
    g.globalAlpha = kind === 'dirt' ? .95 : .55;
    g.fillStyle = noise; g.fillRect(-3, -3, w + 6, h + 6);
    g.scale(4, 3); g.fillRect(-1, -1, w / 4 + 2, h / 3 + 2);
    g.restore();
  }
  // Groomed sand, with long curved traces following the track rather
  // than crossing it as the straights meet the two bends.
  g.fillStyle = noise; g.fillRect(385, 128, 127, 88);
  for (let y = 132; y < 214; y += 3) {
    g.fillStyle = rand() > .5 ? 'rgba(83,44,9,.15)' : 'rgba(255,255,255,.2)';
    g.fillRect(385, y, 127, 1 + rand());
  }
  g.fillStyle = 'rgba(110,70,36,.25)';
  for (const y of [134, 139, 148, 153, 201, 206]) g.fillRect(385, y, 127, 1.5);
  // Open netting with a solid white tape on top. Transparent gutters
  // prevent the adjacent swatch bleeding into the net at the next mip.
  g.clearRect(0, 220, 385, 36);
  g.fillStyle = '#626768';
  for (let u = 5; u <= 371; u += 3) g.fillRect(u, 226, 1, 26);
  for (let v = 228; v <= 252; v += 3) g.fillRect(5, v, 366, 1);
  g.fillStyle = '#fff'; g.fillRect(5, 225, 366, 3);
  };
  paint(cv.getContext('2d'));
  const map = new THREE.CanvasTexture(cv);
  map.flipY = false;
  return freeCanvas(map, paint, false);
}

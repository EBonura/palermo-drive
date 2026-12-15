// One baked pitch per venue. Distances in metres in the pitch's own frame.
// References for pitch colour and the numbered finish at the Palme:
// https://forzapalermo.it/amici-rosanero-lettera-al-comune-e-al-palermo-il-barbera-ha-troppi-problemi
// https://www.onyourmarks.it/iapichino-palermo-26-maggio-2024
// The ground texture includes the paint, so lines cannot float or z-fight.
import { rng } from '../core/core.js';

export function pitchPaint(g, w, h, spanX, spanZ, length, width, apron) {
  const x = length / 2, z = width / 2, rand = rng(3243);
  g.save();
  g.translate(w / 2, h / 2);
  g.scale(w / spanX, h / spanZ);
  g.fillStyle = apron ? '#ab5546' : '#527e39';
  g.fillRect(-spanX / 2, -spanZ / 2, spanX, spanZ);
  if (apron) {
    g.fillStyle = '#396734';
    g.fillRect(-x - 5, -z - 3, length + 10, width + 6);
    g.strokeStyle = 'rgba(239,212,180,.45)'; g.lineWidth = .18;
    g.strokeRect(-x - 5.5, -z - 3.5, length + 11, width + 7);
    // Expansion joints and drainage covers in the red perimeter path.
    for (const s of [-1, 1]) {
      for (let k = -36; k <= 36; k += 6) {
        g.fillStyle = 'rgba(85,43,33,.33)'; g.fillRect(s * (x + 6), k, s * 20, .13);
        g.fillStyle = '#6b5747'; g.fillRect(s * (x + 6), k, s * .45, .8);
      }
    }
  }
  for (let k = 0; k < 16; k++) {
    const left = -x + k * length / 16;
    g.fillStyle = k % 2 ? '#558e42' : '#447f3e';
    g.fillRect(left, -z - 1, length / 16 + .12, width + 2);
    g.fillStyle = 'rgba(27,54,13,.11)';
    for (const offset of [.45, 1.8]) g.fillRect(left + offset, -z - 1, .17, width + 2);
  }
  // Repairs, sprinkler patches and worn goalmouths under the whitewash.
  function worn(u, v, rx, rz, colour) {
    g.save(); g.translate(u, v); g.scale(rx, rz);
    const fade = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    fade.addColorStop(0, colour); fade.addColorStop(1, 'rgba(155,154,73,0)');
    g.fillStyle = fade; g.fillRect(-1, -1, 2, 2); g.restore();
  }
  for (let i = 0; i < 75; i++) worn((rand() - .5) * length, (rand() - .5) * width, 2 + rand() * 9, 2 + rand() * 5, 'rgba(186,180,80,.17)');
  for (const s of [-1, 1]) {
    worn(s * (x - 1.6), 0, 3.2, 6.2, 'rgba(171,141,83,.83)');
    worn(s * (x - 11), 0, 1.5, 1.7, 'rgba(171,141,83,.67)');
  }
  const grain = document.createElement('canvas');
  grain.width = grain.height = 128;
  const ctx = grain.getContext('2d'), image = ctx.createImageData(128, 128);
  for (let i = 0; i < image.data.length; i += 4) {
    const v = rand() > .5 ? 218 : 18;
    image.data[i] = v; image.data[i + 1] = v; image.data[i + 2] = v * .64;
    image.data[i + 3] = rand() * 34;
  }
  ctx.putImageData(image, 0, 0);
  g.save(); g.resetTransform(); g.fillStyle = g.createPattern(grain, 'repeat'); g.fillRect(0, 0, w, h);
  g.scale(4, 3); g.globalAlpha = .68; g.fillRect(0, 0, w / 4, h / 3); g.restore();
  g.fillStyle = g.strokeStyle = '#edf2e4';
  g.lineWidth = Math.max(.34, spanX / w * 1.6);
  g.strokeRect(-x, -z, length, width);
  g.beginPath(); g.moveTo(0, -z); g.lineTo(0, z); g.stroke();
  function arc(u, v, r, a = 0, b = 2 * Math.PI) { g.beginPath(); g.arc(u, v, r, a, b); g.stroke(); }
  arc(0, 0, 9.15); arc(0, 0, .21);
  const a = Math.acos(5.5 / 9.15);
  for (const s of [-1, 1]) {
    g.save(); g.scale(s, 1);
    g.strokeRect(-x, -20.16, 16.5, 40.32);
    g.strokeRect(-x, -9.16, 5.5, 18.32);
    arc(11 - x, 0, 9.15, -a, a); arc(11 - x, 0, .21);
    arc(-x, -z, 1, 0, Math.PI / 2); arc(-x, z, 1, -Math.PI / 2, 0);
    g.restore();
  }
  g.restore();
}

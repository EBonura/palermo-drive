// One-time sprite art. Keep the shapes legible against lit façades and dark roads.
import * as THREE from 'three';

function tile(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function disc(g, x, y, r, ink) {
  g.fillStyle = ink; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
}

export const alertMap = () => tile(64, 64, g => {
  disc(g, 32, 32, 31, '#3a0d12');
  disc(g, 32, 32, 27, '#ffe8d5');
  const red = g.createLinearGradient(0, 7, 0, 57);
  red.addColorStop(0, '#ff5437'); red.addColorStop(1, '#c81721');
  disc(g, 32, 32, 25, red);
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(26, 14); g.lineTo(38, 14);
  g.lineTo(35.5, 37); g.lineTo(28.5, 37); g.fill();
  disc(g, 32, 45, 5, '#fff');
});

export const hazardMap = () => tile(32, 32, g => {
  const glow = g.createRadialGradient(16, 16, 1, 16, 16, 16);
  glow.addColorStop(0, '#fff'); glow.addColorStop(.3, '#ffffffb8');
  glow.addColorStop(.6, '#ffffff3b'); glow.addColorStop(1, '#ffffff00');
  g.fillStyle = glow; g.fillRect(0, 0, 32, 32);
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(8, 13, 16, 6, 2); g.fill();
});

export const pintMap = () => tile(64, 96, g => {
  g.strokeStyle = '#392717'; g.lineJoin = 'round'; g.lineWidth = 3;
  g.fillStyle = '#dde3d9cb'; g.beginPath(); g.moveTo(9, 18); g.lineTo(55, 18);
  g.lineTo(48, 91); g.lineTo(16, 91); g.closePath(); g.fill(); g.stroke();
  const beer = g.createLinearGradient(12, 0, 52, 0);
  for (const [i, c] of [[0, '#83441a'], [.2, '#ec9615'], [.52, '#ffc637'], [.83, '#dd7511'], [1, '#743417']]) beer.addColorStop(i, c);
  g.fillStyle = beer; g.beginPath(); g.moveTo(12, 25); g.lineTo(52, 25);
  g.lineTo(46, 84); g.lineTo(18, 84); g.closePath(); g.fill();
  let seed = 37;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 33; i++) disc(g, 21 + rand() * 22, 32 + rand() * 50, .45 + rand() * .7, '#ffefadb5');
  g.fillStyle = '#ffe7ad'; g.beginPath(); g.ellipse(32, 22, 22, 9, 0, 0, 7); g.fill();
  for (const [x,y,r] of [[17,18,9],[28,14,11],[41,16,10],[49,19,7],[18,26,4]]) disc(g,x,y,r,'#fff9dc');
  g.strokeStyle = '#ffffffac'; g.lineWidth = 3; g.beginPath(); g.moveTo(17, 28); g.lineTo(22, 79); g.stroke();
  g.fillStyle = '#fff9ec'; g.fillRect(20, 86, 25, 2);
});

export function cameraLabel(name) {
  return tile(512, 80, g => {
    g.fillStyle = 'rgba(13,7,10,.88)'; g.beginPath(); g.roundRect(2, 6, 508, 68, 34); g.fill();
    g.strokeStyle = '#ffd4e444'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#f5a9c9'; g.beginPath(); g.roundRect(22, 28, 29, 24, 5); g.fill();
    g.beginPath(); g.moveTo(54, 35); g.lineTo(64, 28); g.lineTo(64, 52); g.lineTo(54, 45); g.fill();
    disc(g, 36, 40, 6, '#28131e');
    g.fillStyle = '#fff'; g.font = '700 42px "Barlow Condensed","Arial Narrow",system-ui,sans-serif';
    g.textBaseline = 'middle'; g.textAlign = 'center';
    g.fillText(name.toUpperCase(), 280, 42, 402);
  });
}

// Unfenestrated 4 m bays are chosen independently by the wall shader, even
// vertically. Keep all hard-edged repairs inside the tile. Only the ground
// family can rely on a common sill height. Leave the generic soffit/window
// return material free of recognisable features.
export function skim(g, r) {
  // A fine, broken float texture under the per-building colour.
  for (let i = 0; i < 220; i++) {
    g.fillStyle = i & 1 ? '#ffffee26' : '#6f584312';
    g.fillRect(10 + r() * 222, 4 + r() * 248, 1 + 12 * r(), .5 + 1.4 * r());
  }
}

function patch(g, r, x, y, w, h, masonry) {
  g.save();
  g.beginPath();
  for (let i = 0; i < 44; i++) {
    const angle = i * Math.PI / 22, size = .6 + .4 * r();
    g.lineTo(x + w * size * Math.cos(angle), y + h * size * Math.sin(angle));
  }
  g.closePath();
  g.strokeStyle = '#fff7d85c'; g.lineWidth = 3; g.stroke();
  g.clip();
  g.fillStyle = masonry ? '#b69670' : '#81776654'; g.fill();
  if (masonry) {
    // A break in the old limewash reveals small honey-coloured blocks.
    for (let j = 0; j < 2 * h; j += 14) {
      for (let i = j % 28 ? -16 : 0; i < 2 * w; i += 33) {
        g.fillStyle = r() < .5 ? '#dbc39c' : '#cfb48d';
        g.fillRect(x - w + i, y - h + j, 32, 13);
        g.fillStyle = '#fff2d581'; g.fillRect(x - w + i, y - h + j, 32, 1);
      }
    }
  }
  g.strokeStyle = '#47372863'; g.lineWidth = 2; g.stroke();
  g.translate(0, 2); g.strokeStyle = '#57443741'; g.stroke();
  g.restore();
  for (let i = 0; i < 58; i++) {
    g.fillStyle = i & 1 ? '#826b524c' : '#fff5db5c';
    g.fillRect(x + (r() * 2 - 1) * w, y + (r() * 2 - 1) * h, 1 + r() * 4, 1 + r() * 2);
  }
}

function hatch(g, x, y, w, h, louvres) {
  g.fillStyle = '#54433170'; g.fillRect(x + 3, y + 5, w, h);
  g.fillStyle = '#665e52'; g.fillRect(x - 1, y - 1, w + 2, h + 2);
  g.fillStyle = '#eee8d8'; g.fillRect(x, y, w, h);
  g.fillStyle = louvres ? '#403e37' : '#b5afa1'; g.fillRect(x + 2, y + 2, w - 3, h - 3);
  if (louvres) {
    g.fillStyle = '#a09681';
    for (let j = 4; j < h - 2; j += 4) g.fillRect(x + 2, y + j, w - 3, 1.5);
  } else {
    g.fillStyle = '#ddd9cc'; g.fillRect(x + 4, y + 4, w - 8, h - 8);
    g.fillStyle = '#70685a'; g.fillRect(x + w - 9, y + h * .52, 3, 4);
    g.fillStyle = '#625949'; g.fillRect(x + 9, y + 10, 12, 5);
    g.fillStyle = '#a39b89'; g.fillRect(x + 2, y + 9, 3, 5); g.fillRect(x + 2, y + h - 13, 3, 5);
  }
}

export function groundRender(g, r, index) {
  skim(g, r);
  // Recessed joint at the cap of the splash course, common to all six bays.
  g.fillStyle = '#57493934'; g.fillRect(0, 197, 256, 59);
  g.fillStyle = '#fff5e187'; g.fillRect(0, 194, 256, 2);
  g.fillStyle = '#483a2e61'; g.fillRect(0, 196, 256, 2);
  for (let x = 0; x < 256; x += 64) {
    g.fillStyle = '#56433350'; g.fillRect(x, 198, 1, 58);
    g.fillStyle = '#fff8e334'; g.fillRect(x + 1, 198, 1, 58);
    g.fillStyle = r() < .5 ? '#66503d10' : '#eee0c716'; g.fillRect(x + 2, 199, 62, 57);
  }
  for (let i = 0; i < 88; i++) {
    g.fillStyle = i % 4 ? '#48352729' : '#e2dcc64d';
    g.fillRect(r() * 252, 253 - r() * 13, 1 + r() * 4, 1 + r() * 4);
  }
  if (index === 0) hatch(g, 49, 140, 35, 43, false);
  if (index === 2) hatch(g, 157, 206, 48, 22, true);
  if (index === 4) patch(g, r, 152, 173, 37, 18, false);
}

export function flankRender(g, r, index, historic) {
  skim(g, r);
  // Thin, sun-bleached lime repair and its rain shadows. Avoid strong bands:
  // the upper wall can span several floors or just a narrow parapet.
  const x = 47 + r() * 127, y = 35 + r() * 92, w = 26 + r() * 52;
  g.fillStyle = index % 2 ? '#fffdf022' : '#76644d14';
  g.fillRect(x, y, w, 28 + r() * 63);
  for (let i = 0; i < 14; i++) {
    g.fillStyle = i % 2 ? '#fffdf02a' : '#7b6b5810';
    g.fillRect(x + r() * w, y + r() * 35, 1 + r() * 4, 7 + r() * 70);
  }
  if (index === 1 || (historic && index === 4)) patch(g, r, x + 10, y + 25, 36, 29, historic);
}

export function hedge(g, r) {
  // Galvanised highlights on the dark ironwork behind a clipped hedge.
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = '#322c29'; g.fillRect(0, 15, 256, 7); g.fillRect(0, 68, 256, 5);
  for (let x = 3; x < 256; x += 8) {
    g.fillStyle = '#372e28'; g.fillRect(x, 19, 3, 160);
    g.fillStyle = '#84796b'; g.fillRect(x, 22, 1, 46);
  }
  g.fillStyle = '#94897c'; g.fillRect(0, 15, 256, 2); g.fillRect(0, 68, 256, 1);
  g.fillStyle = '#283b20'; g.fillRect(0, 104, 256, 94);
  const palette = ['#2b441f', '#405927', '#5a7634', '#7e9041', '#96a857'];
  for (let i = 0; i < 135; i++) {
    const x = r() * 256, y = 89 + r() * 100, size = 6 + r() * 10;
    const k = Math.floor((190 - y) / 54 + r());
    for (const dx of [x, x < 128 ? x + 256 : x - 256]) {
      if (dx < -20 || dx > 276) continue;
      g.fillStyle = palette[k]; g.beginPath(); g.arc(dx, y, size, 0, 2 * Math.PI); g.fill();
      g.fillStyle = palette[k + 1]; g.fillRect(dx - 3, y - size + 1, 6, 4);
    }
  }
  for (let i = 0; i < 490; i++) {
    const x = r() * 253, y = 104 + r() * 86;
    g.fillStyle = palette[Math.floor((190 - y) / 52 + r() * 3)]; g.fillRect(x, y, 2 + r() * 3, 2);
  }
  g.fillStyle = '#c3bba8'; g.fillRect(0, 196, 256, 60);
  g.fillStyle = '#ebe3cf'; g.fillRect(0, 188, 256, 9);
  g.fillStyle = '#63534672'; g.fillRect(0, 197, 256, 4);
  for (let x = 0; x < 256; x += 64) g.fillRect(x, 188, 1, 68);
  for (let i = 0; i < 120; i++) g.fillRect(r() * 256, 236 + r() * 20, 1 + r() * 2, 2);
}

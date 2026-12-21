// Permanent fittings from the pub's reference photos. All wood, masonry
// and metal go into the room batch. Only the printed details use canvases.
const dark = '#21141a';
const pi = Math.PI;

export function terracotta(g, rand) {
  g.fillStyle = '#422626';
  g.fillRect(0, 0, 512, 1024);
  g.save();
  g.translate(256, 512);
  g.scale(512 / 5.6, 1024 / 12.2);
  g.rotate(pi / 4);
  for (let i = -17; i < 17; i++)
    for (let j = -17; j < 17; j++) {
      const x = i * 0.4,
        y = j * 0.4;
      g.fillStyle = ['#8e5035', '#824432', '#854630', '#78402e', '#944f32'][Math.floor(rand() * 5)];
      g.fillRect(x, y, 0.385, 0.385);
      g.fillStyle = '#ffc87c42';
      g.fillRect(x, y, 0.385, 0.009);
      for (let k = 0; k < 18; k++) {
        g.fillStyle = k % 2 ? '#ffe4b010' : '#230b1118';
        g.fillRect(x + rand() * 0.34, y + rand() * 0.36, rand() * 0.06, 0.013);
      }
    }
  g.restore();
  const shade = g.createRadialGradient(226, 510, 45, 226, 510, 610);
  shade.addColorStop(0, '#fa763013');
  shade.addColorStop(0.58, '#25071256');
  shade.addColorStop(1, '#180917b0');
  g.fillStyle = shade;
  g.fillRect(0, 0, 512, 1024);
  const pool = g.createRadialGradient(220, 57, 6, 220, 57, 180);
  pool.addColorStop(0, '#ff85294a');
  pool.addColorStop(1, '#ff852900');
  g.fillStyle = pool;
  g.fillRect(0, 0, 512, 300);
  for (const [x, y] of [
    [0.48, -3.65],
    [0.48, -2.52],
    [0.48, 1.65],
    [-0.29, -7.17],
    [1.1, -5.75],
  ]) {
    const u = ((x + 2.8) * 512) / 5.6,
      v = ((y + 7.4) * 1024) / 12.2;
    const shadow = g.createRadialGradient(u, v, 4, u, v, 53);
    shadow.addColorStop(0, '#180818be');
    shadow.addColorStop(1, '#18081800');
    g.fillStyle = shadow;
    g.fillRect(u - 53, v - 53, 106, 106);
  }
  g.fillStyle = '#13071392';
  g.fillRect(351, 230, 161, 620);
  g.fillRect(0, 300, 90, 570);
}

function emblem(g) {
  g.translate(220, 143);
  g.fillStyle = '#931421';
  g.shadowColor = '#30131994';
  g.shadowOffsetY = 6;
  g.shadowBlur = 5;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = 0.84 + i * 0.694;
    for (const [offset, r] of [
      [-0.32, 92],
      [-0.16, 124],
      [0.16, 124],
      [0.32, 92],
    ]) {
      g.lineTo(Math.cos(angle + offset) * r * 1.15, Math.sin(angle + offset) * r);
    }
  }
  g.lineTo(113, -16);
  g.lineTo(252, 0);
  g.lineTo(253, 27);
  g.lineTo(96, 22);
  g.arc(0, 0, 97, 0.22, 0.55);
  g.fill();
  g.shadowBlur = g.shadowOffsetY = 0;
  g.strokeStyle = '#edc396';
  g.lineWidth = 7;
  g.beginPath();
  for (let i = 0; i < 100; i++) {
    const a = 0.45 + i * 0.063,
      r = 76 - i * 0.66;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.stroke();
}

function stickerDoor(g, w, h, rand) {
  g.fillStyle = '#e2a358';
  g.fillRect(0, 0, w, h);
  for (const [top, height] of [
    [45, h * 0.49],
    [h * 0.6, h * 0.33],
  ]) {
    g.fillStyle = '#a76031';
    g.fillRect(39, top, 434, height);
    g.fillStyle = '#fccc72';
    g.fillRect(44, top + 6, 429, height - 4);
    g.fillStyle = '#bb7336';
    g.fillRect(44, top + 6, 424, height - 11);
  }
  for (let i = 0; i < 24; i++) {
    g.save();
    g.translate(101 + rand() * 310, 87 + rand() * 350);
    g.rotate(rand() - 0.5);
    const bg = i % 4;
    g.fillStyle = [dark, '#f2ce90', '#8e2024', '#4a5152'][bg];
    g.fillRect(-33, -16, 66, 32);
    g.fillStyle = bg === 1 ? dark : '#fce3b2';
    g.font = 'bold 21px monospace';
    g.fillText(['NOISE', 'PD', 'LIVE', '666', 'K'][i % 5], -28, 7);
    g.restore();
  }
  g.fillStyle = dark;
  g.fillRect(156, 206, 200, 97);
  g.fillStyle = '#fff6cf';
  g.font = 'bold 84px sans-serif';
  g.textAlign = 'center';
  g.fillText('WC', 256, 286);
  for (let i = 0; i < 3; i++) {
    g.save();
    g.translate(150 + rand() * 210, 630 + rand() * 120);
    g.rotate(rand() - 0.5);
    g.strokeStyle = '#391c1c99';
    g.lineWidth = 4;
    g.beginPath();
    for (let k = 0; k < 13; k++) g.lineTo(rand() * 105 - 55, rand() * 126 - 63);
    g.stroke();
    g.restore();
  }
}

export function passage({ box, panel, rand, print, scratch }) {
  // The lintel is above the camera. The red vestibule is a real extension
  // behind it, so the fridge and WC shift in parallax walking down the aisle.
  for (const s of [-1, 1]) {
    box(s * 2, 1.8, -4.8, 1.8, 3.6, 0.26, '#d0b59a');
    box(s * 1.6, 1.62, -6.1, 0.14, 3.24, 2.65, '#ad1c1c');
    box(s * 1.53, 0.48, -6.1, 0.06, 0.96, 2.65, '#46131b');
    box(s * 1.27, 1.14, -4.62, 0.34, 2.28, 0.15, '#917358');
    for (let j = 0; j < 9; j++)
      box(s * 1.27, 0.126 + j * 0.252, -4.53, 0.34, 0.246, 0.06 + rand() * 0.022, j % 2 ? '#af8d63' : '#bea27c');
  }
  box(0, 2.94, -4.8, 2.2, 1.32, 0.26, '#edd5ae');
  panel(
    0,
    1.75,
    -4.475,
    2.9,
    3.5,
    0,
    (g, w, h) => {
      g.save();
      g.beginPath();
      g.rect(0, 0, w, h);
      g.moveTo(62, h);
      g.lineTo(62, 220);
      g.ellipse(256, 220, 194, 153, 0, pi, 2 * pi);
      g.lineTo(450, h);
      g.closePath();
      g.clip('evenodd');
      // Flecks in the limestone. Leave the block joints and relief visible.
      for (let i = 0; i < 32000; i++) {
        g.fillStyle = i % 2 ? '#ffebbc4a' : '#40221d44';
        g.fillRect(rand() * w, rand() * h, rand() * 4, rand() * 3);
      }
      g.restore();
    },
    512,
  );
  box(0, 3.49, -4.62, 2.92, 0.04, 0.1, '#871620');
  // Individual radial voussoirs surround the cream tympanum.
  for (let i = 0; i < 19; i++) {
    const a = ((i + 0.5) * pi) / 19;
    box(
      1.27 * Math.cos(a),
      2.25 + 1.02 * Math.sin(a),
      -4.6,
      0.342,
      0.208,
      0.15,
      ['#bea17b', '#a88868', '#c4a57e', '#b3916a'][i % 4],
      a,
    );
  }
  panel(0, 2.765, -4.64, 1.12, 0.65, 0, emblem, 256);
  box(0, 2.27, -4.6, 0.37, 0.17, 0.22, dark);
  box(0, 2.27, -4.45, 0.47, 0.046, 0.06, '#dbb98d');
  for (const s of [-1, 1]) box(s * 0.23, 2.27, -4.45, 0.06, 0.11, 0.07, '#dbb98d', s * 0.25);
  // Curved horns mounted above the rear of the counter.
  for (const s of [-1, 1]) {
    let x = 1.17,
      y = 2.04;
    for (const [a, len, r] of [
      [0.4, 0.19, 0.105],
      [1.05, 0.21, 0.092],
      [1.35, 0.17, 0.077],
      [0.51, 0.16, 0.058],
      [0.04, 0.23, 0.035],
    ]) {
      const dx = s * Math.sin(a) * len,
        dy = Math.cos(a) * len;
      box(x + dx / 2, y + dy / 2, -4.36, r, len + 0.018, r, '#24171b', -s * a);
      x += dx;
      y += dy;
    }
  }
  box(1.17, 2.04, -4.41, 0.25, 0.25, 0.21, '#ae8b68');
  box(1.17, 1.86, -4.41, 0.125, 0.16, 0.15, '#dac19a');
  for (const s of [-1, 1]) box(1.17 + s * 0.067, 2.02, -4.3, 0.06, 0.07, 0.024, dark);

  box(0, 1.6, -7.37, 3.3, 3.2, 0.16, '#b51e19');
  box(0, 3.19, -6.09, 3.2, 0.12, 2.6, '#c99062');
  box(0, 0.5, -7.27, 3.1, 1, 0.08, '#651e1b');
  box(-0.29, 1.11, -7.21, 1.18, 2.22, 0.12, '#fab750');
  panel(-0.29, 1.065, -7.14, 1.047, 2.13, 0, (g, w, h) => stickerDoor(g, w, h, rand), 256);
  box(-0.64, 1.01, -7.095, 0.17, 0.044, 0.11, '#ffdb92');
  box(-1.22, 1.12, -7.05, 0.59, 2.24, 0.13, '#f6dfbc');
  for (let i = 0; i < 24; i++)
    box(
      -1.22 + rand() * 0.29 - 0.15,
      0.37 + rand() * 1.65,
      -6.978 + i * 0.0005,
      0.21,
      rand() * 0.038 + 0.018,
      0.009,
      i % 3 ? dark : '#aa2f1e',
      rand() * pi,
    );
  // Ochre landscape above the door.
  box(0.39, 2.65, -7.23, 1.27, 0.75, 0.09, '#e8a256');
  panel(
    0.39,
    2.65,
    -7.17,
    1.18,
    0.66,
    0,
    (g, w, h) => {
      g.fillStyle = '#d78034';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffd176';
      g.beginPath();
      g.arc(339, 88, 58, 0, 2 * pi);
      g.fill();
      for (let j = 0; j < 3; j++) {
        g.fillStyle = ['#9a4421', '#6e321e', '#321b17'][j];
        g.beginPath();
        g.moveTo(0, h);
        for (let i = 0; i <= 32; i++) g.lineTo(i * 16, 120 + 48 * j + Math.cos(i * 0.23 + j * 2) * 24 + rand() * 14);
        g.lineTo(w, h);
        g.fill();
      }
      scratch(g, w, h);
    },
    256,
  );
  box(-1.12, 2.51, -7.08, 0.22, 0.08, 0.28, '#ffda74');
  box(-1.12, 2.45, -7.08, 0.12, 0.078, 0.16, '#fff2ca');
  // Fridge faces the WC, its painted side faces the pub.
  box(1.14, 1.04, -5.8, 0.75, 2.08, 1.04, dark);
  panel(0.756, 1.04, -5.8, 0.94, 1.94, -pi / 2, cooler, 256);
  panel(
    1.14,
    1.04,
    -5.272,
    0.725,
    2.04,
    0,
    (g, w, h) => {
      g.fillStyle = '#eee1c1';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#d88521';
      g.fillRect(0, h * 0.48, w, h * 0.52);
      for (let i = 0; i < 58; i++) {
        g.fillStyle = '#f9e6b3';
        g.beginPath();
        g.arc(rand() * w, h * 0.48, rand() * 42, 0, 2 * pi);
        g.fill();
      }
      print(g, 'Birra allo', 93, 282, dark);
      print(g, 'stato puro', 93, 394, dark);
      print(g, 'BECK’S', 131, 1070, '#ffebc9');
      scratch(g, w, h);
    },
    128,
  );
  box(1.22, 2.23, -5.61, 0.39, 0.32, 0.45, '#c51a23', 0.41);
  box(0.93, 2.24, -5.95, 0.13, 0.31, 0.13, '#aba490');
  box(0.93, 2.1, -5.95, 0.21, 0.05, 0.21, dark);
}

export function cooler(g, w, h) {
  g.fillStyle = '#101e2a';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#34758b';
  g.fillRect(0, 0, w, 115);
  g.fillStyle = '#dcffff';
  g.font = 'bold 84px serif';
  g.textAlign = 'center';
  g.fillText('CERES', 256, 88);
  for (let i = 0; i < 5; i++) {
    const y = 123 + (i * (h - 123)) / 5,
      step = (h - 123) / 5;
    const light = g.createLinearGradient(0, y, 0, y + step);
    light.addColorStop(0, '#78c7dc');
    light.addColorStop(0.45, '#293946');
    light.addColorStop(1, '#14252a');
    g.fillStyle = light;
    g.fillRect(0, y, w, step - 4);
    for (let j = 0; j < 7; j++) {
      const x = 16 + 69 * j;
      g.fillStyle = (i + j) % 4 ? '#143234' : '#422322';
      g.fillRect(x, y + step - 106, 54, 100);
      g.fillRect(x + 15, y + step - 145, 22, 40);
      g.fillStyle = '#dbdbc3';
      g.fillRect(x + 15, y + step - 145, 22, 10);
      g.fillRect(x + 3, y + step - 82, 48, 49);
      g.fillStyle = '#a4221c';
      g.fillRect(x + 10, y + step - 62, 35, 11);
      g.fillStyle = '#b0ffff80';
      g.fillRect(x + 4, y + step - 103, 4, 84);
    }
  }
}

// Rough plaster, ironwork, a framed gig notice and the separate rear dado.
export function wallDetails({ box, panel, rand, print, scratch }) {
  for (const s of [-1, 1]) {
    panel(
      s * 2.08,
      1.8,
      -4.659,
      1.44,
      3.6,
      0,
      (g, w, h) => {
        const wall = g.createLinearGradient(0, 0, 0, h);
        wall.addColorStop(0, '#877460');
        wall.addColorStop(0.4, '#ae9176');
        wall.addColorStop(0.7, '#755546');
        wall.addColorStop(1, '#47302f');
        g.fillStyle = wall;
        g.fillRect(0, 0, w, h);
        scratch(g, w, h);
      },
      128,
    );
  }
  box(-1.79, 1.38, -4.6, 0.59, 2.76, 0.057, '#402121');
  panel(
    -1.79,
    1.41,
    -4.563,
    0.55,
    2.62,
    0,
    (g, w, h) => {
      g.fillStyle = '#84181e';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#170f18';
      g.fillRect(0, 300, w, h - 570);
      g.lineWidth = 11;
      g.strokeStyle = '#bfa480';
      for (let i = 0; i < 3; i++) {
        const y = 640 + 543 * i;
        g.beginPath();
        g.arc(256, y, 173, 0, pi * 2);
        g.stroke();
        g.beginPath();
        for (let j = 0; j <= 5; j++) {
          const a = (j * 4 * pi) / 5 + pi / 2;
          g.lineTo(256 + Math.cos(a) * 173, y + Math.sin(a) * 173);
        }
        g.stroke();
      }
      print(g, 'KRUST', 123, 203, '#e1c194');
      print(g, 'PALERMO', 93, h - 94, '#e1c194');
      scratch(g, w, h);
    },
    128,
  );
  box(-1.67, 2.97, -4.43, 0.14, 0.15, 0.35, '#bcb3a0');
  box(-1.67, 2.96, -4.24, 0.09, 0.085, 0.025, dark);
  panel(
    -1.522,
    1.52,
    -6.05,
    2.31,
    3.03,
    pi / 2,
    (g, w, h) => {
      g.fillStyle = '#d1ad84';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#97211c';
      g.beginPath();
      g.moveTo(0, 240);
      g.lineTo(w, 140);
      g.lineTo(w, 177);
      g.lineTo(0, 277);
      g.fill();
      g.fillStyle = '#24191c';
      g.beginPath();
      g.moveTo(0, 288);
      g.lineTo(w, 188);
      g.lineTo(w, h);
      g.lineTo(0, h);
      g.fill();
      scratch(g, w, h);
    },
    256,
  );

  // Everything above the taps sits on the projecting canopy.
  for (const z of [-3.82, -2.94, 1.71]) {
    box(1.27, 2.95, z, 0.23, 0.29, 0.27, '#b69b77');
    box(1.24, 2.84, z, 0.23, 0.12, 0.18, '#d4b58d');
    for (const s of [-1, 1]) {
      box(1.15, 2.96, z + s * 0.064, 0.028, 0.072, 0.062, dark);
      box(1.27, 3.1, z + s * 0.17, 0.064, 0.12, 0.075, '#9e825e');
    }
  }
  box(1.16, 3.01, 0.95, 0.25, 0.45, 0.26, '#203648');
  box(1.12, 2.99, 0.95, 0.23, 0.24, 0.2, '#ca9c5d');
  for (const y of [2.82, 3.18]) box(1.16, y, 0.95, 0.31, 0.055, 0.32, '#42576a');
  panel(
    1.125,
    3.037,
    -0.06,
    1.29,
    0.51,
    -pi / 2,
    (g, w, h) => {
      g.fillStyle = '#221a1a';
      g.fillRect(0, 0, w, h);
      print(g, 'GORDON FINEST BEERS', 34, 39, '#fff2c9');
      for (const x of [110, 260, 410]) {
        g.fillStyle = '#df9d36';
        g.fillRect(x - 21, 88, 42, 64);
        g.fillRect(x - 4, 150, 8, 31);
        g.fillRect(x - 17, 179, 34, 5);
        g.fillStyle = '#ffe5b6';
        g.fillRect(x - 21, 80, 42, 18);
      }
      scratch(g, w, h);
    },
    256,
  );
  box(1.17, 3.037, -0.06, 0.075, 0.51, 1.29, dark);
  panel(
    0.957,
    2.447,
    -1.02,
    0.51,
    0.275,
    -pi / 2,
    (g, w, h) => {
      g.fillStyle = '#cfb99f';
      g.fillRect(0, 0, w, h);
      print(g, 'PSYCHIATRIC', 67, 113, dark);
      print(g, 'HOSPITAL', 83, 211, dark);
      scratch(g, w, h);
    },
    128,
  ).rotateZ(0.17);
  // Worn, irregular front strip on the wood.
  panel(
    1.32,
    1.129,
    -1.05,
    6.99,
    0.36,
    -pi / 2,
    (g, w, h) => {
      g.fillStyle = '#a57549';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 3500; i++) {
        const y = rand();
        g.fillStyle = i % 3 ? '#4826149e' : '#f9c9775f';
        g.fillRect(rand() * w, y * y * h, rand() * 9, rand() * 1.2);
      }
      g.fillStyle = '#48221d';
      g.fillRect(0, h - 3, w, 3);
    },
    1024,
  ).rotateX(-pi / 2);
}

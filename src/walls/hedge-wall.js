// Clipped evergreen sprays. Paint in 512-unit author space so both the
// main thread and OffscreenCanvas worker can rasterise at any backing size.
const S = 512;
const clipped = ['#59674a', '#788c60', '#94aa76', '#adbf91', '#c8d8a7', '#dfe9bf', '#eff2d8'];
const villa = ['#203720', '#304b25', '#41602e', '#567b36', '#739145', '#8fa658', '#a8b868'];

// Repeat complete sprays, including their shading, on the opposite edge.
// Only the standalone hedge repeats vertically. Villa leaves never leak
// onto the bottom of the plinth from the texture's top.
function repeat(x, y, extent, wall, draw) {
  const dx = x < extent ? S : x > S - extent ? -S : 0;
  const dy = wall ? 0 : y < extent ? S : y > S - extent ? -S : 0;
  draw(x, y);
  if (dx) draw(x + dx, y);
  if (dy) draw(x, y + dy);
  if (dx && dy) draw(x + dx, y + dy);
}

// Two sides meet at a slightly bent midrib. Each colour is a single
// path per batch, instead of saving and rotating the context per leaf.
function foliage(g, r, rag) {
  const wall = !!rag, pal = wall ? villa : clipped;
  const radius = wall ? 10 : 15;
  const shoots = wall ? 136 : 164;
  for (let j = 0; j < shoots; j++) {
    const x = r() * S, y = r() * (wall ? rag(x) : S);
    const a = r() * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const shade = (r() * 3) | 0;
    const leaves = [];
    for (let k = 0; k < 18; k++) {
      const t = k / 18, sign = k % 2 ? 1 : -1;
      const u = (t - .5) * radius * 4, v = sign * radius * (.45 + r() * 1.3);
      const px = x + c * u - s * v, py = y + s * u + c * v;
      const angle = a + sign * (.3 + r() * 1.1), len = radius * (.5 + r() * .63);
      const dx = Math.cos(angle) * len, dy = Math.sin(angle) * len;
      if (wall && py > rag(px) + 5) continue;
      leaves.push({ px, py, dx, dy });
    }
    for (let pass = 0; pass < 3; pass++) {
      g.beginPath();
      for (const {px, py, dx, dy} of leaves) {
        const offset = pass === 0 ? 2.5 : 0;
        repeat(px, py + offset, radius * 1.4, wall, (u, v) => {
          g.moveTo(u - dx, v - dy);
          g.quadraticCurveTo(u - dy, v + dx, u + dx, v + dy);
          if (pass < 2) g.quadraticCurveTo(u + dy, v - dx, u - dx, v - dy);
          g.closePath();
        });
      }
      g.fillStyle = pass === 0 ? 'rgba(10,24,10,.34)' : pal[shade + pass * 2];
      g.fill();
    }
  }
}

export function paintHedge(g, r) {
  g.fillStyle = '#687558'; g.fillRect(0, 0, S, S);
  foliage(g, r);
}

export function paintWallHedge(g, r, sy, rag) {
  // A contact shadow following the clipped lower edge over stone or plaster.
  for (const [depth, colour] of [[.16, 'rgba(36,42,19,.10)'], [.09, 'rgba(36,42,19,.20)'], [0, '#314622']]) {
    g.fillStyle = colour; g.beginPath(); g.moveTo(0, 0);
    for (let x = 0; x <= S; x += 4) g.lineTo(x, rag(x) + depth * sy);
    g.lineTo(S, 0); g.closePath(); g.fill();
  }
  foliage(g, r, rag);
  // Short sprays of bougainvillea, staggered rather than evenly dotted.
  for (let j = 0; j < 6; j++) {
    const x = r() * S, y = (.12 + .72 * r()) * rag(x);
    const colours = r() < .7 ? ['#8d2950', '#be3970', '#e56791'] : ['#973f27', '#d36742', '#ee9562'];
    for (let k = 0; k < 22; k++) {
      const px = x + (r() - .5) * 39, py = y + (r() - .5) * 20 + (px - x) * .4;
      const a = r() * Math.PI, size = 2 + r() * 2;
      g.fillStyle = colours[k % 3];
      repeat(px, py, size, true, (u,v) => {
        g.beginPath(); g.ellipse(u, v, size, size * .68, a, 0, Math.PI * 2); g.fill();
      });
    }
  }
}

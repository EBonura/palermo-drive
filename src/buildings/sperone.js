// Two end walls on Via Sacco e Vanzetti. Match the wall centre, not the
// whole building (both footprints have several blind returns). Only called
// on blank estate gables. A changed footprint should lose the painting.
export function speronePanel({ ax, az, bx, bz, len }, height) {
  if (len < 11 || len > 14 || height < 18 || height > 32) return -1;
  const x = (ax + bx) / 2, z = (az + bz) / 2;
  if (Math.abs(x - 3982.5) < 1 && Math.abs(z - 2023.05) < 1) return 0; // w80643805, east
  if (Math.abs(x - 4044.35) < 1 && Math.abs(z - 2047.65) < 1) return 1; // w80643773, north
  return -1;
}

// Original pair, Zagara and Fichi d'India. Two portrait paintings in one
// 256-square layer, with a common plaster margin for the lower mip levels.
export function paintSperone(g, r) {
  g.save();
  // Keep blue below green even through mip filtering. A blue excess on
  // dark paint reads as reflective glass by day and a lit window at night.
  const cream = '#f5e4bb', ink = '#103d3c', gold = '#ffc453';
  const path = (d, c) => { g.fillStyle = c; g.fill(new Path2D(d)); };
  const oval = (x, y, w, h, a, c) => {
    g.beginPath(); g.ellipse(x, y, w, h, a, 0, Math.PI * 2); g.fillStyle = c; g.fill();
  };
  g.fillStyle = '#ddbd92'; g.fillRect(0, 0, 256, 256);
  function gulf(c, sunX, sunY) {
    path('M5 248V62a59 59 0 0 1 118 0V248Z', c);
    oval(sunX, sunY, 35, 35, 0, gold);
    path('M5 141L38 117L63 114L79 126L89 124L123 142V185H5Z', '#b96449');
    path('M5 155L22 149L36 137L56 139L81 153L123 143V192H5Z', '#82423f');
    path('M5 160H123V248H5Z', '#278e8c');
    for (let i = 0; i < 30; i++) {
      const x = 5 + r() * 110;
      g.fillStyle = i % 3 ? '#86c6b8' : cream;
      g.fillRect(x, 161 + r() * 78, Math.min(123 - x, 4 + r() * 30), .5 + r());
    }
    path('M5 222Q42 204 73 221T123 219V248H5Z', ink);
  }
  gulf('#247f7e', 65, 71);
  path('M5 196Q32 184 52 140Q77 86 119 65Q75 98 59 144Q39 190 5 204Z', ink);
  function leaf(x, y, a, s) {
    g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s);
    path('M0 0Q12 -23 50 0Q18 26 0 0', ink);
    path('M1 0Q12 -19 49 0Q21 -5 1 0', '#68b492');
    path('M1 0Q15 -5 40 0Q16 -2 1 0', cream);
    g.restore();
  }
  leaf(46, 156, -2.1, 1.25); leaf(58, 126, -2.59, 1.04);
  leaf(73, 101, -1.57, 1.2); leaf(83, 93, -.6, .88);
  leaf(34, 175, .45, 1.18); leaf(29, 182, 1.61, .95);
  oval(83, 148, 30, 32, -.3, '#cc542d');
  oval(79, 144, 26, 28, -.3, '#ff922c');
  path('M57 142Q59 118 82 119Q63 127 57 142', gold);
  leaf(75, 118, -.29, .93);
  function blossom(x, y, size) {
    for (let j = 0; j < 5; j++) {
      const a = j * Math.PI * .4;
      oval(x + Math.cos(a) * size, y + Math.sin(a) * size, size, .55 * size, a, cream);
    }
    oval(x, y, size * .48, size * .48, 0, gold);
  }
  blossom(43, 100, 9); blossom(31, 152, 6); blossom(88, 188, 8);
  g.translate(128, 0);
  gulf('#e67654', 78, 68);
  // Swifts and a stand of prickly pears rising from the foreshore.
  path('M18 46Q33 45 44 53Q45 39 66 30Q48 45 46 61Z M65 80Q79 79 86 86Q89 75 107 68Q94 78 88 93Z', ink);
  function paddle(x, y, a, s, shade) {
    g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s);
    path('M0 0C-20 -3 -31 -66 -2 -69C27 -72 22 -5 0 0Z', ink);
    path('M0 -2C-16 -8 -26 -65 -2 -67C20 -70 22 -16 0 -2Z', shade);
    path('M-7 -12Q-29 -64 0 -67Q-20 -59 -7 -12', '#b5cf87');
    for (let i = 0; i < 12; i++) oval((i % 3 - 1) * 9 + (i % 2 ? 1 : -1), -19 - Math.floor(i/3) * 12, .95, 1.5, -.5, cream);
    g.restore();
  }
  paddle(60, 240, .08, 1.2, '#347266'); paddle(56, 203, -.53, 1.04, '#479578');
  paddle(72, 191, .65, .89, '#6b9b66'); paddle(61, 166, .2, .91, '#297766');
  paddle(29, 152, .02, .72, '#397354');
  for (const [x,y,a] of [[22,96,-.35],[37,99,.44],[65,100,-.25],[83,103,.68],[107,137,.24]]) {
    oval(x, y, 6, 10, a, '#b83732'); oval(x-2, y-1, 4, 8, a, '#f74847');
    oval(x+8*Math.sin(a), y-8*Math.cos(a), 4, 2, a, gold);
  }
  g.translate(-128, 0);
  // Worn paint and the darker splash line at the pavement.
  g.fillStyle = 'rgba(252,218,166,.24)';
  for (let i = 0; i < 1400; i++) g.fillRect(r()*256, r()*256, .5 + r()*1.6, .5 + r()*1.2);
  const wash = g.createLinearGradient(0, 210, 0, 256);
  wash.addColorStop(0, 'rgba(77,51,41,0)'); wash.addColorStop(1, 'rgba(77,51,41,.52)');
  g.fillStyle = wash; g.fillRect(0, 210, 256, 46);
  g.restore();
}

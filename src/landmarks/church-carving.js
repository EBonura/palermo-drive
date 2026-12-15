// Warm timber, deep limestone archivolts and divided oculi. These are motifs,
// not replicas of any one church. Photo studies:
// https://assets.gds.it/2023/10/Oliva-800x800.jpg
// https://upload.wikimedia.org/wikipedia/commons/c/c2/San_Giuseppe_Cafasso_%28Palermo%29_14_07_2019.jpg
// https://upload.wikimedia.org/wikipedia/commons/a/a6/Basilica_San_Francesco_d%27Assisi%2C_Palermo.jpg
export function churchCarving(g, X, Y, sx) {
  const band = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(X(x), Y(y + h), w * sx, Y(y) - Y(y + h)); };
  function moulding(x, y, w, depth = .35) {
    band(x, y - depth, w, depth, '#49382655');
    band(x, y - depth * .28, w, depth * .3, '#46372788');
    band(x, y, w, depth * .34, '#f9eed2');
    band(x, y + depth * .34, w, depth * .25, '#a99576');
    band(x, y + depth * .59, w, depth * .34, '#e8dabc');
  }
  function door(x, floor, top, width, fanHeight) {
    const h = top - floor, u = width / 2, l = x - u;
    // Threshold, coupled jambs, timber recessed in the masonry.
    band(l - .18, 0, width + .36, floor, '#978469');
    band(l - .07, .16, width + .14, top, '#221814');
    band(l, .22, width, top - .22, '#69412a');
    for (let j = 0; j < 2; j++) {
      const a = l + j * u;
      band(a, .22, .045, top - .22, '#2b1912');
      for (let i = 0; i < 3; i++) {
        const b = floor + i * h / 3, w = u * .76;
        band(a + u * .12, b, w, h * .28, '#b88955');
        band(a + u * .12, b + .055, w, h * .28, '#2e1c14');
        band(a + u * .2, b + .15, u * .6, h * .28 - .23, '#78472c');
        for (let k = 1; k < 4; k++) band(a + u * (.2 + k * .15), b + .15, .025, h * .28 - .23, '#37231799');
      }
      band(x + (2 * j - 1) * .15 - .045, floor + .32, .09, .28, '#deb072');
      const p = j ? x + u + .1 : l - .34;
      band(p, floor, .22, h, '#e5d2ae');
      band(p, floor, .055, h, '#8c775c');
      band(p + .09, floor, .05, h, '#fff3d5');
      moulding(p - .1, top - .1, .42, .17);
    }
    band(l, top - .4, width, .4, '#140d0890');
    band(l, floor, width * .11, h, '#140d0860');
    band(l - .1, top, width + .2, .09, '#aa8a58');
    band(l, .12, width, .34, '#423328');
    if (fanHeight) {
      // Painted fanlight, its fine radial bars clipped under the stone arch.
      g.save();
      g.translate(X(x), Y(top));
      g.scale(u * sx, Y(top) - Y(top + fanHeight));
      g.beginPath(); g.arc(0, 0, 1, Math.PI, 2 * Math.PI); g.closePath();
      g.fillStyle = '#394650'; g.fill();
      g.lineWidth = .065; g.strokeStyle = '#927e61';
      for (let i = 0; i < 7; i++) {
        g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(i * Math.PI / 6), -Math.sin(i * Math.PI / 6)); g.stroke();
      }
      g.beginPath(); g.arc(0, 0, .4, Math.PI, 2 * Math.PI); g.stroke();
      g.restore();
    }
  }
  function oculus(x, y, radius, n) {
    g.save();
    g.translate(X(x), Y(y));
    const r = radius * sx;
    const rim = (s, c, lw) => {
      g.beginPath(); g.arc(0, 0, r * s, 0, Math.PI * 2);
      g.strokeStyle = c; g.lineWidth = lw; g.stroke();
    };
    rim(1.27, '#8e7c60', 2);
    rim(1.15, '#fff2cf', 2);
    rim(1, '#4a3929', 3);
    for (let i = 0; i < n; i++) {
      g.rotate(Math.PI * 2 / n);
      g.fillStyle = i % 2 ? '#958062' : '#c6b596';
      g.fillRect(r, -1, r * .25, 2);
      g.beginPath(); g.moveTo(.17 * r, 0);
      g.quadraticCurveTo(.86 * r, -.95 * Math.PI * r / n, .92 * r, 0);
      g.quadraticCurveTo(.86 * r, .95 * Math.PI * r / n, .17 * r, 0);
      g.fillStyle = i % 3 ? '#445562' : '#63808a'; g.fill();
      g.strokeStyle = '#d9cba8'; g.lineWidth = Math.max(.9, .053 * r); g.stroke();
    }
    rim(.2, '#ebdfc0', 2);
    g.restore();
  }
  return { door, moulding, oculus };
}

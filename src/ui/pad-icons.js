// The pad's button signs on the game's own buttons, shown only while a pad is in use (html.pd-gp, src/ui/gamepad.js). A button holds an empty <i class="pdk" data-k="X">, where X is
// the place on the standard pad (A bottom, B right, X left, Y top, LB, RB, DD d-pad down); what is drawn there follows the family of the pad (data-pad on <html>): Xbox letters
// (the default for a pad not known), PlayStation shapes, Nintendo's letters in their own places. Dark disc, pink ring, white sign, drawn as paths so they look the same on every device.
//   padFamily(id) -> 'xbox' | 'ps' | 'switch'       (importing the module adds the style)
export function padFamily(id = '') {
  if (/057e|nintendo|switch|joy-?con|^pro controller/i.test(id)) return 'switch';
  if (/054c|playstation|dualshock|dualsense|^(ps[345] )?wireless controller/i.test(id)) return 'ps';
  return 'xbox';
}

const LETTER = {   // in a 24 x 24 box, centred
  A: 'M8.6 16.6L12 7.4l3.4 9.2M10 13.4h4', B: 'M9.3 7.4v9.2h3.4a2.4 2.4 0 0 0 0-4.8H9.3h3a2.2 2.2 0 0 0 0-4.4z', X: 'M8.8 7.6l6.4 8.8M15.2 7.6l-6.4 8.8', Y: 'M8.6 7.4L12 12.2l3.4-4.8M12 12.2v4.4',
  L: 'M9.8 7.8v8.4h4.8', T: 'M8.8 7.8h6.4M12 7.8v8.4', Z: 'M9.4 7.8h5.2l-5.2 8.4h5.2', 2: 'M9.9 9.6a2.2 2.2 0 1 1 3.7 1.7L9.9 16.2h4.4', R: 'M9.6 16.2V7.8h2.7a2.3 2.3 0 0 1 0 4.6H9.6m2.7 0l2.4 3.8', 1: 'M10.4 9.6l2.2-1.8v8.4',
};
const SHAPE = { cross: 'M8.4 8.4l7.2 7.2M15.6 8.4l-7.2 7.2', circle: 'M12 7.4a4.6 4.6 0 1 1 0 9.2 4.6 4.6 0 0 1 0-9.2z', square: 'M7.9 7.9h8.2v8.2H7.9z', triangle: 'M12 6.9l5 8.8H7z' };
const line = (d, extra = '') => `<path d="${d}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const face = d => ({ w: 24, body: `<circle cx="12" cy="12" r="10.8" fill="#14090e" stroke="#f5a9c9" stroke-width="1.6"/>${line(d)}` });
// a shoulder button: a pill with one or two letters
const pill = (...c) => ({ w: 32, body: `<rect x="1" y="3" width="30" height="18" rx="9" fill="#14090e" stroke="#f5a9c9" stroke-width="1.6"/>`
  + c.map((k, i) => line(LETTER[k], `transform="translate(${c.length === 1 ? 4 : i ? 7.6 : .4} 0)"`)).join('') });
// the d-pad with its lower arm lit
const dpadDown = { w: 24, body: '<path d="M8.5 2h7v6.5h6.5v7h-6.5V22h-7v-6.5H2v-7h6.5z" fill="#14090e" stroke="#f5a9c9" stroke-width="1.6" stroke-linejoin="round"/><rect x="9.6" y="13.6" width="4.8" height="7.3" rx="1" fill="#fff"/>' };
const SIGNS = {
  xbox: { A: face(LETTER.A), B: face(LETTER.B), X: face(LETTER.X), Y: face(LETTER.Y), LB: pill('L', 'B'), RB: pill('R', 'B'), LT: pill('L', 'T'), RT: pill('R', 'T'), DD: dpadDown },
  ps: { A: face(SHAPE.cross), B: face(SHAPE.circle), X: face(SHAPE.square), Y: face(SHAPE.triangle), LB: pill('L', 1), RB: pill('R', 1), LT: pill('L', 2), RT: pill('R', 2), DD: dpadDown },
  switch: { A: face(LETTER.B), B: face(LETTER.A), X: face(LETTER.Y), Y: face(LETTER.X), LB: pill('L'), RB: pill('R'), LT: pill('Z', 'L'), RT: pill('Z', 'R'), DD: dpadDown },
};
const url = s => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s.w} 24">${s.body}</svg>`)}")`;
const rules = Object.entries(SIGNS).flatMap(([fam, set]) => Object.entries(set).map(([k, s]) =>
  `html.pd-gp[data-pad="${fam}"] .pdk[data-k="${k}"] { width: ${(s.w / 24 * 1.45).toFixed(3)}em; background-image: ${url(s)}; }`));
const css = document.createElement('style');
css.textContent = `.pdk { display: none; flex: none; height: 1.45em; vertical-align: -.4em; background: center / contain no-repeat; font-style: normal; }
html.pd-gp .pdk { display: inline-block; }
html.pd-gp .pd-nokey { display: none !important; }   /* the keyboard's key written on a button gives way to the pad's sign */
html.pd-gp .pdk + span, html.pd-gp .pdk + .pd-nokey + span { margin-left: .35em; }
html.pd-gp .pa button { gap: 0; padding: 0 6px; letter-spacing: .03em; }
html.pd-gp .pd-mc .sea-btn { padding-left: 8px; padding-right: 8px; letter-spacing: .02em; }
html.pd-gp .pd-mc .pdk { height: 1.15em; vertical-align: -.2em; }
${rules.join('\n')}`;
document.head.appendChild(css);

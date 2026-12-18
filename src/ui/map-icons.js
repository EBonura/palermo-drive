// The icons of the two maps, drawn once: the round minimap (src/ui/minimap.js) and the big map (src/ui/startmap.js) both call drawIcon, so a
// thing looks the same on both. An icon is a coloured chip with a dark edge and a dark picture on it. At the size of a phone's minimap
// only the chip's shape and colour can be read, so those carry the meaning; the picture is for the big map and the larger minimaps.
//
// The shape of the chip says what kind of thing it is:
//   circle          a job to take (a caller on the minimap, an event pin on the big map)
//   triangle        an urgent fare
//   rounded square  somewhere to eat or drink (the food and pub jobs, the stalls)
//   chequered       a race
//   arch            a shrine
//   diamond         something to pick up during a job (in the job's colour)
//   target          where to go now (in the job's colour)
//   cross           a SUCA tag to spray
//   small dot       a SUCA or 800A wall tag on the big map (tagS, tag8): tiny and quiet (the owner, 9 Dec 2026), grey and faint once collected
//   ring            another player
//   cassette        a tape (grey and faint once collected)
//   tree            a memorial tree: the Albero Falcone and the D'Amelio olive (src/landmarks/albero-falcone.js), sage green, quiet
//   stele           a memorial stone or plaque (Circonvallazione, Capaci, via Carini): a slab on a base, stone grey, quiet
//   gold pin + flag the player's own pin (src/guide/map-pin.js): the only teardrop, always gold
//   note            a club with live music (the Zsa Zsa, src/jobs/job-zsazsa.js): a music note, neon pink, always on the maps
//   schoolhouse     a school or kindergarten (src/landmarks/lmc-schools.js): a chip with a pitched roof, an open book on it, school blue
//
//   drawIcon(g, kind, x, y, r, { color, found, night, on })   centred on (x, y); r is half the icon's height in the canvas's own units

let pin;
export function drawPlacePin(c,on=false) {
  if (!pin) {
    pin=new Path2D();
    pin.moveTo(0,0); pin.bezierCurveTo(-5,-8,-9,-12,-9,-17);
    pin.arc(0,-17,9,Math.PI,0); pin.bezierCurveTo(9,-12,5,-8,0,0); pin.closePath();
  }
  c.fillStyle=on?'#ff7ab8':'#e8559a'; c.fill(pin); c.shadowColor='transparent';
  c.lineWidth=2; c.strokeStyle='#fff'; c.stroke(pin);
  c.fillStyle='#0b0709'; c.beginPath(); c.arc(0,-17,3.6,0,7); c.fill();
}

const INK = '#0b0709';
export const ICON_COLOR = {
  spisa: '#68e4bc', lapino: '#a1ffe1', newbookclub: '#eecc55', fare: '#ffc83d', urgent: '#ff4a3a', food: '#ff8a3d', pub: '#ffb02e', race: '#fdfdfd', rave: '#b16bff', leaf: '#7ad65a', horns: '#ffb02e', dump: '#8a6a3a', penna: '#3a8dde', carro: '#f5d77a',
  granita: '#59c9e8', grill: '#ff7a1a', manci: '#ff5a36', shrine: '#f5d77a', friend: '#ff9ec4', arrotino: '#c9d3da', tour: '#e2573d', sciarpi: '#f29ac0', memorial: '#8fbf8a', stele: '#c8c2b4', school: '#6aaee8', club: '#ff3d9a',
  pickup: '#ffd24a', target: '#e8559a', waypoint: '#ffc93c', suca: '#ff4fd8', tagS: '#ff4fd8', tag8: '#c8ff3d', player: '#00e1ff', tape: '#ffb347',
};
const SQUARE = new Set(['spisa', 'food', 'pub', 'granita', 'grill', 'manci', 'tour', 'sciarpi']);

function rrect(g, x, y, w, h, r) { if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }

// the picture, in a box of 24 units centred on the origin
function glyph(g, kind) {
  g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = 2; g.lineCap = 'round'; g.lineJoin = 'round';
  switch (kind) {   // every picture keeps clear of the chip's edge: inside 8 units of the centre on a circle, 7.5 on a square
    case 'fare': g.font = "700 14px 'Barlow Condensed', system-ui, sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('€', 0, 0.5); break;
    case 'urgent': g.fillRect(-1.5, -4.5, 3, 7); g.fillRect(-1.5, 4.2, 3, 3); break;
    case 'lapino': // high food stall, sloping cab and two wheels in profile
      g.fillRect(-8,-5,9,8);
      g.beginPath(); g.moveTo(2,-3); g.lineTo(5,-3); g.lineTo(8,1); g.lineTo(8,3); g.lineTo(2,3); g.fill();
      for (const x of [-5,5]) { g.beginPath(); g.arc(x,4,2,0,7); g.fill(); }
      g.fillStyle=ICON_COLOR.lapino; g.fillRect(-6,-3,5,3); break;
    case 'spisa':   // shopping bag
      g.lineWidth = 1.8; g.beginPath(); g.arc(0,-2,3.3,Math.PI,2*Math.PI); g.stroke();
      g.fillRect(-5.5,-2.5,11,8); g.fillStyle=ICON_COLOR.spisa; g.fillRect(-3,.5,6,1.5); break;
    case 'food': g.beginPath(); g.moveTo(-5.5, -6); g.lineTo(5.5, -6); g.lineTo(0, 6.5); g.closePath(); g.fillStyle = '#7a2a12'; g.fill(); g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(-1, -2.6, 1.5, 0, 7); g.arc(1.6, -0.4, 1.2, 0, 7); g.fill(); break;
    case 'pub': g.lineWidth = 1.8; g.beginPath(); g.arc(2.6, 0.5, 3, -1.5, 1.5); g.stroke(); g.fillStyle = '#fff8e0'; g.fillRect(-6.5, -5.5, 9, 11); g.fillStyle = '#7a4a12'; g.fillRect(-6.5, -5.5, 9, 3.6); break;
    case 'rave': [6, 12, 10, 6].forEach((h, i) => g.fillRect(-7.4 + i * 4.1, -h / 2, 2.6, h)); break;
    case 'leaf': g.beginPath(); g.ellipse(0, 0, 3.8, 7.4, 0.6, 0, 7); g.fill(); break;
    case 'horns': g.lineWidth = 2.6; g.beginPath(); g.moveTo(-5, -5.5); g.quadraticCurveTo(-5.5, 4, 0, 4.5); g.quadraticCurveTo(5.5, 4, 5, -5.5); g.stroke(); break;
    case 'dump': g.fillRect(-6.5, -5, 13, 2.4); g.beginPath(); g.moveTo(-5.6, -1.4); g.lineTo(-3.8, 5.5); g.lineTo(3.8, 5.5); g.lineTo(5.6, -1.4); g.closePath(); g.fill(); break;   // a bin: the lid, a gap, the body
    case 'penna': g.lineWidth = 3; g.beginPath(); g.moveTo(-3.6, 4.4); g.lineTo(4.4, -5.4); g.stroke(); g.lineWidth = 1.5; g.beginPath(); g.moveTo(-3.6, 4.4); g.lineTo(-5.4, 6.6); g.stroke(); break;   // a pen, nib down
    case 'carro': g.fillRect(-7, 1.5, 14, 3.6); g.beginPath(); g.moveTo(-3, 1.5); g.lineTo(-3, -5.2); g.lineTo(0, -7.8); g.lineTo(3, -5.2); g.lineTo(3, 1.5); g.closePath(); g.fill(); break;   // the float: a hull and a tower
    case 'granita': g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -1.6, 4.8, Math.PI, 0); g.closePath(); g.fill(); g.fillStyle = INK; g.beginPath(); g.moveTo(-5, -0.6); g.lineTo(5, -0.6); g.lineTo(2.8, 7); g.lineTo(-2.8, 7); g.closePath(); g.fill(); break;   // a cup with its heap of ice
    case 'grill': g.lineWidth = 1.8; g.beginPath(); g.moveTo(-6, 6); g.lineTo(6, -6); g.stroke(); for (const t of [-3.3, 0, 3.3]) { g.beginPath(); g.arc(t, -t, 2.4, 0, 7); g.fill(); } break;   // a skewer
    case 'manci': g.lineWidth = 2.8; g.beginPath(); g.moveTo(3, -6.6); g.lineTo(3, 2.4); g.arc(-0.2, 2.4, 3.2, 0, Math.PI); g.stroke(); break;   // a butcher's hook
    case 'tour': g.beginPath(); g.arc(0, -1.6, 5.4, 0, 7); g.fill(); g.fillRect(-3.2, 1.4, 6.4, 5.4); g.fillStyle = '#ffe3d6'; g.beginPath(); g.arc(-2.1, -1.8, 1.5, 0, 7); g.arc(2.1, -1.8, 1.5, 0, 7); g.fill(); g.fillRect(-0.7, 2.4, 1.4, 3.2); break;   // a skull: the Tour of Death
    case 'sciarpi': g.save(); g.rotate(-0.35); g.fillRect(-7.2, -2.6, 14.4, 5.2); g.fillStyle = '#f29ac0'; g.fillRect(-4, -2.6, 2, 5.2); g.fillRect(2, -2.6, 2, 5.2); g.fillStyle = INK; for (const s of [-1, 1]) for (let k = 0; k < 3; k++) g.fillRect(s > 0 ? 7.2 : -8.6, -2.2 + k * 1.8, 1.4, 0.8); g.restore(); break;   // a scarf: black with pink bands and a fringe
    case 'shrine': g.fillRect(-1.4, -5, 2.8, 12); g.fillRect(-4.4, -2, 8.8, 2.8); break;   // a cross
    case 'friend': g.beginPath(); g.arc(0, -3.6, 3.1, 0, 7); g.fill(); g.beginPath(); g.arc(0, 6.6, 5.4, Math.PI, 0); g.closePath(); g.fill(); break;   // head and shoulders
    case 'school': g.beginPath(); g.moveTo(0, -1.6); g.quadraticCurveTo(-3.4, -4.2, -7, -3.2); g.lineTo(-7, 4.6); g.quadraticCurveTo(-3.4, 3.6, 0, 6); g.quadraticCurveTo(3.4, 3.6, 7, 4.6); g.lineTo(7, -3.2); g.quadraticCurveTo(3.4, -4.2, 0, -1.6); g.closePath(); g.fill(); g.strokeStyle = '#6aaee8'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, -1); g.lineTo(0, 5.4); g.stroke(); break;   // an open book
    case 'newbookclub': // The Magione writers' nib and three waves, simplified for a 15 px chip.
      g.lineWidth = 1.55;
      for (let i = 0; i < 3; i++) {
        g.beginPath(); g.arc(0, 2, 10.7 - i * 2.7, -2.05, -1.09); g.stroke();
      }
      g.beginPath(); g.moveTo(0, -1.8); g.lineTo(4.9, 5);
      g.quadraticCurveTo(2, 5, 1.6, 9); g.lineTo(-1.6, 9);
      g.quadraticCurveTo(-2, 5, -4.9, 5); g.closePath(); g.fill();
      g.fillStyle = ICON_COLOR.newbookclub;
      g.beginPath(); g.arc(0, 5, 1, 0, 7); g.fill(); g.fillRect(-.4, 5, .8, 4);
      break;
    case 'club': g.beginPath(); g.ellipse(-2.6, 4.6, 3.4, 2.5, -0.35, 0, 7); g.fill(); g.lineWidth = 2; g.beginPath(); g.moveTo(0.3, 4); g.lineTo(0.3, -6.6); g.stroke(); g.beginPath(); g.moveTo(0.3, -6.6); g.quadraticCurveTo(6.4, -4.8, 5.4, 0.4); g.quadraticCurveTo(4.4, -2.4, 0.3, -3); g.closePath(); g.fill(); break;   // a quaver
    case 'stele': g.fillRect(-4, -2.5, 8, 1.6); g.fillRect(-4, 0.6, 8, 1.6); g.fillRect(-2.6, 3.7, 5.2, 1.6); break;   // the lines of the inscription
    case 'memorial': g.fillRect(-1.2, 1, 2.4, 6.5); g.beginPath(); g.arc(0, -2, 5.2, 0, 7); g.fill(); break;   // a tree: a round crown on its trunk
    case 'arrotino': g.rotate(-Math.PI / 4); g.fillRect(-7.8, -1.5, 5, 3); g.beginPath(); g.moveTo(-1.6, -2.3); g.lineTo(7.8, -2.3); g.lineTo(4.6, 1.9); g.lineTo(-1.6, 1.9); g.closePath(); g.fill(); break;   // the knife he sharpens: handle and blade
  }
}

export function drawIcon(g, kind, x, y, r, o = {}) {
  const col = o.color || ICON_COLOR[kind] || '#e8559a', s = r / 12;
  g.save(); g.translate(x, y); g.scale(s, s);
  g.lineJoin = 'round'; g.lineCap = 'butt'; g.fillStyle = col; g.strokeStyle = o.night ? '#1d2a5a' : INK; g.lineWidth = Math.max(o.night ? 3 : 2.2, 1.5 / s);   // the edge never thinner than 1.5 px
  if (kind === 'tape') {
    if (o.found) { g.globalAlpha *= 0.5; g.fillStyle = '#b9b2ad'; }
    g.beginPath(); g.rect(-12, -8, 24, 16); g.fill(); g.stroke();
    g.fillStyle = o.found ? '#e6e1dc' : '#fff3d6'; g.fillRect(-9.5, -5.5, 19, 5);
    g.fillStyle = INK; for (const d of [-1, 1]) { g.beginPath(); g.arc(d * 5.3, 3.2, 2.6, 0, 7); g.fill(); }
  } else if (kind === 'tagS' || kind === 'tag8') {   // the wall tags on the big map (src/ui/startmap.js): a small dot
    if (o.found) { g.globalAlpha *= 0.5; g.fillStyle = '#9d9499'; }
    g.beginPath(); g.arc(0, 0, 5, 0, 7); g.fill(); g.lineWidth = Math.max(1.6, 1 / s); g.stroke();
  } else if (kind === 'suca') {
    g.beginPath(); g.moveTo(-9, -9); g.lineTo(9, 9); g.moveTo(9, -9); g.lineTo(-9, 9); g.lineCap = 'round';
    g.lineWidth = Math.max(8, 4.5 / s); g.stroke(); g.strokeStyle = col; g.lineWidth = Math.max(4, 2.2 / s); g.stroke();
  } else if (kind === 'player') {
    g.beginPath(); g.arc(0, 0, 9, 0, 7); g.lineWidth = Math.max(7, 6.5 / s); g.strokeStyle = INK; g.stroke(); g.lineWidth = Math.max(3.6, 3.4 / s); g.strokeStyle = col; g.stroke();
  } else if (kind === 'waypoint') {   // a teardrop, tip down at y 13, a small flag on it
    g.beginPath(); g.moveTo(0, 13); g.bezierCurveTo(-4, 6, -10, 2, -10, -3.5); g.arc(0, -3.5, 10, Math.PI, 0); g.bezierCurveTo(10, 2, 4, 6, 0, 13); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = INK; g.fillRect(-3.6, -9.5, 2, 12); g.beginPath(); g.moveTo(-1.8, -9.5); g.lineTo(5.4, -6.5); g.lineTo(-1.8, -3.5); g.closePath(); g.fill();
  } else if (kind === 'target') {
    g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fillStyle = '#fff'; g.fill(); g.stroke();
    g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fillStyle = col; g.fill(); g.stroke();
  } else if (kind === 'pickup') {
    g.beginPath(); g.moveTo(0, -13); g.lineTo(10.5, 0); g.lineTo(0, 13); g.lineTo(-10.5, 0); g.closePath(); g.fill(); g.stroke();
  } else {
    g.beginPath();
    if (kind === 'urgent') { g.moveTo(0, -13); g.lineTo(13, 10); g.lineTo(-13, 10); g.closePath(); }
    else if (SQUARE.has(kind)) rrect(g, -11, -11, 22, 22, 6);
    else if (kind === 'race') g.rect(-11, -11, 22, 22);
    else if (kind === 'memorial') { g.moveTo(-6, 12); g.lineTo(-6, 7); g.arc(0, -1.5, 10.5, 2.2, 0.94); g.lineTo(6, 12); g.closePath(); }   // a crown on a short wide trunk
    else if (kind === 'stele') { g.moveTo(-11, 12); g.lineTo(-11, 8); g.lineTo(-7.5, 8); g.lineTo(-7.5, -5); g.arc(0, -5, 7.5, Math.PI, 0); g.lineTo(7.5, 8); g.lineTo(11, 8); g.lineTo(11, 12); g.closePath(); }   // a slab with a round top on its base
    else if (kind === 'school') { g.moveTo(-11, 11); g.lineTo(-11, -3); g.lineTo(0, -13); g.lineTo(11, -3); g.lineTo(11, 11); g.closePath(); }   // a schoolhouse
    else if (kind === 'shrine') { g.moveTo(-9, 12); g.lineTo(-9, -3); g.arc(0, -3, 9, Math.PI, 0); g.lineTo(9, 12); g.closePath(); }
    else g.arc(0, 0, 12, 0, 7);
    g.fill();
    if (kind === 'race') { g.save(); g.fillStyle = INK; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) & 1) g.fillRect(-11 + i * 5.5, -11 + j * 5.5, 5.5, 5.5); g.restore(); }   // the chip is the flag: the chequers run to the edge, under the outline
    g.stroke();
    glyph(g, kind);
    if (o.night) { g.fillStyle = '#c8d4ff'; g.beginPath(); g.arc(12, -12, 6, 0, 7); g.fill(); g.fillStyle = '#1d2a5a'; g.beginPath(); g.arc(14.5, -13.5, 5, 0, 7); g.fill(); }
  }
  g.restore();
}

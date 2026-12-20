// Private scene. The street stays resident while this room owns the renderer.
// All fittings share one vertex-colour batch. Lamps are baked into surfaces.
import {
  Scene,
  PerspectiveCamera,
  Color,
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  CanvasTexture,
  SRGBColorSpace,
  CircleGeometry,
} from 'three';
import { createCharacter3D } from '../player/character3d.js';

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const PI = Math.PI;
const ink = '#191219',
  brass = '#e6a152';
export function createKrustRoom(spec, drunk, sfx) {
  const scene = new Scene(),
    camera = new PerspectiveCamera(59, 1, 0.035, 25);
  scene.background = new Color(0x170f18);
  const solids = [],
    people = [],
    positions = [],
    colors = [];
  let seed = 76,
    t = 0;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const unit = new BoxGeometry().toNonIndexed(),
    tint = new Color();
  function box(x, y, z, w, h, d, color, roll = 0) {
    const { position: p, normal: n } = unit.attributes;
    const cs = Math.cos(roll),
      sn = Math.sin(roll);
    tint.set(color);
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) * w,
        b = p.getY(i) * h;
      positions.push(x + cs * a - sn * b, y + sn * a + cs * b, z + p.getZ(i) * d);
      const l = 0.78 + 0.32 * n.getY(i) - 0.15 * Math.abs(n.getX(i)) + 0.15 * p.getY(i);
      colors.push(tint.r * l, tint.g * l, tint.b * l);
    }
  }
  function mesh(geometry, options, x = 0, y = 0, z = 0) {
    const m = new Mesh(geometry, new MeshBasicMaterial(options));
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  }
  function panel(x, y, z, w, h, angle, paint) {
    const canvas = document.createElement('canvas');
    const scale = w > 4 ? 4 : 1;
    canvas.width = 512 * scale;
    canvas.height = Math.round((512 * scale * h) / w);
    const g = canvas.getContext('2d');
    g.scale(scale, scale);
    paint(g, 512, canvas.height / scale);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;
    const m = mesh(new PlaneGeometry(w, h), { map, alphaTest: 0.4 }, x, y, z);
    m.rotation.y = angle;
    return m;
  }
  function print(g, text, size, y, fg) {
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.font = 'italic 1000 ' + size + 'px sans-serif';
    g.fillText(text, 256, y, 470);
  }
  function scratch(g, w, h) {
    for (let i = 0; i < 1900; i++) {
      g.fillStyle = i % 2 ? '#ffdea620' : '#0f000047';
      g.fillRect(rand() * w, rand() * h, rand() * 8, rand() * 3);
    }
  }
  // Shadowed floorboards and wall panelling, 5.6 x 9.6 metres.
  box(0, -0.08, 0, 7.4, 0.1, 9.8, ink);
  for (let i = 0; i < 24; i++)
    for (let j = 0; j < 8; j++) {
      const x = (i - 11.5) * 0.3,
        z = (j - 3.5) * 1.4 + (i % 2) * 0.55;
      const glow = clamp(1 - Math.abs(x) * 0.18, 0, 1) * (0.6 + rand() * 0.4);
      box(x, -0.025, z, 0.296, 0.05, 1.39, new Color('#342029').lerp(new Color(z < 0 ? '#7c3526' : '#673928'), glow));
    }
  // Warm spill falls off towards the shelves and corners.
  const light = document.createElement('canvas');
  light.width = light.height = 256;
  const ctx = light.getContext('2d'),
    vignette = ctx.createRadialGradient(128, 120, 16, 128, 120, 162);
  vignette.addColorStop(0, '#ff502619');
  vignette.addColorStop(0.62, '#1d071349');
  vignette.addColorStop(1, '#110912e6');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#13071390';
  ctx.fillRect(175, 12, 81, 177);
  ctx.fillRect(0, 20, 31, 186);
  const spill = new CanvasTexture(light);
  spill.colorSpace = SRGBColorSpace;
  mesh(new PlaneGeometry(5.6, 9.6), { map: spill, transparent: true, depthWrite: false }, 0, 0.003, 0).rotation.x = -PI / 2;
  for (const s of [-1, 1]) {
    box(s * 2.88, 1.8, 0, 0.16, 3.6, 9.8, '#791821');
    if (s < 0) box(0, 1.8, -4.88, 7.3, 3.6, .16, '#541b20');
    for (let i = 0; i < 48; i++) box(s * 2.76, 0.56, (i - 23.5) * 0.2, 0.08, 1.12, 0.194, i % 3 ? '#482421' : '#562924');
    for (const y of [0.09, 1.15, 3.28]) box(s * 2.7, y, 0, 0.14, 0.1, 9.6, ink);
    box(s * 2.68, 3.2, 0, 0.06, 0.025, 9.6, '#ff5931');
    for (const z of [-3.65, -0.7, 2.72]) {
      box(s * 2.71, 2.3, z, 0.18, 2.6, 0.16, ink);
      box(s * 1.42, 3.12, z, 0.028, 0.95, 0.028, ink);
      box(s * 1.42, 2.76, z, 0.41, 0.18, 0.41, '#371923');
      box(s * 1.42, 2.65, z, 0.34, 0.05, 0.34, '#ffb756');
      box(s * 1.42, 2.58, z, 0.12, 0.12, 0.12, '#fff0b2');
    }
  }
  box(0, 3.68, 0, 7.3, 0.16, 9.8, '#806b58');
  for (const z of [-3.65, -0.7, 2.72]) box(0, 3.47, z, 7.2, 0.25, 0.22, ink);
  // Leave the street end of the room open. The folded glass doors and the
  // short stretch of Via Dante share the fittings batch, with no city render.
  box(0, 3.16, 4.88, 7.3, .88, .16, '#6b7764');
  box(0, 2.66, 4.8, 2.3, .16, .32, ink);
  box(0, .01, 4.89, 2.2, .04, .36, '#b48763');
  for (const s of [-1, 1]) {
    box(s*2.37, 1.36, 4.88, 2.56, 2.72, .16, '#6b7764');
    box(s*1.08, 1.31, 4.81, .12, 2.62, .44, ink);
    const x = s*1.08;
    box(x, 1.3, 5.47, .055, 2.56, 1.06, ink);
    for (const y of [.61, 1.94]) box(x*.96, y, 5.47, .03, 1.04, .9, '#344351');
    box(x*.91, 1.13, 5.88, .06, .43, .05, brass);
    for (let i=0; i<12; i++)
      box(x*.93, 1.56 + (i*7%11)*.07, 5.12 + (i*3%10)*.074, .018, .08, .11,
        ['#b84235','#efe4ba','#7294aa'][i%3]);
  }
  // A kerb, lane markings and lit shopfronts give parallax through the exit.
  box(0, -.13, 6.36, 16, .24, 3, '#a18170');
  box(0, -.23, 12, 27, .15, 8.4, '#393440');
  box(0, -.1, 15.78, 26, .2, 2.35, '#857266');
  for (let i=-2; i<=2; i++) {
    box(i*4, -.146, 11.1, 2.15, .01, .11, '#c6ad87');
    const x = i*4.6+.18;
    box(x, 5, 16.95, 4.6, 10, .5, i%2 ? '#694538' : '#90634a');
    box(x, 1.68, 16.62, 3.82, 3.36, .19, '#251c28');
    box(x, 1.39, 16.5, 3.38, 2.58, .06, i%2 ? '#35252d' : '#a96332');
    if (!i) {
      for (const y of [.55, 1.1, 1.65]) {
        box(x, y, 16.42, 3.36, .07, .09, ink);
        for (let j=-4; j<=4; j++) {
          const h = .18 + ((j+4)%3)*.07;
          box(x+j*.33, y+h/2, 16.4, .16, h, .08, j%2 ? '#582421' : '#e3ae58');
        }
      }
      box(x, 2.54, 16.45, 3.28, .09, .08, '#ffe598');
    }
    box(x, 3.44, 16.32, 4, .2, .72, '#ad5131');
    box(x, 3.32, 16.23, 3.43, .055, .09, '#ffcd80');
    for (const s of [-1,1]) {
      box(x+s*.97, 1.4, 16.4, .1, 2.8, .1, ink);
      box(x+s*1.16, 5.61, 16.61, 1.26, 2.27, .2, i*s===1 ? '#ffc779' : '#27212b');
    }
    box(x, 4.46, 16.18, 4.18, .18, 1.18, '#bc9071');
  }
  // Warm windows, railings and the near kerb break up the view from the aisle.
  box(0,-.09,7.83,16,.15,.12,'#d6bc92');
  for (let i=-2;i<=2;i++) {
    const x=i*4.6+.18;
    box(x,5.35,15.65,4.16,.07,.07,ink);
    for (let j=-8;j<=8;j++) box(x+j*.25,4.9,15.65,.035,.92,.04,ink);
    for (const sign of [-1,1]) {
      box(x+sign*1.16,6.76,16.4,1.56,.15,.3,'#c0936b');
      box(x+sign*1.16,5.62,16.46,.07,2.2,.08,ink);
    }
  }
  // A parked red city car across the road, away from the exit path.
  const carStart = positions.length;
  box(1.48, .43, 13.28, 3.53, .61, 1.62, '#aa2724');
  box(1.54, .98, 13.28, 2.24, .57, 1.45, '#29354a');
  box(1.56, 1.3, 13.28, 2.29, .09, 1.5, '#de4732');
  box(1.66, .98, 12.54, .09, .58, .08, ink);
  box(-.21, .51, 12.45, .18, .14, .05, '#ffd692');
  // Only the near side is visible through the doorway.
  for (const x of [.42, 2.63]) {
    for (const [r, z, color] of [[.34, 12.44, ink], [.17, 12.43, '#958780']]) {
      tint.set(color);
      for (let i=0; i<10; i++) {
        const a = i*PI/5, b = a + PI/5;
        positions.push(x,.18,z, x+r*Math.cos(b),.18+r*Math.sin(b),z, x+r*Math.cos(a),.18+r*Math.sin(a),z);
        for (let k=0; k<3; k++) colors.push(tint.r,tint.g,tint.b);
      }
    }
  }
  // A passing car in the near lane. Batch its moving parts separately and
  // keep the parked car in the static mesh. No street simulation indoors.
  const moving = new BufferGeometry();
  moving.setAttribute('position',new Float32BufferAttribute(positions.slice(carStart),3));
  const paint = colors.slice(carStart);
  // The first and third boxes are the body and roof of the passing car.
  const stride = unit.attributes.position.count * 3;
  for (const start of [0, 2*stride]) {
    for(let i=start; i<start+stride; i+=3) {
      const l = paint[i];
      paint[i]=.16*l; paint[i+1]=.68*l; paint[i+2]=l;
    }
  }
  moving.setAttribute('color',new Float32BufferAttribute(paint,3));
  moving.translate(-1.48,0,-13.28);
  const passing = mesh(moving, {vertexColors:true}, 0,0,9.7);
  passing.scale.set(1.08,1.04,1);
  for (const x of [-2.32,2.32]) {
    box(x,.44,5.43,1.85,.08,.44,'#b46736');
    for(const dx of [-.64,.64]) box(x+dx,.2,5.43,.12,.4,.39,'#884721');
  }
  for (const x of [-1.67, 3.7]) {
    box(x, 1.87, 7.45, .09, 3.74, .09, ink);
    box(x, 3.85, 7.45, .32, .43, .32, '#fff0ad');
    box(x, 4.1, 7.45, .45, .09, .45, ink);
  }
  panel(0, 2.96, 4.61, 1, 0.34, PI, (g, w, h) => {
    g.fillStyle = '#17684a';
    g.fillRect(0, 0, w, h);
    print(g, 'USCITA', 106, 128, '#ecffdd');
  });
  // From Via Dante the player faces -Z. The bathroom is straight ahead.
  box(0, 1.24, -4.7, 1.46, 2.48, 0.15, ink);
  box(0, 1.17, -4.6, 1.25, 2.34, 0.075, '#532724');
  for (let i = 0; i < 8; i++) box((i - 3.5) * 0.15, 1.16, -4.55, 0.144, 2.24, 0.03, i % 2 ? '#623229' : '#6d3526');
  box(0.45, 1.08, -4.49, 0.18, 0.044, 0.09, brass);
  panel(0, 1.78, -4.52, 0.52, 0.33, 0, (g, w, h) => {
    g.fillStyle = ink;
    g.fillRect(0, 0, w, h);
    print(g, 'WC', 220, 236, '#ffda94');
  });
  panel(0, 2.89, -4.76, 2.72, 0.66, 0, (g, w, h) => {
    g.fillStyle = '#180f16';
    g.fillRect(0, 0, w, h);
    g.shadowColor = '#ff201a';
    g.shadowBlur = 19;
    print(g, 'K R U S T', 113, 100, '#ffdfb9');
  });
  for (const x of [-1.72, 1.72]) {
    box(x, 1.32, -4.71, 1.41, 2.64, 0.1, '#200f18');
    box(x, 2.53, -4.63, 1.27, 0.03, 0.05, '#fa5423');
    for (let i = 0; i < 7; i++) box(x, 0.24 + i * 0.119, -4.62, 1.14, 0.09, 0.04, '#75422c');
  }
  panel(1.72, 1.79, -4.64, 1.06, 1.19, 0, (g, w, h) => {
    g.fillStyle = '#24101b';
    g.fillRect(0, 0, w, h);
    print(g, 'BIRRE', 106, 118, '#ffcf92');
    for (const [i, text] of ['Moretti', 'Ceres', 'IPA', 'Cisk'].entries()) print(g, text, 74, 216 + i * 94, '#f9e5cc');
    scratch(g, w, h);
  });
  // The TV, AC and bottle cooler face the room beside the street door.
  box(-1.91, 2.25, 4.67, 1.26, 0.79, 0.16, ink);
  panel(-1.91, 2.25, 4.58, 1.14, 0.66, PI, (g, w, h) => {
    g.fillStyle = '#171322';
    g.fillRect(0, 0, w, h);
    print(g, 'NO SIGNAL', 32, 142, '#c9bad8');
  });
  box(-1.92, 3.04, 4.6, 1.52, 0.46, 0.32, '#a9957f');
  for (let i = 0; i < 3; i++) box(-1.92, 2.88 + i * 0.038, 4.43, 1.36, 0.019, 0.02, '#41272a');
  box(2.19, 1.19, 4.3, 1.05, 2.38, 0.76, '#111620');
  panel(2.19, 1.19, 3.9, 0.96, 2.24, PI, (g, w, h) => {
    g.fillStyle = '#1d3c41';
    g.fillRect(0, 0, w, h);
    print(g, 'BIRRA', 94, 123, '#e4eabf');
    for (let r = 1; r <= 5; r++)
      for (let i = 0; i < 7; i++) {
        const a = 18 + i * 70,
          b = 11 + r * 191;
        g.fillStyle = '#aee7d6';
        g.fillRect(0, b + 163, w, 12);
        g.fillStyle = i % 2 ? '#496729' : '#934c20';
        g.fillRect(a, b + 41, 56, 121);
        g.fillRect(a + 18, b, 20, 53);
        g.fillStyle = '#fbcc80';
        g.fillRect(a, b + 78, 56, 47);
      }
  });
  // Three long, red-lit shelves on the LEFT. The bottle labels face +X.
  // Backlit whiskey display, with a chain of little prints below the glass.
  panel(-2.59, 1.68, -0.41, 6.8, 3.3, PI / 2, (g, w, h) => {
    g.fillStyle = '#662623';
    g.fillRect(0, 0, w, h);
    for (let r = 0; r < 3; r++) {
      const y = 19 + r * 43,
        gr = g.createLinearGradient(0, y, 0, y + 43);
      gr.addColorStop(0, r === 1 ? '#32404e' : '#311118');
      gr.addColorStop(1, r === 1 ? '#b2d3ec' : '#8c3829');
      g.fillStyle = gr;
      g.fillRect(0, y, w, 43);
    }
    g.fillStyle = '#cca25f';
    g.fillRect(0, 152, w, 1);
    // Small, original concert snapshots, tilted on individual clips.
    for (let i = 0; i < 15; i++) {
      g.save();
      g.translate(18 + i * 34, 154);
      g.rotate((rand() - 0.5) * 0.31);
      g.fillStyle = '#f1d6a9';
      g.fillRect(-14, 0, 28, 35);
      g.fillStyle = ['#392130', '#68181a', '#173042'][i % 3];
      g.fillRect(-13, 1, 26, 31);
      for (let j = 0; j < 2; j++) {
        const x = j * 11 - 6,
          y = 11 + rand() * 7;
        g.fillStyle = '#130f16';
        g.fillRect(x - 6, y + 4, 12, 27 - y);
        g.fillStyle = rand() > 0.4 ? '#cc8161' : '#854131';
        g.fillRect(x - 4, y - 5, 8, 10);
        g.fillStyle = '#1e1016';
        g.fillRect(x - 5, y - 6, 10, 4);
        g.fillRect(x - 3, y, 6, 1);
      }
      g.fillStyle = '#c49c64';
      g.fillRect(-1, -3, 2, 6);
      g.restore();
    }
    scratch(g, w, h);
  });
  box(-2.41, 0.39, -0.41, 0.5, 0.78, 6.86, '#40221e');
  box(-2.36, 0.81, -0.41, 0.64, 0.083, 6.91, '#6e4631');
  for (const z of [-3.85, -2.13, -0.41, 1.31, 3.03]) {
    box(-2.25, 1.96, z, 0.09, 2.32, 0.09, '#734127');
    for (const y of [0.93, 1.31, 1.46, 1.93, 2.4, 2.55, 3.01]) box(-2.25, y, z, 0.13, 0.046, 0.13, '#b17d48');
  }
  // The principal display has dark labels, the bottles behind the counter are mixed.
  function bottle(x, y, z, dir, style, i) {
    const whiskey = style === 'whiskey',
      h = whiskey ? 0.257 + rand() * 0.052 : 0.19 + rand() * 0.105;
    const w = 0.096 + rand() * 0.03;
    const glass = whiskey
      ? i % 6 === 2
        ? '#86a8ba'
        : '#44322b'
      : ['#61362a', '#344639', '#a46235', '#35222a', '#788488'][Math.floor(rand() * 5)];
    box(x, y + h / 2, z, 0.118, h, w, glass);
    box(x, y + h + 0.055, z, 0.056, 0.125, 0.052, glass);
    box(x, y + h + 0.113, z, 0.06, 0.034, 0.056, whiskey ? ink : i % 3 ? brass : '#92201b');
    const label = whiskey || i % 4 === 0 ? '#19151c' : i % 5 ? '#e2c991' : '#8e332e';
    const stripe = label === ink || label === '#19151c' ? '#e5cca4' : '#56392b';
    box(x + dir * 0.062, y + h * 0.49, z, 0.009, h * 0.66, w * 0.97, label);
    for (const offset of [-0.24, 0, 0.21])
      box(x + dir * 0.068, y + h * (0.5 + offset), z, 0.005, offset ? 0.008 : 0.026, w * (offset ? 0.78 : 0.58), stripe);
    box(x + dir * 0.061, y + h * 0.91, z + w * 0.32, 0.006, h * 0.11, 0.013, '#d2bfa0');
  }
  for (let row = 0; row < 3; row++) {
    const y = 2.55 - row * 0.565;
    box(-2.39, y, -0.41, 0.49, 0.065, 6.84, '#542d21');
    box(-2.14, y - 0.023, -0.41, 0.024, 0.019, 6.78, row === 1 ? '#b9dcfa' : '#d99952');
    for (let i = 0; i < 40; i++) {
      const z = (i - 19.5) * 0.17 - 0.41;
      if (row === 2 && i % 10 === 5) {
        box(-2.32, y + 0.18, z, 0.21, 0.235, 0.25, '#d2ae80');
        box(-2.28, y + 0.08, z, 0.21, 0.11, 0.15, '#b89164');
        for (const sign of [-1, 1]) {
          box(-2.2, y + 0.185, z + sign * 0.057, 0.038, 0.068, 0.068, ink);
          box(-2.33, y + 0.25, z + sign * 0.17, 0.074, 0.06, 0.18, '#b89875');
          box(-2.33, y + 0.315, z + sign * 0.24, 0.06, 0.14, 0.05, '#b89875');
        }
      } else if (row < 2 || (i % 10 !== 4 && i % 10 !== 6)) bottle(-2.33, y + 0.035, z, 1, row < 2 ? 'whiskey' : 'mixed', i);
    }
  }
  // Right wall. Painted rows behind a real wooden shelf lip, tour scarf, headstock and glass rack.
  panel(2.57, 1.72, -0.96, 6.94, 3.26, -PI / 2, (g, w, h) => {
    g.fillStyle = '#862825';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#6d5f50';
    g.fillRect(0, 0, w, 62);
    for (let r = 0; r < 4; r++) {
      const y = 64 + r * 43;
      const gr = g.createLinearGradient(0, y - 42, 0, y);
      gr.addColorStop(0, '#1e100fc2');
      gr.addColorStop(1, '#aa4e250d');
      g.fillStyle = gr;
      g.fillRect(0, y - 42, w, 42);
      for (let i = 0; i < 40; i++) {
        const x = 12.8 * i + rand() * 1.5,
          b = 8 + rand() * 3.6,
          l = 17 + rand() * 10;
        g.fillStyle = ['#241918', '#3f2c13', '#21302b', '#814220', '#52464a'][Math.floor(rand() * 5)];
        g.fillRect(x, y - l, b, l);
        g.fillRect(x + b * 0.3, y - l - 10, b * 0.4, 11);
        g.fillStyle = i % 3 ? '#e9d7ac' : '#ac4e31';
        g.fillRect(x + b * 0.28, y - l - 10, b * 0.44, 3);
        g.fillRect(x + 0.4, y - l * 0.8, b - 0.8, l * 0.54);
        g.fillStyle = '#341b1c';
        g.fillRect(x + 2, y - l * 0.56, b - 4, 1.6);
        g.fillStyle = '#ffebc64d';
        g.fillRect(x + 0.6, y - l, 0.85, l);
      }
      g.fillStyle = '#341919';
      g.fillRect(0, y, w, 4);
    }
    g.fillStyle = '#1d161e';
    g.fillRect(111, 58, 290, 21);
    print(g, 'ROCK OR BUST     AC/DC     WORLD TOUR 2016', 14, 73, '#eda359');
    scratch(g, w, h);
  });
  for (let r = 0; r < 4; r++) box(2.5, 2.48 - r * 0.581, -0.96, 0.19, 0.05, 6.94, '#41221b');
  for (let i = 0; i < 15; i++) bottle(2.47, 1.35, -2.1 + i * 0.16, -1, 'mixed', i);
  // Timber canopy with warm lights above the worn bar.
  box(1.5, 2.68, -0.98, 0.98, 0.2, 7.02, '#42201a');
  box(1, 2.73, -0.98, 0.08, 0.09, 7.09, '#975b34');
  for (const z of [-3.74, -1.72, 0.4, 2.03]) {
    box(1.28, 2.53, z, 0.18, 0.17, 0.18, '#ffedb2');
    box(1.28, 2.44, z, 0.135, 0.035, 0.135, '#fffedd');
  }
  for (let i = 0; i < 8; i++) {
    const z = 0.78 + 0.15 * i;
    box(1.62, 2.54, z, 0.028, 0.14, 0.028, '#b5a794');
    box(1.62, 2.38, z, 0.107, 0.19, 0.11, '#756968');
    box(1.62, 2.28, z, 0.118, 0.018, 0.118, '#ded1b9');
  }
  // Long counter on the RIGHT. Local coordinates run from the bathroom
  // towards the entrance, with positive depth pointing out into the aisle.
  const counter = (u, y, v, w, h, d, c) => box(1.57 - v, y, u - 1.05, d, h, w, c);
  counter(0, 0.52, -0.02, 6.98, 1.04, 0.68, '#30151a');
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 16; i++) {
      const u = (i - 7.5) * 0.434 + (j % 2 ? 0.108 : 0);
      counter(u, 0.14 + j * 0.242, 0.344, 0.427, 0.235, 0.041, (i + j) % 3 ? '#ad8050' : '#b68b59');
    }
  counter(0, 0.95, 0.395, 7.01, 0.12, 0.155, '#28181a');
  counter(0, 1.065, 0.0, 7.12, 0.12, 0.92, '#3c231d');
  // Scuffed top, rubber drip mat, coasters and a half-finished pint.
  for (let i = 0; i < 96; i++)
    counter(
      rand() * 6.5 - 3.25,
      1.126,
      -0.42 + rand() * 0.84,
      0.03 + rand() * 0.42,
      0.002,
      0.004,
      i % 2 ? '#91633c' : '#6b402b',
    );
  counter(1.37, 1.132, 0.26, 1.15, 0.012, 0.22, ink);
  for (let i = 0; i < 21; i++) counter(0.86 + i * 0.051, 1.143, 0.26, 0.012, 0.01, 0.19, '#544045');
  for (const x of [-2.1, -1.65, -0.45, 0.38, 2.43]) {
    counter(x, 1.136, 0.17, 0.18, 0.012, 0.18, '#d6b27d');
    if (x < -0.5 || x > 2) {
      counter(x, 1.265, 0.17, 0.12, 0.25, 0.12, '#d37a22');
      counter(x, 1.405, 0.17, 0.126, 0.038, 0.126, '#fff2d5');
    }
  }
  counter(0, 0.95, 0.42, 7.08, 0.035, 0.03, '#ff772c');
  counter(0, 0.22, 0.56, 6.84, 0.048, 0.05, brass);
  for (const x of [-3, -1.5, 0, 1.5, 3]) counter(x, 0.22, 0.46, 0.05, 0.05, 0.19, brass);
  for (const x of [-2.6, -1.47, 2.7]) {
    counter(x, 0.38, 1.09, 0.108, 0.76, 0.108, '#857273');
    counter(x, 0.055, 1.09, 0.49, 0.09, 0.49, ink);
    counter(x, 0.78, 1.09, 0.48, 0.13, 0.48, '#a32d28');
    solids.push([0.48, x - 1.05, 0.24, 0.24]);
  }
  for (let i = 0; i < 3; i++) {
    const x = 1.06 + i * 0.31;
    counter(x, 1.36, 0.05, 0.074, 0.48, 0.074, brass);
    counter(x, 1.46, -0.07, 0.06, 0.06, 0.29, '#d8b378');
    panel(1.47, 1.64, x - 1.05, 0.275, 0.275, -PI / 2, (g, w, h) => {
      g.fillStyle = ink;
      g.fillRect(0, 0, w, h);
      for (const [r, c] of [
        [249, '#dac188'],
        [221, ['#c33622', '#145435', '#c78923'][i]],
      ]) {
        g.fillStyle = c;
        g.beginPath();
        g.arc(256, 256, r, 0, PI * 2);
        g.fill();
      }
      print(g, ['ROSSA', 'IPA', 'CISK'][i], 125, 298, '#fff2c9');
    });
  }
  // Flying V in the recess to the left of the bathroom.
  for (const sign of [-1, 1]) box(-1.72 + sign * 0.155, 1.41, -4.54, 0.19, 0.74, 0.13, '#d62b27', sign * 0.46);
  box(-1.72, 1.99, -4.54, 0.115, 0.82, 0.085, '#874531');
  for (let i = 0; i < 10; i++) box(-1.72, 1.68 + i * 0.07, -4.49, 0.12, 0.01, 0.01, brass);
  box(-1.72, 2.38, -4.54, 0.18, 0.19, 0.095, '#dc4936', -0.3);
  // The register, blue display, tips jar and a stack of cups.
  box(1.48, 1.254, -1.59, 0.41, 0.25, 0.49, ink);
  box(1.27, 1.31, -1.59, 0.014, 0.04, 0.34, '#aef5ff');
  box(1.55, 1.474, -1.59, 0.07, 0.21, 0.31, '#403331');
  box(1.44, 1.294, -1.06, 0.23, 0.34, 0.22, '#9b754c');
  panel(1.31, 1.33, -1.06, 0.21, 0.14, -PI / 2, (g, w, h) => {
    g.fillStyle = '#ffdc9f';
    g.fillRect(0, 0, w, h);
    print(g, 'TIPS', 164, 218, ink);
  });
  for (let i = 0; i < 11; i++) box(1.54, 1.16 + i * 0.03, -1.32, 0.12, 0.028, 0.12, i % 2 ? '#918888' : '#cebfab');
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  mesh(geo, { vertexColors: true });
  unit.dispose();

  function actor(look, x, z, yaw) {
    const a = createCharacter3D(look);
    a.root.position.set(x, 0, z);
    a.root.rotation.y = yaw;
    a.material.color.set('#ffd6bd');
    scene.add(a.root);
    const shadow = mesh(new CircleGeometry(0.36, 12), { color: 0x13090c, transparent: true, opacity: 0.58 }, x, 0.008, z);
    shadow.rotation.x = -PI / 2;
    return { a, x, z, yaw, shadow };
  }
  function local(look, x, z, yaw) {
    people.push(actor({ topCol: 'black', botCol: 'black', ...look }, x, z, yaw));
    if (x < 1) solids.push([x, z, 0.23, 0.23]);
  }
  local(
    {
      top: 'metal',
      hair: 'short',
      hat: 'cap',
      hatCol: 'black',
      glasses: 'optical',
      beard: 'longbeard',
      leftArm: 'Blackwork',
      rightArm: 'Marina',
      broad: true,
    },
    2.19,
    -0.43,
    -1.45,
  );
  local({ top: 'sigil', hair: 'waves', hairCol: 'brown' }, 0.35, -3.06, 1.54);
  local({ body: 'female', hair: 'waves', hairCol: 'red', top: 'bomber' }, -1.53, 0.04, 0.54);
  local({ hair: 'fade', beard: 'trim', top: 'metal', earring: true }, -1.12, 1.08, -2.73);
  const me = actor(spec, -0.32, 2.47, PI);
  function clear(x, z) {
    return (
      x > -1.8 &&
      x < 0.78 &&
      z > -4.09 &&
      z < 4.21 &&
      !solids.some(([cx, cz, w, d]) => Math.abs(x - cx) < w + 0.29 && Math.abs(z - cz) < d + 0.29)
    );
  }
  // Contact uses the room's own coordinates. Never send a street attack.
  let swing = Infinity, victim = null;
  function slap() {
    if (victim || swing < .42) return;
    swing = 0;
    sfx('swish', 1);
  }
  function contact(vx, vz) {
    let closest = 1.75;
    for (const p of people) {
      const x = p.x - me.x, z = p.z - me.z, distance = Math.hypot(x,z);
      if (distance > closest || x*vx + z*vz < distance*.54) continue;
      // The staff member behind the counter is only reachable across the bar.
      if (p.x > 1 && (me.z < -1.9 || me.z > .78)) continue;
      closest = distance;
      victim = p;
    }
    if (victim) {
      sfx('slap', 1);
      retaliate();
    }
  }
  // One short, room-local sequence. Move the scuffle into clear floor space
  // and keep the stool lane clear. Vicé takes the short route over the bar.
  let fight = null;
  function retaliate() {
    const x = -.76, z = clamp(me.z, -3, 2.5);
    const slots = [[.04,z], [x,z-.8], [-1.56,z], [x,z+.8]];
    const attacks = people.map((p,i) => {
      const [tx,tz] = slots[i];
      const vault = i === 0 ? .56 : 0;
      const startX = vault ? tx : p.x;
      const delay = p === victim ? .24 : .08;
      const run = Math.hypot(tx-startX,tz-p.z) / 5.6;
      return {p, tx, tz, vault, startX, delay, run, ready:delay+vault+run};
    }).sort((a,b)=>a.ready-b.ready);
    let last = .45;
    for (const a of attacks) {
      last = a.hit = Math.max(last + .30, a.ready + .18);
    }
    fight = { x, z, attacks, t:0, hits:0, end:last+.35 };
    for (const p of people) p.shadow.visible = p.a.root.visible = true;
    me.a.root.visible = true;
  }
  function scuffle(dt) {
    const f = fight, before = f.t;
    f.t += dt;
    const gather = Math.min(1, f.t / .45);
    const x = me.x + (f.x-me.x)*gather, z = me.z + (f.z-me.z)*gather;
    let kickX = 0, kickZ = 0, impact = 0;
    for (const a of f.attacks) {
      const { p, tx, tz, vault, startX, delay, run, hit } = a;
      const elapsed = f.t-delay;
      const jump = vault && elapsed >= 0 && elapsed < vault ? elapsed/vault : null;
      const travel = clamp((elapsed-vault)/Math.max(.001,run),0,1);
      const px = vault && elapsed < vault ? p.x + (startX-p.x)*Math.max(0,elapsed/vault) : startX+(tx-startX)*travel;
      const pz = p.z+(tz-p.z)*travel;
      const age = f.t-hit;
      const reach = .14*Math.max(0,1-Math.abs(age)/.14);
      const yaw = jump != null ? -PI/2 : travel>0 && travel<1 ? Math.atan2(tx-startX,tz-p.z) : Math.atan2(x-px,z-pz);
      const stagger = p===victim ? Math.sin(PI*Math.min(1,f.t/.26)) : 0;
      p.a.root.rotation.set(-.22*stagger,yaw,.14*stagger,'YXZ');
      p.a.root.position.set(px+Math.sin(yaw)*reach,jump==null ? 0 : 1.36*Math.sin(PI*jump),pz+Math.cos(yaw)*reach);
      p.shadow.position.set(px,.008,pz);
      p.a.foot(dt,travel>0 && travel<1 ? 5.6 : 0,jump,0,false,slapPhase(age+.12));
      if (before < hit && age >= 0) {
        f.hits++;
        sfx('slap',1);
      }
      if (age>=0 && age<.26) {
        impact = Math.sin(PI*Math.sqrt(age/.26));
        kickX = (x-tx)*impact;
        kickZ = (z-tz)*impact;
      }
    }
    const down = clamp((f.t-f.end+.32)/.32,0,1);
    me.a.root.rotation.set(.29*kickZ + .48*down,me.yaw,-.29*kickX,'ZXY');
    me.a.root.position.set(x+kickX*.09,-.43*down,z+kickZ*.09);
    me.shadow.position.set(x,.008,z);
    // Look down the aisle from the longer end, clear of the pendant lights.
    const side = f.z>1.02 ? -1 : 1;
    camera.position.set(-.22,3.19,z+side*(3.30-impact*.13));
    camera.lookAt(x,1-down*.27,z);
  }
  function slapPhase(s) {
    return s < 0 || s >= .34 ? -1 : s < .077 ? 0 : s < .255 ? 1 : 2;
  }
  function frame(dt, forward, turn, run, renderer) {
    t += dt;
    if (victim) forward = turn = 0;
    me.yaw += turn * 2.64 * dt;
    const vx = Math.sin(me.yaw),
      vz = Math.cos(me.yaw);
    if (swing < .11 && swing + dt >= .11) contact(vx, vz);
    swing += dt;
    const phase = slapPhase(swing);
    const speed = victim ? 0 : forward * (run ? 4.8 : 2.6),
      dx = speed * vx * dt,
      dz = speed * vz * dt;
    const x = me.x,
      z = me.z;
    if (clear(x + dx, z)) me.x += dx;
    if (clear(me.x, z + dz)) me.z += dz;
    me.a.root.position.set(me.x, 0, me.z);
    me.a.root.rotation.y = me.yaw;
    me.shadow.position.set(me.x, 0.008, me.z);
    me.a.foot(dt, (Math.hypot(me.x - x, me.z - z) / Math.max(0.001, dt)) * Math.sign(speed), null, 0, false, phase);
    if (fight) scuffle(dt);
    else follow(vx, vz, dt);
    passing.position.x = 19 - ((t*5.2+3)%38);
    passing.visible = camera.position.z < 4.5 && Math.abs(passing.position.x)<14;
    const aspect = renderer.domElement.clientWidth / renderer.domElement.clientHeight;
    if (camera.aspect !== aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    drunk.render(renderer, scene, camera);
  }
  function follow(vx, vz, dt) {
    for (const [i, p] of people.entries()) {
      p.a.foot(dt, 0);
      p.a.root.rotation.y = p.yaw + Math.sin(t * 1.36 + i) * 0.135;
    }
    // Pull the boom in along its own axis at walls, never through the bar.
    let boom = 2.48;
    if (vx) boom = Math.min(boom, ((vx > 0 ? 2.01 : 1.05) + Math.sign(vx) * me.x) / Math.abs(vx));
    if (vz) boom = Math.min(boom, ((vz > 0 ? 4.35 : 4.47) + Math.sign(vz) * me.z) / Math.abs(vz));
    me.a.root.visible = boom > 0.86;
    // A patron between the player and the lens should never fill the view.
    for (const p of people) {
      const a = me.x - p.x,
        b = me.z - p.z,
        u = a * vx + b * vz;
      p.a.root.visible = !(u > 0 && u < boom + 0.28 && Math.abs(a * vz - b * vx) < 0.46);
      p.shadow.visible = p.a.root.visible;
    }
    camera.position.set(me.x - vx * boom, 1.63 + 0.24 * boom, me.z - vz * boom);
    camera.lookAt(me.x + vx * 1.27, 1.26, me.z + vz * 1.27);
  }
  return {
    frame, slap,
    get hits() { return fight?.hits || 0; },
    get knockedOut() { return fight && fight.t >= fight.end; },
    get atExit() { return Math.abs(me.x) < .92 && me.z > 3.96; },
    get ejected() { return !!victim; },
    // The WC is centred on the back wall. Keep the adjacent stalls out of range.
    get atBathroom() { return Math.abs(me.x) < .83 && me.z < -3.25; },
    get atBar() {
      return me.x > -0.46 && me.z < 0.78 && me.z > -1.97;
    },
    dispose() {
      me.a.dispose();
      for (const p of people) p.a.dispose();
      scene.traverse((m) => {
        if (m.isMesh) {
          m.geometry.dispose();
          m.material.map?.dispose();
          m.material.dispose();
        }
      });
      scene.clear();
    },
  };
}

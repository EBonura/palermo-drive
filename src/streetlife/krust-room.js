// Private scene. The street stays resident while this room owns the renderer.
// All fittings share one vertex-colour batch. Lamps are baked into surfaces.
import {
  Scene,
  Sprite, SpriteMaterial, AdditiveBlending,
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
import { passage, terracotta, cooler, wallDetails } from './krust-fittings.js';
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
    // Warm shelf light and dark wood below the waist. Bake at construction.
    const illumination = Math.abs(x) > .85 && z < 4.6 && z > -4.55 && y > 0 && y < 3.5
      ? y < .92 ? .52 : y > 2.8 ? .67 : 1 : 1;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) * w,
        b = p.getY(i) * h;
      positions.push(x + cs * a - sn * b, y + sn * a + cs * b, z + p.getZ(i) * d);
      const l = (0.78 + 0.32 * n.getY(i) - 0.15 * Math.abs(n.getX(i)) + 0.15 * p.getY(i)) * illumination;
      colors.push(tint.r * l, tint.g * l, tint.b * l);
    }
  }
  function mesh(geometry, options, x = 0, y = 0, z = 0) {
    const m = new Mesh(geometry, new MeshBasicMaterial(options));
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  }
  function panel(x, y, z, w, h, angle, paint, width = w > 4 ? 2048 : 512) {
    const canvas = document.createElement('canvas');
    const scale = width / 512;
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
  // The tiles and their pools of light share a single opaque floor.
  const floor = document.createElement('canvas');
  floor.width = 512;
  floor.height = 1024;
  terracotta(floor.getContext('2d'), rand);
  const tiles = new CanvasTexture(floor);
  tiles.colorSpace = SRGBColorSpace;
  tiles.anisotropy = 4;
  mesh(new PlaneGeometry(5.6, 12.2), { map: tiles }, 0, 0, -1.3).rotation.x = -PI / 2;
  for (const s of [-1, 1]) {
    box(s * 2.88, 1.8, 0, 0.16, 3.6, 9.8, '#791821');
    for (let i = 0; i < 48; i++) box(s * 2.76, 0.56, (i - 23.5) * 0.2, 0.08, 1.12, 0.194, i % 3 ? '#482421' : '#562924');
    for (const y of [0.09, 1.15, 3.28]) box(s * 2.7, y, 0, 0.14, 0.1, 9.6, ink);
  }
  // Plaster with a luminous strip over the bar and a darker left edge.
  panel(0, 3.6, 0, 5.6, 9.6, 0, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, w, 0);
    sky.addColorStop(0, '#4c4139');
    sky.addColorStop(.46, '#b29e85');
    sky.addColorStop(.75, '#95816d');
    sky.addColorStop(1, '#443733');
    g.fillStyle = sky;
    g.fillRect(0,0,w,h);
    for (const z of [-3.1, -1.72, .4, 2.03]) {
      const pool = g.createRadialGradient(360,h/2-z*91,4,360,h/2-z*91,142);
      pool.addColorStop(0,'#ffde9a6f');
      pool.addColorStop(1,'#ffc35500');
      g.fillStyle = pool;
      g.fillRect(0,0,w,h);
    }
  }, 256).rotateX(PI/2);
  box(-.19,3.58,.33,.31,.042,.31,'#887768');
  for(let i=-4;i<=4;i++) box(-.19+i*.028,3.55,.33,.015,.018,.24,ink);
  for (const s of [-1,1]) box(s * 2.6, 3.47, 0, .41, .27, 9.66, '#bdac98');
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
    // Warm shelf light and dark wood below the waist. Bake at construction.
    const illumination = Math.abs(x) > .85 && z < 4.6 && z > -4.55 && y > 0 && y < 3.5
      ? y < .92 ? .52 : y > 2.8 ? .67 : 1 : 1;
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
  const fittings = { box, panel, rand, print, scratch };
  passage(fittings);
  wallDetails(fittings);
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
  // Bottle labels face +X. Below them is a glass-fronted row of records.
  // Backlit whiskey display, with a chain of little prints below the glass.
  panel(-2.59, 1.68, -0.41, 6.8, 3.3, PI / 2, (g, w, h) => {
    g.fillStyle = '#731817';
    g.fillRect(0, 0, w, h);
    for (let r = 0; r < 3; r++) {
      const y = 3 + r * 41,
        gr = g.createLinearGradient(0, y, 0, y + 43);
      gr.addColorStop(0, r === 1 ? '#6f7070' : '#311118');
      gr.addColorStop(1, r === 1 ? '#fff7de' : '#94251d');
      g.fillStyle = gr;
      g.fillRect(0, y, w, 43);
    }
    g.fillStyle = '#cca25f';
    g.fillRect(0, 152, w, 1);
    for (let i = 0; i < 18; i++) {
      const x = 5 + i * 28;
      g.fillStyle = ['#281a1b','#543537','#1d2630','#c1a272'][i % 4];
      g.fillRect(x, 124, 27, 25);
      g.fillStyle = i % 4 === 3 ? ink : '#dfc398';
      g.font = 'bold 5px serif';
      g.fillText(['DOOM','LIVE','KRUST','ROCK'][i % 4], x + 2, 130);
      g.beginPath();
      if (i % 3 === 2) {
        g.moveTo(x+2,146);g.lineTo(x+13,132);g.lineTo(x+24,146);
      } else g.arc(x + 14, 139, i%3 ? 6 : 8, 0, 2 * PI);
      g.fill();
      g.fillStyle = ink;
      for (const d of [-3, 3]) g.fillRect(x + 13 + d, 138, 2, 3);
    }
    const strip = g.createLinearGradient(0, 150, 0, 191);
    strip.addColorStop(0, '#ffd570'); strip.addColorStop(.2, '#ff994176'); strip.addColorStop(1, '#861d1300');
    g.fillStyle = strip;
    g.fillRect(0, 150, w, 41);
    g.fillStyle = '#ffc677';
    g.fillRect(0, 151, w, 1.5);
    // Small, original concert snapshots, tilted on individual clips.
    for (let i = 0; i < 15; i++) {
      g.save();
      g.translate(18 + i * 34, 154 + rand()*4);
      g.rotate((rand() - 0.5) * 0.51);
      g.fillStyle = '#f1d6a9';
      g.fillRect(-14, 0, 28, 35);
      g.fillStyle = ['#392130', '#68181a', '#173042', '#c29967', '#f8cd87'][i % 5];
      g.fillRect(-13, 1, 26, 31);
      if (i%5 === 4) {
        g.fillStyle = '#69321c';
        for(let row=0;row<7;row++)g.fillRect(-9,6+row*3,12+rand()*7,1.2);
      } else for (let j = 0; j < 2; j++) {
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
      ? i % 9 === 2
        ? '#a8a597'
        : '#44322b'
      : ['#61362a', '#344639', '#a46235', '#35222a', '#788488'][Math.floor(rand() * 5)];
    box(x, y + h / 2, z, 0.118, h, w, glass);
    box(x, y + h + 0.055, z, 0.056, 0.125, 0.052, glass);
    box(x, y + h + 0.113, z, 0.06, 0.034, 0.056, whiskey ? ink : i % 3 ? brass : '#92201b');
    const label = (whiskey && i % 9 !== 2) || i % 4 === 0 ? '#19151c' : i % 5 ? '#e2c991' : '#8e332e';
    const stripe = label === ink || label === '#19151c' ? '#e5cca4' : '#56392b';
    box(x + dir * 0.062, y + h * 0.49, z, 0.009, h * 0.66, w * 0.97, label);
    for (const offset of [-0.24, 0, 0.21])
      box(x + dir * 0.068, y + h * (0.5 + offset), z, 0.005, offset ? 0.008 : 0.026, w * (offset ? 0.78 : 0.58), stripe);
    box(x + dir * 0.061, y + h * 0.91, z + w * 0.32, 0.006, h * 0.11, 0.013, '#d2bfa0');
  }
  for (let row = 0; row < 3; row++) {
    const y = 2.74 - row * 0.55;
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
  for (const y of [3.29, 1.32]) box(-2.39, y, -.41, .52, .079, 6.88, '#45241b');
  box(-2.2, 1.27, -.41, .08, .023, 6.8, '#ffd793');
  // A couple of framed prints and loose flyers on the long ledge.
  for (const [z,h,color] of [[2.31,.33,brass],[1.86,.27,'#321c1c'],[.68,.4,'#ffebba'],[-2.51,.34,brass]]) {
    box(-2.43, .848+h/2, z, .042, h, .31, color);
    box(-2.402, .848+h/2, z, .018, h-.045, .27, '#cfb583');
    for (let j=0;j<5;j++) box(-2.39, .93+j*.033, z, .01, .013, j===4?.2:.13, '#693626');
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
  // One shared falloff texture, with no light passes or bloom framebuffer.
  const lamp = document.createElement('canvas');
  lamp.width = lamp.height = 64;
  const glow = lamp.getContext('2d');
  const falloff = glow.createRadialGradient(32,32,0,32,32,32);
  falloff.addColorStop(0, '#ffffe6eb');
  falloff.addColorStop(.18, '#ffde9a78');
  falloff.addColorStop(.5, '#ffa34721');
  falloff.addColorStop(1, '#ff8e3300');
  glow.fillStyle = falloff;
  glow.fillRect(0,0,64,64);
  const haze = new SpriteMaterial({map:new CanvasTexture(lamp), blending:AdditiveBlending,
    transparent:true, depthWrite:false});
  function halo(x,y,z,size) {
    const sprite = new Sprite(haze);
    sprite.position.set(x,y,z);
    sprite.scale.set(size,size,1);
    scene.add(sprite);
  }
  halo(-1.12,2.45,-6.97,.91);
  for (const z of [-3.1, -1.72, 0.4, 2.03]) {
    halo(1.015,2.4,z,1.24);
    box(1.13, 2.55, z, .083, .12, .083, brass);
    for (const [y, w] of [[2.49, .14], [2.43, .2], [2.37, .17]]) {
      box(1.13, y, z, w, .061, w, y === 2.43 ? '#fffddd' : '#ffdf94');
      for (const s of [-1,1]) box(1.13 - w/2, y, z + s*w*.29, .008, .06, .014, '#ffeaaa');
    }
  }
  for (const z of [-4.07, -.79, 2.31]) {
    box(1.24, 1.86, z, .116, 1.47, .116, '#3e211d');
    for (const y of [1.19,1.27,2.28,2.43,2.51]) box(1.24,y,z,.164,.043,.164,'#805032');
  }
  for (const z of [-3.92, 1.95]) {
    box(2.37, 1.19, z, .56, 2.38, .94, ink);
    panel(2.08, 1.22, z, .85, 2.04, -PI/2, cooler, 256);
  }
  panel(2.25, 2.24, .41, 1.35, .23, -PI/2, (g,w,h) => {
    g.fillStyle = '#104937';
    g.fillRect(0,0,w,h);
    g.shadowColor = '#00ff85';
    g.shadowBlur = 12;
    print(g, 'JAMESON', 78, 72, '#9fffd7');
  }, 256);
  // Merch hangs from the end of the beam.
  panel(1.01, 2.03, -3.56, .81, .89, -PI/2, (g) => {
    g.fillStyle = '#16131a';
    g.beginPath();
    for (const [x,y] of [[2,67],[179,0],[226,44],[286,44],[333,0],[510,67],[474,211],[410,183],[420,552],[92,552],[102,183],[38,211]])
      g.lineTo(x,y);
    g.fill();
    print(g, 'TERRORAGE', 43, 152, '#d5d4d3');
    g.strokeStyle = '#bcb6b6';
    g.lineWidth = 7;
    for(let i=0;i<12;i++){
      g.beginPath();
      g.moveTo(149+i*19,187);
      g.lineTo(256,429-i%2*52);
      g.lineTo(352-i*18,207);
      g.stroke();
    }
  },256);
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
      counter(u, 0.14 + j * 0.242, 0.344, 0.427, 0.235, 0.041, (i + j) % 3 ? '#392225' : '#462829');
    }
  counter(0, 0.95, 0.395, 7.01, 0.12, 0.155, '#28181a');
  counter(0, 1.065, 0.0, 7.12, 0.12, 0.92, '#865639');
  // Scuffed top, rubber drip mat, coasters and a half-finished pint.
  for (let i = 0; i < 96; i++)
    counter(
      rand() * 6.5 - 3.25,
      1.126,
      -0.42 + rand() * 0.84,
      0.03 + rand() * 0.42,
      0.002,
      0.004,
      i % 2 ? '#d5aa69' : '#402522',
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
    for (const side of [-1, 1]) {
      for (const edge of [-1, 1]) counter(x + .158 * edge, .38, 1.09 + .158 * side, .052, .76, .052, '#442721');
      counter(x, .22, 1.09 + .158 * side, .34, .043, .043, '#69402e');
      counter(x + .158 * side, .22, 1.09, .043, .043, .34, '#69402e');
    }
    if (x < -2 || x > 2) {
      const cx = .48, cz = x - 1.05;
      for(let i=0;i<14;i++){
        const a = i*PI/7, b = (i+1)*PI/7;
        const ax = cx+.245*Math.cos(a), az = cz+.245*Math.sin(a);
        const bx = cx+.245*Math.cos(b), bz = cz+.245*Math.sin(b);
        positions.push(cx,.82,cz, bx,.82,bz, ax,.82,az);
        positions.push(ax,.82,az, bx,.82,bz, ax,.74,az, bx,.82,bz, bx,.74,bz, ax,.74,az);
        tint.set('#97603b');
        for(let j=0;j<9;j++) {
          const l=j===0?1.2:j<3?.85:.33;
          colors.push(tint.r*l,tint.g*l,tint.b*l);
        }
      }
    } else counter(x, .78, 1.09, .48, .094, .48, '#805134');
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
      z > -6.79 &&
      (z > -4.32 || (x > -.8 && x < .46)) &&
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
    if (vz) boom = Math.min(boom, ((vz > 0 ? 6.94 : 4.47) + Math.sign(vz) * me.z) / Math.abs(vz));
    // Clip the camera boom against the jambs and fridge when crossing
    // the threshold in either direction, including sideways or in reverse.
    if (Math.min(me.z, me.z - boom * vz) < -4.39) {
      // Each obstacle occupies the rear half-space beyond its front face
      // and the strip to one side. Intersect both intervals along the ray.
      function clip(side, edge, front) {
        let from = 0, to = boom;
        const dx = (me.x - edge) * side, dz = front - me.z;
        if (vz > 0) from = Math.max(from, -dz / vz);
        else if (dz < 0) return;
        else if (vz < 0) to = Math.min(to, -dz / vz);
        const v = -vx * side;
        if (v > 0) from = Math.max(from, -dx / v);
        else if (dx < 0) return;
        else if (v < 0) to = Math.min(to, -dx / v);
        if (from <= to) boom = from;
      }
      clip(-1, -.97, -4.39);
      clip(1, .93, -4.39);
      clip(1, .63, -5.14);
    }
    me.a.root.visible = boom > 0.86;
    // A patron between the player and the lens should never fill the view.
    for (const p of people) {
      const a = me.x - p.x,
        b = me.z - p.z,
        u = a * vx + b * vz;
      p.a.root.visible = !(u > 0 && u < boom + 0.28 && Math.abs(a * vz - b * vx) < 0.46);
      p.shadow.visible = p.a.root.visible;
    }
    const lensZ = me.z - vz * boom;
    // Ease under the ornament at the arch in either direction.
    const underArch = clamp((1.65 - Math.abs(lensZ + 4.6)) / 1.2, 0, 1);
    camera.position.set(me.x - vx * boom, 1.63 + (0.24 - .11 * underArch) * boom, lensZ);
    camera.lookAt(me.x + vx * 1.27, 1.26, me.z + vz * 1.27);
  }
  return {
    frame, slap,
    get hits() { return fight?.hits || 0; },
    get knockedOut() { return fight && fight.t >= fight.end; },
    get atExit() { return Math.abs(me.x) < .92 && me.z > 3.96; },
    get ejected() { return !!victim; },
    // The WC is centred on the back wall. Keep the adjacent stalls out of range.
    get atBathroom() { return Math.abs(me.x + .29) < .76 && me.z < -5.87; },
    get atBar() {
      return me.x > -0.46 && me.z < 0.78 && me.z > -1.97;
    },
    dispose() {
      haze.map.dispose();
      haze.dispose();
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

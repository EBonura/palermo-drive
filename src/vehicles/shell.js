// Below about 40 pixels at phone resolution a garage rig uses one opaque
// silhouette. Keep the original wheelbase and paint, and share a single
// material across every livery. Sizes are in metres, +Z forwards.
import * as THREE from 'three';


const cache = new WeakMap();
const glass = 0x394450, trim = 0x202127, tyre = 0x19191b, ivory = 0xeee3cc;
const cube = new THREE.BoxGeometry().toNonIndexed().attributes.position;

function build(tpl, level) {
  const bike = ['vespa','motorino','scooterone'].includes(tpl.type);
  const bus = tpl.type === 'autobus', truck = tpl.type === 'camion', car = tpl.type === 'tascia';
  const w = bike ? .44 : bus || truck ? 2.38 : car ? 1.65 : 1.32;
  const l = tpl.A.len || 3.2;
  const pos = [], colors = [];
  function box(x,y,z,width,height,length,color) {
    const c = new THREE.Color(color ?? 0xffffff);
    for (let i=0; i<cube.count; i++) {
      pos.push(x+cube.getX(i)*width,y+cube.getY(i)*height,z+cube.getZ(i)*length);
      colors.push(c.r,c.g,c.b);
    }
  }
  const roof = bike ? 1.05 : bus ? 3.1 : truck ? 2.8 : car ? 1.45 : 1.94;
  const belt = bike ? .69 : bus ? 1.3 : truck ? 1.75 : car ? .88 : 1;
  box(0,(belt+.23)/2,0,w,belt-.23,l);
  const cab = bus ? .98 : truck ? .28 : bike ? .18 : car ? .61 : .84;
  const z = (truck ? .35 : bike ? .28 : car ? -.04 : bus ? 0 : -.06)*l;
  box(0,(belt+roof)/2,z,w*.94,roof-belt,cab*l,glass);
  box(0,roof,z,w*.96,.12,cab*l,bus || tpl.type === 'calessino' ? ivory : undefined);
  if (level < 2) {
    for (const wheel of tpl.wheels) {
      box(wheel.x,wheel.r,wheel.z,wheel.w,wheel.r*2,wheel.r*1.72,tyre);
    }
    if (tpl.type === 'lapa50') box(0,1.15,-.22*l,w,1.45,l*.55,ivory);
    if (level === 0) {
      for (const s of [-1,1]) {
        const x = s*w*.36;
        box(x,belt*.74,l*.5,.18,.12,.04,ivory);
        box(x,belt*.74,-l*.5,.17,.13,.04,0xaf2023);
        if (!bike) box(s*w*.46,(belt+roof)/2,z,.065,roof-belt,.13);
      }
      box(0,.31,-l*.5,w,.1,.09,trim);
    }
  } else {
    box(0,.18,0,w*.86,.27,l*.77,tyre);
    if (tpl.type === 'lapa50') box(0,1.15,-.22*l,w,1.45,l*.55,ivory);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}

export function attachShell(root, tpl, body) {
  if (tpl.A.kind === 'horse') return;
  let shapes = cache.get(tpl);
  if (!shapes) {
    shapes = [0,1,2].map(i => build(tpl,i));
    cache.set(tpl,shapes);
    root.parts[0].high.addEventListener('dispose', () => shapes.forEach(g => g.dispose()));
  }
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
  const shell = new THREE.Mesh(shapes[0],paint);
  shell.visible = false;
  shell.userData.showsInDraw = true;   // chosen by its size on the screen, inside the draw: its program must be there before (src/render/warm.js)
  shell.userData.shapes = shapes;
  const tint = new THREE.Color();
  shell.onBeforeRender = () => {
    paint.color.copy(tint.copy(body?.color || white).lerp(white,.2));
  };
  root.add(shell);
  root.shell = shell;
}
const white = new THREE.Color(0xffffff);

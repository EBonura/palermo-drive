// One recipe per Sacchiatta object. Full meshes are baked offline for the
// rotating viewer and inventory. Hunt pickups use the same recipes at a
// lower tessellation and are welded in food-finish.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const L = new THREE.Vector3(0.45, 0.8, 0.4).normalize();
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const C = (g, hex) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const at = (g, x, y, z) => g.translate(x, y, z);
const cyl = (rt, rb, h, s = 12) => new THREE.CylinderGeometry(rt, rb, h, Math.min(s, 9), 1);
const sph = (r, sx = 1, sy = 1, sz = 1, w = 10, h = 7) => new THREE.SphereGeometry(r, Math.min(w, 7), Math.min(h, 4)).scale(sx, sy, sz);
const bit = (r, sx = 1, sy = 1, sz = 1) => new THREE.IcosahedronGeometry(r, 0).scale(sx, sy, sz);
const tor = (r, t, s = 14) => new THREE.TorusGeometry(r, t, 3, Math.min(s, 9)).rotateX(Math.PI / 2);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const plate = (r = 0.62) => [C(at(cyl(r, r * 0.92, 0.05, 20), 0, 0.025, 0), '#efe6d2'), C(at(tor(r, 0.03, 20), 0, 0.05, 0), '#d8cdb4')];
// baked light: top faces lighter, undersides darker (the game's items are unlit, so this is the only form they get)
// Baked key, cool fill and reflected light. Use a coordinate hash so seams
// share colour and adding a garnish never changes the scatter RNG.
function bake(g, glass, glazed) {
  const {normal:n, color:c, position:p} = g.attributes;
  for (let i=0; i<c.count; i++) {
    const x=n.getX(i), y=n.getY(i), z=n.getZ(i);
    const key = Math.max(0, x*L.x + y*L.y + z*L.z);
    const rim = Math.max(0, -.83*x + .32*y - .45*z);
    const r=c.getX(i), green=c.getY(i), b=c.getZ(i);
    const crust = !glass && r>green*1.36 && green>b*1.45;
    const hash = Math.sin(p.getX(i)*127 + p.getY(i)*311 + p.getZ(i)*74)*43758;
    const variation = crust && !glazed ? .80+.38*(hash-Math.floor(hash)) : 1;
    const light = glazed ? .59+.10*y+.41*key+.14*rim : (.39+.15*y+.62*key+.23*rim) * variation;
    // Narrow studio reflection on cylindrical glass, soft sheen on pastry.
    const stripe = Math.max(0,.59*x+.807*z);
    const shine = glass ? .36*stripe**58 + .16*rim**14 + .09*Math.max(0,z*.94-x*.34)**62
      : (crust ? .12 : .045)*key**14;
    c.setXYZ(i, Math.min(1,r*light+shine), Math.min(1,green*light+shine),
      Math.min(1,b*(light+.08*rim)+shine*(glass?1.1:.82)));
  }
  return g;
}
function fin(P, lift = 0.62, k = 1.5, glass = false, glazed = false) { const g = bake(mergeGeometries(P), glass, glazed); g.translate(0, lift, 0); g.scale(k, k, k); return g; }


const extras = {
  leaf() { const P = []; const N = 7;
    for (let i = 0; i < N; i++) { const a = (i / (N - 1) - 0.5) * 2.5, len = i === 3 ? 0.62 : 0.5 - Math.abs(i - 3) * 0.04; const lf = new THREE.ConeGeometry(0.075, len * 2, 6).scale(1, 1, 0.28); lf.translate(0, len, 0).rotateZ(-a * 0.8); lf.translate(0, 0.3, 0); P.push(C(lf, i % 2 ? '#2f9a34' : '#46b83f')); }
    P.push(C(at(cyl(0.03, 0.04, 0.5, 6), 0, 0.05, 0), '#2a7a2c'), C(at(sph(0.17, 1, 1, 1, 10, 8), 0, 0.42, 0.06), '#ffd83a'), C(at(bit(0.025, 1, 1, 1), -0.06, 0.46, 0.2), '#1a1208'), C(at(bit(0.025, 1, 1, 1), 0.06, 0.46, 0.2), '#1a1208'), C(at(new THREE.TorusGeometry(0.07, 0.013, 5, 8, Math.PI).rotateZ(Math.PI), 0, 0.4, 0.2), '#1a1208'));
    return fin(P, 0.6, 1.5); },
  // crocchè (the food hunt's own, not one of the 29): a heap of plump little ovals, golden, flecked with parsley, on paper with the lemon
  crocche() { seed = 95; const one = (c) => C(lathe([[0, -0.21], [0.085, -0.18], [0.12, -0.07], [0.12, 0.07], [0.085, 0.18], [0, 0.21]], 6).scale(1, 1, 0.88).rotateZ(Math.PI / 2), c), P = [...plate(0.66), napkin(), lemon(0.46, 0.13, 0.4, 0.8)];
    const put = [[-0.2, 0.19, -0.14, 0.3, 0], [0.2, 0.19, -0.16, -0.5, 0.05], [-0.22, 0.19, 0.16, -0.4, 0], [0.16, 0.19, 0.14, 0.7, -0.05], [-0.02, 0.37, -0.04, 1.2, 0.12], [0.04, 0.4, 0.14, -0.2, -0.2]];
    put.forEach(([x, y, z, ry, rz], i) => P.push(one(['#e6a93a', '#d9982e', '#efb84a'][i % 3]).scale(1.28, 1.28, 1.28).rotateZ(rz).rotateY(ry).translate(x * 1.28, 0.07 + (y - 0.07) * 1.28, z * 1.28)));
    for (const [x, y, z] of [[-0.03, 0.66, -0.03], [0.1, 0.68, 0.2], [-0.33, 0.39, 0.25], [0.3, 0.39, -0.15]]) P.push(C(at(new THREE.TetrahedronGeometry(0.028), x, y, z), '#3f7a2e')); return fin(P, 0.5); },
  // cassatina: the little round cassata in its pleated paper cup, green marzipan round the side, white icing over the top running down in drips, half a candied cherry, a strip of candied orange
  cassatina() { seed = 57; const P = [...plate(0.6), paint(lathe([[0.33, 0.05], [0.5, 0.2]], 14), (x, y, z, t) => (t >> 1) % 2 ? '#f6f0e2' : '#dcd2bc'),
      turn([[0, 0.07], [0.36, 0.07], [0.46, 0.22], [0.46, 0.38], [0.39, 0.52], [0.27, 0.6], [0, 0.63]], ['#7fb568', '#86bd6e', '#93c97a', '#a3d48a', '#aedb96', '#aedb96'], 12),
      turn([[0.33, 0.56], [0.29, 0.625], [0.16, 0.675], [0, 0.69]], ['#f3eee2', '#fbf7ee', '#ffffff'], 12)];
    for (const [a, d] of [[0.5, 0.11], [2.3, 0.08], [3.7, 0.12], [5.2, 0.07]]) P.push(C(at(bit(0.07, 1, d / 0.07, 0.6).rotateY(-a + Math.PI / 2), Math.cos(a) * 0.335, 0.57 - d * 0.35, Math.sin(a) * 0.335), '#f3eee2'));
    P.push(C(at(sph(0.14, 1, 0.75, 1), -0.03, 0.74, 0), '#d2142c'), C(at(bit(0.04), -0.08, 0.82, 0.06), '#f59aa4'), C(at(box(0.4, 0.045, 0.09).rotateZ(-0.12).rotateY(0.5), 0.16, 0.675, 0.14), '#f2a02a'));
    return fin(P, 0.5); },
};

export const leafArt = extras.leaf;
const tube = (rt, rb, h, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s, 1);
const disc = (r, s = 10) => new THREE.CircleGeometry(r, s).rotateX(-Math.PI / 2);   // faces up
const lathe = (pts, s = 10) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), s);
// colour per triangle from fn(centroid x, y, z, triangle index); flat gives every triangle its own normal, so the baked light facets it
const paint = (g, fn, flat) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); if (flat) g.computeVertexNormals(); const p = g.attributes.position, n = p.count, a = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i += 3) { c.set(fn((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, i / 3)); for (let k = 0; k < 3; k++) { a[(i + k) * 3] = c.r; a[(i + k) * 3 + 1] = c.g; a[(i + k) * 3 + 2] = c.b; } }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const napkin = (y = 0.06) => C(at(box(0.8, 0.02, 0.8).rotateY(0.6), 0, y, 0), '#fbf8f0');
// lettering as flat strokes: a word in capitals, u wide per unit, w thick, facing +z, starting at the origin
const stroke = (x1, y1, x2, y2, w) => new THREE.PlaneGeometry(Math.hypot(x2 - x1, y2 - y1) + w, w).rotateZ(Math.atan2(y2 - y1, x2 - x1)).translate((x1 + x2) / 2, (y1 + y2) / 2, 0);
const GLYPH = { P: [[0, 0, 0, 1.6], [0, 1.6, 0.8, 1.6], [0.8, 1.6, 0.8, 0.8], [0.8, 0.8, 0, 0.8]], I: [[0.4, 0, 0.4, 1.6]], E: [[0, 0, 0, 1.6], [0, 1.6, 0.8, 1.6], [0, 0.8, 0.6, 0.8], [0, 0, 0.8, 0]], T: [[0.4, 0, 0.4, 1.6], [0, 1.6, 0.8, 1.6]],
  R: [[0, 0, 0, 1.6], [0, 1.6, 0.8, 1.6], [0.8, 1.6, 0.8, 0.8], [0.8, 0.8, 0, 0.8], [0.3, 0.8, 0.8, 0]], O: [[0, 0, 0, 1.6], [0, 1.6, 0.8, 1.6], [0.8, 1.6, 0.8, 0], [0.8, 0, 0, 0]] };
const word = (txt, u, w) => mergeGeometries([...txt].flatMap((ch, i) => GLYPH[ch].map(q => stroke((i * 1.15 + q[0]) * u, q[1] * u, (i * 1.15 + q[2]) * u, q[3] * u, w))));
// a turned shape coloured ring by ring up its profile
const turn = (pts, cols, s = 10) => { const m = pts.length - 1; return paint(lathe(pts, s), (x, y, z, t) => cols[(t % (2 * m)) >> 1]); };
const lemon = (x, y, z, ry = 0) => mergeGeometries([C(bit(0.11, 1.6, 0.8, 0.9).rotateY(ry).translate(x, y, z), '#f6dc3a'), C(bit(0.05, 2.2, 1, 1).rotateY(ry).translate(x, y + 0.07, z), '#fbf3a8')]);

const tau=Math.PI*2, cream='#fff0cb', gold='#e19b32', toast='#a34214', dark='#3a1912', mint='#48792a';
const oval=(color,x,y,z,w,h,d,n=8)=>C(new THREE.SphereGeometry(1,n,Math.max(4,n>>1)).scale(w,h,d).translate(x,y,z),color);
const chip=(color,x,y,z,w,h,d,angle=0)=>C(box(w,h,d).rotateY(angle).translate(x,y,z),color);
const flake=(color,x,y,z,size)=>C(new THREE.TetrahedronGeometry(size).scale(1.5,.44,.8).rotateY(rnd()*tau).translate(x,y,z),color);
function cord(color,path,r,steps,sides=5) {
  const curve=new THREE.CatmullRomCurve3(path.map(p=>new THREE.Vector3(...p)));
  return C(new THREE.TubeGeometry(curve,steps,r,sides),color);
}
// Superellipse sections for folded cartons, soft rolls and pressed glass.
function form(profile,colors,n=14,power=1,wobble=0) {
  const g=lathe(profile,n), p=g.attributes.position;
  const curve=a=>Math.sign(a)*Math.abs(a)**power;
  for(let i=0;i<p.count;i++){
    const j=i%profile.length, a=Math.floor(i/profile.length)*tau/n;
    const r=profile[j][0]*(1+wobble*(Math.sin(3*a+j*.37)+.6*Math.cos(5*a-j*.45)));
    p.setXYZ(i,r*curve(Math.sin(a)),p.getY(i),r*curve(Math.cos(a)));
  }
  g.computeVertexNormals();
  return paint(g,(_,y,z,t)=>colors[Math.floor(t/2)%(profile.length-1)]);
}
function tray(low,round=false) {
  const n=low?8:20;
  return form([[0,0],[.53,0],[.62,.078],[.59,.083],[.5,.05],[0,.05]],
    ['#bb9264','#e6c796',cream,'#f4e2c4','#fff7dd'],n,round?1:.36).scale(1,1,round?1:.73);
}
function sandwich(key,low){
  const P=[tray(low)], milza=key==='mieusa', triple=key==='triplo';
  const n=low?8:22, depth=milza?.91:.8;
  P.push(glazed([[0,.05,toast],[.42,.05,'#ae4614'],[.51,.126,'#f89a36'],
    [.5,.19,'#ffe298'],[0,.19,cream]],n).scale(1,1,depth).toNonIndexed());
  if(milza){
    // Curl broad, irregular slices out of the vastedda and drape the
    // caciocavallo over their front edge.
    for(let i=0;i<(low?5:9);i++){
      const meat=new THREE.BoxGeometry(.65,.066,.36,low?1:5,1,low?1:3);
      const p=meat.attributes.position;
      for(let j=0;j<p.count;j++){
        const x=p.getX(j),z=p.getZ(j);
        p.setY(j,p.getY(j)+.046*Math.sin(13*x+i*2)+.032*Math.sin(9*z+i)-z*z);
        p.setZ(j,z+.044*Math.cos(16*x+i));
      }
      meat.computeVertexNormals();
      P.push(C(meat.rotateY(i*.86).translate(.128*Math.sin(i*3.7),
        .22+i*(low?.059:.03),.08+.07*Math.cos(3.1*i)),['#693024','#ad5731','#462021','#86402a'][i%4]));
    }
    for(let i=0;i<(low?6:21);i++){
      const x=rnd()*.73-.365;
      P.push(chip(i%2?cream:'#fffce2',x,.462+rnd()*.046,.355-x*x,.229,.027,.033,rnd()*2-.8)
        .translate(0,-.5,-.25).rotateX(.32).translate(0,.5,.25));
    }
  }else{
    // Flat, crisp panelle with browned corners. The three crocchè are
    // set crosswise with their round ends protruding from the bun.
    for(let i=0;i<3;i++){
      const fritter=low?C(box(.8,.05,.56),i===1?'#f39b22':'#ffca37'):
        glazed([[0,-.024,'#c15710'],[.397,-.023,'#ee8315'],[.419,0,'#fda726'],
          [.394,.022,'#ffcb36'],[0,.028,'#ffe879']],16);
      if(!low){
        const p=fritter.attributes.position;
        const corner=v=>Math.sign(v)*Math.abs(v)**.28;
        for(let j=0;j<p.count;j++){
          const a=Math.floor(j/5)*tau/16,r=Math.hypot(p.getX(j),p.getZ(j));
          const x=r*corner(Math.sin(a)),z=.69*r*corner(Math.cos(a));
          p.setXYZ(j,x,p.getY(j)+.032*Math.sin(9*x+4*z+i),z);
        }
        fritter.computeVertexNormals();
      }
      P.push((low?fritter:fritter.toNonIndexed()).rotateY(i*.37-.46).translate(.03*i-.03,.214+i*.047,.06));
    }
    for(const i of [-1,0,1]){
      const crocche=low?C(bit(.12,1,.88,2.5),'#df7717'):
        glazed([[0,-.293,'#ce5d12'],[.086,-.26,'#ec8217'],[.116,-.164,'#ffaa27'],
          [.119,.119,'#e88218'],[.107,.225,'#fba32b'],[.074,.28,'#f38918'],[0,.297,'#c24c0d']],10)
          .rotateX(Math.PI/2).scale(1,.86,1).toNonIndexed();
      P.push(crocche.rotateY(i*.21).translate(i*.248,.435,.12+.031*Math.cos(2*i)));
      if(!low)for(let j=0;j<3;j++)P.push(flake(mint,i*.29+.05*Math.sin(3*i+2*j),
        .504+.012*j,.275+.036*j,.02));
    }
    if(triple)for(const side of [-1,1]){
      const aubergine=low?turn([[0,0],[.304,0],[.3,.081],[0,.09]],['#491b36','#37102f','#ed9c28'],6):
        glazed([[0,0,'#843815'],[.285,0,'#47102a'],[.306,.035,'#2e1035'],
          [.297,.081,'#63224b'],[.265,.093,'#c86719'],[.2,.088,'#f3a335'],[0,.09,'#ffcb55']],15).toNonIndexed();
      P.push(aubergine.scale(1,1,.92).rotateZ(-side*.143).translate(side*.202,.5,.156));
    }
  }
  const lid=[glazed([[0,0,cream],[.49,0,'#ffdf93'],[.535,.065,'#ffc862'],
    [.47,.173,'#ec8320'],[.31,.249,'#cb5115'],[0,.28,'#e37418']],n).toNonIndexed()];
  const seeds=low?5:38;
  for(let i=0;i<seeds;i++){
    const a=i*2.4,r=.45*Math.sqrt((i+.5)/seeds);
    const h=r<.31?.28-r*.1:.249-(r-.31)*.475;
    lid.push(C(new THREE.OctahedronGeometry(.018).scale(1.55,.52,.69)
      .rotateY(5*i).translate(Math.cos(a)*r,h,Math.sin(a)*r),'#fff3be'));
  }
  P.push(mergeGeometries(lid).scale(1,1,depth).rotateX(milza?-.24:-.16)
    .translate(-.02,milza?.472:triple?.558:.456,-.072));
  return P;
}
// Two cut surfaces. Offset the filling towards the viewer and model
// ingredients on the exposed face, leaving a continuous shell at the back.
// Palermo's round arancina with ragù and peas, and oval arancina al
// burro. Tilt the cut toward the viewer so the filling reads at HUD size.
function split(key,low) {
  const ham=key==='abburru',P=[dish(low,true).scale(1,1,1.18)];
  if(!low)P.push(C(disc(.337,14).scale(ham?1.3:1,1,.68).translate(0,.053,-.026),'#dfad70'));
  const half=[glazed([[0,-.593,'#822608'],[.191,-.552,'#ac380a'],[.336,-.457,'#e5640b'],
    [.434,-.324,'#fc8d12'],[.471,-.174,'#ffab25'],[.451,-.041,'#e16307'],
    [.423,.022,'#eb6204'],[.39,.026,'#ffe373'],[.34,.024,'#fff29c'],
    [.282,.029,'#ffc743'],[.252,.013,ham?'#f5ac46':'#b1360c'],[.17,.024,ham?'#ffe698':'#ef5118'],
    [0,.04,ham?'#fff7c7':'#a82007']],low?8:22).toNonIndexed()];
  if(!low)for(let i=0;i<36;i++) {
    const a=i*2.4,d=.294+.079*rnd();
    half.push(C(new THREE.OctahedronGeometry(.034).scale(1.25,.47,.64).rotateY(i)
      .translate(d*Math.sin(a),.03,d*Math.cos(a)),i%4?'#fff7c2':'#ffbc53'));
  }
  if(ham) {
    // A fold of melted cheese over the bottom edge of the rice.
    half.push(oval('#fff2ae',.034,.042,.17,.121,.036,.136,low?5:9));
    if(!low)half.push(oval('#fff6bc',.072,.045,.282,.043,.042,.108));
    for(const [x,z,a] of [[-.16,-.094,.42],[.026,-.156,-.33],[.157,-.018,.53],[-.034,.008,-.12],[-.135,.109,.55],[.062,.132,.07]]) {
      half.push(chip('#fa6862',x,.038,z,.108,.049,.081,a));
      if(!low)half.push(chip('#ff9b8c',x,.065,z,.103,.012,.076,a));
    }
  }else{
    for(let i=0;i<(low?7:18);i++){
      const a=i*2.4,d=.208*Math.sqrt(i/(low?7:18)),x=d*Math.cos(a),z=d*Math.sin(a);
      const piece=low?new THREE.OctahedronGeometry(.071):bit(.061,1.1,.66,.94);
      half.push(C(piece.translate(x,.04,z),['#b22c0a','#7e200f','#ed4612','#a12d0a'][i%4]));
    }
    for(const [x,z] of [[-.135,-.091],[.116,-.134],[.062,.031],[-.087,.143],[.19,.08]]) {
      half.push(C((low?new THREE.OctahedronGeometry(.052):bit(.052)).translate(x,.071,z),'#84bb1a'));
    }
  }
  const cut=mergeGeometries(half).scale(ham?1.22:1,1,ham?.86:1);
  P.push(cut.rotateX(1.08).rotateY(-.043).translate(-.009,ham?.533:.587,.28));
  return P;
}
// The three rosticceria models use painted geometry. Broad colour bands and
// silhouettes survive the transition from the spinning model to a 40px icon.
function dish(low, oval=false) {
  const plate=turn([[0,0],[.5,0],[.622,.08],[.588,.082],[.495,.052],[0,.052]],
    ['#beb8c8','#e0e4ff',oval?'#fffdf5':'#2967ae','#fff9f5','#fff8e7'],low?9:20);
  return oval?plate.scale(1,1,.7):plate;
}
function pizzetta(low){
  const P=[dish(low)];
  // Benny's thick, toasted bun. The tomato follows the dome all the way
  // to its shoulders, with a few uneven runs of sauce over the edge.
  const crust=form([[0,.05],[.431,.05],[.484,.076],[.528,.129],[.54,.18],
    [.519,.225],[.465,.253],[.391,.272],[.275,.281],[0,.284]],
    ['#71311a','#78280f','#bf5717','#f68a21','#e57a18','#d35a11','#b4240b','#be200c','#c32408'],
    low?10:25,.91,.027);
  const p=crust.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),a=Math.atan2(z,x),y=p.getY(i);
    if(y>.24 && y<.26){
      const drip=.42+.32*Math.sin(4*a)+.23*Math.sin(7*a);
      p.setXYZ(i,x*(1+.081*drip),y-.039*drip,z*(1+.081*drip));
    }
  }
  P.push(crust);
  // Two adjacent slices of mozzarella, soft at the edges. Slightly
  // offset their seams and the oregano so they don't look stamped out.
  for(const s of [-1,1]){
    const x=.175*s-.017,z=.048-.023*s;
    const slice=form([[1,.254],[.965,.298],[.84,.311],[0,.32]],
      ['#ffcb78','#ffe9a1','#fff7cc'],low?6:15,.65,.074)
      .scale(.169,1,s===1?.255:.227).rotateY(s*.08).translate(x,0,z);
    const q=slice.attributes.position;
    for(let i=0;i<q.count;i++){
      const u=q.getX(i),v=q.getZ(i);
      q.setY(i,q.getY(i)-.17*(u*u+v*v));
    }
    P.push(slice);
    for(let j=0;j<(low?2:10);j++){
      const a=2.4*j+s,r=.83*Math.sqrt((j+.5)/10);
      const u=x+.16*r*Math.cos(a),v=z+.218*r*Math.sin(a);
      P.push(flake(j%3?'#73732a':'#99612b',u,.32-.009*r-.17*(u*u+v*v),v,.009+rnd()*.01));
    }
  }
  if(!low)for(let i=0;i<11;i++){
    const a=i*2.4,r=.354+rnd()*.029;
    P.push(flake(i%3?'#723014':'#ac7621',Math.cos(a)*r,.276,Math.sin(a)*r,.014));
  }
  return P;
}
// Give each ring a painted colour and share normals before expanding the
// triangles. The glaze follows the dough through the whole turn.
function glazed(profile,n) {
  const g=lathe(profile,n), colors=new Float32Array(g.attributes.position.count*3);
  const rings=profile.map(p=>new THREE.Color(p[2]));
  for(let i=0;i<colors.length/3;i++) rings[i%rings.length].toArray(colors,3*i);
  g.setAttribute('color',new THREE.BufferAttribute(colors,3));
  g.deleteAttribute('uv');
  return g;
}

function rollo(low){
  const P=[tray(low),C(disc(.491,14).scale(1,1,.47).rotateY(.08).translate(0,.052,0),'#dfbf83')];
  // A continuous brioche ribbon wraps around the würstel. Both tips tuck
  // underneath, leaving the two rounded ends of the sausage exposed.
  const sausage=glazed([[0,-.61,'#a52620'],[.073,-.605,'#ee492e'],[.117,-.565,'#fa5637'],
    [.132,-.5,'#d9321b'],[.132,-.4,'#991f14'],[.132,.4,'#991f14'],[.132,.5,'#d9321b'],
    [.117,.565,'#fa5637'],[.073,.605,'#ee492e'],[0,.61,'#a52620']],low?8:12).toNonIndexed();
  const Q=[sausage],steps=low?32:60;
  const profile=[[.106,-.111,'#b34211'],[.195,-.122,'#ffd776'],[.241,-.086,'#ffb139'],
    [.263,-.028,'#e86512'],[.262,.037,'#ed7416'],[.237,.09,'#ffb332'],
    [.19,.121,'#ffe890'],[.106,.105,'#bc5918']];
  const dough=glazed(profile,steps),p=dough.attributes.position;
  for(let j=0;j<=steps;j++){
    const u=j/steps, a=u*tau*4+Math.PI, y=.865*(u-.5);
    const k=Math.min(1,.21+Math.min(u,1-u)*13);
    for(let i=0;i<profile.length;i++){
      const [radius,dy]=profile[i],r=.112+(radius-.112)*k*(1+.022*Math.sin(a*1.25));
      p.setXYZ(j*profile.length+i, Math.cos(a)*r,y+dy*k,Math.sin(a)*r);
    }
  }
  // The standard lathe rotates in the opposite direction to this helix.
  const idx=dough.index.array;
  for(let i=0;i<idx.length;i+=3){const v=idx[i];idx[i]=idx[i+1];idx[i+1]=v;}
  dough.computeVertexNormals();
  Q.push(dough.toNonIndexed());
  if(!low)for(let i=0;i<4;i++)for(let j=0;j<6;j++){
    const a=(j-2.5)*.39+rnd()*.24, r=.266+.005*Math.sin((a+(i+1)*tau)*1.25);
    const x=Math.cos(a)*r,z=Math.sin(a)*r,y=.216*(i-1.5+a/tau)+.084*(rnd()-.5);
    Q.push(C(new THREE.OctahedronGeometry(.033).scale(.37,1,.5).rotateX(j*2.4+i)
      .rotateY(-a).translate(x,y,z),'#fff3b0'));
  }
  P.push(mergeGeometries(Q).rotateZ(Math.PI/2).rotateY(.08).translate(0,.31,0));
  return P;
}

function barchetta(low){
  const P=[tray(low)],roll=[];
  // A single sheet folded over the salame, open at both ends. The last
  // flap crosses the first at the centre and recedes towards the tips.
  const profile=[
    [0,.05,toast],[.21,.05,'#d06316'],[.278,.093,'#ffab33'],
    [.305,.19,'#ffcc55'],[.286,.295,'#ff9325'],[.2,.402,'#ef6915'],
    [.085,.454,'#cb4711'],[-.007,.434,'#a5350d'],
    [.045,.491,'#ffad38'],[-.025,.52,'#ee7515'],[-.161,.466,'#d64d11'],
    [-.253,.379,'#ef6916'],[-.304,.229,'#ffac35'],[-.292,.115,'#ffb542'],
    [-.21,.05,'#ca5216']
  ];
  const steps=low?6:16,m=profile.length,positions=[],colors=[],faces=[];
  for(let i=0;i<=steps;i++){
    const t=2*i/steps-1,opening=t*t;
    for(let j=0;j<m;j++){
      const [z,y,color]=profile[j],front=j<8;
      const fold=Math.max(0,(y-.295)/.229);
      positions.push(t*(.524-.127*fold-.102*fold*fold*fold-.056*(1-y/.45)*opening),
        y-.103*fold*opening,z*(1-.19*opening)+fold*(front?.124:-.102)*opening+.103*fold*(1-opening));
      colors.push(...new THREE.Color(color).toArray());
      if(i){
        const a=(i-1)*m+j,b=(i-1)*m+(j+1)%m;
        faces.push(a,a+m,b,b,a+m,b+m);
      }
    }
  }
  // Light cut crumb visible around the salame.
  for(const end of [0,steps]){
    const centre=positions.length/3;
    positions.push(end?.398:-.398,.236,0);colors.push(...new THREE.Color(cream).toArray());
    for(let j=0;j<m;j++){
      const a=end*m+j,b=end*m+(j+1)%m;
      if(end)faces.push(centre,b,a);else faces.push(centre,a,b);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(faces);g.computeVertexNormals();
  roll.push(g.toNonIndexed());
  for(const side of [-1,1]){
    // Curl the slice back on itself around the melting mozzarella.
    const meat=glazed([[.187,-.248,'#a61913'],[.202,.015,'#e2251b'],[.194,.088,'#c01713'],
      [.179,.105,'#ff5641'],[.142,.09,'#e92b1d'],[.148,.015,'#981016'],[0,.012,'#e22a12']],low?8:16);
    roll.push(meat.scale(1,.93,.773).rotateX(-.56*side).rotateZ(-side*Math.PI/2)
      .translate(.44*side,.24,0).toNonIndexed());
    for(let i=0;i<(low?4:12);i++){
      const a=tau*i/(low?4:12);
      const dot=new THREE.Vector3(.166*Math.sin(a),.104,.166*Math.cos(a))
        .multiply(new THREE.Vector3(1,.93,.773)).applyAxisAngle(new THREE.Vector3(1,0,0),-.56*side)
        .applyAxisAngle(new THREE.Vector3(0,0,1),-side*Math.PI/2);
      roll.push(C(new THREE.OctahedronGeometry(.014).translate(side*.44+dot.x,.24+dot.y,dot.z),'#ffd4a4'));
    }
    roll.push(oval('#ffefa6',.536*side,.236,.005,.052,.074,.119,low?5:9));
    roll.push(oval('#fffcdf',.515*side,.206,-.049,.041,.064,.056,low?5:7));
  }
  P.push(mergeGeometries(roll).rotateY(-.58));
  return P;
}
function stigghiuala(low){
  const P=[dish(low,true),C(disc(.492,low?8:12).scale(1,1,.365).translate(0,.054,-.055),'#dac8af')],Q=[];
  // A straight steel skewer with a bent loop. The folded, knotted lobes
  // in each bundle sit around a narrower, darker core.
  Q.push(C(tube(.01,.015,1.34,5).rotateZ(-Math.PI/2).translate(.03,0,0),'#b0cadc'));
  Q.push(cord('#b9d3e5',[[-.63,0,0],[-.693,0,-.073],[-.772,0,-.044],[-.78,0,.037],
    [-.709,0,.077],[-.623,0,.009]],.012,low?6:10,low?3:4));
  for(let i=0;i<3;i++){
    const x=(i-1)*.347+.027;
    Q.push(low?C(bit(.145,1.1,.95,1).translate(x,0,0),'#ad5124'):oval('#ad5124',x,0,0,.166,.126,.138,6));
    const count=low?5:9;
    for(let j=0;j<count;j++){
      const theta=i*1.43+j*2.4, r=.084+rnd()*.036, sign=j%2?1:-1;
      const color=['#ffa151','#ffc47e','#e47931','#ffd28f','#d77d43'][(j+i)%5];
      const lump=new THREE.SphereGeometry(r,low?4:6,3).scale(.94,1.12,1).rotateX(theta);
      Q.push(paint(lump,(x,y,z)=>y>r*.44 && x+z>.045?'#8a3917':y<-r*.38?'#af5422':color)
        .translate(x+sign*(.066+rnd()*.015),.091*Math.cos(theta),.088*Math.sin(theta)));
    }
    if(!low){
      const bind=new THREE.TorusGeometry(.162,.01,3,8);
      Q.push(C(bind.rotateY(Math.PI/2).rotateZ(.24*Math.cos(i)).translate(x,0,0),'#81391b'));
    }
  }
  P.push(mergeGeometries(Q).rotateY(.055).translate(0,.235,-.064));
  // Lemon with a visible rind and separate segments of pulp.
  const wedge=[C(tube(.167,.167,.129,low?6:8).scale(1,1,.52),'#ebad04')];
  wedge.push(C(disc(.16,low?6:10).scale(1,1,.53).translate(0,.066,0),'#fff6af'));
  for(let j=0;j<6;j++) wedge.push(C(new THREE.CircleGeometry(.141,low?1:3,j*tau/6,.93)
    .rotateX(-Math.PI/2).scale(1,1,.52).translate(0,.068,0),'#ffdb16'));
  P.push(mergeGeometries(wedge).rotateX(.70).rotateY(.26).translate(.185,.155,.242));
  return P;
}
function bakery(key,low){
  if(['panino','mieusa','triplo'].includes(key))return sandwich(key,low);
  if(['accarne','abburru'].includes(key))return split(key,low);
  if(key==='rollo')return rollo(low);
  if(key==='barchetta')return barchetta(low);
  if(key==='pizzetta')return pizzetta(low);
  return spinciuni(low);
}

// A generous rectangular slice with an open crumb at the cut edge,
// slowly cooked onion curls and a scattering of toasted breadcrumbs.
function spinciuni(low){
  const P=[tray(low)];
  const slice=form([[0,.052],[.48,.052],[.529,.076],[.537,.117],[.528,.255],
    [.521,.283],[.528,.306],[.506,.338],[.439,.351],[0,.355]],
    ['#7d2d0b','#a6390d','#f1981e','#ffd472','#fb9e27','#a32206','#df3309','#c92708','#e5410e'],
    low?10:24,.27,.018).scale(1,1,.686);
  P.push(slice);
  if(!low)for(const side of [-1,1])for(let i=0;i<11;i++){
    const x=.078*(i-5),z=.364-.014*(x/.4)**4;
    P.push(oval('#db8021',x,.164+.049*Math.sin(i*2.4),z*side,.019+.018*rnd(),.015+.012*rnd(),.014,5));
  }
  for(let i=0;i<5;i++){
    const a=i*2.4,x=.172*(i-2),z=.119*Math.sin(a);
    P.push(C(new THREE.TorusGeometry(.111,.024,4,low?3:7,3.7).rotateX(1.57).rotateY(a)
      .scale(1,1,.78).translate(x,.351,z),'#ff9232'));
  }
  for(let i=0;i<(low?4:43);i++){
    const x=(rnd()-.5)*.915,z=(rnd()-.5)*.53;
    P.push(flake(['#ffb630','#953612','#ffd569','#a93b08','#7b701a'][i%5],x,.362,z,.019+rnd()*.026));
  }
  return P;
}

function mangiaebevi(low) {
  const P=[tray(low)];
  for(const side of [-1,1]){
    // Keep the scallion bulb visible beyond the spiral of grilled pancetta.
    const onion=glazed([[0,-.647,'#bc4c14'],[.062,-.63,'#ffa637'],[.09,-.568,'#fff4bd'],
      [.081,-.502,'#ffe993'],[.059,-.414,'#eed96e'],[.063,.349,'#f6ef8d'],
      [.066,.463,'#8fc525'],[.047,.563,'#467e1d'],[0,.578,'#335916']],low?5:8);
    const Q=[onion.toNonIndexed()];
    for(let i=-1;i<=1;i++){
      const leaf=glazed([[.033,0,'#a6ca33'],[.046,.098,'#78ab24'],[.037,.21,'#57911a'],
        [.028,.273-.049*Math.abs(i),'#305514'],[0,.279-.049*Math.abs(i),'#3b5e14']],low?4:6);
      Q.push(leaf.toNonIndexed().rotateX(-i*.45).rotateZ(.19*i).translate(0,.449,i*.031));
    }
    const band=[[.049,-.101,'#6f200c'],[.126,-.111,'#a2330c'],[.144,-.071,'#ffae52'],
      [.149,-.037,'#ffd678'],[.151,-.017,'#e64e13'],[.153,.047,'#be300c'],
      [.121,.096,'#7a1d0b'],[.05,.094,'#57190a']];
    const steps=low?18:36,wrap=glazed(band,steps),p=wrap.attributes.position;
    for(let j=0;j<=steps;j++){
      const u=j/steps,a=u*tau*4.53+side*.38;
      for(let i=0;i<band.length;i++){
        const [r,h]=band[i],k=Math.min(1,.32+Math.min(u,1-u)*14);
        const d=.054+(r-.054)*k*(1+.06*Math.sin(3.3*a));
        const v=j*band.length+i;
        p.setXYZ(v,d*Math.sin(a),.798*(u-.5)+h*k,d*Math.cos(a));
        // Scorch the ridges that sat against the grill.
        if(i>2 && i<6 && Math.sin(a)>.92)wrap.attributes.color.setXYZ(v,.173,.013,.002);
      }
    }
    wrap.computeVertexNormals();
    Q.push(wrap.toNonIndexed());
    P.push(mergeGeometries(Q).rotateZ(Math.PI/2).rotateY(side*.062+.045).translate(.017,.204,side*.19));
  }
  return P;
}

// A fluted aluminium takeaway tray filled with baked anelletti. Offset
// and tilt the rings so they settle into the sauce at different angles.
function pastaFuinnu(low){
  const P=[form([[0,0],[.469,0],[.501,.051],[.584,.284],[.602,.303],[.599,.326],[.551,.326],
    [.537,.293],[.494,.316],[0,.346]],
    ['#485066','#7c8593','#b6c2d5','#7987a3','#ddefff','#ffffff','#758099','#95200a','#ca2f08'],
    low?8:20,.32).scale(1,1,.764)];
  if(!low)for(const side of [-1,1])for(let j=-6;j<=6;j++){
    const x=j*.063;
    P.push(C(box(.022,.241,.018).rotateX(.265*side).translate(x,.166,side*(.412-.026*(x/.38)**6)),'#e7efff'));
  }
  for(let i=0;i<(low?10:19);i++){
    const row=i<5?0:i<9?1:i<14?2:3;
    const col=i-[0,5,9,14][row];
    const x=(col-(row===1?1.5:2))*.198+.023*Math.sin(i*4);
    const z=(row-1.5)*.164+.013*Math.cos(i*3.4);
    const y=.358-.095*(x*x+z*z);
    P.push(C(new THREE.TorusGeometry(.081,.029,low?3:4,low?5:6).rotateX(1.24+.64*Math.sin(i))
      .rotateY(i*1.74).translate(x,y,z),['#ffaf32','#ed7613','#ffca50'][i%3]));
  }
  for(const [x,z] of [[-.305,-.23],[.302,.226],[.087,.105],[-.196,.056],[.38,-.105],[-.337,.202]]){
    P.push(C(bit(.046).translate(x,.36,z),'#88be19'));
  }
  if(!low)for(let j=0;j<6;j++){
    P.push(chip('#ffe190',Math.sin(j*2.1)*.292,.366,.242*Math.cos(j*3.9),.118,.035,.074,j));
  }
  return P;
}

function streetFood(key,low){
  const P=[];
  if(key==='calia'){
    // Folded paper coppo, double lip, toasted chickpeas and pumpkin seeds.
    P.push(form([[0,0],[.043,.016],[.194,.34],[.205,.37],[.314,.591],[.323,.61],
      [.361,.691],[.374,.693],[.374,.724],[.335,.725],[.314,.652],[0,.655]],
      ['#bc733a','#edac62','#c73624','#ffdf98','#cc3b28','#f5c77a','#cc9347',
        '#fff1b9','#fff8d8','#dd9553','#984717'],12,.81,.018));
    P.push(cord('#fff0b4',[[.013,.053,.058],[.055,.362,.204],[.136,.681,.341]],.011,4));
    P.push(oval('#ae5312',0,.69,0,.324,.181,.321,10));
    for(let i=0;i<42;i++){
      const a=i*2.4,r=.323*Math.sqrt(i/42),x=r*Math.sin(a),z=r*Math.cos(a),y=.89-1.42*r*r+.038*rnd();
      if(i%3===1 || i%7===0){
        const seed=mergeGeometries([C(bit(.06,.88,.38,1.71),'#fff6c7'),
          C(bit(.046,.72,.18,1.67).translate(0,.02,.003),i%2?'#c5b864':'#958947')]);
        P.push(seed.rotateZ(rnd()-.5).rotateX(.22+rnd()*.55).rotateY(a+.86).translate(x,y,z));
      }else{
        P.push(C(bit(.073,1,.94,1.06).rotateY(a).translate(x,y,z),['#ffad2c','#f88517','#ffd067'][i%5%3]),
          C(new THREE.OctahedronGeometry(.023).translate(x+.022,y+.057,z+.021),'#ffe397'));
      }
    }
    return [mergeGeometries(P).rotateZ(-.14)];
  }else if(key==='pollanca'){
    P.push(oval('#d79216',0,0,0,.175,.584,.175,14));
    for(let i=0;i<16;i++)for(let j=0;j<12;j++){
      const a=(j+.22*(i%2))*tau/12,r=.179-.063*(i/15)**5;
      P.push(C(new THREE.OctahedronGeometry(.049).scale(1.13,.87,.7).translate(0,.062*i-.456,r).rotateY(a),['#ffcd27','#f5a20c','#ffe472'][(i+j)%3]));
    }
    for(let i=0;i<5;i++)P.push(C(new THREE.ConeGeometry(.12,.56,5).scale(1,1,.25).rotateX(2.15+i*.12).translate(0,-.56,.21).rotateY(1.257*i),i%2?'#7a9d2c':'#c2ce56'));
    return [mergeGeometries(P).rotateZ(-.76)];
  }else if(key==='stigghiuala'){
    return stigghiuala(low);
  }else if(key==='mangiaebevi'){
    return mangiaebevi(low);
  }else if(key==='babbaluci'){
    P.push(form([[0,0],[.31,0],[.514,.275],[.49,.309],[.45,.232],[0,.24]],['#647f91','#2a6591',cream,'#d6d2a2','#68852e'],22));
    for(let i=0;i<13;i++){
      const r=.39*Math.sqrt(i/13),a=i*2.4;
      const shell=[oval('#daba85',0,0,0,.118,.121,.09)];
      const spiral=Array.from({length:17},(_,j)=>[Math.sin(j*.63)*j*.006,Math.cos(j*.63)*j*.006,.097-j*.0028]);
      shell.push(cord('#67331b',spiral,.013,14,3));
      P.push(mergeGeometries(shell).rotateX(-.55).rotateY(Math.sin(i)).translate(Math.sin(a)*r,.47-r*.45,Math.cos(a)*r));
    }
    for(let i=0;i<22;i++)P.push(flake(mint,.62*rnd()-.31,.44,.62*rnd()-.31,.042));
  }else{
    return pastaFuinnu(low);
  }
  return P;
}

// Palermo's ascarettu is a fiordilatte dipped in chocolate. Expose the
// centre along the broken shoulder so the filling reads even at icon size.
function ascarettu(low){
  const n=low?10:24;
  const stick=glazed([[0,0,'#c27734'],[.056,.02,'#efb969'],[.062,.057,'#ffcf8d'],
    [.062,.27,'#f5b966'],[.062,.37,'#8b4119']],low?6:12).scale(1,1,.43);
  const shell=glazed([[0,.299,'#421514'],[.227,.302,'#491917'],[.276,.348,'#782e16'],
    [.278,.465,'#99421f'],[.266,.948,'#72311d'],[.249,1.075,'#9c4526'],
    [.191,1.148,'#b46338'],[0,1.174,'#974321']],n);
  const p=shell.attributes.position,c=shell.attributes.color;
  const centre=new THREE.Color('#fff3ce');
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const bite=Math.max(0,1-((x-.22)/.245)**2);
    if(y>1 && bite>0){
      p.setY(i,y-bite*(y-1)*1.25);
      if(y>1.1) c.setXYZ(i,centre.r,centre.g,centre.b);
    }
    p.setZ(i,z*.49);
  }
  shell.computeVertexNormals();
  const P=[stick.toNonIndexed(),shell.toNonIndexed()];
  for(const q of [-1,1]){
    P.push(oval('#df8551',-.183,.691,q*.095,.014,.191,.011,low?5:9));
    if(!low)P.push(oval('#ffc68b',-.176,.927,q*.098,.014,.023,.009));
  }
  P.push(oval('#8b3c1b',.178,.299,.067,.038,.115,.033,low?5:9));
  return [mergeGeometries(P).rotateZ(-.19)];
}

function iris(low){
  // A flattened, fried bun cut open to show the thick ring of crumb,
  // smooth ricotta and distinct dark chocolate drops.
  const half=glazed([[0,-.398,'#a8390e'],[.281,-.334,'#db5311'],[.442,-.189,'#ff9d1e'],
    [.493,-.048,'#f38313'],[.487,.014,'#bd4010'],[.459,.025,'#ffae26'],
    [.356,.029,'#ffdc8c'],[.327,.032,'#e59b50'],[.312,.038,'#fff5db'],
    [0,.067,'#fffdf4']],low?11:24).scale(1,1,.77);
  const Q=[half.toNonIndexed()];
  for(let i=0;i<(low?9:14);i++){
    const a=2.4*i+.31*Math.sin(i),r=Math.sqrt((i+.44)/(low?9:14))*.286;
    Q.push(C(new THREE.OctahedronGeometry(.029+.009*(i%3)).scale(.91,.79,.81)
      .rotateY(a).translate(r*Math.cos(a),.069-.09*r,.77*r*Math.sin(a)),i%3?dark:'#5e2b18'));
  }
  if(!low){
    for(let i=0;i<22;i++){
      const a=i*2.4,r=.375+.06*(i%4)/3;
      Q.push(flake(i%3?'#fff0ac':'#ffc865',r*Math.cos(a),.032,r*.77*Math.sin(a),.017));
    }
  }
  return [dish(low),mergeGeometries(Q).rotateX(1.12).rotateY(.24).translate(.019,.442,.187)];
}

function brioscia(low){
  const n=low?8:22;
  const P=[dish(low),glazed([[0,.053,toast],[.347,.053,'#bd470c'],[.46,.121,'#ef7511'],
    [.514,.226,'#ffb934'],[0,.238,'#ffe4a0']],n).toNonIndexed()];
  // Gelato under a slightly raised lid, the small round tuppu still intact.
  for(let i=0;i<3;i++){
    const a=i*2.094+.534,x=.244*Math.sin(a),z=.244*Math.cos(a);
    const color=['#bbd950','#ff7e8b','#fff1b7'][i];
    P.push(oval(color,x,.357,z,.284,.212,.27,low?5:12));
    if(!low){
      P.push(oval(color,x*1.43,.274,z*1.43,.186,.106,.188));
      P.push(oval(color,x*1.83,.223,z*1.83,.061,i===0?.103:.061,.061));
    }
  }
  const lid=glazed([[0,0,'#ffdf8d'],[.513,.006,'#ffcb58'],[.498,.09,'#ff9a16'],
    [.384,.194,'#d55009'],[.144,.248,'#86300a'],[.154,.282,'#ff9e24'],
    [.178,.347,'#f47910'],[.127,.424,'#b73606'],[0,.452,'#d9540e']],n);
  P.push(lid.rotateX(-.231).rotateZ(.055).translate(0,.483,-.061).toNonIndexed());
  return P;
}

function cannualu(low){
  const n=low?10:24;
  const shell=glazed([[.186,-.44,'#9c3c0a'],[.219,-.44,'#ffb84f'],[.227,-.375,'#b04712'],
    [.201,0,'#df7218'],[.226,.388,'#ab4110'],[.224,.45,'#ffb846'],[.189,.45,'#983715']],n);
  // Curl back both rims towards the viewer. The candied peel lies on the
  // exposed ricotta rather than on top of the fried shell.
  const p=shell.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)*(1-.86*p.getZ(i)));
  shell.computeVertexNormals();
  const Q=[shell.toNonIndexed()];
  for(const q of [-1,1]){
    Q.push(oval('#fff8dd',0,q*.432,0,.202,.194,.203,low?6:14));
    Q.push(cord('#ff7d09',[[.156,.385*q,.10],[.171,.469*q,.112],
      [.135,.563*q,.095],[.05,.612*q,.063]],.038,low?3:7,low?4:6));
    for(let i=0;i<(low?3:8);i++){
      const a=i*2.4+1.22,r=.064+.028*(i%4);
      Q.push(C(new THREE.OctahedronGeometry(.033).translate(r*Math.cos(a),
        q*(.63-r*r*2.74),r*Math.sin(a)),dark));
    }
  }
  Q.push(cord('#ffd38b',[[.201,-.205,-.062],[.188,-.083,.092],
    [.061,.044,.198],[-.074,.151,.197],[-.18,.235,.115]],.017,low?3:9,low?3:4));
  if(!low){
    for(let i=0;i<26;i++){
      const a=i*2.4,y=.275*Math.sin(i*3.8),r=.198+.061*Math.abs(y);
      Q.push(C(bit(i%3?.03:.043,1,.92,1).translate(r*Math.cos(a),y,r*Math.sin(a)),
        i%3?'#f38c20':'#b3480d'));
    }
  }
  return [dish(low,true),mergeGeometries(Q).rotateZ(1.571).rotateY(-.39).translate(0,.29,0)];
}

function setteveli(low){
  // One wedge, seven bands from praline crunch to chocolate glaze. Curve the
  // heel and round the point to avoid a razor-thin seam down the slice.
  const P=[dish(low)];
  const wedge=new THREE.Shape();
  wedge.moveTo(-.486,-.016);
  wedge.lineTo(.344,-.321);
  wedge.quadraticCurveTo(.527,0,.344,.321);
  wedge.lineTo(-.486,.016);
  wedge.closePath();
  const layers=[[.049,'#672d19'],[.117,'#e49d50'],[.151,'#512114'],[.202,'#c47741'],
    [.32,'#602210'],[.369,'#9b4e2d'],[.495,'#38161a']];
  for(const [i,[y,col]] of layers.entries()){
    const h=(layers[i+1]?.[0]??.525)-y;
    const layer=new THREE.ExtrudeGeometry(wedge,{depth:h,bevelEnabled:false,curveSegments:low?3:8});
    P.push(C(layer.rotateX(-Math.PI/2).translate(0,y,0),col));
  }
  // Gloss on the ganache, two curled ribbons and a whole toasted hazelnut.
  P.push(cord('#b06c55',[[-.339,.527,.05],[.111,.527,.215],[.327,.527,.29]],.009,2,3));
  for(const q of [-1,1]){
    const curl=new THREE.CylinderGeometry(.083,.083,.084,low?6:13,1,true,0,4.94);
    P.push(C(curl.rotateX(1.571).rotateZ(q*.77).rotateY(q*.68)
      .translate(.118+q*.093,.606,-.052),q>0?'#823b1f':'#59251d'));
  }
  P.push(oval('#eb9533',.258,.59,.124,.08,.077,.083,low?6:11));
  if(!low){
    P.push(oval('#ffcb76',.258,.653,.124,.034,.032,.034));
    for(let i=0;i<12;i++){
      const a=i*2.4,r=.118+.014*(i%3);
      P.push(flake(i%2?'#f2b44c':'#db8132',.201+r*Math.cos(a),.532,.055+r*Math.sin(a),.022));
    }
  }
  return P;
}

function dessert(key,low){
  if(key==='ascarettu')return ascarettu(low);
  if(key==='iris')return iris(low);
  if(key==='brioscia')return brioscia(low);
  if(key==='cannualu')return cannualu(low);
  return setteveli(low);
}

function bottle(key){
  // Foot, heel, waist, shoulder, neck and closure are separate profile bands.
  const [r,h,shoulder,neck,body,heel,cap,label,ink]={
    azzusa:[.211,1.12,.65,.092,'#a6dddd','#498b91','#ad5628','#1582a4',cream],
    forst:[.208,1.21,.685,.071,'#38772a','#173c1e','#dbb755','#1f5a27','#f5d689'],
    ceres:[.19,1.325,.627,.075,'#ac5816','#592613','#151721','#261818','#fbb73c'],
    vinu:[.23,1.185,.744,.087,'#560e22','#260d19','#932537','#f3d9af','#771b24'],
    zibibbu:[.177,1.392,.857,.061,'#d6b747','#806626','#df9a26','#fab859','#752a15'],
  }[key];
  const P=[form([[0,0],[r*.89,0],[r,.042],[r,.115],[r,.17],[r,.52],[r,shoulder],[r*.92,shoulder+.08],
    [neck*1.29,h-.311],[neck,h-.228],[neck,h-.072],[neck+.018,h-.066],[neck+.018,h-.016],[0,h]],
    [heel,heel,body,body,body,body,body,body,body,key==='zibibbu'?cap:body,cap,cap,cap],20)];
  const band=(y,height,color,width=1.87,offset=.004)=>{
    for(const a of [0,Math.PI])P.push(C(new THREE.CylinderGeometry(r+offset,r+offset,height,20,1,true,a-width/2,width).translate(0,y,0),color));
  };
  band(.347,.36,label,2.23);
  for(const y of [.188,.502])band(y,.017,ink,2.11,.008);
  for(const a of [0,Math.PI]){
    const crest=[C(new THREE.CircleGeometry(.109,16).translate(0,.351,r+.01),ink),
      C(new THREE.CircleGeometry(.091,16).translate(0,.351,r+.014),label)];
    if(key==='forst')for(let i=0;i<3;i++)crest.push(C(new THREE.CircleGeometry(.066-i*.01,3).rotateZ(1.571).translate(0,.326+i*.032,r+.017+i*.002),ink));
    else if(key==='azzusa')crest.push(oval('#ffe241',0,.345,r+.017,.075,.047,.017),flake(mint,.043,.401,r+.021,.036));
    else if(key==='zibibbu')for(let i=0;i<3;i++)crest.push(oval(ink,.035*Math.sin(i*2.1),.35-.035*Math.cos(i*2.1),r+.018,.028,.028,.01));
    else crest.push(chip(cream,0,.345,r+.021,.15,.034,.012),chip(ink,0,.295,r+.022,.088,.012,.009));
    P.push(mergeGeometries(crest).rotateY(a));
  }
  if(key==='forst')for(let i=0;i<11;i++)P.push(oval('#d8eee8',r*Math.sin(i*2.4),.54+.119*rnd(),r*Math.cos(i*2.4),.013,.024,.015,5));
  if(key==='vinu')P.push(form([[0,0],[.127,0],[.176,.37],[.158,.37],[.151,.249],[0,.25]],['#778091','#832434','#ecffff','#94bdc5','#ad2737']).translate(.383,0,.148));
  if(key==='zibibbu')for(let i=0;i<10;i++)P.push(oval(i%2?'#c1a62c':'#d5ce5a',.32+.093*Math.sin(i*2.4),.068+.073*Math.floor(i/4),.145+.083*Math.cos(i*2.4),.072,.069,.07));
  return P;
}
function drinks(key) {
  if(key==='cafe'){
    const P=[form([[0,0],[.23,0],[.508,.069],[.508,.093],[.211,.05],[0,.054]],['#bbcad0','#fbfbff','#246294',cream,'#e3dacc'],22),
      form([[0,.05],[.137,.05],[.145,.101],[.238,.212],[.261,.392],[.234,.39],[.232,.34],[0,.34]],
        ['#cccccc','#bcd2d2','#edf3f6','#fff9ee','#fffdf4','#c78947','#7f3917'],20),
      cord('#f3f5ef',[[.226,.353,0],[.408,.327,0],[.367,.189,0],[.211,.187,0]],.029,14,6),
      C(at(tor(.201,.018),0,.345,0),'#da9652'),chip('#a1b8c1',-.006,.107,.354,.5,.016,.039,-.18),
      oval('#e1e4eb',-.252,.13,.302,.097,.021,.06)];
    for(let i=0;i<18;i++)P.push(flake('#e8a84e',rnd()*.24-.12,.342,rnd()*.2-.1,.021));
    return P;
  }
  const fizz=key==='autista';
  const P=[glazed([[0,0,'#5d6791'],[.196,0,'#769ab6'],[.212,.025,'#faffff'],
    [.216,.083,'#86c1e1'],[.218,.1,'#f0ffff'],[.219,.112,fizz?'#ff7d0d':'#810d28'],
    [.241,.29,fizz?'#ffa609':'#dc2214'],[.27,.545,fizz?'#ffdd35':'#ff770e'],
    [.273,.56,'#fff4b3'],[.278,.6,'#91bada'],[.285,.615,'#f6ffff'],
    [.259,.617,'#ffffff'],[.255,.562,'#ffc375'],[0,.562,fizz?'#fff5be':'#ff830d']],20).toNonIndexed()];
  for(const a of [-.22,1.42,3.6]){
    P.push(cord('#fffbe3',[[0,.215,.237],[0,.357,.253],[0,.516,.271]],.009,3).rotateY(a),
      oval('#fffddd',0,.173,.231,.012,.017,.009,5).rotateY(a));
  }
  if(fizz){
    P[0].scale(1,1.32,1);
    for(let i=1;i<P.length;i++)P[i].scale(1,1.32,1);
    P.push(oval('#fffad9',0,.811,0,.296,.128,.295,12));
    for(let i=0;i<21;i++){
      const a=i*2.4,r=.282*Math.sqrt(i/21),q=.046+rnd()*.047;
      P.push(oval(i%3?'#fffef1':'#fff0b6',r*Math.sin(a),.936-r*r*1.71,r*Math.cos(a),q,q,q,6));
    }
    for(let j=0;j<3;j++){
      const a=.74+j*2;
      P.push(oval('#fff7d3',0,.775,.276,.052,.153-j*.036,.037,6).rotateY(a));
    }
    for(let i=0;i<14;i++)P.push(C(bit(.009+rnd()*.011).translate(0,.28+.402*rnd(),.235+.035*(i/14)).rotateY(i*2.4),'#fffbad'));
    const wheel=[C(tube(.184,.184,.05,18),'#ffc411'),C(disc(.167,18).translate(0,.026,0),'#fffacb')];
    for(let i=0;i<9;i++)wheel.push(C(new THREE.CircleGeometry(.15,3,.046,.607).translate(.014,.005,0)
      .rotateZ(tau*i/9).rotateX(-Math.PI/2).translate(0,.028,0),i%2?'#ffda14':'#ffb606'));
    P.push(mergeGeometries(wheel).rotateX(1.31).rotateY(.37).translate(-.25,.815,.154));
  }else{
    // Black glass band and a raised skull and crossbones on the killer shot.
    P.push(C(new THREE.CylinderGeometry(.269,.235,.3,20,1,true).translate(0,.37,0),'#27142e'));
    const badge=[oval(cream,0,.419,.258,.085,.073,.026),chip(cream,0,.368,.26,.087,.058,.028)];
    for(const side of [-1,1]){
      badge.push(oval('#301832',side*.035,.413,.282,.022,.026,.009,6),
        chip(cream,0,0,0,.184,.019,.021).rotateZ(side*.4).translate(0,.29,.25));
      for(const y of [.256,.324])badge.push(oval(cream,side*.089,y,.243,.019,.018,.017,5));
    }
    badge.push(C(new THREE.ConeGeometry(.014,.024,3).translate(0,.378,.286),'#3c1726'));
    P.push(mergeGeometries(badge).rotateY(.45));
  }
  return P;
}
function lighter(){
  const P=[form([[0,0],[.216,0],[.247,.047],[.247,.821],[.215,.861],[0,.861]],
    ['#a71845','#db2151','#ff4286','#db295c','#2c2536'],20,.54).scale(1,1,.517),
    chip('#26212b',0,.865,0,.444,.083,.221),chip('#db2444',.162,.923,0,.155,.057,.169),
    C(tube(.092,.092,.136,16).rotateX(1.57).translate(.014,.988,0),'#453648'),
    chip('#c7c9ce',-.111,.969,0,.251,.193,.237),
    C(word('PIETRO',.094,.024).rotateZ(1.57).translate(.077,.121,.13),'#2c1830')];
  for(let i=0;i<4;i++)P.push(chip('#3c3541',-.195+i*.052,1.003,.121,.024,.054,.007));
  P.push(form([[0,1.058],[.073,1.119],[.056,1.177],[0,1.369]],['#2bbff0','#ff8114','#ffe22a'],12,1,.18).translate(-.114,0,0),
    oval('#fff38e',-.114,1.127,.054,.037,.071,.024));
  return [mergeGeometries(P).rotateZ(.095)];
}
function citrus(){
  const fruit=glazed([[0,0,'#ba3e09'],[.177,.029,'#ea5106'],[.304,.14,'#f96a04'],
    [.37,.299,'#ff7c01'],[.364,.458,'#ff9508'],[.28,.61,'#ffaf14'],[.123,.69,'#ff9012'],
    [.054,.689,'#e45608'],[0,.67,'#a53806']],20).toNonIndexed();
  const P=[fruit.translate(-.18,0,-.074),
    cord('#6e481a',[[-.18,.669,-.074],[-.21,.776,-.065],[-.17,.88,-.069]],.02,5),
    oval('#60812c',-.18,.69,-.074,.077,.017,.076)];
  for(const side of [-1,1]){
    const leaf=glazed([[0,0,'#375c21'],[.066,.089,'#6eaa22'],[.108,.197,'#45942b'],
      [.076,.307,'#268142'],[0,.429,'#17471d']],8).toNonIndexed().scale(1,1,.22);
    P.push(mergeGeometries([leaf,cord('#a1c631',[[0,0,0],[0,.19,.024],[0,.365,.012]],.007,5)])
      .scale(1,side>0?1:.78,1).rotateZ(-side*1.21).rotateX(-.36).rotateY(side*.33).translate(-.2,.757,-.063));
  }
  const Q=[glazed([[0,-.302,'#cd4305'],[.18,-.26,'#ed5600'],[.286,-.145,'#ff8500'],
    [.328,-.035,'#ffae08'],[.324,.015,'#ff8100'],[.298,.022,'#fff3ce'],[0,.023,'#ffdfac']],24).toNonIndexed()];
  for(let i=0;i<10;i++){
    const sector=(r,y,c)=>C(new THREE.CircleGeometry(r,5,.025,.57)
      .translate(.022,.007,y).rotateZ(tau*i/10).rotateX(-Math.PI/2),c);
    Q.push(sector(.264,.026,i%2?'#ff6506':'#ff8d0b'),
      sector(.177+rnd()*.058,.028,i%3?'#e93014':'#ff4710'));
    for(let j=0;j<3;j++)Q.push(C(bit(.013,.56,.5,2.3).translate(0,.031,.104+rnd()*.144)
      .rotateY(i*tau/10+j*.14),'#ffad40'));
  }
  P.push(mergeGeometries(Q).rotateX(.954).rotateY(.48).translate(.266,.304,.238));
  return P;
}
export const ITEM_ART={};
const painted=new Set(('rollo calia sfinciuni barchetta mangiaebevi panino accarne abburru mieusa '+
  'pastafuinnu triplo ascarettu iris brioscia cannualu setteveli autista cicchetto arancia').split(' '));
function register(keys,recipe,glass=false){
  for(const key of keys.split(' ')){
    ITEM_ART[key]=(low=false)=>{
      seed=97;
      return fin(recipe(key,low),.5,1.5,glass,painted.has(key));
    };
  }
}
register('rollo pizzetta sfinciuni barchetta panino accarne abburru mieusa triplo',bakery);
register('calia pollanca stigghiuala mangiaebevi babbaluci pastafuinnu',streetFood);
register('ascarettu iris brioscia cannualu setteveli',dessert);
register('azzusa forst vinu zibibbu ceres',bottle,true);
register('autista cafe cicchetto',drinks,true);
register('accendino',lighter,true);
register('arancia',citrus);
export const FOOD_ART={crocche:extras.crocche,cassatine:extras.cassatina};
for(const [food,key] of Object.entries({pizzette:'pizzetta',arancine:'accarne',panelle:'panino',
  setteveli:'setteveli',cannoli:'cannualu',iris:'iris',sfincioni:'sfinciuni',meusa:'mieusa',
  stigghiole:'stigghiuala',brioche:'brioscia'})) FOOD_ART[food]=()=>ITEM_ART[key](true);
ITEM_ART.cassatina=extras.cassatina;

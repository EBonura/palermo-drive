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
function bake(g, glass) {
  const {normal:n, color:c, position:p} = g.attributes;
  for (let i=0; i<c.count; i++) {
    const x=n.getX(i), y=n.getY(i), z=n.getZ(i);
    const key = Math.max(0, x*L.x + y*L.y + z*L.z);
    const rim = Math.max(0, -.83*x + .32*y - .45*z);
    const r=c.getX(i), green=c.getY(i), b=c.getZ(i);
    const crust = !glass && r>green*1.36 && green>b*1.45;
    const hash = Math.sin(p.getX(i)*127 + p.getY(i)*311 + p.getZ(i)*74)*43758;
    const variation = crust ? .80+.38*(hash-Math.floor(hash)) : 1;
    const light = (.39+.15*y+.62*key+.23*rim) * variation;
    // Narrow studio reflection on cylindrical glass, soft sheen on pastry.
    const stripe = Math.max(0,.59*x+.807*z);
    const shine = glass ? .36*stripe**58 + .16*rim**14 + .09*Math.max(0,z*.94-x*.34)**62
      : (crust ? .12 : .045)*key**14;
    c.setXYZ(i, Math.min(1,r*light+shine), Math.min(1,green*light+shine),
      Math.min(1,b*(light+.08*rim)+shine*(glass?1.1:.82)));
  }
  return g;
}
function fin(P, lift = 0.62, k = 1.5, glass = false) { const g = bake(mergeGeometries(P), glass); g.translate(0, lift, 0); g.scale(k, k, k); return g; }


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
const coil=(n,loops,r,y,h)=>Array.from({length:n+1},(_,i)=>{
  const a=tau*loops*i/n;
  return [Math.sin(a)*r,y+h*i/n,Math.cos(a)*r];
});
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
function sesame(P,n,r,y,h) {
  for(let i=0;i<n;i++){
    const a=i*2.4,d=Math.sqrt((i+.5)/n);
    P.push(flake('#fff2b9',Math.cos(a)*d*r,y-h*d*d,Math.sin(a)*d*r,.024));
  }
}
function sandwich(key,low){
  const P=[tray(low)], milza=key==='mieusa', triple=key==='triplo';
  const n=low?8:18;
  P.push(form([[0,.05],[.42,.05],[.51,.125],[.5,.18],[0,.18]],
    [toast,gold,'#f3bb66',cream],n,1,.027).scale(1,1,.77));
  if(milza){
    // Folded offal slices with a fringe of caciocavallo.
    for(let i=0;i<6;i++) {
      const slice=box(.64,.056,.33).rotateY(i*.52).translate(.13*Math.sin(i*2),.21+i*.037,.075);
      const p=slice.attributes.position;
      for(let j=0;j<p.count;j++)p.setY(j,p.getY(j)+.05*Math.sin(11*p.getX(j)+i));
      slice.computeVertexNormals();P.push(C(slice,['#562a20','#91432d','#341c16'][i%3]));
    }
    for(let i=0;i<(low?7:24);i++)P.push(chip(cream,rnd()*.47-.235,.408+rnd()*.04,.13+rnd()*.23,.23,.017,.024,rnd()*3));
  }else{
    for(let i=0;i<3;i++)P.push(chip(i===1?'#d68c21':'#f4bd36',.03*i-.03,.21+i*.046,.06,.76,.05,.55,i*.37-.46));
    for(const x of [-.21,.2])P.push(oval('#b85a1c',x,.386,.105,.15,.109,.28,low?5:10));
    if(triple)for(let i=0;i<3;i++)P.push(form([[0,0],[.285,0],[.293,.081],[0,.09]],
      [dark,'#401738','#c68123'],14,1,.07).scale(1,1,.82).translate((i-1)*.218,.447+.024*i,.24));
  }
  const lid=[form([[0,0],[.49,0],[.53,.06],[.47,.16],[.31,.23],[0,.266]],
    [cream,'#f0bd74','#df8b39','#b75a19','#a94816'],n,1,.022)];
  sesame(lid,low?10:46,.427,.274,.088);
  P.push(mergeGeometries(lid).scale(1,1,.8).rotateX(milza?-.32:-.135).translate(-.025,milza?.434:triple?.574:.445,-.045));
  return P;
}
// Two cut surfaces. Offset the filling towards the viewer and model
// ingredients on the exposed face, leaving a continuous shell at the back.
function split(key,low) {
  const rice=key!=='iris',ham=key==='abburru',P=[tray(low,true)],n=low?10:20;
  const ring=form([[0,-.42],[.25,-.36],[.397,-.2],[.43,.01],[.4,.11],[.35,.12],[.245,.132],[0,.14]],
    [toast,'#b45c1d','#cc701d','#d88627',gold,rice?ham?'#fbe4af':'#facc55':'#d28943',rice&&!ham?'#8b3215':'#fff2d5'],n,1,.036);
  const half=[ring];
  for(let i=0;i<(low?13:38);i++) {
    const a=i*2.4+rnd()*.46,d=(.164+.064*rnd())*Math.sqrt((i+.5)/(low?13:38));
    const x=d*Math.cos(a),z=d*Math.sin(a);
    if(ham)half.push(chip(i%3?'#ef9a85':cream,x,.144,z,.062,.028,.049,a));
    else half.push(C(new THREE.OctahedronGeometry(rice?.031+rnd()*.021:.013+rnd()*.009).translate(x,.145,z),rice?[mint,'#9b421f','#602614','#a33b12','#752609'][i%5]:dark));
  }
  if(!low)for(let i=0;i<46;i++)half.push(flake(rice?'#ffe793':'#f0c572',.289*Math.sin(i*2.4),.133,.289*Math.cos(i*2.4),.026));
  const face=mergeGeometries(half).scale(ham?1.23:1,1,.96).rotateX(1.23).rotateY(.22);
  P.push(face.translate(.05,.45,.18));
  if(!low)P.push(oval('#bf601a',-.21,.313,-.224,.354,.26,.271,12));
  return P;
}
function bakery(key,low){
  if(['panino','mieusa','triplo'].includes(key))return sandwich(key,low);
  if(['iris','accarne','abburru'].includes(key))return split(key,low);
  const P=[tray(low,key==='pizzetta')],n=low?10:22;
  if(key==='pizzetta'){
    P.push(form([[0,.05],[.39,.05],[.51,.13],[.49,.205],[.435,.24],[.385,.175],[0,.183]],
      [toast,'#dfa461','#c86b22',gold,'#af3315','#c62911'],n,1,.048));
    for(let i=0;i<4;i++)P.push(oval('#fff0bc',.14*Math.sin(1.57*i),.186,.139*Math.cos(i*1.57),.167,.035,.13,low?5:10));
    P.push(oval('#392017',.03,.245,.03,.068,.055,.07,low?5:9));
    for(let i=0;i<(low?8:32);i++)P.push(flake(i%3?mint:toast,.32*(rnd()-.5),.221,.4*(rnd()-.5),.022));
  }else if(key==='sfinciuni'){
    P.push(form([[0,.05],[.48,.05],[.54,.11],[.52,.265],[.49,.327],[0,.335]],
      [toast,'#b8601c','#fac678','#c34413','#b73b14'],low?12:28,.33,.039).scale(1,1,.67));
    for(let i=0;i<(low?32:96);i++)P.push(flake(['#edb260',toast,'#fada96',mint][i%4],.9*rnd()-.45,.344,.53*rnd()-.265,.02+rnd()*.036));
    for(let i=0;i<4;i++)P.push(C(new THREE.TorusGeometry(.08,.014,3,low?4:8,3.6).rotateX(1.57).rotateY(i*2).translate(i*.21-.31,.336,.135*Math.sin(i*2)),'#e5853e'));
  }else if(key==='rollo'){
    const Q=[oval('#be472b',0,0,0,.118,.59,.118,14),cord('#be5e19',coil(60,4.3,.149,-.36,.72),.123,54,8)];
    for(let i=0;i<40;i++)Q.push(flake(cream,.258,.72*rnd()-.36,.13*rnd()-.065,.024));
    P.push(mergeGeometries(Q).rotateZ(1.57).rotateY(.14).translate(0,.314,0));
  }else{
    P.push(form([[0,.04],[.52,.06],[.55,.2],[.45,.26],[0,.23]],[toast,gold,'#ca671b',cream],22,.66,.04).scale(1,1,.64));
    for(const q of [-1,1]){
      P.push(oval('#bd4a26',.28*q,.269,.01,.27,.067,.24,12));
      for(let i=0;i<11;i++)P.push(flake('#ffcab0',.28*q+rnd()*.28-.14,.335,rnd()*.24-.12,.025));
      P.push(oval('#ffe7ab',.2*q,.342,.02,.15,.052,.21));
    }
    P.push(cord(gold,[[-.06,.15,-.32],[-.09,.476,0],[.055,.151,.31]],.087,12,9),oval('#aa2817',0,.558,0,.092,.048,.099));
  }
  return P;
}

function streetFood(key,low){
  const P=[];
  if(key==='calia'){
    P.push(form([[.04,0],[.36,.72],[.35,.74],[.33,.665],[0,.665]],['#bd8549','#fff3cc','#dda25b','#b3742d'],12,.72,.04));
    P.push(chip('#efc98a',.046,.421,.217,.056,.78,.012).rotateZ(.11).rotateX(.403).translate(0,.109,-.114));
    for(let i=0;i<52;i++){
      const a=i*2.4,r=.305*Math.sqrt(i/52);
      P.push(C(new THREE.IcosahedronGeometry(.058).scale(1,i%3?.98:.37,i%3?.85:1.64).rotateY(a).translate(r*Math.sin(a),.83-r*r*1.19,r*Math.cos(a)),[cream,'#df9630','#b96613'][i%3]));
    }
  }else if(key==='pollanca'){
    P.push(oval('#d79216',0,0,0,.175,.584,.175,14));
    for(let i=0;i<16;i++)for(let j=0;j<12;j++){
      const a=(j+.22*(i%2))*tau/12,r=.179-.063*(i/15)**5;
      P.push(C(new THREE.OctahedronGeometry(.049).scale(1.13,.87,.7).translate(0,.062*i-.456,r).rotateY(a),['#ffcd27','#f5a20c','#ffe472'][(i+j)%3]));
    }
    for(let i=0;i<5;i++)P.push(C(new THREE.ConeGeometry(.12,.56,5).scale(1,1,.25).rotateX(2.15+i*.12).translate(0,-.56,.21).rotateY(1.257*i),i%2?'#7a9d2c':'#c2ce56'));
    return [mergeGeometries(P).rotateZ(-.76)];
  }else if(key==='stigghiuala'||key==='mangiaebevi'){
    P.push(tray(low));
    if(key==='stigghiuala')P.push(lemon(.29,.117,.273));
    const onion=key==='mangiaebevi';
    for(const side of (onion ? [-1,1] : [0])){
      const Q=[C(tube(.044,.048,1.33,6),onion?'#b0b851':'#81603a')];
      if(!onion){
        for(let j=0;j<7;j++) Q.push(oval(j%2?'#702d12':'#ad5724',0,j*.147-.441,0,.143,.128,.145,low?5:9));
        Q.push(cord('#d28a4a',coil(55,8,.138,-.49,.98),.046,low?24:54,low?3:5));
      }else{
        Q.push(cord('#be572d',coil(48,6.3,.073,-.406,.804),.079,36,6));
        Q.push(cord('#efa66e',coil(44,6.3,.142,-.406,.804),.02,32,4));
      }
      if(onion)for(let j=-1;j<=1;j++)Q.push(C(new THREE.ConeGeometry(.078,.445,4).rotateZ(j*.34).translate(j*.044,.58,0),'#56822f'));
      for(let j=0;j<(low?5:18);j++)Q.push(flake('#411904',.138,j*.78/(low?5:18)-.4,rnd()*.11-.055,.046));
      P.push(mergeGeometries(Q).rotateZ(1.57).rotateY(side*.08).translate(onion?.065:0,.221,side*.175));
    }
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
    P.push(form([[0,0],[.51,0],[.58,.243],[.56,.276],[.52,.239],[0,.245]],['#77787c','#bcbfc7','#ebedf2','#94421a','#bb451b'],16,.29).scale(1,1,.75));
    for(let i=0;i<(low?10:28);i++){
      const columns=low?4:6;
      P.push(C(new THREE.TorusGeometry(low?.089:.074,.024,3,low?4:8).rotateX(1.24+rnd()*.6).translate(((i%columns)-(columns-1)/2)*(low?.24:.166),.26+rnd()*.024,(Math.floor(i/columns)-(low?1:2))*(low?.21:.129)),i%3?'#e69a32':'#f6c761'));
    }
    for(let i=0;i<17;i++)P.push(flake(i%2?mint:toast,.9*rnd()-.45,.295,.6*rnd()-.3,.044));
  }
  return P;
}

function dessert(key,low){
  if(key==='ascarettu'){
    const P=[chip('#d4a86f',0,.22,0,.121,.43,.052)];
    P.push(form([[0,.32],[.238,.32],[.269,.375],[.24,1.04],[.184,1.127],[0,1.163]],
      ['#19855c','#48db95','#23c98c','#63e1a9','#93efc4'],20,.52).scale(1,1,.43));
    for(const q of [-1,1])for(const x of [-.12,0,.12])P.push(oval('#59dda9',x,.711,q*.102,.042,.32,.024,10));
    P.push(oval('#42cfa2',.202,.288,.01,.031,.103,.031));
    return [mergeGeometries(P).rotateZ(-.18)];
  }
  const P=[tray(low,true)];
  if(key==='brioscia'){
    const n=low?9:18;
    P.push(form([[0,.05],[.34,.05],[.5,.16],[.51,.23],[0,.233]],[toast,gold,'#c4531a',cream],n));
    for(let i=0;i<3;i++)P.push(oval(['#a4be58','#f3949b','#fff0bc'][i],.24*Math.sin(i*2.094+.79),.339,.24*Math.cos(i*2.094+.79),.25,.207,.236,low?6:12));
    const hat=form([[0,0],[.51,0],[.512,.055],[.39,.196],[.172,.267],[.13,.275],[.179,.345],[.128,.421],[0,.452]],
      [cream,gold,'#ad4310','#c6560c',toast,'#d86a16','#a43510','#c35816'],n,1,.015);
    P.push(hat.rotateX(-.286).translate(0,.48,-.09));
  }else if(key==='cannualu'){
    const n=low?8:18;
    const shell=form([[.18,-.511],[.224,-.516],[.191,0],[.236,.515],[.183,.518]],
      ['#d79744','#943c12','#b85721','#d58a32'],n,1,.051);
    const p=shell.attributes.position;
    for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+p.getX(i)*.53);
    const Q=[shell,cord(cream,[[-.13,-.38,.154],[0,0,.195],[.154,.37,.14]],.018,low?3:8,3)];
    for(const q of [-1,1]){
      Q.push(oval('#fffaf2',0,q*.478,0,.208,.183,.2,low?7:14));
      for(let i=0;i<(low?9:35);i++){
        const r=.158*rnd(),a=i*2.4;
        Q.push(flake(q>0?mint:dark,r*Math.cos(a),q*(.665-r*r*2.7),r*Math.sin(a),.032));
      }
    }
    Q.push(chip('#ff7114',.029,.605,.122,.082,.244,.074,.4));
    P.push(mergeGeometries(Q).rotateZ(1.53).rotateY(-.42).translate(0,.299,0));
  }else{
    const colors=['#4a1d10','#d19959','#331616','#986142','#371514','#975d32','#2e1010'];
    for(let i=0;i<7;i++)P.push(chip(colors[i],0,.09+i*.076,0,.79,.077,.531));
    P.push(chip('#241213',0,.596,0,.805,.036,.55));
    for(let i=0;i<3;i++)P.push(C(box(.439,.014,.101).rotateZ(.29+i*.11).rotateY(i*.73).translate(.045,.714,i*.026),'#692e1b'));
    P.push(oval('#b92224',-.29,.681,.085,.079,.08,.086,low?6:12));
    for(let i=0;i<(low?6:30);i++)P.push(flake(gold,.7*rnd()-.35,.099,.283,.027));
  }
  return P;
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
  const fizz=key==='autista',h=fizz?.818:.494;
  const P=[form([[0,0],[.155,0],[.182,.034],[.19,.121],[.273,h-.06],[.277,h],[.25,h],[.244,h-.068],[0,h-.068]],
    ['#92a6b3','#e9ffff','#9bbac1',fizz?'#f7c344':'#ab440c','#c0dfe0','#ffffff','#9da9a7','#f99525'],fizz?18:10)];
  if(fizz){
    for(let i=0;i<29;i++){
      const d=.263*Math.sqrt(i/29),a=i*2.4,r=.055+.043*rnd();
      P.push(oval(i%3?'#fffefa':'#fff1cb',d*Math.cos(a),h+.13-2.04*d*d,d*Math.sin(a),r,r,r,5));
    }
    P.push(C(tube(.159,.159,.031,16).rotateX(1.57).translate(-.216,h,.107),gold),
      C(disc(.136,16).rotateX(1.57).translate(-.216,h,.126),'#ffe368'),
      cord('#e94e4c',[[.05,h,-.052],[.193,1.166,-.052],[.353,1.196,-.052]],.019,9));
  }else for(let i=0;i<10;i++)P.push(C(new THREE.OctahedronGeometry(.05).scale(.72,2,.43).translate(0,.149,.189).rotateY(i*tau/10),'#ffc471'));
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
  const P=[form([[0,0],[.17,.022],[.317,.13],[.38,.33],[.356,.51],[.264,.635],[.082,.704],[0,.682]],
    ['#c6510a','#d36609','#f6770a','#ff8409','#ff9a17','#ed7209','#bc510c'],19,1,.021).translate(-.127,0,-.059),
    cord('#697023',[[-.13,.664,-.065],[-.145,.76,-.067],[-.055,.849,-.055]],.023,5),
    C(bit(.179,1.38,.195,.59).rotateZ(.189).translate(.068,.798,-.057),mint)];
  const Q=[form([[0,-.237],[.214,-.167],[.302,0],[.282,.068],[0,.069]],['#c0510c','#ff8211','#ffa52a','#ffeba1'],16)];
  for(let i=0;i<10;i++)Q.push(C(new THREE.CircleGeometry(.248,5,i*tau/10,.574).translate(0,0,.072).rotateX(-1.57),i%3?'#e43a0f':'#fe7b13'));
  P.push(mergeGeometries(Q).rotateX(.976).rotateY(.42).translate(.282,.254,.246));
  return P;
}
export const ITEM_ART={};
function register(keys,recipe,glass=false){
  for(const key of keys.split(' ')){
    ITEM_ART[key]=(low=false)=>{
      seed=97;
      return fin(recipe(key,low),.5,1.5,glass);
    };
  }
}
register('rollo pizzetta sfinciuni barchetta panino accarne abburru mieusa triplo iris',bakery);
register('calia pollanca stigghiuala mangiaebevi babbaluci pastafuinnu',streetFood);
register('ascarettu brioscia cannualu setteveli',dessert);
register('azzusa forst vinu zibibbu ceres',bottle,true);
register('autista cafe cicchetto',drinks,true);
register('accendino',lighter,true);
register('arancia',citrus);
export const FOOD_ART={crocche:extras.crocche,cassatine:extras.cassatina};
for(const [food,key] of Object.entries({pizzette:'pizzetta',arancine:'accarne',panelle:'panino',
  setteveli:'setteveli',cannoli:'cannualu',iris:'iris',sfincioni:'sfinciuni',meusa:'mieusa',
  stigghiole:'stigghiuala',brioche:'brioscia'})) FOOD_ART[food]=()=>ITEM_ART[key](true);
ITEM_ART.cassatina=extras.cassatina;

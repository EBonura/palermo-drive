// The permanent zinc booths and second-hand furniture in Piazza Peranni.
// https://carapalermo.com/2022/06/08/il-mercato-delle-pulci/
// https://www.minube.com.ar/rincon/mercado-de-pulgas-a128841
import * as THREE from 'three';
import { peranni } from './peranni-layout.js';
import { MarketGeometry } from './market-models.js';
import { marketTiles as T } from '../props/furniture.js';

const c = hex => new THREE.Color(hex);
const brass = c('#d9a35a'), walnut = c('#72432e'), marble = c('#fff3d6'), dark = c('#392719');
const patina = ['#617979','#846858','#7b866e','#6e7784'];
const labels = ['ANTICHITÀ','MOBILI USATI','LIBRI E STAMPE','RESTAURO'];
const shades = ['#90502d','#526d62','#a07a36','#476075'];

// Four shadowed interiors behind the solid furniture, plus ribbed sheet metal
// and a closed roller door. Painted once, only when this block streams in.
function enamel() {
  const canvas = document.createElement('canvas');
  canvas.width=512; canvas.height=256;
  const g = canvas.getContext('2d');
  let seed=2901;
  const random=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  function rect(x,y,w,h,col) { g.fillStyle=col; g.fillRect(x,y,w,h); }
  for(let i=0;i<4;i++) {
    g.save(); g.translate(i%2*192,(i>>1)*128);
    rect(0,0,192,128,'#261d17');
    for(let a=5;a<188;a+=46) {
      rect(a,23,43,99,'#49322a'); rect(a+2,25,39,96,'#201713');
      for(let y=49;y<=114;y+=22) {
        if((a+y+i)%3===0) {
          rect(a+5,y-17,34,17,'#aa743c'); rect(a+7,y-15,30,13,'#789496');
          rect(a+7,y-7,30,5,'#926143');
          rect(a+9,y-12,4,4,'#ffe1ac');
          g.fillStyle='#44594d'; g.beginPath();
          g.moveTo(a+14,y-7); g.lineTo(a+24,y-13); g.lineTo(a+37,y-7); g.fill();
        } else if(i===2) {
          for(let x=a+3;x<a+38;x+=4) {
            const h=11+random()*8;
            rect(x,y-h,3.4,h,['#88422c','#d6b975','#80765b','#64352c'][Math.floor(random()*4)]);
            rect(x,y-h+3,3,1,'#c39a58');
          }
        } else for(let x=a+9;x<a+40;x+=13){
          const r=3+random()*3;
          g.fillStyle=random()>.5?'#c3b592':'#9c673b';
          g.beginPath(); g.arc(x,y-r,r,0,Math.PI*2); g.fill();
          rect(x-2,y-r*2-4,4,6,g.fillStyle);
          rect(x-3,y-r*2-4,6,1,'#ead8a7');
          rect(x-r,y-r,2*r,1,'#654332');
          rect(x-2,y-r-3,1,3,'#fce6bc');
        }
        rect(a,y,43,2,'#81563c');
      }
    }
    rect(0,0,192,23,patina[i]);
    rect(4,3,184,17,'#dfc998'); rect(5,4,182,15,['#37302a','#244234','#483632','#303d47'][i]);
    g.fillStyle='#ffe5b4'; g.font='bold 14px serif'; g.textAlign='center';
    g.fillText(labels[i],96,16);
    for(const x of [17,175])rect(x-1,10,3,3,'#daae71');
    g.restore();
  }
  rect(384,0,128,256,'#aaa59b');
  for(let i=0;i<128;i+=5) {
    rect(384+i,0,2,128,'#757878'); rect(386+i,0,1,128,'#e0dcce');
    rect(384,128+i,128,2,'#666867'); rect(384,130+i,128,1,'#deded2');
  }
  for(let i=0;i<220;i++) rect(384+random()*127,random()*128,1+random()*3,random()*12,'#7026043a');
  rect(384,217,128,6,'#484944'); rect(441,210,14,5,'#302d27');
  rect(384,224,128,32,'#272c25');
  rect(386,226,124,28,'#ccb678'); rect(387,227,122,26,'#2f493a');
  g.fillStyle='#f8e5bb'; g.textAlign='center'; g.font='bold 13px serif';
  g.fillText('MERCATO',448,238); g.fillText('DELLE PULCI',448,250);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace=THREE.SRGBColorSpace;
  return tex;
}

function counter(kind) {
  const g=new MarketGeometry(), x=kind%2 ? -1 : 1;
  // A marble-topped sideboard with brass pulls and a framed mercury mirror.
  const front=(x0,y,w,h,z,col)=>g.face(col,[[x0-w,y,z],[x0+w,y,z],[x0+w,y+h,z],[x0-w,y+h,z]]);
  g.box(x-.74,-.42,1.14,x+.74,.79,2.21,walnut);
  g.tile=T.STONE; g.box(x-.78,.79,1.11,x+.78,.85,2.25,marble);
  g.tile=T.WOOD;
  for(let j=0;j<3;j++) {
    const y=.07+j*.23;
    front(x,y,.68,.21,2.22,c('#9d6645'));
    for(const d of [-.37,.37]) front(x+d,y+.09,.055,.04,2.23,brass);
  }
  const mirror = kind<2;
  const w=mirror ? .42 : .57, h=mirror ? 1.07 : .72;
  g.box(x-w,.85,1.2,x+w,.85+h,1.34,dark);
  g.tile=T.PAINT;
  front(x,.875,w-.025,h-.05,1.35,brass);
  front(x,.92,w-.07,h-.14,1.36,c(mirror?'#9eafb1':'#a1c9d1'));
  if(mirror) {
    g.face(marble,[[x-.33,1.37,1.37],[x+.33,1.71,1.37],[x+.33,1.81,1.37],[x-.33,1.47,1.37]],.65);
  } else {
    front(x,.92,w-.07,.24,1.37,c('#426c74'));
    g.face(c('#785e48'),[[x-.5,1.16,1.38],[x+.4,1.16,1.38],[x-.08,1.38,1.38]]);
  }

  // A tapered lamp with a brass stem, a box of records or a pile of books.
  const lamp=x+.47;
  g.box(lamp-.11,.85,1.69,lamp+.11,.89,1.91,brass);
  g.box(lamp-.024,.89,1.78,lamp+.024,1.19,1.83,brass);
  g.produce=T.CANVAS;
  g.heap(lamp-.21,1.59,lamp+.21,2.01,1.17,1.44,c(['#db8943','#c44d38','#90b29d','#e7c187'][kind]));
  for (let j=0;j<3;j++) {
    const a=x-.41+j*.06, y=.85+j*.083;
    g.tile=T.WOOD;
    const book=c(['#7c3227','#365750','#a27031'][j]);
    front(a,y,.18,.08,2.05,book);
    g.face(book,[[a-.18,y+.08,2.05],[a+.18,y+.08,2.05],[a+.18,y+.08,1.62],[a-.18,y+.08,1.62]]);
    for(const d of [-1,1]){
      const x=a+.18*d;
      g.face(book,[[x,y,1.62],[x,y,2.05],[x,y+.08,2.05],[x,y+.08,1.62]],.8,[a,y,1.8]);
    }
    front(a,y+.02,.165,.04,2.055,marble);
  }
  const a=-x;
  g.tile=T.WOOD;
  if(kind===1||kind===2) {
    // Tall walnut armoire, raised panels and door knobs.
    g.box(a-.64,-.4,.96,a+.64,2.03,1.94,walnut);
    g.box(a-.69,2.03,.89,a+.69,2.14,2.01,dark);
    for(const d of [-1,1]) {
      front(a+d*.3,.13,.28,1.79,1.95,c('#a16d46'));
      for(const y of [.22,1.04])front(a+d*.3,y,.22,.73,1.96,walnut);
      front(a+d*.11,.95,.028,.06,1.98,brass);
    }
  } else {
    for(const dx of [-.39,.39]) {
      const b=a+dx;
      g.box(b-.31,.42,1.51,b+.31,.54,2.2,walnut);
      for(const d of [-1,1]){
        g.box(b+.25*d-.033,-.32,2.11,b+.25*d+.033,.45,2.18,dark);
        g.box(b+.25*d-.033,-.32,1.53,b+.25*d+.033,1.13,1.6,dark);
      }
      g.box(b-.28,.76,1.52,b+.28,1.1,1.6,walnut);
      front(b,.81,.205,.22,1.61,c(kind?'#738256':'#91462f'));
    }
  }
  return g.geo();
}

// Fold all permanent sheet metal (including signage) into one draw, and
// closed shutters into another. UVs inset from the atlas edges for mips.
function shell(plots,closed) {
  const pos=[], rgb=[], uv=[], ix=[];
  for (const {site:s,y} of plots) {
    const {kind,w,h}=s;
    const zinc=[386,2,124,124], frame=c(patina[kind]);
    const tin=c(['#d6d1bf','#bcc9c2','#bdaea0','#aaaeb3'][kind]);
    function face(col,rect,...points) {
      const start=pos.length/3;
      ix.push(start,start+1,start+2,start,start+2,start+3);
      const [left,top,width,height]=rect;
      points.forEach(([a,b,d],i)=>{
        const [x,z]=s.at(a,d);
        pos.push(x,y+b,z);
        const shade=b<0 ? .52 : 1;
        rgb.push(col.r*shade,col.g*shade,col.b*shade);
        uv.push((left+(i===1||i===2?width:0))/512,1-(top+(i<2?height:0))/256);
      });
    }
    const panel=(col,rect,x0,x1,y0,y1,d)=>face(col,rect,[x0,y0,d],[x1,y0,d],[x1,y1,d],[x0,y1,d]);
    if(closed){
      panel(frame,[386,131,124,91],-w,w,.01,h-.63,2.45);
      continue;
    }
    panel(tin,zinc,-w,w,-1,h,-2);
    for(const k of [-1,1]) {
      const x=k*w;
      face(tin,zinc,[x,-1,-2],[x,-1,2.41],[x,h-.27,2.41],[x,h,-2]);
      panel(frame,zinc,x-.072,x+.072,-.9,h-.21,2.42);
      const side=x+k*.025;
      if (s.end) face(c('#fff9e2'),[385,225,126,30],[side,1.56,k*1.7],[side,1.56,-k*1.3],
        [side,2.29,-k*1.3],[side,2.29,k*1.7]);
    }
    const print=[192*(kind%2)+1,128*(kind>>1)+1,190,126];
    panel(c('#e0c597'),[print[0],print[1]+24,190,101],-w,w,-.31,h-.25,.89);
    panel(c('#fff1cf'),[print[0],print[1],190,21],-w,w,h-.69,h-.26,2.47);
    panel(frame,zinc,-w-.11,w+.11,h-.33,h-.23,2.64);
    face(tin,zinc,[-w-.11,h-.23,2.64],[w+.11,h-.23,2.64],[w+.11,h+.04,-2.16],[-w-.11,h+.04,-2.16]);
    // Projecting sunshades hang no lower than the sign. Stay outside
    // the four-metre strip even at the lowest setback.
    if(kind!==1) {
      const awning=c(shades[kind]), edge=3.42;
      face(awning,zinc,[-w,h-.33,edge],[w,h-.33,edge],[w,h-.24,2.60],[-w,h-.24,2.60]);
      panel(awning,zinc,-w,w,h-.405,h-.33,edge);
    }
    // Inset folds, folded-back shutters and a low plinth under the furniture.
    panel(frame,zinc,-w,-w+.39,-.68,h-.63,2.28);
    panel(frame,zinc,w-.39,w,-.68,h-.63,2.28);
    panel(dark,zinc,-w,w,-.8,.03,2.39);
    face(walnut,zinc,[-w,.03,2.39],[w,.03,2.39],[w,.03,.87],[-w,.03,.87]);
  }
  const geo=new THREE.BufferGeometry(); geo.setIndex(ix);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Uint8BufferAttribute(rgb.map(x=>Math.round(255*x)),3,true));
  geo.setAttribute('uv',new THREE.Uint16BufferAttribute(uv.map(x=>Math.round(65535*x)),2,true));
  geo.computeVertexNormals();
  return geo;
}

export function createPeranni({scene,walls2d,groundY,world}, furniture) {
  if (!peranni.length) return ()=>{};
  const plots=peranni.map(site=>{
    const edges=[];
    for(let i=0;i<8;i+=2) {
      const r=site.ring, line=[r[i],r[i+1],r[(i+2)%8],r[(i+3)%8]];
      walls2d.addSeg(line,...line);
      edges.push(line);
    }
    return {site,edges};
  });
  let sheds,doors;
  const stock=[];
  function build() {
    for(const p of plots) {
      p.y=groundY(...p.site.at(0,2))+.085;
      if(!Number.isFinite(p.y))return;
      for(const seg of p.edges)seg.top=p.y+p.site.h;
    }
    const mat=new THREE.MeshStandardMaterial({map:enamel(),vertexColors:true,side:THREE.DoubleSide,roughness:.89});
    sheds=new THREE.Mesh(shell(plots,false),mat);
    doors=new THREE.Mesh(shell(plots,true),mat);
    sheds.name='peranni-sheds'; doors.name='peranni-doors';
    sheds.castShadow=true;
    sheds.userData.noShadowFar=true;
    for(let k=0;k<4;k++){
      const slots=plots.filter(p=>p.site.kind===k);
      const mesh=new THREE.InstancedMesh(counter(k),furniture,slots.length);
      mesh.name='peranni-stock';
      slots.forEach(({site:s,y},i)=>{
        const m=new THREE.Matrix4().makeRotationY(Math.atan2(s.sin,s.cos));
        mesh.setMatrixAt(i,m.setPosition(s.x,y,s.z));
      });
      stock.push(mesh);
    }
    for(const m of [sheds,doors,...stock]){
      m.receiveShadow=true; m.matrixAutoUpdate=false;
      scene.add(m);
    }
  }
  // The markets tick twice per second. Delay sampling until the terrain
  // of this one tile is ready. The static meshes survive tile evictions.
  return (x,z,open)=>{
    const d2=(x+740)**2+(z-100)**2, near=d2<260**2;
    if(!sheds && near && world?.detailAt(-740,100)===2)build();
    if(!sheds)return;
    sheds.visible=near;
    doors.visible=near&&!open;
    for(const m of stock)m.visible=open&&d2<175**2;
  };
}

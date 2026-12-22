import * as THREE from 'three';
import { assetUrl } from '../core/asset-url.js';
import { swapPicture } from '../core/core.js';

// Two rows of materials and three narrower rows of illustrated inserts in tools/textures/furniture.mjs, row major.
const WOOD=0, PAINT=1, STONE=2, CANVAS=3, DOOR=4, ROUTES=5, CRATE=6, CLAY=7;
const LEAF=8, BLOOM=9, FRUIT=10, BASKET=15;
const HEIGHT=768;
const PLASTIC=24, CARRIER=25, PACKING=26, PAPER=27, QUILT=28, FABRIC=29, CHAR=30, LABEL=31;
const inserts={cast:PAINT,vent:PAINT,post:ROUTES,phone:ROUTES,packing:PACKING,paper:PAPER,crate:CRATE,leaf:LEAF,bloom:BLOOM,fruit:FRUIT,bus:11,meter:12,oranges:13,lemons:14,routes:ROUTES};
const finishes = [
  [WOOD, 'kiosk dump_chair bench cafe_table cafe_table_b cafe_chair cafe_chair_b stall_table cassaro_high cassaro_menu'],
  [PAINT, 'smk_totem dump_wreck bin_big bin_over bin_small cabinet shelter meter lamp_pole lamp_wall candelabra utility_pole bollard bollard_rw fontanella hydrant postbox phone busstop dump_fridge'],
  [STONE, 'rubble0 rubble1 rubble2 monument monument_s fountain planter0 planter1 planter2'],
  [CANVAS, 'hedge dump_sofa dump_mattress awning umbrella beach_umbrella sunbed'],
  [CRATE, 'mcrates'],
  [CLAY, 'bags bag_pile0 bag_pile1 bag_pile2 bag_pile3 mega0 mega1 mega2 mega_burnt0 mega_burnt1 cardboard litter0 litter1 litter_cafe mwaste0 mwaste1'],
  [CLAY, 'pot0 pot1 pot2 pot3']
];

// Map in object space before vertex welding. MB emits each quad as a fan
// (abc, acd). Keep both triangles on the same island even on tapered faces.
function unwrap(name,g,finish) {
  const {position:p,normal:n,color:c}=g.attributes;
  const uv=new THREE.BufferAttribute(new Float32Array(2*p.count),2);
  const same=(a,b)=>p.getX(a)===p.getX(b)&&p.getY(a)===p.getY(b)&&p.getZ(a)===p.getZ(b);
  for(let i=0;i<p.count;){
    // These vertices were unwrapped on the upright sack, before it was tilted.
    const sack=g.userData.sacks?.get(i);
    if(sack){
      for(let j=0;j<sack.coords.length;j+=2){
        const k=i+j/2;
        refuseUV(uv, k, sack.tile, sack.coords[j], sack.coords[j+1]);
        c.setXYZ(k,c.getX(k)*255/185,c.getY(k)*255/185,c.getZ(k)*255/185);
      }
      i+=sack.coords.length/2;
      continue;
    }
    let end=i+3;
    while(end<p.count && same(i,end) && same(end-1,end+1)) end+=3;
    const nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i)),nz=Math.abs(n.getZ(i));
    const top=ny>nx && ny>nz, side=!top && nx>nz;
    const u=k=>side?p.getZ(k):p.getX(k), v=k=>top?-p.getZ(k):p.getY(k);
    let left=Infinity,right=-Infinity,low=Infinity,high=-Infinity;
    for(let k=i;k<end;k++){
      left=Math.min(left,u(k));right=Math.max(right,u(k));
      low=Math.min(low,v(k));high=Math.max(high,v(k));
    }
    const w=right-left,h=high-low;
    let tile=finish;
    const front=n.getZ(i)>.99;
    if(name==='hedge') tile=LEAF;
    if(name==='kiosk'){
      if(p.getZ(i)>1.8 || (top && p.getY(i)>1.9 && p.getY(i)<2.4)) tile=CANVAS;
      else if(w<.2 || low>=2.49 || (front && low>=.95 && w<3)) tile=PAINT;
    }
    if(name==='cabinet' && front && w>.39 && w<.42 && h>1.2) tile=DOOR;
    if(name==='bench' && w<1) tile=PAINT;
    if(name==='stall_table' && !top && low>.75 && high<.91 && w>.35) tile=CRATE;
    if(name.startsWith('mega')) {
      tile=name.startsWith('mega_burnt')?CHAR:PAINT;
      if(left>2.5 && w>.82 && h>1.6 && !top)tile=QUILT;
    }
    if(name==='dump_mattress' && w>.8 && h>1.8)tile=QUILT;
    if(name==='dump_sofa' && w>.4 && h>.18)tile=FABRIC;
    if(name.startsWith('litter') || name.startsWith('mwaste')) {
      tile=PAINT;
      if(w>.33 && low<.22 && high<=.22 && end-i===6)tile=CRATE;
      else if(!top && ((w>.07 && w<.085) || (w>.18 && w<.22))) tile=LABEL;
    }
    if(tile===CRATE && top) tile=BASKET;
    if((name==='pot0' || name==='pot2') && c.getY(i)>c.getX(i)*1.1) tile=LEAF;
    const insert=g.userData.inserts?.get(i);
    if(insert) tile=inserts[insert];
    const blade=name==='pot3' && c.getY(i)>c.getX(i)*1.1;
    const water=name==='fountain' && top && c.getZ(i)>c.getX(i);
    // The warm opal glass has no chipped paint. Leave the adjoining steel textured.
    const glass=(name==='candelabra'||name==='lamp_pole') && c.getX(i)>.5 && c.getX(i)>c.getZ(i)*1.35;
    const neutral=glass || (name==='shelter' && w>2.6 && h>1.6) ||
      (name==='fountain' && c.getZ(i)>c.getX(i));
    const full=tile===DOOR || tile===ROUTES || tile===CRATE || tile>=LEAF || (name==='awning' && !side);
    // Sub-rectangles keep thin rails and boards from stretching a full tile.
    const du=full || (name==='bench' && tile===WOOD) ? 1 : Math.min(1,w/(tile===WOOD ? 1.85 : 1.35));
    const dv=full ? 1 : Math.min(1,h/(tile===WOOD ? .57 : .98));
    const a=(1-du)*(.5+.48*Math.sin(left*13+low*19));
    const board=tile===WOOD && name==='bench' && h>.09 && (top || front);
    const b=board ? 0 : (1-dv)*(.5+.48*Math.cos(low*17+p.getZ(i)*12));
    for(let k=i;k<end;k++){
      let s=(u(k)-left)/(w||1);
      if(board && low>.6) s=1-s;
      if((insert==='routes'||insert==='bus') && n.getZ(i)<-.99) s=1-s;
      if(tile===DOOR && left>0) s=1-s;
      const t=(high-v(k))/(h||1);
      let row=b+dv*t;
      if(tile===WOOD) row=board ? .21*t : .25+.75*row;
      if(tile===FRUIT){
        // Project the entire crown together so the oranges cross its edges.
        const centre=Math.round((p.getX(k)+.75)*2)*.5-.75;
        s=.5+(p.getX(k)-centre)/.38;
        row=.5+p.getZ(k)/.56;
      }else if(tile===LEAF || tile===BLOOM){
        // A triangular patch from the dense leaf bed, scaled in metres.
        const density=Math.min(tile===LEAF?2.6:5,1/Math.max(w,h));
        s=.5+(u(k)-left-w*.5)*density;
        if(i%2) s=1-s;
        if(name==='hedge' && left>-.51 && left<-.49) s=1-s;
        row=.5+(high-v(k)-h*.5)*density;
      }
      if(tile===DOOR){
        uv.setXY(k,(16+103*s)/1024,1-(272+224*t)/HEIGHT);
      } else if(name==='umbrella' && !top && low>2 && high<2.44){
        // Wrap the pattern continuously around each sloping valance.
        const along=side?p.getZ(k):p.getX(k);
        const down=p.getY(k)<2.32;
        uv.setXY(k,(238-(down?20:0))/1024,1-(384+80*along)/HEIGHT);
      } else if(water){
        // Both pools share concentric ripples in the horizontal plane.
        const radius=p.getY(i)>1 ? .46 : 1.25;
        uv.setXY(k,(953+48*p.getX(k)/radius)/1024,1-(322+48*p.getZ(k)/radius)/HEIGHT);
      } else if(blade){
        // Five corners emitted as a triangle fan, independent of blade yaw.
        const corner=[0,1,2,0,2,3,0,3,4][k-i];
        const axis=[.22,.78,1,.5,0][corner];
        uv.setXY(k,(903+21*axis)/1024,1-(382+112*t)/HEIGHT);
      } else if(insert==='cast'||insert==='vent'){
        const corner=[0,1,2,0,2,3][k-i];
        uv.setXY(k,((insert==='cast'?937:977)+(corner===1||corner===2?30:0))/1024,
          1-(382+(corner<2?112:0))/HEIGHT);
      } else if(tile===ROUTES){
        const square=insert==='phone'||insert==='post';
        uv.setXY(k,((square?392:272)+104*s)/1024,
          1-((insert==='phone'?392:272)+(square?104:224)*row)/HEIGHT);
      } else if(tile>=PLASTIC){
        let a=s,b=row;
        // The upholstery print spans both cushions. Keep the printed
        // centre seam in the gap instead of dividing each cushion again.
        if(tile===FABRIC && !side && w<.8)a=(left<0 ? 0 : .53)+s*.47;
        if(tile===QUILT){a=row;b=s;}
        // Follow the four corners of a rotated box or sheet, not its AABB.
        if((tile===PAPER || tile===PACKING) && end-i===6){
          const corner=[0,1,2,0,2,3][k-i];
          a=corner===1||corner===2?1:0;
          b=corner<2?1:0;
        }
        refuseUV(uv, k, tile, a, b);
      } else if(tile>=LEAF) uv.setXY(k,((tile-LEAF)*128+8+112*s)/1024,1-(520+112*row)/HEIGHT);
      else uv.setXY(k,neutral?0:((tile%4)*256+16+(tile===CLAY?100:224)*(a+du*s))/1024,
        neutral?1:1-((tile>>2)*256+16+224*row)/HEIGHT);
      const gain=tile===LEAF||tile===BLOOM?1.9:255/185;
      c.setXYZ(k,c.getX(k)*gain,c.getY(k)*gain,c.getZ(k)*gain);
    }
    i=end;
  }
  delete g.userData.inserts;
  delete g.userData.sacks;
  g.setAttribute('uv',uv);
}

// One shared, mipmapped linear map, including while its image is in flight.
let sharedMap;
export function furnitureMap() {
  if(sharedMap) return sharedMap;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#b9b9b9';ctx.fillRect(0,0,1,1);
  const map=new THREE.Texture(canvas);
  map.needsUpdate=true;
  new THREE.ImageLoader().load(assetUrl('textures/detail/furniture-v7.webp'),image=>{
    swapPicture(map,image);
  });
  sharedMap=map;
  return map;
}

export function finishFurniture(models) {
  const map=furnitureMap();
  const materials=new Map();
  // Glazed ceramic. Pack each instance's palette offset into the existing
  // colour stream so the view batcher can reorder fallen and upright posts.
  const post=models.paletto0;
  for (const g of new Set(post.streetLevels)) unwrap('paletto0',g,PAINT);
  const glaze=new THREE.MeshStandardMaterial({vertexColors:true,map,roughness:.36});
  glaze.customProgramCacheKey=()=> 'foro-ceramic-v1';
  glaze.onBeforeCompile=sh=>{
    sh.uniforms.pedina={value:post.palette};
    sh.vertexShader='uniform vec3 pedina[44];\n'+sh.vertexShader.replace('#include <color_vertex>', `
      float base = 0.0;
      #ifdef USE_INSTANCING_COLOR
        base = instanceColor.r;
      #endif
      vColor = vec4(pedina[int(base + floor(color.g/color.r + .5))] * color.r, 1.);
    `);
  };
  for(let i=0;i<11;i++) models['paletto'+i].finish=glaze;

  for(const [finish,list] of finishes) for(const name of list.split(' ')){
    const m=models[name];
    const side=m.mat==='dbl'?THREE.DoubleSide:THREE.FrontSide;
    const key=finish*4+side;
    if(!materials.has(key)) materials.set(key,new THREE.MeshStandardMaterial({
      vertexColors:true,map,side,roughness:[.73,.59,.94,.96,0,0,.68,.88][finish],
      metalness:finish===PAINT ? .09 : 0
    }));
    m.finish=materials.get(key);
    for(const geo of new Set(m.streetLevels || [m.geo,m.lo,m.lo2])) if(geo) unwrap(name,geo,finish);
  }
}

// The markets draw intact tables and split them into separate wrecks.
// Keep the same face UVs on both, using the existing linear furniture atlas.
export const marketTiles = { HEM:32, WOOD, PAINT, CRATE, CANVAS, LEAF, FRUIT, BASKET, STONE,
  SILVER:16, RED:17, SWORDFISH:18, CUTS:19, SALAMI:20, CHEESE:21, RIND:22, BOARD:23 };
export function marketUV(out,tile,s,t) {
  if(tile>=32) out.push((151+29*(tile-32)-20*t)/1024,1-(272+224*s)/HEIGHT);
  else if(tile>=16) out.push(((tile-16)*128+8+112*s)/1024,1-(648+48*t)/HEIGHT);
  else if(tile>=LEAF) out.push(((tile-LEAF)*128+8+112*s)/1024,1-(520+112*t)/HEIGHT);
  else out.push(((tile%4)*256+16+224*s)/1024,1-((tile>>2)*256+16+224*t)/HEIGHT);
}

// Loose litter in the civic job uses the same inserts as the static heaps.
export const refuseTiles = { PLASTIC, PAPER };
export function refuseUV(uv, vertex, tile, s, t) {
  uv.setXY(vertex, ((tile - 24) * 128 + 8 + 112 * s) / 1024, 1 - (712 + 48 * t) / HEIGHT);
}

export const sackTile = (burnt,pale) => burnt ? CHAR : pale ? CARRIER : PLASTIC;

// Only immutable, atlas-backed models, after their exact vertex weld. Keep
// positions full precision. The atlas gain exceeds 1 on bright surfaces,
// so normalised colour bytes would clip highlights and glaze palette IDs.
export function compactFurniture(model, geo) {
  if (!sharedMap || model.finish?.map !== sharedMap) return;
  const { normal, uv, color } = geo.attributes;
  if (!normal || !uv || !color || normal.normalized) return;
  const n = new THREE.Int8BufferAttribute(normal.array.length, 3, true);
  const t = new THREE.Uint16BufferAttribute(uv.array.length, 2, true);
  for (let i = 0; i < n.array.length; i++) n.array[i] = Math.round(127 * normal.array[i]);
  for (let i = 0; i < t.array.length; i++) t.array[i] = Math.round(65535 * uv.array[i]);
  geo.setAttribute('normal', n);
  geo.setAttribute('uv', t);
  if (!model.palette) {
    const c = new THREE.Float16BufferAttribute(color.array.length, 3);
    for (let i = 0; i < c.array.length; i++) c.array[i] = THREE.DataUtils.toHalfFloat(color.array[i]);
    geo.setAttribute('color', c);
  }
}

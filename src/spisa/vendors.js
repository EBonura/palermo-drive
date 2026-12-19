import { parkedVendor } from './parked-vendor.js';
import { foodFronts } from './food-fronts.js';
import * as THREE from 'three';
import { proj } from '../core/core.js';
import { drawIcon } from '../ui/map-icons.js';
import { SHOPS, salePoints, nearbyShop, mobileSeller, shopOpen } from './shops.js';

// One baked mesh for the siminzaru or the market wine cart. Reuse the
// geometry across locations. No live lamps or shadow maps.
function buildCart(wine) {
  const positions=[], colors=[], cube=new THREE.BoxGeometry(1,1,1);
  const verts=cube.attributes.position, ix=cube.index.array, tint=new THREE.Color();
  function box(x,y,z,w,h,d,color) {
    tint.set(color);
    for(const i of ix) {
      positions.push(x+w*verts.getX(i),y+h*verts.getY(i),z+d*verts.getZ(i));
      const light=verts.getY(i)>0 ? 1 : .71;
      colors.push(tint.r*light,tint.g*light,tint.b*light);
    }
  }
  const wood=0x83432b, cream=0xffefc7, stripe=wine?0x9f233d:0x176f6e;
  box(0,.61,0,1.92,.75,.83,wood);
  box(0,.62,0,1.95,.53,.86,stripe);
  box(0,.95,0,2.12,.12,1.01,cream);
  for(const s of [1,-1]) {
    box(s*.84,.5,0,.11,1,.11,wood);
    box(s*.83,1.57,-.35,.065,1.67,.065,wood);
    box(s*.92,.26,.39,.29,.46,.14,0x251b25);
    box(s*.92,.26,.47,.12,.12,.06,cream);
  }
  for(let i=-4;i<=4;i++) box(.25*i,2.26,0,.25,.18,1.3,i%2?cream:stripe);
  for(let i=0;i<3;i++) {
    const x=.61*(i-1);
    box(x,1.08,0,.59,.15,.66,0xcc8441);
    for(let j=-1;j<=1;j++) {
      const bx=x+j*.15;
      if(i===0 && wine) {
        box(bx,1.32,0,.12,.35,.12,0x213f30);
        box(bx,1.54,0,.055,.11,.055,0x254a40);
        box(bx,1.3,0,.124,.13,.124,cream);
      } else {
        box(bx,1.18+.03*(j+1),-.04,.145,.13,.48,[0xf1b65e,0x693f29,0xd6bd80][i]);
      }
    }
  }
  cube.dispose();
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}

export function createVendors({scene,groundY,grillSites,walls2d,raisedMask,CURB,traffic,car}) {
  if (!SHOPS.length) SHOPS.push(...salePoints(proj,grillSites));
  const floor=(x,z)=>groundY(x,z)+(raisedMask(x,z)?CURB:0);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=96;
  drawIcon(canvas.getContext('2d'),'spisa',48,48,40);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const badge=new THREE.SpriteMaterial({map,toneMapped:false,depthWrite:false});
  const material=new THREE.MeshLambertMaterial({vertexColors:true});
  const frontFor=foodFronts();
  const shapes=new Map(), visible=new Map();
  const nearby=[]; // Open shops for the two driving maps, refreshed with the signs.
  // Fixed counters occupy the prefix. Reuse the moving markers and refresh
  // them even when the player is parked. Never ask a driver to stop here.
  const moving=[];
  let fixed=0, lastTraffic=-Infinity;
  let px=Infinity,pz=Infinity,dark,last=0;

  // Check doors after each short move, also while stationary when a
  // height tile loads. Keep only local signs in the scene graph.
  function update(x,z,night,hour) {
    const now=performance.now();
    if(night!==dark || now-last>=500 || (x-px)**2+(z-pz)**2>=9) {
      updateSigns(x,z,night,now,hour);
      fixed=nearby.length;
    } else if(now-lastTraffic<100) return;
    lastTraffic=now;
    nearby.length=fixed;
    let count=0;
    for(const v of traffic.vehicles) {
      if(!mobileSeller(v)) continue;
      const d=(v.x-x)**2+(v.z-z)**2;
      if(d>100**2 || (d<49 && level && !level(v))) continue;
      const m=moving[count++] ??= {mobile:true};
      m.x=v.x; m.z=v.z; m.vehicle=v;
      nearby.push(m);
    }
  }
  function updateSigns(x,z,night,now,hour) {
    px=x;pz=z;dark=night;last=now;
    nearby.length=0;
    for(const v of SHOPS) {
      const d=(v.x-x)**2+(v.z-z)**2;
      let entry=visible.get(v);
      const closed=!shopOpen(v,night,hour);
      if(!closed && d<=100**2) nearby.push(v);
      if(closed || d>(v.cart || v.front || v.van ? 180**2 : 42**2)) {
        if(entry) {
          entry.van?.release();
          scene.remove(entry.group);
          visible.delete(v);
        }
        continue;
      }
      if(!entry) {
        const group=new THREE.Group();
        entry={group};
        group.name='spisa:'+v.id;
        const sign=new THREE.Sprite(badge);
        if(v.badgeOffset) sign.position.set(...v.badgeOffset);
        else sign.position.y=v.cart?2.94:2.65;
        sign.scale.setScalar(v.front ? .78 :1.15);
        group.add(sign);
        if(v.front) group.add(frontFor(v.front,v.x,v.z));
        if(v.van) {
          entry.van=parkedVendor(v,traffic,walls2d,floor);
          group.add(entry.van.body);
        }
        if(v.cart) {
          const wine=v.items.includes('vinu');
          if(!shapes.has(wine)) shapes.set(wine,buildCart(wine));
          const cart=new THREE.Mesh(shapes.get(wine),material);
          cart.rotation.y=v.angle;
          group.add(cart);
        }
        scene.add(group);visible.set(v,entry);
      }
      const {group,van}=entry;
      group.position.set(v.x,groundY(v.x,v.z),v.z);
      van?.fit(group.position.y);
      group.children[0].visible=d<42**2;
    }
  }
  // Called only while the player is at rest. Leave time to tap Accatta,
  // using the traffic driver's own deceleration. Let it go once served,
  // even if the player stays parked there.
  const stopped=new WeakMap();
  function stopApe(v) {
    const t=performance.now();
    if ((stopped.get(v) ?? 0)>t) return;
    v.stopT=Math.max(v.stopT || 0,5);
    stopped.set(v,t+25000);
  }
  const level=car && traffic.vehicleY ? v=>Math.abs(traffic.vehicleY(v)-groundY(car.x,car.z)-(car.deck||0))<2.5 : null;
  return {all:SHOPS,nearby,update,near:(x,z,night,preview=false,hour)=>nearbyShop(SHOPS,traffic.vehicles,x,z,night,preview?null:stopApe,level,hour)};
}

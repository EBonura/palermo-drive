// Street-level silhouettes, Mapillary 2892951950952549 (Rotoli),
// 206728914336452 and 295918745423914 (Messina Marine). Dimensions and
// cadence estimated from the photographs. No extra lights or shadow maps.
import { begin, endSteps, pauseModel, initShared, groundY, frame, box, cyl, cypress, palm } from './lmc-kit.js';
import { streamed } from './parts.js';
import { TREE_CLEAR } from '../props/tree-clear.js';

// Anchor to a measured kerb segment, on the footway 0.52 m behind
// the kerb. Local +Z points over the road.
function* standards([ax,az,bx,bz],distances) {
  const len=Math.hypot(bx-ax,bz-az), tx=(bx-ax)/len, tz=(bz-az)/len;
  for (const d of distances) {
    yield* pauseModel();
    const x=ax+tx*d-tz*.52, z=az+tz*d+tx*.52;
    const M=frame(x,groundY(x,z)-.08,z,tz,-tx), steel='#565957';
    cyl('flat',.096,.14,7.5,6,{M,c:steel,open:true});
    cyl('flat',.16,.2,.68,6,{M,c:'#363938'});
    // Four progressively shallower tangents leading into the lamp.
    let h=7.48, reach=0;
    for (const [angle,length] of [[.31,.64],[.83,.62],[1.16,.86],[1.35,1.68]]) {
      cyl('flat',.069,.075,length+.03,5,{M,p:[0,h,reach],rx:angle,c:steel,open:true});
      h+=Math.cos(angle)*length; reach+=Math.sin(angle)*length;
    }
    box('flat',.45,.19,.99,{M,p:[0,h-.14,reach+.21],c:'#474c4d'});
    box('flat',.33,.065,.72,{M,p:[0,h-.195,reach+.22],c:'#e7e6ce'});
    if (d===distances[0]) {
      box('flat',.91,1.02,.08,{M,p:[0,3.21,.13],c:'#425360'});
      box('flat',.8,.57,.02,{M,p:[0,3.27,.178],c:'#e6dfbe'});
      box('flat',.8,.24,.02,{M,p:[0,3.9,.178],c:'#a7633d'});
    }
  }
}

// Match the 2 m municipal fence polyline. Keep its collision and extend
// its top with a pale rendered face, darker foot and overhanging coping.
function* rotoli(){
  initShared(); begin();
  for (const [ax,az,bx,bz,count] of [[735.4,-5311.7,770.6,-5214.3,24],[770.6,-5214.3,813.4,-5098.2,29]]) {
    const dx=(bx-ax)/count,dz=(bz-az)/count,w=Math.hypot(dx,dz),nx=dz/w,nz=-dx/w;
    for (let i=0;i<count;i++) {
      if (!(i%6)) yield* pauseModel();
      const x=ax+i*dx,z=az+i*dz,y=groundY(x,z),y2=groundY(x+dx,z+dz);
      const M=frame(x+dx*.5,Math.max(y,y2),z+dz*.5,nx,nz);
      const base=-.35-Math.abs(y2-y);
      box('plaster',w+.025,3.22-base,.57,{M,p:[0,base,0],c:'#e7d6b8'});
      box('stone',w+.02,.68-base,.69,{M,p:[0,base,0],c:'#b8ad99'});
      box('stone',w+.03,.31,.78,{M,p:[0,3.15,0],c:'#857868'});
      box('flat',w+.04,.1,.86,{M,p:[0,3.46,0],c:'#b3a384'});
      box('flat',.17,2.5,.09,{M,p:[-w*.5,.67,.31],c:'#9d9078'});
      if (i%5===2) cypress(x-nx*4.6,groundY(x-nx*4.6,z-nz*4.6),z-nz*4.6,10+i%4,2.1,i);
    }
  }
  yield* standards([743,-5287.6,796,-5146],[41,69,97,125]);
  return yield* endSteps('Vergine Maria · Rotoli');
}

// Keep crowns out of the sight line to the wall, and the short street
// sections where the photographs show low palms or a clear pavement.
function clearRow(x,z,dx,dz,count,r) {
  for(let i=0;i<count;i++) TREE_CLEAR.push([x+i*dx,z+i*dz,r]);
}
clearRow(747,-5278,2.7,7.25,20,5.1);
clearRow(4701,1986.3,-7.5,-.88,17,5);
clearRow(4699,1996,-7.5,-.88,16,5);
clearRow(2719,1330,-7,-3.7,11,5);
clearRow(2722,1317,-7,-3.7,7,5);

function* romagnolo(){
  initShared(); begin();
  yield* standards([2721,1318.3,2648.5,1280.5],[14,43,73]);
  yield* standards([2648.5,1280.5,2575,1240],[20,50]);
  for(const [x,z,h] of [[2714,1311,4.1],[2704,1305.6,3.25],[2684,1294.5,4.55]]) {
    palm(x,groundY(x,z),z,h);
  }
  return yield* endSteps('Messina Marine · Romagnolo');
}
function* bandita(){
  initShared(); begin();
  yield* standards([4701.3,1986.6,4580,1972],[17,43,70,97]);
  return yield* endSteps('Messina Marine · Bandita');
}

export const COAST_STREETS = [
  {name:'Vergine Maria · Rotoli',x:774,z:-5205,radius:122,skipIds:[],...streamed(rotoli)},
  {name:'Messina Marine · Romagnolo',x:2660,z:1285,radius:92,skipIds:[],...streamed(romagnolo)},
  {name:'Messina Marine · Bandita',x:4648,z:1980,radius:82,skipIds:[],...streamed(bandita)},
];

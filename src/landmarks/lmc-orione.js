// Madonna della Provvidenza, Via Don Orione. Reference for the north and east faces:
// https://www.casaperferiedonorionepalermo.it/images/donorione/centro-don-orione-palermo.jpg
// OSM w353224677 is the nave, w278804170 the east aisle (its high part is the
// crossing, not another apartment building). Retain the west annex and baked walls.
// Heights follow the stepped silhouette in the photo. West and rear are inferred.
import { begin, end, initShared, groundY, frame, bx, gable, mul, tr } from './lmc-kit.js';

const name = 'Madonna della Provvidenza (Don Orione)';
const nave = [14.1,-3075.3,23.5,-3019.5,34.9,-3021.4,25.6,-3077.1];
const aisle = [31.1,-3074.1,37.2,-3037.5,32.4,-3036.6,26.2,-3073.3];

function build() {
  initShared();
  const y = groundY(19.85,-3076.2);
  begin(y);
  const M = frame(19.85,y,-3076.2,-0.166,-0.986);
  const concrete = '#d6d4c9', shade = '#24212a', brick = '#ffbf91';
  const slab = (a,b,bottom,top,near,far,c=concrete) =>
    bx('flat',M,a,b,bottom,top,-far,-near,{c});
  const wall = (a,b,bottom,top,near,far) =>
    bx('red',M,a,b,bottom,top,-far,-near,{c:brick,uv:'world'});
  const ridge = (x,near,far,width,h,rise) =>
    gable('flat','red',mul(M,tr(x,0,-(near+far)/2)),width,far-near,h,rise,
          {c:'#a6afba',wc:brick,ov:.13,th:.22});

  // The folded concrete roof has narrow, deep shadow slots below the eaves.
  wall(-5.8,5.8,-1.6,13.7,0,56.6);
  ridge(0,0,56.6,11.6,13.7,1.82);
  for (const s of [-1,1]) {
    const x=s*5.8;
    slab(x-.08,x+.08,12.94,13.64,.06,56.53,shade);
    slab(x-.12,x+.12,8.35,8.65,.06,56.53);
    for(let i=0;i<=14;i++) {
      const z=i*56.6/14;
      slab(x-.19,x+.19,0,14,z-.13,z+.13);
    }
  }

  // Raised transverse lantern with vertical fins on Via Don Orione.
  wall(-8.42,6.3,6,21,25.1,37.6);
  slab(-8.48,-8.41,6.05,21,25.12,37.58,'#504d49');
  for(let i=0;i<=6;i++){
    const z=25.1+i*12.5/6;
    slab(-9,-8.4,6,21.1,z-.14,z+.14);
  }
  for(const z of [25.1,37.6]){
    for(const x of [-8.25,6.17]) slab(x-.22,x+.22,13.6,21,z-.15,z+.15);
  }
  ridge(-1.06,25.1,37.6,14.72,21,2.18);

  // The street-side aisle, continuous window strip and concrete mullions.
  wall(-10.78,-5.76,-1.6,5.72,3.85,41.1);
  slab(-10.91,-5.7,5.72,6,3.76,41.19);
  slab(-10.82,-10.76,.6,2.1,4.04,40.9,'#193638');
  for(let i=0;i<=9;i++){
    const z=3.88+i*37.18/9;
    slab(-10.91,-10.7,0,2.24,z-.095,z+.095);
  }
  slab(-10.89,-10.72,2.1,2.32,3.88,41.06);
  slab(-9.28,-7.44,0,3.65,3.72,3.9);
  slab(-9.1,-7.62,.18,3.46,3.66,3.73,'#593832');

  // Three tall slit windows in the frontispiece, paired noticeboards,
  // recessed timber doors, shelter and the flight down to the pavement.
  slab(-2.05,2.05,0,15.08,-.15,.04);
  for(const x of [-1.16,0,1.16]) slab(x-.34,x+.34,5.62,14.73,-.21,-.14,shade);
  for(const s of [-1,1]){
    const x=s*3.93;
    slab(x-.95,x+.95,1.52,2.74,-.12,.02,shade);
    slab(x-.86,x+.86,1.6,2.66,-.15,-.12,'#497777');
    slab(x-.56,x-.09,1.73,2.51,-.17,-.15,'#e4dec8');
    slab(s*1.78-.12,s*1.78+.12,.5,4.04,-1.74,-1.51);
  }
  slab(-1.68,1.68,.44,3.68,-.25,-.14,shade);
  for(const x of [-.73,.73]) slab(x-.68,x+.68,.55,3.46,-.28,-.25,'#563629');
  ridge(0,-2.03,-.14,4.14,3.94,.58);
  slab(-2.11,2.11,3.76,3.96,-2.06,-.13);
  for(let i=0;i<4;i++) slab(-5.79,5.79,-.75,.58-.16*i,-2.17-i*.32,-1.86-i*.32);
  slab(-5.79,5.79,-.75,.58,-1.86,0);
  const model=end(name);
  model.userData.solids=[[nave,null,y+13.7],[aisle,null,y+5.72]];
  return model;
}

export const ORIONE = [{name,x:25,z:-3048,radius:38,skipIds:['w353224677','w278804170'],build}];

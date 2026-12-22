import assert from 'node:assert/strict';
import { friendId, friends, circle, besidePath, lookIn, repace, chatPause, ownsUmbrella, staysIn, umbrellaOpen, gesture } from './street-company.js';
import { streetId, passengerId, walkPath, sampleWalk, roll } from './street-walks.js';
import { VARIANTS } from '../../assets/peds/sprites.js';
import { looks } from './crowd3d-looks.js';

// A friend's identity never meets another walker's, a bather's or a passenger's.
const seen=new Set(), edge=5000;
for(const x of [-edge,-1,0,1,edge]) for(const z of [-edge,-333,0,41,edge]) {
  const id=streetId(x,z), beach=(streetId(x>>2,z>>2)^0x80000000)>>>0;
  for(const n of [id,beach,friendId(id,1),friendId(id,2)]) { assert(!seen.has(n) || n===beach); seen.add(n); }
}
for(let x=-edge;x<=edge;x+=7) for(const k of [1,2]) {
  const f=friendId(streetId(x,x>>1),k), gx=(f>>>16)-32768;
  assert(Math.abs(gx)>edge && f>>>28!==0xc);
}
assert.equal(passengerId(1,2,3,0)>>>28&0xc,0xc);

// Everyone in a circle exists, and the numbers stay as planned.
const cast=new Set(VARIANTS.map(v=>v.id));
for(const v of cast) for(const f of circle(v)||[]) assert(cast.has(f),v+' with '+f);
let day=0,night=0; const n=20000;
for(let i=0;i<n;i++) { day+=friends(streetId(i,3),'signora',false)>0; night+=friends(streetId(i,3),'signora',true)>0; }
assert(Math.abs(day/n-.24)<.02 && Math.abs(night/n-.42)<.02);
assert.equal(friends(1,'vendor',true),0);

// Friends keep their distance for the whole walk, on the pavement, on any phone.
const mask=(x,z)=>z>0&&z<4&&x>0&&x<60?1:0, a={}, b={}; let walks=0;
for(let i=0;i<20;i++) for(let j=0;j<2;j++) {
  const id=streetId(i,j), path=walkPath(id,(i+.5)*2.5,(j+.5)*2,mask,62.5,1.1,4);
  if(path.travel<.9) continue;
  const one=besidePath(path,1,mask,62.5); if(!one) continue;
  path.side=one.side; path.party=2; repace(path,id,chatPause(id));
  const again=besidePath(path,1,mask,62.5), three=besidePath(path,2,mask,62.5);
  assert.deepEqual([one.x,one.z],[again.x,again.z]);
  for(let t=0;t<path.period;t+=.5) {
    sampleWalk(path,t,a);
    for(const [friend,d] of [[again,.84],[three,Math.hypot(.42,.78)]]) if(friend) {
      sampleWalk(friend,t,b); assert(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-d)<1e-6 && mask(b.x,b.z)); walks++;
    }
  }
  // Stopped, two friends face each other.
  const h=lookIn(path), g=lookIn(again);
  assert(Math.abs(Math.cos(h-g)+1)<1e-6);
  assert(Math.sin(h)*(again.x-path.x)+Math.cos(h)*(again.z-path.z)>.8);
}
assert(walks>500);

// Rain: umbrellas go up one after the other, and all are up in a downpour.
let own=0; for(let i=0;i<4000;i++) { const id=streetId(i,9); own+=ownsUmbrella(id,'signora'); assert.equal(umbrellaOpen(id,0),0); assert.equal(umbrellaOpen(id,1),1); assert(!staysIn(id,'signora',0)); if(ownsUmbrella(id,'signora')) assert(!staysIn(id,'signora',1)); }
assert(Math.abs(own/4000-.74)<.03); assert(!ownsUmbrella(1,'kid'));

// One talks, the others listen.
for(let t=0;t<400;t+=1.7) { const who=[0,1,2].map(seat=>gesture(seat+5,t,{party:3,seat,base:77})); assert.equal(who.filter(g=>g==='talk').length,1); }
console.log('Friends, umbrellas and gestures: identities, spacing, shared clock passed');

// The baked poses have to fit the texture of an old phone.
const { STRIDE }=await import('./crowd3d-bake.js').catch(()=>({}));
if(STRIDE) assert(STRIDE*looks.length<=4096,'pose texture too tall');

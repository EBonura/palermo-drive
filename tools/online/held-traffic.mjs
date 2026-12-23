// How the shared traffic gets round a vehicle a player holds still (traffic.holdStreet), on two phones: who waits over 10 s, who gets by, and whether both see the same.
//   tools/release/withbrowser.sh node tools/online/held-traffic.mjs --root <dist> --relay ws://127.0.0.1:8799/r [--at 776,156] [--secs 90] [--stops 4] [--width 6] [--oneway]
// <dist> is a build with --test-relay. It needs a real relay (npx wrangler dev in relay-worker): the simulator does not pass the shared traffic on.
// "went round" are those seen behind the stopped one and then in front of it. "waited" lists where each stood compared with it (ahead, side, in metres; dir -1 comes the other way), then the same street is watched with it gone:
// a wait that is there too is the traffic light's.
import { start, player, sleep } from './lib.mjs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
if (!process.argv.includes('--relay')) { console.error('--relay ws://... is needed, see the top of this file'); process.exit(2); }
const [x, z] = arg('at', '776,156').split(',').map(Number), secs = +arg('secs', 90), STOPS = +arg('stops', 4), PICK = { width: +arg('width', 6), oneway: process.argv.includes('--oneway') };
const h = await start({ root: arg('root', 'dist') });
const q=(p,f,a)=>p.page.evaluate(f,a);
const med=a=>{a=[...a].sort((p,q)=>p-q);return a.length?[a.length>>1,a.length*.95|0,a.length-1].map(i=>+a[i].toFixed(2)):null};
const relay=await h.newRelay();
const mk=(n,dx)=>player(h,{name:n,x:x+dx,z,isolated:true,relay,size:[640,360],extra:`at=${x+dx},${z},0&weather=clear&time=13`});
const A=await mk('Anna',0),B=await mk('Bob',6);
for(const p of [A,B])p.page.on('pageerror',e=>console.log('ERR',p.name,(e.stack||'').slice(0,600)));
await sleep(12000);console.log('publishing',JSON.stringify(await Promise.all([A,B].map(p=>q(p,()=>[__p2p.relay?.(),game.traffic.peerLane.sources.map(s=>[!!s.self,!!s.frame])])))));console.log('sharing',await Promise.all([A,B].map(p=>q(p,()=>game.traffic.sharing()))));

// every vehicle of the street within 60 m of a point, on one phone
const near=(a)=>{const T=game.traffic,hv=T.streetVehicles.get(a.id),out={},sx=Math.sin(a.h),sz=Math.cos(a.h);for(const v of T.vehicles){if(v.dead||v===hv)continue;const dx=v.x-a.x,dz=v.z-a.z;if(dx*dx+dz*dz>3600)continue;const b=v.blocker;out[v.street?v.streetId:'own'+v.id]=[+v.x.toFixed(1),+v.z.toFixed(1),+(v.v||0).toFixed(1),+(dx*sx+dz*sz).toFixed(1),+(dx*sz-dz*sx).toFixed(1),+(Math.sin(v.h)*sx+Math.cos(v.h)*sz).toFixed(1),b===hv&&hv?'HELD':b?(typeof b==='string'?b:b.name||'?'):v.sigHold||v.hold?'light':v.hold2?String(v.why2||'hold2'):'',v.name]}return out};
async function watch(tag,a,secs){
 const S=[{},{}],gaps=[],t0=Date.now();let n=0,only=0,pairs=0;const passed=[new Set,new Set],gapB=[];
 while(Date.now()-t0<secs*1000){const t=(Date.now()-t0)/1000,[u,w]=await Promise.all([q(A,near,a),q(B,near,a)]);n++;
  for(const [k,m] of [[0,u],[1,w]])for(const id in m){const v=m[id],r=S[k][id]??={first:v[3],stand:0,worst:0,why:{},name:v[7],last:t,at:null};
   if(v[2]<.3){r.stand+=t-r.last;if(r.stand>r.worst){r.worst=r.stand;r.at=v}r.why[v[6]||'-']=(r.why[v[6]||'-']||0)+1}else r.stand=0;r.last=t;
   if(v[5]>.7&&Math.abs(v[4])<8){if(r.first<-5&&v[3]>5)passed[k].add(id)}}
  for(const id in u){if(id.startsWith('own'))continue;if(w[id]){pairs++;gaps.push(Math.hypot(u[id][0]-w[id][0],u[id][1]-w[id][1]))}else only++}
  for(const id in w)if(!id.startsWith('own')&&!u[id])only++;
  await sleep(700)}
 const long=k=>Object.entries(S[k]).filter(([,r])=>r.worst>10).map(([id,r])=>`${r.name} ${id} ${r.worst.toFixed(0)}s ahead ${r.at[3]} side ${r.at[4]} dir ${r.at[5]} ${JSON.stringify(r.why)}`);
 console.log(' ',tag,'samples',n,'cars A/B',Object.keys(S[0]).length+'/'+Object.keys(S[1]).length,'went round A/B',passed[0].size+'/'+passed[1].size,'gap med/p95/max',med(gaps),'>3m',gaps.filter(g=>g>3).length+'/'+gaps.length,'on one phone only',only+'/'+(pairs+only));
 console.log('    waited >10 s A',long(0),'\n    waited >10 s B',long(1));
}
for(let k=0;k<STOPS;k++){
 const got=await q(A,async o=>{for(let i=0;i<120;i++){await new Promise(r=>setTimeout(r,500));for(const v of game.traffic.streetVehicles.values()){const e=v.route?.[0],d=Math.hypot(v.x-game.car.x,v.z-game.car.z);if(!e||v.ty.scooter||(v.ty.mass||1)>2.5||v.ty.W<1.3||e.ped||e.fr||e.br||e.rank<2||e.w<o.width||o.oneway&&!e.ow||v.t<17||e.len-v.t<24||d<80||d>130||!game.traffic.holdStreet(v.streetId,180000))continue;return {id:v.streetId,x:v.x,z:v.z,h:v.h,name:v.name,w:e.w,ow:!!e.ow}}}return null},PICK);
 if(!got){console.log(k,'no car to stop here');await sleep(10000);continue}
 console.log(k,'stopped',JSON.stringify(got));await sleep(1500);
 await watch('stopped',got,secs);
 console.log('    still',JSON.stringify(await Promise.all([A,B].map(p=>q(p,id=>{const v=game.traffic.streetVehicles.get(id);return v?!!v.held:null},got.id)))));
 await q(A,id=>game.traffic.releaseStreet(id),got.id);await sleep(8000);await watch('after  ',{...got,id:0},secs*.6);
}
await h.close();process.exit(0);

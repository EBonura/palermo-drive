// Match incoming lanes to legal outgoing lanes before splitting the city into
// streaming tiles. Each tile stores only edge indices and its part of a trip.
// No city-sized runtime graph, extra download or per-player route search.
import fs from 'node:fs';
import path from 'node:path';
import { createGraph } from '../../src/traffic/traffic-graph.js';
import { signalSites, PLAN, STOP_BACK } from '../../src/traffic/signal-sites.js';
export function sharedTraffic(dir, roads, buses, log=console.log) {
  const g=createGraph(), { NIN,NOUT,EDGES }=g;
  const sites=[];
  g.setBaked(roads || []);
  for (const f of fs.readdirSync(dir).sort()) {
    if (!f.endsWith('.json')) continue;
    const key=f.slice(0,-5), [x,z]=key.split('_').map(Number);
    const data=JSON.parse(fs.readFileSync(path.join(dir,f)));
    if(data.roads&&data.props?.items)sites.push(...signalSites(data.roads,data.props.items));
    const t=g.addTile(key,data.roads || [],500*x,500*z);
    g.stepTile(t,Infinity);
    t.edges.forEach((e,i)=>e.order=i);
  }
  g.recomputeAlive();
  for(const site of sites){
    const n=g.nearestNode(site.x,site.z,1.2,false);
    if(n<0||g.NDEG[n]<2)continue;
    for(const e of NIN[n]){
      if(e.ped||e.rank===6)continue;
      let best=.93;
      for(const l of site.legs){
        const d=-(e.dx*l.ax+e.dz*l.az);
        if(!l.inb||d<=best)continue;
        best=d;
        const half=PLAN.G+PLAN.A+PLAN.R;
        const cycle=site.cross?PLAN.crossCycle:2*half;
        const phase=cycle*site.off-(site.cross?0:l.g*half);
        e.light=[Math.round((cycle+phase)*100),100*cycle,100*(site.cross?PLAN.crossGreen:PLAN.G)];
      }
    }
  }
  const next=new Map(), prev=new Set();
  for(let i=0;i<NIN.length;i++){
    const turns=[];
    for(const a of NIN[i]) if(a.alive) for(const b of NOUT[i]) {
      if(!b.alive || a.ped!==b.ped || a.fast!==b.fast) continue;
      const dot=a.dx*b.dx+a.dz*b.dz;
      if(dot<-.65)continue;
      turns.push({a,b,w:dot+(a.name&&a.name===b.name?1:0)-.2*Math.abs(a.rank-b.rank)});
    }
    turns.sort((a,b)=>b.w-a.w);
    for(const {a,b} of turns)if(!next.has(a)&&!prev.has(b)){next.set(a,b);prev.add(b);}
  }
  const out=new Map(), seen=new Set();
  let nr=0, km=0, closed=0;
  // Shortest connecting path. Respect one-way edges and avoid instant
  // reversals at either end (the tail of a dead-end lane has no return).
  function connect(a,b,allowed,max=380){
    const came=new Map([[a,null]]), queue=[a];
    for(let i=0;i<queue.length&&i<max;i++){
      const n=queue[i];
      for(const e of NOUT[n]){
        if(came.has(e.b)||!allowed(e))continue;
        came.set(e.b,e);
        if(e.b===b){
          const out=[];
          for(let at=e;at;at=came.get(at.a))out.push(at);
          return out.reverse();
        }
        queue.push(e.b);
      }
    }
    return null;
  }
  function plan(edges,row=-1,stops=[],special=0){
    const length=edges.reduce((sum,e)=>sum+e.len,0);
    if(length<(row<0?65:180))return;
    const loop=edges.at(-1).b===edges[0].a && row<0;
    const wide=edges.every(e=>e.w>=6.5&&!e.ped);
    const kind=special || (row>=0?4+row:edges[0].ped?1:edges[0].fast?2:wide?3:0);
    const durations=edges.map((e,i)=>{
      const b=edges[i+1] || (loop?edges[0]:e);
      const turn=e.dx*b.dx+e.dz*b.dz;
      const speed=special?2.6:Math.min(e.v*.88,row>=0?9:21,turn<.68||e.slowJ?6:25);
      return Math.max(1,Math.round(100*e.len/speed));
    });
    const period=durations.reduce((a,b)=>a+b,0);
    const den=edges.reduce((sum,e)=>sum+e.len*e.den,0)/length;
    const spacing=special ? length/(special===-1?2:1) : row>=0 ? 780 : edges[0].ped ? 140 : (edges[0].fast?28:62)/Math.max(.25,den);
    const slots=Math.max(1,Math.round(length/spacing));
    const gap=loop && length>=spacing ? period/slots : Math.ceil(period*spacing/length);
    return {edges,kind,row,stops,length,durations,loop,spacing,period,slots,gap};
  }

  const emit=(...args)=>write(plan(...args));
  function write(route){
    if(!route)return;
    const {edges,kind,row,stops,length,durations,loop,spacing,slots,gap}=route;
    const id=++nr;
    km+=length/1000;if(loop)closed+=length/1000;
    let start=0;
    const lights=[];
    const signal=edges.some(e=>e.light);

    for(let i=0;i<edges.length;i++){
      const e=edges[i], key=e.tile.key;
      let data=out.get(key);if(!data)out.set(key,data=[]);
      if(!i||edges[i-1].tile!==e.tile){
        data.push(-id,kind,Math.round(gap*10),!signal&&loop&&length>=spacing?slots:0,start);
      }
      // Reserve a 7 s dwell for mapped AMAT stops. Bus records use a third field.
      data.push(e.order,durations[i]);
      if(row>=0){
        let stop=0;
        for(let k=0;k<stops.length;k+=2){
          const x=stops[k]-g.NX[e.a],z=stops[k+1]-g.NZ[e.a],d=x*e.dx+z*e.dz;
          if(d>=0 && d<e.len && Math.abs(x*e.rx+z*e.rz)<13){stop=1+Math.floor(d/e.len*durations[i]);break;}
        }
        data.push(stop);
        if(stop)start+=700;
      }
      if(e.light){
        const d=Math.min(.95,(STOP_BACK+(row>=0?5:2))/e.len);
        lights.push(start+Math.round((1-d)*durations[i]),...e.light);
      }
      start+=durations[i];
      if(signal&&edges[i+1]?.tile!==e.tile&&lights.length)data.push(-100000000,lights.length,...lights);
    }
  }
  const routes=[];
  function walk(a){
    const edges=[];
    while(a&&!seen.has(a)){seen.add(a);edges.push(a);a=next.get(a);}
    if(!edges.length)return;
    const first=edges[0], last=edges.at(-1),primary=edges.length;
    if(first.a!==last.b){
      const back=connect(last.b,first.a,e=>e.alive&&e.ped===first.ped&&e.id!==last.rev&&e.id!==first.rev&&!e.svc&&(!e.fast||first.fast));
      if(back)edges.push(...back);
    }
    const route=plan(edges);
    if(route){route.primary=primary;routes.push(route);}
  }
  for(const e of EDGES)if(e.alive&&!prev.has(e))walk(e);
  for(const e of EDGES)if(e.alive&&!seen.has(e))walk(e);
  balanceReturns(routes);
  for(const route of routes)write(route);

  for(const [kind,stops] of [[-1,[[-478,124],[18,4],[-344,-483]]],[-2,[[340,89],[321,-245],[214,-285]]]]){
    const ns=stops.map(([x,z])=>{
      let best=-1,distance=100**2;
      g.eachEdgeNear(x,z,100,e=>{
        if(!e.alive||e.fast||!g.NIN[e.a].some(b=>b.alive&&!b.fast))return;
        const d=(g.NX[e.a]-x)**2+(g.NZ[e.a]-z)**2;
        if(d<distance){distance=d;best=e.a;}
      });
      return best;
    }), list=[];
    if(ns.includes(-1))continue;
    for(let j=0;j<3;j++){
      const hop=connect(ns[j],ns[(j+1)%3],e=>!e.fast,5000);
      if(!hop)break;
      list.push(...hop);
    }
    if(list.at(-1)?.b===ns[0])emit(list,-1,[],kind);
  }
  const rows=[];
  for(const bus of buses||[]){
    let row=rows.findIndex(r=>r.ref===bus.ref&&r.to===bus.to);
    if(row<0)row=rows.push(bus)-1;
    for(const piece of bus.pieces){
      let prior=-1, list=[];
      for(let j=0;j<piece.length;j+=2){
        const n=g.nearestNode(piece[j],piece[j+1],6,false);
        if(n===prior)continue;
        const edge=prior<0?null:NOUT[prior].find(e=>e.b===n);
        const gap=!edge&&prior>=0&&n>=0?connect(prior,n,e=>e.bus,22):null;
        if(edge)list.push(edge);
        else if(gap)list.push(...gap);
        else {emit(list,row,bus.stops);list=[];}
        prior=n;
      }
      emit(list,row,bus.stops);
    }
  }
  log('Shared lanes: '+nr+' paths, '+km.toFixed(0)+' km ('+closed.toFixed(0)+' km closed), '+seen.size+' directed edges.');
  return out;
}

// Return legs close a trip out of view. Several may follow the same
// one-way street. Counting each as another full lane fed nine streams
// into one lane by Krust. Reserve its through traffic first and share the
// remaining headway among the returning routes. Buses keep their timetable.
export function balanceReturns(routes){
  const use=new Map();
  for(const {edges,primary,gap} of routes){
    const rate=1000/Math.round(gap*10);
    for(let i=0;i<edges.length;i++){
      const e=edges[i];
      let lane=use.get(e);
      if(!lane)use.set(e,lane={through:0,back:0});
      if(i<primary)lane.through+=rate;
      else lane.back+=rate;
    }
  }
  for(const route of routes){
    const {edges,primary,length,spacing,period}=route;
    if(primary===edges.length || !route.loop || length<spacing)continue;
    let extra=0,share=1;
    for(let i=primary;i<edges.length;i++){
      const e=edges[i],lane=use.get(e);
      // Target one arrival every 2.6 s in town, 1.4 s on faster roads.
      share=Math.min(share,((e.fast ? .7 : .38)-lane.through)/lane.back);
      extra+=e.len;
    }
    if(share>=1)continue;
    // Keep the traffic earned by the unique stretch of this route, and
    // at least one departure. Quantise to whole laps for stable identities.
    // Long return trips also serve quiet side streets. A route with
    // frequent service should still pass at least once every 30 seconds.
    // Periods use hundredths of a second until they reach the tile.
    const minimum=Math.min(route.slots,Math.ceil(period/3000));
    const slots=Math.max(minimum,Math.round(Math.max(length-extra,length*share)/spacing));
    route.slots=slots;
    route.gap=period/slots;
  }
}

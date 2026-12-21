// A queue update travels 55 m. A player at the end of a short street
// can see a different lowest neighbour than the player at the other end.
// Include the far end in the election, but never accept its packets here.
const R=55;
const distance=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
const byHandle=(a,b)=>a.handle-b.handle;
export function queueOwner(car,others,handle){
  const self={x:0,z:0,handle:0}, group=[self], fringe=[], leaders=[], sizes=[];
  let owner=null, generation=0, probe=0;
  function covers(p){
    if(!p)return false;
    for(const q of group)if(distance(p,q)>R*R)return false;
    return true;
  }
  // Only needed on a spread-out street. Work on the connected component
  // of tracked poses, never the whole city. The relay caps the peer set.
  // Use the same handle order at both ends, independent of arrival order.
  function split(){
    group.sort(byHandle);
    const n=group.length;
    leaders.length=sizes.length=n;
    leaders.fill(-1);sizes.fill(0);
    let mine;
    for(let i=0;i<n;i++){
      if(group[i]===self)mine=i;
      if(leaders[i]>=0)continue;
      for(let j=i+1;j<n;j++){
        if(leaders[j]>=0 || distance(group[i],group[j])>R*R)continue;
        leaders[i]=leaders[j]=i;
        sizes[i]++;
      }
    }
    // A lone tail can reach a follower in a previous group. Promote that
    // follower so the tail never waits for a peer that does not transmit.
    // If its previous pair is now a singleton, fold it into the new group.
    for(let i=0;i<n;i++){
      if(leaders[i]>=0)continue;
      let bridge=-1;
      for(let j=0;j<n;j++){
        if(leaders[j]<0 || distance(group[i],group[j])>R*R)continue;
        if(leaders[j]===j){bridge=j;break;}
        if(bridge<0)bridge=j;
      }
      if(bridge<0)continue;
      const old=leaders[bridge];
      if(old!==bridge && --sizes[old]===0){leaders[old]=bridge;sizes[bridge]++;}
      leaders[bridge]=leaders[i]=bridge;
      sizes[bridge]++;
    }
    const winner=leaders[mine];
    if(winner<0)return null;
    for(let j=0;j<n;j++)if(j!==winner && leaders[j]===winner){probe=group[j].handle;break;}
    return group[winner];
  }
  function elect(t){
    const me=handle();
    if(!me || !others.size)return null;
    self.handle=me;self.x=car.x;self.z=car.z;
    group.length=1;group[0]=self;fringe.length=0;probe=0;
    let lowest=self;
    for(const p of others.values()){
      if(!p.shown || p.away || !p.handle || !(t-p.lastRx<=(p.parked?16000:6000)))continue;
      const d=distance(p,self);
      if(!(d<=R*R)){if(Number.isFinite(d))fringe.push(p);continue;}
      group.push(p);
      if(p.handle<lowest.handle)lowest=p;
    }
    if(group.length<2)return null;
    // Dense crowds take linear work when all are in range. Expand
    // through tracked neighbours only. No new network subscriptions.
    for(let i=1;i<group.length && fringe.length;i++){
      for(let j=fringe.length-1;j>=0;j--){
        const p=fringe[j];
        if(distance(p,group[i])>R*R)continue;
        group.push(p);
        if(p.handle<lowest.handle)lowest=p;
        fringe[j]=fringe[fringe.length-1];fringe.pop();
      }
    }
    let hub=covers(lowest)?lowest:null;
    if(!hub){
      for(const p of group){
        if(p===lowest || (hub && p.handle>=hub.handle) || distance(self,p)>R*R)continue;
        if(covers(p))hub=p;
      }
      if(!hub)return split();
    }
    probe=Infinity;
    for(const p of group)if(p!==hub && p.handle<probe)probe=p.handle;
    return hub;
  }
  function select(t){
    const next=elect(t);
    if(owner!==next){generation++;owner=next;}
    return owner?.handle||0;
  }
  function lease(p,t,active,now){
    if(others.get(p.handle)!==p || select(t)!==p.handle || owner!==p)return;
    const epoch=generation;
    return ()=>epoch===generation && active() && select(now())===p.handle &&
      owner===p && generation===epoch;
  }
  function reset(){
    owner=null;generation++;probe=0;group.length=1;group[0]=self;fringe.length=0;
  }
  return {select,lease,reset,get probe(){return probe;}};
}

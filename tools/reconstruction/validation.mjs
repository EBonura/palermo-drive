import assert from 'node:assert/strict';
export function camera({x,z,yaw,h=1.65,pitch=0,fov=90}) {
  const view=[x,z,yaw,h,pitch,fov];
  assert(view.every(Number.isFinite) && fov>0 && fov<180,'Invalid view');
  return view;
}
export function validatePair(ref,a,b){
  const expected=camera(ref);
  for(const shot of [a,b]){
    assert(shot.eye?.length===3 && shot.eye.every(Number.isFinite) && shot.triangles>0 && shot.calls>0,'Empty view '+ref.id);
    assert(Math.hypot(shot.eye[0]-ref.x,shot.eye[2]-ref.z)<.1,'Wrong street '+ref.id);
    if(shot.view)assert.deepEqual(shot.view,expected,'Camera changed '+ref.id);
  }
  assert.equal(!!a.view,!!b.view,'Retake both shots '+ref.id);
  assert(Math.abs(a.eye[1]-b.eye[1])<.1,'Different camera elevation '+ref.id);
}
export function compareDrives(before,after){
  assert.equal(before.href,after.href,'Different benchmark query');
  for(const k of ['canvas','page','dpr','touch','ratio','hz'])assert.deepEqual(before.dev[k],after.dev[k],'Different device setting '+k);
  assert.equal(before.drives.length,after.drives.length,'Missing drives');
  assert(before.drives.length>0);
  return before.drives.map((a,i)=>{
    const b=after.drives[i];
    assert(a.name===b.name && a.v===b.v && a.m===b.m,'Different drive '+a.name);
    for(const pos of ['from','to'])assert(Math.hypot(...a[pos].map((t,j)=>t-b[pos][j]))<=1,'Different '+pos+' on '+a.name);
    return [a.name,...[a,b].map(d=>{
      assert(d.s>0 && d.n>0 && [d.iv[1],d.over33,d.jsMean].every(Number.isFinite),'Incomplete drive '+d.name);
      return [+(d.n/d.s).toFixed(2),d.iv[1],d.over33,d.jsMean];
    })];
  });
}

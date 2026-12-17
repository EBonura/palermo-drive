import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {crispiMedian,medianFaces} from '../../src/roads/urban-cut.js';
import {roundaboutBoards} from '../../src/signage/roundabouts.js';
import {resolveSign} from '../../src/signage/catalog.js';

const tile = key => JSON.parse(readFileSync(new URL('../../world/tiles/'+key+'.json',import.meta.url)));

test('Via Crispi barrier halves meet below the deck and leave room on both roads',()=>{
  const records=tile('0_-2').structs.filter(r=>r.n==='Piazza Tredici Vittime');
  const [a,b]=records.map(crispiMedian);
  for(const key of ['x','z','y']) assert.equal(a[0][key],b[0][key]);
  for(const [index,line] of [a,b].entries()){
    for (const u of records[index].ud) for (const q of line) {
      for(let i=2;i<u.p.length;i+=2){
        const dx=u.p[i]-u.p[i-2], dz=u.p[i+1]-u.p[i-1];
        const x=q.x-u.p[i-2],z=q.z-u.p[i-1];
        const t=Math.min(1,Math.max(0,(dx*x+dz*z)/(dx*dx+dz*dz)));
        assert.ok(Math.hypot(x-t*dx,z-t*dz)>2.8);
      }
    }
    assert.ok(line.length>10);
    assert.ok(line.at(-1).height<line[0].height);
    for(let j=1;j<line.length;j++){
      const p=line[j-1],q=line[j];
      assert.ok(Math.abs(q.y-p.y)<1);
      assert.ok(Math.abs(Math.hypot(q.nx,q.nz)-1)<.001);
      assert.ok(Math.hypot(q.x-p.x,q.z-p.z)<9);
    }
    let faces=0;
    medianFaces(line,(a,b,c,d,nx,ny,nz,color)=>{
      assert.ok([...a,...b,...c,...d,nx,ny,nz,color].every(Number.isFinite));
      faces++;
    });
    assert.ok(faces>100 && faces<200);
  }
  assert.deepEqual(crispiMedian({id:'unrelated'}),[]);
});

test('Via del Vespro approach faces drivers and never plants a sign on a blocked site',()=>{
  const {roads}=tile('0_2');
  assert.deepEqual(roundaboutBoards(roads,()=>false,[]),[]);
  const boards=roundaboutBoards(roads,()=>true,[]);
  const first=boards.find(b=>Math.hypot(b.x-132,b.z-1257)<1);
  assert.equal(resolveSign(first).id,'mandatory.roundabout');
  assert.ok(Math.abs(first.dir)<5);
  assert.ok(boards.some(b=>resolveSign(b).id==='mandatory.keep-right'));
  assert.ok(!roundaboutBoards(roads,()=>true,[first]).some(b=>Math.hypot(b.x-first.x,b.z-first.z)<2));
});

test('one-way exits do not acquire a board facing the wrong direction',()=>{
  const ring={j:'roundabout',k:'tertiary',o:1,w:8,p:[0,0,0,10]};
  const exit={k:'tertiary',o:1,w:6,p:[0,0,15,0]};
  assert.deepEqual(roundaboutBoards([ring,exit],()=>true,[]),[]);
});

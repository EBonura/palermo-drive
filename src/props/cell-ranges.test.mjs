import test from 'node:test';
import assert from 'node:assert/strict';
import { dropCells } from './cell-ranges.js';

test('tile removal preserves every visible cell and in-progress fade in original order',()=>{
  const cells=[],extra=[],jobs=new Map();
  let seed=81,serial=0;
  const pick=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>8)%n;
  for(let frame=0;frame<2000;frame++){
    if(jobs.size<8 || (jobs.size<24 && pick(2))){
      const id=serial++,job={id,cellStart:cells.length,cellCount:pick(38)};
      jobs.set(id,job);
      for(let j=0;j<job.cellCount;j++){
        extra.push(cells.length);
        cells.push({id,fade:true});
      }
    }else{
      const job=[...jobs.values()][pick(jobs.size)];
      const expected=cells.filter(c=>c.id!==job.id);
      jobs.delete(job.id);
      dropCells(job,jobs,cells,extra);
      assert.deepEqual(cells,expected);
      assert.deepEqual(extra,cells.flatMap((c,i)=>c.fade?[i]:[]));
      for(const j of jobs.values())if(j.cellCount){
        assert.equal(cells[j.cellStart].id,j.id);
        assert.equal(cells[j.cellStart+j.cellCount-1].id,j.id);
      }
    }
    // Some tiles arrive and disappear in the same frame, before a render.
    if(pick(4)===0){
      extra.length=0;
      for(let i=0;i<cells.length;i++)if(cells[i].fade=pick(13)===0)extra.push(i);
    }
  }
});

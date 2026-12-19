import assert from 'node:assert/strict';
import { renderTrial, assignRenderTrial } from '../../src/services/render-trial.js';
const check = enabled => assert.deepEqual(renderTrial,{depth:enabled,uniforms:enabled});
check(false);
for (const d of ['phone','desktop']) for (const gpu of ['mali','adreno','apple','other']) {
  let n=0;
  for(let i=0;i<256;i++){
    const vid=i.toString(16).padStart(2,'0').padEnd(16,'0');
    assignRenderTrial({gpu,d,vid});
    check(i>=128 && d==='phone' && gpu==='mali');
    n+=Number(renderTrial.depth);
  }
  assert.equal(n,d==='phone' && gpu==='mali'?128:0);
}

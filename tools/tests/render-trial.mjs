import assert from 'node:assert/strict';
import { renderTrial, assignRenderTrial } from '../../src/services/render-trial.js';

const control = {depth:false, uniforms:false};
const phone = {gpu:'mali',d:'phone'};
assert.deepEqual(renderTrial,control);
const counts = [0,0,0];
for (let n=0; n<65536; n++) {
  const prefix = n.toString(16).padStart(4,'0');
  for (const suffix of ['000000000000','abcdef123456']) {
    assignRenderTrial({...phone, vid:prefix+suffix});
    assert.equal(renderTrial.depth,n%3===1);
    assert.equal(renderTrial.uniforms,n%3===2);
  }
  counts[renderTrial.depth ? 1 : renderTrial.uniforms ? 2 : 0]++;
}
assert.deepEqual(counts,[21846,21845,21845]);
for (const vid of ['0001000000000000','0002000000000000']) {
  for (const other of [{d:'desktop'},{gpu:'adreno'},{gpu:'apple'},{gpu:'other'},
    ...[undefined,null,1234567890123456,'','0001','000200000000000G','00010000000000000'].map(vid=>({vid}))]) {
    assignRenderTrial({...phone,vid});
    assignRenderTrial({...phone,vid,...other});
    assert.deepEqual(renderTrial,control);
  }
}
console.log('Mali phone assignment across all 65,536 prefixes, repeatability and exclusions passed');

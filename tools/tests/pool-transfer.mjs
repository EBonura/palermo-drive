// Rejection of a transfer must not strand the single worker or a queued job.
import assert from 'node:assert/strict';
globalThis.location = { search: '?workers=1' };
globalThis.OffscreenCanvas = class {};
let workers = 0;
globalThis.Worker = class {
  constructor() { workers++; }
  postMessage({id,payload}) {
    if (payload === 'bad') throw new DOMException('Transfer refused','DataCloneError');
    queueMicrotask(() => this.onmessage({data:{id,value:payload}}));
  }
};
const {run} = await import('../../src/workers/work-pool.js');
await assert.rejects(run('crowd','bad'),{ name:'DataCloneError' });
const first=run('crowd',1), queued=run('crowd','bad'), last=run('crowd',2);
await assert.rejects(queued,{ name:'DataCloneError' });
assert.deepEqual(await Promise.all([first,last]),[1,2]);
assert.equal(workers,1);

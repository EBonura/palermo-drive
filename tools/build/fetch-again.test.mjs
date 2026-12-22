import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchAgain } from './runtime/loader.js';
const answers = list => { const asked = []; return { asked, ask: async (url, o) => { asked.push(o?.cache); const a = list[Math.min(asked.length, list.length) - 1]; if (a === 'lost') throw new TypeError('network'); return { ok: a === 200, status: a }; } }; };
test('a file that fails once or twice still arrives, past the cache', async () => {
  const a = answers([404, 'lost', 200]);
  assert.equal((await fetchAgain(a.ask, 'x', { cache: 'force-cache' }, [0, 0, 0])).status, 200);
  assert.deepEqual(a.asked, ['force-cache', 'reload', 'reload']);
});
test('a file that is not there is given up, with the answer or the error it had', async () => {
  const a = answers([404]); assert.equal((await fetchAgain(a.ask, 'x', undefined, [0, 0])).status, 404); assert.equal(a.asked.length, 3);
  const b = answers(['lost']); await assert.rejects(fetchAgain(b.ask, 'x', undefined, [0]), /network/); assert.equal(b.asked.length, 2);
});

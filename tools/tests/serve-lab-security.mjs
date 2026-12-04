import assert from 'node:assert/strict';
import { createLabServer, resolveSafeLabPath } from '../baking/serve-lab.mjs';

// 1. Path traversal & forbidden path checks
const blockedPaths = [
  '/.git/config',
  '/.env',
  '/tools/baking/../.git/HEAD',
  '/%2e%2e/.git/config',
  '/backup/secret.txt',
  '/dist/index.html',
  '/src/main.js',
  '/tools/baking/bin/libktx/../../.env',
];
for (const p of blockedPaths) {
  assert.equal(resolveSafeLabPath(p), null, `Expected blocked path: ${p}`);
}

// 2. Allowed lab paths
assert.ok(resolveSafeLabPath('/tools/baking/lab.html'));
assert.ok(resolveSafeLabPath('/tools/baking/texture-generators.js'));
assert.ok(resolveSafeLabPath('/src/baking/pdg-format.js'));

// 3. Live HTTP server security, MIME, Content-Encoding, Vary, Content-Length checks
const server = createLabServer();
await new Promise(r => server.listen(0, '127.0.0.1', r));
const { port } = server.address();

try {
  const rGit = await fetch(`http://127.0.0.1:${port}/.git/config`);
  assert.equal(rGit.status, 403);

  const rMain = await fetch(`http://127.0.0.1:${port}/src/main.js`);
  assert.equal(rMain.status, 403);

  const rJs = await fetch(`http://127.0.0.1:${port}/tools/baking/texture-generators.js`);
  assert.equal(rJs.status, 200);
  assert.match(rJs.headers.get('content-type') || '', /text\/javascript/);
  assert.equal(rJs.headers.get('vary'), 'Accept-Encoding');
  assert.ok(Number(rJs.headers.get('content-length')) > 0);

  const rPdgBr = await fetch(`http://127.0.0.1:${port}/tools/baking/out/ficus.pdg`, {
    headers: { 'Accept-Encoding': 'br' },
  });
  assert.equal(rPdgBr.status, 200);
  assert.equal(rPdgBr.headers.get('vary'), 'Accept-Encoding');
  assert.ok(Number(rPdgBr.headers.get('content-length')) > 0);
} finally {
  server.close();
}

console.log('serve-lab-security.mjs: all security, MIME, Vary, and Content-Length checks passed');

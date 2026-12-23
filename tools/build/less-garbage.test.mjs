// node --test tools/build/less-garbage.test.mjs: three as patched by tools/build/less-garbage.mjs against three as it comes
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { oneShaderPass, boundsFromArrays } from './less-garbage.mjs';
const B = path.join(path.dirname(fileURLToPath(import.meta.url)), 'node_modules/three/build/'), core = fs.readFileSync(B + 'three.core.js', 'utf8'), gl = fs.readFileSync(B + 'three.module.js', 'utf8');
const load = src => import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
test('shader constants', async () => {
  const cut = s => { const a = s.indexOf('function replaceLightNums'), c = s.lastIndexOf('const shaderNums', a); return s.slice(c > 0 ? c : a, s.indexOf('// Resolve Includes', a)) + '\nexport const run = ( s, p ) => replaceClippingPlaneNums( replaceLightNums( s, p ), p );'; };
  const out = oneShaderPass(gl); assert.ok(out !== gl, "patched");
  const a = await load(cut(gl)), b = await load(cut(out)), p = {}; let n = 1;
  for (const k of new Set(cut(gl).match(/(?<=parameters\.)\w+/g))) p[k] = n++ * 3;
  const chunks = [...gl.matchAll(/^(?:const|var) \w+ = "((?:[^"\\]|\\.)*)";$/gm)].map(m => JSON.parse('"' + m[1] + '"')).join('\n') + '\nxNUM_SPOT_LIGHT_SHADOWS_WITH_MAPSx NUM_SPOT_LIGHT_SHADOWS NUM_SPOT_LIGHT_MAPS NUM_SPOT_LIGHT_COORDS NUM_CLIPPING_PLANES UNION_CLIPPING_PLANES NUM_SUN_LIGHTS NUM_LIGHT_PROBE_GRIDS';
  assert.ok(chunks.length > 100000); assert.equal(b.run(chunks, p), a.run(chunks, p));
});
test('boxes and spheres', async () => {
  const out = boundsFromArrays(core); assert.ok(out !== core, "patched");
  const A = await load(core), C = await load(out); let s = 7; const r = () => (s = Math.imul(s, 1664525) + 1013904223 | 0) / 2147483648;
  const kinds = [[Float32Array, 3, false], [Float32Array, 4, false], [Int16Array, 3, true], [Uint8Array, 4, true], [Int16Array, 3, false], [Float32Array, 2, false]];
  for (let k = 0; k < 600; k++) {
    const [T, size, norm] = kinds[k % kinds.length], a = T.from({ length: size * (k % 50) }, () => T === Float32Array ? (k % 7 ? r() * 500 : 0 * r()) : r() * 127);
    const [x, y] = [A, C].map(M => { const g = new M.BufferGeometry(), e = console.error; console.error = () => {}; g.setAttribute('position', new M.BufferAttribute(a, size, norm)); g.computeBoundingBox(); g.computeBoundingSphere(); console.error = e; return [...g.boundingBox.min, ...g.boundingBox.max, ...g.boundingSphere.center, g.boundingSphere.radius]; });
    x.forEach((v, i) => assert.ok(Object.is(v, y[i]), `${T.name} ${size}: ${x} | ${y}`));
  }
});

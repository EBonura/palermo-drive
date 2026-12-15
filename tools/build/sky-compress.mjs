// Run after tools/textures/cassaro.py, outside the release build.
// node tools/build/sky-compress.mjs [--write]
// Each RGBA component carries shader data. Even a one-step error can
// change a roof height. Compare decoded bytes before replacing a page.
import assert from 'node:assert/strict';
import { readFile, writeFile, rename, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { SKY_PAGES } from '../../src/render/sky-pages.js';

const dir = fileURLToPath(new URL('../../assets/textures/detail/sky/',import.meta.url));
const write = process.argv.includes('--write');
const names = (await readdir(dir)).filter(n=>n.endsWith('.webp')).sort();
const keys = names.map(name=>{
  const [,x,z]=name.match(/^(-?\d+)_(-?\d+)\.webp$/);
  return Number(x)*100+Number(z);
});
assert.equal(names.length,SKY_PAGES.size);
assert.deepEqual(new Set(keys),SKY_PAGES);
const decode = bytes => sharp(bytes).ensureAlpha().raw().toBuffer({resolveWithObject:true});
const verified = [];
let next = 0, before = 0, after = 0;
async function compress(){
  while(next < names.length) {
    const name = names[next++], source = await readFile(dir+name);
    const original = await decode(source);
    assert.equal(original.info.width,576);
    assert.equal(original.info.height,576);
    const packed = await sharp(source).webp({lossless:true,exact:true,effort:6}).toBuffer();
    const check = await decode(packed);
    assert.equal(check.info.width,original.info.width);
    assert.equal(check.info.height,original.info.height);
    assert.ok(original.data.equals(check.data),name+' changed channel data');
    before += source.length;
    after += Math.min(source.length,packed.length);
    if (packed.length < source.length) verified.push({name,source,packed});
  }
}
await Promise.all([compress(),compress(),compress()]);
if (write) for(const {name,source,packed} of verified) {
  const path = dir+name;
  assert.ok((await readFile(path)).equals(source),name+' changed during compression');
  const tmp = path+'.'+process.pid+'.tmp';
  await writeFile(tmp,packed,{flag:'wx'});
  await rename(tmp,path);
}
console.log({pages:names.length,smaller:verified.length,before,after,saved:before-after,write});

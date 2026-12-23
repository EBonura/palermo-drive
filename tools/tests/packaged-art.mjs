// node tools/tests/packaged-art.mjs BUILD
// Verify lossless sprite and surface maps, including RGB under transparent edges.
import assert from 'node:assert/strict';
import {readdirSync,statSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
const sharp=createRequire(new URL('../build/package.json',import.meta.url))('sharp');
const root=join(process.argv[2],'assets');
// The call card loads its pre-baked sheet by stable path with an
// atlas version query. It bypasses the hashed PNG conversion below.
const portraits = 'peds/lpc/portraits.webp';
assert.ok(readFileSync(join(root,portraits)).equals(readFileSync(join('assets',portraits))),
  'Packaged caller portraits differ from the source sheet');
const suffix=/\.[0-9a-f]{10}\.webp$/;
const maps=readdirSync(root,{recursive:true}).filter(path=>suffix.test(path));
const expected=['peds/lpc/atlas','peds/lpc/garage','textures/sprites/scrub',
  'textures/detail/palermo','textures/detail/cassaro-grain','textures/detail/cassaro-basole'];
const decode=path=>sharp(path).ensureAlpha().raw().toBuffer({resolveWithObject:true});
let original=0,encoded=0,channels=0;
// The driver's sheets are cut by tools/build/driver-pages.mjs. Every other hashed map must be in the list above, so a new one is compared too.
const ids=maps.map(path=>path.replaceAll('\\','/').replace(suffix,'')).filter(id=>!id.startsWith('peds/lpc/driver/'));
assert.deepEqual(ids.sort(),[...expected].sort());
for(const id of expected){
  const matches=maps.filter(path=>path.replaceAll('\\','/').replace(suffix,'')===id);
  assert.equal(matches.length,1,id);
  const png=join(root,id+'.png'),webp=join(root,matches[0]);
  const a=await decode(png),b=await decode(webp);
  assert.equal(a.info.width,b.info.width,id);
  assert.equal(a.info.height,b.info.height,id);
  assert.ok(a.data.equals(b.data),id+' changed RGBA');
  channels+=a.data.length;
  original+=statSync(png).size;
  encoded+=statSync(webp).size;
}
console.log({maps:expected.length,channels,original,encoded});

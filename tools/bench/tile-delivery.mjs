// node tools/bench/tile-delivery.mjs dist-stg
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {loadBlobs} from '../build/runtime/loader.js';
import {decode} from '../build/runtime/decode.js';

const world = process.argv[2] + '/world/';
let raw=0, packed=0;
const files = ['manifest.bin', ...readdirSync(world+'tiles').filter(f=>f.endsWith('.bin')).map(f=>'tiles/'+f)];
for (const name of files) {
  const bin=readFileSync(world+name), gz=readFileSync(world+name+'.gz');
  assert.deepEqual(gunzipSync(gz),bin);
  raw+=bin.length;
  packed+=gz.length;
}
const origin='https://example.invalid';
globalThis.document={baseURI:origin+'/'};
globalThis.location={origin};
const native=globalThis.DecompressionStream;
const name='tiles/-4_-7.bin', bin=readFileSync(world+name), gz=readFileSync(world+name+'.gz');
const expected=decode(bin);
for (const mode of ['gzip','http','missing','corrupt','unsupported','raw']) {
  globalThis.DecompressionStream=mode==='unsupported'?undefined:native;
  const calls=[];
  globalThis.window={fetch:async (url,opts)=>{
    assert.equal(opts.cache,'force-cache');
    calls.push(url);
    if (url.endsWith('.bin?pd=test')) return new Response(bin);
    assert.ok(url.endsWith('.bin.gz?pd=test'));
    if (mode==='http') return new Response(bin,{headers:{'Content-Encoding':'gzip'}});
    if (mode==='missing') return new Response(null,{status:404});
    return new Response(mode==='corrupt'?gz.subarray(0,15):gz);
  }};
  await loadBlobs('',[],{tiles:true,worldHash:'test',compressedTiles:mode!=='raw'});
  for (let i=0;i<2;i++) {
    const response=await window.fetch(origin+'/world/tiles/-4_-7.json');
    assert.deepEqual(await response.json(),expected);
  }
  assert.equal(calls.filter(u=>u.includes('.gz?')).length,
    ['raw','unsupported'].includes(mode)?0:['missing','corrupt'].includes(mode)?1:2);
}
console.log(files.length,'files matched',raw,'->',packed,'bytes. All six delivery modes passed.');

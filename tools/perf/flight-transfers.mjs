// Inspect one or more Foro Italico flights captured by gpucost.mjs drive
// --spots foroFlight --q 'sections&uploads&meshtrace' --secs 24 --json file.json
// Use only for attribution. meshtrace traverses the scene every frame.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const files = process.argv.slice(2);
assert.ok(files.length, 'Pass at least one drive JSON file');
let reference;
for (const path of files) {
  const {timing, drive} = JSON.parse(readFileSync(path)).foroFlight;
  const {transfers, buffers, streaming} = timing;
  assert.ok(buffers && transfers, 'capture with sections&uploads&meshtrace');
  assert.equal(timing.events.errors, 0);
  assert.equal(streaming.errors, 0);
  assert.equal(streaming.lowDetailFrames, 0);
  const tiles = streaming.detail?.map(row=>row[0]).sort();
  if (files.length > 1) {
    assert.ok(tiles?.length, 'Rerun with tile tracking to compare flights');
    reference ??= tiles;
    assert.deepEqual(tiles,reference, 'Different full-detail tile sets');
  }
  console.log('Entire route', {
    tiles, distance: drive.dist, pendingNear: streaming.pendingNear,
    over1MiB:transfers.filter(row=>row[1]>1048576).length,
    peakBytes:transfers.reduce((max,row)=>Math.max(max,row[1]),0),
    totalBytes:transfers.reduce((sum,row)=>sum+row[1],0)
  });
  const inView = ([,,,,,,,,x,z]) => Math.hypot(x-984,z+291) <= 55;
  const focus = transfers.filter(inView);
  assert.ok(focus.length && drive.dist > 800, 'flight did not reach Palazzo Butera');
  const uploads = focus.map(row=>row[1]).sort((a,b)=>b-a);
  const peak = transfers.find(row=>inView(row) && row[1]===uploads[0]);
  console.log(path, {
    samples:focus.length, peakPosition:peak.slice(8,10), peakBytes:uploads[0],
    totalBytes:uploads.reduce((a,b)=>a+b,0),
    over1MiB:uploads.filter(n=>n>1048576).length, lowDetail:streaming?.lowDetailFrames
  });
  // Only meshtrace records >= 32 KiB appear in this breakdown. Geometry
  // IDs are local to the page. Compare by layer count and transfer size.
  for (const [frame,count,id,,key] of buffers) {
    if (key!=='aLayer') continue;
    const sent = new Map();
    for (const [f,bytes,owner,,attr] of buffers) {
      if(owner===id && attr!=='index')sent.set(f,(sent.get(f)||0)+bytes);
    }
    console.log('layer bytes',count,'frames and tracked attribute bytes', [...sent]);
  }
}

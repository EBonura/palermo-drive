// node tools/bench/coarse-ground.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BufferAttribute, BufferGeometry } from '../build/node_modules/three/build/three.module.js';
import { WebGLAttributes } from '../build/node_modules/three/src/renderers/webgl/WebGLAttributes.js';
import { groundBlocks, indexGround } from '../../src/city/coarse-ground.js';

const F = JSON.parse(readFileSync('world/manifest.json')).far;
const key = (i,j) => (i+200)*1000+j+200;
const ox = Math.round(F.x0/F.s), oz = Math.round(F.z0/F.s);
for (const cells of [40, 80]) {
let checked = 0, oldBytes = 0, newBytes = 0;
for (let x0 = cells*Math.floor(ox/cells); x0 < ox+F.nx-1; x0 += cells) {
  for (let z0 = cells*Math.floor(oz/cells); z0 < oz+F.nz-1; z0 += cells) {
    const ci0 = Math.max(x0-ox,0), cj0 = Math.max(z0-oz,0);
    const vx = Math.min(x0+cells-ox,F.nx-1)-ci0+1, vz = Math.min(z0+cells-oz,F.nz-1)-cj0+1;
    const pos = new Float32Array(vx*vz*3), idx = new Uint16Array((vx-1)*(vz-1)*6);
    for (let j = 0; j < vz; j++) for (let i = 0; i < vx; i++) {
      pos.set([F.x0+(ci0+i)*F.s,Math.fround(F.h[(cj0+j)*F.nx+ci0+i])-0.6,F.z0+(cj0+j)*F.s],3*(j*vx+i));
    }
    const gpu = new Uint16Array(idx.length);
    const mesh = { userData: {}, geometry: new BufferGeometry().setIndex(new BufferAttribute(idx,1)) };
    const attributes = WebGLAttributes({
      createBuffer() { return {}; }, bindBuffer() {},
      bufferData(type,array) { gpu.set(array); newBytes += array.byteLength; },
      bufferSubData(type,offset,array,start=0,count=array.length) {
        assert.equal(offset,0); assert.equal(start,0);
        gpu.set(array.subarray(start,start + count));
        newBytes += count * array.BYTES_PER_ELEMENT;
      }
    });
    const c = { vx, ci0, cj0, mesh, idx, blocks: groundBlocks(pos,vx,vz) };
    for (let pass = 0; pass < 6; pass++) {
      const hidden = new Set(), fine = new Set(), expected = new Set();
      for (let j = 0; j < vz-1; j++) for (let i = 0; i < vx-1; i++) {
        const k = j*vx+i, id = key(Math.floor(pos[k*3]/500), Math.floor(pos[k*3+2]/500));
        if (pass===1 || (pass>1 && id%pass===0)) hidden.add(id);
        else if (pass>1 && pass!==5 && id%5===1) fine.add(id);
        else expected.add(k);
      }
      let lookups = 0;
      indexGround(c,F,hidden,pass===5 ? undefined : fine,(i,j)=>{ lookups++; return key(i,j); });
      // Initial allocation is full size. From then on mimic the GL
      // subrange upload, including growth after an invisible chunk.
      if (mesh.visible) {
        attributes.update(mesh.geometry.index,0x8893);
        oldBytes += idx.byteLength;
        assert.deepEqual(gpu.subarray(0,mesh.geometry.drawRange.count),idx.subarray(0,mesh.geometry.drawRange.count));
      }
      // A 10x10 block may start mid-tile, spanning at most 3x3 tiles.
      assert.ok(lookups <= 9*c.blocks.length);
      assert.equal(mesh.visible,!!expected.size);
      assert.equal(mesh.geometry.drawRange.count,6*expected.size);
      const { leanRuns: runs, leanSub: box } = mesh.userData;
      for (let p = 0; p < box.length/6; p++) {
        for (let i = runs.start[p]; i < runs.start[p]+runs.count[p]; i+=6) {
          const k = idx[i];
          assert.ok(expected.delete(k));
          assert.deepEqual([...idx.subarray(i,i+6)],[k,k+vx,k+1,k+1,k+vx,k+vx+1]);
          for (const v of [k,k+1,k+vx,k+vx+1]) {
            const x = pos[3*v], y = pos[3*v+1], z = pos[3*v+2], o = 6*p;
            assert.ok(x>=box[o] && x<=box[o+2] && z>=box[o+1] && z<=box[o+3] && y>=box[o+5] && y<=box[o+4]);
          }
          checked++;
        }
      }
      assert.equal(expected.size,0);
    }
  }
}
assert.ok(newBytes < oldBytes);
console.log(oldBytes, "->", newBytes, "index bytes", checked,'coarse cells match the manifest, visibility masks and bounds');
}

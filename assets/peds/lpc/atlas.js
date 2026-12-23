// The pedestrian atlas made from Universal LPC Spritesheet layers (see tools/lpc/build.mjs and assets/peds/lpc/LICENSE.md). Same interface as assets/peds/atlas.js,
// but the cells are prebuilt: atlas.png (RGBA, one cell per direction and pose of every cast entry) and index.json (which cell is which) are fetched once and the
// pixels are packed to 16-bit (RGB 5-5-5 + 1 bit alpha) on the GPU side like the generated atlas. LPC art is drawn for a pixel density of about 3.5 cm per pixel, the
// same as the far cells of the generated atlas, so there is only one level of detail and no near atlas.
import * as THREE from 'three';
import { packCrowd } from '../../../src/workers/crowd-atlas.js';
import { unpackMask } from './mask.js';

// The outlines alone (tools/build/build.mjs). The 3D crowd is ready well before the loading screen lifts and only the shadows read this atlas then, so the colours (a 28 MB picture to decode, 14 MB packed)
// are fetched only where the people are drawn flat: without the 3D crowd, or where it failed. The unbundled game has no such file and takes them from the colours.
const OUTLINES = typeof __PD_OUTLINES__ === 'undefined' ? '' : __PD_OUTLINES__;

export function createLpcAtlas(cast, base, dispatch = null, waitForCrowd = false) {
  const view = document.getElementById('view');
  let generation = 0, disposed = false;
  let maskOnly = false, packed = null, outlines = !!OUTLINES && waitForCrowd;
  const N = cast.length, CPE = 24;
  const farSz = new THREE.Vector2(1, 1), farIdx = cast.map(() => new Int32Array(CPE).fill(-1)), farDone = new Uint8Array(N);
  const far = new THREE.DataTexture(new Uint16Array(1), 1, 1, THREE.RGBAFormat, THREE.UnsignedShort5551Type);
  far.colorSpace = THREE.NoColorSpace; far.unpackAlignment = 2; far.flipY = false; far.generateMipmaps = false; far.magFilter = THREE.NearestFilter; far.minFilter = THREE.NearestFilter; far.needsUpdate = true;
  const near = new THREE.DataTexture(new Uint16Array(1), 1, 1, THREE.RGBAFormat, THREE.UnsignedShort5551Type); near.unpackAlignment = 2; near.needsUpdate = true;
  const stats = { farBytes: 0, nearBytes: 2, farMipBytes: 0, farTexels: 0, nearTexels: 1, farCells: 0, built: 0, farBuilt: 0, nearBuilt: 0, slots: 0, maxSlots: 0, buildMs: 0, nearMs: 0, farMs: 0, lpc: true, loaded: false };
  const out = { far, near, farSz, farW: 1, farH: 1, nearW: 1, nearH: 1, farCol: 1, nearCol: 1, farIdx, nearIdx: new Int32Array(N * CPE).fill(-1), farDone, FCW: 1, FCH: 1, NCW: 1, NCH: 1, stats,
    crowdReady(success) {
      if (!waitForCrowd) return;
      waitForCrowd = false;
      maskOnly = success;
      if (outlines) { if (!success) { outlines = false; load(); } }
      else if (maskOnly && packed) useMask(packed);
      packed = null;
    },
    pump() {}, want() {}, settle() {}, prioritise() {}, buildNow() {}, nearReady: () => false, pending: () => 0, dispose() {
      disposed = true; packed = null;
      view?.removeEventListener('webglcontextlost', reset);
      view?.removeEventListener('webglcontextrestored', load);
      far.dispose(); near.dispose();
    } };
  // In 3D the atlas is only read for projected silhouettes. Keep the
  // original cells and mip chain, with an 8-bit coverage channel instead
  // of RGB5_A1. Colour stays available until the 3D renderer takes over.
  function upload(data, mask) {
    far.dispose();
    far.image = { data, width: out.farW, height: out.farH };
    far.type = mask ? THREE.UnsignedByteType : THREE.UnsignedShort5551Type;
    far.format = mask ? THREE.RedFormat : THREE.RGBAFormat;
    far.generateMipmaps = true;
    far.minFilter = THREE.LinearMipmapLinearFilter;
    far.onUpdate = () => { far.image.data = null; far.onUpdate = null; };
    far.needsUpdate = true;
    stats.mask = mask;
    stats.farBytes = data.byteLength;
    stats.farMipBytes = Math.round(data.byteLength * 1.34);
    stats.loaded = true;
  }
  function useMask(data) {
    const version = generation;
    // Pack forward into the same buffer once colour is uploaded. If a
    // billboard upload is still pending it must keep its original bytes.
    const mask = far.image.data === data ? new Uint8Array(data.length)
      : new Uint8Array(data.buffer, data.byteOffset, data.length);
    let i = 0;
    // Slice conversion during startup so a slow phone never has to
    // process all seven million pixels in a single frame.
    function step() {
      if (disposed || version !== generation) return;
      const end = Math.min(i + 524288, data.length);
      for (; i < end; i++) mask[i] = (data[i] & 1) * 255;
      if (i < data.length) setTimeout(step, 0);
      else upload(mask, true);
    }
    step();
  }
  // onUpdate drops the pixels after upload. The first restored draw can
  // arrive before the new bitmap, so keep a valid transparent cell bound
  // until it is ready. No GL calls while the context is lost.
  function reset() {
    generation++;
    packed = null;
    stats.loaded = false;
    far.image = { data: stats.mask ? new Uint8Array(1) : new Uint16Array(1), width: 1, height: 1 };
    far.onUpdate = null;
    far.generateMipmaps = false;
    far.minFilter = THREE.NearestFilter;
    far.needsUpdate = true;
  }
  const load = async () => {
    const version = ++generation;
    try {
      if (outlines) {
        const [index, bytes] = await Promise.all([fetch(base + 'index.json').then(r => r.json()), fetch(base + OUTLINES).then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); })]);
        const steps = unpackMask(new Uint8Array(bytes));
        let step;
        while (!(step = steps.next()).done) await new Promise(r => setTimeout(r, 0));
        if (disposed || version !== generation) return;
        cells(index, step.value.W, step.value.H);
        return upload(step.value.data, true);
      }
      const file = typeof __PD_ATLAS__ === 'undefined' ? 'atlas.png' : __PD_ATLAS__;
      const [index, blob] = await Promise.all([
        fetch(base + 'index.json').then(r => r.json()),
        fetch(base + file).then(r => r.blob()),
      ]);
      const bmp = await createImageBitmap(blob);
      let result;
      if (dispatch) {
        try { result = await dispatch('crowd', bmp, [bmp]); }
        catch {
          // The worker could have taken ownership before it failed.
          // Decode again from the retained blob without another request.
          bmp.close();
          result = packCrowd(await createImageBitmap(blob)).value;
        }
      } else result = packCrowd(bmp).value;
      const { W, H, data } = result;
      if (disposed || version !== generation) return;
      cells(index, W, H);
      if (maskOnly) useMask(data);
      else {
        if (waitForCrowd) packed = data;
        upload(data, false);
      }
    } catch (e) {
      if (outlines && version === generation && !disposed) { outlines = false; return load(); }   // the colours hold the outlines too
      console.warn('LPC pedestrian atlas failed to load', e);
    }
  };
  function cells(index, W, H) {
    [out.FCW, out.FCH] = index.cell; out.farCol = index.cols; out.farW = W; out.farH = H;
    out.writers = index.writers;
    index.entries.forEach((e, v) => { if (v >= N || e.id !== cast[v].id) return; for (const c of Object.keys(e.cells)) farIdx[v][+c] = e.cells[c]; farDone[v] = 1; });   // entries are in the order of the cast (assets/peds/sprites.js)
    farSz.set(W, H);
    stats.farTexels = W * H; stats.farCells = index.entries.length * CPE;
  }
  load();
  // The pixels are dropped after the upload, so a lost GL context (phones can do this in the background) takes the crowd with it: fetch them again.
  view?.addEventListener('webglcontextlost', reset);
  view?.addEventListener('webglcontextrestored', load);
  return out;
}

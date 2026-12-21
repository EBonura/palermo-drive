// The pedestrian atlas made from Universal LPC Spritesheet layers (see tools/lpc/build.mjs and assets/peds/lpc/LICENSE.md). Same interface as assets/peds/atlas.js,
// but the cells are prebuilt: atlas.png (RGBA, one cell per direction and pose of every cast entry) and index.json (which cell is which) are fetched once and the
// pixels are packed to 16-bit (RGB 5-5-5 + 1 bit alpha) on the GPU side like the generated atlas. LPC art is drawn for a pixel density of about 3.5 cm per pixel, the
// same as the far cells of the generated atlas, so there is only one level of detail and no near atlas.
import * as THREE from 'three';
import { packCrowd } from '../../../src/workers/crowd-atlas.js';

export function createLpcAtlas(cast, base, dispatch = null) {
  const view = document.getElementById('view');
  let generation = 0, disposed = false;
  const N = cast.length, CPE = 24;
  const farSz = new THREE.Vector2(1, 1), farIdx = cast.map(() => new Int32Array(CPE).fill(-1)), farDone = new Uint8Array(N);
  const far = new THREE.DataTexture(new Uint16Array(1), 1, 1, THREE.RGBAFormat, THREE.UnsignedShort5551Type);
  far.colorSpace = THREE.NoColorSpace; far.unpackAlignment = 2; far.flipY = false; far.generateMipmaps = false; far.magFilter = THREE.NearestFilter; far.minFilter = THREE.NearestFilter; far.needsUpdate = true;
  const near = new THREE.DataTexture(new Uint16Array(1), 1, 1, THREE.RGBAFormat, THREE.UnsignedShort5551Type); near.unpackAlignment = 2; near.needsUpdate = true;
  const stats = { farBytes: 0, nearBytes: 2, farMipBytes: 0, farTexels: 0, nearTexels: 1, farCells: 0, built: 0, farBuilt: 0, nearBuilt: 0, slots: 0, maxSlots: 0, buildMs: 0, nearMs: 0, farMs: 0, lpc: true, loaded: false };
  const out = { far, near, farSz, farW: 1, farH: 1, nearW: 1, nearH: 1, farCol: 1, nearCol: 1, farIdx, nearIdx: new Int32Array(N * CPE).fill(-1), farDone, FCW: 1, FCH: 1, NCW: 1, NCH: 1, stats,
    pump() {}, want() {}, settle() {}, prioritise() {}, buildNow() {}, nearReady: () => false, pending: () => 0, dispose() {
      disposed = true;
      view?.removeEventListener('webglcontextlost', reset);
      view?.removeEventListener('webglcontextrestored', load);
      far.dispose(); near.dispose();
    } };
  // onUpdate drops the pixels after upload. The first restored draw can
  // arrive before the new bitmap, so keep a valid transparent cell bound
  // until it is ready. No GL calls while the context is lost.
  function reset() {
    generation++;
    stats.loaded = false;
    far.image = { data: new Uint16Array(1), width: 1, height: 1 };
    far.onUpdate = null;
    far.generateMipmaps = false;
    far.minFilter = THREE.NearestFilter;
    far.needsUpdate = true;
  }
  const load = async () => {
    const version = ++generation;
    try {
      const file = typeof __PD_ATLAS__ === 'undefined' ? 'atlas.png' : __PD_ATLAS__;
      const [index, blob] = await Promise.all([
        fetch(base + 'index.json').then(r => r.json()),
        fetch(base + file).then(r => r.blob()),
      ]);
      const bmp = await createImageBitmap(blob);
      let packed;
      if (dispatch) {
        try { packed = await dispatch('crowd', bmp, [bmp]); }
        catch {
          // The worker could have taken ownership before it failed.
          // Decode again from the retained blob without another request.
          bmp.close();
          packed = packCrowd(await createImageBitmap(blob)).value;
        }
      } else packed = packCrowd(bmp).value;
      const { W, H, data } = packed, n = W * H;
      if (disposed || version !== generation) return;
      [out.FCW, out.FCH] = index.cell; out.farCol = index.cols; out.farW = W; out.farH = H;
      out.writers = index.writers;
      index.entries.forEach((e, v) => { if (v >= N || e.id !== cast[v].id) return; for (const c of Object.keys(e.cells)) farIdx[v][+c] = e.cells[c]; farDone[v] = 1; });   // entries are in the order of the cast (assets/peds/sprites.js)
      far.dispose(); far.image = { data, width: W, height: H }; far.generateMipmaps = true; far.minFilter = THREE.LinearMipmapLinearFilter; far.onUpdate = () => { far.image.data = null; far.onUpdate = null; }; far.needsUpdate = true;
      farSz.set(W, H);
      stats.farBytes = n * 2; stats.farMipBytes = Math.round(n * 2 * 1.34); stats.farTexels = n; stats.farCells = index.entries.length * CPE; stats.loaded = true;
    } catch (e) { console.warn('LPC pedestrian atlas failed to load', e); }
  };
  load();
  // The pixels are dropped after the upload, so a lost GL context (phones can do this in the background) takes the crowd with it: fetch them again.
  view?.addEventListener('webglcontextlost', reset);
  view?.addEventListener('webglcontextrestored', load);
  return out;
}

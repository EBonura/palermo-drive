// Texture atlases for the pedestrian sprites. Owned by the pedestrian work.
//
// Two atlases, both 16-bit (RGB 5-5-5 + 1 bit alpha, half the memory of RGBA8) and both filled on the GPU one cell at a time, so no big CPU copy stays around:
//  - far: one cell per (cast entry, direction, pose) at 1 texel per design unit (24 x 54), every entry of the cast, built a few per frame after start and mipmapped.
//  - near: the same cells at 3 texels per unit (72 x 162), only for the entries whose people stand close to the camera (a handful of "slots", LRU), nearest filtered.
// A cell is found by its top-left texel, which the CPU puts into the instance data, so the cells of an atlas need not sit in any order.
// Only the left, front and back views are drawn: the right view is the left cell mirrored by the shader.
import * as THREE from 'three';
import { Cell, CELL_U, pack5551 } from './raster.js';
import { drawEntry } from './model.js';
import { POSES, CELLS_PER_ENTRY as CPE } from './sprites.js';

export const FAR_S = 1, NEAR_S = 3;
const FCW = CELL_U.w * FAR_S, FCH = CELL_U.h * FAR_S, NCW = CELL_U.w * NEAR_S, NCH = CELL_U.h * NEAR_S;
const hasDrink = sp => !!sp.drink || (sp.pair && sp.pair.some(p => p.drink));
// which (dir, pose) cells an entry has: 3 directions x poses 0..4, 5 (the drink) for the ones holding one, 6 and 7 (sitting on the ground, sipping) for the ones that can sit
export const cellsOf = sp => { const l = []; for (let p = 0; p < POSES; p++) { if (p === 5 && !hasDrink(sp)) continue; if (p > 5 && !sp.sit) continue; for (let d = 0; d < 3; d++) l.push(d * POSES + p); } return l; };

function dataTexture(width, height) {
  const texture = new THREE.DataTexture(new Uint16Array(width * height), width, height, THREE.RGBAFormat, THREE.UnsignedShort5551Type);
  texture.unpackAlignment = 2;
  return texture;
}
function releaseUploadedPixels(texture) {
  texture.onUpdate = () => { texture.image.data = null; texture.onUpdate = null; };
}
function atlasTexture(width, height, mipmaps, minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter) {
  const texture = dataTexture(width, height);
  texture.colorSpace = THREE.NoColorSpace; texture.flipY = false; texture.generateMipmaps = mipmaps;
  texture.magFilter = THREE.NearestFilter; texture.minFilter = minFilter; texture.anisotropy = 1;
  releaseUploadedPixels(texture);
  texture.needsUpdate = true;
  return texture;
}
function atlasStats(farTexels, nearTexels, farCells) {
  const farBytes = farTexels * 2;
  return { farBytes, nearBytes: nearTexels * 2, farMipBytes: Math.round(farBytes * 1.34), farTexels, nearTexels, farCells,
    built: 0, farBuilt: 0, nearBuilt: 0, slots: 0, maxSlots: 0, buildMs: 0, nearMs: 0, farMs: 0 };
}

export function createPedAtlas(cast, o = {}) {
  const nearCells = o.nearCells || 320, N = cast.length;
  // ----- far atlas geometry: the cells of all entries, packed 85 per row
  const farCol = Math.floor(2048 / FCW), farIdx = new Array(N);   // farIdx[v][c] = atlas cell number or -1 (c = dir * 8 + pose)
  let total = 0;
  const entryCells = cast.map(cellsOf);
  for (let v = 0; v < N; v++) { const a = new Int32Array(CPE).fill(-1); for (const c of entryCells[v]) a[c] = total++; farIdx[v] = a; }
  const farW = farCol * FCW, farH = Math.ceil(total / farCol) * FCH, far = atlasTexture(farW, farH, true);
  const nearCol = Math.floor(2880 / NCW), nearRows = Math.ceil(nearCells / nearCol), nearW = nearCol * NCW, nearH = nearRows * NCH;
  const near = atlasTexture(nearW, nearH, false);
  const stats = atlasStats(farW * farH, nearW * nearH, total);
  const farDone = new Uint8Array(N), farQueue = [];   // entries not built yet, in the order they are wanted
  for (let v = 0; v < N; v++) farQueue.push(v);
  let farHead = 0, farCell = 0, renderer = null;

  function stage(atlas, columns, width, height, scale) {
    const cell = new Cell(scale, 0), pixels = width * height, rgba = new Uint8ClampedArray(pixels * 4);
    const texture = dataTexture(width, height), position = new THREE.Vector2();
    texture.generateMipmaps = false;
    const mipmaps = atlas.generateMipmaps;
    const upload = (generateMipmaps = false) => {
      atlas.generateMipmaps = generateMipmaps;
      renderer.copyTextureToTexture(texture, atlas, null, position);
      atlas.generateMipmaps = mipmaps;
    };
    return {
      draw(v, c, index) {
        cell.reset(Math.floor(c / POSES)); drawEntry(cell, cast[v], c % POSES);
        cell.finish(rgba); pack5551(rgba, texture.image.data, pixels);
        position.set(index % columns * width, Math.floor(index / columns) * height);
        upload();
      },
      upload,
    };
  }
  const farStage = stage(far, farCol, FCW, FCH, FAR_S), nearStage = stage(near, nearCol, NCW, NCH, NEAR_S);

  // ----- near slots
  const freeCells = []; for (let i = nearCells - 1; i >= 0; i--) freeCells.push(i);
  const slotOf = new Int16Array(N).fill(-1), slots = [];   // slot: { v, cells: Int16Array(CPE) (near atlas cell numbers), todo: [c...], todoI, ready, need }
  const wants = new Map(); let frameNo = 0;
  const nearIdx = new Int32Array(N * CPE).fill(-1);          // nearIdx[v * CPE + c] = near atlas cell number, only once the slot is ready

  // build until the budget (ms) is spent: first the cells of the near slots, then the far atlas
  function pump(r, budgetMs, farBudgetMs) {
    renderer = r || renderer; if (!renderer) return;
    const t0 = performance.now(); frameNo++;
    // near
    for (let k = 0; k < slots.length; k++) {
      const s = slots[k]; if (!s || s.ready) continue;
      while (s.todoI < s.todo.length) {
        if (performance.now() - t0 > budgetMs) break;
        const c = s.todo[s.todoI++], t1 = performance.now();
        nearStage.draw(s.v, c, s.cells[c]);
        stats.nearBuilt++; stats.nearMs += performance.now() - t1;
      }
      if (s.todoI >= s.todo.length) { s.ready = true; for (let c = 0; c < CPE; c++) nearIdx[s.v * CPE + c] = s.cells[c]; }
      if (performance.now() - t0 > budgetMs) break;
    }
    // far
    let touched = false; const tf = performance.now();
    while (farHead < farQueue.length && performance.now() - tf < farBudgetMs) {
      const v = farQueue[farHead];
      if (farDone[v]) { farHead++; continue; }
      const list = entryCells[v];
      for (; farCell < list.length; farCell++) {
        const c = list[farCell];
        farStage.draw(v, c, farIdx[v][c]); touched = true; stats.farBuilt++;
        if (performance.now() - tf > farBudgetMs && farCell + 1 < list.length) { farCell++; break; }
      }
      if (farCell >= list.length) { farDone[v] = 1; farCell = 0; farHead++; }
    }
    if (touched) farStage.upload(true);   // the last cell again, to rebuild the mip chain once per frame
    stats.farMs += performance.now() - tf; stats.buildMs += performance.now() - t0;
  }

  // ask for a far entry to be built next (a spawn or a scripted character needs it now)
  function prioritise(v) { if (!farDone[v]) { farQueue.splice(farHead, 0, v); } }
  // build one entry completely now (a scripted character that has to be on screen this frame)
  function buildNow(r, v) {
    renderer = r || renderer;
    if (!renderer || farDone[v]) return;
    for (const c of entryCells[v]) farStage.draw(v, c, farIdx[v][c]);
    farDone[v] = 1;
    farStage.upload(true);
  }

  // near wants: collect during the frame (want), allocate slots at the end of it (settle)
  function want(v, dist) { const d = wants.get(v); if (d === undefined || dist < d) wants.set(v, dist); }
  function settle() {
    if (wants.size === 0) return;
    const list = [...wants.entries()].sort((a, b) => a[1] - b[1]); wants.clear();
    for (const [v] of list) { const s = slotOf[v]; if (s >= 0) slots[s].need = frameNo; }
    for (const [v] of list) {
      if (slotOf[v] >= 0 || !farDone[v]) continue;
      const todo = entryCells[v], need = todo.length;
      while (freeCells.length < need) {   // evict the slot unused for the longest time, if it has been idle for a while
        let b = -1, bn = frameNo - 45; for (let k = 0; k < slots.length; k++) { const s = slots[k]; if (s && s.need < bn) { bn = s.need; b = k; } }
        if (b < 0) break; freeSlot(b);
      }
      if (freeCells.length < need) break;
      const s = { v, cells: new Int16Array(CPE).fill(-1), todo, todoI: 0, ready: false, need: frameNo };
      for (const c of todo) s.cells[c] = freeCells.pop();
      let k = slots.indexOf(null); if (k < 0) { k = slots.length; slots.push(null); } slots[k] = s; slotOf[v] = k;
    }
    stats.slots = slots.reduce((n, s) => n + (s ? 1 : 0), 0); if (stats.slots > stats.maxSlots) stats.maxSlots = stats.slots;
  }
  function freeSlot(k) { const s = slots[k]; if (!s) return; for (let c = 0; c < CPE; c++) { if (s.cells[c] >= 0) freeCells.push(s.cells[c]); nearIdx[s.v * CPE + c] = -1; } slotOf[s.v] = -1; slots[k] = null; }
  const nearReady = v => { const k = slotOf[v]; return k >= 0 && slots[k].ready; };
  function dispose() { far.dispose(); near.dispose(); }
  return { far, near, farW, farH, nearW, nearH, farCol, nearCol, farIdx, nearIdx, farDone, pump, want, settle, prioritise, buildNow, nearReady, stats, FCW, FCH, NCW, NCH, dispose, pending: () => farQueue.length - farHead };
}

// The prebuilt LPC atlas uses the same 16-bit texture interface without a near atlas.
export function createLpcAtlas(cast, base) {
  const N = cast.length;
  const farSz = new THREE.Vector2(1, 1), farIdx = cast.map(() => new Int32Array(CPE).fill(-1)), farDone = new Uint8Array(N);
  const far = atlasTexture(1, 1, false, THREE.NearestFilter);
  far.onUpdate = null; // Keep the placeholder pixels until the LPC image replaces them.
  const near = dataTexture(1, 1);
  near.needsUpdate = true;
  const stats = { ...atlasStats(0, 1, 0), lpc: true, loaded: false };
  const out = { far, near, farSz, farW: 1, farH: 1, nearW: 1, nearH: 1, farCol: 1, nearCol: 1, farIdx, nearIdx: new Int32Array(N * CPE).fill(-1), farDone, FCW: 1, FCH: 1, NCW: 1, NCH: 1, stats,
    pump() {}, want() {}, settle() {}, prioritise() {}, buildNow() {}, nearReady: () => false, pending: () => 0, dispose() { far.dispose(); near.dispose(); } };
  const load = async () => {
    try {
      const index = await (await fetch(base + 'index.json')).json();
      const bmp = await createImageBitmap(await (await fetch(base + 'atlas.png')).blob());
      const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
      const px = g.getImageData(0, 0, cv.width, cv.height).data, W = cv.width, H = cv.height, n = W * H, data = new Uint16Array(n);
      bmp.close(); cv.width = cv.height = 0;   // 24 MB of canvas that would wait for the collector (iOS counts it until then)
      pack5551(px, data, n);
      [out.FCW, out.FCH] = index.cell; out.farCol = index.cols; out.farW = W; out.farH = H;
      index.entries.forEach((e, v) => { if (v >= N || e.id !== cast[v].id) return; for (const c of Object.keys(e.cells)) farIdx[v][+c] = e.cells[c]; farDone[v] = 1; });   // entries are in the order of the cast (assets/peds/sprites.js)
      far.dispose(); far.image = { data, width: W, height: H }; far.generateMipmaps = true; far.minFilter = THREE.LinearMipmapLinearFilter; releaseUploadedPixels(far); far.needsUpdate = true;
      farSz.set(W, H);
      stats.farBytes = n * 2; stats.farMipBytes = Math.round(n * 2 * 1.34); stats.farTexels = n; stats.farCells = index.entries.length * CPE; stats.loaded = true;
    } catch (e) { console.warn('LPC pedestrian atlas failed to load', e); }
  };
  load();
  // The pixels are dropped after the upload, so a lost GL context (phones can do this in the background) takes the crowd with it: fetch them again.
  document.getElementById('view')?.addEventListener('webglcontextrestored', load);
  return out;
}

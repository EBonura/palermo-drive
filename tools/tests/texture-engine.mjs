import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  TEXTURE_PROFILES,
  getTextureProfile,
  listTextureProfiles,
  drawRoundedRect,
  drawFramedPanel,
  drawFittedText,
  drawRepeatedBands,
  createMaterialRegistry,
  freeCanvas,
  setCanvasRenderer,
} from '../../src/texture-engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');

// 1. All 7 profiles in assets/textures/texture-profiles.json and deep immutability
const EXPECTED_PROFILES = [
  'plaster-wall',
  'tufo-stone',
  'shutter-wood',
  'shop-sign',
  'road-sign',
  'license-plate',
  'bus-led',
];

assert.deepEqual(listTextureProfiles().sort(), [...EXPECTED_PROFILES].sort());
assert.equal(Object.isFrozen(TEXTURE_PROFILES), true);

for (const id of EXPECTED_PROFILES) {
  const profile = getTextureProfile(id);
  assert.ok(profile, `Expected profile: ${id}`);
  assert.equal(Object.isFrozen(profile), true, `Profile should be frozen: ${id}`);
  assert.ok(Array.isArray(profile.size) && profile.size.length === 2, `size must be [w, h]: ${id}`);
  assert.equal(Object.isFrozen(profile.size), true, `size array should be frozen: ${id}`);
  assert.ok(profile.size[0] > 0 && profile.size[1] > 0, `size dimensions must be positive: ${id}`);
}

// Required profile-specific schema checks
const plaster = getTextureProfile('plaster-wall');
assert.ok(Array.isArray(plaster.palette) && plaster.palette.length > 0);
assert.equal(Object.isFrozen(plaster.palette), true);
assert.equal(typeof plaster.grain, 'number');
assert.equal(typeof plaster.bands, 'number');

const tufo = getTextureProfile('tufo-stone');
assert.ok(Array.isArray(tufo.palette) && tufo.palette.length > 0);
assert.equal(typeof tufo.courseHeight, 'number');
assert.equal(typeof tufo.mortarWidth, 'number');

const shutter = getTextureProfile('shutter-wood');
assert.ok(Array.isArray(shutter.palette) && shutter.palette.length > 0);
assert.equal(typeof shutter.slatCount, 'number');
assert.equal(typeof shutter.borderWidth, 'number');

for (const signId of ['shop-sign', 'road-sign']) {
  const sign = getTextureProfile(signId);
  assert.equal(typeof sign.background, 'string');
  assert.equal(typeof sign.border, 'string');
  assert.equal(typeof sign.fontWeight, 'string');
  assert.equal(typeof sign.fontFamily, 'string');
  assert.equal(typeof sign.padding, 'number');
}

const plate = getTextureProfile('license-plate');
assert.deepEqual(plate.size, [512, 128]);
assert.equal(plate.background, '#ffffff');
assert.equal(plate.bandColor, '#003399');
assert.equal(plate.textColor, '#000000');
assert.equal(plate.fontWeight, '900');
assert.equal(plate.fontFamily, 'system-ui');

const busLed = getTextureProfile('bus-led');
assert.deepEqual(busLed.size, [512, 32]);
assert.equal(busLed.background, '#080604');
assert.equal(busLed.textColor, '#ffae1a');
assert.equal(busLed.fontWeight, '700');
assert.equal(busLed.fontFamily, 'monospace');

// Deep immutability throws on mutation attempts
assert.throws(() => { TEXTURE_PROFILES['new-key'] = {}; }, TypeError);
assert.throws(() => { plaster.grain = 0.99; }, TypeError);
assert.throws(() => { plaster.size[0] = 1024; }, TypeError);
assert.throws(() => { plaster.palette.push('#000000'); }, TypeError);

// 2. Prototype-key safety and invalid lookups
for (const badKey of ['__proto__', 'constructor', 'toString', 'valueOf', 'hasOwnProperty', 'nonexistent', '', null, undefined, 42, {}]) {
  assert.equal(getTextureProfile(badKey), null, `Expected null for invalid key: ${String(badKey)}`);
}

// 3. Canvas primitives with lightweight mock 2D context
function createMockCtx({ withRoundRect = true } = {}) {
  const ops = [];
  const ctx = {
    ops,
    fillStyle: null,
    strokeStyle: null,
    lineWidth: 1,
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    beginPath: () => ops.push(['beginPath']),
    closePath: () => ops.push(['closePath']),
    moveTo: (...a) => ops.push(['moveTo', ...a]),
    lineTo: (...a) => ops.push(['lineTo', ...a]),
    quadraticCurveTo: (...a) => ops.push(['quadraticCurveTo', ...a]),
    rect: (...a) => ops.push(['rect', ...a]),
    fill: () => ops.push(['fill', ctx.fillStyle]),
    stroke: () => ops.push(['stroke', ctx.strokeStyle, ctx.lineWidth]),
    fillRect: (...a) => ops.push(['fillRect', ...a, ctx.fillStyle]),
    fillText: (...a) => ops.push(['fillText', ...a, ctx.font, ctx.fillStyle, ctx.textAlign, ctx.textBaseline]),
    save: () => ops.push(['save']),
    restore: () => ops.push(['restore']),
  };
  if (withRoundRect) {
    ctx.roundRect = (...a) => ops.push(['roundRect', ...a]);
  }
  return ctx;
}

// drawRoundedRect with native roundRect (including radius clamping)
{
  const ctx = createMockCtx({ withRoundRect: true });
  drawRoundedRect(ctx, 10, 20, 100, 40, 999);
  assert.deepEqual(ctx.ops, [
    ['beginPath'],
    ['roundRect', 10, 20, 100, 40, 20],
  ]);
}

// drawRoundedRect fallback without native roundRect
{
  const ctx = createMockCtx({ withRoundRect: false });
  drawRoundedRect(ctx, 0, 0, 100, 50, 8);
  assert.equal(ctx.ops[0][0], 'beginPath');
  assert.equal(ctx.ops.filter(([op]) => op === 'quadraticCurveTo').length, 4);
  assert.equal(ctx.ops[ctx.ops.length - 1][0], 'closePath');
}

// drawFramedPanel
{
  const ctx = createMockCtx({ withRoundRect: true });
  drawFramedPanel(ctx, {
    x: 4,
    y: 6,
    w: 200,
    h: 80,
    fill: '#ffffff',
    stroke: '#1b3f8b',
    lineWidth: 3,
    radius: 10,
  });
  assert.deepEqual(ctx.ops, [
    ['beginPath'],
    ['roundRect', 4, 6, 200, 80, 10],
    ['fill', '#ffffff'],
    ['stroke', '#1b3f8b', 3],
  ]);
}

// drawFittedText with and without maxWidth
{
  const ctx = createMockCtx();
  drawFittedText(ctx, 'PALERMO', {
    x: 256,
    y: 64,
    maxWidth: 420,
    font: '900 48px system-ui',
    color: '#000000',
    align: 'center',
    baseline: 'middle',
  });
  assert.deepEqual(ctx.ops, [
    ['save'],
    ['fillText', 'PALERMO', 256, 64, 420, '900 48px system-ui', '#000000', 'center', 'middle'],
    ['restore'],
  ]);

  const ctx2 = createMockCtx();
  drawFittedText(ctx2, '101', { x: 10, y: 16, font: '700 20px monospace', color: '#ffae1a' });
  assert.deepEqual(ctx2.ops, [
    ['save'],
    ['fillText', '101', 10, 16, '700 20px monospace', '#ffae1a', 'center', 'middle'],
    ['restore'],
  ]);
}

// drawRepeatedBands
{
  const ctx = createMockCtx();
  drawRepeatedBands(ctx, { x: 0, y: 10, w: 100, h: 46, count: 4, color: '#2f5238', gap: 2 });
  // 4 bands with 3 gaps of 2px => total gap 6px => each band is 10px tall
  assert.deepEqual(ctx.ops, [
    ['fillRect', 0, 10, 100, 10, '#2f5238'],
    ['fillRect', 0, 22, 100, 10, '#2f5238'],
    ['fillRect', 0, 34, 100, 10, '#2f5238'],
    ['fillRect', 0, 46, 100, 10, '#2f5238'],
  ]);
}

// 4. createMaterialRegistry: sharing, LRU eviction with disposal, delete, and full dispose
{
  const disposed = [];
  let createdCount = 0;
  const makeMat = (id) => {
    createdCount++;
    return {
      id,
      dispose() {
        disposed.push(id);
      },
    };
  };

  const reg = createMaterialRegistry({ maxEntries: 2 });
  assert.equal(reg.size(), 0);
  assert.equal(reg.has('a'), false);

  const matA1 = reg.getOrCreate('a', () => makeMat('a'));
  const matA2 = reg.getOrCreate('a', () => makeMat('a-duplicate'));
  assert.equal(matA1, matA2);
  assert.equal(createdCount, 1);
  assert.equal(reg.size(), 1);
  assert.equal(reg.has('a'), true);

  const matB = reg.getOrCreate('b', () => makeMat('b'));
  assert.equal(reg.size(), 2);
  assert.notEqual(matB, matA1);

  // Touch 'a' so 'b' becomes least-recently-used
  assert.equal(reg.getOrCreate('a', () => makeMat('unused')), matA1);

  // Adding 'c' must evict 'b' and dispose it
  const matC = reg.getOrCreate('c', () => makeMat('c'));
  assert.equal(reg.size(), 2);
  assert.equal(reg.has('b'), false);
  assert.equal(reg.has('a'), true);
  assert.equal(reg.has('c'), true);
  assert.equal(matC.id, 'c');
  assert.deepEqual(disposed, ['b']);

  // delete() disposes removed entry and returns false for missing keys
  assert.equal(reg.delete('missing'), false);
  assert.equal(reg.delete('a'), true);
  assert.equal(reg.has('a'), false);
  assert.equal(reg.size(), 1);
  assert.deepEqual(disposed, ['b', 'a']);

  // dispose() clears and disposes remaining entries
  reg.dispose();
  assert.equal(reg.size(), 0);
  assert.equal(reg.has('c'), false);
  assert.deepEqual(disposed, ['b', 'a', 'c']);

  // Invalid factory throws TypeError
  assert.throws(() => reg.getOrCreate('x', null), TypeError);
  assert.throws(() => reg.acquire('x', null), TypeError);
}

// 4b. createMaterialRegistry: reference counting protects active materials from LRU eviction
{
  const disposed = [];
  const makeMat = (id) => ({
    id,
    dispose() {
      disposed.push(id);
    },
  });

  const reg = createMaterialRegistry({ maxEntries: 2 });
  assert.equal(reg.refCount('missing'), 0);
  assert.equal(reg.release('missing'), 0);

  // acquire() increments refCount and returns shared material
  const matA1 = reg.acquire('a', () => makeMat('a'));
  assert.equal(reg.refCount('a'), 1);
  const matA2 = reg.acquire('a', () => makeMat('a-dup'));
  assert.equal(matA1, matA2);
  assert.equal(reg.refCount('a'), 2);

  const matB = reg.acquire('b', () => makeMat('b'));
  assert.equal(reg.refCount('b'), 1);

  // Overflow with all entries active (refCount > 0): NONE may be evicted or disposed
  const matC = reg.acquire('c', () => makeMat('c'));
  assert.equal(reg.refCount('c'), 1);
  assert.equal(reg.size(), 3);
  assert.equal(reg.has('a'), true);
  assert.equal(reg.has('b'), true);
  assert.equal(reg.has('c'), true);
  assert.deepEqual(disposed, []);

  // Releasing 'a' once leaves refCount === 1: still protected on further overflow
  reg.release('a');
  assert.equal(reg.refCount('a'), 1);
  const matD = reg.getOrCreate('d', () => makeMat('d'));
  assert.equal(matD.id, 'd');
  assert.equal(reg.refCount('d'), 0);
  assert.equal(reg.has('a'), true);
  assert.deepEqual(disposed, []);

  // The registry was over capacity while all entries were active. Once an
  // owner releases, it must return to the limit without another insertion.
  reg.release('a');
  assert.equal(reg.refCount('a'), 0);
  reg.release('a');
  assert.equal(reg.refCount('a'), 0);
  assert.equal(reg.has('a'), false);
  assert.equal(reg.has('d'), false);
  assert.equal(reg.size(), 2);
  assert.deepEqual(disposed, ['a', 'd']);

  // Overflow still keeps active 'b' and 'c' untouched.
  const matE = reg.acquire('e', () => makeMat('e'));
  assert.equal(matE.id, 'e');
  assert.equal(reg.has('b'), true);
  assert.equal(reg.has('c'), true);
  assert.equal(reg.has('e'), true);
  assert.equal(reg.has('d'), false);
  assert.equal(reg.has('a'), false);
  assert.deepEqual(disposed, ['a', 'd']);

  // Explicit deletion and teardown cannot dispose materials while leased.
  assert.equal(reg.delete('b'), false);
  assert.equal(reg.refCount('b'), 1);
  assert.deepEqual(disposed, ['a', 'd']);
  reg.dispose();
  assert.equal(reg.size(), 3);
  assert.equal(reg.refCount('b'), 1);
  assert.deepEqual(disposed, ['a', 'd']);
  reg.release('b'); reg.release('c'); reg.release('e');
  assert.equal(reg.size(), 0);
  assert.deepEqual(disposed, ['a', 'd', 'b', 'c', 'e']);
  assert.equal(matB.id, 'b');
  assert.equal(matC.id, 'c');
}

// Reacquisition cancels deferred disposal; repeated releases cannot double-dispose.
{
  let disposed = 0;
  const reg = createMaterialRegistry({ maxEntries: 1 });
  const material = reg.acquire('shared', () => ({ dispose() { disposed++; } }));
  assert.equal(reg.delete('shared'), false);
  assert.equal(reg.acquire('shared', () => { throw new Error('must reuse'); }), material);
  reg.release('shared'); reg.release('shared');
  assert.equal(disposed, 0);
  assert.equal(reg.delete('shared'), true);
  reg.release('shared'); reg.dispose();
  assert.equal(disposed, 1);
}

// 5. src/wall-tex.js syntax check and integration verification
const wallTexPath = path.join(repoRoot, 'src/wall-tex.js');
execFileSync(process.execPath, ['--check', wallTexPath], { stdio: 'pipe' });

const wallTexSource = fs.readFileSync(wallTexPath, 'utf8');
const wallPaintPath = path.join(repoRoot, 'src/wall-paint.js');
const wallPaintSource = fs.readFileSync(wallPaintPath, 'utf8');
const taskSource = fs.readFileSync(path.join(repoRoot, 'src/tasks.js'), 'utf8');
assert.match(wallPaintSource, /export function wallsTask\(p\)/);
assert.match(taskSource, /import \{ wallsTask \} from '\.\/wall-paint\.js'/);
assert.equal(fs.existsSync(path.join(repoRoot, 'src/wall-task.js')), false);
assert.match(wallTexSource, /from '\.\/texture-engine\.js'/);
assert.match(wallTexSource, /getTextureProfile\('plaster-wall'\)/);
assert.match(wallTexSource, /getTextureProfile\('tufo-stone'\)/);
assert.match(wallTexSource, /createMaterialRegistry\(/);
// Every wall material is handed out as a lease (acquire/release) that its mesh gives back when the tile drops it; an uncounted getOrCreate would let a shared material be disposed under a live mesh.
assert.equal((wallTexSource.match(/wallMaterials\.acquire\(/g) || []).length, 2);
assert.equal((wallTexSource.match(/release: \(\) => wallMaterials\.release\(key\)/g) || []).length, 2);
assert.doesNotMatch(wallTexSource, /wallMaterials\.getOrCreate\(/);
assert.match(wallTexSource, /export \{ LAYER \}/);
assert.match(wallTexSource, /export function\* wallTextureSteps\(\)/);
assert.match(wallTexSource, /export function wallTexture\(\)/);
assert.match(wallTexSource, /export function acquireWallMaterial\(\)/);
assert.match(wallTexSource, /export function acquireConcreteMaterial\(\)/);

// Canvas ownership survives early painting, context loss and renderer handoff.
{
  const view = new EventTarget(), frames = [], uploads = [], paints = [];
  globalThis.document = { getElementById: id => id === 'view' ? view : null };
  globalThis.requestAnimationFrame = frame => frames.push(frame);
  const first = { image: { width: 40, height: 24, getContext: () => '2d' }, addEventListener() {} };
  const second = { image: { width: 8, height: 4, getContext: () => '2d' }, addEventListener() {} };
  freeCanvas(first, (...args) => paints.push(args));
  freeCanvas(second, (...args) => paints.push(args));
  assert.equal(frames.length, 1, 'multiple pending textures share one frame queue');
  frames.shift()();
  const context = { isContextLost: () => false };
  const upload = texture => { uploads.push(texture); texture.onUpdate(); };
  setCanvasRenderer({ initTexture: upload, getContext: () => context });
  assert.deepEqual(uploads, [first], 'attaching the renderer flushes textures prepared before it');
  frames.shift()();
  assert.deepEqual(uploads, [first, second]);
  assert.deepEqual([first.image.width, first.image.height], [1, 1]);
  assert.deepEqual([second.image.width, second.image.height], [1, 1]);
  const restored = [];
  setCanvasRenderer({ initTexture: texture => { restored.push(texture); texture.onUpdate(); }, getContext: () => context });
  view.dispatchEvent(new Event('webglcontextrestored'));
  assert.deepEqual(paints, [['2d', 40, 24], ['2d', 8, 4]]);
  assert.deepEqual(restored, [], 'recovery does not upload in the browser context event');
  while (frames.length) frames.shift()();
  assert.deepEqual(restored, [first, second], 'both textures repaint exactly once through the same queue');
  delete globalThis.requestAnimationFrame;
  delete globalThis.document;
}

console.log('texture-engine: all checks passed');

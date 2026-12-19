import assert from 'node:assert/strict';
import { watchWorldRecovery } from '../../src/render/world-recovery.js';

const canvas = new EventTarget();
let pending = 1, resumes = 0, restores = 0;
const game = {
  state: 'play',
  pause() { this.state = 'pause'; },
  resume() { this.state = 'play'; resumes++; },
};
const world = {
  hurry: false,
  visiblePending: () => pending,
  contextRestored() { restores++; },
};
const recovery = watchWorldRecovery(canvas, game, world);
const lose = () => canvas.dispatchEvent(new Event('webglcontextlost'));
const restore = () => canvas.dispatchEvent(new Event('webglcontextrestored'));
const draws = n => { for (let i=0; i<n; i++) recovery.drawn(i*20); };

lose();
assert.equal(game.state, 'pause');
assert.ok(recovery.lost);
restore();
assert.ok(!recovery.lost && recovery.rebuilding && world.hurry);
draws(35);
assert.equal(resumes, 0);
lose();
pending = 0;
draws(60);
assert.equal(resumes, 0);
restore();
draws(22);
assert.equal(resumes, 0);
recovery.drawn(460);
assert.equal(resumes, 1);
assert.equal(restores, 2);
assert.ok(!world.hurry && !recovery.rebuilding);

// A menu or the loading screen retains ownership.
game.pause(); world.hurry = 2;
lose(); restore(); draws(24);
assert.equal(world.hurry, 2);
assert.equal(game.state, 'pause');
assert.equal(resumes, 1);

// A failed tile cannot leave the game paused indefinitely.
world.hurry = false; game.state = 'play'; pending = 2;
lose(); restore(); recovery.drawn(100); recovery.drawn(15100);
assert.equal(resumes, 2);
assert.equal(game.state, 'play');
console.log('Context loss, overlapping recoveries, loading, menu pause and timeout passed.');

// Two losses before the next browser frame must leave just one upload per map.
globalThis.document = {getElementById: () => canvas};
const callbacks = [];
globalThis.requestAnimationFrame = f => callbacks.push(f);
const {freeCanvas, setCanvasRenderer, releaseCanvas} = await import('../../src/render/texture-engine.js');
const uploads = [];
setCanvasRenderer({getContext: () => ({isContextLost: () => false}),initTexture: t => uploads.push(t)});
const map = () => Object.assign(new EventTarget(), {
  image: {width: 16, height: 16, getContext: () => ({})}, dispose() {},
});
const a = freeCanvas(map(), () => {}), b = freeCanvas(map(), () => {});
lose(); restore(); lose(); restore();
releaseCanvas(a);
while (callbacks.length) callbacks.shift()();
assert.deepEqual(uploads, [b]);
console.log('Repeated texture recovery queued one upload per live map.');

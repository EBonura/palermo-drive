// enginebench.mjs eval --spots qc --q 'p2p=off&cloud=off' --file tools/bench/pickup-audio.js
// Exercise both rewards without playing sound or saving outside the disposable test page.
const { tapes, suca } = game, original = window.AudioContext, contexts = [];
window.AudioContext = class extends OfflineAudioContext {
  constructor() { super(1, 44100, 44100); this.tries = this.notes = 0; contexts.push(this); }
  get state() { return this.ready ? 'running' : 'suspended'; }
  resume() {
    // Stop a regression from wedging the test runner.
    if (++this.tries > 1) return Promise.reject(Error('recursive resume'));
    return Promise.resolve();
  }
  createOscillator() { this.notes++; return super.createOscillator(); }
};
try {
  for (let i = 0; i < 2; i++) {
    const tape = tapes.map().find(t => !t.found);
    const tag = suca.tags.find(t => !suca.has(t.id));
    const n = tapes.progress().found;
    if (!tag || !tape) throw Error('Missing rewards');
    tapes.update(1 / 60, tape);
    suca.update(1 / 60, { x: tag.x + tag.nx, z: tag.z + tag.nz });
    await new Promise(requestAnimationFrame);
    if (!suca.has(tag.id) || tapes.progress().found <= n) throw Error('Pickup failed');
    if (contexts.length !== 2 || contexts.some(c => c.tries !== 1 || c.notes !== i * 2)) throw Error('Unexpected chime retry or missing notes');
    for (const c of contexts) c.ready = true;
  }
  return 'Both rewards collect while suspended and play both notes after recovery';
} finally { window.AudioContext = original; }

// A pool of Web Workers for work that does not touch the DOM or WebGL: run('atlas', payload, transferList) hands a named task (src/tasks.js) to an idle worker and resolves with its result, whose buffers
// came back by transfer, not by copy. The game never depends on it: with no Worker or no OffscreenCanvas, with ?workers=off (?workers=N asks for N workers instead of the size below), or when a worker cannot start (the file is blocked or missing, an old engine
// without module workers) the same task function runs on the main thread instead. A running task whose inputs were transferred rejects on a worker crash so its caller can rebuild them. usesWorkers() says which of the two a caller is getting, for work it would rather slice
// itself than run in one go.
//
// Size: the cores the device reports, less one for the main thread, at least 1 and at most 4. A phone reports 8 cores but only four of them are fast ones, and every worker holds its own copy of the
// painters and a canvas (a few tens of megabytes at most), so more than four would cost memory for no time.
// Workers are made when a task first needs one, never at load. A worker file is the same source in both ways the game is served: src/worker.js beside this file, or, in the build, the bundle
// that tools/build/build.mjs writes next to the game's (it defines __PD_WORKER__ as its name).
// A task that is no longer wanted: pass an AbortSignal; its promise rejects with an AbortError at once, a task still in the queue never starts and a running one has its result dropped.
import { TASKS } from './tasks.js';
import { probeMatches } from './atlas-task.js';

const ASKED = /[?&]workers=(\d+)(&|$)/.exec(location.search);   // ?workers=N sets the size (to measure the cap on a phone); ?workers=off turns the pool off
const SIZE = ASKED ? Math.max(+ASKED[1], 1) : Math.min(Math.max((navigator.hardwareConcurrency || 2) - 1, 1), 4);
let live = !/[?&]workers=off(&|$)/.test(location.search) && typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined';
const workers = [], queue = [];   // workers: { w, job }; queue: jobs not yet on a worker
let nextId = 1;
let canvasVerdict;

export const usesWorkers = () => live;

// Buildings and walls share one canvas comparison for the life of the pool.
export function workersDrawLikePage() {
  return canvasVerdict ??= live
    ? run('probe', {}).then(pixels => live && probeMatches(pixels), () => false)
    : Promise.resolve(false);
}

function fallback(job) {   // the same function on the main thread, one task per turn so that the page can breathe between them
  setTimeout(() => {
    if (job.done) return;
    try { settle(job, 'resolve', TASKS[job.name](job.payload).value); } catch (e) { settle(job, 'reject', e); }
  }, 0);
}
function settle(job, action, value) {
  if (job.done) return;
  job.done = true;
  if (job.abort) job.signal.removeEventListener('abort', job.abort);
  job[action](value);
}
function fail() {
  live = false;
  for (const slot of workers.splice(0)) {
    const job = slot.job;
    slot.job = null;
    slot.w.terminate();
    if (!job || job.done) continue;
    if (job.sentWithTransfer) settle(job, 'reject', new Error('Worker failed after taking ownership of task inputs'));
    else fallback(job);
  }
  for (const job of queue.splice(0)) fallback(job);
}
function spawn() {
  let w;
  try { w = new Worker(typeof __PD_WORKER__ !== 'undefined' ? new URL(__PD_WORKER__, import.meta.url) : new URL('./worker.js', import.meta.url), { type: 'module' }); } catch (e) { fail(); return null; }
  const slot = { w, job: null };
  w.onmessage = e => {
    const j = slot.job; slot.job = null;
    if (j && !j.done) {
      if (e.data.error) settle(j, 'reject', new Error(e.data.error));
      else settle(j, 'resolve', e.data.value);
    }
    pump();
  };
  w.onerror = e => { e.preventDefault(); fail(); };
  w.onmessageerror = fail;
  workers.push(slot);
  return slot;
}
function pump() {
  while (queue.length) {
    if (!live) { fallback(queue.shift()); continue; }
    const slot = workers.find(s => !s.job) || (workers.length < SIZE ? spawn() : null);
    if (!slot) { if (!live) continue; return; }
    const job = queue.shift();
    slot.job = job;
    try {
      slot.w.postMessage({ id: job.id, name: job.name, payload: job.payload }, job.transfer);
      job.sentWithTransfer = job.transfer.length > 0;
    }
    catch (error) { slot.job = null; settle(job, 'reject', error); }
  }
}

export function run(name, payload, transfer = [], signal = null, priority = 10) {
  return new Promise((resolve, reject) => {
    const job = { id: nextId++, name, payload, transfer, resolve, reject, signal, priority, done: false };
    if (signal) {
      job.abort = () => {
        const i = queue.indexOf(job);
        if (i >= 0) queue.splice(i, 1);
        settle(job, 'reject', new DOMException('aborted', 'AbortError'));
      };
      if (signal.aborted) return job.abort();
      signal.addEventListener('abort', job.abort, { once: true });
    }
    let at = queue.length;
    while (at > 0 && queue[at - 1].priority > priority) at--;
    queue.splice(at, 0, job);
    pump();
  });
}

// Boot-time loader for the build's binary data blobs. Runs (with top-level await) before the game modules.
// Each blob decodes to { globalName: value }; the values are put on window exactly like the old data scripts did.
// When the build converted the world tiles it also installs a fetch shim: requests for world/manifest.json and
// world/tiles/*.json are served from the .bin twin and decoded per tile, so streaming code keeps calling
// fetch(url).then(r => r.json()) unchanged.
import { decode, decodeSteps } from './decode.js';

// A file the game cannot start without is asked for again when it fails: one lost request on a phone's network used to leave the
// loading screen up for ever. The later tries go past the browser's cache, which may hold the failed answer.
const WAITS = [500, 1500, 4000];
export async function fetchAgain(ask, url, options, waits = WAITS) {
  for (let i = 0; ; i++) {
    let r, error;
    try { r = await ask(url, i ? { ...options, cache: 'reload' } : options); } catch (e) { error = e; }
    if (r?.ok) return r;
    if (i >= waits.length || options?.signal?.aborted) { if (error) throw error; return r; }
    await new Promise(next => setTimeout(next, waits[i]));
  }
}
// Still missing: the page is probably older than the release on the server, whose files have new names. A new page has the right
// ones. Once in a visit, and the mark stays: wiped at every start, it let the page load again for ever (src/loading-tips.js does the same for the game's script).
const ONCE = 'pd-boot-again';
function newPage() {
  try { if (sessionStorage.getItem(ONCE)) return; sessionStorage.setItem(ONCE, '1'); } catch { return; }
  location.reload();
}

export async function loadBlobs(base, blobs, opts = {}) {
  window.__pdStarted = true;   // the game's script is here: src/loading-tips.js has nothing to load again
  const get = async b => {
    const r = await fetchAgain(fetch, base + b.file);
    if (!r.ok) throw new Error('data blob ' + b.file + ': ' + r.status);
    Object.assign(window, decode(new Uint8Array(await r.arrayBuffer())));
  };
  try { await Promise.all(blobs.filter(b => !b.late).map(get)); } catch (e) { newPage(); throw e; }
  // late blobs (the far city) start downloading once the critical data is in, so they never compete with it.
  // main.js builds the far city when window.__pdLate resolves.
  const late = blobs.filter(b => b.late);
  if (late.length) window.__pdLate = Promise.all(late.map(get));
  if (opts.tiles) installTileShim(opts.worldHash, opts.compressedTiles);
}

function installTileShim(worldHash, compressedTiles) {
  let gzip = compressedTiles && typeof DecompressionStream === 'function';
  const orig = window.fetch.bind(window);
  const RE = /(^|\/)(world\/(?:manifest|tiles\/[^/?#]+))\.json(\?[^#]*)?(#.*)?$/;
  // Up to five requests can finish together on a fast road. Charge all
  // their decoding to one frame, including work before the first yield.
  const budget = { until: 0 };
  let nextFrame;
  function startSlice() {
    budget.until = performance.now() + 1.5;
    nextFrame = new Promise(resolve => {
      const resume = () => {
        clearTimeout(timer);
        cancelAnimationFrame(frame);
        nextFrame = null;
        resolve();
      };
      const frame = requestAnimationFrame(resume);
      const timer = setTimeout(resume, 100); // background tabs can stop rAF
    });
  }
  async function readTile(bytes) {
    if (!window.__pdHurry || window.__pdHurry()) return decode(bytes);
    const it = decodeSteps(bytes, 1.5, budget);
    for (;;) {
      if (window.__pdHurry()) {
        // A teleport or loading screen began while this tile was paused.
        let s;
        do { s = it.next(); } while (!s.done);
        return s.value;
      }
      if (!nextFrame) startSlice();
      if (performance.now() < budget.until) {
        const s = it.next();
        if (s.done) return s.value;
      }
      await nextFrame;
    }
  }
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : input && input.url ? input.url : String(input);
    if (!RE.test(url)) return orig(input, init);
    const bin = url.replace(/\.json(\?[^#]*)?(#.*)?$/, '.bin');
    // Keep unversioned URLs for older builds. Only the game's plain same-origin
    // requests can reuse cached data across releases that share the entire world.
    const reuse = worldHash && !init && typeof input === 'string' && new URL(bin, document.baseURI).origin === location.origin;
    const options = reuse ? { cache: 'force-cache' } : init;
    const suffix = reuse ? '?pd=' + worldHash : '';
    return (async () => {
      let r, bytes;
      if (gzip && reuse) {
        try {
          r = await orig(bin + '.gz' + suffix, options);
          if (!r.ok) throw Error('Missing tile');
          const body = r.headers.get('content-encoding') === 'gzip'
            ? r : new Response(r.body.pipeThrough(new DecompressionStream('gzip')));
          bytes = new Uint8Array(await body.arrayBuffer());
          if (bytes[0] !== 80 || bytes[1] !== 68 || bytes[2] !== 66 || bytes[3] !== 49) throw Error('Invalid tile');
        } catch {
          // Also covers rolling deployments and unsupported gzip streams.
          gzip = false;
          bytes = null;
        }
      }
      if (!bytes) {
        r = await fetchAgain(orig, bin + suffix, options);
        if (!r.ok) return r;
        bytes = new Uint8Array(await r.arrayBuffer());
      }
      const obj = await readTile(bytes);
      return { ok: true, status: 200, statusText: 'OK', url: r.url, headers: r.headers, redirected: false, type: r.type,
        json: () => Promise.resolve(obj), text: () => Promise.resolve(JSON.stringify(obj)), clone() { return this; } };
    })();
  };
}

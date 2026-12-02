import './diagnostics/gl-recorder.js';
import './shading.js';
import * as THREE from 'three';
import { QUALITY } from './mobile.js';
import { setCanvasRenderer } from './texture-engine.js';
// A lost GL context (a phone in the background, memory pressure) usually comes back within seconds and the game rebuilds what it needs (the handler in src/main.js).
// When it has not come back after 10 seconds with the page in view, the canvas is dead and nothing here can revive it, so this says so and offers a reload.
// It only watches: it never calls preventDefault and does nothing to the restore path. The card goes away by itself if the context does come back.
import { T } from './lang.js';

const WAIT_MS = 10000;
const watchedCanvases = new WeakSet();

export function watchGlContext(canvas) {
  if (watchedCanvases.has(canvas)) return;
  watchedCanvases.add(canvas);
  let lost = false, timer = 0, card = null;
  const hide = () => { clearTimeout(timer); timer = 0; if (card) { card.remove(); card = null; } };
  const show = () => {
    timer = 0;
    if (!lost || card || document.hidden) return;
    card = document.createElement('div');
    card.className = 'pd-gl-recovery';
    card.setAttribute('role', 'alert');
    const msg = document.createElement('span');
    msg.textContent = T('La grafica si è fermata. Ricarica la pagina per continuare.', 'The graphics stopped. Reload the page to keep playing.');
    const btn = document.createElement('button');
    btn.type = 'button'; btn.textContent = T('Ricarica', 'Reload');
    btn.addEventListener('click', () => location.reload());
    card.append(msg, btn);
    document.body.appendChild(card);
  };
  const arm = () => { clearTimeout(timer); timer = setTimeout(show, WAIT_MS); };
  canvas.addEventListener('webglcontextlost', () => { lost = true; arm(); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; hide(); });
  document.addEventListener('visibilitychange', () => { if (lost && !document.hidden && !card) arm(); });   // lost in the background: the wait starts when the player is back
}

let renderer;

export function getGameRenderer() {
  if (renderer) return renderer;
  const canvas = document.getElementById('view');
  // The browser composites this canvas under the HUD every frame. An opaque canvas is laid down without blending and nothing behind it is drawn; a canvas with alpha is blended over the page's background, all of it.
  // three asks for alpha: true whatever it is given (and keeps the picture opaque with a clear alpha of 1), so the context is made here, with the attributes three would ask for but alpha, and handed to it.
  // In the address: ?ctx=old is three's own context as before, for comparing; ?ctx=desync (desynchronized), ?ctx=hp and ?ctx=lp (powerPreference high-performance, low-power) are for measuring only. docs/PERF.md
  const ctxQ = (new URLSearchParams(location.search).get('ctx') || '').split(','), aaQ = new URLSearchParams(location.search).get('aa'), antialias = aaQ === '1';   // no MSAA on any device (measured 1 to 2.5 ms a frame on a phone); ?aa=1 turns it on, for comparison
  const context = ctxQ.includes('old') ? null : canvas.getContext('webgl2', { alpha: false, depth: true, stencil: false, antialias, premultipliedAlpha: true, preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: false,
    powerPreference: ctxQ.includes('hp') ? 'high-performance' : ctxQ.includes('lp') ? 'low-power' : 'default', desynchronized: ctxQ.includes('desync') });
  // No 3D at all: the browser has blocked WebGL for the site (after the graphics chip crashed or reset once, Chrome says "Web page caused context loss and was blocked"
  // until it is restarted) or the device has none. The loading screen says what to do instead of hanging.
  function noWebGL(e) {
    const el = document.getElementById('loading'), it = !/^en/i.test(navigator.language || '');
    if (el) {
      const message = document.createElement('div'), title = document.createElement('b');
      message.className = 'pd-loading-error';
      title.textContent = it ? 'Il browser ha bloccato la grafica 3D' : 'Your browser has blocked 3D graphics';
      const help = it ? "Chiudi del tutto il browser (tutte le finestre, o chiudi l'app) e riaprilo, poi torna su palermo-drive.it."
        : 'Close the browser completely (every window, or quit the app), reopen it and come back to palermo-drive.it.';
      message.append(title, document.createElement('br'), document.createElement('br'), help);
      el.replaceChildren(message);
    }
    throw e;
  }
  try { renderer = new THREE.WebGLRenderer(context ? { canvas, context, antialias } : { canvas, antialias }); }   // no WebGL 2: three says so itself
  catch (e) { noWebGL(e); }
  renderer.setPixelRatio(Math.min(devicePixelRatio, QUALITY.pixelRatio));
  // [perf pass] The production build defines __PD_PROD__: skipping the per-program compile/link status query lets the browser compile shaders in parallel.
  if (typeof __PD_PROD__ !== 'undefined') renderer.debug.checkShaderErrors = false;
  { const maxA = renderer.capabilities.getMaxAnisotropy(); renderer.capabilities.getMaxAnisotropy = () => Math.min(4, maxA); } // [perf pass] cap anisotropic filtering at 4x whatever the modules ask for, on every device // [perf pass] moves the pixel ratio up to the ceiling set in applySettings()
  setCanvasRenderer(renderer);   // (after the anisotropy cap above: the painted textures of the modules go up now)
  renderer.shadowMap.enabled = true;
  // PCFSoftShadowMap was folded into PCFShadowMap in r182 (PCFShadowMap is the soft one now). [perf pass]
  renderer.shadowMap.type = +THREE.REVISION >= 182 ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  return renderer;
}

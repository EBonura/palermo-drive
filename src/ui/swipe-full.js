import screenfull from 'screenfull';
// The title, rotate prompt and menu share one policy. Never request native
// fullscreen from resize or a timer: it needs the original user gesture.
import { T, onLang } from '../core/lang.js';
import { vp, onViewport } from '../core/viewport.js';

const root = document.documentElement;
const force = new URLSearchParams(location.search).has('swipefs');
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
const ios = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const native = !force && screenfull.isEnabled;
export const isFull = () => !!screenfull.isFullscreen;
export const canFull = force || (!installed && (native || ios));
let busy = false, attempted = false, failed = false, hint;
function changed() {
  if (isFull() && root.classList.contains('touch')) {
    try { screen.orientation?.lock?.('landscape')?.catch(()=>{}); } catch {}
  }
  hint?.sync();
  dispatchEvent(new Event('pd-fullscreen'));
}
screenfull.onchange?.(changed);

export async function fullscreen(toggle = true) {
  if (busy || !canFull) return;
  attempted = true;
  if (!isFull() && (!native || (ios && failed))) return hint?.open();
  busy = true;
  try {
    if (isFull()) {
      if (toggle) await screenfull.exit();
    } else await screenfull.request(root, {navigationUI:'hide'});
  } catch {
    failed = true;
    if (ios) hint?.open();
    else if (toggle) dispatchEvent(new CustomEvent('pd-toast', {detail: {text:T('Schermo intero non disponibile in questo browser', 'Fullscreen unavailable in this browser'), ms:2500}}));
  } finally { busy = false; }
}

export function setupSwipeFull(rotate) {
  rotate.addEventListener('click', () => { if (native) fullscreen(false); });
  // Respect an explicit exit. Resume and subsequent menu taps never force re-entry.
  addEventListener('pd-gesture', () => { if (!attempted && native) fullscreen(false); });
  if (!canFull || !(ios || force)) return;
  root.classList.add('pd-itab');
  const sheet = document.createElement('div');
  sheet.className = 'swf';
  sheet.hidden = true;
  sheet.innerHTML = `<div class="swf-in">
    <svg class="swf-arrow" viewBox="0 0 48 64" aria-hidden="true"><path d="M24 58V10M8 26 24 10l16 16" /></svg>
    <b class="swf-t"></b><span class="swf-s"></span>
    </div><button type="button" class="swf-no"></button>`;
  const text = () => {
    sheet.querySelector('.swf-t').textContent = T('Scorri in su per nascondere le barre', 'Swipe up to hide browser bars');
    sheet.querySelector('.swf-s').textContent = T('Per giocare senza barre, apri in Safari e scegli Condividi → Aggiungi alla schermata Home.', 'For a bar-free game, open in Safari and choose Share → Add to Home Screen.');
    sheet.querySelector('.swf-no').textContent = T('Continua', 'Continue');
  };
  text(); onLang(text);
  for (const t of ['touchstart','touchmove','touchend']) sheet.addEventListener(t,e=>e.stopPropagation(),{passive:true});
  document.body.appendChild(sheet);
  let timer, startHeight = 0, scrolled = false;
  function close(keepScroll = false) {
    clearTimeout(timer);
    sheet.hidden = true;
    scrolled = keepScroll && scrollY > 0;
    root.classList.toggle('pd-swipe', scrolled);
    if (!scrolled && scrollY) scrollTo(0,0);
  }
  function open() {
    if (vp.w <= vp.h || isFull()) return;
    attempted = true;
    close();
    startHeight = vp.h;
    root.classList.add('pd-swipe');
    sheet.hidden = false;
  }
  function sync() {
    const state = document.getElementById('pd-ui')?.dataset.st;
    if (vp.w <= vp.h || isFull()) {
      if (!sheet.hidden || scrolled) close();
      return;
    }
    if (state === 'play' || document.getElementById('loading')?.classList.contains('gone') === false) {
      if (!sheet.hidden) close(true);
      return;
    }
    if (!sheet.hidden && vp.h > startHeight + 12) close(true);
    if (!native && !attempted && state === 'title' && (force || vp.h < Math.min(screen.width,screen.height)-2)) open();
  }
  hint = {open, sync};
  sheet.querySelector('.swf-no').addEventListener('click', () => close());
  addEventListener('scroll', () => {
    if (sheet.hidden || scrollY < 24) return;
    clearTimeout(timer);
    timer = setTimeout(()=>close(true),350);
  },{passive:true});
  onViewport(sync);
  const watch = new MutationObserver(sync);
  const loading = document.getElementById('loading');
  if (loading) watch.observe(loading,{attributes:true,attributeFilter:['class']});
  addEventListener('pd-screen-state',sync);
}

// Full screen in an iPhone browser tab. An iPhone gives a page no full screen of its own (Element.requestFullscreen exists only for a <video>, WebKit bug 206854, and the
// system video player would take the touches and drop the HUD); what it does give is that the browser's bar slides away when the page is scrolled. So on an iPhone tab held
// sideways the page is made a little taller than the screen, and a sheet over the game asks for one swipe up: the page scrolls, the bar goes, the game has the whole screen.
// The game's layers are all fixed over the page (inset 0) and src/core/viewport.js measures the same kind of box, so they grow with the bar's going with no code of their own.
//
// The sheet shows only while the bar is there and the game is not being driven (title, menus, pause), never in the middle of a drive; "No mi siḍḍia" puts it away until the
// page is loaded again. If two swipes scroll the page and the screen does not grow (a browser inside another app that keeps its bar), it gives up by itself.
// Not on an iPad or Android (they have real full screen, src/ui/mobile.js), not once the game is pinned to the home screen. ?swipefs shows the sheet on any device (to look at it).
import { T, onLang } from '../core/lang.js';

export function setupSwipeFull() {
  const root = document.documentElement, force = new URLSearchParams(location.search).has('swipefs');
  const iPhone = /iP(hone|od)/.test(navigator.userAgent);
  const pinned = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
  const real = !!(root.requestFullscreen || root.webkitRequestFullscreen);
  if (!force && (!iPhone || pinned || real)) return;

  const sheet = document.createElement('div');
  sheet.className = 'swf'; sheet.hidden = true;
  sheet.innerHTML = `
    <div class="swf-in">
      <svg class="swf-arrow" viewBox="0 0 48 64" aria-hidden="true"><path d="M24 58V10M8 26 24 10l16 16" /></svg>
      <b class="swf-t"></b>
      <span class="swf-s"></span>
    </div>
    <button type="button" class="swf-no"></button>`;
  const text = () => {
    sheet.querySelector('.swf-t').textContent = T('A schermu sanu', 'Full screen');
    sheet.querySelector('.swf-s').textContent = T('Scorri verso l’alto', 'Swipe up');
    sheet.querySelector('.swf-no').textContent = T('No mi siḍḍia', 'No thanks');
  };
  text(); onLang(text);
  // the page lockdown of src/ui/mobile.js stops every touchmove on the document: these touches are the scroll, so they stay here
  for (const t of ['touchstart', 'touchmove', 'touchend']) sheet.addEventListener(t, e => e.stopPropagation(), { passive: true });

  let off = false, low = Infinity, swipedAt = 0, failed = 0;
  const landscape = () => innerWidth > innerHeight;
  const fullH = () => Math.min(screen.width, screen.height);
  // The bar is there while the page is no taller than the shortest it has been on its side. A page that fills the screen's short side has no bar whatever was seen before.
  function barShowing() {
    if (!landscape()) return false;
    const h = innerHeight;
    if (h < low) low = h;
    if (h >= fullH() - 1) return false;
    return h < low + 16;
  }
  const driving = () => document.getElementById('pd-ui')?.dataset.st === 'play';
  function sync() {
    const armed = !off && (force ? landscape() : barShowing());
    root.classList.toggle('pd-swipe', armed || (!off && landscape() && scrollY > 0));   // the page stays tall once scrolled, or the bar would come back
    const show = armed && !driving();
    if (show === !sheet.hidden) return;
    sheet.hidden = !show;
    if (show) { swipedAt = 0; if (scrollY) scrollTo(0, 0); }   // from the top again, so there is page left to swipe
  }
  function giveUp() { off = true; sheet.hidden = true; root.classList.remove('pd-swipe'); scrollTo(0, 0); }
  sheet.querySelector('.swf-no').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); giveUp(); });
  // a swipe that moved the page: the bar should be gone within a moment. If the screen is no bigger by then, this browser keeps its bar and the sheet would only be in the way
  addEventListener('scroll', () => {
    if (sheet.hidden || swipedAt || scrollY < 24) return;
    swipedAt = performance.now();
    setTimeout(() => {
      sync();
      if (force) giveUp();
      else if (!sheet.hidden) { if (++failed >= 2) giveUp(); else { swipedAt = 0; scrollTo(0, 0); } }   // twice with no gain: put away for good
    }, 900);
  }, { passive: true });
  addEventListener('orientationchange', () => { low = Infinity; scrollTo(0, 0); for (const ms of [0, 150, 500]) setTimeout(sync, ms); });
  addEventListener('resize', sync);
  if (window.visualViewport) visualViewport.addEventListener('resize', sync);
  setInterval(sync, 700);   // the game's state (title, pause, drive) has no event of its own here; cheap, and nothing runs once put away
  document.body.appendChild(sheet);
  sync();
}

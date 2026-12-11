// Full screen in an iPhone browser tab. An iPhone gives a page no full screen of its own (Element.requestFullscreen exists only for a <video>, WebKit bug 206854, and the
// system video player would take the touches and drop the HUD); what it does give is that the browser's bar slides away when the page is scrolled. So on an iPhone tab held
// sideways the page is made a little taller than the screen, and a sheet over the game asks for one swipe up: the page scrolls, the bar goes, the game has the whole screen.
// The game's layers are all fixed over the page (inset 0) and src/core/viewport.js measures the same kind of box, so they grow with the bar's going with no code of their own.
//
// The sheet shows only while the bar is there and the game is not being driven (title, menus, pause), never in the middle of a drive; "Lassa iri" puts it away until the
// page is loaded again. If a swipe scrolls the page and the screen does not grow (Chrome may hide its bar without resizing the page; a browser inside another app may keep it), the sheet stays away until the phone is turned.
// Not on an iPad or Android (they have real full screen, src/ui/mobile.js), not once the game is pinned to the home screen. ?swipefs shows the sheet on any device (to look at it).
import { T, onLang } from '../core/lang.js';

export function setupSwipeFull() {
  const root = document.documentElement, force = new URLSearchParams(location.search).has('swipefs');
  const iPhone = /iP(hone|od)/.test(navigator.userAgent);
  const pinned = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
  const real = !!(root.requestFullscreen || root.webkitRequestFullscreen);
  if (!force && (!iPhone || pinned || real)) return;

  root.classList.add('pd-itab');   // an iPhone tab: what shows of the page beside the game (Chrome leaves a strip on the notch side) is dark, like the phone's frame (src/mobile.css)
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
    sheet.querySelector('.swf-no').textContent = T('Lassa iri', 'No thanks');
  };
  text(); onLang(text);
  // the page lockdown of src/ui/mobile.js stops every touchmove on the document: these touches are the scroll, so they stay here
  for (const t of ['touchstart', 'touchmove', 'touchend']) sheet.addEventListener(t, e => e.stopPropagation(), { passive: true });

  let off = false, low = Infinity, swipedAt = 0, blind = false;
  const other = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(navigator.userAgent);   // Chrome and the rest on an iPhone: the same engine in their own frame
  const landscape = () => innerWidth > innerHeight;
  const fullH = () => Math.min(screen.width, screen.height);
  // The bar is there while the page is no taller than the shortest it has been on its side. A page that fills the screen's short side has no bar whatever was seen before.
  function barShowing() {
    if (!landscape()) return false;
    const h = innerHeight;
    if (h < low) low = h;
    // Chrome on an iPhone may size the page as if its bar were away while the bar still shows, and may not resize it when the bar goes: there the only sign is the page not yet scrolled
    if (h >= fullH() - 1) return other && scrollY < 24;
    return h < low + 16;
  }
  const driving = () => document.getElementById('pd-ui')?.dataset.st === 'play';
  function sync() {
    const armed = !off && !blind && (force ? landscape() : barShowing());
    root.classList.toggle('pd-swipe', armed || (!off && landscape() && scrollY > 0));   // the page stays tall once scrolled, or the bar would come back
    const show = armed && !driving();
    if (show === !sheet.hidden) return;
    sheet.hidden = !show;
    if (show) { swipedAt = 0; if (scrollY) scrollTo(0, 0); }   // from the top again, so there is page left to swipe
  }
  function giveUp() { off = true; sheet.hidden = true; root.classList.remove('pd-swipe'); scrollTo(0, 0); }
  sheet.querySelector('.swf-no').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); giveUp(); });
  // a swipe that moved the page: the bar should be gone within a moment
  addEventListener('scroll', () => {
    if (sheet.hidden || swipedAt || scrollY < 24) return;
    swipedAt = performance.now();
    setTimeout(() => {
      sync();
      if (force) giveUp();
      else if (!sheet.hidden) { blind = true; sync(); }   // the page moved and is no bigger: the bar may have gone all the same (Chrome), so the page stays where it is and the sheet stays away until the phone is turned
    }, 900);
  }, { passive: true });
  addEventListener('orientationchange', () => { low = Infinity; blind = false; scrollTo(0, 0); for (const ms of [0, 150, 500]) setTimeout(sync, ms); });
  addEventListener('resize', sync);
  if (window.visualViewport) visualViewport.addEventListener('resize', sync);
  setInterval(sync, 700);   // the game's state (title, pause, drive) has no event of its own here; cheap, and nothing runs once put away
  document.body.appendChild(sheet);
  sync();
  // ?swfdebug: what the browser reports, on screen, for a screenshot from a real phone before and after the swipe
  if (new URLSearchParams(location.search).has('swfdebug')) {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:max(6px,env(safe-area-inset-left));top:40%;z-index:1003;pointer-events:none;font:11px/1.35 ui-monospace,monospace;color:#0f0;background:rgba(0,0,0,.7);padding:4px 6px;white-space:pre';
    document.body.appendChild(d);
    const vv = window.visualViewport;
    setInterval(() => {
      d.textContent = `${(navigator.userAgent.match(/CriOS|FxiOS|EdgiOS|DuckDuckGo|Version\/[\d.]+/) || ['?'])[0]} iOS ${(navigator.userAgent.match(/OS ([\d_]+)/) || [])[1] || '?'}\ninner ${innerWidth}x${innerHeight}  vv ${vv ? Math.round(vv.width) + 'x' + Math.round(vv.height) + ' top ' + Math.round(vv.offsetTop) : '-'}\nclient ${root.clientWidth}x${root.clientHeight}  screen ${screen.width}x${screen.height}\nscrollY ${Math.round(scrollY)}  low ${low}  bar ${barShowing()}  blind ${blind}  off ${off}\nclass ${root.classList.contains('pd-swipe') ? 'pd-swipe' : '-'}  sheet ${sheet.hidden ? 'hidden' : 'shown'}`;
    }, 300);
  }
}

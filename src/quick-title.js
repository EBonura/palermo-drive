// The title screen, up while the city is still being built. It sits inside #loading with the real title's logo, line and credit, over a film of the same flyover
// the real title shows (assets/ui/title/flyover.mp4, 20 s from the start of src/ui.js's path). When main.js lifts #loading, the live camera carries on from the
// film's current second, and the real title (with its radio, buttons and "tap to start") is under it. Links that skip the title keep the plain loading screen.
import './viewport.js';   // --ui-z, --vh, --vw: the title is laid out on the same virtual screen as the menus
import { logoSVG, SPLASH, TAGLINE, BY } from './logo.js';

const q = new URLSearchParams(location.search), box = document.getElementById('loading');
if (box && !['spot', 'campos', 'debug', 'play', 'bench', 'clean'].some(k => q.has(k))) {
  let lang = 'it';
  try { lang = JSON.parse(localStorage.getItem('palermoDrive.settings.v1') || 'null')?.lang || lang; } catch (e) { /* storage unavailable: Italian */ }
  lang = q.get('lang') || lang;
  const film = document.createElement('video');
  film.muted = true; film.playsInline = true; film.autoplay = true; film.disablePictureInPicture = true;
  film.poster = 'assets/ui/title/flyover.jpg'; film.src = 'assets/ui/title/flyover.mp4';
  const ui = document.createElement('div');
  ui.className = 'qt-ui';
  ui.innerHTML = `<div class="pd-scrim"></div><section class="pd-screen pd-s-title on"><div class="pd-logo">${logoSVG('q')}${SPLASH}</div>
    ${TAGLINE}${BY}<div class="pd-tap">${lang === 'en' ? 'Building Palermo…' : 'Costruendo Palermo…'}</div></section>`;
  box.classList.add('qt');
  box.replaceChildren(film, ui);
  film.play?.()?.catch(() => { /* autoplay refused (an iPhone saving power): the first frame stays */ });
}

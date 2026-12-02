import messages from '../../assets/ui/menu-messages.json' with { type: 'json' };
import { getLang, one } from '../lang.js';
import { mainMenuMarkup } from './menu.js';

const script = document.querySelector('script[data-game-entry]');
const loading = document.getElementById('loading');
const runtime = () => import(new URL(script.dataset.gameEntry, document.baseURI).href);
const query = new URLSearchParams(location.search);

// Diagnostic and direct gameplay links retain their existing entry points.
if ([...query.keys()].some(key => !['lang', 'touch', 'p2p', 'fixres'].includes(key))) {
  import(new URL(script.dataset.loadingTips, document.baseURI).href);
  await runtime();
} else {
  const frame = document.createElement('div');
  frame.id = 'pd-uiframe';
  const menu = document.createElement('main');
  menu.id = 'pd-ui';
  menu.dataset.screen = 'menu';
  menu.dataset.st = 'title';
  const screen = document.createElement('section');
  screen.className = 'pd-screen pd-s-menu on';
  screen.innerHTML = mainMenuMarkup(key => `<span class="pd-in" data-k="${key}"></span>`);
  for (const element of screen.querySelectorAll('[data-k]')) element.textContent = one(messages[element.dataset.k]);
  screen.querySelector('[data-garage]').hidden = false;
  menu.append(screen);
  frame.append(menu);
  document.documentElement.classList.add('pd-title');
  loading.style.display = 'none';
  document.body.append(frame);

  screen.addEventListener('click', async event => {
    const button = event.target.closest('button[data-do]');
    if (!button) return;
    document.body.dataset.startScreen = button.dataset.do === 'drive' ? 'welcome' : button.dataset.do;
    frame.remove();
    loading.style.removeProperty('display');
    import(new URL(script.dataset.loadingTips, document.baseURI).href);
    try { await runtime(); }
    catch (error) {
      console.error('[startup] game could not load', error);
      loading.textContent = getLang() === 'en' ? 'Reload the page to try again.' : 'Ricarica la pagina per riprovare.';
    } finally { delete document.body.dataset.startScreen; }
  });
}

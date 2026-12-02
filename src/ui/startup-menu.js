import messages from '../../assets/ui/menu-messages.json' with { type: 'json' };
import { getLang, one } from '../lang.js';
import { mainMenuMarkup } from './menu.js';

const script = document.querySelector('script[data-game-entry]');
const loading = document.getElementById('loading');
const query = new URLSearchParams(location.search);

function loadGame() {
  const critical = document.getElementById('pd-game-preloads');
  document.head.append(critical.content);
  critical.remove();
  import(new URL(script.dataset.loadingTips, document.baseURI).href).catch(() => {});
  return import(new URL(script.dataset.gameEntry, document.baseURI).href);
}

// Diagnostic and direct gameplay links retain their existing entry points.
if ([...query.keys()].some(key => !['lang', 'touch', 'p2p', 'fixres'].includes(key))) {
  await loadGame();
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
  function localizeMenu() {
    for (const element of screen.querySelectorAll('[data-k]')) element.textContent = one(messages[element.dataset.k]);
  }
  localizeMenu();
  screen.querySelector('[data-garage]').hidden = false;
  menu.append(screen);
  frame.append(menu);
  document.documentElement.classList.add('pd-title');
  loading.hidden = true;
  document.body.append(frame);

  async function openRuntime(action) {
    document.body.dataset.startScreen = action === 'drive' ? 'welcome' : action;
    frame.remove();
    loading.hidden = false;
    try { await loadGame(); }
    catch (error) {
      console.error('[startup] game could not load', error);
      loading.textContent = getLang() === 'en' ? 'Reload the page to try again.' : 'Ricarica la pagina per riprovare.';
    } finally { delete document.body.dataset.startScreen; }
  }

  let openingOptions = false;
  screen.addEventListener('click', async event => {
    const button = event.target.closest('button[data-do]');
    if (!button) return;
    if (button.dataset.do !== 'options') return void openRuntime(button.dataset.do);
    if (openingOptions) return;
    openingOptions = true;
    const restoreMenu = () => {
      localizeMenu();
      menu.dataset.screen = 'menu';
      screen.inert = false;
      screen.classList.add('on');
      button.focus({ preventScroll: true });
    };
    try {
      const { openStartupOptions } = await import('./startup-options.js');
      if (!frame.isConnected) return;
      screen.classList.remove('on');
      screen.inert = true;
      menu.dataset.screen = 'options';
      openStartupOptions({ host: menu, onRuntime: () => openRuntime('options'), onBack: restoreMenu });
    } catch (error) {
      console.error('[startup] settings could not load', error);
      if (frame.isConnected) restoreMenu();
    } finally { openingOptions = false; }
  });
}

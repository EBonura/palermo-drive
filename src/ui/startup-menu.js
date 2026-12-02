import messages from '../../assets/ui/menu-messages.json' with { type: 'json' };
import { getLang, one } from '../lang.js';
import { createScreenGate, sharedResources } from '../resource-manager.js';
import { directionKeys, mainMenuMarkup, MENU_KEYS, moveMenuFocus, visibleControls } from './menu.js';

const script = document.querySelector('script[data-game-entry]');
const loading = document.getElementById('loading');
const query = new URLSearchParams(location.search);

function loadGame() {
  const critical = document.getElementById('pd-game-preloads');
  if (critical) {
    document.head.append(critical.content);
    critical.remove();
  }
  const styles = sharedResources.ensureFeatureStyles('runtime').catch(() => {});
  import(new URL(script.dataset.loadingTips, document.baseURI).href).catch(() => {});
  return Promise.all([styles, import(new URL(script.dataset.gameEntry, document.baseURI).href)]);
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

  const listeners = new AbortController();
  const { signal } = listeners;
  const gate = createScreenGate();
  const attachGamepad = async () => {
    const { setupGamepad } = await import('../gamepad.js');
    if (!signal.aborted) setupGamepad({ game: { state: 'title' } });
  };
  addEventListener('gamepadconnected', attachGamepad, { once: true, signal });
  if ([...(navigator.getGamepads?.() || [])].some(pad => pad?.connected)) void attachGamepad();

  let garageEntry, driveEntry, opening = false, openingRuntime = false;
  addEventListener('keydown', event => {
    if (screen.inert || opening || event.ctrlKey || event.metaKey || event.altKey) return;
    const action = MENU_KEYS[event.code];
    if (Object.hasOwn(directionKeys, action)) {
      event.preventDefault();
      document.documentElement.classList.add('pd-kb');
      moveMenuFocus(action, visibleControls(screen, '[data-nav]'));
    } else if (action === 'ok' && !event.repeat && event.target === window && screen.contains(document.activeElement)) {
      event.preventDefault();
      document.activeElement.click();
    }
  }, { signal });
  addEventListener('pointerdown', () => {
    if (!screen.inert) document.documentElement.classList.remove('pd-kb');
  }, { capture: true, signal });

  async function openRuntime(action) {
    if (openingRuntime) return;
    openingRuntime = true;
    gate.cancel();
    listeners.abort();
    driveEntry?.dispose();
    driveEntry = null;
    garageEntry?.dispose();
    garageEntry = null;
    if (action) document.body.dataset.startScreen = action;
    frame.remove();
    loading.hidden = false;
    try { await loadGame(); }
    catch (error) {
      console.error('[startup] game could not load', error);
      loading.textContent = getLang() === 'en' ? 'Reload the page to try again.' : 'Ricarica la pagina per riprovare.';
    } finally { delete document.body.dataset.startScreen; }
  }

  async function openGarage({ button, driver = false, onBack }) {
    const op = gate.begin();
    const { createGarageEntry } = await import('../vehicles/garage-entry.js');
    if (!op.isCurrent() || !frame.isConnected) return;
    garageEntry ??= await createGarageEntry({ host: menu, button: button || screen.querySelector('[data-garage]'), onBack });
    if (!op.isCurrent() || !frame.isConnected) return;
    await garageEntry.open({ driver, onBack });
  }

  screen.addEventListener('click', async event => {
    const button = event.target.closest('button[data-do]');
    if (!button || opening || openingRuntime) return;
    const restoreMenu = () => {
      driveEntry = null;
      localizeMenu();
      menu.dataset.screen = 'menu';
      screen.inert = false;
      screen.classList.add('on');
      button.focus({ preventScroll: true });
    };
    const action = button.dataset.do;
    if (action === 'drive') {
      opening = true;
      const op = gate.begin();
      try {
        const { openStartupDrive } = await import('./startup-drive.js');
        if (!op.isCurrent() || !frame.isConnected) return;
        screen.classList.remove('on');
        screen.inert = true;
        driveEntry = openStartupDrive({
          host: menu,
          onBack: restoreMenu,
          onGarage: ({ driver, onReturn }) => openGarage({ button: screen.querySelector('[data-garage]'), driver, onBack: onReturn }),
          onLaunch: () => void openRuntime(''),
        });
      } catch (error) {
        console.error('[startup] drive flow could not load', error);
        if (frame.isConnected) restoreMenu();
        await openRuntime('welcome');
      } finally { opening = false; }
      return;
    }
    if (action === 'garage') {
      opening = true;
      try {
        screen.classList.remove('on');
        screen.inert = true;
        await openGarage({ button, driver: false, onBack: restoreMenu });
      } catch (error) {
        console.error('[startup] standalone garage could not load', error);
        if (frame.isConnected) restoreMenu();
        await openRuntime('garage');
      } finally { opening = false; }
      return;
    }
    if (action === 'options') {
      opening = true;
      const op = gate.begin();
      try {
        const { openStartupOptions } = await import('./startup-options.js');
        if (!op.isCurrent() || !frame.isConnected) return;
        screen.classList.remove('on');
        screen.inert = true;
        menu.dataset.screen = 'options';
        openStartupOptions({ host: menu, onRuntime: () => openRuntime('options'), onBack: restoreMenu });
      } catch (error) {
        console.error('[startup] settings could not load', error);
        if (frame.isConnected) restoreMenu();
      } finally { opening = false; }
      return;
    }
    void openRuntime(action);
  });
}

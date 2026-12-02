import '../audio-recover.js';
import { getGameRenderer, watchGlContext } from '../glcontext.js';
import { setupGamepad } from '../gamepad.js';
import { getLang } from '../lang.js';
import { sharedResources } from '../resource-manager.js';
import { transition } from '../transition.js';
import { garagePanelMarkup, MENU_KEYS, moveMenuFocus, visibleControls } from '../ui/menu.js';
import { readSavedSettings } from '../ui/settings.js';
import { vp } from '../viewport.js';
import { createGarageScene, prepareGarageRoom } from './garage-scene.js';
import { setupGarageUI } from './garage-ui.js';
import { getPlayerVehicleAudio } from './vehicle-audio.js';
import { buildVehicleModel } from './vehicle-models.js';

export async function createGarageEntry({ host, button, onBack }) {
  await Promise.all([sharedResources.ensureFeatureStyles('garage'), prepareGarageRoom()]);
  const renderer = getGameRenderer();
  watchGlContext(renderer.domElement);
  const audio = getPlayerVehicleAudio();
  const game = { state: 'title', garage: null };
  setupGamepad({ game });
  const garage = createGarageScene({ renderer, vehicle: { buildVehicleModel, audio }, game });
  const scrim = document.createElement('div');
  scrim.className = 'pd-scrim';
  scrim.hidden = true;
  const screen = document.createElement('section');
  screen.className = 'pd-screen pd-s-garage';
  screen.dataset.name = 'garage';
  screen.hidden = true;
  screen.innerHTML = garagePanelMarkup;
  host.prepend(scrim);
  host.append(screen);

  const listeners = new AbortController();
  const options = { capture: true, signal: listeners.signal };
  let busy = false, previous = 0, width = 0, height = 0;
  let activeBack = onBack;
  const ui = setupGarageUI({ screen, button, scene: garage, getLang, onExit: close });
  function draw(now) {
    if (width !== vp.w || height !== vp.h) {
      width = vp.w; height = vp.h;
      renderer.setSize(width, height, false);
    }
    const dt = previous ? Math.min((now - previous) / 1000, 0.05) : 0.016;
    previous = now;
    garage.frame(dt, now / 1000);
    ui.tick(dt);
    renderer.render(garage.scene, garage.camera);
  }
  function stop() {
    if (screen.hidden) return;
    renderer.setAnimationLoop(null);
    ui.leave();
    screen.classList.remove('on');
    screen.hidden = scrim.hidden = renderer.domElement.hidden = true;
  }
  async function close() {
    if (busy) return;
    busy = true;
    try { await transition(() => { stop(); activeBack?.(); }); }
    finally { busy = false; }
  }
  addEventListener('keydown', event => {
    if (screen.hidden || event.target?.tagName === 'INPUT' || event.ctrlKey || event.metaKey || event.altKey) return;
    const action = MENU_KEYS[event.code];
    if (!action) return;
    event.preventDefault();
    document.documentElement.classList.add('pd-kb');
    if (busy) return;
    if (action === 'back' && !event.repeat) { if (!ui.back()) void close(); }
    else if (action === 'ok' && !event.repeat && screen.contains(document.activeElement)) document.activeElement.click();
    else if (action !== 'ok' && action !== 'back' && action !== 'pause') moveMenuFocus(action, visibleControls(screen, '[data-nav]'));
  }, options);
  addEventListener('pointerdown', () => {
    if (!screen.hidden) document.documentElement.classList.remove('pd-kb');
  }, options);
  addEventListener('pd-lang', ui.applyLang, { signal: listeners.signal });
  return {
    async open({ driver = false, onBack: nextBack } = {}) {
      busy = true;
      activeBack = nextBack || onBack;
      try {
        await transition(() => {
          host.dataset.screen = 'garage';
          screen.hidden = scrim.hidden = renderer.domElement.hidden = false;
          screen.classList.add('on');
          audio.setVolume(readSavedSettings()?.volume ?? 0.8);
          if (navigator.userActivation?.isActive) audio.gesture();
          if (driver) ui.driverNext?.();
          ui.enter();
          previous = 0;
          draw(performance.now());
          renderer.setAnimationLoop(draw);
          ui.focusEl()?.focus({ preventScroll: true });
        });
      } catch (error) {
        stop();
        throw error;
      } finally { busy = false; }
    },
    dispose() {
      stop();
      renderer.domElement.hidden = false;
      listeners.abort();
      ui.dispose();
      scrim.remove();
      screen.remove();
    },
  };
}

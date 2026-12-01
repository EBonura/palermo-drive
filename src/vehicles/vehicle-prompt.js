import { Component } from '../ui/components.js';

// The contextual action is a button so pointer, touch and keyboard use the
// same interaction. It lives in the HUD and never takes focus by itself.
const NAMES = {
  panda: 'Panda', punto: 'Punto', smart: 'Smart', taxi: 'Taxi',
  vespa: 'Vespa', vespaB: 'Vespa', scooter: 'Scooter', motorino: 'Motorino',
  bus: 'Autobus', teamBus: 'Bus della squadra', van: 'Furgone',
  calessino: 'Calessino', lapa50: 'Lapa 50', tascia: 'Tascia', apetaxi: 'Ape Taxi',
  apePick: 'Ape Pick-up', apeCrate: 'Ape', apeFrutta: 'Ape Frutta',
  apeSfincione: 'Ape Sfincione', apeFood: 'Ape', apePol: 'Ape della polizia',
  carrozzaTour: 'Carrozza', carretto: 'Carretto', polizia: 'Polizia', carab: 'Carabinieri',
};
const ENGLISH = { bus: 'Bus', teamBus: 'Team bus', van: 'Van', carrozzaTour: 'Carriage', carretto: 'Cart' };

export function createVehiclePrompt({ parent, onUse, language, isTouch }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pd-context';
  button.tabIndex = -1;
  button.innerHTML = '<span class="pd-context-copy"><strong></strong><small></small></span><kbd aria-hidden="true">E</kbd><span class="pd-context-arrow" aria-hidden="true">›</span>';
  const action = button.querySelector('strong'), title = button.querySelector('small'), key = button.querySelector('kbd');

  const root = new Component(button);
  const keyBadge = new Component(key);

  let previous = null, previousLanguage, previousTouch, pressed = null;
  let lastVisible = false, lastLabel = '', lastModel = '', lastKeyLabel = 'E', lastAriaLabel = '';

  root
    .listen('pointerdown', () => { pressed = previous; })
    .listen('pointercancel', () => { pressed = null; })
    .listen('click', e => {
      const chosen = e.detail ? pressed : previous;
      pressed = null;
      if (chosen && chosen === previous) onUse(chosen);
    })
    .mount(parent);

  return {
    show(info) {
      const english = language() === 'en', touch = isTouch();
      if (info === previous && english === previousLanguage && touch === previousTouch) return;
      previous = info; previousLanguage = english; previousTouch = touch;

      const visible = !!info;
      if (visible !== lastVisible) {
        lastVisible = visible;
        root.setState(visible ? 'visible' : null);
        button.tabIndex = visible ? 0 : -1;
      }
      if (!visible) return;

      const customAction = english ? (info.actionLabelEn ?? info.actionLabel) : (info.actionLabelIt ?? info.actionLabel);
      const label = customAction || (info.recover ? (english ? 'Get in' : 'Acchiana') : (english ? 'Steal vehicle' : 'Futti a machina'));
      const customSubtitle = english ? (info.subtitleEn ?? info.subtitle) : (info.subtitleIt ?? info.subtitle);
      const model = customSubtitle !== undefined
        ? customSubtitle
        : ((english && ENGLISH[info.model]) || NAMES[info.model] || (info.model ? info.model.replace(/([a-z])([A-Z])/g, '$1 $2') : english ? 'Nearby vehicle' : 'Mezzo vicino'));
      const keyText = info.keyLabel || 'E';
      const ariaLabel = model ? `${label}: ${model}` : label;

      if (label !== lastLabel) {
        lastLabel = label;
        action.textContent = label;
      }
      if (model !== lastModel) {
        lastModel = model;
        title.textContent = model;
      }
      if (keyText !== lastKeyLabel) {
        lastKeyLabel = keyText;
        key.textContent = keyText;
      }
      keyBadge.setVisible(!touch);
      if (ariaLabel !== lastAriaLabel) {
        lastAriaLabel = ariaLabel;
        button.setAttribute('aria-label', ariaLabel);
      }
    },
    destroy() {
      keyBadge.destroy();
      root.destroy();
    },
  };
}

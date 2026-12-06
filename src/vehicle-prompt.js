// The contextual action is a button so pointer, touch and keyboard use the
// same interaction. It lives in the HUD and never takes focus by itself.
const NAMES = {
  panda: 'Panda', punto: 'Punto', smart: 'Smart', taxi: 'Taxi',
  vespa: 'Vispinu', vespaB: 'Vispinu', scooter: 'Scooter', motorino: 'Motorino',
  bus: 'Autobus', busOld: 'Autobus', teamBus: 'Bus della squadra', van: 'Furgone',
  calessino: 'Calessino', lapa50: 'Lapa 50', tascia: 'Tascia', apetaxi: 'Ape Taxi',
  ape: 'Ape', monopattino: 'Monopattino', apePick: 'Ape Pick-up', apeCrate: 'Ape', apeFrutta: 'Ape Frutta',
  apeSfincione: 'Ape Sfincione', apeFood: 'Ape', apePol: 'Ape della polizia',
  bummularu: 'Bummularu', bummularuB: 'Bummularu', apeBummuli: 'Ape dû gassu',
  carrozzaTour: 'Carrozza', carretto: 'Carretto', polizia: 'Polizia', carab: 'Carabinieri',
};
const ENGLISH = { bus: 'Bus', busOld: 'Bus', teamBus: 'Team bus', van: 'Van', carrozzaTour: 'Carriage', carretto: 'Cart' };

export function createVehiclePrompt({ parent, onUse, language, isTouch }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pd-context';
  button.tabIndex = -1;
  button.innerHTML = '<span class="pd-context-copy"><strong></strong><small></small></span><i class="pdk" data-k="LB"></i><kbd class="pd-nokey" aria-hidden="true">E</kbd><span class="pd-context-arrow" aria-hidden="true">›</span>';
  const action = button.querySelector('strong'), title = button.querySelector('small'), key = button.querySelector('kbd');
  let previous = null, previousLanguage, previousTouch, pressed = null;
  button.addEventListener('pointerdown', () => { pressed = previous; });
  button.addEventListener('pointercancel', () => { pressed = null; });
  button.addEventListener('click', e => {
    const chosen = e.detail ? pressed : previous;
    pressed = null;
    if (chosen && chosen === previous) onUse();
  });
  parent.appendChild(button);
  return {
    el: button,
    show(info) {
      const english = language() === 'en', touch = isTouch();
      if (info === previous && english === previousLanguage && touch === previousTouch) return;
      previous = info; previousLanguage = english; previousTouch = touch;
      button.classList.toggle('is-visible', !!info);
      button.tabIndex = info ? 0 : -1;
      if (!info) return;
      const label = info.recover ? (english ? 'Get in' : 'Acchiana') : touch ? (english ? 'Steal' : 'Futti') : (english ? 'Steal vehicle' : 'Futti a màchina');   // short on the touch pad
      const model = (english && ENGLISH[info.model]) || NAMES[info.model] || (info.model ? info.model.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()) : english ? 'Nearby vehicle' : 'Mezzo vicino');
      action.textContent = label;
      title.textContent = model;
      key.hidden = touch;
      button.setAttribute('aria-label', `${label}: ${model}`);
    },
  };
}

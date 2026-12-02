import messages from '../../assets/ui/menu-messages.json' with { type: 'json' };
import { getLang, one, setLang } from '../lang.js';
import { Component, UI, actionMarkup } from './components.js';
import { DEFAULT_SETTINGS, OPTS, OPT_TABS, applyStoredSettings, bindSettingRows, readSavedSettings, saveSettings, settingRowMarkup } from './settings.js';

const runtimeOptions = new Set(['radio', 'radioStation', 'timeNow']);
const options = OPTS.filter(option => !runtimeOptions.has(option.key));
const optionByKey = new Map(options.map(option => [option.key, option]));
const label = key => `<span class="pd-in" data-k="${key}"></span>`;
let lastTab = OPT_TABS[0][0];

export function openStartupOptions({ host, onBack, onRuntime }) {
  const saved = readSavedSettings();
  const settings = { ...DEFAULT_SETTINGS };
  const livery = applyStoredSettings(settings, saved, new URLSearchParams(location.search));
  const screen = document.createElement('section');
  screen.className = 'pd-screen pd-s-options on pd-kb';
  screen.dataset.name = 'options';
  screen.setAttribute('aria-labelledby', 'pd-startup-options-title');
  const row = option => settingRowMarkup(option, option.type === 'slider' ? { control: '' } : {});
  screen.innerHTML = `<div class="pd-card">
    <div class="pd-head"><h2 class="pd-h" id="pd-startup-options-title" data-k="options"></h2></div>
    <div class="pd-otabs" role="tablist">${OPT_TABS.map(([id, title]) =>
      `<button class="pd-otab" id="pd-startup-tab-${id}" data-tab="${id}" role="tab" type="button" aria-controls="pd-startup-panel-${id}">${label(title)}</button>`).join('')}</div>
    <div class="pd-grid">${OPT_TABS.map(([id]) =>
      `<div class="pd-tabp" id="pd-startup-panel-${id}" data-tab="${id}" role="tabpanel" aria-labelledby="pd-startup-tab-${id}">${options.filter(option => (option.tab ?? 'more') === id).map(row).join('')}</div>`).join('')}</div>
    <div class="pd-actions">
      ${actionMarkup('', 'data-do="back"', label('back'))}
      ${actionMarkup('', 'data-do="runtimeOptions"', '<span class="pd-in" data-runtime-options></span>')}
    </div>
  </div>`;

  const view = new Component(screen);
  for (const option of options) {
    if (option.type !== 'slider') continue;
    const element = screen.querySelector(`[data-opt="${option.key}"]`);
    const caption = element.querySelector('[data-k]');
    caption.id = `pd-startup-label-${option.key}`;
    const slider = UI.slider(option);
    slider.element.setAttribute('aria-labelledby', caption.id);
    slider.mount(element);
  }
  const sync = bindSettingRows(screen, options, option => option.key === 'lang' ? getLang() : settings[option.key]);
  function localize() {
    for (const element of screen.querySelectorAll('[data-k]')) element.textContent = one(messages[element.dataset.k]);
    screen.querySelector('[data-runtime-options]').textContent = one(['Tutte le opzioni', 'All settings']);
  }
  function setOption(key, value) {
    if (key === 'lang') { setLang(value); localize(); }
    else settings[key] = value;
    saveSettings({ ...saved, ...settings }, getLang(), livery);
    sync();
  }

  const tabs = [...screen.querySelectorAll('[role=tab]')], panels = [...screen.querySelectorAll('[role=tabpanel]')];
  const grid = screen.querySelector('.pd-grid');
  function selectTab(id) {
    lastTab = id;
    for (const tab of tabs) {
      const active = tab.dataset.tab === id;
      tab.tabIndex = active ? 0 : -1;
      tab.setAttribute('aria-selected', String(active));
    }
    for (const panel of panels) panel.classList.toggle('on', panel.dataset.tab === id);
    grid.scrollTop = 0;
  }

  const close = () => { view.destroy(); screen.remove(); };
  const leave = callback => { close(); callback?.(); };
  view.listen('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.do === 'back') return leave(onBack);
    if (button.dataset.do === 'runtimeOptions') return leave(onRuntime);
    if (button.dataset.tab) return selectTab(button.dataset.tab);
    if (button.dataset.v === undefined) return;
    const option = optionByKey.get(button.closest('[data-opt]').dataset.opt);
    const value = typeof option.vals[0][0] === 'number' ? Number(button.dataset.v) : button.dataset.v;
    setOption(option.key, value);
  });
  view.listen('input', ({ target }) => {
    if (target.type === 'range') setOption(target.closest('[data-opt]').dataset.opt, target.valueAsNumber);
  });
  view.listen('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) leave(onBack);
      return;
    }
    const index = tabs.indexOf(event.target);
    if (index < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
      : (index + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
    selectTab(tabs[next].dataset.tab);
    tabs[next].focus({ preventScroll: true });
  });

  localize();
  selectTab(lastTab);
  sync();
  view.mount(host);
  tabs.find(tab => tab.dataset.tab === lastTab).focus({ preventScroll: true });
  return close;
}

import STATIONS from '../../assets/audio/radio-stations.json' with { type: 'json' };
import { setPressed, setText } from './components.js';

const SETTINGS_KEY = 'palermoDrive.settings.v1';
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const DEFAULT_SETTINGS = Object.freeze({ quality: 'high', drawDistance: 1, volume: 0.8, units: 'kmh', camera: 0 });

export function readSavedSettings() {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null') || {}; } catch (e) { return {}; }
}

export function applyStoredSettings(st, saved, params) {
  if (Number.isFinite(saved.volume)) st.volume = clamp(saved.volume, 0, 1);
  st.musicVolume = Number.isFinite(saved.musicVolume) ? clamp(saved.musicVolume, 0, 1) : (st.musicVolume ?? 0.5); // car radio (src/radio.js)
  // The radio starts on Radio Abbanniata. Changes in Options last for the session.
  st.radio = 'on'; st.radioStation = STATIONS[0].id;
  if (['kmh', 'mph'].includes(saved.units)) st.units = saved.units;
  if (Number.isInteger(saved.camera) && saved.camera >= 0 && saved.camera <= 6) st.camera = saved.camera;
  st.coords = saved.coords === 'on' ? 'on' : 'off';
  st.fov = Number.isFinite(saved.fov) ? clamp(Math.round(saved.fov / 5) * 5, 50, 90) : 60;
  st.mapPos = saved.mapPos === 'bottom' ? 'bottom' : 'top';
  st.balloons = ['s', 'm', 'l'].includes(saved.balloons) ? saved.balloons : 'm';
  st.balloonAlpha = Number.isFinite(saved.balloonAlpha) ? clamp(saved.balloonAlpha, 0, 0.8) : 0;
  st.timeStart = ['morning', 'afternoon', 'sunset', 'night'].includes(saved.timeStart) ? saved.timeStart : (st.timeStart ?? 'morning'); // day/night clock (src/daynight.js reads these)
  st.timeSpeed = ['off', 'slow', 'normal', 'fast'].includes(saved.timeSpeed) ? saved.timeSpeed : (st.timeSpeed ?? 'normal');
  // handling: sphere (default) or classic physics (src/vehicle.js); a ?physics= link wins over the saved choice
  st.handling = params.has('physics') ? (params.get('physics') === 'classic' ? 'classic' : 'sphere') : saved.handling === 'classic' ? 'classic' : 'sphere';
  return typeof saved.livery === 'string' ? saved.livery : null;
}

export function saveSettings(st, lang, livery) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...st, lang, livery })); } catch (e) { /* storage unavailable */ }
}

export const LANG_OPT = { key: 'lang', label: 'language', type: 'seg', vals: [['it', null, 'Sicilianu'], ['en', null, 'English']] };   // each language is named in itself; 'Sicilianu' is a draft for the owner
export const OPTS = [
  { key: 'volume', tab: 'audio', label: 'volume', type: 'slider', min: 0, max: 1, step: 0.05, fmt: v => Math.round(v * 100) + '%' },
  { key: 'musicVolume', tab: 'audio', label: 'musicVolume', type: 'slider', min: 0, max: 1, step: 0.05, fmt: v => Math.round(v * 100) + '%' },
  { key: 'radio', tab: 'audio', label: 'radio', type: 'seg', vals: [['on', 'radioOn'], ['off', 'radioOff']] },
  { key: 'radioStation', tab: 'audio', label: 'station', type: 'seg', vals: STATIONS.map(x => [x.id, null, x.name.replace(/^Radio /, ''), x.name]) },
  { key: 'units', tab: 'drive', label: 'units', type: 'seg', vals: [['kmh', null, 'km/h'], ['mph', null, 'mph']] },
  { key: 'camera', tab: 'drive', label: 'camera', type: 'seg', vals: [[0, 'cam0'], [1, 'cam1'], [2, 'cam2'], [3, 'cam3'], [4, 'cam4'], [5, 'cam5'], [6, 'cam6']] },
  { key: 'fov', tab: 'drive', label: 'fov', type: 'slider', min: 50, max: 90, step: 5, fmt: v => v + '°' },
  { key: 'mapPos', tab: 'drive', label: 'mapPos', type: 'seg', vals: [['top', 'mapTop'], ['bottom', 'mapBottom']] },
  { key: 'handling', tab: 'drive', label: 'physics', type: 'seg', vals: [['sphere', 'phSphere'], ['classic', 'phClassic']] },
  { key: 'timeStart', tab: 'time', label: 'timeStart', type: 'seg', vals: [['morning', 'tMorning'], ['afternoon', 'tAfternoon'], ['sunset', 'tSunset'], ['night', 'tNight']] },
  { key: 'timeNow', tab: 'time', label: 'timeNow', type: 'slider', min: 0, max: 23.5, step: 0.5, fmt: v => `${Math.floor(v)}:${v % 1 ? '30' : '00'}` }, // sets the clock now (src/daynight.js)
  { key: 'timeSpeed', tab: 'time', label: 'timeSpeed', type: 'seg', vals: [['off', 'tOff'], ['slow', 'tSlow'], ['normal', 'tNormal'], ['fast', 'tFast']] },
  { key: 'balloons', tab: 'more', label: 'balloons', type: 'seg', vals: [['s', 'bS'], ['m', 'bM'], ['l', 'bL']] }, // how big the speech balloons are (src/shouts.js)
  { key: 'balloonAlpha', tab: 'more', label: 'balloonAlpha', type: 'slider', min: 0, max: 0.8, step: 0.1, fmt: v => Math.round(v * 100) + '%' }, // how see-through they are (src/shouts.js)
  { key: 'coords', tab: 'more', label: 'coords', type: 'seg', vals: [['off', 'cOff'], ['on', 'cOn']] }, // position on screen, for reporting a spot (src/coords.js)
  LANG_OPT,
];
export const OPT_TABS = [['audio', 'tabAudio'], ['drive', 'tabDrive'], ['time', 'tabTime'], ['more', 'tabMore']];   // Options in four tabs, each fits on a screen

// Choice markup is shared by the options and welcome screens. The caller owns
// selection and action handling, so these controls do not duplicate state.
export function settingChoicesMarkup(option, { groupClass = 'pd-seg', buttonClass = 'pd-segb', attribute = 'v', title = false, escape = String } = {}) {
  return `<div class="${groupClass}" role="group">${option.vals.map(v => `<button${buttonClass ? ` class="${buttonClass}"` : ''} data-nav type="button" data-${attribute}="${escape(v[0])}" aria-pressed="false"${title && v[3] ? ` title="${escape(v[3])}"` : ''}><span ${v[1] ? `data-k="${v[1]}"` : ''}>${escape(v[2] || '')}</span></button>`).join('')}</div>`;
}

// The screen supplies labels and optional specialised controls; it owns the values.
export function settingRowMarkup(option, { control, className = '', label = true } = {}) {
  const heading = label ? `<div class="pd-lab"><span data-k="${option.label}" data-two></span>${option.type === 'slider' ? '<span class="pd-val"></span>' : ''}</div>` : '';
  const body = control ?? (option.type === 'seg'
    ? settingChoicesMarkup(option)
    : `<div class="pd-slider" data-nav role="slider" tabindex="0" aria-valuemin="${option.min}" aria-valuemax="${option.max}"><div class="pd-track"><div class="pd-fill"></div></div><div class="pd-thumb"></div></div>`);
  return `<div class="pd-row${className ? ` ${className}` : ''}" data-opt="${option.key}">${heading}${body}</div>`;
}

// Cache nodes once; updates touch only controls bound to the existing settings owner.
export function bindSettingRows(root, options, getValue) {
  const rows = options.map(option => ({ option, elements: [...root.querySelectorAll(`[data-opt="${option.key}"]`)].map(row => option.type === 'seg'
    ? { buttons: [...row.querySelectorAll('.pd-segb')] }
    : { value: row.querySelector('.pd-val'), slider: row.querySelector('input[type=range]') || row.querySelector('.pd-slider') }) }));
  return () => {
    for (const { option: o, elements } of rows) {
      const value = getValue(o);
      for (const el of elements) {
        if (el.buttons) for (const button of el.buttons) setPressed(button, String(button.dataset.v) === String(value));
        else {
          const text = o.fmt(value);
          if (el.slider.type === 'range') {
            if (el.slider.value !== String(value)) el.slider.value = String(value);
          }
          else {
            const fraction = String((value - o.min) / (o.max - o.min));
            if (el.slider.style.getPropertyValue('--slider-fraction') !== fraction) el.slider.style.setProperty('--slider-fraction', fraction);
            if (el.slider.getAttribute('aria-valuenow') !== String(value)) el.slider.setAttribute('aria-valuenow', value);
          }
          setText(el.value, text);
          if (el.slider.getAttribute('aria-valuetext') !== text) el.slider.setAttribute('aria-valuetext', text);
        }
      }
    }
  };
}

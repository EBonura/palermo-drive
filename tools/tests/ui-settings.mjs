import assert from 'node:assert/strict';
import { OPTS, OPT_TABS, applyStoredSettings, readSavedSettings, saveSettings,
  settingRowMarkup, settingChoicesMarkup, bindSettingRows } from '../../src/ui/settings.js';

const language = { key: 'lang', label: 'language', type: 'seg', vals: [['it', null, 'Sicilianu'], ['en', null, 'English']] };
const slider = { key: 'volume', label: 'volume', type: 'slider', min: 0, max: 1, fmt: v => Math.round(v * 100) + '%' };
assert.match(settingRowMarkup(language), /data-v="it"/);
assert.doesNotMatch(settingRowMarkup(language, { label: false }), /pd-lab/);
assert.match(settingRowMarkup(slider), /aria-valuemax="1"/);
const station = { vals: [['one', null, 'Rock & roll', 'Radio "One"']] };
const stationHtml = settingChoicesMarkup(station, { groupClass: 'pd-welnet pd-welst3', buttonClass: '', attribute: 'st', escape: s => String(s).replaceAll('&', '&amp;').replaceAll('"', '&quot;') });
assert.match(stationHtml, /data-st="one"/);
assert.match(stationHtml, /Rock &amp; roll/);
assert.doesNotMatch(stationHtml, /data-v=/);

const button = value => ({ dataset: { v: value }, attrs: {}, getAttribute(k) { return this.attrs[k]; }, setAttribute(k, v) { this.attrs[k] = v; } });
const it = button('it'), en = button('en'), secondIt = button('it');
let writes = 0;
const value = { _text: '', get textContent() { return this._text; }, set textContent(text) { writes++; this._text = text; } };
const sliderStyles = new Map(), range = { style: { getPropertyValue: key => sliderStyles.get(key) || '', setProperty: (key, value) => { writes++; sliderStyles.set(key, value); } }, attrs: {}, getAttribute(k) { return this.attrs[k]; }, setAttribute(k, v) { writes++; this.attrs[k] = String(v); } };
const choices = (...buttons) => ({ querySelectorAll: () => buttons });
const sliderRow = { querySelector: s => ({ '.pd-val': value, '.pd-slider': range })[s] };
const root = { querySelectorAll: s => s.includes('lang') ? [choices(it, en), choices(secondIt)] : [sliderRow] };
let data = { lang: 'it', volume: .5 };
const sync = bindSettingRows(root, [language, slider], option => data[option.key]);
sync();
assert.equal(it.attrs['aria-pressed'], 'true');
assert.equal(secondIt.attrs['aria-pressed'], 'true');
assert.equal(en.attrs['aria-pressed'], 'false');
assert.equal(sliderStyles.get('--slider-fraction'), '0.5');
assert.equal(value.textContent, '50%');
const initialWrites = writes;
sync();
assert.equal(writes, initialWrites, 'unchanged sliders do not rewrite style, text or ARIA attributes');
data = { lang: 'en', volume: 1 }; sync();
assert.equal(it.attrs['aria-pressed'], 'false');
assert.equal(en.attrs['aria-pressed'], 'true');
assert.equal(range.attrs['aria-valuetext'], '100%');
assert.equal(sliderStyles.get('--slider-fraction'), '1');
console.log('Declarative settings tests passed.');

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  value: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
});
const key = 'palermoDrive.settings.v1';
storage.set(key, '{');
assert.deepEqual(readSavedSettings(), {});
saveSettings({ volume: 2, musicVolume: -0.5, camera: 6, units: 'mph', fov: 72,
  mapPos: 'bottom', balloons: 'l', balloonAlpha: 0.9, coords: 'on', timeStart: 'night', timeSpeed: 'off',
  handling: 'classic', radio: 'off', radioStation: 'lamiera' }, 'en', 'pink');
assert.equal(JSON.parse(storage.get(key)).lang, 'en');
const settings = { volume: 0.8, quality: 'high' };
const livery = applyStoredSettings(settings, readSavedSettings(), new URLSearchParams('physics=sphere'));
assert.equal(livery, 'pink');
assert.deepEqual(settings, { volume: 1, quality: 'high', musicVolume: 0, radio: 'on', radioStation: 'abbanniata',
  units: 'mph', camera: 6, coords: 'on', fov: 70, mapPos: 'bottom', balloons: 'l', balloonAlpha: 0.8,
  timeStart: 'night', timeSpeed: 'off', handling: 'sphere' });
assert.deepEqual(OPTS.find(o => o.key === 'radioStation').vals.map(([id]) => id), ['abbanniata', 'lamiera', 'palifornia']);
assert.deepEqual(OPT_TABS.map(([id]) => id), ['audio', 'drive', 'time', 'more']);
globalThis.window = { addEventListener() {} };
globalThis.document = { addEventListener() {} };
const { STATIONS } = await import('../../src/radio.js');
const { default: stationInfo } = await import('../../assets/audio/radio-stations.json', { with: { type: 'json' } });
assert.deepEqual(stationInfo, STATIONS.map(({ tracks, ...station }) => ({ ...station, trackCount: tracks.length })));
console.log('Settings storage compatibility and launch defaults passed.');

import assert from 'node:assert/strict';
import { menuMarkup } from '../../src/ui/menu.js';

const html = menuMarkup([
  { action: 'drive', label: 'Drive', className: 'drive' },
  { className: 'pair', entries: [
    { action: 'map', label: 'Map', selected: true },
    { action: 'garage', label: 'Garage', hidden: true, disabled: true, chevron: false },
    { action: 'skip', visible: false },
  ] },
], { label: value => `<span>${value}</span>`, chevron: '>', compact: true });
assert.match(html, /class="pd-btn sm drive" data-nav data-do="drive"/);
assert.match(html, /<div class="pair">/);
assert.match(html, /data-do="map" aria-pressed="true"/);
assert.match(html, /data-do="garage" hidden disabled/);
assert.doesNotMatch(html, /data-do="skip"/);
assert.match(html, /<span>Garage<\/span><\/button>/);
console.log('Declarative menu tests passed.');

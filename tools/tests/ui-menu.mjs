import assert from 'node:assert/strict';
import { createWelcomeSummary, localizeElement, localizeTree, menuMarkup, navigateMenu, updateStartTabs, updateWelcomeNetwork } from '../../src/ui/menu.js';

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

let writes = 0;
class Node {
  constructor(tag = 'div') { this.tagName = tag.toUpperCase(); this.className = ''; this.dataset = {}; this.attributes = new Set(); this.childNodes = []; this.ownerDocument = doc; this.value = ''; }
  get children() { return this.childNodes.filter(node => node.tagName); }
  get textContent() { return this.childNodes.length ? this.childNodes.map(node => node.textContent).join('') : this.value; }
  set textContent(value) { writes++; this.childNodes = []; this.value = value; }
  hasAttribute(name) { return this.attributes.has(name); }
  replaceChildren(...nodes) { writes++; this.childNodes = nodes; this.value = ''; }
}
const doc = { createElement: tag => new Node(tag) };
const messages = { title: ['Ciao <mondo>', 'Hello <world>'] };
const title = new Node(); title.dataset.k = 'title'; title.attributes.add('data-two');
localizeElement(title, messages, value => value[0], true);
assert.equal(title.children[0].className, 'pd-l1');
assert.equal(title.children[0].textContent, 'Ciao <mondo>');
const initialWrites = writes;
localizeElement(title, messages, value => value[0], true);
assert.equal(writes, initialWrites, 'unchanged translation does not rewrite the DOM');
const line = title.children[0];
localizeElement(title, messages, value => value[1], true);
assert.equal(title.children[0], line, 'language changes reuse the existing line');
assert.equal(line.textContent, 'Hello <world>');
title.attributes.add('data-sub'); title.dataset.sub = '<Original>';
localizeElement(title, messages, value => value[1], true);
assert.deepEqual(title.children.map(node => [node.className, node.textContent]), [['pd-l1', '<Original>'], ['pd-l2', 'Hello <world>']]);
const plain = new Node(); plain.dataset.k = 'title';
localizeTree({ querySelectorAll: () => [plain] }, messages, value => value[0]);
assert.equal(plain.textContent, 'Ciao <mondo>');
const unchanged = writes;
localizeTree({ querySelectorAll: () => [plain] }, messages, value => value[0]);
assert.equal(writes, unchanged);
const name = { value: '' }, summary = { cash: {}, vehicle: {}, note: {} };
const buttons = [{ dataset: { st: 'one' } }, { dataset: { st: 'two' } }];
const root = { ownerDocument: { activeElement: null }, querySelector: selector => ({ '.pd-welcash b': summary.cash, '.pd-welveh': summary.vehicle, '.pd-welradnote': summary.note })[selector], querySelectorAll: () => buttons };
const garage = { type: 'car', cash: 20 };
const update = createWelcomeSummary(root, { name, readName: () => 'Luigi', garage,
  vehicles: [{ id: 'car', name_it: 'Auto', name_en: 'Car' }],
  stations: [{ id: 'one', name: 'Radio', sub: ['A', 'B'], trackCount: 2 }, { id: 'two', name: 'Alt', sub: ['C', 'D'], trackCount: 4 }],
  formatWallet: value => String(value), setPressed: (button, on) => { button.selected = on; }, setText: (node, text) => { node.textContent = text; } });
update(0, 'two');
assert.equal(name.value, 'Luigi');
assert.equal(summary.vehicle.textContent, 'Auto');
assert.equal(summary.note.textContent, 'Alt · C · 4 brani');
assert.deepEqual(buttons.map(button => button.selected), [false, true]);
root.ownerDocument.activeElement = name; name.value = 'typing'; garage.cash = 30;
update(1, 'one');
assert.equal(name.value, 'typing', 'editing is preserved while the name input has focus');
assert.equal(summary.cash.textContent, '30');
assert.equal(summary.vehicle.textContent, 'Car');
assert.equal(summary.note.textContent, 'Radio · B · 2 tracks');
const network = [{ dataset: { wnet: 'on' } }, { dataset: { wnet: 'off' } }], note = { classList: { remove: value => { note.removed = value; } } };
const setPressed = (button, selected) => { button.selected = selected; }, setText = (node, text) => { node.textContent = text; };
updateWelcomeNetwork(network, note, false, 'Offline', setPressed, setText);
assert.deepEqual(network.map(button => button.selected), [false, true]);
assert.equal(note.textContent, 'Offline');
assert.equal(note.removed, 'warn');
const tabs = [{ dataset: { do: 'viewMap' } }, { dataset: { do: 'viewList' } }];
updateStartTabs({ querySelectorAll: () => tabs }, 'list', setPressed);
assert.deepEqual(tabs.map(button => button.selected), [false, true]);
let prevented = 0, clicked = 0, focused = 0, keyboard = 0;
const control = { offsetParent: {}, click: () => { clicked++; }, focus: () => { focused++; } };
globalThis.window = {};
globalThis.document = { activeElement: control, documentElement: { classList: { add: () => { keyboard++; } } } };
const screen = { contains: element => element === control, querySelectorAll: () => [control] };
const event = { target: control, repeat: false, preventDefault: () => { prevented++; } };
navigateMenu(event, 'ok', screen, { windowOnly: true });
assert.equal(clicked, 0, 'native button activation is not duplicated on the startup menu');
event.target = window;
navigateMenu(event, 'ok', screen, { windowOnly: true });
assert.equal(clicked, 1);
event.repeat = true;
navigateMenu(event, 'ok', screen);
assert.equal(clicked, 1, 'repeated confirmation does not activate a control');
event.repeat = false;
document.activeElement = null;
navigateMenu(event, 'left', screen);
assert.equal(focused, 1);
assert.equal(keyboard, 1);
const previous = prevented;
navigateMenu(event, 'left', screen, { prepared: true });
assert.equal(prevented, previous, 'a garage event already prepared by its caller is not prepared again');
console.log('Declarative menu tests passed.');

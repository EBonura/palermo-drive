import assert from 'node:assert/strict';
import { localizeElement, localizeTree, menuMarkup } from '../../src/ui/menu.js';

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
console.log('Declarative menu tests passed.');

import assert from 'node:assert/strict';
import { Component, UI, setPressed, buttonMarkup, actionMarkup } from '../../src/ui/components.js';
import { ScreenManager } from '../../src/ui/screens.js';
import { applyTheme, getThemeTokens } from '../../src/ui/theme.js';

class MockClassList {
  constructor() { this.set = new Set(); }
  add(c) { if (c) this.set.add(c); }
  remove(c) { this.set.delete(c); }
  contains(c) { return this.set.has(c); }
}

class MockElement extends EventTarget {
  constructor(tag = 'div') {
    super();
    this.tagName = tag.toUpperCase();
    this.hidden = false;
    this.disabled = false;
    this.attributes = new Map();
    this.dataset = {};
    this.style = {
      props: new Map(),
      setProperty(k, v) { this.props.set(k, v); },
    };
    this.classList = new MockClassList();
    this.children = [];
    this.parentNode = null;
    this.writes = 0;
    this._textContent = '';
    this.value = '';
  }
  get textContent() { return this._textContent; }
  set textContent(v) { this._textContent = String(v); if (v === '') this.children.length = 0; }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  setAttribute(name, value) { this.attributes.set(name, value); this.writes++; }
  removeAttribute(name) { this.attributes.delete(name); }
  appendChild(child) {
    if (typeof child === 'object' && child !== null) child.parentNode = this;
    this.children.push(child);
    return child;
  }
}

const mockDoc = {
  createElement: (tag) => new MockElement(tag),
  createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
};

// 1. Existing Component + setPressed + markup helpers
const el = new MockElement();
const component = new Component(el);
let calls = 0;
component.listen('click', () => calls++).setVisible(false);
assert.equal(el.hidden, true);
component.show();
assert.equal(el.hidden, false);
component.hide();
assert.equal(el.hidden, true);
component.setVisible(true);
el.dispatchEvent(new Event('click'));
component.destroy();
component.destroy();
el.dispatchEvent(new Event('click'));
assert.equal(calls, 1);

setPressed(el, true);
setPressed(el, true);
assert.equal(el.getAttribute('aria-pressed'), 'true');
assert.equal(el.writes, 1);
assert.ok(buttonMarkup('alt', 'data-x="1"', 'Go').includes('Go'));
assert.ok(actionMarkup(null, 'data-x="1"', '<span>X</span>').includes('data-nav'));

// 2. Lifecycle & state methods
const stateEl = new MockElement('button');
const c2 = new Component(stateEl);
c2.disable();
assert.equal(stateEl.disabled, true);
assert.equal(stateEl.getAttribute('aria-disabled'), 'true');
c2.enable();
assert.equal(stateEl.disabled, false);
c2.setText('Hello').setState('selected').setValue('42').update({ state: 'equipped', text: 'Updated' });
assert.equal(stateEl.textContent, 'Updated');
assert.equal(stateEl.dataset.state, 'equipped');
assert.equal(stateEl.value, '42');
c2.destroy();

// 3. UI primitives
const root = new MockElement();
const keyHint = UI.keyHint({ keys: ['W', '<X>'], text: 'Drive <safely>', doc: mockDoc });
assert.equal(keyHint.element.className, 'pd-ui-container pd-ctlr');
assert.deepEqual(keyHint.keyElement.children.map(key => key.textContent), ['W', '<X>']);
assert.equal(keyHint.textElement.textContent, 'Drive <safely>');
keyHint.destroy();
const card = UI.card({ doc: mockDoc, gap: 12, theme: 'midnight' }).mount(root);
assert.equal(root.children.length, 1);
assert.equal(card.element.dataset.pdTheme, 'midnight');

const heading = UI.heading('Garage', { doc: mockDoc });
const price = UI.price(500, { doc: mockDoc });
const prog = UI.progress({ value: 75, doc: mockDoc });
const item = UI.itemCard({ title: 'Delta', subtitle: 'Class A', state: 'purchased', doc: mockDoc });
card.add(heading, price, prog, item);
assert.equal(card.children.length, 4);
assert.equal(item.element.dataset.state, 'purchased');
let childClicks = 0;
const btn = UI.button({ text: 'Go', doc: mockDoc, onClick: () => childClicks++ });
card.add(btn);
const btnEl = btn.element;
btnEl.dispatchEvent(new Event('click'));
assert.equal(childClicks, 1);
card.destroy();
card.destroy();
btnEl.dispatchEvent(new Event('click'));
assert.equal(childClicks, 1);
assert.equal(btn.element, null);
assert.equal(card.children.length, 0);

// 4. ScreenManager
const sm = new ScreenManager(root);
const s1 = UI.panel({ doc: mockDoc });
const s2 = UI.modal({ title: 'Confirm', doc: mockDoc });
assert.equal(s2.dialogElement.getAttribute('role'), 'dialog');
assert.equal(s2.dialogElement.getAttribute('aria-modal'), 'true');
assert.equal(s2.titleElement.textContent, 'Confirm');
sm.push(s1);
assert.equal(sm.current(), s1);
sm.push(s2);
assert.equal(s1.element.hidden, true);
assert.equal(sm.current(), s2);
sm.pop();
assert.equal(sm.current(), s1);
assert.equal(s1.element.hidden, false);
sm.clear();
assert.equal(sm.current(), null);

// 5. Theme tokens
const tokens = getThemeTokens('high-contrast');
assert.equal(tokens['--pd-ui-accent'], '#ffea00');
const themeTarget = new MockElement();
assert.equal(applyTheme(themeTarget, 'sunset'), 'sunset');
assert.equal(themeTarget.dataset.pdTheme, 'sunset');

console.log('All UI component, primitive, screen, and theme tests passed.');

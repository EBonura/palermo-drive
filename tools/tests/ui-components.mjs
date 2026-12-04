import assert from 'node:assert/strict';
import { Component, UI, createElement, setText, setStyle, setPressed, buttonMarkup, actionMarkup } from '../../src/ui/components.js';
import { applyTheme } from '../../src/ui/theme.js';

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

const primitive = createElement('span', 'existing', '<unsafe>', mockDoc);
assert.equal(primitive.className, 'existing');
assert.equal(primitive.textContent, '<unsafe>');
let writes = 0, current = '';
const live = { get textContent() { return current; }, set textContent(value) { writes++; current = value; }, style: {} };
setText(live, 'first'); setText(live, 'first');
assert.equal(writes, 1);
live.textContent = 'external';
setText(live, 'first');
assert.equal(writes, 3, 'an external change is corrected without a stale cache');
live.hidden = true;
setText(live, 'hidden update');
live.hidden = false;
assert.equal(live.textContent, 'hidden update');
let styles = 0, width = '';
Object.defineProperty(live.style, 'width', { get: () => width, set: value => { styles++; width = value; } });
setStyle(live, 'width', '50%'); setStyle(live, 'width', '50%');
assert.equal(styles, 1);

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

const layoutWrites = [];
const layoutDoc = { createElement(tag) {
  const el = new MockElement(tag);
  el.style = new Proxy(el.style, { set(target, property, value) { layoutWrites.push([property, value]); target[property] = value; return true; } });
  return el;
} };
const grid = UI.grid({ doc: layoutDoc, gap: 0, align: 'center', justify: 'end', padding: 8, width: '50%', height: 24, columns: 3, theme: 'midnight', preset: 'glass', tokens: { accent: '#123456' } });
assert.deepEqual(Object.fromEntries(layoutWrites), { width: '50%', height: '24px', padding: '8px', gap: '0px', alignItems: 'center', justifyContent: 'end', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' });
assert.equal(layoutWrites.length, 7, 'each layout property is assigned once');
assert.equal(grid.element.dataset.pdTheme, 'midnight');
assert.equal(grid.element.dataset.pdPreset, 'glass');
assert.equal(grid.element.style.props.get('--pd-ui-accent'), '#123456');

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

// 4. Dialogs share their actions and close before invoking the callback.
const actions = [];
const confirm = UI.confirm({ title: 'Confirm', doc: mockDoc,
  onCancel: () => actions.push(['cancel', confirm.element.hidden]),
  onConfirm: () => actions.push(['confirm', confirm.element.hidden]) });
assert.equal(confirm.dialogElement.getAttribute('role'), 'dialog');
assert.equal(confirm.dialogElement.getAttribute('aria-modal'), 'true');
assert.equal(confirm.titleElement.textContent, 'Confirm');
const [cancel, ok] = confirm.contentElement.children[0].children;
assert.deepEqual([cancel.textContent, ok.textContent], ['Cancel', 'Confirm']);
cancel.dispatchEvent(new Event('click'));
confirm.show();
ok.dispatchEvent(new Event('click'));
const prompt = UI.prompt({ doc: mockDoc, value: 'old', okText: 'Save',
  onSubmit: value => actions.push(['submit', prompt.element.hidden, value]) });
assert.equal(prompt.contentElement.children[0], prompt.input.element);
const submit = prompt.contentElement.children[1].children[1];
assert.equal(submit.textContent, 'Save');
prompt.input.element.value = 'new';
submit.dispatchEvent(new Event('click'));
assert.deepEqual(actions, [['cancel', true], ['confirm', true], ['submit', true, 'new']]);

// 5. Scoped theme selection
const themeTarget = new MockElement();
themeTarget.style.setProperty = () => { throw new Error('Theme values belong to the stylesheet'); };
assert.equal(applyTheme(themeTarget, 'sunset'), 'sunset');
assert.equal(themeTarget.dataset.pdTheme, 'sunset');
assert.equal(applyTheme(themeTarget, 'constructor'), 'rosanero');
assert.equal(themeTarget.dataset.pdTheme, 'rosanero');

// Shared visual props, presets, shapes, and states
const styled = UI.card({
  doc: mockDoc,
  preset: 'arcade',
  shape: 'chamfer',
  depth: 2,
  layout: 'row',
  gap: 12,
  radiusTopLeft: 16,
  selected: true,
  loading: true,
});
assert.equal(styled.element.dataset.pdPreset, 'arcade');
assert.equal(styled.element.dataset.pdShape, 'chamfer');
assert.equal(styled.element.dataset.pdDepth, '2');
assert.equal(styled.element.dataset.pdLayout, 'row');
assert.equal(styled.element.classList.contains('is-selected'), true);
assert.equal(styled.element.classList.contains('is-loading'), true);

// Dirty-checked HUD gauges & visibility gating
const speedo = UI.speedometer({ doc: mockDoc, value: 40 });
speedo.setValue(40); // unchanged
speedo.hide();
speedo.setValue(90); // skipped while hidden
assert.equal(speedo.isVisible(), false);
speedo.show();
assert.equal(speedo._value, 90);
assert.equal(speedo.element.children.at(-1).textContent, '90 km/h');
const hiddenProgress = UI.progress({ doc: mockDoc, value: 10, showValue: true });
hiddenProgress.hide().setValue(55);
assert.equal(hiddenProgress.element.children[0].style.width, '10%');
hiddenProgress.show();
assert.equal(hiddenProgress.element.children[0].style.width, '55%');
assert.equal(hiddenProgress.element.children[1].textContent, '55%');

const timer = UI.timer({ doc: mockDoc });
timer.setSeconds(65);
assert.equal(timer.element.textContent, '01:05');

// JSON config composition & composite controls
const composed = UI.fromConfig({
  type: 'section',
  preset: 'glass',
  children: [
    { type: 'statusIndicator', text: 'OK', state: 'ok' },
    { type: 'missionIndicator', title: 'Porto', status: 'ATTIVA' },
    { type: 'dropdown', text: 'Menu', items: [{ label: 'A' }, { label: 'B' }] },
    { type: 'radialMenu', items: [{ label: 'N' }, { label: 'S' }] },
  ],
}, mockDoc);
assert.equal(composed.children.length, 4);

console.log('All UI component, primitive, dialog, and theme tests passed.');

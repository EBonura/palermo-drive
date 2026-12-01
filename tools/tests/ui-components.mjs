import assert from 'node:assert/strict';
import { Component, setPressed } from '../../src/ui/components.js';
class Element extends EventTarget {
  hidden = false;
  attributes = new Map();
  writes = 0;
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  setAttribute(name, value) { this.attributes.set(name, value); this.writes++; }
}
const el = new Element(), component = new Component(el);
let calls = 0;
component.listen('click', () => calls++).setVisible(false);
assert.equal(el.hidden, true);
component.setVisible(true);
assert.equal(el.hidden, false);
el.dispatchEvent(new Event('click'));
component.destroy(); component.destroy();
el.dispatchEvent(new Event('click'));
assert.equal(calls, 1);
setPressed(el, true); setPressed(el, true);
assert.equal(el.getAttribute('aria-pressed'), 'true');
assert.equal(el.writes, 1);
console.log('UI component visibility, event cleanup and pressed state passed.');

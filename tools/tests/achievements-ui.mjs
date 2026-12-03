import assert from 'node:assert/strict';

class MockElement {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.attributes = new Map();
    this.style = { values: new Map(), setProperty: (key, value) => this.style.values.set(key, value) };
    this.className = '';
    this.textContent = '';
  }
  appendChild(child) { this.children.push(child); return child; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(key, value) { this.attributes.set(key, value); }
  get offsetWidth() { return 1; }
}

const listeners = new Map(), saved = new Map(), banner = new MockElement('div');
globalThis.document = {
  documentElement: { lang: 'it' },
  head: new MockElement('head'),
  createElement: tag => new MockElement(tag),
  querySelector: () => null,
};
globalThis.window = {};
globalThis.localStorage = {
  getItem: key => saved.get(key) ?? null,
  setItem: (key, value) => saved.set(key, value),
};
globalThis.addEventListener = (name, callback) => listeners.set(name, callback);
globalThis.setTimeout = () => 1;

const { createAchievements, SECRETS } = await import('../../src/achievements.js');
const moment = document.querySelector;
document.querySelector = selector => selector === '#hud .hz-moment' ? banner : moment(selector);
const achievement = SECRETS[0], originalTitle = achievement.title[0], originalNote = achievement.note[0];
achievement.title[0] = '<img src=x onerror=alert(1)>';
achievement.note[0] = '<script>alert(1)</script> & text';
try {
  const api = createAchievements({ game: {}, car: { vx: 0, vz: 0 }, groundY: () => 0 });
  assert.equal(api.unlock(achievement.id), true);
  assert.equal(banner.children.length, 1);
  const rendered = banner.children[0];
  assert.equal(rendered.children.length, 17);
  assert.deepEqual(rendered.children.slice(14).map(node => [node.tagName, node.textContent]), [
    ['small', 'SEGRETO SBLOCCATO'], ['b', '<img src=x onerror=alert(1)>'], ['span', '<script>alert(1)</script> & text'],
  ]);
  assert.equal(rendered.children[14].tagName, 'small');
  assert.equal(rendered.children[14].textContent, 'SEGRETO SBLOCCATO');
  assert.equal(api.unlock(achievement.id), false);
  assert.equal(api.has(achievement.id), true);
} finally {
  achievement.title[0] = originalTitle;
  achievement.note[0] = originalNote;
}

console.log('achievements-ui: DOM text remains literal; unlock and duplicate guard passed');

// A component owns only the listeners it registers; callers own the element.
export class Component {
  constructor(element) {
    this.element = element;
    this.listeners = [];
  }
  listen(type, handler, options) {
    this.element.addEventListener(type, handler, options);
    this.listeners.push([type, handler, options]);
    return this;
  }
  setVisible(visible) {
    if (this.element.hidden === visible) this.element.hidden = !visible;
    return this;
  }
  destroy() {
    for (const [type, handler, options] of this.listeners) this.element.removeEventListener(type, handler, options);
    this.listeners.length = 0;
    this.element = null;
  }
}

export function setPressed(element, pressed) {
  const value = String(pressed);
  if (element.getAttribute('aria-pressed') !== value) element.setAttribute('aria-pressed', value);
}

// The caller supplies escaped label markup and the existing action attributes.
export function buttonMarkup(classes, attributes, label) {
  return actionMarkup(classes, attributes, `<span class="pd-in"><span class="pd-l1">${label}</span></span>`, classes !== null);
}

// Wrap pre-rendered content while leaving localization and action dispatch to the caller.
export function actionMarkup(classes, attributes, content, space = !!classes) {
  return `<button class="pd-btn sm${space ? ` ${classes}` : ''}" data-nav ${attributes} type="button">${content}</button>`;
}

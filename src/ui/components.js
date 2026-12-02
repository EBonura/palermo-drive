import { applyPreset, applyTheme, applyThemeConfig, applyTokens } from './theme.js';

function getDoc(doc) {
  if (doc) return doc;
  if (typeof document !== 'undefined') return document;
  throw new Error('Document is required in non-browser environments');
}

function createEl(tag, className = '', doc = null) {
  const el = getDoc(doc).createElement(tag);
  if (className) el.className = className;
  return el;
}

// Lightweight primitives for existing UI trees that do not need a Component lifecycle.
export function createElement(tag, className = '', text = null, doc = null) {
  const el = createEl(tag, className, doc);
  if (text != null) el.textContent = text;
  return el;
}

export function setText(element, value) {
  const next = value == null ? '' : String(value);
  if (element.textContent !== next) element.textContent = next;
}

export function setStyle(element, property, value) {
  if (element.style[property] !== value) element.style[property] = value;
}

function toCssSize(value) {
  if (value === undefined || value === null || value === '') return '';
  return typeof value === 'number' ? `${value}px` : String(value);
}

const SHAPE_CLIP = {
  polygon: 'polygon(8% 0%, 92% 0%, 100% 50%, 92% 100%, 8% 100%, 0% 50%)',
  chamfer: 'polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px)',
};

export function applyVisualProps(el, opts = {}) {
  if (!el || !el.style || !opts || typeof opts !== 'object') return;
  const s = el.style;
  if (opts.theme || opts.preset || opts.tokens) applyThemeConfig(el, opts);
  // Colors, backgrounds, gradients, opacity
  if (opts.color !== undefined) s.color = opts.color;
  if (opts.gradient !== undefined) s.background = opts.gradient;
  else if (opts.bg !== undefined) s.background = opts.bg;
  if (opts.bgOpacity !== undefined) s.setProperty('--pd-comp-bg-opacity', String(opts.bgOpacity));
  if (opts.opacity !== undefined) s.opacity = String(opts.opacity);
  // Borders & independent/uniform corners
  if (opts.border !== undefined) s.border = opts.border;
  if (opts.borderWidth !== undefined) s.borderWidth = toCssSize(opts.borderWidth);
  if (opts.borderColor !== undefined) s.borderColor = opts.borderColor;
  if (opts.borderStyle !== undefined) s.borderStyle = opts.borderStyle;
  if (opts.radius !== undefined) s.borderRadius = toCssSize(opts.radius);
  if (opts.radiusTopLeft !== undefined) s.borderTopLeftRadius = toCssSize(opts.radiusTopLeft);
  if (opts.radiusTopRight !== undefined) s.borderTopRightRadius = toCssSize(opts.radiusTopRight);
  if (opts.radiusBottomRight !== undefined) s.borderBottomRightRadius = toCssSize(opts.radiusBottomRight);
  if (opts.radiusBottomLeft !== undefined) s.borderBottomLeftRadius = toCssSize(opts.radiusBottomLeft);
  // Shadows & 3D depth/relief
  const shadows = [];
  if (opts.shadow) shadows.push(opts.shadow);
  if (opts.innerShadow) shadows.push(`inset ${opts.innerShadow}`);
  if (shadows.length) s.boxShadow = shadows.join(', ');
  if (opts.depth !== undefined && el.dataset) el.dataset.pdDepth = String(opts.depth);
  // Shapes
  if (opts.shape !== undefined) {
    if (el.dataset) el.dataset.pdShape = opts.shape;
    if (opts.shape === 'circle') s.borderRadius = '50%';
    else if (opts.shape === 'pill') s.borderRadius = '999px';
    else if (opts.shape === 'rect') s.borderRadius = '0';
    else if (SHAPE_CLIP[opts.shape]) s.clipPath = SHAPE_CLIP[opts.shape];
  }
  if (opts.clipPath !== undefined) s.clipPath = opts.clipPath;
  // Sizing & spacing
  if (opts.width !== undefined) s.width = toCssSize(opts.width);
  if (opts.height !== undefined) s.height = toCssSize(opts.height);
  if (opts.minWidth !== undefined) s.minWidth = toCssSize(opts.minWidth);
  if (opts.maxWidth !== undefined) s.maxWidth = toCssSize(opts.maxWidth);
  if (opts.minHeight !== undefined) s.minHeight = toCssSize(opts.minHeight);
  if (opts.maxHeight !== undefined) s.maxHeight = toCssSize(opts.maxHeight);
  if (opts.padding !== undefined) s.padding = toCssSize(opts.padding);
  if (opts.margin !== undefined) s.margin = toCssSize(opts.margin);
  if (opts.gap !== undefined) s.gap = toCssSize(opts.gap);
  // Alignment, anchoring, positioning & layout
  if (opts.align !== undefined) s.alignItems = opts.align;
  if (opts.justify !== undefined) s.justifyContent = opts.justify;
  if (opts.position !== undefined) s.position = opts.position;
  if (opts.zIndex !== undefined) s.zIndex = String(opts.zIndex);
  if (opts.anchor !== undefined && el.dataset) el.dataset.pdAnchor = opts.anchor;
  if (opts.layout !== undefined && el.dataset) el.dataset.pdLayout = opts.layout;
  if (opts.columns !== undefined) s.gridTemplateColumns = typeof opts.columns === 'number' ? `repeat(${opts.columns}, minmax(0, 1fr))` : String(opts.columns);
  // Typography & transitions
  if (opts.fontSize !== undefined) s.fontSize = toCssSize(opts.fontSize);
  if (opts.fontWeight !== undefined) s.fontWeight = String(opts.fontWeight);
  if (opts.fontFamily !== undefined) s.fontFamily = opts.fontFamily;
  if (opts.transition !== undefined) s.transition = opts.transition;
  if (opts.animate !== undefined && el.dataset) el.dataset.pdAnimate = opts.animate;
}

// A component owns only the listeners and timers it registers; callers own the element.
export class Component {
  constructor(element, options = {}) {
    this.element = element;
    this.options = { ...options };
    this.listeners = [];
    this.timers = new Set();
    this.intervals = new Set();
    this.children = [];
    this._abortController = typeof AbortController !== 'undefined' ? new AbortController() : null;
    this._state = options.state ?? null;
    this._value = options.value ?? null;
    applyVisualProps(element, options);
    if (options.selected !== undefined) this.setSelected(options.selected);
    if (options.loading !== undefined) this.setLoading(options.loading);
    if (options.disabled) this.disable();
  }

  listen(type, handler, options) {
    if (!this.element) return this;
    if (this._abortController && (options === undefined || typeof options === 'object')) {
      const opts = { ...(options || {}), signal: this._abortController.signal };
      this.element.addEventListener(type, handler, opts);
    } else {
      this.element.addEventListener(type, handler, options);
    }
    this.listeners.push([type, handler, options]);
    return this;
  }

  setTimeout(fn, ms) {
    const id = globalThis.setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  setInterval(fn, ms) {
    const id = globalThis.setInterval(fn, ms);
    this.intervals.add(id);
    return id;
  }

  mount(parent) {
    if (!this.element || !parent) return this;
    const target = parent instanceof Component ? parent.element : parent;
    if (target && typeof target.appendChild === 'function') {
      target.appendChild(this.element);
    }
    return this;
  }

  add(...items) {
    if (!this.element) return this;
    const host = this.contentElement || this.element;
    for (const item of items.flat()) {
      if (!item) continue;
      if (item instanceof Component) {
        this.children.push(item);
        if (item.element) host.appendChild(item.element);
      } else if (typeof item === 'string') {
        host.appendChild(getDoc(host.ownerDocument).createTextNode(item));
      } else {
        host.appendChild(item);
      }
    }
    return this;
  }

  update(patch = {}) {
    if (!patch || typeof patch !== 'object') return this;
    Object.assign(this.options, patch);
    applyVisualProps(this.element, patch);
    if ('text' in patch) this.setText(patch.text);
    if ('value' in patch) this.setValue(patch.value);
    if ('state' in patch) this.setState(patch.state);
    if ('visible' in patch) this.setVisible(patch.visible);
    if ('selected' in patch) this.setSelected(patch.selected);
    if ('loading' in patch) this.setLoading(patch.loading);
    if ('disabled' in patch) patch.disabled ? this.disable() : this.enable();
    return this;
  }

  isVisible() {
    return Boolean(this.element && !this.element.hidden);
  }

  setTheme(themeName, tokens) {
    applyTheme(this.element, themeName, tokens);
    return this;
  }

  setPreset(preset) {
    applyPreset(this.element, preset);
    return this;
  }

  setSelected(selected) {
    if (!this.element) return this;
    const on = Boolean(selected);
    if (on) this.element.classList?.add('is-selected');
    else this.element.classList?.remove('is-selected');
    this.element.setAttribute?.('aria-selected', String(on));
    return this;
  }

  setLoading(loading) {
    if (!this.element) return this;
    const on = Boolean(loading);
    if (on) {
      this.element.classList?.add('is-loading');
      this.element.setAttribute?.('aria-busy', 'true');
    } else {
      this.element.classList?.remove('is-loading');
      this.element.removeAttribute?.('aria-busy');
    }
    return this;
  }

  show() {
    return this.setVisible(true);
  }

  hide() {
    return this.setVisible(false);
  }

  setVisible(visible) {
    if (!this.element) return this;
    const next = Boolean(visible);
    if (this.element.hidden === next) this.element.hidden = !next;
    return this;
  }

  enable() {
    if (!this.element) return this;
    if ('disabled' in this.element) this.element.disabled = false;
    this.element.removeAttribute?.('aria-disabled');
    this.element.classList?.remove('is-disabled');
    return this;
  }

  disable() {
    if (!this.element) return this;
    if ('disabled' in this.element) this.element.disabled = true;
    this.element.setAttribute?.('aria-disabled', 'true');
    this.element.classList?.add('is-disabled');
    return this;
  }

  setText(text) {
    if (!this.element) return this;
    const target = this.textElement || this.element;
    setText(target, text);
    return this;
  }

  setValue(value) {
    this._value = value;
    if (this.element && 'value' in this.element) {
      this.element.value = value == null ? '' : String(value);
    }
    return this;
  }

  setState(state) {
    const prev = this._state;
    this._state = state;
    if (!this.element) return this;
    if (prev && this.element.classList) this.element.classList.remove(`is-${prev}`);
    if (state) {
      if (this.element.dataset) this.element.dataset.state = state;
      if (this.element.classList) this.element.classList.add(`is-${state}`);
    } else if (this.element.dataset) {
      delete this.element.dataset.state;
    }
    return this;
  }

  setOptions(options = {}) {
    return this.update(options);
  }

  destroy() {
    if (!this.element) return;
    if (this._abortController) {
      this._abortController.abort();
      this._abortController = null;
    }
    for (const [type, handler, options] of this.listeners) {
      this.element.removeEventListener(type, handler, options);
    }
    this.listeners.length = 0;
    for (const id of this.timers) globalThis.clearTimeout(id);
    this.timers.clear();
    for (const id of this.intervals) globalThis.clearInterval(id);
    this.intervals.clear();
    for (const child of this.children) {
      if (child && typeof child.destroy === 'function') child.destroy();
    }
    this.children.length = 0;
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

function applyLayoutStyles(el, opts = {}) {
  if (!el || !el.style) return;
  if (opts.gap !== undefined) el.style.gap = toCssSize(opts.gap);
  if (opts.align) el.style.alignItems = opts.align;
  if (opts.justify) el.style.justifyContent = opts.justify;
  if (opts.padding !== undefined) el.style.padding = toCssSize(opts.padding);
  if (opts.width !== undefined) el.style.width = toCssSize(opts.width);
  if (opts.height !== undefined) el.style.height = toCssSize(opts.height);
  if (opts.columns !== undefined) el.style.gridTemplateColumns = typeof opts.columns === 'number' ? `repeat(${opts.columns}, minmax(0, 1fr))` : String(opts.columns);
  if (opts.theme) applyTheme(el, opts.theme);
}

function normalizeValueOpts(valueOrOpts, opts = {}) {
  return typeof valueOrOpts === 'object' && valueOrOpts !== null ? valueOrOpts : { ...opts, value: valueOrOpts };
}

function makeTextComponent(tag, baseClass, textOrOpts = '', maybeOpts = {}) {
  const opts = typeof textOrOpts === 'object' && textOrOpts !== null ? textOrOpts : { ...maybeOpts, text: textOrOpts };
  const el = createEl(opts.tag || tag, `pd-ui-text ${baseClass} ${opts.className || ''}`.trim(), opts.doc);
  const comp = new Component(el, opts);
  comp.setText(opts.text ?? '');
  if (opts.state) comp.setState(opts.state);
  if (opts.visible === false) comp.hide();
  return comp;
}

function makeContainer(tag, baseClass, opts = {}) {
  const el = createEl(opts.tag || tag, `pd-ui-container ${baseClass} ${opts.className || ''}`.trim(), opts.doc);
  applyLayoutStyles(el, opts);
  const comp = new Component(el, opts);
  if (opts.state) comp.setState(opts.state);
  if (opts.visible === false) comp.hide();
  if (opts.children) comp.add(...opts.children);
  return comp;
}

function modalActions(modal, opts, input) {
  const { doc } = opts;
  const actions = UI.row({ gap: 8, justify: 'flex-end', doc });
  actions.add(
    UI.button({ text: opts.cancelText || 'Cancel', variant: 'ghost', doc, onClick: () => { modal.hide(); opts.onCancel?.(); } }),
    UI.button({ text: opts.okText || (input ? 'OK' : 'Confirm'), variant: 'primary', doc, onClick: () => {
      modal.hide();
      if (input) opts.onSubmit?.(input.element.value);
      else opts.onConfirm?.();
    } }),
  );
  return actions;
}

export const UI = {
  // Typography
  text: (textOrOpts, opts) => makeTextComponent('span', 'pd-ui-body', textOrOpts, opts),
  heading: (textOrOpts, opts) => makeTextComponent('h2', 'pd-ui-heading', textOrOpts, opts),
  label: (textOrOpts, opts) => makeTextComponent('label', 'pd-ui-label', textOrOpts, opts),
  caption: (textOrOpts, opts) => makeTextComponent('span', 'pd-ui-caption', textOrOpts, opts),
  price: (valueOrOpts, opts = {}) => {
    const o = normalizeValueOpts(valueOrOpts, opts);
    const comp = makeTextComponent('span', 'pd-ui-price', { ...o, text: `${o.prefix ?? '$'}${o.value ?? 0}` });
    comp.setValue = function (val) {
      this._value = val;
      return this.setText(`${this.options.prefix ?? '$'}${val ?? 0}`);
    };
    return comp;
  },
  status: (textOrOpts, opts) => makeTextComponent('span', 'pd-ui-status', textOrOpts, opts),
  counter: (valueOrOpts, opts = {}) => {
    const o = normalizeValueOpts(valueOrOpts, opts);
    const comp = makeTextComponent('span', 'pd-ui-counter', { ...o, text: String(o.value ?? 0) });
    comp.setValue = function (val) {
      this._value = val;
      return this.setText(String(val ?? 0));
    };
    return comp;
  },
  iconText: (opts = {}) => {
    const el = createEl('span', `pd-ui-icontext ${opts.className || ''}`.trim(), opts.doc);
    const icon = createEl('span', 'pd-ui-icon', opts.doc);
    icon.textContent = opts.icon ?? '';
    const label = createEl('span', 'pd-ui-body', opts.doc);
    label.textContent = opts.text ?? '';
    el.appendChild(icon);
    el.appendChild(label);
    const comp = new Component(el, opts);
    comp.textElement = label;
    return comp;
  },

  // Containers & Layout
  panel: (opts = {}) => makeContainer('div', 'pd-ui-panel', opts),
  card: (opts = {}) => makeContainer('div', 'pd-ui-card', opts),
  section: (opts = {}) => makeContainer('section', 'pd-ui-section', opts),
  box: (opts = {}) => makeContainer('div', 'pd-ui-box', opts),
  row: (opts = {}) => makeContainer('div', 'pd-ui-row', opts),
  column: (opts = {}) => makeContainer('div', 'pd-ui-column', opts),
  grid: (opts = {}) => makeContainer('div', 'pd-ui-grid', opts),
  overlay: (opts = {}) => makeContainer('div', 'pd-ui-overlay', opts),
  toolbar: (opts = {}) => makeContainer('div', 'pd-ui-toolbar', opts),
  scroll: (opts = {}) => makeContainer('div', 'pd-ui-scroll', opts),

  // Controls
  button: (opts = {}) => {
    const el = createEl('button', `pd-ui-btn pd-ui-btn-${opts.variant || 'primary'} ${opts.className || ''}`.trim(), opts.doc);
    el.type = opts.type || 'button';
    el.textContent = opts.text ?? '';
    const comp = new Component(el, opts);
    if (opts.disabled) comp.disable();
    if (opts.onClick) comp.listen('click', opts.onClick);
    return comp;
  },
  iconButton: (opts = {}) => {
    const el = createEl('button', `pd-ui-iconbtn ${opts.className || ''}`.trim(), opts.doc);
    el.type = 'button';
    el.textContent = opts.icon ?? opts.text ?? '';
    if (opts.ariaLabel) el.setAttribute('aria-label', opts.ariaLabel);
    const comp = new Component(el, opts);
    if (opts.disabled) comp.disable();
    if (opts.onClick) comp.listen('click', opts.onClick);
    return comp;
  },
  toggle: (opts = {}) => {
    const el = createEl('button', `pd-ui-toggle ${opts.className || ''}`.trim(), opts.doc);
    el.type = 'button';
    let pressed = Boolean(opts.value);
    setPressed(el, pressed);
    el.textContent = opts.text ?? (pressed ? 'ON' : 'OFF');
    const comp = new Component(el, opts);
    comp.setValue = function (val) {
      pressed = Boolean(val);
      this._value = pressed;
      setPressed(el, pressed);
      if (!opts.text) el.textContent = pressed ? 'ON' : 'OFF';
      return this;
    };
    comp.listen('click', () => {
      comp.setValue(!pressed);
      if (opts.onChange) opts.onChange(pressed);
    });
    return comp;
  },
  checkbox: (opts = {}) => {
    const wrap = createEl('label', `pd-ui-checkbox ${opts.className || ''}`.trim(), opts.doc);
    const input = createEl('input', '', opts.doc);
    input.type = 'checkbox';
    input.checked = Boolean(opts.value);
    const span = createEl('span', '', opts.doc);
    span.textContent = opts.text ?? '';
    wrap.appendChild(input);
    wrap.appendChild(span);
    const comp = new Component(wrap, opts);
    comp.textElement = span;
    comp.inputElement = input;
    comp.setValue = function (val) {
      this._value = Boolean(val);
      input.checked = this._value;
      return this;
    };
    if (opts.onChange) comp.listen('change', () => opts.onChange(input.checked));
    return comp;
  },
  select: (opts = {}) => {
    const el = createEl('select', `pd-ui-select ${opts.className || ''}`.trim(), opts.doc);
    const comp = new Component(el, opts);
    const populate = (items = []) => {
      el.textContent = '';
      for (const item of items) {
        const opt = createEl('option', '', opts.doc);
        const val = typeof item === 'object' ? item.value : item;
        const lbl = typeof item === 'object' ? item.label : item;
        opt.value = String(val);
        opt.textContent = String(lbl);
        el.appendChild(opt);
      }
    };
    populate(opts.items || []);
    if (opts.value !== undefined) el.value = String(opts.value);
    comp.setItems = populate;
    if (opts.onChange) comp.listen('change', () => opts.onChange(el.value));
    return comp;
  },
  slider: (opts = {}) => {
    const el = createEl('input', `pd-ui-slider ${opts.className || ''}`.trim(), opts.doc);
    el.type = 'range';
    if (opts.min !== undefined) el.min = String(opts.min);
    if (opts.max !== undefined) el.max = String(opts.max);
    if (opts.step !== undefined) el.step = String(opts.step);
    if (opts.value !== undefined) el.value = String(opts.value);
    const comp = new Component(el, opts);
    if (opts.onChange) comp.listen('input', () => opts.onChange(Number(el.value)));
    return comp;
  },
  input: (opts = {}) => {
    const el = createEl('input', `pd-ui-input ${opts.className || ''}`.trim(), opts.doc);
    el.type = opts.type || 'text';
    if (opts.placeholder) el.placeholder = opts.placeholder;
    if (opts.value !== undefined) el.value = String(opts.value);
    const comp = new Component(el, opts);
    if (opts.onChange) comp.listen('input', () => opts.onChange(el.value));
    return comp;
  },
  colorPicker: (opts = {}) => {
    const el = createEl('input', `pd-ui-color ${opts.className || ''}`.trim(), opts.doc);
    el.type = 'color';
    el.value = opts.value || '#e8559a';
    const comp = new Component(el, opts);
    if (opts.onChange) comp.listen('input', () => opts.onChange(el.value));
    return comp;
  },
  tabs: (opts = {}) => {
    const el = createEl('div', `pd-ui-tabs ${opts.className || ''}`.trim(), opts.doc);
    const comp = new Component(el, opts);
    let active = opts.value ?? (opts.items?.[0]?.value ?? opts.items?.[0] ?? null);
    const render = () => {
      el.textContent = '';
      for (const item of opts.items || []) {
        const val = typeof item === 'object' ? item.value : item;
        const lbl = typeof item === 'object' ? item.label : item;
        const btn = createEl('button', `pd-ui-tab ${val === active ? 'is-active' : ''}`.trim(), opts.doc);
        btn.type = 'button';
        btn.textContent = String(lbl);
        btn.addEventListener('click', () => {
          active = val;
          render();
          if (opts.onChange) opts.onChange(val);
        });
        el.appendChild(btn);
      }
    };
    comp.setValue = (val) => {
      active = val;
      render();
      return comp;
    };
    render();
    return comp;
  },
  segmented: (opts = {}) => UI.tabs({ ...opts, className: `pd-ui-segmented ${opts.className || ''}`.trim() }),

  // Collections
  list: (opts = {}) => makeContainer('div', 'pd-ui-list', opts),
  gridList: (opts = {}) => makeContainer('div', 'pd-ui-gridlist', opts),
  slot: (opts = {}) => makeContainer('div', 'pd-ui-slot', opts),
  itemCard: (opts = {}) => {
    const el = createEl('div', `pd-ui-itemcard ${opts.className || ''}`.trim(), opts.doc);
    const title = createEl('div', 'pd-ui-itemcard-title', opts.doc);
    title.textContent = opts.title ?? '';
    const subtitle = createEl('div', 'pd-ui-itemcard-sub', opts.doc);
    subtitle.textContent = opts.subtitle ?? '';
    el.appendChild(title);
    el.appendChild(subtitle);
    const comp = new Component(el, opts);
    comp.textElement = title;
    comp.setState(opts.state || 'available');
    if (opts.onClick) comp.listen('click', opts.onClick);
    return comp;
  },

  // Indicators & HUD gauges (dirty-checked partial DOM updates; skipped when hidden)
  progress: (opts = {}) => {
    const mode = opts.orientation === 'vertical' ? 'vertical' : opts.mode || 'horizontal';
    const el = createEl('div', `pd-ui-progress pd-ui-progress-${mode} ${opts.className || ''}`.trim(), opts.doc);
    const min = opts.min ?? 0;
    const max = opts.max ?? 100;
    const unit = opts.unit ?? '%';
    const thresholds = opts.thresholds || null; // e.g. [{ upTo: 25, color: 'var(--pd-ui-danger)' }, { upTo: 60, color: 'var(--pd-ui-warning)' }]
    const doc = opts.doc;
    let bar = null, arc = null, segs = null, labelEl = null;

    if (mode === 'circular') {
      const r = 18, c = 2 * Math.PI * r;
      el.innerHTML = `<svg viewBox="0 0 44 44" class="pd-ui-ring"><circle cx="22" cy="22" r="${r}" class="pd-ui-ring-bg"/><circle cx="22" cy="22" r="${r}" class="pd-ui-ring-fg" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${c.toFixed(2)}"/></svg>`;
      arc = el.querySelector?.('.pd-ui-ring-fg') || null;
      if (arc) arc._c = c;
    } else if (mode === 'segmented') {
      const count = Math.max(2, opts.segments ?? 10);
      segs = [];
      for (let i = 0; i < count; i++) {
        const s = createEl('span', 'pd-ui-seg', doc);
        el.appendChild(s);
        segs.push(s);
      }
    } else {
      bar = createEl('div', 'pd-ui-progress-bar', doc);
      el.appendChild(bar);
    }
    if (opts.showValue) {
      labelEl = createEl('span', 'pd-ui-progress-val', doc);
      el.appendChild(labelEl);
    }

    const comp = new Component(el, opts);
    let lastPct = -1, lastText = '', lastColor = '';
    comp.setValue = function (val, force = false) {
      const num = Number(val) || 0;
      const ratio = max > min ? Math.max(0, Math.min(1, (num - min) / (max - min))) : 0;
      const pct = Math.round(ratio * 1000) / 10;
      this._value = num;
      if (!force && el.hidden) return this;
      if (force || pct !== lastPct) {
        lastPct = pct;
        if (arc) {
          arc.style.strokeDashoffset = String((arc._c * (1 - ratio)).toFixed(2));
        } else if (segs) {
          const lit = Math.round(ratio * segs.length);
          for (let i = 0; i < segs.length; i++) segs[i].classList.toggle('is-on', i < lit);
        } else if (bar) {
          if (mode === 'vertical') bar.style.height = `${pct}%`;
          else bar.style.width = `${pct}%`;
        }
      }
      if (thresholds) {
        let color = opts.color || '';
        for (const t of thresholds) {
          if (num <= t.upTo) { color = t.color; break; }
        }
        if (color !== lastColor) {
          lastColor = color;
          el.style.setProperty('--pd-meter-color', color || 'var(--pd-ui-accent)');
        }
      }
      if (labelEl) {
        const nextText = opts.format ? opts.format(num, pct) : `${Math.round(num)}${unit}`;
        if (nextText !== lastText) {
          lastText = nextText;
          labelEl.textContent = nextText;
        }
      }
      return this;
    };
    const setVisible = comp.setVisible;
    comp.setVisible = function (visible) {
      const wasHidden = el.hidden;
      setVisible.call(this, visible);
      if (wasHidden && !el.hidden) this.setValue(this._value);
      return this;
    };
    comp.setValue(opts.value ?? min, true);
    return comp;
  },
  timer: (opts = {}) => {
    const comp = makeTextComponent('span', 'pd-ui-timer', { ...opts, text: opts.text ?? '00:00' });
    let lastFormatted = comp.element.textContent;
    comp.setSeconds = function (sec) {
      const s = Math.max(0, Math.floor(Number(sec) || 0));
      const m = String(Math.floor(s / 60)).padStart(2, '0');
      const r = String(s % 60).padStart(2, '0');
      const next = `${m}:${r}`;
      if (next !== lastFormatted) {
        lastFormatted = next;
        this.setText(next);
      }
      return this;
    };
    return comp;
  },
  badge: (textOrOpts, opts) => makeTextComponent('span', 'pd-ui-badge', textOrOpts, opts),
  statusIndicator: (opts = {}) => {
    const el = createEl('span', `pd-ui-status ${opts.className || ''}`.trim(), opts.doc);
    const dot = createEl('span', 'pd-ui-status-dot', opts.doc);
    const lbl = createEl('span', 'pd-ui-status-label', opts.doc);
    lbl.textContent = opts.text ?? '';
    el.appendChild(dot);
    el.appendChild(lbl);
    const comp = new Component(el, opts);
    comp.textElement = lbl;
    if (opts.state) comp.setState(opts.state);
    return comp;
  },
  gauge: (opts = {}) => UI.progress({ mode: 'circular', showValue: true, unit: '', ...opts, className: `pd-ui-gauge ${opts.className || ''}`.trim() }),
  tachometer: (opts = {}) => UI.gauge({ min: 0, max: 8000, unit: ' RPM', ...opts, className: `pd-ui-tach ${opts.className || ''}`.trim() }),
  speedometer: (opts = {}) => UI.gauge({ min: 0, max: 180, unit: ' km/h', ...opts, className: `pd-ui-speedo ${opts.className || ''}`.trim() }),
  fuelGauge: (opts = {}) => UI.progress({
    mode: 'segmented', segments: 8, showValue: true, unit: '%',
    thresholds: [{ upTo: 20, color: 'var(--pd-ui-danger)' }, { upTo: 40, color: 'var(--pd-ui-warning)' }],
    ...opts, className: `pd-ui-fuel ${opts.className || ''}`.trim(),
  }),
  nitroGauge: (opts = {}) => UI.progress({ mode: 'horizontal', showValue: true, unit: '%', ...opts, className: `pd-ui-nitro ${opts.className || ''}`.trim() }),
  healthBar: (opts = {}) => UI.progress({
    mode: 'horizontal', showValue: true, unit: ' HP',
    thresholds: [{ upTo: 25, color: 'var(--pd-ui-danger)' }, { upTo: 55, color: 'var(--pd-ui-warning)' }],
    ...opts, className: `pd-ui-health ${opts.className || ''}`.trim(),
  }),
  missionIndicator: (opts = {}) => {
    const comp = makeContainer('div', `pd-ui-mission ${opts.className || ''}`.trim(), { layout: 'row', gap: 8, align: 'center', ...opts });
    const title = UI.text(opts.title ?? '', { doc: opts.doc, className: 'pd-ui-mission-title' });
    const status = UI.badge(opts.status ?? '', { doc: opts.doc });
    comp.add(title, status);
    comp.titleComponent = title;
    comp.statusComponent = status;
    comp.setMission = (nextTitle, nextStatus) => {
      if (nextTitle !== undefined) title.setText(nextTitle);
      if (nextStatus !== undefined) status.setText(nextStatus);
      return comp;
    };
    return comp;
  },
  buttonGroup: (opts = {}) => makeContainer('div', `pd-ui-btngroup ${opts.className || ''}`.trim(), { layout: 'row', gap: 6, ...opts }),
  navBar: (opts = {}) => makeContainer('nav', `pd-ui-navbar ${opts.className || ''}`.trim(), { layout: 'row', gap: 10, align: 'center', ...opts }),
  popup: (opts = {}) => {
    const comp = makeContainer('div', `pd-ui-popup ${opts.className || ''}`.trim(), { preset: 'elevated', ...opts });
    if (opts.text) comp.add(UI.text(opts.text, { doc: opts.doc }));
    return comp;
  },
  dropdown: (opts = {}) => {
    const comp = makeContainer('div', `pd-ui-dropdown ${opts.className || ''}`.trim(), opts);
    const trigger = UI.button({ text: opts.text ?? 'Menu', doc: opts.doc, onClick: () => menu.setVisible(!menu.isVisible()) });
    const menu = makeContainer('div', 'pd-ui-dropdown-menu', { doc: opts.doc, visible: false, preset: 'elevated' });
    for (const item of opts.items || []) {
      menu.add(UI.button({
        text: item.label ?? String(item),
        variant: 'ghost',
        doc: opts.doc,
        onClick: () => { menu.hide(); item.onClick?.(item); opts.onSelect?.(item); },
      }));
    }
    comp.add(trigger, menu);
    comp.trigger = trigger;
    comp.menu = menu;
    return comp;
  },
  radialMenu: (opts = {}) => {
    const comp = makeContainer('div', `pd-ui-radial ${opts.className || ''}`.trim(), { shape: 'circle', ...opts });
    const items = opts.items || [];
    const radius = opts.radiusPx ?? 72;
    items.forEach((item, idx) => {
      const angle = (idx / Math.max(1, items.length)) * Math.PI * 2 - Math.PI / 2;
      const btn = UI.button({
        text: item.label ?? String(item),
        shape: 'pill',
        doc: opts.doc,
        className: 'pd-ui-radial-item',
        onClick: () => { item.onClick?.(item); opts.onSelect?.(item, idx); },
      });
      btn.element.style.transform = `translate(${Math.round(Math.cos(angle) * radius)}px, ${Math.round(Math.sin(angle) * radius)}px)`;
      comp.add(btn);
    });
    return comp;
  },
  fromConfig: (config, doc = null) => {
    if (!config || typeof config !== 'object') return null;
    const { type = 'panel', children, ...rest } = config;
    const factory = typeof UI[type] === 'function' ? UI[type] : UI.panel;
    const comp = factory({ ...rest, doc });
    if (Array.isArray(children)) {
      for (const child of children) {
        const built = child instanceof Component ? child : UI.fromConfig(child, doc);
        if (built) comp.add(built);
      }
    }
    return comp;
  },
  meter: (opts = {}) => UI.progress({ ...opts, className: `pd-ui-meter ${opts.className || ''}`.trim() }),
  currency: (valueOrOpts, opts = {}) => {
    const o = normalizeValueOpts(valueOrOpts, opts);
    return UI.price({ prefix: '$', ...o, className: `pd-ui-currency ${o.className || ''}`.trim() });
  },
  score: (valueOrOpts, opts = {}) => UI.counter(valueOrOpts, { ...opts, className: `pd-ui-score ${opts?.className || ''}`.trim() }),

  // Dialogs & Notifications
  modal: (opts = {}) => {
    const backdrop = createEl('div', `pd-ui-modal-backdrop ${opts.className || ''}`.trim(), opts.doc);
    const dialog = createEl('div', 'pd-ui-modal', opts.doc);
    dialog.setAttribute('role', opts.role || 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    const header = createEl('div', 'pd-ui-modal-title', opts.doc);
    header.textContent = opts.title ?? '';
    const body = createEl('div', 'pd-ui-modal-body', opts.doc);
    if (opts.text) body.textContent = opts.text;
    dialog.appendChild(header);
    dialog.appendChild(body);
    backdrop.appendChild(dialog);
    const comp = new Component(backdrop, opts);
    comp.dialogElement = dialog;
    comp.titleElement = header;
    comp.contentElement = body;
    comp.textElement = body;
    if (opts.visible === false) comp.hide();
    return comp;
  },
  confirm: (opts = {}) => {
    const modal = UI.modal(opts);
    modal.add(modalActions(modal, opts));
    return modal;
  },
  toast: (opts = {}) => {
    const comp = makeTextComponent('div', 'pd-ui-toast', opts);
    if (opts.duration !== 0) {
      comp.setTimeout(() => comp.hide(), opts.duration ?? 3000);
    }
    return comp;
  },
  tooltip: (opts = {}) => makeTextComponent('div', 'pd-ui-tooltip', opts),
  prompt: (opts = {}) => {
    const modal = UI.modal(opts);
    const input = UI.input({ value: opts.value ?? '', placeholder: opts.placeholder ?? '', doc: opts.doc });
    modal.add(input, modalActions(modal, opts, input));
    modal.input = input;
    return modal;
  },
};

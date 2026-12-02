// Unified Input & Control Engine for Palermo Drive.
// Decouples physical devices (keyboard, mouse, touch, pen, gamepad) from logical actions and contexts.
// Zero dependencies on Three.js or UI Engine.

import { InputConfig } from './config.js';
import { GamepadDriver } from './gamepad-driver.js';

export class InputEngine {
  /**
   * @param {object} [options]
   * @param {InputConfig} [options.config]
   */
  constructor(options = {}) {
    this.config = options.config || new InputConfig();
    this.gamepad = new GamepadDriver(this.config);

    this.activeDevice = 'keyboard';
    this._deviceListeners = new Set();

    // Contexts: Set of active context names, sorted by priority descending when evaluated.
    this._activeContexts = new Set(['menu']);
    this._sortedContexts = [];
    this._contextsDirty = true;

    // Physical token states: Map<token, number> (0..1)
    this._keyValues = new Map();
    this._virtualValues = new Map();
    this._simValues = new Map();

    // Action states: Map<action, { pressed: boolean, value: number, prevPressed: boolean, enabled: boolean, heldMs: number, repeatMs: number }>
    this._actions = new Map();
    this._actionListeners = new Map(); // action -> Set<fn>
    this._legacyKeys = null;
    this._mounted = false;
    this._target = null;

    // Initialize actions from config
    for (const [name] of this.config.getAllBindings()) {
      this.registerAction(name);
    }

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onBlur = this.releaseAll.bind(this);
    this._onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) this.releaseAll();
    };
  }

  // ---- Lifecycle ----

  mount(target = typeof window !== 'undefined' ? window : null, { onGamepadConnect, onGamepadDisconnect } = {}) {
    if (this._mounted || !target || typeof target.addEventListener !== 'function') return this;
    this._mounted = true;
    this._target = target;
    target.addEventListener('keydown', this._onKeyDown);
    target.addEventListener('keyup', this._onKeyUp);
    target.addEventListener('pointerdown', this._onPointerDown, true);
    target.addEventListener('blur', this._onBlur);
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', this._onVisibilityChange);
    }
    this.gamepad.mount({
      onConnect: onGamepadConnect,
      onDisconnect: (gp) => {
        this.releaseAll();
        onGamepadDisconnect?.(gp);
      },
    });
    return this;
  }

  unmount() {
    if (!this._mounted || !this._target) return;
    this._mounted = false;
    this._target.removeEventListener('keydown', this._onKeyDown);
    this._target.removeEventListener('keyup', this._onKeyUp);
    this._target.removeEventListener('pointerdown', this._onPointerDown, true);
    this._target.removeEventListener('blur', this._onBlur);
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', this._onVisibilityChange);
    }
    this.gamepad.unmount();
    this.releaseAll();
    this._target = null;
  }

  dispose() {
    this.unmount();
    this._actionListeners.clear();
    this._deviceListeners.clear();
    this._actions.clear();
  }

  /**
   * Binds a legacy `keys` object (e.g. `keys.KeyW = true`) so existing callers
   * continue to work while migrating to `isPressed(action)`.
   */
  syncLegacyKeys(keysObj) {
    this._legacyKeys = keysObj;
    return this;
  }

  // ---- Device tracking ----

  _setActiveDevice(device) {
    if (this.activeDevice === device) return;
    this.activeDevice = device;
    for (const fn of this._deviceListeners) fn(device);
  }

  onDeviceChange(fn) {
    this._deviceListeners.add(fn);
    return () => this._deviceListeners.delete(fn);
  }

  // ---- Contexts ----

  setContext(name) {
    this._activeContexts.clear();
    if (name) this._activeContexts.add(name);
    this._contextsDirty = true;
    this.releaseAll();
  }

  pushContext(name) {
    if (!name || this._activeContexts.has(name)) return;
    this._activeContexts.add(name);
    this._contextsDirty = true;
  }

  popContext(name) {
    if (!name || !this._activeContexts.has(name)) return;
    this._activeContexts.delete(name);
    this._contextsDirty = true;
    this.releaseAll();
  }

  hasContext(name) {
    return this._activeContexts.has(name);
  }

  getActiveContexts() {
    this._ensureSortedContexts();
    return this._sortedContexts.map(c => c.name);
  }

  _ensureSortedContexts() {
    if (!this._contextsDirty) return;
    this._contextsDirty = false;
    const list = [];
    for (const name of this._activeContexts) {
      const def = this.config.getContextDef(name);
      if (def) list.push(def);
    }
    list.sort((a, b) => b.priority - a.priority);
    this._sortedContexts = list;
  }

  isActionAllowed(action) {
    this._ensureSortedContexts();
    if (!this._sortedContexts.length) return true;
    for (let i = 0; i < this._sortedContexts.length; i++) {
      const ctx = this._sortedContexts[i];
      if (ctx.actions.has(action)) return true;
      if (!ctx.propagate) return false;
    }
    return false;
  }

  // ---- Action System ----

  registerAction(name) {
    if (this._actions.has(name)) return;
    this._actions.set(name, {
      pressed: false,
      prevPressed: false,
      value: 0,
      enabled: true,
      heldMs: 0,
      repeatMs: 0,
    });
  }

  unregisterAction(name) {
    this._actions.delete(name);
    this._actionListeners.delete(name);
  }

  enableAction(name, enabled = true) {
    const st = this._actions.get(name);
    if (!st) return;
    st.enabled = !!enabled;
    if (!st.enabled && st.pressed) {
      st.pressed = false;
      st.value = 0;
      this._emitAction(name, 'release', 0);
    }
  }

  disableAction(name) {
    this.enableAction(name, false);
  }

  on(action, fn) {
    let set = this._actionListeners.get(action);
    if (!set) {
      set = new Set();
      this._actionListeners.set(action, set);
    }
    set.add(fn);
    return () => set.delete(fn);
  }

  off(action, fn) {
    this._actionListeners.get(action)?.delete(fn);
  }

  _emitAction(action, phase, value) {
    const set = this._actionListeners.get(action);
    if (!set || !set.size) return;
    for (const fn of set) fn({ action, phase, value });
  }

  isPressed(action) {
    const st = this._actions.get(action);
    return st ? st.pressed : false;
  }

  getValue(action) {
    const st = this._actions.get(action);
    return st ? st.value : 0;
  }

  getAxis(negativeAction, positiveAction) {
    return this.getValue(positiveAction) - this.getValue(negativeAction);
  }

  getBindingHint(action, device = this.activeDevice === 'gamepad' ? 'gamepad' : 'keyboard') {
    return this.config.getBindingHint(action, device);
  }

  getBindingInfo(action, device = this.activeDevice === 'gamepad' ? 'gamepad' : 'keyboard') {
    const b = this.config.getActionBinding(action);
    if (!b) return null;
    const list = device === 'gamepad' ? b.gamepad : b.keys;
    return {
      action,
      device,
      primary: this.getBindingHint(action, device),
      alternatives: list ? list.slice(1) : [],
      label: b.label,
    };
  }

  /**
   * Sets a virtual input token (e.g. from touch pads or virtual joysticks).
   */
  setVirtualInput(token, value = 1) {
    if (value > 0) {
      this._virtualValues.set(token, Math.min(1, value));
      this._setActiveDevice('touch');
    } else {
      this._virtualValues.delete(token);
    }
    if (this._legacyKeys) this._legacyKeys[token] = value > 0;
    this._evaluateActions(0);
  }

  /**
   * Controlled input simulation for automated tests.
   */
  simulate(action, value = 1, pressed = value > 0) {
    this.registerAction(action);
    if (pressed && value > 0) {
      this._simValues.set(action, Math.min(1, value));
    } else {
      this._simValues.delete(action);
    }
    this._evaluateActions(0);
  }

  releaseAll() {
    this._keyValues.clear();
    this._virtualValues.clear();
    this._simValues.clear();
    if (this._legacyKeys) {
      for (const k in this._legacyKeys) this._legacyKeys[k] = false;
    }
    for (const [name, st] of this._actions) {
      if (st.pressed) {
        st.pressed = false;
        st.prevPressed = false;
        st.value = 0;
        st.heldMs = 0;
        st.repeatMs = 0;
        this._emitAction(name, 'release', 0);
      }
    }
  }

  // ---- Frame tick ----

  /**
   * Updates gamepad polling and evaluates all action states.
   * Call once per frame from the main simulation loop.
   * @param {number} dtMs Delta time in milliseconds
   */
  tick(dtMs = 16.67) {
    const padActive = this.gamepad.poll();
    if (padActive) this._setActiveDevice('gamepad');
    this._evaluateActions(dtMs);
  }

  _evaluateActions(dtMs) {
    const kbCfg = this.config.getDeviceConfig('keyboard');
    const holdThreshold = kbCfg.holdMs ?? 420;
    const repeatInterval = kbCfg.repeatMs ?? 90;

    for (const [name, st] of this._actions) {
      st.prevPressed = st.pressed;
      if (!st.enabled || !this.isActionAllowed(name)) {
        st.value = 0;
        st.pressed = false;
        st.heldMs = 0;
        st.repeatMs = 0;
        if (st.prevPressed) this._emitAction(name, 'release', 0);
        continue;
      }

      let val = this._simValues.get(name) || 0;
      const binding = this.config.getActionBinding(name);
      if (binding) {
        for (let i = 0; i < binding.keys.length; i++) {
          const k = binding.keys[i];
          const kv = this._keyValues.get(k) || this._virtualValues.get(k) || 0;
          if (kv > val) val = kv;
        }
        for (let i = 0; i < binding.gamepad.length; i++) {
          const g = binding.gamepad[i];
          const gv = this.gamepad.values.get(g) || 0;
          if (gv > val) val = gv;
        }
      }

      st.value = val;
      st.pressed = val > 0;

      if (st.pressed && !st.prevPressed) {
        st.heldMs = 0;
        st.repeatMs = 0;
        this._emitAction(name, 'press', val);
      } else if (!st.pressed && st.prevPressed) {
        st.heldMs = 0;
        st.repeatMs = 0;
        this._emitAction(name, 'release', 0);
      } else if (st.pressed && dtMs > 0) {
        const prevHold = st.heldMs;
        st.heldMs += dtMs;
        if (prevHold < holdThreshold && st.heldMs >= holdThreshold) {
          this._emitAction(name, 'hold', val);
        }
        if (st.heldMs >= holdThreshold) {
          st.repeatMs += dtMs;
          if (st.repeatMs >= repeatInterval) {
            st.repeatMs -= repeatInterval;
            this._emitAction(name, 'repeat', val);
          }
        }
      }
    }
  }

  // ---- DOM Event Handlers ----

  _isTextInput(target) {
    if (!target) return false;
    const tag = target.tagName || '';
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!target.isContentEditable;
  }

  _onKeyDown(e) {
    if (this._isTextInput(e.target)) return;
    this._setActiveDevice('keyboard');
    this._keyValues.set(e.code, 1);
    if (this._legacyKeys) this._legacyKeys[e.code] = true;
    this._evaluateActions(0);
  }

  _onKeyUp(e) {
    this._keyValues.delete(e.code);
    if (this._legacyKeys) this._legacyKeys[e.code] = false;
    this._evaluateActions(0);
  }

  _onPointerDown(e) {
    if (e.pointerType === 'touch') this._setActiveDevice('touch');
    else this._setActiveDevice('mouse');
  }
}

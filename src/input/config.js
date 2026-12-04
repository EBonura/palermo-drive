// Input configuration loader, validator, and user-binding persistence.
// Validates input-profiles.json once at load time and merges localStorage overrides.
import defaultProfiles from '../../assets/input/input-profiles.json' with { type: 'json' };

const STORAGE_BINDINGS_KEY = 'palermoDrive.inputBindings';
const STORAGE_SETTINGS_KEY = 'palermoDrive.inputSettings';

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function readStorage(key) {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore storage quota / private mode */
  }
}

/**
 * Validates and normalizes the static input profiles once.
 * @param {object} raw
 */
export function validateInputConfig(raw = defaultProfiles) {
  const devices = raw.devices || {};
  const contexts = raw.contexts || {};
  const actions = raw.actions || {};

  const normalizedContexts = new Map();
  for (const [name, ctx] of Object.entries(contexts)) {
    normalizedContexts.set(name, {
      name,
      priority: Number.isFinite(ctx.priority) ? ctx.priority : 0,
      propagate: ctx.propagate !== false,
      actions: new Set(Array.isArray(ctx.actions) ? ctx.actions : []),
    });
  }

  const normalizedActions = new Map();
  for (const [name, act] of Object.entries(actions)) {
    normalizedActions.set(name, {
      name,
      label: act.label || { it: name, en: name },
      keys: Array.isArray(act.keys) ? [...act.keys] : [],
      gamepad: Array.isArray(act.gamepad) ? [...act.gamepad] : [],
    });
  }

  return {
    version: raw.version || 1,
    devices: clone(devices),
    contexts: normalizedContexts,
    actions: normalizedActions,
  };
}

export class InputConfig {
  constructor(raw = defaultProfiles) {
    this._base = validateInputConfig(raw);
    this._devices = clone(this._base.devices);
    this._bindings = new Map();
    for (const [name, act] of this._base.actions) {
      this._bindings.set(name, {
        label: act.label,
        keys: [...act.keys],
        gamepad: [...act.gamepad],
      });
    }
    this._loadOverrides();
  }

  _loadOverrides() {
    const savedBindings = readStorage(STORAGE_BINDINGS_KEY);
    if (savedBindings && typeof savedBindings === 'object') {
      for (const [action, entry] of Object.entries(savedBindings)) {
        const target = this._bindings.get(action);
        if (!target || !entry || typeof entry !== 'object') continue;
        if (Array.isArray(entry.keys)) target.keys = [...entry.keys];
        if (Array.isArray(entry.gamepad)) target.gamepad = [...entry.gamepad];
      }
    }
    const savedSettings = readStorage(STORAGE_SETTINGS_KEY);
    if (savedSettings && typeof savedSettings === 'object') {
      for (const [dev, cfg] of Object.entries(savedSettings)) {
        if (this._devices[dev] && cfg && typeof cfg === 'object') {
          Object.assign(this._devices[dev], cfg);
        }
      }
    }
  }

  getDeviceConfig(device) {
    return this._devices[device] || {};
  }

  setDeviceSetting(device, key, value) {
    if (!this._devices[device]) this._devices[device] = {};
    this._devices[device][key] = value;
    writeStorage(STORAGE_SETTINGS_KEY, this._devices);
  }

  getContextDef(name) {
    return this._base.contexts.get(name) || null;
  }

  getAllContexts() {
    return this._base.contexts;
  }

  getActionBinding(action) {
    return this._bindings.get(action) || null;
  }

  getAllBindings() {
    return this._bindings;
  }

  rebindAction(action, { keys, gamepad } = {}) {
    let target = this._bindings.get(action);
    if (!target) {
      target = { label: { it: action, en: action }, keys: [], gamepad: [] };
      this._bindings.set(action, target);
    }
    if (Array.isArray(keys)) target.keys = [...keys];
    if (Array.isArray(gamepad)) target.gamepad = [...gamepad];
    this._saveBindings();
  }

  _saveBindings() {
    const out = {};
    for (const [action, entry] of this._bindings) {
      out[action] = { keys: entry.keys, gamepad: entry.gamepad };
    }
    writeStorage(STORAGE_BINDINGS_KEY, out);
  }

  resetAction(action) {
    const base = this._base.actions.get(action);
    if (!base) return;
    this._bindings.set(action, {
      label: base.label,
      keys: [...base.keys],
      gamepad: [...base.gamepad],
    });
    this._saveBindings();
  }

  exportConfig() {
    const bindings = {};
    for (const [action, entry] of this._bindings) {
      bindings[action] = { keys: [...entry.keys], gamepad: [...entry.gamepad] };
    }
    return JSON.stringify({ version: this._base.version, devices: this._devices, bindings }, null, 2);
  }

  importConfig(jsonString) {
    try {
      const parsed = typeof jsonString === 'string' ? JSON.parse(jsonString) : jsonString;
      if (!parsed || typeof parsed !== 'object') return false;
      if (parsed.devices && typeof parsed.devices === 'object') {
        for (const [dev, cfg] of Object.entries(parsed.devices)) {
          if (this._devices[dev] && cfg && typeof cfg === 'object') Object.assign(this._devices[dev], cfg);
        }
        writeStorage(STORAGE_SETTINGS_KEY, this._devices);
      }
      if (parsed.bindings && typeof parsed.bindings === 'object') {
        for (const [action, entry] of Object.entries(parsed.bindings)) {
          const target = this._bindings.get(action);
          if (!target || !entry || typeof entry !== 'object') continue;
          if (Array.isArray(entry.keys)) target.keys = entry.keys.filter(k => typeof k === 'string');
          if (Array.isArray(entry.gamepad)) target.gamepad = entry.gamepad.filter(g => typeof g === 'string');
        }
        this._saveBindings();
      }
      return true;
    } catch {
      return false;
    }
  }

  resetDefaults() {
    this._devices = clone(this._base.devices);
    for (const [name, act] of this._base.actions) {
      this._bindings.set(name, {
        label: act.label,
        keys: [...act.keys],
        gamepad: [...act.gamepad],
      });
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(STORAGE_BINDINGS_KEY);
        localStorage.removeItem(STORAGE_SETTINGS_KEY);
      }
    } catch {
      /* ignore */
    }
  }

  /**
   * Returns a human-readable key/button hint for an action, synchronized with active bindings.
   * @param {string} action
   * @param {'keyboard'|'gamepad'} device
   */
  getBindingHint(action, device = 'keyboard') {
    const b = this._bindings.get(action);
    if (!b) return '';
    const list = device === 'gamepad' ? b.gamepad : b.keys;
    if (!list || !list.length) return '';
    const first = list[0];
    if (device === 'keyboard') {
      if (first.startsWith('Key')) return first.slice(3);
      if (first.startsWith('Digit')) return first.slice(5);
      if (first === 'Space') return 'SPACE';
      if (first === 'Escape') return 'ESC';
      if (first === 'ShiftLeft' || first === 'ShiftRight') return 'SHIFT';
    }
    return first;
  }
}

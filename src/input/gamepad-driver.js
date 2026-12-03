// Native Gamepad API driver: zero-allocation polling, dead zones, response curves,
// analog triggers/sticks, and dual-rumble vibration support.

const BUTTON_TOKENS = [
  'A', 'B', 'X', 'Y',
  'LB', 'RB', 'LT', 'RT',
  'SELECT', 'START', 'L3', 'R3',
  'DPAD_UP', 'DPAD_DOWN', 'DPAD_LEFT', 'DPAD_RIGHT',
];

export class GamepadDriver {
  constructor(config) {
    this.config = config;
    this.connected = false;
    this.activePad = null;
    this.values = new Map();
    this.axes = { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 };
    this._onConnect = null;
    this._onDisconnect = null;

    this._handleConnected = (e) => {
      this.connected = true;
      this.activePad = e.gamepad || null;
      this._onConnect?.(e.gamepad);
    };
    this._handleDisconnected = (e) => {
      this.values.clear();
      this.axes.lx = this.axes.ly = this.axes.rx = this.axes.ry = this.axes.lt = this.axes.rt = 0;
      const pads = this._getPads();
      this.connected = pads.length > 0;
      this.activePad = pads[0] || null;
      this._onDisconnect?.(e.gamepad);
    };
  }

  mount({ onConnect, onDisconnect } = {}) {
    this._onConnect = onConnect || null;
    this._onDisconnect = onDisconnect || null;
    if (typeof addEventListener === 'function') {
      addEventListener('gamepadconnected', this._handleConnected);
      addEventListener('gamepaddisconnected', this._handleDisconnected);
    }
    const pads = this._getPads();
    this.connected = pads.length > 0;
    this.activePad = pads[0] || null;
  }

  unmount() {
    if (typeof removeEventListener === 'function') {
      removeEventListener('gamepadconnected', this._handleConnected);
      removeEventListener('gamepaddisconnected', this._handleDisconnected);
    }
    this.values.clear();
  }

  _getPads() {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return [];
    const raw = navigator.getGamepads();
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      if (raw[i] && raw[i].connected) out.push(raw[i]);
    }
    return out;
  }

  _shapeAxis(v, deadZone, curve, sensitivity) {
    const abs = Math.abs(v);
    if (abs <= deadZone) return 0;
    const norm = (abs - deadZone) / (1 - deadZone);
    return Math.sign(v) * Math.min(1, Math.pow(norm, curve) * sensitivity);
  }

  /**
   * Polls the active gamepad and updates `this.values` and `this.axes` in place.
   * @returns {boolean} true if any input is active this frame
   */
  poll() {
    const pads = this._getPads();
    if (!pads.length) {
      if (this.connected) {
        this.connected = false;
        this.activePad = null;
        this.values.clear();
      }
      return false;
    }

    const gp = pads[0];
    this.connected = true;
    this.activePad = gp;

    const cfg = this.config.getDeviceConfig('gamepad');
    const dz = cfg.deadZone ?? 0.14;
    const curve = cfg.responseCurve ?? 1.6;
    const sens = cfg.sensitivity ?? 1.0;
    const trigThresh = cfg.triggerThreshold ?? 0.08;
    const btnThresh = cfg.buttonThreshold ?? 0.5;
    const invertY = !!cfg.invertY;

    let anyActive = false;

    const btns = gp.buttons || [];
    for (let i = 0; i < BUTTON_TOKENS.length; i++) {
      const token = BUTTON_TOKENS[i];
      const b = btns[i];
      let val = 0;
      if (b) {
        if (token === 'LT' || token === 'RT') {
          val = b.value > trigThresh ? b.value : 0;
        } else {
          val = (b.pressed || b.value >= btnThresh) ? (b.value || 1) : 0;
        }
      }
      this.values.set(token, val);
      if (val > 0) anyActive = true;
    }

    const ax = gp.axes || [];
    const lx = this._shapeAxis(ax[0] || 0, dz, curve, sens);
    const ly = this._shapeAxis(ax[1] || 0, dz, curve, sens) * (invertY ? -1 : 1);
    const rx = this._shapeAxis(ax[2] || 0, dz, curve, sens);
    const ry = this._shapeAxis(ax[3] || 0, dz, curve, sens) * (invertY ? -1 : 1);

    this.axes.lx = lx;
    this.axes.ly = ly;
    this.axes.rx = rx;
    this.axes.ry = ry;
    this.axes.lt = this.values.get('LT') || 0;
    this.axes.rt = this.values.get('RT') || 0;

    this.values.set('LS_LEFT', lx < 0 ? -lx : 0);
    this.values.set('LS_RIGHT', lx > 0 ? lx : 0);
    this.values.set('LS_UP', ly < 0 ? -ly : 0);
    this.values.set('LS_DOWN', ly > 0 ? ly : 0);
    this.values.set('RS_LEFT', rx < 0 ? -rx : 0);
    this.values.set('RS_RIGHT', rx > 0 ? rx : 0);
    this.values.set('RS_UP', ry < 0 ? -ry : 0);
    this.values.set('RS_DOWN', ry > 0 ? ry : 0);

    if (lx !== 0 || ly !== 0 || rx !== 0 || ry !== 0) anyActive = true;
    return anyActive;
  }

  /**
   * Triggers dual-rumble vibration if supported and enabled.
   */
  rumble(weak = 0.3, strong = 0.3, durationMs = 120) {
    const cfg = this.config.getDeviceConfig('gamepad');
    if (cfg.rumbleEnabled === false) return;
    const act = this.activePad?.vibrationActuator;
    if (!act || typeof act.playEffect !== 'function') return;
    try {
      act.playEffect('dual-rumble', {
        startDelay: 0,
        duration: durationMs,
        weakMagnitude: Math.max(0, Math.min(1, weak)),
        strongMagnitude: Math.max(0, Math.min(1, strong)),
      }).catch(() => {});
    } catch {
      /* ignore unsupported */
    }
  }
}

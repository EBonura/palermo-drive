// Reusable Pointer Events gesture recognizer supporting tap, doubleTap, longPress,
// swipe, drag, pinch, rotate, and wheel with multitouch pointerId tracking.

export class GestureRecognizer {
  /**
   * @param {HTMLElement|EventTarget} target
   * @param {object} [options]
   */
  constructor(target, options = {}) {
    this.target = target;
    this.options = {
      tapMaxMs: 260,
      doubleTapMs: 320,
      longPressMs: 480,
      swipeMinPx: 36,
      dragThresholdPx: 6,
      capture: true,
      preventDefault: false,
      ...options,
    };

    this._pointers = new Map();
    this._listeners = new Map();
    this._lastTapAt = 0;
    this._lastTapX = 0;
    this._lastTapY = 0;
    this._pinchDist = 0;
    this._pinchAngle = 0;
    this._mounted = false;

    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onPointerCancel = this._onPointerCancel.bind(this);
    this._onWheel = this._onWheel.bind(this);
  }

  on(event, fn) {
    let set = this._listeners.get(event);
    if (!set) {
      set = new Set();
      this._listeners.set(event, set);
    }
    set.add(fn);
    return () => set.delete(fn);
  }

  _emit(event, payload) {
    const set = this._listeners.get(event);
    if (!set) return;
    for (const fn of set) fn(payload);
  }

  mount() {
    if (this._mounted || !this.target || typeof this.target.addEventListener !== 'function') return this;
    this._mounted = true;
    const opts = this.options.preventDefault ? { passive: false } : { passive: true };
    this.target.addEventListener('pointerdown', this._onPointerDown, opts);
    this.target.addEventListener('pointermove', this._onPointerMove, opts);
    this.target.addEventListener('pointerup', this._onPointerUp);
    this.target.addEventListener('pointercancel', this._onPointerCancel);
    this.target.addEventListener('wheel', this._onWheel, { passive: !this.options.preventDefault });
    return this;
  }

  unmount() {
    if (!this._mounted || !this.target || typeof this.target.removeEventListener !== 'function') return;
    this._mounted = false;
    this.target.removeEventListener('pointerdown', this._onPointerDown);
    this.target.removeEventListener('pointermove', this._onPointerMove);
    this.target.removeEventListener('pointerup', this._onPointerUp);
    this.target.removeEventListener('pointercancel', this._onPointerCancel);
    this.target.removeEventListener('wheel', this._onWheel);
    this.cancelAll();
  }

  cancelAll() {
    for (const p of this._pointers.values()) {
      if (p.longTimer) clearTimeout(p.longTimer);
    }
    this._pointers.clear();
    this._pinchDist = 0;
  }

  _onPointerDown(e) {
    if (this.options.filter && !this.options.filter(e)) return;
    if (this.options.preventDefault && e.cancelable) e.preventDefault();
    if (this.options.capture && typeof this.target.setPointerCapture === 'function') {
      try { this.target.setPointerCapture(e.pointerId); } catch { /* optional */ }
    }

    const now = performance.now();
    const rec = {
      id: e.pointerId,
      pointerType: e.pointerType || 'mouse',
      button: e.button ?? 0,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      startAt: now,
      dragging: false,
      longFired: false,
      longTimer: setTimeout(() => {
        if (!this._pointers.has(e.pointerId) || rec.dragging) return;
        rec.longFired = true;
        this._emit('longPress', { x: rec.x, y: rec.y, pointerType: rec.pointerType, originalEvent: e });
      }, this.options.longPressMs),
    };
    this._pointers.set(e.pointerId, rec);

    if (this._pointers.size === 2) {
      const [a, b] = [...this._pointers.values()];
      this._pinchDist = Math.hypot(b.x - a.x, b.y - a.y);
      this._pinchAngle = Math.atan2(b.y - a.y, b.x - a.x);
    }

    this._emit('down', { x: rec.x, y: rec.y, pointerId: rec.id, pointerType: rec.pointerType, button: rec.button, originalEvent: e });
  }

  _onPointerMove(e) {
    const rec = this._pointers.get(e.pointerId);
    if (!rec) return;
    if (this.options.preventDefault && e.cancelable) e.preventDefault();

    const dx = e.clientX - rec.x;
    const dy = e.clientY - rec.y;
    rec.x = e.clientX;
    rec.y = e.clientY;

    if (!rec.dragging) {
      const dist = Math.hypot(rec.x - rec.startX, rec.y - rec.startY);
      if (dist >= this.options.dragThresholdPx) {
        rec.dragging = true;
        if (rec.longTimer) { clearTimeout(rec.longTimer); rec.longTimer = 0; }
        this._emit('dragStart', { x: rec.x, y: rec.y, startX: rec.startX, startY: rec.startY, pointerId: rec.id, pointerType: rec.pointerType, originalEvent: e });
      }
    }

    if (rec.dragging && this._pointers.size === 1) {
      this._emit('drag', { x: rec.x, y: rec.y, dx, dy, pointerId: rec.id, pointerType: rec.pointerType, originalEvent: e });
    } else if (this._pointers.size === 2) {
      const [a, b] = [...this._pointers.values()];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const scale = this._pinchDist > 0 ? dist / this._pinchDist : 1;
      const dAngle = angle - this._pinchAngle;
      this._pinchDist = dist;
      this._pinchAngle = angle;
      this._emit('pinch', {
        scale,
        deltaDist: dist - this._pinchDist,
        deltaAngle: dAngle,
        centerX: (a.x + b.x) * 0.5,
        centerY: (a.y + b.y) * 0.5,
        originalEvent: e,
      });
    }
  }

  _onPointerUp(e) {
    const rec = this._pointers.get(e.pointerId);
    if (!rec) return;
    if (rec.longTimer) { clearTimeout(rec.longTimer); rec.longTimer = 0; }
    this._pointers.delete(e.pointerId);
    if (this._pointers.size < 2) this._pinchDist = 0;

    const now = performance.now();
    const dt = now - rec.startAt;
    const totalDx = e.clientX - rec.startX;
    const totalDy = e.clientY - rec.startY;
    const dist = Math.hypot(totalDx, totalDy);

    if (rec.dragging) {
      this._emit('dragEnd', { x: e.clientX, y: e.clientY, dx: totalDx, dy: totalDy, pointerId: rec.id, pointerType: rec.pointerType, originalEvent: e });
      if (dt <= 400 && dist >= this.options.swipeMinPx) {
        const dir = Math.abs(totalDx) >= Math.abs(totalDy)
          ? (totalDx > 0 ? 'right' : 'left')
          : (totalDy > 0 ? 'down' : 'up');
        this._emit('swipe', { direction: dir, dx: totalDx, dy: totalDy, pointerType: rec.pointerType, originalEvent: e });
      }
    } else if (!rec.longFired && dt <= this.options.tapMaxMs) {
      const isDouble = (now - this._lastTapAt) <= this.options.doubleTapMs &&
        Math.hypot(e.clientX - this._lastTapX, e.clientY - this._lastTapY) <= 32;
      this._lastTapAt = now;
      this._lastTapX = e.clientX;
      this._lastTapY = e.clientY;
      this._emit('tap', { x: e.clientX, y: e.clientY, pointerType: rec.pointerType, originalEvent: e });
      if (isDouble) {
        this._emit('doubleTap', { x: e.clientX, y: e.clientY, pointerType: rec.pointerType, originalEvent: e });
      }
    }

    this._emit('up', { x: e.clientX, y: e.clientY, pointerId: rec.id, pointerType: rec.pointerType, originalEvent: e });
  }

  _onPointerCancel(e) {
    const rec = this._pointers.get(e.pointerId);
    if (!rec) return;
    if (rec.longTimer) { clearTimeout(rec.longTimer); rec.longTimer = 0; }
    this._pointers.delete(e.pointerId);
    if (this._pointers.size < 2) this._pinchDist = 0;
    this._emit('cancel', { pointerId: rec.id, pointerType: rec.pointerType, originalEvent: e });
  }

  _onWheel(e) {
    if (this.options.preventDefault && e.cancelable) e.preventDefault();
    this._emit('wheel', { deltaX: e.deltaX, deltaY: e.deltaY, deltaZ: e.deltaZ, ctrlKey: e.ctrlKey, originalEvent: e });
  }
}

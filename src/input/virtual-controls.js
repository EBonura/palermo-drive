// Pure logical primitives for virtual controls (joystick, button, trigger, radial, look surface).
// Zero DOM, CSS, or Three.js dependencies.

export class VirtualJoystick {
  constructor({ radius = 60, deadZone = 0.12, sensitivity = 1.0 } = {}) {
    this.radius = radius;
    this.deadZone = deadZone;
    this.sensitivity = sensitivity;
    this.x = 0;
    this.y = 0;
    this.active = false;
    this.pointerId = null;
    this._originX = 0;
    this._originY = 0;
  }

  start(pointerId, clientX, clientY) {
    this.pointerId = pointerId;
    this.active = true;
    this._originX = clientX;
    this._originY = clientY;
    this.x = 0;
    this.y = 0;
  }

  move(pointerId, clientX, clientY) {
    if (!this.active || pointerId !== this.pointerId) return;
    const dx = clientX - this._originX;
    const dy = clientY - this._originY;
    const dist = Math.hypot(dx, dy);
    const maxR = Math.max(1, this.radius);
    const clamped = Math.min(dist, maxR) / maxR;
    if (clamped <= this.deadZone) {
      this.x = 0;
      this.y = 0;
      return;
    }
    const norm = (clamped - this.deadZone) / (1 - this.deadZone);
    const scale = Math.min(1, norm * this.sensitivity);
    const angle = Math.atan2(dy, dx);
    this.x = Math.cos(angle) * scale;
    this.y = Math.sin(angle) * scale;
  }

  end(pointerId) {
    if (pointerId !== undefined && pointerId !== this.pointerId) return;
    this.active = false;
    this.pointerId = null;
    this.x = 0;
    this.y = 0;
  }
}

export class VirtualLookSurface {
  constructor({ sensitivityX = 1.0, sensitivityY = 1.0, invertY = false } = {}) {
    this.sensitivityX = sensitivityX;
    this.sensitivityY = sensitivityY;
    this.invertY = invertY;
    this.dx = 0;
    this.dy = 0;
    this.pointerId = null;
    this._lastX = 0;
    this._lastY = 0;
  }

  start(pointerId, clientX, clientY) {
    this.pointerId = pointerId;
    this._lastX = clientX;
    this._lastY = clientY;
    this.dx = 0;
    this.dy = 0;
  }

  move(pointerId, clientX, clientY) {
    if (pointerId !== this.pointerId) return { dx: 0, dy: 0 };
    const dx = (clientX - this._lastX) * this.sensitivityX;
    const dy = (clientY - this._lastY) * this.sensitivityY * (this.invertY ? -1 : 1);
    this._lastX = clientX;
    this._lastY = clientY;
    this.dx = dx;
    this.dy = dy;
    return { dx, dy };
  }

  end(pointerId) {
    if (pointerId !== undefined && pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.dx = 0;
    this.dy = 0;
  }
}

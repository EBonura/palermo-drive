// Lightweight screen and modal stack coordinator.
export class ScreenManager {
  constructor(root = null) {
    this.root = root;
    this.stack = [];
  }

  current() {
    return this.stack.length ? this.stack[this.stack.length - 1] : null;
  }

  push(screen) {
    const prev = this.current();
    if (prev && typeof prev.hide === 'function') prev.hide();
    this.stack.push(screen);
    if (this.root && typeof screen.mount === 'function' && !screen.element?.parentNode) {
      screen.mount(this.root);
    }
    if (typeof screen.show === 'function') screen.show();
    if (typeof screen.onEnter === 'function') screen.onEnter();
    return screen;
  }

  pop() {
    if (!this.stack.length) return null;
    const popped = this.stack.pop();
    if (typeof popped.onExit === 'function') popped.onExit();
    if (typeof popped.hide === 'function') popped.hide();
    if (popped.destroyOnPop && typeof popped.destroy === 'function') popped.destroy();
    const next = this.current();
    if (next && typeof next.show === 'function') next.show();
    return popped;
  }

  replace(screen) {
    this.pop();
    return this.push(screen);
  }

  clear() {
    while (this.stack.length) this.pop();
  }
}

export function createScreenManager(root = null) {
  return new ScreenManager(root);
}

// Let the browser own vertical lists and cancelled gestures. A horizontal
// flick is a single step, and must never also launch a mission.
export function browseOnSwipe(el, step) {
  let start, suppress = false;
  el.addEventListener('pointerdown', e => {
    suppress = false;
    start = e.isPrimary && e.button === 0 ? { id:e.pointerId, x:e.clientX, y:e.clientY } : null;
  });
  el.addEventListener('pointercancel', () => { start = null; });
  el.addEventListener('pointerup', e => {
    const p = start;
    start = null;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    suppress = true;
    if (Math.abs(dx) >= 42) step(dx < 0 ? 1 : -1);
  });
  el.addEventListener('click', e => {
    if (!suppress || !e.detail) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    suppress = false;
  }, true);
}

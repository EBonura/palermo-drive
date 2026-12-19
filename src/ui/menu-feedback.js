// Selection is intentionally quieter than accepting or backing out. Menus
// without the full shell (including isolated tests) need no audio context.
let play, haptics, padIndex = -1, touch = false, lastStep = -Infinity, lastPulse = -Infinity;
export function menuPad(index) { padIndex = index; }
function pulse(now) {
  if (!haptics?.() || now - lastPulse < 110 || document.hidden) return;
  lastPulse = now;
  try {
    if (document.documentElement.classList.contains('pd-gp')) {
      const motor = navigator.getGamepads?.()[padIndex]?.vibrationActuator;
      motor?.playEffect?.('dual-rumble', {duration: 24, weakMagnitude: .12, strongMagnitude: 0})?.catch?.(()=>{});
    } else if (touch) navigator.vibrate?.(7);
  } catch { /* Unsupported, blocked or disconnected. */ }
}
export function menuStep() {
  if (!play) return;
  const now = performance.now();
  if (now-lastStep < 72) return;
  lastStep = now;
  play('cursor');
  pulse(now);
}
export function setupMenuFeedback(ui, sound, enabled) {
  play = sound;
  haptics = enabled;
  document.addEventListener('pointerdown', e=>{ touch = e.pointerType==='touch'; }, true);
  document.addEventListener('keydown', ()=>{ touch=false; }, true);
  ui.addEventListener('focusin', e=>{
    if (document.documentElement.matches('.pd-kb,.pd-gp') && e.target.matches('[data-nav], [data-gx]')) menuStep();
  });
  document.addEventListener('click', e=>{
    const b=e.target.closest?.('button');
    if (!b || b.disabled || b.getAttribute('aria-disabled')==='true') return;
    if (b.closest('#spisa')) {
      if (b.matches('[data-row],[data-family]')) menuStep();
      else sound(b.dataset.do==='back'?'back':'tick');
    } else if (!b.closest('.pd-screen.on,.pd-hubbar.on')) return;
    const now=performance.now();
    lastStep=now;
    pulse(now);
  },true);
}

// A sweep across the tab labels previews one destination. Never navigate
// through the intermediate screens, especially Garage (which loads models).
export function setupHubScrub(bar) {
  let finger, over;
  function clear() {
    over?.classList.remove('pd-aim');
    over = finger = null;
  }
  bar.addEventListener('pointerdown', e=>{
    if (!e.isPrimary || e.pointerType!=='touch' || !e.target.closest('[data-hub]')) return;
    finger={id:e.pointerId,x:e.clientX};
    bar.setPointerCapture(e.pointerId);
  });
  bar.addEventListener('pointermove', e=>{
    if (finger?.id!==e.pointerId) return;
    const el = document.elementFromPoint(e.clientX,e.clientY)?.closest('button[data-hub]');
    const next = el && bar.contains(el) ? el : null;
    if (over === next) return;
    over?.classList.remove('pd-aim');
    over = next;
    over?.classList.add('pd-aim');
    if (over && Math.abs(e.clientX-finger.x)>12) menuStep();
  });
  bar.addEventListener('pointerup', e=>{
    if (finger?.id!==e.pointerId) return;
    const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('button[data-hub]');
    clear();
    if (target && bar.contains(target)) target.click();
  });
  bar.addEventListener('lostpointercapture', clear);
  bar.addEventListener('pointercancel',clear);
}

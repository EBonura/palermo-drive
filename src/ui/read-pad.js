// A denied API can throw on every frame. Neither the street nor a fight
// should lose keyboard and touch controls when a browser blocks gamepads.
export function readPad(preferred) {
  if (!navigator.getGamepads) return undefined;
  let slots;
  try { slots = navigator.getGamepads(); }
  catch (error) {
    if (error.name !== 'SecurityError' && error.name !== 'NotAllowedError') throw error;
    return undefined;
  }
  let first = null, previous = null, steering = null, active = null;
  for (const gp of slots || []) {
    if (!gp?.connected) continue;
    first ||= gp;
    if (gp.index === preferred) previous = gp;
    if (gp.buttons.some(pressed)) return gp;
    if (Math.abs(gp.axes[0]) > .12) steering ||= gp;
    if (gp.axes.some(deflected)) active ||= gp;
  }
  return active || steering || previous || first;
}

const pressed = b => b && (b.pressed || b.value > .4);
const deflected = axis => Math.abs(axis) > .5;

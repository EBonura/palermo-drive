// Three owns the context. Suspend world work while it is lost and let only
// successful world draws count toward recovery, even across repeated losses.
export function watchWorldRecovery(canvas, game, world) {
  let held = false, calm = 0, frames = 0, start = 0;
  const state = {
    lost: false, rebuilding: false,
    drawn(now) {
      if (!state.rebuilding) return;
      if (!frames) start = now;
      // Leave time for the streamer to replace the pre-loss tile set.
      calm = ++frames > 20 && world.visiblePending() === 0 ? calm + 1 : 0;
      if (calm < 3 && now - start < 15000) return;
      state.rebuilding = false;
      if (world.hurry === true) world.hurry = false;
      if (held && game.state === 'pause') game.resume();
      held = false;
    },
  };
  const pause = () => {
    if (game.state === 'play') { held = true; game.pause(); }
  };
  canvas.addEventListener('webglcontextlost', () => {
    state.lost = true;
    state.rebuilding = false;
    pause();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    state.lost = false;
    if (!world) {
      if (held && game.state === 'pause') game.resume();
      held = false;
      return;
    }
    pause();
    state.rebuilding = true;
    frames = calm = 0;
    if (world.hurry !== 2) world.hurry = true;
    world.contextRestored();
  });
  return state;
}

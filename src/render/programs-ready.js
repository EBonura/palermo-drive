// Has the graphics driver finished every shader program it was asked for? Asks and never waits.
// The first draw with a program asks for its uniforms, and that question waits for the program AND for everything queued in front of it. The loading screen asks for over a hundred at once,
// so on a phone that has none of them cached one such question could take more than 15 seconds: WebKit gives up on the graphics process at 15 and drops the whole context
// (WebProcess::gpuProcessTimeoutDuration). In the play log of 22 Dec 2026 a third of the iPhone visits lost their context, most within ten seconds of the first draw. docs/PERF.md "Shaders nobody waits for".
// Without KHR_parallel_shader_compile three.js answers yes at once and everything is as it was.
const GIVE_UP = 60000;   // a driver that has not finished a single program for this long never will: draw anyway

export function createProgramGate(renderer, now = () => performance.now()) {
  let since = 0, left = 0;
  // the first no ends the round: one question while it waits (three.js remembers a yes)
  const ready = () => {
    for (const p of renderer.info.programs) if (!p.isReady()) return false;
    return true;
  };
  const waiting = () => { let n = 0; for (const p of renderer.info.programs) if (!p.isReady()) n++; return n; };
  return {
    ready,
    // may this frame be drawn? For the moments when nobody sees the canvas: the loading screen, and the rebuild after a lost context
    open() {
      if (ready()) { since = 0; return true; }
      const n = waiting();
      if (!since || n !== left) { since = now(); left = n; }
      return now() - since > GIVE_UP;
    },
  };
}

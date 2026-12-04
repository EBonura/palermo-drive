// Cooperative frame budget and slicing shared by streaming, props, and shader warm-up.
export const slice = { t0: 0, ms: 1.5 };
export const sliceOver = () => performance.now() - slice.t0 > slice.ms;

class FrameBudgetCoordinator {
  constructor() {
    this.frameStart = 0;
    this.targetMs = 16.67;
    this.hurry = false;
    this.ewmaMs = 16.67;
    this.lastFrameStart = 0;
    this.loadTier = 0; // 0: normal, 1: mild pressure (hysteresis), 2: heavy pressure
  }

  beginFrame(now, targetMs = 16.67, hurry = false, clockNow = performance.now()) {
    const perfNow = clockNow;
    if (this.lastFrameStart > 0) {
      const dt = Math.max(0, Math.min(250, perfNow - this.lastFrameStart));
      this.ewmaMs = this.ewmaMs * 0.88 + dt * 0.12;
      // Hysteresis prevents adaptive budget oscillation around the 16.67 ms boundary.
      if (this.loadTier === 0 && this.ewmaMs > targetMs * 1.25) this.loadTier = 1;
      else if (this.loadTier === 1 && this.ewmaMs > targetMs * 1.65) this.loadTier = 2;
      else if (this.loadTier === 2 && this.ewmaMs < targetMs * 1.35) this.loadTier = 1;
      else if (this.loadTier === 1 && this.ewmaMs < targetMs * 1.05) this.loadTier = 0;
    }
    this.lastFrameStart = perfNow;
    this.frameStart = perfNow;
    this.targetMs = targetMs > 0 ? targetMs : 16.67;
    this.hurry = Boolean(hurry);
  }

  elapsed() {
    return this.frameStart > 0 ? performance.now() - this.frameStart : 0;
  }

  remaining(reserveMs = 4.0) {
    if (this.frameStart <= 0) return Infinity;
    return (this.targetMs - reserveMs) - (performance.now() - this.frameStart);
  }

  over(reserveMs = 4.0) {
    if (this.hurry || this.frameStart <= 0) return false;
    return this.remaining(reserveMs) <= 0;
  }

  claim(maxMs, minMs = 0.4, reserveMs = 4.0) {
    if (this.hurry || this.frameStart <= 0) return maxMs;
    const scale = this.loadTier === 2 ? 0.55 : this.loadTier === 1 ? 0.78 : 1;
    const scaledMax = Math.max(minMs, maxMs * scale);
    const rem = this.remaining(reserveMs);
    if (rem <= 0) return minMs;
    return Math.max(minMs, Math.min(scaledMax, rem));
  }
}

export const frameBudget = new FrameBudgetCoordinator();

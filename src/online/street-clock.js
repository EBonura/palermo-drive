// Relay state carries sender-relative ticks, not UTC. Reuse the game's
// uncached version response for shared route time, including after resume.
// Scheduled street motion and traffic lights use this estimate; local play and timers stay untouched.
let offset = 0;

export function streetNow() {
  return Date.now() + offset;
}

export function syncStreetClock(headers, elapsed, received = Date.now()) {
  if (!(elapsed >= 0 && elapsed <= 2000) || !Number.isFinite(received)) return;
  // A cached Date can be old even if this round trip was short.
  if (Number(headers?.get?.('Age') ?? 0) !== 0) return;
  const stamp = headers?.get?.('Date');
  const server = Date.parse(stamp);
  if (!Number.isFinite(server) || new Date(server).toUTCString() !== stamp) return;

  // HTTP dates are truncated to seconds. At receipt, server time lies
  // between the stamped second and its end plus the full round trip.
  // Keep an already plausible estimate (especially a phone's network
  // clock) instead of moving vendors on every refresh.
  const delta = received + offset - server;
  if (delta >= 0 && delta <= 1000 + elapsed) return;
  offset = server + 500 + Math.round(elapsed / 2) - received;
}

// Estimate one-way latency from the existing HELLO exchange. Discard samples
// from backgrounded tabs and slow handshakes. HTTP remains the fallback.
export function syncRelayTime(server, elapsed, received = Date.now()) {
  if (!Number.isSafeInteger(server) || server < 1700000000000 || server > 4102444800000 ||
      !(elapsed >= 0 && elapsed <= 250) || !Number.isFinite(received)) return;
  offset = server + Math.round(elapsed / 2) - received;
}

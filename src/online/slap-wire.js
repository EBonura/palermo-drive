// The CAFUḌḌA between players (docs/ONLINE.md, "Slaps"). No DOM, no socket.
// Seeing a swing: a person on foot has no wheel, so their state's steer byte says it: full lock to one side, then the other for the next swing, 0 otherwise.
// A relay or a game from before this reads it as steering, which a person's picture ignores.
// Landing one: the slapper's phone sees the other player in front and tells that player's phone with one direct frame (TO) of 3 bytes, [SLAP 9][nx i8][nz i8], the way to be sent.
export const SLAP = 9;
export const SWING_STEER = 0.7;             // the steer byte's full lock (src/online/wire.js)
export const SWING_MS = 700;                // how long the state says it
export const REACH = 2.4;                   // m, slapper to the other as drawn (a swing reaches 2 m, and the picture is a little late)
export const CAR_HALF = 1.1;                // m: half a car's width, taken off the distance to a car that is slapped
export const RX_MAX_DIST_CAR = 6;           // m: the same belief for a driver slapped from the street
export const RX_MAX_DIST = 4.5;             // m: a slap is only believed from somebody drawn this close
export const RX_GAP_MS = 1500;              // one stagger at a time, whoever it is from
export const TX_GAP_MS = 600;               // under the relay's two TO a second, shared with the bumps and the drinks

export const isSwing = (steer, before) => before !== undefined && Math.abs(steer) > SWING_STEER - 0.01 && steer !== before;
export function packSlap(nx, nz) {
  const q = v => Math.max(-127, Math.min(127, Math.round(v * 127))) & 255;
  return Uint8Array.of(SLAP, q(nx), q(nz));
}
// the direct bytes from a stranger as a unit vector, or null
export function readSlap(b) {
  if (!b || b.length !== 3 || b[0] !== SLAP) return null;
  const i8 = v => v > 127 ? v - 256 : v, x = i8(b[1]), z = i8(b[2]), m = Math.hypot(x, z);
  return m > 0 ? { nx: x / m, nz: z / m } : null;
}

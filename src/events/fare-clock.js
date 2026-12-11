// The clock of a ride (src/events/event-fares.js), by the length of its line: seconds given to drive `len` metres. Apart from the game so that the route check
// (tools/route-check/drive.mjs) holds its test drives to the very clock a player gets. tight: an urgent run's own factor (URGENT_TIGHT).
export const fareClock = (len, { urgent = false, slow = false, tight = 1 } = {}) => urgent ? len / (17.5 * tight) + 18 : len / 8.4 + (slow ? 30 : 22);   // slow: the pulle and the night clients

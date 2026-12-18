// The two halves of the game's day for its events (the owner, 7 Dec 2026: "let's define a day and a night, and all events will respect either one or the other"):
// NIGHT 19:00 to 04:00 (the dancehall, the tarantella, the cornetto kiosks, the Festino's fireworks, the rave, the clandestine race, the appartati, the pub pint and the drinks,
// u spacciaturi, the quiet job, the night fares and calls) and DAY 04:00 to 19:00 (the pedalò, the arrotini, and the day-only fares and calls). Game hours, wrapping midnight.
// The light is not this: the sky, the lamps and the lit windows still follow the sun (src/environment/daynight.js, game.time.isNight).
export const NIGHT_HOURS = [19, 4];
export const DAY_HOURS = [NIGHT_HOURS[1], NIGHT_HOURS[0]];
export const inNightHours = (h, [a, b] = NIGHT_HOURS) => { if (!Number.isFinite(h)) return false; h = ((h % 24) + 24) % 24; return a <= b ? h >= a && h < b : h >= a || h < b; };
// All pubs serve through the game's night. Some start serving earlier.
export const pubServing = (night, hour, open) => night || (!!open && inNightHours(hour, open));
export const inDayHours = h => Number.isFinite(h) && !inNightHours(h);
export const nightEventsNow = game => !!(game && game.time && inNightHours(game.time.hour));

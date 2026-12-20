// One shared day every 12 real minutes. Derive it from the same UTC
// estimate as the street timetable so a late join or a pause cannot drift.
export const DAY_MS = 12 * 60000;
export const HOUR_MS = DAY_MS / 24;
export const worldHour = ms => (ms % DAY_MS) / HOUR_MS;
export function untilHour(hour, target) {
  const seconds = Math.ceil(((target - hour + 24) % 24) * HOUR_MS / 1000);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

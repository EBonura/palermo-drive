// The old race flag records a win (1) or an attempt (2), with no finishing
// position. Keep it for the win counter and remember podium finishes separately.
import { RACES } from '../events/event-places.js';

export const eventKey = 'palermoDrive.events.v1';
const races = [...RACES.map(r => r.id), 'pedalo'];
export function readProgress() {
  const progress = { fares: 0, food: {}, races: {}, podiums: {}, pubs: {}, done: {} };
  try {
    const saved = JSON.parse(localStorage.getItem(eventKey));
    if (Number.isFinite(saved?.fares)) progress.fares = saved.fares;
    for (const key of ['food', 'races', 'podiums', 'pubs', 'done']) {
      const value = saved?.[key];
      if (value && typeof value === 'object' && !Array.isArray(value)) progress[key] = value;
    }
  } catch { /* storage unavailable */ }
  return progress;
}

export function raceWins(progress) {
  return { won: races.filter(id => progress.races[id] === 1).length, total: races.length };
}

export function recordRace(progress, id, place) {
  if (place === 1) progress.races[id] = 1;
  else if (!progress.races[id]) progress.races[id] = 2;
  if (place >= 1 && place <= 3) progress.podiums[id] = 1;
}

export function missionStatus(progress, id) {
  const kind = id.split(':', 1)[0];
  if (kind === 'race' || kind === 'pedalo') {
    const result = progress.races[kind === 'race' ? id.slice(5) : 'pedalo'];
    return { done: result === 1, tried: result === 2, best: 0 };
  }
  const d = progress.done[id];
  const done = !!d || (kind === 'food' && !!progress.food[id.slice(5)]) || (kind === 'pub' && !!progress.pubs[id]);
  return { done, tried: false, best: d?.best > 0 ? d.best : 0 };
}

export const carriesPassenger = kind => kind === 'fare' || kind === 'urgent';

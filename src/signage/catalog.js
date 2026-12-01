// Figure numbers refer to D.P.R. 495/1992. The accessible parking face follows D.P.R. 151/2012.

import { SIGNAGE_PROFILE } from './profile.js';

export const { min: SPEED_MIN, max: SPEED_MAX } = SIGNAGE_PROFILE.speed;
export const SIGN_CATALOG = Object.freeze(SIGNAGE_PROFILE.signs.map(({ id, category, shape, width, height, graphic, figure }) =>
  Object.freeze({ id, category, shape, width, height, thickness: SIGNAGE_PROFILE.defaultThickness, graphic, figure })));

const byId = new Map(SIGN_CATALOG.map(sign => [sign.id, sign]));
const aliases = new Map();
for (const sign of SIGN_CATALOG) {
  aliases.set(sign.id, sign.id);
  if (!sign.figure) continue;
  for (const prefix of ['ii:', 'ii.', 'ii', 'ii/']) aliases.set(prefix + sign.figure, sign.id);
  if (/[a-z]$/.test(sign.figure)) {
    const subfigure = sign.figure.slice(0, -1) + '/' + sign.figure.at(-1);
    for (const prefix of ['ii:', 'ii.', 'ii']) aliases.set(prefix + subfigure, sign.id);
  }
}
for (const { id, values } of SIGNAGE_PROFILE.aliases) {
  for (const value of values) aliases.set(value, id);
}

function speedValue(raw) {
  const tagged = raw.match(/(?:maxspeed|(?:speed[_\s-]*)?limit|ii[:.]?(?:50|71)|(?:^it:|^)(?:50|71)(?=\[))\s*[:=\/_\s.\[]+\s*(\d{1,3})(?:\]|\s|$)/i);
  const bare = raw.match(/^\s*(\d{1,3})\s*(?:km\/?h|kmh)?\s*$/i);
  const value = Number((tagged || bare)?.[1]);
  return Number.isInteger(value) && value >= SPEED_MIN && value <= SPEED_MAX ? value : null;
}

/** Resolve a compact baked sign item into a renderable descriptor. */
export function resolveSign(item) {
  if (!item || item.k !== 'sign' || item.sid == null) return null;
  const raw = Array.isArray(item.sid) ? item.sid.join(';') : String(item.sid);
  const clean = raw.toLowerCase().trim().replace(/^traffic_sign\s*[=:]\s*/, '');
  const placement = { direction: item.dir ?? null, provenance: item.prov ?? null, osmId: item.oid ?? null };
  const tokens = clean.split(/[;,|]/).map(value => value.trim()).filter(Boolean);
  let descriptor = null;
  for (const token of tokens) {
    const id = aliases.get(token.replace(/^it:/, ''));
    if (id) { descriptor = byId.get(id); break; }
  }
  const speedSign = /(?:speed[-_ ]?limit|limit_|maxspeed|ii[:.]?(?:50|71)(?=\D|$)|(?:^it:|^)(?:50|71)(?=\[))/i.test(clean);
  const speed = speedValue(clean) ?? (speedSign ? speedValue(String(item.v ?? '')) : null);
  if (speedSign || speed !== null) {
    if (speed === null) return null;
    const end = descriptor?.id === 'prohibition.end-speed-limit' ||
      /(?:end[-_ .]speed|ii[:.]?71(?=\D|$)|(?:^it:|^)71(?=\[))/i.test(clean);
    const base = byId.get(end ? 'prohibition.end-speed-limit' : 'prohibition.speed-limit');
    return Object.freeze({ ...base, ...placement, id: `${base.id}.${speed}`, graphic: `${base.graphic}:${speed}`, value: speed });
  }
  if (!descriptor) return null;
  return Object.freeze({ ...descriptor, ...placement });
}

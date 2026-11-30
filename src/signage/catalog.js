// Figure numbers refer to D.P.R. 495/1992. The accessible parking face follows D.P.R. 151/2012.

const define = (id, category, shape, width, height, graphic, figure = null) =>
  Object.freeze({ id, category, shape, width, height, thickness: 0.035, graphic, figure });

const warning = (id, graphic, figure) => define(id, 'warning', 'triangle', 0.9, 0.78, graphic, figure);
const disk = (id, category, graphic, figure) => define(id, category, 'circle', 0.6, 0.6, graphic, figure);
export const SPEED_MIN = 5;
export const SPEED_MAX = 200;

export const SIGN_CATALOG = Object.freeze([
  define('priority.stop', 'priority', 'octagon', 0.6, 0.6, 'stop', '37'),
  define('priority.give-way', 'priority', 'inverted-triangle', 0.9, 0.78, 'give-way', '36'),
  define('priority.road', 'priority', 'diamond', 0.6, 0.6, 'priority-road', '44'),
  define('priority.end-road', 'priority', 'diamond', 0.6, 0.6, 'end-priority-road', '42'),
  disk('prohibition.no-entry', 'prohibition', 'no-entry', '47'),
  disk('prohibition.no-parking', 'prohibition', 'no-parking', '74'),
  disk('prohibition.no-stopping', 'prohibition', 'no-stopping', '75'),
  disk('prohibition.no-vehicles', 'prohibition', 'no-vehicles', '46'),
  disk('prohibition.no-overtaking', 'prohibition', 'no-overtaking', '48'),
  disk('prohibition.speed-limit', 'prohibition', 'speed-limit', '50'),
  disk('prohibition.end-speed-limit', 'prohibition', 'end-speed-limit', '71'),
  disk('mandatory.left', 'mandatory', 'mandatory-left', '80b'),
  disk('mandatory.right', 'mandatory', 'mandatory-right', '80c'),
  disk('mandatory.straight', 'mandatory', 'mandatory-straight', '80a'),
  disk('mandatory.keep-left', 'mandatory', 'keep-left', '82a'),
  disk('mandatory.keep-right', 'mandatory', 'keep-right', '82b'),
  disk('mandatory.roundabout', 'mandatory', 'roundabout', '84'),
  disk('mandatory.cycleway', 'mandatory', 'cycleway', '90'),
  warning('warning.pedestrian-crossing', 'crossing', '13'),
  warning('warning.speed-bump', 'speed-bump', '2'),
  warning('warning.narrowing', 'narrowing', '17'),
  warning('warning.narrowing-left', 'narrowing-left', '18'),
  warning('warning.narrowing-right', 'narrowing-right', '19'),
  warning('warning.roadworks', 'roadworks', '383'),
  warning('warning.general-danger', 'general-danger', '35'),
  define('information.crossing', 'information', 'square', 0.6, 0.6, 'crossing-location', '303'),
  define('information.parking', 'information', 'square', 0.6, 0.6, 'parking', '76'),
  define('information.accessible-parking', 'information', 'rectangle', 0.4, 0.6, 'accessible-parking', '79a'),
  define('information.bus-stop', 'information', 'rectangle', 0.4, 0.6, 'bus-stop', '358'),
  define('information.taxi', 'information', 'rectangle', 0.4, 0.6, 'taxi', '375'),
  define('information.one-way', 'information', 'rectangle', 0.8, 0.25, 'one-way'),
  define('information.one-way-left', 'information', 'rectangle', 0.8, 0.25, 'one-way-left'),
  define('information.one-way-front', 'information', 'square', 0.6, 0.6, 'one-way-front', '349'),
  define('information.dead-end', 'information', 'square', 0.6, 0.6, 'dead-end', '309'),
  define('supplementary.all-day', 'supplementary', 'supplementary-panel', 0.4, 0.2, 'panel-all-day'),
  define('supplementary.except-bicycles', 'supplementary', 'supplementary-panel', 0.4, 0.25, 'panel-except-bicycles'),
]);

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
function register(id, values) {
  for (const value of values) aliases.set(value, id);
}

register('priority.stop', ['stop', 'stop sign', 'stop_sign', 'it:ii:37', 'it:ii.37', 'ii:37', 'ii.37']);
register('priority.give-way', ['give_way', 'give-way', 'give way', 'yield', 'it:ii:36', 'it:ii.36', 'ii:36', 'ii.36']);
register('prohibition.no-entry', ['no_entry', 'no-entry', 'no entry', 'entry forbidden', 'it:ii:47', 'it:ii.47', 'ii:47', 'ii.47']);
register('prohibition.no-parking', ['no_parking', 'no-parking', 'no parking', 'parking prohibition', 'it:ii:74', 'it:ii.74', 'ii:74', 'ii.74']);
register('prohibition.no-stopping', ['no_stopping', 'no-stopping', 'no stopping', 'no_stop', 'no-stop', 'no stopping or standing', 'it:ii:75', 'it:ii.75', 'ii:75', 'ii.75']);
register('prohibition.no-vehicles', ['no_vehicles', 'no-vehicles', 'no vehicles', 'vehicles_prohibited']);
register('prohibition.no-overtaking', ['no_overtaking', 'no-overtaking', 'no overtaking', 'overtaking_prohibited']);
register('prohibition.end-speed-limit', ['end_speed_limit', 'end-speed-limit', 'end speed limit', 'speed_limit_end', 'end_of_speed_limit', 'it:ii:71', 'it:ii.71', 'ii:71', 'ii.71']);
register('mandatory.left', ['mandatory:left', 'mandatory:left_turn', 'turn_left', 'turn-left', 'left turn', 'left']);
register('mandatory.right', ['mandatory:right', 'mandatory:right_turn', 'turn_right', 'turn-right', 'right turn', 'right']);
register('mandatory.straight', ['mandatory:straight', 'straight', 'straight_ahead', 'straight-ahead', 'ahead']);
register('mandatory.keep-left', ['keep_left', 'keep-left', 'pass_left', 'pass-left']);
register('mandatory.keep-right', ['keep_right', 'keep-right', 'pass_right', 'pass-right']);
register('mandatory.roundabout', ['roundabout', 'mandatory:roundabout', 'mini_roundabout']);
register('warning.pedestrian-crossing', ['crossing', 'pedestrian_crossing', 'pedestrian-crossing', 'crossing_warning', 'crossing-warning', 'it:ii:13', 'it:ii.13', 'ii:13', 'ii.13']);
register('information.parking', ['parking', 'parking_sign', 'parking-sign', 'amenity=parking']);
register('information.bus-stop', ['bus_stop', 'bus-stop', 'bus stop', 'busstop']);
register('information.one-way', ['one_way', 'one-way', 'one way', 'oneway', 'oneway=yes', 'oneway:yes']);
register('priority.road', ['priority_road', 'right_of_way']);
register('priority.end-road', ['end_priority_road']);
register('warning.speed-bump', ['speed_bump', 'hump']);
register('warning.roadworks', ['roadworks', 'road_works']);
register('warning.narrowing', ['narrowing', 'road_narrows']);
register('warning.general-danger', ['other_danger', 'general_danger']);
register('information.crossing', ['pedestrian_crossing_location']);
register('information.accessible-parking', ['accessible_parking', 'disabled_parking']);
register('information.dead-end', ['dead_end', 'no_through_road']);
register('information.taxi', ['taxi', 'taxi_stand']);
register('mandatory.cycleway', ['cycleway', 'cycle_path']);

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

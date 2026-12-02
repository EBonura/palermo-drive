// Opt-in target poses for the existing pedestrian raster figure. Coordinates
// are design units; source vehicle anchors are in metres relative to the seat.
import profile from './fallback-profile.json' with { type: 'json' };

const D = (value, fallback) => value === undefined ? fallback : value;

function bend(start, target, first, second, pole) {
  const delta = target.map((value, i) => value - start[i]);
  const distance = Math.hypot(...delta);
  const reach = Math.min(first + second - 1e-5, Math.max(Math.abs(first - second) + 1e-5, distance));
  const dir = distance > 1e-8 ? delta.map(value => value / distance) : [0, -1, 0];
  const projection = pole.reduce((sum, value, i) => sum + value * dir[i], 0);
  let perpendicular = pole.map((value, i) => value - projection * dir[i]);
  let length = Math.hypot(...perpendicular);
  if (length < 1e-8) { perpendicular = [dir[1], -dir[0], 0]; length = Math.hypot(...perpendicular) || 1; }
  perpendicular = perpendicular.map(value => value / length);
  const along = (first * first - second * second + reach * reach) / (2 * reach);
  const offset = Math.sqrt(Math.max(0, first * first - along * along));
  return {
    joint: start.map((value, i) => value + dir[i] * along + perpendicular[i] * offset),
    end: start.map((value, i) => value + dir[i] * reach),
    reachable: distance <= first + second && distance >= Math.abs(first - second),
    error: Math.abs(distance - reach),
  };
}

/** Resolve a figure's limb joints against vehicle seat, hand and foot anchors. */
export function resolveRiderRasterPose(person, anchors, { unitsPerMetre = 12 } = {}) {
  const keys = ['seat', 'leftHand', 'rightHand', 'leftFoot', 'rightFoot'];
  if (!(unitsPerMetre > 0) || !keys.every(key => Array.isArray(anchors?.[key]) && anchors[key].length === 3 && anchors[key].every(Number.isFinite))) {
    throw new TypeError('Finite seat, hand and foot anchors and a positive scale are required');
  }
  const { leg: legScale, torso: torsoScale } = profile.raster.scale;
  const leg = D(person.leg, 19) * legScale, tor = D(person.tor, 14) * torsoScale;
  const hx = 3 + (person.fem ? 0.1 : 0), aw = D(person.tw, 12) * 0.36 + 1.7;
  const hipY = Math.max(3, 3 - Math.min(anchors.leftFoot[1] - anchors.seat[1], anchors.rightFoot[1] - anchors.seat[1]) * unitsPerMetre);
  const target = key => anchors[key].map((value, i) => (value - anchors.seat[i]) * unitsPerMetre + (i === 1 ? hipY : 0));
  const legs = [], arms = [];
  for (const [side, prefix] of [[1, 'left'], [-1, 'right']]) {
    const hip = [side * hx, hipY, 0], shoulder = [side * aw, hipY + tor - 2, D(person.stoop, 0) * 1.6 * Math.max(0, (tor - 2) / tor)];
    const foot = target(`${prefix}Foot`); foot[1] += 2.1;
    legs.push(bend(hip, foot, (leg - 3.1) / 2, (leg - 3.1) / 2, [0, 0, 1]));
    arms.push(bend(shoulder, target(`${prefix}Hand`), tor * 0.46, tor * 0.44, [0, -1, 0]));
  }
  return { hipY, legs, arms };
}

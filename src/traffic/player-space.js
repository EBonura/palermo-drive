// The traffic planner observes a player before placing new cars. Garage
// dimensions are shared with the wall probes. For a borrowed vehicle
// the peer receives its street model instead of the closest garage type.
import { FOOT } from '../player/player-footprint.js';

// Match the stateFrame grid on both sides of a tight passing decision.
// Only the traffic planner sees the rounded pose. Player motion stays continuous.
export const streetCoord = value => (Math.round(value * 20) + 0) / 20;
const TAU = Math.PI * 2;

export function playerSpace(o, x, z, th, type, local, garage, types) {
  const walk = type === 'foot';
  const borrowed = !local && type?.startsWith('street:') && types[type.slice(7)];
  const body = local || garage?.[type] || FOOT;
  o.x = streetCoord(x);
  o.z = streetCoord(z);
  th = (Math.round(((th % TAU) + TAU) % TAU / TAU * 65536) & 65535) / 65536 * TAU;
  o.dx = walk ? 0 : Math.sin(th);
  o.dz = walk ? 1 : Math.cos(th);
  // Leave a little extra room for a pedestrian's stride.
  o.l = walk ? .48 : borrowed ? borrowed.L * .5 : body.hl;
  o.w = walk ? .48 : borrowed ? borrowed.W * .5 : body.hw;
  return o;
}

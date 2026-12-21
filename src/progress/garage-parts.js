// Each upgrade is bought once, even when several vehicles can fit it.
// Keep compatible rides so the journal can point to the next missing part.
import { VEHICLES, PARTS, TREES, partOpts, treeNodes } from '../garage/garage.js';

const catalogue = [];
for (const part of PARTS) {
  if (part.power) continue;
  const id = part.id, tree = !!TREES[id], entries = new Map();
  for (const vehicle of VEHICLES) {
    const options = tree ? treeNodes(id, vehicle.id) : partOpts(id, vehicle.id);
    for (const option of options) {
      if (option.price <= 0) continue;
      if (!entries.has(option.id)) entries.set(option.id, { part: id, option, tree, vehicles: [] });
      entries.get(option.id).vehicles.push(vehicle);
    }
  }
  catalogue.push(...entries.values());
}
const owns = (garage, { part, option, tree }) => tree ? garage.ownsNode(part, option.id) : garage.ownsPart(part, option.id);
export const partTarget = catalogue.length;
export function ownedParts(garage) {
  let n = 0;
  for (const entry of catalogue) if (owns(garage, entry)) n++;
  return n;
}
export const ownedVehicles = garage => VEHICLES.filter(v => garage.ownsVehicle(v.id)).length;
export function garageProgress(garage) {
  return { have: ownedVehicles(garage) + ownedParts(garage), of: VEHICLES.length + partTarget };
}

export function nextMissingPart(garage) {
  let fallback = null;
  for (const entry of catalogue) {
    if (owns(garage, entry)) continue;
    const { part, option, vehicles } = entry;
    const vehicle = vehicles.find(v => v.id === garage.type && garage.ownsVehicle(v.id)) || vehicles.find(v => garage.ownsVehicle(v.id));
    if (vehicle) return { part, option, vehicle };
    fallback ??= { part, option, vehicle: vehicles[0] };
  }
  return fallback;
}

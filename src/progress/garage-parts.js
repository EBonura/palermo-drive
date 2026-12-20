// The garage sells a node once across compatible vehicles. Its selectable
// finishes are not purchases. Count only items the player can actually buy.
import { VEHICLES, PARTS, TREES, partOpts, treeNodes } from '../garage/garage.js';

const catalogue = [];
for (const part of PARTS) {
  if (part.power) continue;
  const id = part.id, tree = !!TREES[id], seen = new Set();
  for (const vehicle of VEHICLES) {
    const options = tree ? treeNodes(id, vehicle.id) : partOpts(id, vehicle.id);
    for (const option of options) {
      if (option.price <= 0 || seen.has(option.id)) continue;
      seen.add(option.id);
      catalogue.push({ part: id, id: option.id, tree });
    }
  }
}
export const partTarget = catalogue.length;
export function ownedParts(garage) {
  let n = 0;
  for (const { part, id, tree } of catalogue)
    if (tree ? garage.ownsNode(part, id) : garage.ownsPart(part, id)) n++;
  return n;
}

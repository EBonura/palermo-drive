// The coarse shoreline cuts across this concrete deck. Keep the rendered
// deck, the sea mask and the surface used by the crowd on one footprint.
export const MOLE_TOP = 2.36;
const west = -7645, elbow = -7637, east = -7465;
const north = -9412, south = -9398, head = -9384;
export const MOLE_OUTLINE = [
  west, north, east, north, east, south, elbow, south, elbow, head, west, head
];
export function onSferracavalloMole(x, z) {
  return x <= east && x >= west && z >= north && z <= (x <= elbow ? head : south);
}

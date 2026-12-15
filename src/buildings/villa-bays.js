// Mondello and Valdesi. Paired shutters either side of a shaded entrance,
// light stone thresholds and a covered terrace looking onto the garden.
// https://www.immobiliare.it/annunci/124585149/ (Viale Aiace)
// https://www.booking.com/hotel/it/villa-mallandrino.de.html (Mondello)
// The broad rural zone overlaps villa streets on the west side of the
// mapped garden district, including Via Capo Gallo and Via Santocanale.
// Keep the same function in street planting and in the wall builder.
const gardenZones = new Set(['villini', 'mondello', 'valdesi', 'tn']);
export function isVillaZone(zone, x, z) {
  return gardenZones.has(zone) || (zone === 'rural' && x >= -5050 && x <= -3750 && z >= -10000 && z <= -8750);
}

const entrances = new Set(['g_door', 'g_door2', 'fis_door', 'g_lib', 'g_portone']);
const residential = new Set([...entrances, 'g_win', 'fis_win', 'blank_g', 'g_garage']);
const garden = ['res_b', 'fis_win', 'res_a', 'g_win', 'lib_up_a'];
const doors = ['g_door2', 'g_door', 'fis_door'];

// A hipped roof can leave less than a metre of wall for the entire
// upstairs. Share the available height, keeping the measured eave fixed.
export function fitVillaFloors(floors, height, slope) {
  const minGround = 2.65 + slope;
  if (!floors.nUp || (height - floors.g0 >= 2.45 * floors.nUp && floors.g0 >= minGround)) return;
  const upper = Math.min(floors.nUp, Math.max(0, Math.floor((height - minGround) / 2.45)));
  floors.nUp = upper;
  floors.g0 = upper ? Math.max(minGround, height / (upper + 1)) : height;
}

// Run after the normal facade draw so that changing one door never moves
// another wall, shop or roof prop. Keep coherent stretches in a single quad.
export function villaBays(runs, count, front, liberty, seed) {
  if (count < 2 || !runs.every(r => residential.has(r.lay))) return;
  const entry = runs.find(r => entrances.has(r.lay));
  const hasGarage = front && count >= 3 && runs.some(r => r.lay === 'g_garage');
  const window = liberty ? 'lib_up' : garden[seed % garden.length];
  const bay = (lay, n) => {
    if (!n) return;
    // Let long runs vary the shutters within the original strip. Short
    // pairs keep their symmetry, including either side of a porch.
    if (lay === window && !liberty && n >= 3) lay = 'villa_windows';
    runs.push({ lay, n });
  };
  runs.length = 0;
  if (!front) {
    // Keep occasional blind service walls. A side door stays at the end,
    // leaving a continuous strip of shutters under the upper windows.
    if (entry) bay(entry.lay, 1);
    bay(!entry && seed % 5 === 0 ? 'blank_g' : window, count - (entry ? 1 : 0));
    return;
  }
  const left = seed % 2 === 0, n = count - (hasGarage ? 1 : 0);
  const mid = left ? Math.floor(n / 2) : Math.floor((n - 1) / 2);
  if (hasGarage && left) bay('g_garage', 1);
  bay(window, mid);
  bay(liberty ? 'g_lib' : entry?.lay || doors[seed % doors.length], 1);
  const porch = n >= 3 ? runs[runs.length - 1] : undefined;
  bay(window, n - mid - 1);
  if (hasGarage && !left) bay('g_garage', 1);
  return porch;
}

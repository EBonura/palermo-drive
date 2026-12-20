// A passenger rides beside the driver in two cars in five and behind them
// in one in five. Keep those passengers in place while the driver steps out.
export const CREW = { anyone: 0, driver: 1, law: 2 };   // anyone: as above; driver: the driver alone (the taxi, between fares); law: two officers in front, always
// A vehicle id is also the passenger list. Reuse the exact same decisions on
// theft, even for a spectator who never rendered the incoming car.
export const cabinSeed = id => Math.imul(id + 1, 0x9E3779B1) >>> 0;
export const occupantId = (h, q) => (h >>> (q * 5 + 3)) + q * 7;
export function seatIndex(h, q, seats, crew = CREW.anyone) {
  if (q === 0) return 0;
  if (!seats || seats.length < 2 || crew === CREW.driver) return -1;
  if (q === 1) return crew === CREW.law || (h & 255) < 102 ? 1 : -1;
  if (crew !== CREW.anyone || seats.length < 4 || ((h >>> 8) & 255) >= 51) return -1;
  return 2 + ((h >>> 16) & 1);
}
export function seatPeople(peds, seats, id, A, o, th, fade, crew = 0, driverOut = false) {
  const h = cabinSeed(id), px = A[o + 12], py = A[o + 13], pz = A[o + 14], law = crew === CREW.law;
  for (let q = driverOut ? 1 : 0; q < 3; q++) {
    const index = seatIndex(h, q, seats, crew);
    if (index < 0) continue;
    const P = seats[index], x = P[0], y = P[1], z = P[2];
    peds.occupant(occupantId(h, q), A[o] * x + A[o + 4] * y + A[o + 8] * z + px, A[o + 1] * x + A[o + 5] * y + A[o + 9] * z + py, A[o + 2] * x + A[o + 6] * y + A[o + 10] * z + pz, th, fade, law);
  }
}

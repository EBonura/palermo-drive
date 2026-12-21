// Timetabled departures can run as soon as their road tile is complete.
// Private route pruning (edge.alive) waits for the whole streaming burst.
// Depending on it here starts the slower device with only six cars and
// leaves gaps in queues even after both clients have loaded the same roads.
const atBorder = n => Math.abs(n - 500 * Math.round(n / 500)) < .1;

export function sharedDensity(graph, lanePerCar, maxVehicles) {
  const { NX, NZ, NOUT } = graph;
  let version = -1, cx, cz, metres, limit;
  // Exclude dead-end spurs from the budget without waiting for city-wide
  // connectivity. Follow at most eight forced turns and stop at a junction
  // or tile border. A neighbour arriving later must not change this result.
  function connects(e) {
    for (let i = 0; i < 8; i++) {
      const out = NOUT[e.b];
      if (out.length > (e.rev >= 0 ? 2 : 1)) return true;
      if (atBorder(NX[e.b]) || atBorder(NZ[e.b])) return true;
      const next = out[0]?.id === e.rev ? out[1] : out[0];
      if (!next) return false;
      e = next;
    }
    return true;
  }
  function visit(e) {
    if (e.ped || !e.tile.done) return;
    const dx = (NX[e.a] + NX[e.b]) * .5 - cx;
    const dz = (NZ[e.a] + NZ[e.b]) * .5 - cz;
    if (dx * dx + dz * dz < 140 * 140 && connects(e)) metres += e.len * e.den;
  }
  return (x, z) => {
    // The focus is snapped to 4 m cells. Tile completion and retirement
    // change graph.version, so there is no frame-based refresh timer.
    if (cx === x && cz === z && version === graph.version) return limit;
    cx = x; cz = z; version = graph.version; metres = 0;
    graph.eachEdgeNear(x, z, 140, visit);
    limit = Math.min(maxVehicles, Math.max(6, Math.round(metres / lanePerCar)));
    return limit;
  };
}

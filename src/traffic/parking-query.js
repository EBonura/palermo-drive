// One scratch list per vehicle and query type. Only the parked prefix is
// cached. The wrapper in main.js appends nearby ramp zones on every call.
export function parkingQuery() {
  return { cars: [], revision: -1, i0: 0, i1: 0, j0: 0, j1: 0, count: 0 };
}

export function sameParkingCells(query, revision, i0, i1, j0, j1) {
  if (query.revision === revision && query.i0 === i0 && query.i1 === i1 &&
      query.j0 === j0 && query.j1 === j1) return true;
  query.revision = revision;
  query.i0 = i0; query.i1 = i1; query.j0 = j0; query.j1 = j1;
  return false;
}

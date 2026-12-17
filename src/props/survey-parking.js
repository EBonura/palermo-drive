// Via Guadagna, Mapillary 1464406538478166. Both kerbs are occupied on
// the straight section by Via Manfredi. Use the live road geometry so
// changes to direction, parking restrictions or endpoints take priority.
export function* surveyParking(roads,x0,z0) {
  if (x0 !== 0 || (z0 !== 1000 && z0 !== 1500)) return;
  for (const r of roads) {
    if (r.n !== 'Via Guadagna' || r.o !== 1 || r.pk || r.br || r.tn || r.k !== 'residential') continue;
    for (let i=0; i+3<r.p.length; i+=2) {
      const ax=r.p[i], az=r.p[i+1], bx=r.p[i+2], bz=r.p[i+3];
      if (az > 1521 || bz < 1417 || bz >= az) continue;
      const length=Math.hypot(bx-ax,bz-az), tx=(bx-ax)/length, tz=(bz-az)/length;
      // Alternate sides so the six-car per-tile limit cannot leave a
      // whole kerb empty. Keep the footprint away from segment ends.
      for (let d=3.7; d<Math.min(34,length-2.5); d+=4.65) {
        for (const side of [-1,1]) {
          yield {x:ax+tx*d, z:az+tz*d, nx:-tz*side, nz:tx*side, hx:tx, hz:tz};
        }
      }
    }
  }
}

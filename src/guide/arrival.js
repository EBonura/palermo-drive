// Only for named starts. Missions, player rendezvous and resets keep their exact placement.
export function arrival(name, x, z, roads, clear) {
  // The south porch, seen across the open paving west of the statue.
  if (name === 'Cattedrale') return [-449, 221, -2.447];
  // Follow the bend east towards the tonnara, with the sea on the left.
  if (name === 'Vergine Maria (Via Bordonaro)') return [671, -5490.1, 1.12];
  let best, score=Infinity;
  for (const [a,b,heading] of roads) {
    const dx=x-a, dz=z-b, d2=dx*dx+dz*dz;
    if (d2>42*42 || d2<9*9) continue;
    const d=Math.sqrt(d2), sx=Math.sin(heading), sz=Math.cos(heading);
    const alignment=(dx*sx+dz*sz)/d;
    // Keep the vehicle aligned with the street. Reject a side view or a
    // blocked chase camera, and favour about 23 m of foreground.
    if (Math.abs(alignment)<.91) continue;
    const cost=Math.abs(d-23)+80*(1-Math.abs(alignment))+(alignment<0?4:0);
    if (cost>=score) continue;
    const back=alignment<0?7:-7;
    if (!clear(a,b,a+sx*back,b+sz*back) || !clear(a,b,x-dx*2/d,z-dz*2/d)) continue;
    score=cost;
    best=[a,b,heading+(alignment<0?Math.PI:0)];
  }
  return best;
}

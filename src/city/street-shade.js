// Diffuse sky loss at street level. Wall distances and density already
// come from the terrain job's 5 m grid with a 50 m neighbour margin.
// Keep the signal low-frequency: the street triangles span up to 18 m.
export function wallShade({dist,dens}) {
  const shade = new Uint8Array(dist.length);
  for (let i=0; i<shade.length; i++) {
    const near = Math.max(0, 1 - dist[i]/15);
    const enclosure = Math.min(1, dens[i]*4);
    shade[i] = Math.round(near*near*(24 + 75*enclosure));
  }
  return shade;
}

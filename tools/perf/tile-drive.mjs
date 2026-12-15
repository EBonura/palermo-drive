// Short street samples for tiles without hand-authored benchmarks.
// Select one continuous mapped way. Don't invent a junction or cross a
// pedestrian street to extend a sample. Survey candidates aren't test results.
const exclude = new Set(['cycleway','footway','path','pedestrian','pier','track']);
export function tileDrive(tile) {
  let best = null, high = -1;
  for (const r of tile.roads) {
    if (r.tn || r.br || exclude.has(r.k) || r.w < 4.8) continue;
    const line = [], p = r.p;
    let length = 0;
    for (let j = 0; j < p.length; j += 2) {
      const i = r.o === -1 ? p.length - 2 - j : j;
      if (line.length) {
        const d = Math.hypot(p[i]-line.at(-2), p[i+1]-line.at(-1));
        if (d < .25) continue;
        length += d;
      }
      line.push(p[i], p[i+1]);
    }
    if (length < 55) continue;
    // Prefer named, wide routes. Start well inside a way so a tile seam
    // doesn't place the camera in a bend on the neighbouring tile.
    const score = Math.min(length, 300) * Math.min(r.w, 10) * (r.n ? 2 : 1);
    if (score <= high) continue;
    let skip = Math.min(50, length*.2);
    while (line.length >= 4) {
      const d = Math.hypot(line[2]-line[0], line[3]-line[1]);
      if (d < skip+1) { line.splice(0,2); skip = Math.max(0,skip-d); continue; }
      line[0] += (line[2]-line[0])*skip/d;
      line[1] += (line[3]-line[1])*skip/d;
      break;
    }
    best = { name:r.n || r.k, line, v:10 };
    high = score;
  }
  return best;
}

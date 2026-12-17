import { ShapeUtils, Vector2 } from 'three';
import { simplifyOutline } from '../../src/buildings/outline.js';

// Exact indices only. Heights, facade choices, pitched roofs and collisions
// still use the original world data. Larger roofs stay on runtime Earcut to
// keep irregular, rarely repeated triangle streams out of mobile downloads.
export function bakeOutlines(buildings) {
  for (const b of buildings) {
    const p = b.p;
    if (p.length < 6 || p.length > 124) continue;
    const out = simplifyOutline(p);
    let code = '';
    if (out !== p && out.length !== p.length) {
      for (let i = 0, j = 0; i < out.length; i += 2, j += 2) {
        while (j < p.length && (out[i] !== p[j] || out[i+1] !== p[j+1])) j += 2;
        if (j >= p.length) throw Error('Not a footprint subsequence: '+b.id);
        code += String.fromCharCode(65 + j/2);
      }
    }
    code += ':';
    if (out.length <= 20 && !b.split) {
      let area = 0;
      const contour = [];
      for (let i = 0; i < out.length; i += 2) {
        const j = (i+2) % out.length;
        area += out[i]*out[j+1] - out[j]*out[i+1];
        contour.push(new Vector2(out[i], out[i+1]));
      }
      if (area < 0) contour.reverse();
      for (const [a,c,d] of ShapeUtils.triangulateShape(contour, []))
        code += String.fromCharCode(65+a,65+c,65+d);
    }
    b.outlineBake = code;
  }
}

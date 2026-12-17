// Read the authored rear lenses once per mesh. A scooter can have one
// central lens. A car's high centre stop lamp mustn't skew the outer pair.
export function rearLenses(geometry, tail) {
  const {position:p, surf} = geometry.attributes;
  if (!surf) return null;
  let outer = 0;
  for (let i=0; i<p.count; i++) {
    if (surf.getX(i) === tail && p.getZ(i)<0) outer = Math.max(outer, Math.abs(p.getX(i)));
  }
  if (!outer) return null;
  const lenses = [];
  for (const side of outer < .19 ? [0] : [-1,1]) {
    let left=Infinity, right=-Infinity, bottom=Infinity, top=-Infinity, back=0;
    for (let i=0; i<p.count; i++) {
      if (surf.getX(i)!==tail || p.getZ(i)>=0 || (side && side*p.getX(i)<outer*.48)) continue;
      left=Math.min(left,p.getX(i)); right=Math.max(right,p.getX(i));
      bottom=Math.min(bottom,p.getY(i)); top=Math.max(top,p.getY(i));
      back=Math.min(back,p.getZ(i));
    }
    if (right>=left) lenses.push([(left+right)/2,(bottom+top)/2,back-.035]);
  }
  return lenses;
}

export function drawStops(fx, lenses, A, o) {
  for (let i=0; i<lenses.length; i++) {
    const l=lenses[i], x=l[0], y=l[1], z=l[2];
    fx.add(A[o+12]+A[o]*x+A[o+4]*y+A[o+8]*z,
           A[o+13]+A[o+1]*x+A[o+5]*y+A[o+9]*z,
           A[o+14]+A[o+2]*x+A[o+6]*y+A[o+10]*z,
           1,.055,.015,lenses.length===1 ? .48 : .91);
  }
}

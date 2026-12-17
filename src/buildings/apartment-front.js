// Street references in the survey: zw27 (long slab runs), li11 (light
// concrete bands), zs22 (paired bays), su43 (projecting iron galleries).
// A single choice per building keeps corners and both mesh passes consistent.
// 0 retains the underlying district pattern. Never infer a specific address.
export function apartmentFront(height, area, localHeight, seed, street) {
  if (height < 7 || area < 75) return 0;
  if (street === 'Via Messina Marine' && height < 21) return 3;
  if (height >= 16 && area >= 210 && localHeight >= 10) {
    if (street === 'Via della Libertà') return 1;
    return seed < .40 ? 1 : seed < .78 ? 2 : 0;
  }
  if (area < 540 && height <= 19) return seed < .34 ? 3 : seed < .67 ? 2 : 0;
  return 0;
}

// Split a wide frontage into two wings around a central window stack.
// Keep a pair of windows in the middle of even spans. Corner exclusions
// and the fallback for narrow walls are handled by the caller.
export function galleryBay(style,i,n) {
  if (style === 2 && n >= 5) return Math.abs(2*i+1-n) > 1 ? 1 : 0;
  if (style === 3 && n >= 6) return i%3 === 2 && i !== n-1 ? 0 : 1;
  return 1;
}

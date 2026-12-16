// Foro Italico Umberto I, southbound survey pt03. The OSM tree rows follow
// the median here, with breaks for the crossings. Test both ends so that the
// palms never spill onto the parallel promenade or the gardens inland.
function medianOffset(x, z) {
  return z + 79 - (x - 1158.2) * 0.87;
}

// No inferred parking on the inner kerb of either carriageway.
export function facesForoMedian(x, z, nx, nz) {
  return x >= 1140 && x <= 1290 && Math.abs(medianOffset(x, z)) < 21 &&
    medianOffset(x, z) * (nz - nx * 0.87) < 0;
}

function onMedian([x, z]) {
  return x >= 1130 && x <= 1300 && Math.abs(medianOffset(x, z)) < 4;
}

export function isForoRow(a, b) {
  return onMedian(a) && onMedian(b);
}

// The long-skirted Washingtonias dominate. Leave a few low, spreading
// Phoenix crowns between them. Scale and yaw still come from the tile.
export function foroPalm(x) {
  return Math.round((x - 1158.2) / 5.3) % 5 === 0 ? 'palm_date_b' : 'palm_fan_a';
}

// Approximate spacing from the photograph. Use the midpoints of the 7 m
// planting gaps, and stop short of the ends of each pedestrian crossing.
export function furnishForoRow(a, b, length, { inBounds, road, inB, occHit, occAdd, lampsReal, nearAny, gy, put }) {
  const tx = (b[0] - a[0]) / length, tz = (b[1] - a[1]) / length;
  const angle = Math.atan2(tx, tz);
  for (let d = 5.5, i = 0; d < length - 4; d += 7, i++) {
    const x = a[0] + tx * d, z = a[1] + tz * d;
    if (!inBounds(x, z) || road(x, z) || inB(x, z) || occHit(x, z, 0.65)) continue;
    if (i % 5 === 3 && !nearAny(lampsReal, x, z, 19)) {
      put('lamp_pole', x, gy(x, z), z, angle, 1.16);
      lampsReal.push({ x, z });
      occAdd(x, z, 0.5);
    } else if (i % 5 !== 1) {
      put('shrub', x, gy(x, z), z, angle + i, 1.15 + 0.11 * (i % 3));
      occAdd(x, z, 0.65);
    }
  }
}

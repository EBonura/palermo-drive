// The site bake needs a road to choose a wall. These campus buildings face
// pedestrian courts. Use an exposed edge of the OSM footprint
// (tiles -3_2, -3_3), approximating the door location along that face.
const courts = {
  w44335413: [-1369.65, 1303.4, -.75125, -.66002, 18.6, 15.9],
  // 9 has a shorter rendered corner in the split building part.
  w44335414: [-1336.149, 1338.787, .66299, -.74865, 20.8, 18.2],
  w34356894: [-1427.25, 1491.2, .84531, -.53427, 60, 29.2],
};

export function withCampusFront(o) {
  const edge = courts[o.osm];
  return o.wall || !edge ? o : {...o, wall:edge.slice(0,5), bh:edge[5], wb:o.osm};
}

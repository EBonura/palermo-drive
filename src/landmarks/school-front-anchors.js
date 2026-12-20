// The site bake needs a road to choose a wall. These campus buildings face
// pedestrian courts. Use an exposed edge of the OSM footprint
// (tiles -3_2, -3_3), approximating the door location along that face.
const courts = {
  w44335413: [-1369.65, 1303.4, -.75125, -.66002, 18.6, 15.9],
  // 9 has a shorter rendered corner in the split building part.
  w44335414: [-1336.149, 1338.787, .66299, -.74865, 20.8, 18.2],
  w34356894: [-1427.25, 1491.2, .84531, -.53427, 60, 29.2],
};

// The closest edge landed on two annexes, a back lane and the far corner
// of the Gandhi plot. Keep entrances, gate cutouts and boards on one survey.
// Door centres are estimates on the rendered building outlines.
const approaches = {
  // Largo Beppe Alfano, looking towards the Cesareo classroom wing.
  w80743059: {wall:[1068.5,2450.176,-.464024,-.885823,19.9],wb:'x82554',bh:8.9,
    gate:[1062.67,2439.05],road:[1060.23,2434.18]},
  // The school lists Via Sardegna 55. The rear gate crossed two fences.
  w1427633603: {wall:[-2670.9,-3230.31,.551,.834505,13.65],wb:'w280103300',bh:7,
    gate:[-2660,-3213.2],road:[-2654.1,-3190.1],street:'Via Sardegna',rdir:[.898,-.44],
    n:['Scuola elementare Gandhi']},
  // Via Cassaro, opposite the main classroom block, inside a second fence.
  w80920170: {wall:[3520.8,3937.35,.75559,.65505,21],wb:'x97153',bh:8.9,
    gate:[3522.8,3938.6],road:[3530.02,3945.2],rdir:[.665,-.747]},
  // San Francesco has its canopy inside the courtyard.
  w1242785918: {wall:[-2822.45,-3187.4,-.429934,-.902861,29.1],wb:'w280091161',bh:12,
    gate:[-2833.23,-3210.03],gateNormal:[-.435,-.9],
    road:[-2790.2,-3221.6],rdir:[.616,.788],street:'Viale Regione Siciliana Nord Ovest'},
};

export function withCampusFront(o) {
  const approach = approaches[o.osm];
  if (approach) {
    const site = {...o, ...approach, reviewedApproach:true};
    // The Cesareo gate stood alone in the yard. Run the short returns
    // along the edge of the square, joining the perimeter on the east.
    if (o.osm === 'w80743059') site.rail = [...o.rail,
      [1054.8,2443.0,1057.45,2441.68,1060.13,2440.33],
      [1065.21,2437.77,1069.58,2435.56,1073.95,2433.36,1078.32,2431.16,1082.8,2428.9]];
    return site;
  }
  const edge = courts[o.osm];
  return o.wall || !edge ? o : {...o, wall:edge.slice(0,5), bh:edge[5], wb:o.osm};
}

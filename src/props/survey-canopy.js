// Mapillary 504008877681751, looking east on Tukory. The three surveyed
// crown centres fall on the asphalt mask. Search towards the north kerb,
// never along the road or past the front of the building.
// 2191995410952688, Regina Elena: a date palm on the seaward verge.
// The register gives a position there but no species. Avoid planting a
// second palm on top of the existing tree or moving it into the bus bay.
export function surveyCanopy(x,z) {
  if (x === -2874.4 && z === -9284.1)
    return { kind:'palm_date_b', size:1.01, dx:.74, dz:-.67, steps:2 };
  // The next two crowns sit below the date palm, leaving the ridge visible.
  if ((x === -2881.2 && z === -9293.1) || (x === -2888.4 && z === -9301))
    return { kind:'holm', size:x === -2881.2 ? .78 : .94, dx:.74, dz:-.67, steps:2 };
  if ((x === -163 && z === 757) || (x === -155 && z === 755) || (x === -141 && z === 751))
    return { kind:'holm', size:x === -163 ? 1.08 : 1.17, dx:-.22, dz:-.975, steps:5 };
  return null;
}

export function fitSurveyTree(x,z,profile,blocked,plant) {
  for (let i=0;i<=profile.steps;i++) {
    const px=x+.65*i*profile.dx, pz=z+.65*i*profile.dz;
    if (!blocked(px,pz) && plant(px,pz,profile.kind,profile.size)) return true;
  }
  return false;
}

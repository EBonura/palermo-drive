// Viale Leonardo da Vinci looking east along the tram tracks.
// roberto_inzerillo, 8 March 2019, Mapillary 130536942428046.
// The two 73 m slabs south of the tracks face the street on edges 6
// and 3. Keep the surveyed eaves and the lower block between them.
// Visible stacks guide the rhythm. Bay spacing and depths are estimates.
import specs from '../../assets/facades/specs.js';

function vialeBlock(edge, col, rail, depth) {
  // Paired bays share one balcony slab. The narrow breaks suggest the
  // stair cores without generating another row of freestanding pillars.
  const bal = [];
  for (let k = 0; k < 18; k += 3) {
    bal.push({ k: [k, k + 2], f: [1, 10], run: true, dp: depth, rail });
  }
  return {
    style: 'pw', floors: 11, g0: 4.1, col, grime: .17, corn: .38,
    balc: 'none', bay: 3.9,
    walls: { [edge]: { bays: 18, ground: 'mixed', bl: { up: ['pww'] }, bal } }
  };
}

specs.w279175764 = vialeBlock(6, '#d7bc9e', 'rail_g', 1.45);
specs.w279171851 = vialeBlock(3, '#efdcb8', 'rail_c', 1.3);

// Southern residential streets. These are visual estimates from the
// indicated Mapillary views, not replacements for surveyed heights.
function apartment(col, contFloors) {
  return {style:'pw', col, grime:.14, balc:'cont', contFloors, rail:'rail_g', bay:3.6};
}
// Via Guadagna, 1464406538478166
specs['r1223071.0'] = apartment('#e4d4b3', 8);
specs.w81202144 = apartment('#dfc8ab', 8);
specs['r1223075.0'] = apartment('#dcb6a1', 8);
// Via dell’Orsa Maggiore, 1137241550078849
specs.w80762333 = apartment('#c9c6bc', 6);
specs.w80762313 = {style:'pw', col:'#c77a55'};
// Via Ciaculli, 131732212309738 and Via Galletti, 247248730507682
function house(col) {
  return {style:'res', col, balc:'every', bay:3.5, rail:'rail_a', ground:'mixed'};
}
specs.w80920547 = house('#d7af79');
specs.w80920744 = house('#dfd1b7');
specs.w80610760 = house('#e6c2a6');

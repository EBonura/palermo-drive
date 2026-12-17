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
// Via Guadagna, 1464406538478166. The left frontage is set back
// behind parking, with pairs of short balconies and enclosed verandas.
// Long iron rails wrap the corner opposite. Counts and offsets estimated.
function guadagna(bays, spans, ground, rail='rail_a') {
  return { bays, streetFloors:10, balc:'none', bl:{ ground, up:['pww','pwd','pww'] },
    bal: spans.map(([a,b],i)=>({ k:[a,b], f:[1,9], run:true, dp:i%2?1.05:1.4, rail:i%3===1?'rail_g':rail })) };
}
const garages=['g_garage','g_garage','g_lobby','g_win'];
const entries=['g_lobby','g_win','g_garage','g_door2','g_win'];
specs['r1223071.0'] = {...apartment('#e4d4b3',8), floors:8, walls:{
  1:guadagna(6,[[0,2],[3,5]],entries),
  2:guadagna(7,[[0,2],[3,4],[5,7]],entries),
  3:guadagna(16,[[0,3],[4,6],[7,9],[10,12],[13,16]],garages)
}};
specs.w81202144 = {...apartment('#dfc8ab',8), floors:9, walls:{
  30:guadagna(12,[[0,4],[5,8],[9,12]],garages)
}};
specs['r1223075.0'] = {...apartment('#dcb6a1',8), walls:{
  4:{...guadagna(9,[[0,5],[7,9]],garages),streetFloors:9},
  7:{...guadagna(11,[[0,3],[4,7],[8,11]],entries),streetFloors:9}
}};
// Via dell’Orsa Maggiore, 1137241550078849
specs.w80762333 = apartment('#c9c6bc', 6);
specs.w80762313 = {style:'pw', col:'#c77a55'};
// Via Ciaculli, 131732212309738
function house(col) {
  return {style:'res', col, balc:'every', bay:3.5, rail:'rail_a', ground:'mixed'};
}
specs.w80920547 = house('#d7af79');
specs.w80920744 = house('#dfd1b7');


// Via Villagrazia at Via Altofonte, Mapillary 160753756050074.
// Low limewashed houses with narrow full-height doors, projecting
// iron balconies and shutters. Retain the stepped roofs on both sides.
specs.w81110090 = { ...house('#d2bea0'), g0:3, bay:3.05, grime:.28, corn:.22 };
specs.w81110219 = { ...house('#c7b799'), g0:3, bay:3.25, grime:.3, corn:.18 };
specs.w81110209 = { style:'low', col:'#d6cab1', grime:.3, bay:3.2,
  bl:{ ground:['g_door2','g_win','g_win','g_door2'] } };

// Maqueda, both sides of the Quattro Canti, and the Cassaro. Bay
// widths and heights are estimates. Face IDs refer to the uncut OSM
// outline. The narrow ironwork stacks and shades follow the street side
// only so courtyards don't acquire shop awnings.
function pedestrianFront(col, floors, edge, bays, ground, cloth, balconyRuns, g0=4.2) {
  return {style:'n19', col, floors, g0, grime:.17, stone:false, rail:'rail_a',
    walls:{[edge]:{bays, bl:{ground}, cloth,
      bal:balconyRuns.map(([a,b,last,depth])=>({
        k:[a,b], f:[1,last], run:b-a>1, dp:depth, rail:'rail_a'
      }))}}};
}
// Mapillary 835577393764395. Red shop canvas opposite shuttered bays.
specs.w279881871 = pedestrianFront('#e2dbce',4,2,4,
  ['g_shop_s','g_bar','g_shop_o','g_portone'],[null,'#8a2237','#8a2237',null],
  [[0,1,3,.74],[1,3,1,.94],[3,4,3,.68]]);
specs.w279887030 = pedestrianFront('#b9ad98',4,5,7,
  ['g_shop_s','g_shop_s','g_door2','g_shop_o','g_bottega','g_portone','g_win'],
  [null,null,null,'#ce9b49','#f1d398',null,null],
  [[1,2,3,.69],[3,4,3,.76],[4,5,3,.76],[5,6,2,.64]]);
// Mapillary 580597646443503. Timber door beside the cafés.
specs.w279881829 = pedestrianFront('#e2dacc',5,1,5,
  ['g_portone','g_shop_o','g_bottega','g_door2','g_portone'],
  [null,'#314841','#e4d4ae',null,null],
  [[0,1,3,.68],[1,4,1,.92],[4,5,3,.68]]);
// Mapillary 1022715601812472. Glazed bays and long stacked balconies
// facing the high tables along the north pavement.
specs.w563955263 = pedestrianFront('#e2dbce',5,0,12,
  ['g_shop_o','g_bar','og_shop','g_portone','g_shop_s','g_farm'],
  [null,null,'#34383a',null,null,null],
  [[0,3,3,.95],[3,6,2,1.05],[6,9,3,.98],[9,12,2,.98]],4.8);
specs.w279888330 = pedestrianFront('#c5bbaa',5,4,5,
  ['g_shop_s','og_shop','g_bottega','g_shop_o','g_shop_s'],[],
  [[0,2,3,.85],[2,5,3,.88]]);

// The wall numbers below come from intersecting the street cameras with
// the unsimplified footprints. Floor and balcony rhythms are estimates.
// Keep garage doors and lobby patterns on the residential wings too,
// so a side turn doesn't reveal a second, invented shopping street.
function flats(col, floors, walls, corn=.29) {
  return {style:'pw', floors, g0:3.4, bay:3.55, corn, col, grime:.16,
    balc:'none', ground:'mixed', bl:{ground:entries}, walls};
}
function loggias(bays, ground, up, spans, rail, dp) {
  return {bays, bl:{ground,up}, bal:spans.map(k=>({k, f:[1,9], run:true, rail, dp}))};
}
const paired = ['pwd','pww','pww','pwd'];
const streetWindows = ['g_win','g_win','g_lobby','g_win','g_garage'];

// Via Galletti, Mapillary 247248730507682. The peach block has solid
// balcony fronts with a break beside the stairs, and broad projecting
// eaves. Keep the garages opposite low, set into the long ochre wall.
specs.w80610760 = flats('#e4bea1',3,{
  0:loggias(8,['g_pilot','g_garage','g_lobby','g_win'],paired,[[0,3],[4,7]],'rail_s',1.37)
},.64);
specs.w80588974 = flats('#c6ad8e',2,{
  8:{bays:11, bl:{ground:garages, up:['pww']}}
},.18);

// Via Giuseppe Pitrè, Mapillary 148651100553091. Cream and grey homes
// on the south pavement. Narrow railings on the near block give way to
// stacked pair balconies, clear of the central stairwell.
specs.w82092807 = flats('#e7d8be',3,{
  9:loggias(6,streetWindows,paired,[[0,2],[3,5]],'rail_a',.94)
});
specs.w82092976 = flats('#d8d9ce',4,{
  0:loggias(9,garages,paired,[[0,2],[2,4],[5,7],[7,9]],'rail_m',1.15),
  3:{bays:3, bl:{ground:streetWindows, up:['pww']}}
});
specs.w82092983 = flats('#d2bd9e',5,{
  0:loggias(9,entries,paired,[[0,3],[4,6],[7,9]],'rail_c',1.12)
});

// Via Gustavo Roccella, Mapillary 951154824175063. Projecting metal
// balconies on the near left and a pale, glazed return. Separate
// veranda stacks on the long block at the bend with a red stair core.
specs.w81125448 = flats('#e5e4da',6,{
  6:loggias(12,garages,paired,[[0,3],[4,7],[8,11]],'rail_m',1.34),
  14:loggias(9,streetWindows,['pww','pwd','pww'],[[1,3],[4,6]],'rail_g',1.12)
},.47);
specs.w81125508 = flats('#ca997e',7,{
  1:loggias(15,entries,paired,[[0,3],[4,7],[8,11],[12,15]],'rail_c',1.32),
  3:loggias(4,garages,paired,[[1,4]],'rail_g',1.05)
});

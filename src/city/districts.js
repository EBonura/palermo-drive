// District model for the whole city: which neighbourhood a building belongs to, and what that neighbourhood looks like
// (palettes, style mix, storeys, ground floors, roofs, decay). Pure data and functions, no three.js, so it can be tested in node.
// Photo sources and the reasoning behind each zone are in docs/districts.md. Owned by the district work (see docs/AGENTS.md).
//
// Zone fields
//   plaster, stone  hex palettes (multiplied up by buildings.js, so roughly albedo / 1.15), pStone = chance a palazzo shows bare tufa
//   grime           0..1 soot and weathering (vertex colour darkening and desaturation)
//   w               style weights: bar n19 res pw (centro styles) and lib blk ins pal fish ind
//   mid             true: from 3 to 4 storeys up the modern belts take apartment blocks (pal, blk, pw) over houses (res, fish, n19, lib); see chooseStyle
//   elig            true: weights are filtered by storey count and footprint (new zones); the centro zones keep their old behaviour
//   fl              [[storeys, weight], ...] storey distribution used where the baked height is only the generic estimate
//   flA             [small, medium, large] version of fl by footprint (< 100, 100 to 300, > 300 m2), from lidar (tools/district-calibrate.mjs); also used for buildings under 40 m2
//   fh              floor-to-floor height in metres for those estimates
//   gl              ground-floor mix for low/residential styles, [[tile, weight], ...]
//   roof            multiplier on the chance of a pitched tile roof
//   ruin            chance a small building is a bombed shell / rubble lot instead
//   bands           0..1: share of street walls of post-war blocks (pw, blk, pal) drawn as one continuous balcony band per floor (solid or glass parapets), as in the 1960s-70s condo belt
//   bands + estate: the public housing estates of Sperone and Brancaccio (Mapillary): balcony runs of 2 to 3 bays or a whole wall merged into one slab, and a block's ground floor is shutters, stair doors and garages (side-street mix) even on a through road
//   estate 0.5: the same without the blank end walls (the western estates, whose end walls carry windows and balconies in the photos); 1 adds the blank gables of the long slabs
//   redRail: balcony rails of those blocks are red-brown painted iron (rail_r, Sperone only)
//   town            true: a town of its own (Villabate): the old-town facade machinery of buildings.js with the zone's palette and its own ground floors (TOWN_GROUND); docs/faithfulness/towns.md
//   insArea         smallest footprint (m2) that may become a housing insula (default 300); front: how far (m) a facade may stand behind a garden strip or lane and still count as a street front
import { ROOF_ESTIMATES } from './roof-neighbours.js';
import { HEIGHT_FIX, STYLE_FIX } from './height-fix-ovest.js';
import { PHOTO_COL } from '../buildings/photo-colours.js';
import SPECS from '../../assets/facades/specs.js';
import './height-fix-pins-nord.js';
import { townHeight } from './town-heights-nord.js';   // estimated heights of the towns beyond the lidar
import './height-fix-est.js';
import { ROOF_RC, ROOF_FLAT, SLIVERS, REPLACE } from './roof-fix-aerial.js';
import { SPLIT_RULES } from './block-split-rules.js';
import { splitPieces, decodePieces } from './block-split-fn.js';   // roof colours read off the aerial near Via Arimondi   // more heights, south-east outskirts
import './height-fix-ind.js';   // northern industrial zone: halls that were drawn as flats
import './height-fix-port.js';   // shipyard back yard and port edge: halls that were drawn as flats
import { HEIGHT_FORCE } from './height-fix-sud.js';   // heights that override a measured 2.5 m floor (south-east industrial belt)


const K = Math.cos(38.11572 * Math.PI / 180) * 111320; // same local projection as core.js (origin Quattro Canti)
const proj = (la, lo) => [(lo - 13.36126) * K, -(la - 38.11572) * 110540];

export const ZONES = {
  // ---------------- centro storico (unchanged from the original calibration) ----------------
  corso: { plaster: ['#e0d4b8', '#d6c6a6', '#cdbba0', '#d3b8a2', '#c7a58b', '#e4d9c2', '#c8b08c', '#d9c9a8', '#cfa890'], stone: ['#b79d74', '#c2aa82', '#a88e66', '#b8a07a'], pStone: 0.3, grime: 0.25,
    w: { bar: .3, n19: .5, res: .08, pw: .12 } },
  roma: { plaster: ['#cfc3ab', '#c4b59b', '#d2c7b0', '#bdae96', '#c9b79e', '#b9ad9b', '#d6cab4'], stone: ['#b5a68a', '#a89a80'], pStone: 0.2, grime: 0.3,
    w: { bar: .15, n19: .5, res: .05, pw: .3 } },
  old: { plaster: ['#cdb690', '#c8aa84', '#bf9f7c', '#d3c096', '#c49f7c', '#b9a587', '#d6c4a0', '#b98f72', '#c9b8a0', '#d0b9a2'], stone: ['#9d8560', '#a98f68', '#8f7a58', '#b49a74'], pStone: 0.45, grime: 0.6,
    w: { bar: .06, n19: .16, res: .66, pw: .12 } },
  politeama: { plaster: ['#e2d6bd', '#d8c4a0', '#d3a98f', '#c5b49c', '#c9a49a', '#e6dcc8', '#d9ccb0', '#bba898'], stone: ['#b9a07a'], pStone: 0.1, grime: 0.15,
    w: { bar: .06, n19: .4, res: .2, pw: .34 } },
  centro: { plaster: ['#dccfb2', '#d2c2a2', '#c9b79c', '#d0b49c', '#c4a288', '#e0d5bd', '#c4ac88', '#d6c6a4'], stone: ['#b09870', '#bfa67e', '#a58b64'], pStone: 0.3, grime: 0.4,
    w: { bar: .1, n19: .3, res: .45, pw: .15 } },

  // ---------------- centro storico quarters that need their own mix ----------------
  // Kalsa: tufa-grey and ochre plaster stripped to the stone, wartime gaps, Liberty and baroque palazzi mixed with plain houses.
  kalsa: { plaster: ['#c8b08a', '#bfa47e', '#cdb894', '#b99c7a', '#d0bc98', '#b48f70', '#c4ab8c', '#a89478'], stone: ['#9d8560', '#a98f68', '#8f7a58', '#b49a74'], pStone: 0.5, grime: 0.7, elig: true,
    w: { bar: .12, n19: .16, res: .5, pw: .08, blk: .06, lib: .04 }, fl: [[2, 1], [3, 3], [4, 3], [5, 2]], fh: 3.9, ruin: 0.07, roof: 0.8 },
  // Albergheria and Ballaro: yellow-ochre and pale plaster, peeling, post-war infill and ruins.
  alberg: { plaster: ['#c7a373', '#d0b07a', '#c0a07c', '#d8c48a', '#b99c78', '#cfa888', '#c4b090', '#d9c9a4'], stone: ['#a08050', '#a98f68', '#9d8560', '#b49a74'], pStone: 0.4, grime: 0.7, elig: true,
    w: { bar: .06, n19: .12, res: .56, pw: .12, blk: .1, lib: .04 }, fl: [[2, 1], [3, 3], [4, 3], [5, 2], [6, .5]], fh: 3.6, ruin: 0.06, roof: 0.8 },

  // ---------------- Liberta, Politeama, the sacco di Palermo belt ----------------
  // Via della Liberta itself: Liberty villini and 19th c. palazzi among 7 to 10 storey blocks of the 1960s-70s.
  // Street View (May 2026): the postwar blocks are pale (cream, off-white, light grey-beige) with stacked continuous balconies, the older palazzi
  // between them keep the ochre and salmon plaster.
  viaLib: { plaster: ['#ebe7dc', '#dccaa0', '#e6e0d2', '#d6cfc0', '#efebe2', '#d8c19a', '#e2dccf', '#cdc8bc', '#eae4d6', '#efe9dc', '#d9b894', '#e4e0d4', '#dcd6c8', '#e8e2d2'], stone: ['#bba07a', '#c4aa84'], pStone: 0.1, grime: 0.3, elig: true,
    w: { n19: .18, lib: .14, bar: .03, res: .03, blk: .5, pw: .02, pal: .1 }, fl: [[3, 1], [4, 2], [5, 2], [6, 2], [7, 3], [8, 3], [9, 2.5], [10, 1.5]], fh: 3.3, roof: 0.3 },
  // The grid behind it (Notarbartolo, Strasburgo, Principe di Paterno): orange, cream and terracotta blocks with stacked continuous balconies.
  // Via Olivio Sozzi, Via Notarbartolo side streets (Street View): 7 to 9 storey off-white and cream blocks, protruding balconies, brown and orange
  // tapparelle; the orange and terracotta blocks of the old reference are the minority.
  sacco: { plaster: ['#ebe7dc', '#e4dfd2', '#e6d9bc', '#d6cfc0', '#efebe2', '#f0ebe0', '#e8cfc2', '#e2cd96', '#e6c4ae', '#e6e1d4', '#dcb49c', '#efe9de', '#e2dccf', '#dcd6c8'], stone: ['#bba07a'], pStone: 0.03, grime: 0.3, elig: true, bands: 0.75,
    w: { blk: .5, pal: .22, pw: .03, n19: .1, lib: .03, res: .12 }, fl: [[4, 1], [5, 2], [6, 3], [7, 3], [8, 3], [9, 2], [10, 1], [12, .4]], fh: 3.1, roof: 0.1 },
  // The tall condo avenues of the same belt (Viale Strasburgo, Viale Lazio, Viale Campania, Notarbartolo): 7 to 11 storeys, several 10 to 14.
  avenue: { plaster: ['#ebe7dc', '#e4dfd2', '#e2d6b6', '#d6cfc0', '#efebe2', '#f0ebe0', '#cfcabe', '#e8cfc2', '#e6d08c', '#e6e1d4', '#e2dccf', '#e6c4ae'], stone: ['#bba07a'], pStone: 0.02, grime: 0.27, elig: true, bands: 0.75,
    w: { blk: .52, pal: .34, pw: .02, n19: .06, res: .06 }, fl: [[6, 1], [7, 3], [8, 3.5], [9, 3], [10, 2.5], [11, 1.5], [12, 1], [14, .4]], fh: 3.1, roof: 0.05 },
  resut: { plaster: ['#e8e2d2', '#e6dcc0', '#ddd5c2', '#ece7dc', '#d6c8ac', '#e4c8a8', '#cfc9bc', '#dcd6c4'], stone: ['#bba07a'], pStone: 0.02, grime: 0.28, elig: true,
    w: { pal: .34, blk: .32, pw: .04, res: .2, lib: .04, n19: .04 }, fl: [[3, 2], [4, 3], [5, 3], [6, 2], [7, 1.5], [8, .6]], fh: 3.1, roof: 0.2 },
  fiera: { plaster: ['#e8e2d4', '#ded6c4', '#ece7dc', '#d6cdb8', '#e0c8a0', '#e4dcc8', '#cfc9bc'], stone: ['#bba07a'], pStone: 0.02, grime: 0.3, elig: true,
    w: { blk: .34, pal: .3, pw: .05, n19: .1, ind: .06, res: .15 }, fl: [[3, 1], [4, 2], [5, 3], [6, 3], [7, 2], [8, 1]], fh: 3.1, roof: 0.15 },

  // ---------------- Borgo Vecchio, Noce, Zisa, Cuba ----------------
  borgoV: { plaster: ['#c9b48e', '#c4a67e', '#d0bc98', '#b99c7a', '#cfb08c', '#bfa88a', '#d6c4a0', '#b48f70', '#c4b8a4'], stone: ['#a98f68', '#9d8560'], pStone: 0.22, grime: 0.62, elig: true,
    w: { res: .5, n19: .22, pw: .13, blk: .1, bar: .03, lib: .02 }, fl: [[2, 1], [3, 3], [4, 3], [5, 2], [6, .5]], fh: 3.4, roof: 0.4 },
  // Piazza Noce (Street View): 5 to 6 storey blocks in yellow-ochre and pale tan, small windows, shops with yellow signs, few balconies.
  noce: { plaster: ['#e2cc86', '#dcc89c', '#e8d8b0', '#dcb890', '#eadfc0', '#e0d6c0', '#d6c490', '#ece4cc', '#e0b4a0', '#cfd0a8'], stone: ['#a98f68'], pStone: 0.1, grime: 0.45, elig: true, sub: true, mid: true,
    w: { pw: .1, blk: .28, res: .3, n19: .14, pal: .14, ind: .02 }, fl: [[3, 1], [4, 3], [5, 3], [6, 2], [7, 1]], fh: 3.2, roof: 0.3 },
  zisa: { plaster: ['#d2bf94', '#cbb68c', '#dccba8', '#c6b69c', '#d6c09c', '#cfc6b0', '#c2a682', '#dccfb4'], stone: ['#a98f68', '#9d8560'], pStone: 0.3, grime: 0.55, elig: true, sub: true, mid: true,
    w: { res: .38, pw: .08, blk: .2, n19: .1, ind: .1, pal: .14 }, fl: [[1, 1], [2, 3], [3, 3], [4, 2], [5, 1.5], [6, .5]], fh: 3.3, roof: 0.6, ruin: 0.02 },

  // ---------------- Stazione, Oreto, Brancaccio, Corso dei Mille ----------------
  stazione: { plaster: ['#d9c79a', '#d4c8a8', '#d2c7b0', '#c9b79e', '#dccdaa', '#d6cab4', '#c9b08a', '#d0b9a2'], stone: ['#b5a68a', '#a89a80'], pStone: 0.08, grime: 0.55, elig: true,
    w: { n19: .4, pw: .08, blk: .3, res: .1, bar: .06, ind: .04, pal: .06 }, fl: [[4, 2], [5, 3], [6, 3], [7, 1.5]], fh: 3.6, roof: 0.15 },
  // Via Oreto (Street View): worn 4 storey plaster corners among 6 storey ochre blocks with balconies.
  oreto: { plaster: ['#dcc27a', '#d8b890', '#e2c8a0', '#d4a888', '#e6d49c', '#c9b8a0', '#ddd0b4', '#d9a888', '#e8dcc0', '#c8a870'], stone: ['#a98f68'], pStone: 0.12, grime: 0.6, elig: true, sub: true,
    w: { res: .42, pw: .06, blk: .3, n19: .08, ind: .06, pal: .08 }, fl: [[2, 2], [3, 3], [4, 3], [5, 2], [6, 1]], fh: 3.3, roof: 0.4 },
  // Via Giulio Sarmiento (Street View): 4 to 6 storey cream and ochre blocks with stacked balconies and green rails, 3 storey terracotta-orange rendered houses with tile roofs.
  brancaccio: { plaster: ['#b8c392', '#d8b85e', '#e0aa78', '#cfa86e', '#ece2c8', '#dba698', '#cdd3a6', '#e6d8a6', '#f0ead8', '#d89c70'], stone: ['#a98f68'], pStone: 0, grime: 0.5, elig: true, sub: true, mid: true, bands: 0.4, estate: 1,
    w: { res: .46, pw: .06, blk: .2, pal: .2, ind: .05, fish: .03 }, fl: [[2, 2], [3, 3], [4, 3], [5, 2], [6, .7]], fh: 3.2, roof: 0.5 },
  corsoMille: { plaster: ['#dea894', '#e0b49c', '#e4cc9a', '#d0a48a', '#e2c690', '#d6cdb6', '#e8d8b0', '#cfa08c', '#ecdcbc', '#d8b87c'], stone: ['#a98f68'], pStone: 0, grime: 0.55, elig: true, sub: true, mid: true,
    w: { n19: .28, res: .32, pw: .05, blk: .16, ind: .08, pal: .1 }, fl: [[2, 1], [3, 3], [4, 3.5], [5, 2.5], [6, 1]], fh: 3.6, roof: 0.3 },
  // The Sperone housing estate (x 3000-4300, z 1700-2500): the corsoMille blocks with the estate fields (Mapillary, Via Sperone side streets)
  sperone: { plaster: ['#dea894', '#e0b49c', '#e4cc9a', '#d0a48a', '#e2c690', '#d6cdb6', '#e8d8b0', '#cfa08c', '#ecdcbc', '#d8b87c'], stone: ['#a98f68'], pStone: 0, grime: 0.55, elig: true, sub: true, mid: true, bands: 0.4, redRail: 1, estate: 1,
    w: { n19: .28, res: .32, pw: .05, blk: .16, ind: .08, pal: .1 }, fl: [[2, 1], [3, 3], [4, 3.5], [5, 2.5], [6, 1]], fh: 3.6, roof: 0.3 },

  // Via Messina Marine (Street View): 3 to 5 storey orange, ochre and cream blocks and houses along the coast road, iron fences and railings, garages below.
  marine: { plaster: ['#d9a06a', '#d49a68', '#e0b27a', '#e2c690', '#dcb888', '#d6c6a4', '#e8dcc0', '#cf9568', '#e4d2a8', '#ece4d0'], stone: ['#b9a07a'], pStone: 0.04, grime: 0.45, elig: true,
    w: { pal: .36, res: .3, blk: .1, n19: .08, fish: .06, pw: .06 }, fl: [[2, 2], [3, 3], [4, 3], [5, 2], [6, .5]], fh: 3.2, roof: 0.4 },

  // ---------------- the towns around Palermo: one zone each, same recipe (docs/faithfulness/towns.md) ----------------
  // Villabate (Mapillary, March to April 2021, 37 viewpoints): a grid of narrow streets (4.5 to 7 m wall to wall) between 2 to 5 storey houses and 4 to 6 storey post-war blocks,
  // flat roofs, deep balconies with iron or glass rails, pastel plaster (ochre, salmon, peach, putty, white, now and then pale green or blue) over a stone or brick plinth, roller
  // shutters at nearly every ground floor with a shop, a bar or a pharmacy now and then.
  villabate: { plaster: ['#e2c27c', '#e8ce90', '#e2c27c', '#e2aa90', '#eac8a8', '#e2aa90', '#dca29a', '#dccfae', '#dccfae', '#ece3cc', '#f0ebe0', '#ece3cc', '#b8cdb4', '#adc2cc', '#bb7258', '#d08c6c', '#d4b4a8', '#e6d4a4'],
    stone: ['#b09870', '#a98f68', '#9d8560'], pStone: 0.1, grime: 0.28, elig: true, town: true, front: 7,
    w: { n19: .2, res: .3, pal: .22, blk: .12, pw: .06, lib: .04, fish: .03, bar: .03 }, fl: [[2, 1], [3, 3], [4, 4], [5, 3], [6, 1]], fh: 3.3, roof: 0.2 },

  // Monreale (Mapillary, March 2019, 44 viewpoints and 57 photos within 170 m of the Duomo): the old town is solid blocks of 3 to 5 storey ochre, sand, pale yellow and pink palazzi with iron balconies, shutters
  // and dark ashlar fronts, on lanes of 4.5 to 7 m wall to wall paved in setts; round it and down the hill the town is 4 to 6 storey cream, white and ochre blocks with deep balconies in rows.
  monrealeOld: { plaster: ['#d6b878', '#c9a870', '#dccb9a', '#d9b08c', '#e0d2b0', '#c8b090', '#e2dccb', '#cfa488', '#d6b878', '#e8d9b0', '#b8a888', '#dcc08a'],
    stone: ['#a89066', '#9a8460', '#8f7a58', '#b09a72'], pStone: 0.35, grime: 0.5, elig: true, town: true, front: 6,
    w: { n19: .36, res: .3, bar: .08, pal: .06, pw: .14, blk: .04, lib: .02 }, fl: [[2, 1], [3, 3], [4, 4], [5, 3], [6, .6]], fh: 3.7, roof: 0.5 },
  monreale: { plaster: ['#e8dfc4', '#efe9d8', '#e2c98a', '#dcbf7e', '#e6b890', '#d8a878', '#ece5d2', '#f0ece0', '#cfd8c0', '#e4d2a8', '#e8dfc4', '#efe9d8'],
    stone: ['#b09870', '#a98f68'], pStone: 0.06, grime: 0.35, elig: true, town: true, front: 8,
    w: { pw: .34, blk: .22, pal: .22, res: .1, n19: .06, lib: .02, bar: .02 }, fl: [[2, .7], [3, 2], [4, 4], [5, 4], [6, 1.5]], fh: 3.2, roof: 0.3 },

  // Isola delle Femmine (Mapillary, October 2019 along the through road, 2024 on the expressway; no photo in the side streets): the town is 2 to 4 storey houses and palazzine in yellow ochre,
  // salmon, pink, cream and white with shutters and iron balconies, a few 5 storey blocks, flat roofs, rows of terraced houses; the road through it is 10 to 12 m wide with a white kerb and a wall.
  isola: { plaster: ['#e0b860', '#e6c878', '#d8906c', '#d9a090', '#e6dcc0', '#eee8da', '#bcd0b4', '#c98a68', '#e0b860', '#eadfc4', '#d4a478', '#f0e8d6'],
    stone: ['#b09870', '#a89874'], pStone: 0.08, grime: 0.35, elig: true, town: true, rows: true, front: 8,
    w: { res: .34, n19: .16, pal: .16, pw: .14, fish: .1, blk: .04, bar: .03, lib: .03 }, fl: [[1, .6], [2, 4], [3, 4], [4, 2], [5, .5]], fh: 3.3, roof: 0.5 },
  // Bellolampo (Mapillary, March 2019, one drive up the mountain road): a scattered hill village of 1 to 3 storey houses and villas behind stone walls, hedges, cypresses and pines, a guard rail
  // on every bend; no street of houses.
  bellolampo: { plaster: ['#e6dcc0', '#eee8da', '#e0c890', '#d8b88a', '#e2b8a0', '#f0ece0', '#d6d2c0'], stone: ['#a89874', '#9a8a68'], pStone: 0.25, grime: 0.4, elig: true, town: true, rows: true, front: 10,
    w: { res: .46, fish: .22, pal: .14, n19: .06, pw: .08, low: .04 }, fl: [[1, 3], [2, 4], [3, 2], [4, .4]], fh: 3.1, roof: 1.1 },
  // Belmonte Mezzagno (Mapillary, March 2019, one drive through the town, 21 photos looked at): narrow streets of 3 to 6 storey houses with an iron balcony on nearly every floor, cream, white,
  // ochre, salmon and a bright orange now and then, bare rubble stone and peeling render in the old part round the Chiesa Madre, post-war fronts of 5 and 6 storeys with balconies in rows
  // and shops below on the long streets, flat roofs; cars parked nose to tail on both kerbs.
  belmonte: { plaster: ['#ece3cc', '#f0ebe0', '#e2c27c', '#dcb060', '#e2aa90', '#d4784e', '#dca29a', '#d6c8a8', '#ece3cc', '#e6d4a4', '#c8c4b8', '#f0ebe0'],
    stone: ['#a89874', '#9a8a68', '#8f7f62'], pStone: 0.3, grime: 0.5, elig: true, town: true, front: 7, habH: [['full', .42], ['nob', .14], ['mix', .32], ['none', .12]],
    w: { n19: .22, res: .3, pw: .2, pal: .14, blk: .08, bar: .03, lib: .03 }, fl: [[2, 1.5], [3, 3], [4, 3.5], [5, 2.5], [6, 1]], fh: 3.2, roof: 0.3 },
  // Capaci (Mapillary, October 2019, one drive along Corso Domenico Sommariva, 10 photos looked at): 2 to 5 storey houses and palazzine in yellow ochre, cream, salmon and pink with iron
  // balconies and shutters, a grey stone plinth, a Liberty palazzo here and there, 5 and 6 storey blocks with balconies in rows at the lower end, trees along the corso.
  capaci: { plaster: ['#e0b860', '#e6c878', '#ece3cc', '#f0ebe0', '#e2aa90', '#e0a8a0', '#dccfae', '#e0b860', '#e8d9b0', '#d4a478', '#f0ebe0', '#c0705a'],
    stone: ['#a8a090', '#b09870'], pStone: 0.12, grime: 0.35, elig: true, town: true, front: 8,
    w: { res: .3, n19: .22, pal: .16, pw: .14, blk: .08, lib: .06, bar: .04 }, fl: [[2, 2], [3, 4], [4, 3], [5, 1.5], [6, .5]], fh: 3.3, roof: 0.3 },
  // The hill borgate of Palermo, Baida and Boccadifalco under the mountains to the west and Partanna to the north-west (Mapillary, March 2019 and April 2022, 13 photos looked at):
  // 2 and 3 storey houses and villas, white, cream, pale yellow, ochre and salmon, a balcony with an iron rail on most upper floors, shutters, tiled roof edges, garden walls; older
  // street fronts of 3 storeys in the village streets. The houses stand in the Comune's survey with lidar heights, so the storeys are measured; this zone gives them their faces.
  borgata: { plaster: ['#f2eee4', '#ece3cc', '#e8d488', '#e0b868', '#e4a486', '#f2eee4', '#e0a0a0', '#e6c878', '#d8d4c4', '#dcc08a', '#f0ebe0', '#d08a68'],
    stone: ['#a89874', '#9a8a68'], pStone: 0.1, grime: 0.35, elig: true, town: true, front: 9, habH: [['full', .34], ['nob', .2], ['mix', .32], ['none', .14]],
    w: { res: .46, n19: .12, pal: .2, pw: .08, fish: .06, lib: .04, low: .04 }, fl: [[1, 1], [2, 4], [3, 3], [4, 1.2], [5, .4]], fh: 3.2, roof: 0.9 },
  // ---------------- ZEN, CEP, Borgo Nuovo: large public housing ----------------
  // ZEN (San Filippo Neri): prefab concrete slab insulae, exterior stairwells, faded paint, heavy grime, flat roofs.
  // Via Primo Carnera (Street View): the insulae are sand-ochre and tan, not grey; open pilotis passages and garage doors at ground level, deep balcony slabs,
  // laundry and air conditioners on the faces.
  zen: { plaster: ['#cdb48c', '#c6a87c', '#d2bc96', '#bfa27a', '#d6c4a2', '#c4ae8c', '#c9a98a', '#d8c9aa', '#c2b6a0'], stone: ['#b8a88a'], pStone: 0, grime: 0.55, elig: true,
    w: { ins: .72, pw: .02, res: .14, pal: .12 }, fl: [[3, 1], [4, 2], [5, 3], [6, 3], [7, 2]], fh: 3.0, roof: 0, insArea: 110 },
  cep: { plaster: ['#efe6d2', '#e0b650', '#e2aa8a', '#d89060', '#ecdc96', '#cf9680', '#bccaa4', '#cbc2b0', '#f4f1ea', '#e6c670'], stone: ['#b8b0a0'], pStone: 0, grime: 0.65, elig: true, sub: true, mid: true,
    w: { ins: .3, blk: .3, pw: .06, pal: .24, res: .1 }, fl: [[3, 2], [4, 3], [5, 3], [6, 2], [7, 1]], fh: 3.1, roof: 0.05 },
  // Via Cruillas (Street View): a village core of 2 to 3 storey old houses (ochre plaster, green shutters, dark wooden doors, wrought-iron balconies on
  // brackets) with 4 to 5 storey yellow and cream blocks around it.
  cruillas: { plaster: ['#d8c49a', '#d2b890', '#dccba8', '#c9b08c', '#d6c09c', '#cfc2a6', '#e0d4b4', '#c8a888'], stone: ['#b09a74', '#a98f68'], pStone: 0.2, grime: 0.55, elig: true, sub: true,
    w: { res: .36, n19: .14, pal: .2, blk: .14, pw: .04, fish: .06, lib: .04 }, fl: [[1, 1], [2, 4], [3, 3.5], [4, 2], [5, 2], [6, .5]], fh: 3.4, roof: 0.6 },
  // Corso Calatafimi and the other old radial corsi (Tukory, Pisani): 4 to 5 storey 19th c palazzi, ochre and cream plaster, wrought-iron balconies,
  // cafes and shops at street level, with postwar blocks scattered between them.
  calat: { plaster: ['#d8c49a', '#d6b890', '#e0d0b0', '#c9a888', '#d0bc98', '#dcc8a0', '#c8b090', '#e4d8bc', '#d4a894'], stone: ['#b9a07a', '#a98f68'], pStone: 0.18, grime: 0.5, elig: true,
    w: { n19: .5, res: .14, pw: .02, blk: .16, pal: .08, bar: .06, lib: .04 }, fl: [[3, 1], [4, 3], [5, 2.5], [6, 1]], fh: 3.9, roof: 0.1 },

  // ---------------- north: Tommaso Natale, Sferracavallo, Mondello, Valdesi ----------------
  // Via Tommaso Natale (Street View): detached villas and low houses in walled gardens with pines and hedges, a few 4 to 6 storey blocks along the main road.
  tn: { plaster: ['#e6dcc0', '#e0d0b0', '#d8c8a8', '#ece6d6', '#d6c0a0', '#e0c0a0', '#cfc8b4', '#dcc9a0'], stone: ['#bba07a'], pStone: 0, grime: 0.35, elig: true, sub: true, mid: true,
    w: { pal: .24, res: .42, fish: .14, lib: .06, blk: .08, pw: .03 }, fl: [[1, 1], [2, 3], [3, 3], [4, 2], [5, .7]], fh: 3.1, roof: 0.9,
    flA: [[[1, 68], [2, 20], [3, 10], [4, 2]], [[1, 47], [2, 37], [3, 13], [4, 1]], [[1, 40], [2, 39], [3, 9], [4, 2], [7, 1], [8, 10]]] },
  // Sferracavallo: low whitewashed and pastel fishermen's houses around the harbour, flat roofs with a parapet, painted wooden doors.
  // Via Sferracavallo (Street View): 2 to 3 storey yellow-ochre and pale houses with flat roofs and concrete pilotis porches, the odd 8 storey tower.
  sferra: { plaster: ['#f1ebdd', '#d98a58', '#dcb45c', '#e0a08e', '#f4f0e6', '#d8c9a2', '#cf7f5a', '#ece4d2', '#e3a98f']   /* 13 Dec: Mapillary c09/c15/c28 (Via Sferracavallo, Via Torretta): white, orange, salmon and yellow plaster, not beige */, stone: ['#bba07a'], pStone: 0, grime: 0.4, elig: true,
    w: { fish: .3, res: .34, pal: .24, pw: .04, blk: .08 }, fl: [[1, 1], [2, 3], [3, 3], [4, 2.5], [5, 1.5]], fh: 3.0, roof: 0.35,
    gl: [['fis_door', 3], ['fis_win', 3], ['g_garage', 1], ['blank_g', 1]] },
  // Mondello village: Liberty villas, summer houses with deep eaves, pastel and cream plaster, blue trim.
  mondello: { plaster: ['#f0e2a8', '#f0d6b4', '#e8cc96', '#f4ecd6', '#f1e8d0', '#e8bca4', '#f7f2e8', '#e6d8a8', '#f3dca0', '#f6e4d2'], stone: ['#c8ad84'], pStone: 0.03, grime: 0.12, elig: true,
    w: { lib: .3, res: .26, fish: .2, pal: .2, n19: .04 }, fl: [[1, 1], [2, 4], [3, 3], [4, 1.5]], fh: 3.1, roof: 1.5,
    gl: [['fis_door', 2], ['fis_win', 2], ['g_win', 2], ['g_garage', 1]] },
  // The Mondello beach front: cabins, clubs on stilts, summer kiosks.
  lido: { plaster: ['#f0ede4', '#ece8dc', '#f4f2ea', '#e0eae8'], stone: ['#bba07a'], pStone: 0, grime: 0.15, elig: true,
    w: { fish: .3, lib: .2, res: .5 }, fl: [[1, 4], [2, 2]], fh: 3.0, roof: 0.4, beach: true,
    gl: [['bch_a', 3], ['bch_b', 2], ['g_win', 1]] },
  valdesi: { plaster: ['#f0e4c0', '#f2e6c0', '#ecd2b4', '#f2ecdc', '#e6d6b0', '#e6e8d0', '#e8cc96', '#f2dcb4', '#f6efe2'], stone: ['#c8ad84'], pStone: 0.04, grime: 0.12, elig: true,
    w: { lib: .38, res: .26, pal: .2, fish: .1, n19: .06 }, fl: [[1, 1], [2, 3], [3, 3], [4, 1.5]], fh: 3.2, roof: 1.4,
    gl: [['g_win', 2], ['g_door2', 2], ['g_garage', 1], ['fis_door', 1]] },
  // The villa quarters inland of Mondello (Via Mattei, Via Saline, Via Apollo, Viale Venere, Via Castelforte, Via Gallo) and Addaura (Mapillary, 10 photos looked at): detached villas and two to three storey houses
  // in white, cream, pale yellow and salmon, in gardens behind walls under hedges and ivy, pines, palms and citrus; the storeys are the lidar-calibrated ones of periph, the walls are src/walls/fence-walls.js villaWall.
  villini: { plaster: ['#f2eee4', '#ece3cc', '#f0e6c0', '#ecdca0', '#ecc8b0', '#e8dcb8', '#f4f1ea', '#d8d4c4', '#e8d49a', '#eadfc8', '#f6efe2', '#dcc8a0'], stone: ['#bba07a'], pStone: 0.02, grime: 0.22, elig: true, sub: true, mid: true,
    w: { res: .46, pal: .22, lib: .1, pw: .06, blk: .06, fish: .08, n19: .02 }, fl: [[1, 1], [2, 4], [3, 3], [4, 1.5], [5, .5]], fh: 3.2, roof: 1.0,
    gl: [['g_win', 2], ['g_door2', 2], ['g_garage', 1]],
    flA: [[[1, 63], [2, 21], [3, 10], [4, 2], [8, 1]], [[1, 41], [2, 38], [3, 13], [4, 2], [5, 1], [8, 3]], [[1, 40], [2, 26], [3, 13], [4, 5], [5, 2], [6, 3], [7, 2], [8, 9]]] },

  // ---------------- Arenella, Acquasanta, Vergine Maria ----------------
  // Piazza Acquasanta (Street View): the old village is 3 storey tufa-ashlar and ochre palazzine with arched doors, wrought-iron balconies on brackets, green and
  // dark wooden doors; postwar blocks only along the main road.
  acquasanta: { plaster: ['#d8c8a4', '#d0bc98', '#dccdaa', '#c9b08a', '#e0d4b8', '#c8a888', '#d6c0a0', '#ece6d6'], stone: ['#c4b08c', '#b8a47e', '#cdbb98'], pStone: 0.5, grime: 0.5, elig: true,
    w: { res: .3, n19: .3, fish: .1, pw: .03, lib: .1, pal: .1, blk: .07 }, fl: [[1, 1], [2, 3], [3, 3], [4, 2], [5, 1]], fh: 3.2, roof: 0.9 },
  // Via dell'Arenella (Street View): 4 to 5 storey cream and white blocks with continuous balconies and blue trim bands on a narrow street, walled villas between.
  arenella: { plaster: ['#ece6d8', '#e6dcc4', '#dcc9a0', '#d6cfc0', '#e0c0a8', '#c8d2d0', '#d8c8a4', '#f0ebe0'], stone: ['#a98f68'], pStone: 0.04, grime: 0.5, elig: true, mid: true,
    w: { fish: .14, res: .3, pw: .04, pal: .26, blk: .14, n19: .12 }, fl: [[1, 2], [2, 4], [3, 3], [4, 1]], fh: 3.0, roof: 0.6,
    gl: [['fis_door', 3], ['fis_win', 3], ['g_garage', 1], ['blank_g', 1]] },

  // ---------------- port and industry ----------------
  porto: { plaster: ['#c4c6c2', '#b8bab4', '#d0cdc2', '#a9aca8', '#c9c2b0', '#d4ccb4', '#bdb8aa'], stone: ['#a9aca8'], pStone: 0, grime: 0.72, elig: true,
    w: { ind: .44, pw: .2, n19: .2, blk: .08, res: .08 }, fl: [[1, 2], [2, 3], [3, 1.5], [4, 1.5], [5, 1.5], [6, 1]], fh: 4.2, roof: 0.1, shed: true },
  brin: { plaster: ['#c4c6c2', '#b8bab4', '#d0cdc2', '#a9aca8', '#c9c2b0', '#d4ccb4', '#bdb8aa'], stone: ['#a9aca8'], pStone: 0, grime: 0.7, elig: true,
    w: { ind: .74, res: .1, pw: .08, blk: .08 }, fl: [[1, 3], [2, 3], [3, 1]], fh: 4.6, roof: 0.1, shed: true },

  // ---------------- west and north-west: Uditore, Passo di Rigano, outskirts ----------------
  // Piazza Uditore (Street View): the old borgata is 1 to 2 storey rendered and rubble-stone houses with crumbling plaster; 5 to 6 storey condos rise right behind it.
  uditore: { plaster: ['#ece2c4', '#e4d4b0', '#eee8d8', '#e0c890', '#f0ebdc', '#dcb898', '#d4d0bc', '#e6c4a8', '#e8d68c', '#d8a890'], stone: ['#b8a888', '#a89a80'], pStone: 0.14, grime: 0.4, elig: true, sub: true, mid: true,
    w: { pal: .3, blk: .18, res: .28, pw: .03, fish: .1, n19: .06, lib: .02 }, fl: [[1, 1], [2, 3], [3, 3], [4, 3], [5, 2.5], [6, 1.2]], fh: 3.1, roof: 0.6 },
  rigano: { plaster: ['#e8dcb8', '#e0d0ae', '#ece4d0', '#e2c898', '#eee8d8', '#dcb898', '#d2ccb8', '#e6c8a4', '#ead890', '#d8ac94'], stone: ['#bba07a'], pStone: 0, grime: 0.35, elig: true, bands: 0.4, sub: true, mid: true,
    w: { pal: .3, res: .32, blk: .14, pw: .04, fish: .12, n19: .06 }, fl: [[1, 1], [2, 3], [3, 3], [4, 3], [5, 2], [6, 1]], fh: 3.1, roof: 0.8 },
  periph: { plaster: ['#e8dcb8', '#e0d0ae', '#ece4d0', '#e2c898', '#eee8d8', '#dcb898', '#d2ccb8', '#e6c8a4', '#ead890', '#d8ac94', '#bccaa4'], stone: ['#bba07a'], pStone: 0, grime: 0.4, elig: true, sub: true, mid: true,
    w: { pal: .32, res: .34, pw: .06, blk: .14, fish: .1, n19: .04 }, fl: [[1, 1], [2, 3], [3, 3], [4, 2], [5, 1], [6, .4]], fh: 3.2, roof: 0.7,
    // storeys of the lidar-measured buildings of this zone by footprint class (tools/district-calibrate.mjs): the unmeasured rest follows the same distribution
    flA: [[[1, 63], [2, 21], [3, 10], [4, 2], [8, 1]], [[1, 41], [2, 38], [3, 13], [4, 2], [5, 1], [8, 3]], [[1, 40], [2, 26], [3, 13], [4, 5], [5, 2], [6, 3], [7, 2], [8, 9]]] },
  rural: { plaster: ['#e0d4b4', '#d8c8a8', '#e8e2d2', '#d2bda0', '#ece6d6', '#cdc6b2'], stone: ['#bba07a'], pStone: 0.1, grime: 0.4, elig: true,
    w: { res: .5, fish: .5 }, fl: [[1, 3], [2, 3], [3, 1]], fh: 3.0, roof: 1.2,
    flA: [[[1, 62], [2, 21], [3, 10], [4, 5], [5, 2]], [[1, 45], [2, 30], [3, 16], [4, 6], [5, 1]], [[1, 32], [2, 29], [3, 25], [4, 5], [5, 2], [6, 2], [7, 3], [8, 3]]] },
  // La Favorita: country villas of the Bourbon park, ochre and pink plaster, red tile roofs.
  favorita: { plaster: ['#d8b88a', '#d6a890', '#e0cfa8', '#c9a070', '#dcc9a0', '#d0b08a', '#e4d6b4', '#c8a07a'], stone: ['#b09870'], pStone: 0.12, grime: 0.35, elig: true,
    w: { lib: .22, res: .46, n19: .16, bar: .06, fish: .1 }, fl: [[1, 2], [2, 4], [3, 2]], fh: 3.8, roof: 1.6 },
};

// Seeds: [zone, lat, lon, reach in metres]. A building takes the zone whose seed is nearest in units of reach (a weighted
// Voronoi). Reach is the radius at which a seed stops claiming land: tight in the dense centro, wide in the outskirts.
// The western housing estates (12 Dec 2026), each a periph zone with its own palette, style mix and estate fields, read off Mapillary photos rendered against the game from the same spot.
// Villaggio Santa Rosalia (Via Montegrappa side, 939070325498764, 3610314392441804, 4371250576535699): 6 to 7 storey ochre-yellow and white blocks with stacked balconies beside long
// pale 3 storey case popolari with low tile roofs (aerial: rows of red tile roofs), green shutters, a domed church. No 19th c. palazzi, no fishermen's houses.
ZONES.vsr = { ...ZONES.periph, plaster: ['#e2b64e', '#dcae48', '#e8dfc8', '#ece6d4', '#e0d4b8', '#e4e0d4', '#e6c890', '#d8cdb4', '#efe9d8'], grime: 0.38, bands: 0.4, estate: 0.5,
  w: { pal: .26, blk: .22, res: .34, pw: .1, low: .04 }, roof: 1.1 };
// Largo Medaglie d'Oro (494091448609147, 1193215764444529, 191094019531532, 347953880092623): 7 to 9 storey salmon-orange and white slab blocks with balcony stacks, flat roofs, parked cars along the kerb
ZONES.medaglie = { ...ZONES.periph, plaster: ['#d98a68', '#e0987a', '#d4805e', '#ecebe4', '#f0eee6', '#e8a88c', '#e4d6bc', '#dc9272'], grime: 0.3, bands: 0.3, estate: 0.5,
  w: { blk: .42, pal: .32, pw: .12, res: .1, low: .04 }, roof: 0.15 };
// CEP, San Giovanni Apostolo (1616698798516319, 2903072950014039, 285140659935698): 5 storey cream and white blocks with balcony runs and awnings, set back behind a low wall and a hedge, trolleybus poles in front
ZONES.cepsga = { ...ZONES.periph, plaster: ['#ece4d0', '#f0ece0', '#e8d8c0', '#f2e8d8', '#e4d0b4', '#e6dcc4', '#efe0c8', '#e0cfae'], grime: 0.3, bands: 0.4, estate: 0.5,
  w: { blk: .24, pal: .38, pw: .1, res: .22, low: .04 }, roof: 0.35 };

const SEEDS_LL = [
  // centro storico (the original calibration seeds; 330 m reach as before)
  ['old', 38.1170, 13.3550, 330], ['old', 38.1188, 13.3648, 330], ['old', 38.1190, 13.3687, 330],
  ['alberg', 38.1105, 13.3577, 330], ['alberg', 38.1092, 13.3545, 260], ['alberg', 38.1120, 13.3600, 200],
  ['kalsa', 38.1150, 13.3690, 330], ['kalsa', 38.1137, 13.3705, 330], ['kalsa', 38.1160, 13.3722, 240], ['kalsa', 38.1120, 13.3730, 240],
  ['politeama', 38.1265, 13.3545, 330], ['politeama', 38.1235, 13.3575, 330], ['roma', 38.1090, 13.3650, 330], ['roma', 38.1125, 13.3635, 330],
  ['corso', 38.1157, 13.3613, 330], ['corso', 38.1195, 13.3572, 330], ['corso', 38.1148, 13.3562, 330], ['corso', 38.1160, 13.3650, 330],
  // Libertà belt, sacco di Palermo
  ['viaLib', 38.1292, 13.3512, 420], ['viaLib', 38.1330, 13.3503, 420], ['viaLib', 38.1370, 13.3485, 420], ['viaLib', 38.1412, 13.3445, 420],
  ['sacco', 38.1340, 13.3440, 600], ['sacco', 38.1385, 13.3377, 600], ['sacco', 38.1360, 13.3560, 400], ['sacco', 38.1435, 13.3395, 500],
  ['sacco', 38.1500, 13.3290, 500], ['sacco', 38.1560, 13.3260, 500], ['sacco', 38.1470, 13.3345, 400],
  ['resut', 38.1530, 13.3220, 700], ['resut', 38.1600, 13.3250, 600], ['resut', 38.1490, 13.3170, 600],
  ['fiera', 38.1396, 13.3519, 450], ['fiera', 38.1445, 13.3490, 450],
  // Borgo Vecchio, Noce, Zisa, Cuba
  ['borgoV', 38.1283, 13.3586, 420], ['borgoV', 38.1262, 13.3612, 300], ['borgoV', 38.1300, 13.3560, 300],
  ['noce', 38.1220, 13.3332, 500], ['noce', 38.1204, 13.3378, 400], ['noce', 38.1260, 13.3400, 400], ['noce', 38.1190, 13.3430, 300],
  ['zisa', 38.1162, 13.3412, 420], ['zisa', 38.1120, 13.3410, 400], ['zisa', 38.1064, 13.3408, 500], ['zisa', 38.1150, 13.3480, 300],
  // Stazione, Oreto, Brancaccio, Corso dei Mille
  ['stazione', 38.1103, 13.3669, 450], ['stazione', 38.1070, 13.3640, 350],
  ['oreto', 38.1020, 13.3715, 500], ['oreto', 38.0985, 13.3700, 500], ['oreto', 38.1040, 13.3600, 400],
  ['brancaccio', 38.0980, 13.3810, 600], ['brancaccio', 38.0930, 13.3830, 600], ['brancaccio', 38.0960, 13.3900, 500],
  ['sperone', 38.0963, 13.3989, 450], ['sperone', 38.0963, 13.4029, 450], ['sperone', 38.0967, 13.4069, 450],
  ['corsoMille', 38.1017, 13.3860, 500], ['corsoMille', 38.0880, 13.3990, 600], ['corsoMille', 38.0990, 13.3930, 400],
  ['brin', 38.1030, 13.3785, 450], ['brin', 38.0976, 13.3784, 350],
  // the port and the shipyards
  ['porto', 38.1245, 13.3705, 500], ['porto', 38.1300, 13.3680, 400], ['porto', 38.1354, 13.3630, 400],
  // ZEN, CEP, Borgo Nuovo
  ['zen', 38.1786, 13.3127, 600], ['zen', 38.1834, 13.3149, 600], ['zen', 38.1816, 13.3176, 450], ['zen', 38.1770, 13.3180, 400],
  ['cep', 38.1300, 13.2983, 700], ['cruillas', 38.1428, 13.3217, 420], ['cep', 38.1103, 13.3265, 500],
  // north
  ['tn', 38.1895, 13.2985, 800], ['tn', 38.1806, 13.2966, 700], ['tn', 38.1950, 13.3050, 600],
  ['sferra', 38.1990, 13.2830, 450], ['sferra', 38.2083, 13.2836, 450], ['sferra', 38.1930, 13.2831, 400],
  ['mondello', 38.2054, 13.3235, 450], ['mondello', 38.2010, 13.3262, 500], ['mondello', 38.2125, 13.3251, 450],
  ['lido', 38.2090, 13.3262, 220], ['lido', 38.2075, 13.3285, 200],
  ['valdesi', 38.1969, 13.3318, 500], ['valdesi', 38.1930, 13.3350, 500],
  // the villa quarters: x -4650 to -3000, z -9450 to -7000 (Partanna Mondello inland, between Viale dell'Olimpo and Via Castelforte), and Addaura, x -1900 to -800, z -8450 to -7850
  ['villini', 38.1962, 13.3215, 650], ['villini', 38.1995, 13.3165, 450], ['villini', 38.1905, 13.3235, 600], ['villini', 38.1870, 13.3170, 600], ['villini', 38.1925, 13.3105, 500], ['villini', 38.1835, 13.3200, 500],
  ['villini', 38.1880, 13.3455, 500], ['villini', 38.1868, 13.3390, 400],
  // coast north-east: Arenella, Acquasanta, Vergine Maria
  ['acquasanta', 38.1437, 13.3672, 500], ['acquasanta', 38.1454, 13.3702, 350], ['arenella', 38.1515, 13.3730, 450], ['arenella', 38.1576, 13.3710, 450],
  // west
  ['uditore', 38.1317, 13.3227, 600], ['uditore', 38.1334, 13.3177, 500], ['rigano', 38.1262, 13.3115, 600], ['rigano', 38.1200, 13.3160, 500],
  ['periph', 38.1014, 13.3264, 900], ['periph', 38.1097, 13.3239, 800], ['periph', 38.1103, 13.3040, 900], ['periph', 38.1190, 13.3280, 600],
  ['periph', 38.1450, 13.3100, 900], ['periph', 38.1100, 13.3400, 500],
  // the park
  ['favorita', 38.1620, 13.3378, 700], ['favorita', 38.1700, 13.3330, 700], ['favorita', 38.1590, 13.3430, 500], ['favorita', 38.1760, 13.3360, 700],
  // the towns around Palermo (docs/faithfulness/towns.md). Villabate: the long grid along Corso Vittorio Emanuele, x 6400 to 8100, z 3850 to 4900
  ['villabate', 38.0795, 13.4368, 450], ['villabate', 38.0773, 13.4419, 650], ['villabate', 38.0757, 13.4463, 600], ['villabate', 38.0737, 13.4509, 550], ['villabate', 38.0737, 13.4440, 300], ['villabate', 38.0772, 13.4372, 250],
  // Monreale: the old town on its ridge (x -6650 to -6050, z 3530 to 3990, the Duomo at its east end), the newer blocks south-west of it
  ['monrealeOld', 38.0821, 13.2893, 330], ['monrealeOld', 38.0825, 13.2907, 250], ['monrealeOld', 38.0813, 13.2876, 260], ['monrealeOld', 38.0832, 13.2921, 220], ['monrealeOld', 38.0822, 13.2921, 160],
  ['monreale', 38.0791, 13.2853, 380], ['monreale', 38.0784, 13.2876, 350], ['monreale', 38.0799, 13.2890, 260], ['monreale', 38.0805, 13.2845, 220],
  // Isola delle Femmine: the grid between the coast road and the railway (x -10050 to -9600, z -9100 to -8500); Bellolampo: the village on the road up to the landfill
  ['isola', 38.1964, 13.2481, 300], ['isola', 38.1958, 13.2494, 250], ['isola', 38.1944, 13.2472, 260], ['isola', 38.1944, 13.2505, 250], ['isola', 38.1979, 13.2488, 220], ['isola', 38.1999, 13.2465, 200],
  ['bellolampo', 38.1366, 13.2719, 600], ['bellolampo', 38.1356, 13.2733, 400],
  // Belmonte Mezzagno (the OSM place node; the town south of z 7817 is outside the baked map) and Capaci (the OSM place node, its west end is past the map's edge)
  ['belmonte', 38.0485, 13.3911, 1100], ['capaci', 38.1707, 13.2392, 1000],
  // the hill borgate, at their OSM place nodes: Baida, Boccadifalco, Partanna
  ['borgata', 38.1141, 13.2976, 700], ['borgata', 38.1090, 13.3065, 1000], ['borgata', 38.1961, 13.3106, 450],
  // the 1960s-70s condominium belt outside the Lazio/Belgio grid, each seed set on tall balconied blocks seen in Mapillary: Viale Leonardo da Vinci (Rigano to Uditore), Viale Galilei and Via Giotto, Viale Regione Siciliana at Piazza Zanca, Piazzale del Fante, Via Notarbartolo
  ['avenue', 38.1263, 13.3190, 240], ['avenue', 38.1270, 13.3230, 260], ['avenue', 38.1270, 13.3259, 240], ['avenue', 38.1299, 13.3344, 260], ['avenue', 38.1245, 13.3287, 230], ['avenue', 38.1486, 13.3420, 130], ['avenue', 38.1333, 13.3486, 120],
  // the western housing estates: CEP (San Giovanni Apostolo), Villaggio Santa Rosalia, Largo Medaglie d'Oro
  ['cepsga', 38.1361, 13.3082, 450], ['cepsga', 38.1344, 13.3110, 320],
  ['vsr', 38.0987, 13.3506, 380], ['vsr', 38.1026, 13.3522, 260],
  ['medaglie', 38.0959, 13.3445, 300], ['medaglie', 38.0958, 13.3460, 220],
  // far corners and the countryside
  ['rural', 38.1650, 13.3520, 1100], // Monte Pellegrino: the sanctuary's low convent, kiosks and huts, never apartment blocks
  ['rural', 38.0750, 13.3050, 3000], ['rural', 38.0750, 13.4050, 3000], ['rural', 38.2200, 13.3900, 3000], ['rural', 38.2200, 13.2900, 3000], ['rural', 38.1700, 13.2800, 1500],
];
export const SEEDS = SEEDS_LL.map(([z, la, lo, reach]) => { const p = proj(la, lo); return [z, p[0], p[1], reach]; });
// Only seeds whose reach overlaps a cell can win there. Preserve seed order
// for ties and keep the original distance test at the edges of each circle.
const SEED_CELL = 512, seedCells = new Map(), noSeeds = [];
const seedKey = (i, j) => i * 65536 + j;
for (const s of SEEDS) {
  const [, x, z, r] = s;
  for (let i = Math.floor((x - r) / SEED_CELL); i <= Math.floor((x + r) / SEED_CELL); i++) {
    for (let j = Math.floor((z - r) / SEED_CELL); j <= Math.floor((z + r) / SEED_CELL); j++) {
      const key = seedKey(i, j);
      let cell = seedCells.get(key);
      if (!cell) seedCells.set(key, cell = []);
      cell.push(s);
    }
  }
}

// Streets that define a zone by themselves (matched against the nearest street's name, within `d` metres of its edge).
const STREET_ZONES = [
  [/^Via della Libertà$|^Viale della Libertà$/, 'viaLib', 24],
  [/Strasburgo|^Via Notarbartolo|^Viale Lazio$|^Viale Campania$|^Viale Francia$|^Viale del Fante|^Viale Regione Siciliana|^Viale Leonardo da Vinci/, 'avenue', 18],
  [/^Via Principe di Paternò|^Via Duca della Verdura|^Via Sciuti|^Via Marchese di Villabianca|^Via Empedocle Restivo/, 'sacco', 16],
  [/^Corso Calatafimi$|^Corso Tukory$|^Corso Pisani$/, 'calat', 20],
  [/^Corso dei Mille$/, 'corsoMille', 22, 'sperone'],   // 4th entry: where Corso dei Mille runs through the Sperone estate (a seed within half its reach) it is the estate's zone
  [/^Via Oreto$/, 'oreto', 18, 'stazione'],   // a 4th entry: a seed of that zone within half its reach wins (Via Oreto starts at the station, among 19th c. palazzi)
  [/^Via Messina Marine$/, 'marine', 24],
];

// The towns around Palermo, by name: [name, x, z, reach in metres] (game metres). The HUD names the place a car is in with it (src/ui/danger-hud.js, before the neighbourhood grid of the
// ISTAT outlines, which only knows Palermo's own quarters and named Bellolampo's landfill road Cruillas), and the town zones above are seeded around the same centres. The nearest centre inside its reach wins.
const TOWNS_LL = [['Villabate', 38.0764, 13.4440, 1150], ['Monreale', 38.0818, 13.2899, 1500], ['Isola delle Femmine', 38.1964, 13.2481, 1100], ['Bellolampo', 38.1366, 13.2719, 1500],
  ['Belmonte Mezzagno', 38.0485, 13.3911, 1300], ['Capaci', 38.1707, 13.2392, 1200]];
export const TOWNS = TOWNS_LL.map(([n, la, lo, r]) => { const p = proj(la, lo); return [n, p[0], p[1], r]; });
export function townAt(x, z) {
  let best = '', bd = 1;
  for (const t of TOWNS) { const q = Math.hypot(x - t[1], z - t[2]) / t[3]; if (q < bd) { bd = q; best = t[0]; } }
  return best;
}

import { indAt, noInd } from './ind-zones.js';   // the south-east industrial estates and the housing the Brin seeds must not take (12 Dec)
// zone for a building centroid (x, z in metres) given its nearest street name `n` and distance `d` (metres, from the carriageway edge)
export function zoneAt(cx, cz, n, d) {
  const nearby = seedCells.get(seedKey(Math.floor(cx / SEED_CELL), Math.floor(cz / SEED_CELL))) || noSeeds;
  n = n || '';
  // Via Roma, Corso Vittorio Emanuele and Via Verdi are in every town: inside a town zone (its seeds) they are the town's streets, not the centro's
  const roma = /^Via Roma$/.test(n), corso = !roma && /Maqueda|Vittorio Emanuele|Cassaro|Bologni|Pretoria|Verdi|Quattro Canti|San Domenico/.test(n);
  if (roma || corso) {
    let town = false;
    for (const s of nearby) if (ZONES[s[0]].town && Math.hypot(cx - s[1], cz - s[2]) < s[3]) { town = true; break; }
    if (!town) return roma ? 'roma' : 'corso';
  }
  for (const [re, z, dm, out] of STREET_ZONES) if (re.test(n) && d < dm) {
    if (out) for (const s of nearby) if (s[0] === out && Math.hypot(cx - s[1], cz - s[2]) < s[3] * 0.5) return out;
    return z;
  }
  if (indAt(cx, cz)) return 'brin';
  let best = null, bd = 1; const nb = noInd(cx, cz);
  for (let i = 0; i < nearby.length; i++) {
    const s = nearby[i], q = Math.hypot(cx - s[1], cz - s[2]) / s[3]; if (nb && s[0] === 'brin') continue;
    if (q < bd) { bd = q; best = s[0]; }
  }
  if (best) return best;
  // nothing claims it: the old city around Quattro Canti, otherwise the generic outskirts
  return Math.hypot(cx, cz) < 1500 ? 'centro' : 'periph';
}

// deterministic hash in [0, 1) from two numbers
const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
const pickW = (list, u) => { let t = 0; for (const e of list) t += e[1]; t *= u; for (const e of list) { t -= e[1]; if (t <= 0) return e[0]; } return list[list.length - 1][0]; };

// Storeys for a building whose baked height is only the generic estimate (3 to 6 floors, no lidar, no OSM levels).
// Apartment fabric inside a lidar-calibrated zone: the lidar-covered parts of periph, rural and tn are low-rise suburb, but dense pockets of large footprints
// (Bonagia, Resuttana, Via Anapo: 5 to 6 storey condos; Street View) stand among them. `dens` is the number of neighbouring buildings within 45 m.
const BLOCK_FL = [[3, 2], [4, 3], [5, 3], [6, 2], [7, .6]];
export function floorsAt(Z, cx, cz, area, dens = 0) {
  if (!Z.fl) return 0;
  const u = hash(cx * 0.37 + 7.1, cz * 0.61 + 3.3);
  if (Z.flA) {
    const s = Math.min(1, Math.max(0, (dens - 12) / 18)), big = Math.min(1, Math.max(0, (area - 110) / 220));
    if (hash(cx * 0.91 + 1.7, cz * 1.13 + 9.1) < s * (0.35 + 0.65 * big)) return pickW(BLOCK_FL, u);
    return pickW(Z.flA[area < 100 ? 0 : area < 300 ? 1 : 2], u); // lidar-calibrated already: no extra caps
  }
  let n = pickW(Z.fl, u);
  if (area < 70) n = Math.min(n, 3); else if (area < 130) n = Math.min(n, 5); else if (area < 220) n = Math.min(n, 8);
  return n;
}

// Replace the generic baked heights of a tile in place by district-typical ones, once per tile. Measured (lidar) heights, OSM building:levels,
// named, church, historic and special buildings are left alone. Call it as soon as a tile is parsed so the low-detail extrusions agree.
const DONE = new WeakSet();
const SUNK_OFF = typeof location !== 'undefined' && /[?&]sunk=off\b/.test(location.search);   // ?sunk=off: the baked heights as they are
const SUNK_T = new Set(['apartments', 'house', 'residential', 'detached', 'semidetached_house', 'school', 'university', 'college', 'commercial', 'retail', 'office', 'public', 'hotel', 'dormitory', 'hospital', 'civic']);
// Lidar-covered streets (including Via Roma) need no estimated heights.
// Keep the few geometry overrides together so an ordinary measured roof only
// looks up its roof colour. Split rules can add colours dynamically.
const reshaped = new Set([...SLIVERS, ...Object.keys(REPLACE), ...Object.keys(SPLIT_RULES)]);
export function applyDistrictHeights(data, zoneFor) {
  if (!data || !data.buildings || DONE.has(data)) return;
  DONE.add(data);
  for (let i = data.buildings.length - 1; i >= 0; i--) {
    const b = data.buildings[i];
    if (b.r !== undefined && !reshaped.has(b.id)) {
      const rc = ROOF_RC[b.id];
      if (rc) b.rc = rc;
      continue;
    }
    const f = HEIGHT_FIX[b.id] || townHeight(b, STYLE_FIX[b.id] || PHOTO_COL[b.id] || SPECS[b.id]);
    // Both the outline mask and the roof triangles index the original
    // polygon. A replacement must calculate its own outline. A single
    // out-of-range vertex invalidates the bounds of the entire mesh.
    if (REPLACE[b.id] || SPLIT_RULES[b.id]) {
      delete b.outlineBake;
      if (b.shopFronts) {
        delete b.shopFronts;
        data.shopsBaked = false;
      }
    }
    if (SLIVERS.has(b.id)) { data.buildings.splice(i, 1); continue; } if (REPLACE[b.id]) { const { parts, split, dh, holes, ...rest } = b; data.buildings.splice(i, 1, ...REPLACE[b.id].map((q, k) => { const o = { ...rest, id: b.id + '.' + k, c: ((b.c || 0) + k * 5 + 1) % 4096, h: q[1], p: q[4], rc: ROOF_RC[b.id + '.' + k] }; if (q[2] == null) { delete o.g; delete o.r; delete o.e; } else { o.g = q[2]; o.r = Math.round((q[2] + q[1]) * 10) / 10; } return o; })); continue; } if (SPLIT_RULES[b.id]) { const R = SPLIT_RULES[b.id], ps = splitPieces(b.p, R), tk = decodePieces(R[3]); if (ps.length === tk.length) { const { parts, split, dh, holes, g, r, e, ...rest } = b; data.buildings.splice(i, 1, ...ps.map((q, k) => { const pid = b.id + '.' + k; ROOF_RC[pid] = tk[k].rc; if (tk[k].flat) ROOF_FLAT.add(pid); else ROOF_FLAT.delete(pid); return { ...rest, id: pid, c: ((b.c || 0) + k * 5 + 1) % 4096, h: f >= 1 ? f : tk[k].h, p: q.poly, rc: tk[k].rc }; })); continue; } } if (ROOF_RC[b.id]) b.rc = ROOF_RC[b.id]; if (f && b.r === undefined) { if (f < 1) data.buildings.splice(i, 1); else { b.h = f; delete b.dh; } } }   // heights read off photos (src/city/height-fix-ovest.js); under 1 m means open ground mapped as a building, which is left out
  for (const b of data.buildings) { const f = HEIGHT_FORCE[b.id]; if (f) { b.h = f; if (b.r !== undefined && b.g !== undefined) b.r = Math.round((b.g + f) * 10) / 10; delete b.dh; delete b.parts; delete b.split; } }
  let dens = null; // lazily: centroid grid of the tile, for the density of calibrated zones
  const density = (cx, cz) => {
    const C = 45;
    if (!dens) {
      const g = new Map(); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const b of data.buildings) { const p = b.p; let x = 0, z = 0; const n = p.length / 2; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } x /= n; z /= n;
        const k = Math.floor(x / C) * 100003 + Math.floor(z / C); let l = g.get(k); if (!l) g.set(k, l = []); l.push(x, z); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      dens = { g, x0, x1, z0, z1 };
    }
    let c = 0; const gx = Math.floor(cx / C), gz = Math.floor(cz / C);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = dens.g.get((gx + i) * 100003 + gz + j); if (l) for (let q = 0; q < l.length; q += 2) if ((l[q] - cx) ** 2 + (l[q + 1] - cz) ** 2 < C * C) c++; }
    // the disc may be cut by the tile edge: scale up by the visible fraction (the centroid extent stands in for the tile)
    const fx = (Math.min(cx + C, dens.x1) - Math.max(cx - C, dens.x0)) / (2 * C), fz = (Math.min(cz + C, dens.z1) - Math.max(cz - C, dens.z0)) / (2 * C);
    return (c - 1) / Math.max(0.3, Math.min(1, fx) * Math.min(1, fz));
  };
  // Sunk buildings: the lidar (2012-13) is older than some buildings (the new houses on Piazza Magione) and reads the ground where they stand now, so the bake gives them its 2.5 m floor: a roof
  // at the paving, the ground floor arches half under it (Manny, 6 Dec 2026, "submerged buildings"). Where the map says people live or work in it, it stands as tall as the district's buildings.
  for (const b of data.buildings) {
    if (SUNK_OFF || b.r === undefined || b.sunk || b.r - b.g >= 3.6 || !SUNK_T.has(b.t)) continue;
    const p = b.p; let cx = 0, cz = 0, a = 0, n = p.length / 2;
    for (let i = 0; i < p.length; i += 2) { cx += p[i]; cz += p[i + 1]; const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; }
    cx /= n; cz /= n; a = Math.abs(a) / 2;
    if (a < 60) continue;
    const Z = ZONES[zoneFor ? zoneFor(cx, cz) : zoneAt(cx, cz, '', 1e9)] || {};
    const fl = b.lv ? Number(b.lv) : Math.max(2, Math.min(5, floorsAt(Z, cx, cz, a) || 3)), fh = Z.fh || 3.2;
    b.r = b.g + fh + 0.8 + (fl - 1) * fh + 0.9; b.sunk = 1;
  }
  for (const b of data.buildings) {
    // The offline fit only covers generic footprints. Keep new surveys,
    // mapped levels and authored corrections ahead of it on tile reload.
    if (b.r === undefined && b.lv == null && ROOF_ESTIMATES[b.id] &&
        !HEIGHT_FIX[b.id] && !HEIGHT_FORCE[b.id] && !SPECS[b.id]) {
      b.h = ROOF_ESTIMATES[b.id];
      continue;
    }
    if (b.r !== undefined || b.lv || (b.t && b.t !== 'terrace') || b.k || b.hi || b.am || b.dh) continue;   // (a name alone keeps the baked height too, except in the towns: Villabate's named villino and old station carry the generic 18 to 21 m of an unmeasured named building)
    const pat = (b.h - 1) / 3.4;
    if (Math.abs(pat - Math.round(pat)) > 0.06 || pat < 2.9 || pat > 6.1) continue; // not the generic 3..6 floor estimate: keep
    const p = b.p; let cx = 0, cz = 0, a = 0, n = p.length / 2;
    for (let i = 0; i < p.length; i += 2) { cx += p[i]; cz += p[i + 1]; const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; }
    cx /= n; cz /= n; a = Math.abs(a) / 2;
    const zone = zoneFor ? zoneFor(cx, cz) : zoneAt(cx, cz, '', 1e9);
    const Z = ZONES[zone];
    if (!Z || !Z.fl || (b.n && !Z.town) || (b.t && !Z.rows)) continue;   // a row house (building=terrace) takes the district's storeys only where `rows` says its generic 11 to 21 m is not measured (Isola delle Femmine)
    if (a < 40 && !Z.flA) continue; // tiny buildings keep the baked height except where lidar says what they are (sheds and garages: 1 storey)
    const f = floorsAt(Z, cx, cz, a, Z.flA ? density(cx, cz) : 0), fh = Z.fh || 3.2;
    b.h = Math.round((fh + 0.8 + (f - 1) * fh + 0.9) * 10) / 10; b.dh = f; b.dz = zone; // ground floor taller, plus parapet; dz: the zone that chose it
  }
}

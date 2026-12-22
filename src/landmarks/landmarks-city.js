// City-wide landmark models for the streaming world (src/city/world.js, ?world=1). Owned by the city landmarks work.
// CITY_LANDMARKS = [{ name, x, z, radius, skipIds, build(ctx) -> THREE.Group, walls?, dropWalls? }]
//   x, z    anchor in local metres; world.js builds the model with the full-detail tile that contains it
//   skipIds generic building ids this model replaces (hidden from that tile's buildings only)
//   build   uses only THREE and groundY, which it imports from src/core/core.js itself; ctx is unused
//   walls / dropWalls  optional collision changes, see the report: walls are [x0,z0,x1,z1] segments to add, dropWalls are building ids whose footprint walls should not be registered
// A built model may set userData.solids = [[flat, holes, roofY], ...]: where it stands solid, handed to the lean renderer's occluder grid as the generic building it replaces was (src/city/world.js)
import { POLITEAMA, STADIO, UTVEGGIO, SANTUARIO } from './lmc-a.js';
import { STATIONS, STATION_RAILS } from './station-data.js';
import { surfaceStations } from './stations-surface.js';
import { undergroundStations } from './stations-underground.js';
import { railLandmarks } from './rail-strip.js';
import { CENTRALE_YARD } from './centrale.js';
import { GROUP_G } from './lmc-g.js';   // review-2 items 9, 13/14 and 15: Giardino Inglese, Villa Garibaldi, Stazione Centrale, Ponte dell'Ammiraglio, Piazza Mondello (src/landmarks/lmc-g.js)
import { PONTE_AMM } from './lmc-g.js';
import { ZISA, CINESE } from './lmc-f.js';   // review-2 items 6 and 7: the Zisa and the Palazzina Cinese rebuilt (src/landmarks/lmc-f.js)
import { MARINA } from './marina.js';
import { FLOATING_DOCK } from './lmc-port.js';   // board item n10
import { CUBA, EREMITI, NORMANNI, STAZIONE_MARITTIMA } from './lmc-e.js';   // board item c4: rebuilt on the streamed ground, with collision

import { POVERE, GIUSTIZIA, NISCEMI, CASTELNUOVO, TONNARA, CAPPUCCINI } from './lmc-d.js';
import { MAREDOLCE } from './lmc-maredolce.js';
import { VERDURA, VERDURA_TEATRO } from './lmc-verdura.js';   // the Teatro di Verdura: stage, pylons, stand, towers and cypresses, and its entrance on Viale del Fante (src/landmarks/lmc-verdura.js)
import { STABILIMENTO, MONDELLO_GATE, MONDELLO_BEACH, GYMNASIUM, VILLA_GIULIA_GATE, TEATRO_GARIBALDI, UCCIARDONE, FIERA_GATE, IGIEA, FLORIO, IDA } from './lmc-c.js';
import { MONDELLO_LANDMARKS } from './lmc-mondello.js';
import { GATES } from './lmc-gates.js';
import { ARCO_CUTO } from './lmc-cuto.js';   // the Arco di Cutò and the front of the Palazzo Filangeri di Cutò on Via Maqueda (src/landmarks/lmc-cuto.js)
import { TOWN_LANDMARKS } from './lmc-towns.js';   // the towns: Villabate's Chiesa Madre di Sant'Agata, church and bell tower of San Giuseppe and Palchetto della Musica, the Duomo di Monreale, the Chiese Madri of Belmonte Mezzagno and Capaci (src/landmarks/lmc-towns.js)
import { SAN_FRANCESCO } from './lmc-sanfrancesco.js';
import { SANT_AGOSTINO } from './lmc-santagostino.js';
import { SALVATORE } from './lmc-salvatore.js';
import { SANT_IGNAZIO } from './lmc-santignazio.js';
import { POSTE } from './lmc-poste.js';
import { GESU } from './lmc-gesu.js';
import { CATTEDRALE } from './lmc-cattedrale.js';
import { TEATINI } from './lmc-teatini.js';
import { SANTA_CITA } from './lmc-santacita.js';
import { MARTORANA } from './lmc-martorana.js';
import { CARMINE } from './lmc-carmine.js';
import { SANTA_TERESA } from './lmc-santateresa.js';
import { PIETA } from './lmc-pieta.js';
import { MAGIONE } from './lmc-magione.js';
import { BATCH_A } from './batches/lmc-batchA.js';
import { BATCH_B } from './batches/lmc-batchB.js';
import { BATCH_C } from './batches/lmc-batchC.js';
import { BATCH_D } from './batches/lmc-batchD.js';
import { BATCH_E } from './batches/lmc-batchE.js';
import { BATCH_F } from './batches/lmc-batchF.js';
import { BATCH_G } from './batches/lmc-batchG.js';
import { BATCH_H } from './batches/lmc-batchH.js';
import { BATCH_I } from './batches/lmc-batchI.js';
import { BATCH_J } from './batches/lmc-batchJ.js';
import { BATCH_K } from './batches/lmc-batchK.js';
import { BATCH_L } from './batches/lmc-batchL.js';
import { BATCH_M } from './batches/lmc-batchM.js';
import { BATCH_N } from './batches/lmc-batchN.js';
import { BATCH_O } from './batches/lmc-batchO.js';
import { BATCH_P } from './batches/lmc-batchP.js';
import { BATCH_Q } from './batches/lmc-batchQ.js';
import { BATCH_R } from './batches/lmc-batchR.js';
import { BATCH_S } from './batches/lmc-batchS.js';
import { BATCH_T } from './batches/lmc-batchT.js';
import { ACQUASANTA } from './lmc-acquasanta.js';
import { ORIONE } from './lmc-orione.js';
import { CHURCHSOUTH } from './lmc-churchsouth.js';
import { CHURCHNORTH } from './lmc-churchnorth.js';
import { CHURCHCENTRE } from './lmc-churchcentre.js';
import { STELAE } from './lmc-stelae.js';
import { CIVIC_EXTRA } from './lmc-civic-extra.js';
import { CHURCHES } from './lmc-churches.js';
import { ROUND2 } from './round2/lmc-r2.js';
import { PIAZZA } from './lmc-piazza.js';
import { PIAZZA2 } from './lmc-piazza2.js';
import { SAN_DOMENICO } from './lmc-sandomenico.js';   // the Chiesa di San Domenico: front, two bell towers, nave (src/landmarks/lmc-sandomenico.js)
import { EUFEMIA } from './lmc-eufemia.js';   // the sign of the Hotel Eufemia in Isola delle Femmine, the destination of the U cuinnutu fare (src/landmarks/lmc-eufemia.js)
import { SANTANNA_POLE } from './lmc-santanna.js';   // the lamp post of Piazza Sant'Anna and the trees kept out of the square (src/landmarks/lmc-santanna.js)
import { MONUMENTS } from './lmc-monuments.js';   // statues, columns, obelisks, the Capaci stelae and the Fontana d'Ercole (src/landmarks/lmc-monuments.js)
import { UNI } from './lmc-uni.js';   // the University campus (src/landmarks/lmc-uni.js)
import { ALBERO_FALCONE } from './lmc-falcone.js';
import { SCHOOL_LANDMARKS } from './lmc-schools.js';
import { CULTURE_LANDMARKS } from './lmc-culture.js';   // the puppet theatres, the Fontana del Garraffello, the mosque's board, the stations of the passante (src/landmarks/lmc-culture.js)
import { VENUE_LANDMARKS } from './lmc-venues.js';   // the Stadio delle Palme, the Palasport di Fondo Patti, the PalaOreto, the Ecomuseo in the ex Deposito Locomotive (src/landmarks/lmc-venues.js)
import { AMELIO } from './lmc-amelio.js';   // the olive of Via D'Amelio (src/landmarks/lmc-amelio.js), a quiet memorial like the Albero Falcone
import { PIAZZE } from './lmc-three-squares.js';
import { BUST_LANDMARKS } from './lmc-busts.js';   // marble busts: the Risorgimento heroes of the Villa Garibaldi, Cairoli in the Giardino Inglese (src/landmarks/lmc-busts.js)
import { PIAZZE_LANDMARKS } from './lmc-piazze.js';   // piazzali of the outskirts OSM maps only as a junction: Piazzale Castronovo in Borgo Nuovo (src/landmarks/lmc-piazze.js)
import { BELLEVUE } from './lmc-bellevue.js';   // the hotel on the cliff above the Baia del Corallo, Sferracavallo, without name or sign (src/landmarks/lmc-bellevue.js)
import { CALA_QUAY } from './lmc-cala.js';   // La Cala's quay without the map's parapet
import { FORO_SEAFRONT } from './lmc-foro-seafront.js';   // the boulder bank, the painted walk and the tiled seats of the Foro Italico (src/landmarks/lmc-foro-seafront.js)
import { CORALLO_SHORE } from './lmc-corallo.js';   // the limestone shore, rocks and headland scrub round the Baia del Corallo and Punta di Barcarello (src/landmarks/lmc-corallo.js)
import { OLDTOWN_LANDMARKS } from './lmc-oldtown.js';   // Palazzo Galletti (src/landmarks/lmc-oldtown.js)
import { OUT_SUD2 } from './lmc-out-sud2.js';   // Oreto valley structures (src/landmarks/lmc-out-sud2.js)
import { OUT_SUD } from './lmc-out-sud.js';   // outskirts, lane sud (src/landmarks/lmc-out-sud.js)
import { OUT_NORD } from './lmc-out-nord.js';
import { OUT_NORD_COAST } from './lmc-out-nord-coast.js';
import { OUT_PINS_NORD } from './lmc-out-pins-nord.js';
import { MALL_LANDMARKS } from './lmc-malls.js';   // the shopping centres: Conca d'Oro, Forum Palermo, La Torre (src/landmarks/lmc-malls.js)
import { OUT_OVEST } from './lmc-out-ovest.js';
import { OUT_CASTELLANA } from './lmc-out-castellana.js';
import { OUT_ROCK } from './lmc-out-pins-rock.js';
import { OUT_ISOLA } from './lmc-out-isola.js';
import { ERASMO_SHORE } from './lmc-erasmo.js';
import { OUT_BANKS } from './lmc-out-banks.js';
import { OUT_PINS_CENTRO } from './lmc-out-pins-centro.js';   // start-pin polish (src/landmarks/lmc-out-pins-centro.js)
import { OUT_PINS_SUD } from './lmc-out-pins-sud.js';   // start-pin fixes, lane sud (src/landmarks/lmc-out-pins-sud.js)
import { OUT_CHIESE } from './lmc-out-chiese.js';   // parish churches of the borgate (src/landmarks/lmc-out-chiese.js)
import { OUT_FUEL } from './lmc-out-fuel.js';   // petrol stations: collision, skipped buildings, cleared fences (src/landmarks/lmc-out-fuel.js)
import { COAST_STREETS } from './lmc-coast-streets.js';
import { OUT_EST } from './lmc-out-est.js';   // the fuel depot at Roccella and the water tower of Brancaccio (src/landmarks/lmc-out-est.js)
import { OUT_CENTRO_NORD } from './lmc-out-centro-nord.js';
import { OUT_MALLS } from './lmc-out-malls.js';   // big-box retail (src/landmarks/lmc-out-malls.js)
import { OUT_SPORT } from './lmc-out-sport.js';   // the mapped pitches of the comune
import { OUT_MONDELLO_HARBOUR } from './lmc-out-mondello-harbour.js';   // Mondello harbour pontoons, boats and mole rubble (src/landmarks/lmc-out-mondello-harbour.js)
import { OUT_VM } from './lmc-out-vm.js';   // Tonnara Bordonaro at Vergine Maria (src/landmarks/lmc-out-vm.js)
import { VB_LANDMARKS } from './lmc-villa-boccadifalco.js';   // the Ospedale Villa Sofia and the Boccadifalco airfield (src/landmarks/lmc-villa-boccadifalco.js)

import { MURALS } from './lmc-murals.js';
import { VITTORIE } from './vittorie.js';
export const CITY_LANDMARKS = [
  VITTORIE,
  ...MURALS,
  POLITEAMA, STADIO, UTVEGGIO, SANTUARIO, ZISA, CUBA, EREMITI, PONTE_AMM, NORMANNI,
  STABILIMENTO, MONDELLO_GATE, MONDELLO_BEACH, CINESE, GYMNASIUM, VILLA_GIULIA_GATE, TEATRO_GARIBALDI, UCCIARDONE, FIERA_GATE, IGIEA, FLORIO, IDA, STAZIONE_MARITTIMA,
  POVERE, GIUSTIZIA, NISCEMI, CASTELNUOVO, VERDURA, VERDURA_TEATRO, MAREDOLCE, TONNARA, CAPPUCCINI,
  MARINA, FLOATING_DOCK,
  ...GROUP_G, ...CENTRALE_YARD,
  ...railLandmarks(STATION_RAILS,{name:'Passante e costa',masts:true,mastMin:160}),
  ...surfaceStations(STATIONS), ...undergroundStations(STATIONS),
  ...MONDELLO_LANDMARKS,
  ...GATES,
  ARCO_CUTO,
  EUFEMIA,
  ...CHURCHSOUTH, ...CHURCHNORTH, ...CHURCHCENTRE,
  ...STELAE, ...ORIONE, ...ACQUASANTA, ...CIVIC_EXTRA,
  ...CHURCHES,
  ...ROUND2,
  ...BATCH_M, ...BATCH_N, ...BATCH_O, ...BATCH_P, ...BATCH_Q, ...BATCH_R, ...BATCH_S, ...BATCH_T,
  ...BATCH_I, ...BATCH_J, ...BATCH_K, ...BATCH_L, 
  ...BATCH_E, ...BATCH_F, ...BATCH_G, ...BATCH_H, 
  ...BATCH_A, ...BATCH_B, ...BATCH_C, ...BATCH_D, 
  CATTEDRALE, GESU, TEATINI, SANTA_CITA, MARTORANA, CARMINE, SANTA_TERESA, PIETA, MAGIONE, 
  ...PIAZZA, ...PIAZZA2,
  SANTANNA_POLE,
  SAN_DOMENICO, SAN_FRANCESCO, SANT_AGOSTINO, SALVATORE, SANT_IGNAZIO, POSTE,
  ...TOWN_LANDMARKS,
  ...MONUMENTS,
  ...UNI,
  ALBERO_FALCONE,
  ...CULTURE_LANDMARKS,
  ...VENUE_LANDMARKS,
  ...MALL_LANDMARKS,
  ...OUT_SUD,
  ...OUT_SUD2,
  ...OUT_NORD,
  ...OUT_NORD_COAST,
  ...OUT_PINS_NORD,
  ...VB_LANDMARKS,
  ...OUT_OVEST,
  ...OUT_CENTRO_NORD,
  ...OUT_SPORT,
  ...OLDTOWN_LANDMARKS,
  ...PIAZZE_LANDMARKS,
  ...PIAZZE, ...BUST_LANDMARKS,
  AMELIO,
  BELLEVUE,
  ...CORALLO_SHORE,
  ...FORO_SEAFRONT,
  ...CALA_QUAY,
  ...OUT_EST,
  ...COAST_STREETS,
  ...OUT_CHIESE,
  ...OUT_FUEL,
  ...OUT_PINS_SUD,
  ...OUT_PINS_CENTRO,
  ...OUT_ROCK,
  ...OUT_ISOLA,
  ...ERASMO_SHORE,
  ...OUT_BANKS,
  ...OUT_CASTELLANA,
  ...OUT_MALLS,
  ...OUT_VM,
  ...OUT_MONDELLO_HARBOUR,
];
// the schools go last: a school whose street front is a building another landmark replaces keeps its railing and gate but hangs no board or flags on that front
{ const taken = new Set(CITY_LANDMARKS.flatMap(l => l.skipIds || [])); for (const l of SCHOOL_LANDMARKS) { if (l.school && taken.has(l.school.wb)) l.school.wall = null; CITY_LANDMARKS.push(l); } }

import { afterWeld } from './lmc-kit.js';
import { hasMonumentReview, reviewMonument } from './monument-review.js';

// The survey identifies free-standing monuments by their rounded anchor.
// Two half-metre anchors round differently in the GIS export.
function surveyId(site) {
  if (site.skipIds?.length) return site.skipIds[0];
  const id = 's' + Math.round(site.x) + '_' + Math.round(site.z);
  if (id === 's-89_-1009') return 's-89_-1010';
  if (id === 's-593_483') return 's-594_483';
  return id;
}

for (const site of CITY_LANDMARKS) {
  const id = surveyId(site);
  if (!hasMonumentReview(id)) continue;
  const finish = group => {
    afterWeld(() => reviewMonument(id, group));
    return group;
  };
  const { build, buildSteps } = site;
  if (build) site.build = function (ctx) { return finish(build.call(this, ctx)); };
  if (buildSteps) site.buildSteps = function* (ctx) { return finish(yield* buildSteps.call(this, ctx)); };
}

import { reviewChurches } from './church-review.js';
reviewChurches(CITY_LANDMARKS);

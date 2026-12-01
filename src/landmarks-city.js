// City-wide landmark models for the streaming world (src/world.js, ?world=1). Owned by the city landmarks work.
// CITY_LANDMARKS = [{ name, x, z, radius, skipIds, build(ctx) -> THREE.Group, walls?, dropWalls? }]
//   x, z    anchor in local metres; world.js builds the model with the full-detail tile that contains it
//   skipIds generic building ids this model replaces (hidden from that tile's buildings only)
//   build   uses only THREE and groundY, which it imports from src/core.js itself; ctx is unused
//   walls / dropWalls  optional collision changes, see the report: walls are [x0,z0,x1,z1] segments to add, dropWalls are building ids whose footprint walls should not be registered
// A built model may set userData.solids = [[flat, holes, roofY], ...]: where it stands solid, handed to the lean renderer's occluder grid as the generic building it replaces was (src/world.js)
import { POLITEAMA, STADIO, UTVEGGIO, SANTUARIO } from './lmc-a.js';
import { GROUP_G } from './lmc-g.js';   // review-2 items 9, 13/14 and 15: Giardino Inglese, Villa Garibaldi, Stazione Centrale, Ponte dell'Ammiraglio, Piazza Mondello (src/lmc-g.js)
import { PONTE_AMM } from './lmc-g.js';
import { ZISA, CINESE } from './lmc-f.js';   // review-2 items 6 and 7: the Zisa and the Palazzina Cinese rebuilt (src/lmc-f.js)
import { landmarkPackage } from './landmarks/package-builder.js';
import { CUBA, EREMITI, NORMANNI, STAZIONE_MARITTIMA } from './lmc-e.js';   // board item c4: rebuilt on the streamed ground, with collision

import { POVERE, GIUSTIZIA, NISCEMI, CASTELNUOVO, VERDURA, MAREDOLCE, TONNARA, CAPPUCCINI } from './lmc-d.js';
import { STABILIMENTO, MONDELLO_GATE, MONDELLO_BEACH, GYMNASIUM, VILLA_GIULIA_GATE, TEATRO_GARIBALDI, UCCIARDONE, FIERA_GATE, IGIEA, FLORIO, IDA } from './lmc-c.js';
import { ARCO_CUTO } from './lmc-cuto.js';   // the Arco di Cutò and the front of the Palazzo Filangeri di Cutò on Via Maqueda (src/lmc-cuto.js)
import { TOWN_LANDMARKS } from './lmc-towns.js';   // the towns: Villabate's Chiesa Madre di Sant'Agata, church and bell tower of San Giuseppe and Palchetto della Musica, the Duomo di Monreale, the Chiese Madri of Belmonte Mezzagno and Capaci (src/lmc-towns.js)
import { SAN_FRANCESCO } from './lmc-sanfrancesco.js';
import { SANT_AGOSTINO } from './lmc-santagostino.js';
import { SALVATORE } from './lmc-salvatore.js';
import { SANT_IGNAZIO } from './lmc-santignazio.js';
import { POSTE } from './lmc-poste.js';
import { GESU } from './lmc-gesu.js';
import { TEATINI } from './lmc-teatini.js';
import { SANTA_CITA } from './lmc-santacita.js';
import { MARTORANA } from './lmc-martorana.js';
import { CARMINE } from './lmc-carmine.js';
import { SANTA_TERESA } from './lmc-santateresa.js';
import { PIETA } from './lmc-pieta.js';
import { MAGIONE } from './lmc-magione.js';
import { BATCH_E } from './lmc-batchE.js';
import { BATCH_F } from './lmc-batchF.js';
import { BATCH_G } from './lmc-batchG.js';
import { BATCH_H } from './lmc-batchH.js';
import { BATCH_I } from './lmc-batchI.js';
import { BATCH_J } from './lmc-batchJ.js';
import { BATCH_K } from './lmc-batchK.js';
import { BATCH_L } from './lmc-batchL.js';
import { BATCH_M } from './lmc-batchM.js';
import { BATCH_N } from './lmc-batchN.js';
import { BATCH_O } from './lmc-batchO.js';
import { BATCH_P } from './lmc-batchP.js';
import { BATCH_Q } from './lmc-batchQ.js';
import { BATCH_R } from './lmc-batchR.js';
import { BATCH_S } from './lmc-batchS.js';
import { BATCH_T } from './lmc-batchT.js';
import { CHURCHES } from './lmc-churches.js';
import { ROUND2 } from './lmc-r2.js';
import { PIAZZA } from './lmc-piazza.js';
import { PIAZZA2 } from './lmc-piazza2.js';
import { SAN_DOMENICO } from './lmc-sandomenico.js';   // the Chiesa di San Domenico: front, two bell towers, nave (src/lmc-sandomenico.js)
import { MONUMENTS } from './lmc-monuments.js';   // statues, columns, obelisks, the Capaci stelae and the Fontana d'Ercole (src/lmc-monuments.js)

export const CITY_LANDMARKS = [
  POLITEAMA, STADIO, UTVEGGIO, SANTUARIO, ZISA, CUBA, EREMITI, PONTE_AMM, NORMANNI,
  STABILIMENTO, MONDELLO_GATE, MONDELLO_BEACH, CINESE, GYMNASIUM, VILLA_GIULIA_GATE, TEATRO_GARIBALDI, UCCIARDONE, FIERA_GATE, IGIEA, FLORIO, IDA, STAZIONE_MARITTIMA,
  POVERE, GIUSTIZIA, NISCEMI, CASTELNUOVO, VERDURA, MAREDOLCE, TONNARA, CAPPUCCINI,
  landmarkPackage('landmark-floating-dock'),
  ...GROUP_G,
  landmarkPackage('landmark-mondello-shore'),
  ...['cabins-centre', 'cabins-valdesi-1', 'cabins-valdesi-2', 'lamps-north', 'lamps-middle', 'lamps-south']
    .map(variant => landmarkPackage('landmark-mondello-shore', { variant })),
  landmarkPackage('landmark-mondello-harbour'),
  landmarkPackage('landmark-mondello-harbour-front'),
  landmarkPackage('landmark-hotel-la-torre'),
  landmarkPackage('landmark-mondello-palazzo'),
  landmarkPackage('landmark-porta-nuova', { passage: true }),
  landmarkPackage('landmark-porta-dei-greci'),
  landmarkPackage('landmark-porta-sant-agata'),
  landmarkPackage('landmark-porta-carini'),
  landmarkPackage('landmark-porta-carini', { variant: 'east' }),
  ARCO_CUTO,
  landmarkPackage('landmark-hotel-eufemia-sign'),
  ...CHURCHES,
  ...ROUND2,
  ...BATCH_M, ...BATCH_N, ...BATCH_O, ...BATCH_P, ...BATCH_Q, ...BATCH_R, ...BATCH_S, ...BATCH_T,
  ...BATCH_I, ...BATCH_J, ...BATCH_K, ...BATCH_L, 
  ...BATCH_E, ...BATCH_F, ...BATCH_G, ...BATCH_H, 
  landmarkPackage('landmark-church-santa-ninfa'),
  landmarkPackage('landmark-church-san-matteo'),
  landmarkPackage('landmark-church-sant-anna'),
  landmarkPackage('landmark-church-la-gancia'),
  landmarkPackage('landmark-church-san-giorgio-genovesi'),
  landmarkPackage('landmark-church-santa-maria-nova'),
  landmarkPackage('landmark-church-sant-eulalia-catalani'),
  landmarkPackage('landmark-church-san-sebastiano'),
  landmarkPackage('landmark-church-san-nicolo-tolentino'),
  landmarkPackage('landmark-church-san-mattia-crociferi'),
  landmarkPackage('landmark-church-sant-antonio-abate'),
  landmarkPackage('landmark-church-santa-maria-valverde'),
  landmarkPackage('landmark-church-sant-orsola'),
  landmarkPackage('landmark-church-madonna-del-lume'),
  landmarkPackage('landmark-church-sant-antonio-padova'),
  landmarkPackage('landmark-church-santa-maria-grotta-cassaro'),
  GESU, TEATINI, SANTA_CITA, MARTORANA, CARMINE, SANTA_TERESA, PIETA, MAGIONE, 
  ...PIAZZA, ...PIAZZA2,
  SAN_DOMENICO, SAN_FRANCESCO, SANT_AGOSTINO, SALVATORE, SANT_IGNAZIO, POSTE,
  ...TOWN_LANDMARKS,
  ...MONUMENTS,
];

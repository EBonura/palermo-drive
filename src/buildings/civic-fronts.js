import { MURAL_SITES } from '../landmarks/mural-sites.js';
// Secondary landmarks. Retain the mapped outline, courtyards and roof, and
// infer bay rhythms and storey proportions from the available height.
// Photo studies below describe visible faces only. Unmarked entries are inferred.
const villa = (floors, col, bay, win='ped', balc='nobile') => ({
  style:'n19', floors, col, bay, win, balc, ground:'rustic', corn:.42, rail:'rail_a'
});
const palace = (floors, col, bay, ground='arcade', balc='alt') => ({
  style:'bar', floors, col, bay, ground, balc, win:'arch', corn:.6, rail:'rail_b'
});
export const CIVIC_FRONTS = {
  // Nautico Gioeni-Trabia. The short west wall faces the approach along La Cala.
  w1037767464: {style:'pw',floors:5,ground:'blind',balc:'none',bay:3.8,corn:.08,col:'#dfc7aa',walls:{1:{mural:true}}},
  // Villa Pottino, via Notarbartolo. Mapillary 311317317073511 and
  // https://www.pinterest.com/pin/347903139948838106/
  w244850278: {...villa(3,'#e4c0a1',4.4,'ped','none'), corn:.76,
    walls:{2:{bays:5,portal:{bay:2},bal:[{f:[2,2],k:[1,4],run:true,dp:.88}]}}},
  w143741768: {...villa(4,'#e0d7c4',4.7,'ped','none'),stone:true,ground:'arcade'}, // Credito Italiano
  w245494195: palace(4,'#d9c7ac',4.4,'rustic'), // Landolina
  'r3706610.0': villa(6,'#e5d9c1',3.9,'ped','every'), // Florio
  // Villa Spina. https://villaspinapalermo.it/la-villa/
  w285443944: {...villa(2,'#efcf9d',4.4,'ped','none'),
    walls:{7:{bays:5,portal:{bay:2},bal:[{f:[1,1],k:[0,1]},{f:[1,1],k:[4,5]}]}}},
  w278477773: {...villa(2,'#debe93',4.2,'rect','none'), corn:.85,ground:'blind'}, // Gravina
  w82216878: villa(2,'#e8d4ab',3.8), // Arcuri
  w278475128: {style:'pw',floors:3,ground:'arcade',balc:'none',bay:4.5,col:'#dcc5aa'}, // Teatro Orione
  w81431245: {...villa(2,'#d0ba95',4.5,'rect','none'),ground:'blind',corn:.63}, // Montereale
  w81431411: {...villa(1,'#b49d82',5.4,'rect','none'),stone:true,corn:.2}, // Villa Flora, side only, Mapillary 733673040635657
  w143735555: {style:'pw',floors:4,ground:'blind',balc:'none',bay:6.8,corn:.06,col:'#ad8270',grime:.06}, // courthouse annex
  w240806193: villa(2,'#dfc9af',4.4,'rect','none'), // Palazzo Q-tò, Monreale, entrance only
  w279883645: {...palace(5,'#dfcdb7',3.8,'shops','none'), // Arcuri, Mapillary 525899368678465
    walls:{16:{bays:4,bal:[{f:[1,2],run:true}]},17:{bays:4,bal:[{f:[1,2],run:true}]}}},
  // Villa De Cordova. https://www.locationmatrimonio.it/villa_de_cordova.html
  w191810310: {...villa(2,'#e7b789',5.4,'ped','none'),corn:.65,
    walls:{5:{bays:5,portal:{bay:2},bal:[{f:[1,1],k:[2,3],dp:.82}]}}},
  // Palazzo De Gregorio. https://feverup.com/en/palermo/venue/palazzo-de-gregorio-cortile
  w278479306: {...palace(3,'#e0ad73',3.8,'arcade','none'),g0:5.6,nobH:6.7,
    walls:{0:{bays:3,bal:[{f:[1,2],run:true}]},4:{bays:3,bal:[{f:[1,1],run:true}]}}},
  w191810313: villa(2,'#dec096',4.1), // Ferreri
  w278477251: villa(3,'#e1cfad',3.7,'rect','alt'), // San Giuseppe
  w280091321: {...villa(1,'#c79569',3.7,'rect','none'),corn:.63}, // Villa Claudia, ANSA 4 April 2021
  w191810306: villa(2,'#e2ceb8',4.5), // Mattaliano
  w335336846: villa(4,'#eddfbd',3.8,'rect','alt'), // Martorana
  w81110230: {...villa(2,'#d9ac78',5.6,'rect','none'),walls:{2:{bays:3,portal:{bay:1}}}}, // Villa Naselli, Ambleri, road frontage
  w1359007929: villa(2,'#e9d7b1',4.2,'arch'), // Amarù
  w24818426: villa(4,'#daba93',4.1,'ped','none'), // Mineralogia
  w279884213: {...palace(6,'#c7bfb2',3.9,'shops','every'),stone:true,g0:5.6}, // Napolitano, ground only, Mapillary 1053009362133911
  w279328543: villa(3,'#daba9b',3.7,'rect','none'), // Luparello
};

// Keep the original edge indices for the painted walls. Ciccio sits under
// existing balconies. The Collegio at Magione already has a bespoke shell.
for (const {building,edge,lastEdge,id} of MURAL_SITES) {
  if (id === 'sergio') continue;
  const spec = CIVIC_FRONTS[building] ??= {};
  const walls = spec.walls ??= {};
  for (let i=edge; i<=lastEdge; i++)
    walls[i] = id === 'ciccio' ? {ground:'plaster'} : {mural:true};
}

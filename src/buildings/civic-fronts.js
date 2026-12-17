// Secondary landmarks. Retain the mapped outline, courtyards and roof, and
// infer bay rhythms and storey proportions from the available height.
// Unlike assets/facades/specs.js these are interpretations, not surveys.
const villa = (floors, col, bay, win='ped', balc='nobile') => ({
  style:'n19', floors, col, bay, win, balc, ground:'rustic', corn:.42, rail:'rail_a'
});
const palace = (floors, col, bay, ground='arcade', balc='alt') => ({
  style:'bar', floors, col, bay, ground, balc, win:'arch', corn:.6, rail:'rail_b'
});
export const CIVIC_FRONTS = {
  w244850278: villa(3,'#ead8b9',4.1,'arch','alt'), // Villa Pottino
  w143741768: {...villa(4,'#e0d7c4',4.7,'ped','none'),stone:true,ground:'arcade'}, // Credito Italiano
  w245494195: palace(4,'#d9c7ac',4.4,'rustic'), // Landolina
  'r3706610.0': villa(6,'#e5d9c1',3.9,'ped','every'), // Florio
  w285443944: villa(2,'#edd7b4',3.6,'arch'), // Spina
  w278477773: villa(2,'#e6c491',4.2,'rect'), // Gravina
  w82216878: villa(2,'#e8d4ab',3.8), // Arcuri
  w278475128: {style:'pw',floors:3,ground:'arcade',balc:'none',bay:4.5,col:'#dcc5aa'}, // Teatro Orione
  w81431245: villa(2,'#d4ae80',3.6,'rect','none'), // Montereale
  w81431411: villa(1,'#eadbb9',3.8,'arch','none'), // Flora
  w143735555: {style:'pw',floors:4,ground:'blind',balc:'none',bay:3.4,col:'#c9c6bf'}, // courthouse annex
  w240806193: palace(2,'#bdab93',4.4,'rustic','nobile'), // Cutò, Monreale
  w279883645: palace(5,'#d9b78c',3.8), // Palazzo Arcuri
  w191810310: villa(2,'#ead2a9',3.9,'rect'), // De Cordova
  w278479306: palace(3,'#debc8a',4.4,'rustic','nobile'), // De Gregorio
  w191810313: villa(2,'#dec096',4.1), // Ferreri
  w278477251: villa(3,'#e1cfad',3.7,'rect','alt'), // San Giuseppe
  w280091321: villa(2,'#dfc894',3.8,'arch'), // Claudia
  w191810306: villa(2,'#e2ceb8',4.5), // Mattaliano
  w335336846: villa(4,'#eddfbd',3.8,'rect','alt'), // Martorana
  w81110230: palace(2,'#d2b388',4.2,'rustic','none'), // Naselli Agliata
  w1359007929: villa(2,'#e9d7b1',4.2,'arch'), // Amarù
  w24818426: villa(4,'#daba93',4.1,'ped','none'), // Mineralogia
  w279884213: palace(6,'#dbcaaf',3.9,'shops','every'), // Napolitano
  w279328543: villa(3,'#daba9b',3.7,'rect','none'), // Luparello
};

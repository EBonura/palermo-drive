// Estimated entrances from baked OSM footprints. Prefer an exposed edge facing
// a road across open ground, penalising very short segments and long side walls.
// Store midpoints rather than winding-sensitive indices. The architecture of
// these secondary sites is inferred. Surveyed models take priority via skipIds.
export const PARISH_FRONTS = {
  'c307498.509': [-6686.85,4539.45], // Cappella
  'c310467.1578': [-6222.25,3444.05], // Cappella
  'c359155.2631': [1814.75,7380.6], // Cappella
  'w1130606246': [181.05,576.5], // Chiesa di S. Giuseppe al Collegio di Maria del Carmine
  'w1181281532': [-6013.55,3496.5], // Collegiata Santissimo Crocefisso
  'w1250013189': [-3310.6,-5171.85], // Cappella
  'w1250014453': [-2956.7,-5138.2], // Cappella
  'w1250762290': [211.05,-277.7], // Santissimo Sepolcro
  'w1250795908': [-346.35,431.2], // Chiesa di San Giovanni Decollato
  'w1251258115': [547.5,-5496.25], // Chiesa Maria Santissima Regina degli Apostoli
  'w1320068802': [631.4,-5162.1], // Chiesa Santa Maria dei Rotoli
  'w1351899659': [-3602.95,6049.1], // Maria SS. del Rosario-Villaciambra
  'w1468057759': [-338.85,-241.1], // Cappella
  'w1499598830': [-2676.5,-3648.5], // Chiesa di Sant'Eugenio Papa
  'w153227678': [-5989.25,3552.35], // Sacro Cuore
  'w153227680': [-5849.85,3369.5], // Chiesa di San Gaetano
  'w153253759': [-6025.1,3581.8], // chiesa del Monte
  'w153253764': [-6229.5,3780.7], // Collegio di Maria
  'w153253770': [-5922.25,3454.8], // Monastero di Santa Caterina
  'w153253775': [-6189.6,3753.0], // Santissima Trinità
  'w153253911': [-6219.8,3831.0], // Chiesa dell'Odigitria
  'w153255391': [-6437.9,3906.95], // Chiesa di San Castrense
  'w153256480': [-6230.85,3436.35], // Madonna delle Croci
  'w153259388': [-6138.5,3751.65], // Santissima Maria degli Agonizzanti
  'w153596636': [-646.1,631.75], // Cappella
  'w162148027': [-6339.7,3607.35], // Madonna dell'Orto
  'w162148031': [-6195.5,3596.1], // San Vito
  'w162150956': [-6581.05,3853.3], // Madonna delle Grazie
  'w170024807': [-10215.95,-8432.35], // Cappella
  'w178783081': [-9502.75,2186.5], // Istituto Boccone del Povero
  'w222678290': [-5914.1,3446.55], // Chiesa di Santa Chiara
  'w223122620': [539.9,-114.15], // Oratori di Porto e Riporto
  'w223971362': [-2352.85,-3923.0], // Sacra Famiglia
  'w225922774': [-4042.35,3038.55], // San Gioacchino
  'w233500614': [444.35,-101.35], // Oratorio dell'Immacolatella
  'w272386923': [-959.55,-2439.35], // Cappella
  'w278475955': [-359.4,-2962.7], // Cappella
  'w278479386': [183.25,-2393.15], // Nostra Signora della Consolazione
  'w278479530': [-1197.55,-2774.1], // Cappella
  'w279168595': [-2287.6,-2584.35], // Cappella
  'w279169544': [-2305.65,-2596.45], // Cappella
  'w279170477': [-2288.55,-2573.15], // Cappella
  'w279174211': [-1725.5,-1684.55], // Chiesa di San Francesco di Sales
  'w279323827': [-2997.75,-235.0], // San Gabriele Arcangelo
  'w279881844': [-459.7,-38.25], // Chiesa di San Giovanni alla Guilla
  'w279882992': [74.7,220.35], // Cappella
  'w279884477': [-531.6,-93.9], // Cappella
  'w279884798': [-62.5,-504.4], // Cappella
  'w279886896': [381.6,74.4], // Cappella
  'w279886930': [-349.45,536.05], // Santissima Annunzita delle Balate
  'w280092982': [-3514.75,-2972.5], // Cappella
  'w280105226': [-3442.4,-5273.2], // Cappella
  'w282569717': [-6242.55,3848.5], // Chiesa dell'ospedale di Santa Caterina
  'w285397765': [612.15,4162.3], // Cappella
  'w285437008': [-5977.05,-7470.45], // Chiesa Cristiana Evangelica "Gesù Cristo È Il Signore"
  'w338063070': [-3159.0,621.5], // chiesa di Maria Santissima del Perpetuo Soccorso
  'w34350144': [38.9,1317.45], // Cappella
  'w356789645': [-3657.1,2083.5], // San Basilio
  'w365921762': [-1378.1,3338.8], // Cappella
  'w373577954': [-6267.75,3766.4], // Immacolata Concezione in San Francesco
  'w48009587': [6544.45,3938.3], // Chiesa del Sacro Cuore
  'w48009588': [6358.9,3360.15], // Chiesa San Agatone Papa
  'w546956793': [-4766.75,2439.7], // Santa Maria la Reale
  'w552988378': [-2140.25,-4256.8], // Chiesa di villa sofia
  'w565444628': [-607.45,-288.0], // Parrocchia Santa Ippolito
  'w669664808': [-6690.85,4511.65], // Cappella
  'w675622030': [-6364.75,3787.5], // Cappella
  'w680110969': [-1758.7,895.85], // Parrochia Cuore Eucaristico di Gesù
  'w719343108': [-3181.5,-4413.75], // Chiesa Parrocchiale di Maria SS. Madre della Chiesa
  'w747164873': [-9638.75,2150.15], // Cappella
  'w80610891': [5992.15,2187.4], // Santissimo Crocifisso
  'w80922069': [3787.45,4306.35], // Santissimo Crocifisso
  'w80924193': [3348.0,2111.35], // San Sergio
  'w81370306': [-2247.7,1173.25], // Cappella
  'w81943254': [-3544.45,1586.45], // Parrocchia Santissimo Crocifisso a Pietratagliata
  'w81943373': [-2786.9,1197.75], // Cappella
  'w86870867': [-637.5,282.25], // San Giacomo dei Militari
  'w86873789': [-642.35,612.35], // Chiesa della Pinta
  'w87015602': [-4375.95,-8903.55], // Santa Maria degli Angeli
  'w87015606': [-2662.2,-8793.25], // Maria Santissima Assunta
  'w97225073': [-2074.95,-3058.7], // Maria Santissima Madre della Misericordia
  'w97225598': [-1724.8,-2924.1], // Maria Santissima Regina Pacis
};

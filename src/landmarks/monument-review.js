// Local finish from docs/faithfulness/photo-register.json. The keys are
// existing material bins. RGB gain in linear light, percent. Keep the
// photographs out of the game bundle, preserve each model's painted texture.
const finishes = {
  'w30877778': [118, 104, 88, 'pgtCol', 'pgtRelief', 'pgtFrieze', 'pgtStone'], // Politeama Garibaldi
  'r1694543.0': [83, 101, 102, 'stSeats', 'stRing', 'stConc'], // Stadio Renzo Barbera
  'w25170742': [117, 108, 95, 'utvWall', 'utvFront'], // Castello Utveggio
  'w186187084': [116, 97, 78, 'zfAshlar', 'zfLow', 'zfUp', 'zfSide'], // La Zisa
  'w81373199': [106, 103, 98, 'cbStone', 'cbBayL', 'cbBayS'], // La Cuba
  's1209_1182': [117, 94, 72, 'g_rubble', 'g_stone'], // Ponte dell'Ammiraglio
  'r395010.0': [114, 92, 78, 'noStone', 'noWall', 'noSpan'], // Palazzo dei Normanni
  'w54033452': [107, 98, 75, 'mnStripe', 'mnBlock', 'mnYellow', 'mnTowF', 'mnFront'], // Antico Stabilimento Balneare di Mondello
  'w42988710': [125, 86, 82, 'cfWall', 'cfPillar', 'cfTower'], // Palazzina Cinese
  's1192_139': [114, 105, 86, 'vgStone'], // Villa Giulia gate
  'w279881777': [116, 117, 113, 'plaster', 'tgFront'], // Teatro Garibaldi
  's-300_-1900': [94, 82, 71, 'uccTufa'], // Ucciardone walls
  'w83825693': [114, 91, 69, 'igWall', 'tufa'], // Villa Igiea
  'w191252065': [115, 102, 79, 'vfSide', 'vfFront'], // Villino Florio
  'w229192665': [115, 108, 93, 'idFront', 'flat'], // Villino Ida
  'w44332709': [119, 108, 103, 'smWing', 'smStone'], // Stazione Marittima
  'r1225257.0': [112, 98, 83, 'apWall', 'tufa'], // Albergo delle Povere
  'r1241799.0': [106, 109, 115, 'pgStone', 'pgWall'], // Palazzo di Giustizia
  'r3398039.0': [117, 112, 102, 'nsWall', 'tufa'], // Villa Niscemi
  'w243098986': [117, 110, 96, 'cnuWall', 'flat'], // Villa Castelnuovo
  'w243098992': [109, 109, 105, 'tvPavF', 'stone'], // Teatro di Verdura (entrance pavilion)
  's-2412_-4968': [73, 92, 134, 'tvSeats', 'tvBoards'], // Teatro di Verdura
  'w44835616': [114, 89, 77, 'mdWall', 'stone'], // Castello di Maredolce
  'r10316797.0': [114, 107, 91, 'cpWall', 'stone'], // Convento dei Cappuccini
  's672_-200': [111, 103, 91, 'g_bark'], // Villa Garibaldi (giant ficus)
  'r1223249.0': [114, 107, 98, 'stzWing', 'stzStone', 'stzTufa'], // Stazione Centrale
  'w73395733': [120, 96, 65, 'mqWall', 'mqFacade'], // Palazzo on Piazza Mondello
  'w49683271': [99, 95, 89, 'grFront', 'grVault', 'stone'], // Porta dei Greci
  's40_674': [112, 97, 85, 'saWall', 'saVault'], // Porta Sant'Agata
  'w566758785': [118, 98, 77, 'caWall', 'stone'], // Porta Carini, west pylon
  'w279884676': [118, 98, 77, 'caWall', 'stone'], // Porta Carini, east pylon
  's1117_-79': [116, 115, 110, 'mnStone'], // Monumento a Vincenzo Florio
  's-89_-1010': [109, 108, 101, 'mnStone'], // Monumento a Ignazio Florio
  's-777_-1602': [119, 117, 112, 'mnStone'], // Monumento a Francesco Crispi
  's305_-772': [120, 85, 72, 'mnStone'], // Monumento ai caduti nella lotta contro la mafia
  's296_-735': [114, 114, 109, 'mnStone'], // Obelisco alle Tredici Vittime
  's-104_82': [112, 109, 103, 'mnStone'], // Monumento a Carlo V
  's-594_483': [117, 118, 117, 'mnStone'], // Teatro Marmoreo di Filippo V
  's543_-248': [112, 108, 97, 'mnStone'], // Fontana del Garraffo
  's834_-396': [120, 112, 106, 'mnStone'], // Fontana del Cavallo Marino
  's-1330_708': [102, 104, 109, 'mnStone'], // Fontana dei Due Draghi
  's-6077_3685': [106, 108, 101, 'mnStone'], // Fontana del Tritone (Monreale)
  'w279884203': [108, 91, 72, 'flat', 'g1VicF', 'plaster'], // Porta di Vicari
  'w153619353': [85, 80, 71, 'g1MazF', 'stone'], // Porta Mazzara
  'r18689953.0': [113, 107, 93, 'g1LeoF', 'plaster'], // Porta dei Leoni
  's1130_141': [116, 104, 89, 'plaster', 'flat'], // Porta Reale
  'w82092948': [116, 97, 78, 'g2Usc', 'g2Rubble'], // Castello dell'Uscibene
  'w285429715': [123, 124, 121, 'plaster'], // Torre dell'Addaura
  'w1333776986': [82, 86, 92, 'g2Rubble'], // Torre del Rotolo
  'w278477636': [118, 107, 79, 'g2VM', 'plaster'], // Torre della Tonnara di Vergine Maria
  'w631345670': [100, 92, 83, 'g2Rubble'], // Torre di Fuori
  'w561342651': [125, 98, 68, 'g2Rubble'], // Torre di Dentro
  'w279885898': [110, 93, 81, 'c2Montevergini', 'flat'], // Teatro Nuovo Montevergini
  'w279885091': [112, 108, 99, 'c2Bianchi', 'flat'], // Oratorio dei Bianchi
  's-5458_7826': [118, 110, 103, 'c3AltoMadre', 'flat'], // Chiesa Madre di Altofonte
  'w182545414': [116, 108, 101, 'c3Arciv', 'flat'], // Palazzo Arcivescovile di Monreale
  'r3233024.0': [97, 102, 111, 'r2p1Fe', 'flat'], // Palazzo delle Ferrovie
  'w278476641': [113, 97, 78, 'r2p1Ut', 'flat'], // Palazzo Utveggio
  'w237087193': [126, 84, 63, 'r2p1Da', 'flat'], // Palazzo Dato
  'w204463217': [117, 113, 108, 'r2p1Zi', 'flat'], // Palazzo Ziino
  'w228199207': [118, 105, 88, 'r2p1Br', 'flat'], // Palazzo Branciforte
  'w86870881': [117, 106, 89, 'p2rBono', 'flat'], // Palazzo Bonocore
  'w279883469': [110, 93, 82, 'p2rNapo', 'flat'], // Palazzo Costantino di Napoli
  'w279883620': [117, 115, 107, 'p2rLanza', 'flat'], // Palazzo Lanza Tomasi
  'w279887923': [106, 97, 84, 'p2rAlli', 'flat'], // Palazzo Alliata di Pietratagliata
  'w230569846': [118, 96, 75, 'p2rFran', 'flat'], // Palazzo Francavilla
  'w279883631': [120, 87, 79, 'v1Whit'], // Villa Whitaker
  'w25170515': [115, 105, 87, 'v1Zito', 'flat'], // Villa Zito
  'w35607584': [113, 108, 101, 'v1Pajno', 'flat'], // Villa Pajno
  'w278804042': [109, 108, 104, 'v1Fava', 'flat'], // Villino Favaloro
  'w223970240': [117, 112, 103, 'v1Airoldi', 'flat'], // Villa Airoldi
  'w191810308': [86, 86, 86, 'v2Bosco', 'flat'], // Villa Boscogrande
  'w285429191': [118, 112, 99, 'v2Lamp', 'flat'], // Villa Lampedusa
  'w280096427': [113, 104, 89, 'v2Pant', 'flat'], // Villa Pantelleria
  'w223971359': [117, 103, 86, 'v2Resu', 'flat'], // Villa Resuttano
  'w234822297': [121, 97, 91, 'v2Bord'], // Villa Bordonaro
  'w253476274': [124, 88, 69, 'v2Pitre'], // Museo Pitre
  'w233807186': [118, 111, 103, 'flat'], // Palchetto della Musica al Foro Italico
  'w25091496': [111, 110, 101, 'x2Sper', 'flat'], // Torre Sperlinga
  'w278802638': [108, 108, 108, 'x2Lolli', 'flat'], // Ex Stazione Lolli
  'w279887578': [106, 93, 83, 'bocrBlock', 'bocrPlaster', 'tufa'], // Chiesa del Santissimo Crocifisso
  'r1291575.0': [116, 112, 103, 'btFi', 'flat'], // Palazzo delle Finanze
  'w1185594961': [111, 98, 85, 'btOr', 'flat'], // Palazzo d'Orleans
  'w143740363': [115, 102, 84, 'blbWall', 'blbCent', 'blbWing', 'marble', 'tufa'], // Teatro Biondo
  'r4779716.0': [116, 106, 93, 'blcBay', 'blcBay1', 'blcPortal', 'stone'], // Palazzo Comitini
};

export function hasMonumentReview(id) {
  return Object.hasOwn(finishes, id);
}

// Bake into the freshly built, privately owned buffers before the tile is
// merged. Do not tint glazing, signage, metalwork or neighbouring landmarks
// using the same material. Undersides get a cooler reflected-light component.
export function reviewMonument(id, group) {
  const spec = finishes[id];
  if (!spec || !group) return group;
  for (const mesh of group.children) {
    const sep = mesh.name.lastIndexOf(':');
    const cell = mesh.name.indexOf('~', sep);
    const key = mesh.name.slice(sep + 1, cell === -1 ? undefined : cell);
    if (!mesh.isMesh || !spec.includes(key, 3)) continue;
    const { color, normal } = mesh.geometry.attributes;
    if (!color || !normal || color.normalized || normal.normalized) continue;
    const c = color.array, n = normal.array;
    const red = spec[0] / 100, green = spec[1] / 100, blue = spec[2] / 100;
    for (let i = 0; i < c.length; i += 3) {
      const up = n[i + 1];
      // Keep horizontal paving and roof decks neutral. Protect dark bronze
      // figures on light pedestals and the green planting in the same bin.
      if (up > .85 || c[i + 1] > c[i] * 1.24 || c[i] < .056) continue;
      const under = Math.max(0, -up);
      c[i] = Math.min(1, c[i] * red * (1 - .33 * under));
      c[i + 1] = Math.min(1, c[i + 1] * green * (1 - .29 * under));
      c[i + 2] = Math.min(1, c[i + 2] * blue * (1 - .21 * under));
    }
  }
  return group;
}

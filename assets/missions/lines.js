// Spoken lines for the "Turisti affamati" mode and the stigghiulari. Owned by the missions work.
// Tourists speak English with their nationality's clichés (en, us, de, jp, fr); the driver answers in Palermitan and Italian.
// Driver and vendor lines are [text, gloss] pairs: the gloss is only for the owner's review (assets/missions/lines.md,
// regenerate it with `node assets/missions/make-lines-md.mjs`). Tourist templates may use {place}, {food_en}, {food_de}, {food_fr}.

export const NATIONS = [['en', 3], ['us', 2], ['de', 2], ['jp', 2], ['fr', 1]];

// tourist lines by event, per nationality
export const TOURIST = {
  board: {
    en: ['Lovely! Is this a taxi or a moped with ambitions?', 'Oh, it is open at the back. Charming.', 'Is there a seatbelt? Hello? Seatbelt?'],
    us: ['Hey buddy! No Uber out here, so you are it!', 'Okay this is so authentic.'],
    de: ['Guten Tag! Wo ist der Sicherheitsgurt, bitte?', 'Pünktlich? Das werden wir sehen.'],
    jp: ['Konnichiwa! Sumimasen, we ride? Ok?', 'Sugoi! Small taxi, very cute!'],
    fr: ['Bonjour! Oh la la, une moto avec un toit?', 'On monte là-dedans? Vraiment?'],
  },
  ask: {
    en: ['Take us to {place}, please! We want {food_en}.', '{place}, driver! The guidebook says {food_en} will change our lives.'],
    us: ['Yo, {place}! I need {food_en}, my TikTok is waiting.', 'Take us to {place}. We are starving, it has been like two hours.'],
    de: ['Zu {place}, bitte! Wir möchten {food_de}.', 'Bitte nach {place}. Der Reiseführer sagt: {food_de}.'],
    jp: ['{place}, onegaishimasu! {food_en}, oishii!', 'We go {place}. {food_en}? Sugoi!'],
    fr: ['{place}, s\'il vous plaît! Nous voulons {food_fr}.', 'On va à {place}. On nous a dit {food_fr}!'],
  },
  fast: {
    en: ['That was fast! Is that allowed?', 'Slow down, I have just had a coffee!'],
    us: ['Whoa dude, is there a speed limit?!', 'This thing goes FAST!'],
    de: ['Nicht so schnell! Es gibt Regeln!', 'Sehr schnell. Zu schnell!'],
    jp: ['Hayai! Very fast! Kowai!', 'Sugoi speed!'],
    fr: ['Doucement! On n\'est pas pressés... enfin si.', 'Ça va vite, ça!'],
  },
  drift: {
    en: ['Why are we sideways?!', 'Is this a normal taxi? Is this normal?'],
    us: ['Oh my GOD we are sliding!', 'Is this a ride at Disney?'],
    de: ['Warum fahren wir quer?! Das ist nicht erlaubt!', 'Mein Gott, wir rutschen!'],
    jp: ['Kowai kowai kowai!', 'Sideways! Sugoi!'],
    fr: ['Mon Dieu, on dérape!', 'Mais on est de travers!'],
  },
  wheels: {
    en: ['We are on two wheels! TWO WHEELS!', 'Oh no oh no oh no, the other wheel!'],
    us: ['Two wheels!! Mom is gonna kill me!', 'Dude we are TILTED!'],
    de: ['Zwei Räder! Das ist verboten!', 'Wir kippen!'],
    jp: ['Two wheels! Sugoi! Camera, camera!', 'Kowai! Tilt!'],
    fr: ['Deux roues! C\'est de la folie!', 'On va se renverser!'],
  },
  miss: {
    en: ['He missed us by an inch!', 'Was that a bus? That was a bus.'],
    us: ['Dude, that was close! I am filming this!', 'Bro, did you see that?!'],
    de: ['Das war knapp! Sehr knapp!', 'Haben Sie den nicht gesehen?!'],
    jp: ['Abunai! Almost die!', 'Ah! Close close close!'],
    fr: ['C\'était à un cheveu!', 'Il nous a frôlés!'],
  },
  hitPed: {
    en: ['You hit someone! You hit a PERSON!', 'I am writing this on TripAdvisor.'],
    us: ['Did you just... dude. DUDE.', 'That is going on Yelp. And Google. And my mother.'],
    de: ['Sie haben jemanden getroffen! Ich rufe die Polizei!', 'Ich beschwere mich! Beim Konsulat!'],
    jp: ['Ah! Sumimasen sumimasen! Sorry sorry!', 'Daijoubu desu ka? Is he ok?'],
    fr: ['Vous avez touché quelqu\'un! Incroyable!', 'Je vais écrire au consulat!'],
  },
  hitWall: {
    en: ['That was a wall. A very old wall.', 'My neck! My neck!'],
    us: ['My insurance does NOT cover this!', 'Was that on purpose?'],
    de: ['Das war eine Wand! Eine WAND!', 'Mein Nacken!'],
    jp: ['Wall! Daijoubu desu ka? Wall is ok?', 'Itai! Ouch!'],
    fr: ['Le mur! Le mur!', 'Mon dos!'],
  },
  late: {
    en: ['We will never make lunch at this rate!', 'I am getting rather peckish, driver.'],
    us: ['I am getting hangry here! HANGRY!', 'Bro the food is not gonna eat itself.'],
    de: ['Wir sind spät. Pünktlichkeit ist wichtig!', 'Ich habe Hunger! Schneller bitte!'],
    jp: ['Isogi, isogi! Onaka suita! Hungry!', 'Hurry hurry, please!'],
    fr: ['On a faim, là! Vite!', 'Le déjeuner, c\'est sacré!'],
  },
  arrive: {
    en: ['Brilliant. Worst journey of my life. Five stars, nearly.', 'Keep the change. And my dignity, apparently.'],
    us: ['Five stars if you never do that again!', 'I am tipping you. Emotionally.'],
    de: ['Das war lebensgefährlich. Danke. Haben Sie eine Quittung?', 'Sehr... authentisch. Danke.'],
    jp: ['Arigato gozaimasu! Best roller coaster in Italy!', 'Sugoi taxi! Arigato!'],
    fr: ['C\'était terrifiant. On recommence demain?', 'Merci! Je crois que je suis vivant.'],
  },
  fail: {
    en: ['That is it, we are walking! One star!', 'We could have walked. Backwards.'],
    us: ['I am calling an Uber. It does not exist here but I am calling it!', 'Zero stars, my guy.'],
    de: ['Das war eine Katastrophe! Ich steige aus!', 'Wir laufen. Das geht schneller.'],
    jp: ['Sumimasen, we walk. Too slow. Gomen!', 'Mou ii! We go by foot!'],
    fr: ['C\'est fini, on descend!', 'On aurait dû prendre le bus. Ah non.'],
  },
  smell: {
    en: ['What is that smell?! Smells like heaven. Or a fire.', 'Is something burning? I want it.'],
    us: ['Dude what is THAT smell? I need that.', 'Is that a barbecue? Stop the thing!'],
    de: ['Was riecht denn hier so? Grillfleisch?', 'Das riecht fantastisch! Halten Sie an!'],
    jp: ['Sugoi smell! Meat? Fire? What is it?', 'Oishisou! Looks delicious! Stop, stop!'],
    fr: ['Quelle odeur! Arrêtez-vous!', 'Ça sent la fumée et le paradis.'],
  },
  eat: {
    en: ['Delicious. What is it? ...Intestines?! Oh. Oh well. More.', 'Mmm. Wait. Which part of the lamb?'],
    us: ['Dude, so good. Wait, it is WHAT?', 'Is this... guts? Honestly? Amazing.'],
    de: ['Lecker! ...Darm? Na gut. Noch eins.', 'Sehr gut. Aber ich will nicht wissen, was es ist.'],
    jp: ['Oishii! ...Intestine? Sugoi!', 'Itadakimasu! Oishii oishii!'],
    fr: ['Délicieux! ...Des boyaux? Bon. Encore.', 'C\'est bon. Ne me dites pas ce que c\'est.'],
  },
  ambient: {
    en: ['Is it always this hot?', 'Why is that scooter carrying a fridge?', 'Everyone is honking. Is someone getting married?', 'Do you take cards? No? ...Right.'],
    us: ['Do you guys have Apple Pay?', 'Is that guy riding a scooter with a whole family?', 'Does anyone here stop at red lights?'],
    de: ['Warum hupen alle? Ist jemand gestorben?', 'Hier gibt es keine Regeln, oder?', 'Parken in zweiter Reihe? Auf der Straße? Im Ernst?'],
    jp: ['Palermo is very... how to say... lively!', 'Many scooter. Many horn. Beautiful chaos!', 'Arigato! Everything is so loud!'],
    fr: ['Chez nous on dit bonne route. Ici on dit bonne chance.', 'Il fait trop chaud, je fonds.', 'Les feux rouges, c\'est une suggestion?'],
  },
};

// driver lines (Palermitan / Italian), [text, gloss for review]
export const DRIVER = {
  board: [
    ['Acchianati, acchianati! Amunì!', 'Climb in, climb in! Let\'s go!'],
    ['Bieḍḍa matri, quanti siti! Stringìtivi, ca siemu supra a lapa!', 'Holy Mother, how many of you! Squeeze in, this is a lapa! (?)'],
  ],
  depart: [
    ['Amunì!', 'Let\'s go!'],
    ['Tinitivi forti, ca si paiti!', 'Hold on tight, we are off!'],
    ['Cinture? Quali cinture? Ahahah.', 'Seatbelts? What seatbelts? Hahaha.'],
  ],
  ask: [
    ['Bona scelta, picciuatti! Ci pensu iu.', 'Good choice, kids! Leave it to me.'],
    ['Si mancia bonu, là. Amunì!', 'You eat well there. Let\'s go!'],
  ],
  askMeusa: [
    ['Ca meusa è vita!', 'Spleen sandwich is life!'],
    ['Schietta o maritata? Ma prima arrivamu.', 'Plain or "married" (with cheese)? First we have to get there.'],
  ],
  fast: [
    ['Talìa chi velocità! Sugnu u Shumaiker ri Bagheria!', 'Look at that speed! I am the Schumacher of Bagheria!'],
    ['Chistu è u Gran Premiu ri Munnieḍḍu!', 'This is the Mondello Grand Prix! (?)'],
  ],
  drift: [
    ['Mizzica, ri traversu comu un pisci!', 'Damn, sideways like a fish!'],
    ['Nta stu vìcolu si fa accussì!', 'In this alley this is how it is done! (?)'],
  ],
  wheels: [
    ['Du roti sunnu abbastanza, chi mi sèrvunu tri?', 'Two wheels are enough, why would I need three? (?)'],
    ['Equilibrio sicilianu!', 'Sicilian balance! (?)'],
  ],
  miss: [
    ['Ppì un capiḍḍu!', 'By a hair!'],
    ['Talìa unni camina chistu!', 'Look where this one is walking! (?)'],
  ],
  hitPed: [
    ['Ma unni ti metti, nta strata?!', 'Where do you stand, in the street?!'],
    ['Scusa, bieḍḍa, un t’avìa vistu!', 'Sorry, beautiful, I had not seen you!'],
    ['I pedoni a Paliaimmu sunnu comu i semafori: ci sunnu, ma nuḍḍu ci fa casu.', 'Pedestrians in Palermo are like traffic lights: they exist, but nobody pays attention. (?)'],
  ],
  hitWall: [
    ['U muru mi vinni ’ncontru, iu un c’entru!', 'The wall came at me, it is not my fault! (?)'],
    ['Chistu è un muru normannu: un si move.', 'That is a Norman wall: it does not move. (?)'],
  ],
  late: [
    ['Mi dispiaci, u traffico è traffico: accusa u Comune!', 'Sorry, traffic is traffic: blame the Comune!'],
    ['Cu va araciu, va sanu e va luntanu!', 'Who goes slowly goes safely and far!'],
  ],
  arrive: [
    ['Siemu arrivati! Bon appetitu, picciuatti!', 'We have arrived! Enjoy your meal, kids!'],
    ['Arrivati! Pagati, ca mi scappa u tempu.', 'Arrived! Pay up, I am running out of time.'],
    ['Ca meusa vi aspiatta. Vi salutu!', 'The spleen sandwich is waiting for you. Goodbye!'],
  ],
  fail: [
    ['Un mi dicissi nianti: iu sugnu in orariu... palermitanu!', 'Do not say anything: I am on time... Palermo time!'],
    ['Cu havi pressa, paiti prima.', 'Whoever is in a hurry should have left earlier. (?)'],
  ],
  stig: [
    ['Chista è benzina vera!', 'That is real fuel!'],
    ['Stigghiola e nitro: Paliaimmu ’n tavola!', 'Stigghiola and nitro: Palermo on a plate!'],
  ],
  ambient: [
    ['Chi cavuru! Pari ca siemu ntô furnu râ focacceria.', 'What heat! It feels like we are in the focacceria\'s oven. (?)'],
    ['U parcheggiu? Doppu a Missa. In doppia fila, comu sempri.', 'Parking? After Mass. Double parked, as always. (?)'],
    ['L’AMAT? Passa quannu voli iḍḍu.', 'The AMAT bus? It comes when it feels like it.'],
    ['Arancina! Arancina, no arancinu! U sapi tuttu u munnu.', 'Arancina, not arancino! The whole world knows that.'],
    ['I sensi ùnici? Sunnu suggerimenti.', 'One-way streets? They are suggestions.'],
    ['Viva Paliaimmu e Santa Rosalia!', 'Long live Palermo and Santa Rosalia!'],
    ['U russu rû semàforu è un culuri, un un òrdini.', 'The red of a traffic light is a colour, not an order. (?)'],
    ['Talìa chi bieḍḍa jurnata!', 'Look what a beautiful day!'],
  ],
};

// street cries of the stigghiulari
export const VENDOR = [
  ['Stigghiola! Stigghiolaaa!', 'Stigghiola! Stigghiolaaa!'],
  ['Stigghiola caura!', 'Hot stigghiola! (?)'],
  ['Pìgghiati a stigghiola, picciuatti!', 'Get your stigghiola, kids! (?)'],
  ['Fumu e sapuri!', 'Smoke and flavour! (?)'],
];
export const VENDOR_SERVE = [
  ['Teni, mangia ca è cavuda!', 'Here, eat, it is hot! (?)'],
  ['Ppì tia, cû limuni!', 'For you, with lemon! (?)'],
];

// destinations: where the tourists want to eat. lat/lon from OpenStreetMap (see places.md)
export const DESTS = [
  { id: 'focacceria', name: 'Antica Focacceria San Francesco', addr: 'Via Alessandro Paternostro 58, Kalsa', lat: 38.1163329, lon: 13.3661444, meusa: true,
    food_en: 'panelle, arancine and the spleen sandwich', food_de: 'Panelle, Arancine und das Milzbrötchen', food_fr: 'des panelle, des arancine et le sandwich à la rate' },
  { id: 'nino', name: 'Nino u Ballerino', addr: 'Corso Finocchiaro Aprile 76', lat: 38.1187009, lon: 13.3490904, meusa: true,
    food_en: 'the spleen sandwich', food_de: 'das Milzbrötchen', food_fr: 'le sandwich à la rate' },
  { id: 'kepalle', name: 'Ke Palle', addr: 'Via Maqueda 270', lat: 38.11769, lon: 13.3600809,
    food_en: 'the fancy arancine', food_de: 'die feinen Arancine', food_fr: 'les arancine' },
  { id: 'franco', name: 'Nni Franco u Vastiḍḍaru', addr: 'Piazza Marina 2, Kalsa', lat: 38.1178795, lon: 13.3671013, meusa: true,
    food_en: 'the spleen sandwich', food_de: 'das Milzbrötchen', food_fr: 'le sandwich à la rate' },
  { id: 'ballaro', name: 'Mercato di Ballarò', addr: 'Piazza del Carmine, Albergheria', lat: 38.1115604, lon: 13.3614084,   // the drop is at the mouth of Vicolo del Bosco, where the street from Via Maqueda meets the square, clear of the stalls: a lapa does not drive down the market
    food_en: 'street food', food_de: 'Streetfood', food_fr: 'du street food' },
  { id: 'capo', name: 'Mercato del Capo', addr: 'Via Porta Carini', lat: 38.1186601, lon: 13.3542038,   // the drop is on Via San Gregorio, a few metres before Via Porta Carini and its stalls
    food_en: 'street food', food_de: 'Streetfood', food_fr: 'du street food' },
  { id: 'vucciria', name: 'Piazza Garraffello (Vucciria)', addr: 'Vucciria', lat: 38.1184756, lon: 13.3660897,   // the drop is at the top of Vicolo Tarzanà, the market's mouth on the Cala side, just before Via Cassari and its stalls (every way to the square itself runs between stalls)
    food_en: 'street food', food_de: 'Streetfood', food_fr: 'du street food' },
  // Suggested by Hubert; OSM/Nominatim: bar at Discesa Maccheronai 9, Vucciria.
  { id: 'taverna', name: 'Taverna Azzurra', addr: 'Discesa Maccheronai 9, Vucciria', lat: 38.1176395, lon: 13.363446,
    food_en: 'a drink at the old tavern', food_de: 'einen Drink in der alten Taverne', food_fr: 'un verre à la vieille taverne' },
];

// where tourists wait (landmarks, the same coordinates as the teleport spots in main.js)
export const PICKUPS = [
  { name: 'Quattro Canti', lat: 38.115684, lon: 13.36146 },
  { name: 'Teatro Massimo', lat: 38.1199, lon: 13.3573 },
  { name: 'Cattedrale', lat: 38.1146, lon: 13.3558 },
  { name: 'Palazzo dei Normanni', lat: 38.1112, lon: 13.354 },
  { name: 'Piazza Pretoria', lat: 38.1151, lon: 13.3622 },
  { name: 'La Cala', lat: 38.1203, lon: 13.3676 },
  { name: 'Stazione Centrale', lat: 38.1092, lon: 13.3655 },
];

// stigghiulari (grill vendors): lat/lon from OpenStreetMap via Nominatim
export const VENDORS = [
  { id: 'carmine', name: 'Piazza del Carmine (Ballarò)', lat: 38.1113425, lon: 13.3618234, skin: 'vendor' },
  { id: 'capo', name: 'Mercato del Capo', lat: 38.1186189, lon: 13.3540701, skin: 'vendor2' },
  { id: 'magione', name: 'Piazza Magione (Kalsa)', lat: 38.1130251, lon: 13.369685, skin: 'coppola2' },
  { id: 'garraffello', name: 'Piazza Garraffello (Vucciria)', lat: 38.1179401, lon: 13.3649292, skin: 'fruttivendolo' },
];

// Stigghiulari that are not in the centro: position-based, built when the lapa comes near (the same lazy list as the pollanche, src/events/missions.js updatePoll). lat/lon is the cart itself, (rx, rz)
// the direction from the cart to the carriageway it serves. The stigghiolaro of the Basile bridge: Viale Regione Siciliana Sud Est, the carriageway towards Bagheria (OSM way 12229 of the tiles,
// one-way south-east), on its RIGHT side, in the verge strip between that carriageway and its slip road, under the deck that carries Via Ernesto Basile (OSM ways 34015846 and 34015847). The cart
// stands 8.1 m from the carriageway line, 2.6 m clear of its edge. The owner asked for the right side travelling out of town towards Bagheria (4 Nov 2026). He has no name: the sign says STIGGHIOLA.
export const STIGGHIOLA_FAR = {
  sites: [
    { id: 'basile', name: 'Sutta u ponti ri via Ernesto Basile (Viale Regione Siciliana)', lat: 38.093746, lon: 13.338934, rx: 0.674, rz: -0.738, skin: 'coppola2' },
  ],
};

// real places that are not built yet, for later (the Via Ernesto Basile and Viale Regione Siciliana stigghiola that were here is STIGGHIOLA_FAR above; the centro box is no longer a limit)
export const LATER = [
  { name: 'Piazza della Kalsa', lat: 38.1158659, lon: 13.3735872, note: 'stigghiola vendor, Kalsa' },
  { name: 'Antica Friggitoria Chiluzzo, Via Torremuzza', lat: 38.1163042, lon: 13.373051, note: 'panelle, Kalsa' },
];

// =====================================================================================================================
// NIGHT: everything below only exists after dark (src/events/missions.js reads game.time via the pedestrians module).
// Palermitan and Italian lines are [text, gloss] pairs; "(?)" in the gloss = the Palermitan is a guess, owner please review.
// =====================================================================================================================

// ---- Easter egg "u spacciaturi": at night, stop for a few seconds in one of these places and a hooded guy walks up.
// There is nothing to buy: you can only drive off. Zones are position-based (Zisa and Noce are outside the centro map,
// they only matter when the whole-city tiles are on). Centres from OpenStreetMap via Nominatim (see places.md).
export const SPACCIA = {
  // the owner's line, keep exactly as written
  hail: ['Ou curò, chi tti siaibbi?', 'Hey buddy, what do you need? (owner\'s spelling, kept as is)'],
  // the driver's dismissive answers
  driver: [
    ['Nianti, nianti: sugnu fermu ppì vìriri u panorama.', 'Nothing, nothing: I am stopped to admire the view. (?)'],
    ['Curò, iu sugnu lapista, un sugnu cliente. Annamu.', 'Buddy, I am a lapa driver, not a customer. Let us go. (?)'],
    ['Vossia sbagghiàu persona: iu vegnu ri missa.', 'You have the wrong person: I am coming from Mass. (?)'],
    ['Grazzi, ma aju già a me dosi ri guai: a patenti.', 'Thanks, but I already have my dose of trouble: my licence. (?)'],
    ['Staju aspittannu a me cummari. Iḍḍa un sapi ca ci sugnu iu.', 'I am waiting for my girlfriend. She does not know I am here. (?)'],
  ],
};
export const SPACCIA_ZONES = [
  { id: 'ballaro', name: 'Ballarò', lat: 38.1113556, lon: 13.3615778, r: 110 },
  { id: 'vucciria', name: 'Vucciria', lat: 38.1181915, lon: 13.3652235, r: 90 },
  { id: 'capo', name: 'Il Capo', lat: 38.1186189, lon: 13.3540701, r: 100 },
  { id: 'zisa', name: 'Zisa', lat: 38.1167741, lon: 13.3410551, r: 170 },
  { id: 'noce', name: 'Noce', lat: 38.1219451, lon: 13.3329544, r: 170 },
];

// ---- Night mission "A Favorita". Needs the whole-city tiles (?world=1): the Favorita is about 3.9 km north-west of Quattro Canti.
// The client is a mild satire of a respectable man who is somewhere he claims not to be; the glam night folk on the avenue
// are cheerful and in on the joke, and the joke is entirely on him.
export const FAVORITA = {
  // Viale Diana, snapped to the road centreline of the world tiles (Nominatim point 38.1485191, 13.3463992); (dx, dz) = road direction
  dest: { name: 'Viale Diana, Favorita', addr: 'Parco della Favorita', lat: 38.148519, lon: 13.346399, dx: 0.757, dz: -0.653 },
  client: {
    flag: [
      ['Psst! Lapista! Fèrmati... ma discretamente.', 'Psst! Driver! Stop... but discreetly. (?)'],
      ['Ehi! Tassista! Ccà, ccà. No, un guardari a mmia.', 'Hey! Taxi! Here, here. No, do not look at me. (?)'],
    ],
    board: [
      ['Bonasira. Sugnu... un ispettori. Ri... cosi. Ppì lavoru.', 'Good evening. I am... an inspector. Of... things. For work. (?)'],
      ['Chi bieḍḍa nuttata. Nuḍḍu mi canusci, viaru?', 'What a lovely night. Nobody knows me, right? (?)'],
    ],
    ask: [
      ['Mi puaitti ai viali râ Favorita. Ppì... na passiata. Salutari: u mèdicu m’ha ordinatu.', 'Take me to the avenues of the Favorita. For... a walk. Healthy: the doctor ordered it. (?)'],
      ['Va ammirari i pini, ccà. Sunnu pini ri valuri stòricu.', 'I go to admire the pines there. They are of historical value. (?)'],
      ['Na cosa riservata. Me muggheri pensa ca sugnu a na riunioni ri condominiu.', 'Something confidential. My wife thinks I am at a condominium meeting. (?)'],
    ],
    ambient: [
      ['Chi malu occhiali, ri notti? Ppì... a luna. Mi fa mali all’occhi.', 'Why sunglasses at night? For... the moon. It hurts my eyes. (?)'],
      ['Cchiù araciu! Mi pari ca mi talìa tuttu u quartieri.', 'Slower! It feels like the whole neighbourhood is looking at me. (?)'],
      ['Un mi taliari ntô specchiettu, grazzi.', 'Do not look at me in the mirror, thanks. (?)'],
      ['Si mi ricanuscinu mi rovinu: sugnu... cunsigghieri.', 'If they recognise me I am ruined: I am... a councillor. (?)'],
      ['Chistu è un impermeàbili. Perché? Ppì... a pioggia.', 'This is a raincoat. Why? For... the rain. (?) (it is not raining)'],
    ],
    fast: [['Mi vinìu u giramentu ri testa... o è u rimorsu?', 'I feel dizzy... or is it remorse? (?)']],
    drift: [['Mamma mia! Se mi vidi câ lapa ri traversu, mi runi a prima pagina!', 'Mamma mia! If they see me in a sideways lapa I make the front page! (?)']],
    wheels: [['Du roti! Cû me cori! Chiamati u cunfissuri!', 'Two wheels! With my heart! Call the confessor! (?)']],
    miss: [['Un m’ammazzari, ca ancora aju... tanti pini d’ammirari!', 'Do not kill me, I still have... so many pines to admire! (?)']],
    hitPed: [['Chi è, un testimoni? Un m’ha vistu nuḍḍu, viaru?', 'What, a witness? Nobody saw me, right? (?)']],
    hitWall: [['Chi botta! Mi vagnu u... impermeàbili.', 'What a bump! I am wetting my... raincoat. (?)']],
    late: [['Prestu, prestu, ca fra picca mi veni u rimorsu! O me muggheri.', 'Hurry, hurry, soon remorse comes! Or my wife. (?)']],
    arrive: [
      ['Ecco, ecco, grazzi. Teni, e un diri nianti a nuḍḍu!', 'Here, here, thanks. Keep it, and tell nobody! (?)'],
      ['Ti pregu, ti pregu: un lu diri a nuḍḍu. Iu ccà un ci sugnu mai statu. Mai.', 'I beg you: tell nobody. I was never here. Never. (?)'],
    ],
    fail: [['Un fa nianti, m’addummannu a casa... a piari... câ cuscienza.', 'Never mind, I will go home... on foot... with my conscience. (?)']],
    // the answer to the glam folk who greet him by name
    caught: [['Bonasira... un... un ci canusciu, signurina.', 'Good evening... I do not... I do not know you, miss. (?)']],
  },
  // the driver, who sees everything and says it with a straight face
  driver: {
    board: [['Salutari, eh? Certu, certu. A Favorita è u postu giustu pû cori.', 'Healthy, of course. The Favorita is the right place for the heart. (?)']],
    depart: [['Cinturi? Un serbi: ccà nuḍḍu viri nianti.', 'Seatbelts? No need: nobody sees anything here. (?)']],
    ask: [['Tranquillu, avvucatu: iu sugnu na tomba.', 'Relax, lawyer: I am a tomb. (?)']],
    arrive: [
      ['Sugnu na tomba, avvucatu. Ma u tassametru parla.', 'I am a tomb, lawyer. But the meter talks. (?)'],
      ['Un c’è prublema. Iu ccà passu ogni notti: mi ricordu tutti i facci.', 'No problem. I pass here every night: I remember all the faces. (?)'],
    ],
  },
  // the glam night folk greeting him; two of them know him, which is the whole joke
  chorus: [
    ['Buonasira, Cunsigghieri!', 'Good evening, Councillor! (?)'],
    ['Talè, u signuri ri sempri!', 'Look, the usual gentleman! (?)'],
    ['Cunsigghieri, e i pini? Li ammirati sempri?', 'Councillor, and the pines? Still admiring them? (?)'],
    ['Cumu va, Avvucatu? E a riunioni ri condominiu?', 'How is it going, Lawyer? And the condominium meeting? (?)'],
  ],
};

// ---- Two more night clients, the same system as FAVORITA above (src/events/event-fares.js uses `client` and `driver` of whichever applies): a man who asks for Via Lincoln and a man who asks for
// Via Bandiera, both winking ("vabbé u sai") and both in a hurry not to be seen. The joke is on the client's embarrassment only: nothing explicit, nobody at the destination is
// described or mocked (the person he goes to see in Via Bandiera is only named, offstage). Palermitan drafts for the owner to correct (docs/palermitan-review.md); the glosses are ours.
export const NIGHT_CLIENTS = {
  lincoln: {
    client: {
      flag: [
        ['Psst! Lapista! Ccà... ma sienza fari scena.', 'Psst! Driver! Here... but no fuss.'],
        ['Ehi! Ppì favuri, cu discriziuni. Aju a gghiri nta na stratuzza.', 'Hey! Please, discreetly. I have to go to a little street.'],
      ],
      board: [
        ['Bonasira. Sugnu un... tècnicu ri... cosi. Ppì lavoru.', 'Good evening. I am a... technician of... things. For work.'],
        ['Mi raccumannu: un parrari, ca mi canusci tuttu u quartieri.', 'Please do not talk, the whole neighbourhood knows me.'],
      ],
      ask: [
        ['Via Lincoln. Vabbè, u sai... ppì na cosa.', 'Via Lincoln. Well, you know... for a thing.'],
        ['Mi puaitti a via Lincoln. Aju a... cuntrullari na cosa ri famigghia.', 'Take me to Via Lincoln. I have to... check a family matter.'],
        ['Via Lincoln, e un ti scurdari: ccà un ci sugnu mai statu.', 'Via Lincoln, and do not forget: I have never been there.'],
      ],
      ambient: [
        ['Chi viernu ca fa... mi mettu u cappeḍḍu nta facci.', 'What a winter... I pull my hat over my face.'],
        ['Cchiù araciu, ca mi talianu tutti.', 'Slower, everyone is looking at me.'],
        ['Un taliari ntô specchiettu, ppì favuri.', 'Do not look in the mirror, please.'],
        ['Sugnu... in missioni ppì cuntu râ parrocchia.', 'I am on a mission for the parish.'],
      ],
      fast: [['Mamma mia, mi scappa u cappeḍḍu! E a cuscienza!', 'Mamma mia, my hat is flying off! And my conscience!']],
      drift: [['Ohi! Si mi viri u parrinu accussì, mi scumunica!', 'Ohi! If the priest sees me like this he excommunicates me!']],
      wheels: [['Du roti! Chiamati a me muggheri... no, lassati stari!', 'Two wheels! Call my wife... no, leave it!']],
      miss: [['Araciu! Aju ancora tanti cosi ri fari!', 'Easy! I still have so many things to do!']],
      hitPed: [['Ma cu è? Un lu canusciu, ci l’aiuru!', 'Who is that? I do not know him, I swear it!']],
      hitWall: [['Chi botta! Mi carìu u cappeḍḍu!', 'What a bump! My hat fell off!']],
      late: [['Curri, ca si fa taiddu e mi viri a luna!', 'Hurry, it is getting late and the moon sees me!']],
      arrive: [
        ['Ecco, ecco. Teni, e... vabbè u sai: nuḍḍu sapi nianti.', 'Here, here. Keep it, and... well, you know: nobody knows anything.'],
        ['Grazzi, amicu. Tu un m’ha vistu. Mai.', 'Thanks, friend. You did not see me. Never.'],
      ],
      fail: [['Un fa nianti, ci vaju a piari... cû cappeḍḍu ’n testa.', 'Never mind, I will go on foot... with my hat on.']],
    },
    driver: {
      board: [['Tranquillu, cumpari. Via Lincoln, certu. Ppì... a cosa.', 'Relax, pal. Via Lincoln, of course. For... the thing.']],
      depart: [['Annamu, annamu, ca a nuttata è longa.', 'Let us go, let us go, the night is long.']],
      ask: [['A mmia nuḍḍu m’ha ittu nianti.', 'Nobody told me anything.']],
      arrive: [['Bonanuttata, cumpari. Ma u tassametru parla.', 'Good night, pal. But the meter talks.']],
    },
  },
  bandiera: {
    client: {
      flag: [
        ['Psst, lapista! Accustati, ma cu garbu.', 'Psst, driver! Pull over, but gently.'],
        ['Ehi! Ccà! Aju a gghiri... vabbè u sai unni.', 'Hey! Here! I have to go... well, you know where.'],
      ],
      board: [
        ['Bonasira. Mi puaitti a via Bandiera? Nni Nicoletta a Trimmutura, vabbè u sai.', 'Good evening. Take me to Via Bandiera? To Nicoletta a Trimmutura’s, well, you know.'],
        ['Un parrari assai, eh? Nicoletta mi spetta, vabbè u sai.', 'Do not talk much, eh? Nicoletta is expecting me, well, you know.'],
      ],
      ask: [
        ['Via Bandiera, nni Nicoletta a Trimmutura. Vabbè u sai, no? Ci aju a purtari i cannola.', 'Via Bandiera, to Nicoletta a Trimmutura’s. Well, you know, right? I have to bring her the cannoli.'],
        ['Nni Nicoletta a Trimmutura, via Bandiera. Chi rici? Ca è n’autru sèculu? Ma chi rici, mi spetta! Vabbè u sai.', 'To Nicoletta a Trimmutura’s, Via Bandiera. What do you say? That it is another century? Come on, she is expecting me! Well, you know.'],
        ['Un ti dugnu autri spiegazioni, vabbè u sai.', 'I will give you no more explanations, well, you know.'],
      ],
      ambient: [
        ['Mi raccumannu: cu me muggheri nianti. Vabbè u sai.', 'Not a word to my wife. Well, you know.'],
        ['Nni Nicoletta ci vaju ppì... affari. Ricivi ancora, eh, iu u sacciu.', 'I go to Nicoletta’s for... business. She is still receiving, eh, I know it.'],
        ['Chi calurusa sta nuttata, eh? Mi senti u cori...', 'Quite a warm night, eh? My heart...'],
        ['Talìa ca mi canùscinu: mi mettu u jurnali nta facci.', 'Look, they know me: I put the newspaper over my face.'],
      ],
      fast: [['Cchiù araciu, ca mi veni u mal ri mari!', 'Slower, I am getting seasick!']],
      drift: [['Maronna! Si u sapi me suoru mi scumunica ntô luocu!', 'Madonna! If my sister finds out she excommunicates me on the spot!']],
      wheels: [['Du roti! U me cori un regi!', 'Two wheels! My heart cannot take it!']],
      miss: [['Araciu! Nicoletta mi spetta, vabbè u sai!', 'Easy! Nicoletta is waiting for me, well, you know!']],
      hitPed: [['Un fu curpa mia! Un m’ha vistu nuḍḍu!', 'It was not my fault! Nobody saw me!']],
      hitWall: [['Ahia! Mi cariru i cannola!', 'Ouch! The cannoli fell!']],
      late: [['Prestu, ca i cannola s’ammuscianu!', 'Hurry, the cannoli are going soft!']],
      arrive: [
        ['Ecco, ecco: grazzi. Teni, e vabbè u sai: muto.', 'Here, here: thanks. Keep it, and well, you know: mum.'],
        ['Mi raccumannu: nuḍḍu sapi nianti. Salùtami... vabbè u sai.', 'Please: nobody knows anything. Say hello for me to... well, you know.'],
      ],
      fail: [['Un fa nianti, ci vaju a piari... cê cannola ’n manu.', 'Never mind, I will go on foot... with the cannoli in my hand.']],
    },
    driver: {
      board: [['Via Bandiera, vabbè u sai. Iu sugnu cieco e surdu.', 'Via Bandiera, well, you know. I am blind and deaf.'], ['Nni Nicoletta a Trimmutura? Cumpari, chiḍḍa un c’è cchiù ri na vita.', 'To Nicoletta a Trimmutura’s? Pal, she has been gone for a lifetime.']],
      depart: [['Araciu araciu, ca i cannola un si spezzanu.', 'Gently, gently, so the cannoli do not break.']],
      ask: [['Nianti ri nianti, cumpari. Mutu.', 'Nothing about nothing, pal. Mum.']],
      arrive: [['Ci siemu, cumpari. Salùtami... nuḍḍu. Ma u tassametru parla.', 'We are here, pal. Say hello to... nobody. But the meter talks.']],
    },
  },
  // "U cuinnutu" (docs/cuinnutu.md), day or night: a man who is trying to stay calm and is failing, going to the Hotel Eufemia in Isola delle Femmine, "that's it". A nod to a local story:
  // no name, nothing about anybody but "me muggheri", nothing explicit. The joke is on his nerves and on the driver's deadpan. `ped` is his sprite (a daytime suit, src/events/event-calls.js),
  // `seq` makes his `ambient` lines come in this order instead of at random (src/events/event-fares.js), `stages` say a key once when the hotel is that many metres away, `label` is the HUD title.
  // Palermitan drafts for the owner to correct (docs/palermitan-review.md); the glosses are ours.
  cuinnutu: {
    ped: 'suit', seq: true, label: ['Cliente nirvusu', 'Nervous client'],
    stages: [[600, 'near'], [300, 'near2'], [110, 'close']],
    client: {
      flag: [
        ['Lapista! Rùnami un passaggiu, amunì! Sugnu calmissimu, eh!', 'Driver! Give me a lift, come on! I am very calm, eh!'],
        ['Ehi, tu! Fèrmati, ca aju pressa... ma sugnu calmu!', 'Hey, you! Stop, I am in a hurry... but I am calm!'],
        ['Lapista! Ccà! Nianti ri gravi, mi ci vo sulu un passaggiu!', 'Driver! Here! Nothing serious, I only need a lift!'],
      ],
      board: [
        ['Bongiornu. Sugnu calmu. Calmissimu. Talìa, un mi trema mancu a manu.', 'Good day. I am calm. Very calm. Look, my hand is not even shaking.'],
        ['Un ti preoccupari, iu sugnu calmu. Parra puru, ca iu un siantu nianti.', 'Do not worry, I am calm. Talk if you like, I hear nothing.'],
      ],
      ask: [
        ['Mi puaitti all’Hotel Eufemia, all’Isula ri Fìmmini. Cucì, basta.', 'Take me to the Hotel Eufemia, in Isola delle Femmine. That is it.'],
        ['Hotel Eufemia, all’Isula ri Fìmmini. Nianti ri cchiù, nianti ri menu. Cucì.', 'Hotel Eufemia, Isola delle Femmine. Nothing more, nothing less. That is it.'],
        ['Amunì all’Hotel Eufemia. Un ti spiegu nianti, tantu sugnu calmu.', 'Let us go to the Hotel Eufemia. I will not explain, I am calm anyway.'],
      ],
      // in this order, one every fifteen seconds or so
      ambient: [
        ['Un mumentu, talìu u cillulari... nianti. Megghiu accussì.', 'One moment, I check the phone... nothing. Better that way.'],
        ['Iu sugnu calmu, ma tu curri, eh? Cchiù lestu, amunì.', 'I am calm, but you keep at it, eh? Faster, come on.'],
        ['Cuntrollu n’autra vuata u cillulari. Nianti. Cchiù nianti c’è, cchiù mi preòccupu.', 'I check the phone again. Nothing. The more nothing there is, the more I worry.'],
        ['Dimmi na cosa: si ti dicu ca sugnu tranquillu, ti pari ca è viaru?', 'Tell me something: if I say I am calm, does it seem true to you?'],
        ['Iu un ci vaju ppì cuntrullari nianti, eh. Ci vaju... ppì ripusarimi.', 'I am not going there to check anything, eh. I am going... to rest.'],
        ['Cchiù prestu, ppì favuri! No pirchì... sulu pirchì sì.', 'Faster, please! Not for any reason... just because.'],
        ['U cillulari è cuasi scarricu. Un fa nianti. Un fa nianti.', 'The phone is almost flat. Never mind. Never mind.'],
      ],
      near: [['Aspiatta, araciu! Araciu araciu... ca iu un vuagghiu sapiri nianti!', 'Wait, slowly! Slowly, slowly... I do not want to know anything!']],
      near2: [['Rallenta... no, un rallintari. Sì, rallenta. Un mi puazzu firari i nuḍḍu, mancu ri mmia.', 'Slow down... no, do not. Yes, slow down. I cannot trust anybody, not even myself.']],
      close: [['Fèrmati ccà... no, vai avanti... no, fèrmati. Aspèttami, ci mettu nu minutu. Fuaissi.', 'Stop here... no, keep going... no, stop. Wait for me, I will be a minute. Maybe.']],
      fast: [['Maronna! Cchiù araciu... no, un araciu... boh! Sugnu calmu!', 'Madonna! Slower... no, not slower... who knows! I am calm!']],
      drift: [['Ohi! Mi veni nu svinimiaintu! Ma sugnu calmu!', 'Ohi! I am going to faint! But I am calm!']],
      wheels: [['Du roti! Sugnu calmu! Sugnu calmu!', 'Two wheels! I am calm! I am calm!']],
      miss: [['Araciu, ca aju già truappi pinsiari!', 'Easy, I already have too many thoughts!']],
      hitPed: [['Chi fu? Un mi ci mèttiri puru chistu, ca sugnu calmu!', 'What was that? Do not add this one too, I am calm!']],
      hitWall: [['Chi botta! Un fa nianti, sugnu calmu... sugnu calmu...', 'What a bump! Never mind, I am calm... I am calm...']],
      late: [['Curri, ca mi veni l’ansia! Sugnu calmu, ma curri!', 'Hurry, my anxiety is coming! I am calm, but hurry!']],
      arrive: [
        ['Teni sti pìcciuli. Aspèttami ccà... no, un aspittari. Anzi sì. Anzi... accumpàgnami.', 'Take this money. Wait for me here... no, do not wait. Actually yes. Actually... come with me.'],
        ['Grazzi. Va beni, trasu. Tu aspiatta ccà. O veni cu mmia? Accumpàgnami, va.', 'Thanks. Fine, I am going in. You wait here. Or come with me? Come with me, go on.'],
        ['Teni i pìcciuli. Sugnu calmu, talìa: mi trema sulu a facci.', 'Keep the money. I am calm, look: only my face is shaking.'],
      ],
      fail: [['Un fa nianti, ci vaju a piari. Tantu sugnu calmu.', 'Never mind, I will go on foot. I am calm anyway.']],
    },
    driver: {
      board: [['Bongiornu. All’Isula ri Fìmmini, allura.', 'Good day. To Isola delle Femmine, then.']],
      depart: [['Annamu. Calmi, calmi.', 'Let us go. Nice and calm.']],
      ask: [['Hotel Eufemia, certu. Calmissimu.', 'Hotel Eufemia, sure. Very calm.']],
      ambient: [['Certu. Calmissimu.', 'Sure. Very calm.'], ['Mmh.', 'Mm.'], ['Chi ti pozzu diri.', 'What can I tell you.']],
      near: [['Rallentu. Ppì mmia è uguali.', 'Slowing down. It is all the same to me.']],
      near2: [['Ci siemu cuasi.', 'Nearly there.']],
      close: [['Mi fermu unni vuai tu.', 'I will stop wherever you like.']],
      arrive: [['Ti aspiattu ccà. U tassametru, però, un aspiatta.', 'I will wait here. The meter, though, does not.']],
    },
  },
};

// ---- The horns mission (src/events/event-horns.js, docs/horns.md): the citizen in Piazza Pretoria hands the lapa a huge pair of horns, and the lapa takes them under the Arco di Cutò. It rests on the real
// Palermo saying that nobody passes under the arch of Cutò without scratching their head (the horns). The saying is general and points at nobody; so do all the lines. Palermitan drafts.
export const HORNS_LINES = {
  // both blanks stay bleeped, on screen and in sound: the balloons from the street while the horns are on
  bip: [['Dottò BIP, lei è un BIP!', 'Doctor BEEP, you are a BEEP!']],
  notme: [["Un u rissi iu, u rissi n’autru.", 'It was not me who said it, it was someone else.']],
  call: [
    ['Psst! Lapista! Vinni ccà, ca t’aju a dari na cosa!', 'Psst! Driver! Come here, I have something to give you!'],
    ['Amunì, ca è na missioni ri paisi: i cuainna!', 'Come on, it is a town mission: the horns!'],
  ],
  give: [
    ['Teni sti cuainna, mettitilli ncapu e vai ô Cutò.', 'Take these horns, put them on and go to the Cutò.'],
    ['Sutta l’arcu ri Cutò nuḍḍu passa sienza grattarisi a testa!', 'Nobody passes under the arch of Cutò without scratching their head!'],
  ],
  go: [
    ['Camina, camina, ca l’arcu è ḍḍà nfunnu.', 'Keep going, the arch is down there.'],
    ['Attientu ca sunnu larghi, eh!', 'Careful, they are wide, eh!'],
  ],
  scrape: [
    ['Craaaac! Un ci passanu!', 'Craaack! They will not fit!'],
    ['Aaaahia! Sunnu truappu larghi!', 'Aaaahia! They are far too wide!'],
  ],
  head: [
    ['Gràttiti a testa, ca ci stai passannu!', 'Scratch your head, you are going through!'],
    ['Visti? Sutta l’arcu ri Cutò un si passa sienza grattarisi a testa!', 'See? Under the arch of Cutò nobody passes without scratching their head!'],
  ],
  careful: [['Ma chi fai, ci addummanni u permissu?', 'What are you doing, asking permission?']],
  careless: [['Araciu, un c’è premura! I cuainna!', 'Easy, no hurry! The horns!']],
  passers: [
    ['Ahahah! Talìa chi cuainna!', 'Hahaha! Look at those horns!'],
    ['Gràttiti a testa, ca ti pizzica!', 'Scratch your head, it itches!'],
    ['Ahahah! Bravu!', 'Hahaha! Well done!'],
  ],
  fail: [['Vabbè, i cuainna mi li pigghiu iu.', 'Fine, I will take the horns back myself.']],
};

// ---- "Pollanche": vendors roasting corn cobs on charcoal at the Santuario di Santa Rosalia (Monte Pellegrino).
// Position-based, only built when the lapa gets near (whole-city tiles). Santuario from Nominatim (38.1680111, 13.351843); the carts stand
// beside the service road, snapped to the world tiles: (rx, rz) points from the cart to the road.
export const POLLANCHE = {
  cry: [
    ['POLLANCHEEEE!', 'CORN ON THE COB! (the real street cry)'],
    ['POLLANCHEEEE CAURE!', 'HOT CORN ON THE COB! (?)'],
    ['Pollanche! Pollanche arrustuti!', 'Corn! Roasted corn! (?)'],
  ],
  serve: [
    ['Teni, cû sali e u limuni!', 'Here, with salt and lemon! (?)'],
    ['Ppì tia, ca è cavuda!', 'For you, it is hot! (?)'],
  ],
  sites: [
    { id: 'santuario', name: 'Santuario di Santa Rosalia (Monte Pellegrino)', lat: 38.16809, lon: 13.351714, rx: -0.793, rz: -0.610, skin: 'coppola2' },
    { id: 'tornante', name: 'Via Santuario, Monte Pellegrino', lat: 38.166878, lon: 13.349531, rx: 1.0, rz: -0.016, skin: 'nonno_gilet' },
  ],
};

// ---- U Barettu (Il Baretto), Mondello: the granita kiosk, same nitro top-up as the stigghiola (src/events/missions.js, needs ?world=1).
// What the sources say (looked up 3 Nov 2026, nothing copied; see assets/missions/places.md for the links): a family-run gelateria kiosk at Piazza Valdesi,
// corner of Viale Regina Elena, on the Mondello seafront, opened 1957 by the Schillaci family and sold gelati, granite and frappe; it closed for good in Sept 2021
// after a long dispute over who owned the kiosk, and the family later reopened in Via Teti. No source gives the kiosk's exact spot or its colours.
// The site below is OUR best reading: the seaward verge of Viale Regina Elena, about 50 m from the Piazza Valdesi node (OSM 38.19696, 13.33174), set
// beside the road so a lapa can pull up; rx, rz = the direction from the kiosk to the carriageway. The owner knows the place: correct it here.
// Palermitan lines are drafts for the owner (every one marked (?)).
export const GRANITA = {
  cry: [
    ['Granita fridda! Limuni, mennula, cafè!', 'Ice cold granita! Lemon, almond, coffee! (?)'],
    ['Cu st’afa ti runu na granita!', 'In this heat, here is a granita for you! (?)'],
    ['Scegghi: limuni, mennula o cafè?', 'Choose: lemon, almond or coffee? (?)'],
  ],
  serve: [
    ['Teni, fridda fridda!', 'Here, ice cold! (?)'],
    ['Ppì tia, câ panna ncapu!', 'For you, with cream on top! (?)'],
  ],
  driver: [
    ['Chi friscu! Amunì, ca uara si vola!', 'How refreshing! Come on, now we fly! (?)'],
    ['Granita e nitro: chista è a stati!', 'Granita and nitro: this is summer! (?)'],
  ],
  toast: ['Nitro ’n cchiù, fridda, puru oltri u chinu', 'Extra nitro, ice cold, even past full'],
  sites: [
    { id: 'barettu', name: 'U Barettu (Piazza Valdesi, Mondello)', lat: 38.196918, lon: 13.3324, rx: -0.438, rz: 0.899 },
  ],
};

// ---- Ideas of a Palermo friend of the owner (Nov 2026), src/events/friend-stops.js. Every line below is a DRAFT in the owner's Palermitan spelling for the owner to correct; no person is named, and the
// real businesses (Manci, the cornetto kiosks) only appear as a plain sign: nothing is said about them.
// "Pezzo nni Manci": a pezzo (a piece of rosticceria: pizzotti, calzoni fritti, arancine, ravazzate) at a branch of the Manci rosticceria. Same nitro treat as the stigghiola.
export const MANCI = {
  title: 'Pezzo nni Manci',
  cry: [
    ['Pizzotti, calzoni e arancine! Amunì, ca sunnu cavuri!', 'Pizzotti, calzoni and arancine! Come on, they are hot!'],
    ['Pezzu cavuru, pezzu cavuru!', 'Hot piece, hot piece!'],
    ['Ravazzati frischi ri furnu!', 'Fresh ravazzate from the oven!'],
  ],
  serve: [
    ['Teni, un pezzu: chiḍḍu ca vo’ tu.', 'Here, a piece: whichever you like.'],
    ['Ppì tia, ca a stati curri picca e mancia assai.', 'For you: you drive little and eat a lot.'],
  ],
  driver: [
    ['Un pezzu ô vulu e ripartu.', 'A piece on the fly and I am off.'],
    ['Cû pezzu nta manu si guida araciu araciu.', 'With a piece in your hand you drive nice and slow.'],
  ],
  toast: ['Nitro ’n cchiù, cavuru, puru oltri u chinu', 'Extra nitro, hot, even past full'],
};
// "A preghiera alla santuzza": stop at the shrine of the Santuario di Santa Rosalia (and at the Festino carro) and pray: the wanted level and the trouble of the neighbourhood go, on a cooldown.
// The jokes are on the drivers, never on the faith.
export const PREGHIERA = {
  title: 'A preghiera alla Santuzza',
  pray: [
    ['Santuzza, pirdunami i luci russi.', 'Santuzza, forgive me the red lights.'],
    ['Un fu curpa mia: u marciapieri era ḍḍà.', 'It was not my fault: the pavement was just there.'],
    ['Giuru ca ri rumani cuntu fina a dui prima ri sorpassari.', 'I swear that from tomorrow I count to two before overtaking.'],
    ['Santuzza, tu ca vii tuttu: talìa ri n’autra banna.', 'Santuzza, you who see everything: look the other way.'],
  ],
  amen: [['Amen. E uara ripartu, ma cu giudiziu.', 'Amen. And now I am off, but sensibly.'], ['Grazzi, Santuzza. Nni viremu ô pròssimu semàforu russu.', 'Thank you, Santuzza. See you at the next red light.']],
  cool: ['A Santuzza ti sta taliannu: ripassa cchiù taiddu.', 'The Santuzza is watching you: come back later.'],
  toastDone: ['BENEDIZIONE!', ['I sbirri s’hannu scurdatu ri tia', 'The cops have forgotten about you']],
  toastNone: ['BENEDIZIONE!', ['Nuḍḍu piccatu ri pirdunari: teni na picca ri nitro', 'No sins to forgive: here is a bit of nitro']],
};
// "Cornetto i menzannuatti": the hot cornetti kiosks that are open only from about midnight to dawn (hours: src/events/friend-places.js CORNETTI).
export const CORNETTO = {
  title: 'Cornetto i menzannuatti',
  cry: [
    ['Cornetti cavuri, appena nisciuti!', 'Hot cornetti, just out!'],
    ['Câ luna ncapu e u cornettu nta manu!', 'With the moon above and a cornetto in hand!'],
    ['Cornetti cavuri câ criema!', 'Hot cornetti with custard!'],
  ],
  serve: [
    ['Teni, ca è propriu nisciutu.', 'Here, it has only just come out.'],
    ['Ppì tia, câ criema.', 'For you, with custard.'],
  ],
  driver: [
    ['Cornettu cavuru a menzannuatti: a vita è bieḍḍa.', 'A hot cornetto at midnight: life is good.'],
    ['Uara pozzu cuntinuari a notti.', 'Now I can go on with the night.'],
  ],
  toast: ['Nitro ’n cchiù, cavuru, puru oltri u chinu', 'Extra nitro, hot, even past full'],
};

// ---- The "Tour della Morte" (src/jobs/job-tour.js), a player's suggestion: zio Fabrì of the Tabaccheria Anzaloni (Piazza Olivella) says that at the player's age he did it: a mafalda cu a meusa at the
// chiosco on Corso dei Mille, a triplo at the friggitoria by the Stazione Centrale, and a brioscia cu gelato at Cicciu's, next to the chiosco. The names are changed on purpose (the owner's rule) and the
// shops have plain signs. Every line is a DRAFT in the owner's Palermitan spelling, for the owner to correct; [Palermitan, English] pairs.
export const TOUR = {
  title: ['Tour râ Morti', 'The Tour of Death'],
  door: { title: ['Tabaccheria Anzaloni', 'Tabaccheria Anzaloni'], sub: ['Fiaimmati ccà: zio Fabrì ti runa na sfida', 'Stop here: zio Fabrì has a challenge for you'] },
  challenge: [   // zio Fabrì at the door, when you stop
    ['A tò età iu mi fici u Tour râ Morti: mafalda cu a meusa, triplo e brioscia cu gelato. Tu un ci arrivi mancu ô secunnu!', 'At your age I did the Tour of Death: mafalda with spleen, triplo and brioche with gelato. You will not even make the second!'],
    ['Talìa u picciuttieḍḍu! A tò età iu mi mangiavu tuttu u Tour râ Morti e puru u cannolu. Vaju a vìriri si t’abbasta u stòmucu.', 'Look at the little lad! At your age I ate the whole Tour of Death and the cannolo too. Let us see if your stomach is up to it.'],
    ['Ô tò postu iu u facìa ntô tiempu ri n’aperitivu. Amunì, curri, ca u meusaru un t’aspiatta!', 'In your place I did it in the time of an aperitif. Come on, run, the meusa man will not wait for you!'],
  ],
  eating: ['Stai manciannu…', 'Eating…'], stopHere: ['Fiaimmati ntô cerchiu ppì manciari', 'Stop in the ring to eat'],
  stops: [   // in the order of the tour
    { name: ['CHIOSCO ’n Corsu ri Milli', 'The kiosk on Corso dei Mille'], item: ['Mafalda cu a meusa', 'Mafalda with spleen'],
      arrive: [['Mafalda cu a meusa! Schietta o maritata? Ccà un si scappa.', 'Mafalda with spleen! Plain or married? There is no escape here.'], ['Ah, u Tour râ Morti! Chistu è u primu, u cchiù fàcili.', 'Ah, the Tour of Death! This is the first, the easiest one.']],
      serve: [['Teni, cavura cavura: manciala prima ca ti ripenti.', 'Here, piping hot: eat it before you change your mind.'], ['Eccuti a mafalda. Ti ricumannu u limuni.', 'Here is your mafalda. I recommend the lemon.']],
      driver: [['Una ri tri. U stòmucu ancora ci cridi.', 'One of three. The stomach still believes in it.'], ['Mafalda fatta. Uara u triplo, e s’avi a vìdiri.', 'Mafalda done. Now the triplo, and we shall see.']] },
    { name: ['FRIGGITORIA râ Stazioni', 'The friggitoria at the station'], item: ['Triplo', 'Triplo'],
      arrive: [['Un triplo! Panella, crocchè e muḍḍica: u cuntu u fai doppu.', 'A triplo! Panelle, croquette and breadcrumbs: do the maths afterwards.'], ['Cu veni ri u Tour râ Morti mancia ccà ô secunnu pizzuḍḍu.', 'Whoever comes on the Tour of Death eats here at the second leg.']],
      serve: [['Ecculu, unto e cavuru. Un lu sbagghiari ri via.', 'There it is, greasy and hot. Do not drop it on the way.'], ['Triplo ppì tia. Tantu u stòmucu è tò.', 'A triplo for you. The stomach is yours anyway.']],
      driver: [['Du’ ri tri. Un mi sentu cchiù i gammi.', 'Two of three. I cannot feel my legs.'], ['Triplo fattu. Â gilateria ci vaju ’n carrozza.', 'Triplo done. I will go to the gelateria by carriage.']] },
    { name: ['GELATERIA CICCIU', 'Gelateria Cicciu'], item: ['Brioscia cu gelato', 'Brioche with gelato'],
      arrive: [['Brioscia cu gelato, ùltima tappa! Ci mettu puru a panna.', 'Brioche with gelato, the last stop! I will add whipped cream too.'], ['Veni chiḍḍu rû Tour râ Morti! Cu u tuppu o senza?', 'Here comes the Tour of Death guy! With the tuppo or without?']],
      serve: [['Teni, cu tuttu u tuppu. Brava, ci arrivasti.', 'Here, with the whole tuppo. Well done, you made it.'], ['Brioscia e gelato: u dolci ca ti fa cumpagnìa ô stòmucu.', 'Brioche and gelato: the sweet that keeps your stomach company.']],
      driver: [['Fattu! Uara mi runa cuarcunu na cutra?', 'Done! Will someone give me a blanket now?'], ['Tri ri tri. Un mi cunsidirati cchiù n’omu vivu.', 'Three of three. Do not count me among the living any more.']] },
  ],
  win: [   // zio Fabrì, after the third
    ['Bravu! Uara si’ unu ri nuavutri. Certu, a mmia a tò età mi ristava puru u postu pû cannolu.', 'Well done! Now you are one of us. Of course, at your age I still had room for the cannolo.'],
    ['Finìu u Tour râ Morti! A tò età iu u facìa cu na manu darrè e tinìa a cuntu râ tabaccheria.', 'The Tour of Death is done! At your age I did it with one hand behind my back, keeping the shop books.'],
  ],
  fail: [   // the driver, when the time is up
    ['Mi mancau u tiempu e u stòmucu. A tò età, iu… ah, lassamu piàiddiri.', 'I ran out of time and of stomach. At your age, I… ah, forget it.'],
    ['Zio Fabrì avìa ragiuni: un ci arrivu mancu ô secunnu pizzuḍḍu.', 'Zio Fabrì was right: I do not even make the second stop.'],
  ],
  card: {
    time: ['Tiempu', 'Time'], base: ['Tour finutu', 'Tour done'], bonus: ['Bonus pû tiempu', 'Time bonus'], total: ['Tutali', 'Total'],
    zio: ['Zio Fabrì: “Bravu, picciuttieḍḍu. A tò età iu u facìa ântra tri uri.”', 'Zio Fabrì: “Well done, lad. At your age I did it in three hours.”'],
    failTitle: ['Tiempu scadutu!', 'Time is up!'], stops: ['Tappi', 'Stops'], noPay: ['Nianti pìcciuli, ritenta', 'No pay, try again'],
    zioFail: ['Zio Fabrì: “Ti l’avìa dittu. A tò età…”', 'Zio Fabrì: “I told you so. At your age…”'],
  },
};

// ---- "Appartati": parked cars with steamed-up windows at Monte Pellegrino's lookouts and in quiet corners of the Favorita.
// Strictly innuendo: a fogged car gently rocking, nobody visible. Flash the headlights or honk and the rocking stops,
// the windows flash and a balloon yells. Lookouts from OpenStreetMap (tourism=viewpoint, amenity=parking), each snapped to the nearest
// road of the world tiles and set on the verge: (dx, dz) = the road direction, the car is parked along it.
export const APPARTATI = {
  yell: [
    ['Ma ti pari u modu?! Chista è na màccina privata!', 'Is that any way to behave?! This is a private car! (?)'],
    ['Eh! Stavamu... cuntannu i stiḍḍi!', 'Hey! We were... counting the stars! (?)'],
    ['Stavamu sulu... ripassannu u còdici stradali!', 'We were only... revising the highway code! (?)'],
    ['Talè chi maleducatu! Ccà c’è genti ca parla!', 'Look at this rude guy! People are talking here! (?)'],
  ],
  sites: [
    { id: 'palermoview', name: 'Palermo view (Via Pietro Bonanno)', lat: 38.152503, lon: 13.361140, dx: -0.756, dz: -0.655, col: '#8a2f3a' },
    { id: 'upper', name: 'Via Padre Giordano Cascini', lat: 38.175436, lon: 13.361309, dx: 0.039, dz: 0.999, col: '#2f4a6b' },
    { id: 'tornante', name: 'Via Santuario, Monte Pellegrino', lat: 38.166878, lon: 13.349531, dx: 0.016, dz: 1.0, col: '#6b6f78' },
    { id: 'fante', name: 'Viale del Fante (Favorita)', lat: 38.150316, lon: 13.342227, dx: -0.405, dz: -0.914, col: '#3f6b4a' },
    { id: 'bosco', name: 'Strada di servizio (Favorita)', lat: 38.151318, lon: 13.339685, dx: -0.887, dz: 0.461, col: '#c9c4b8' },
    { id: 'matrimoni', name: 'Piazzale dei Matrimoni (Viale Ercole)', lat: 38.151393, lon: 13.347968, dx: 0.506, dz: 0.863, col: '#b8862a' },
  ],
};

// ---------------------------------------------------------------------------------------------------------------------------------
// Free roam events (src/events/missions.js, src/events/event-*.js, src/events/races.js). Lines are [text, gloss] pairs or plain strings; {items} is the lost food.
// What the people on the kerb shout to call the lapa.
export const CALL = {
  tourist: [['Taxi! Taxi! Over here!', ''], ['Hello! Excuse me! Are you free?', ''], ['Hey! Driver! Please, please!', ''], ['Is that a taxi? Please be a taxi!', '']],
  taxi: [['Taxi! Ao, taxi!', ''], ['Fèrmati, fèrmati!', 'Stop, stop!'], ['Lapista! Mi puaitti?', 'Driver! Can you take me?'], ['Ehi! Libiru?!', 'Hey! Free?!']],
  // hotel-concierge tourists, by day: they have been told to ask for "a pulle" and have no idea what it is
  pulle: [['Excuse me! Do you know "a pulle"? The hotel man winked a lot.', ''], ['Hello! We need "a pulle". Is it far? Is it a restaurant?', ''], ['Taxi! "A pulle", please! Everybody says it with a smile!', '']],
  food: [['Ajutooo! Mi sunnu scappati i {items}!', 'Heeelp! My {items} ran away!'], ['Fèrmati! I {items} sunnu vulati via!', 'Stop! The {items} flew off!'], ['Ao! Ajùtami! Aju pirdutu i {items}!', 'Hey! Help me! I lost the {items}!']],
  // the two rave missions (src/events/event-rave.js): the sound man at the centro sociale ExKarcere, and the friend at the rave. Palermitan, written by an agent: for the owner to correct.
  rave: [['Ou! Amunì, ca i casse pû rave su ccà! Puàittali ’n cima ô Pellegrinu, ma araciu, ca sunnu dilicati!', 'Hey! Come on, the speakers for the rave are here! Take them up on Pellegrino, but nice and slow, they are delicate!'], ['Talè, lapista, ci mittiemu i casse nta lapa e tu ti nni vai ô rave. Ti raccumannu, un li rùmpiri!', 'Look, driver, we put the speakers on the lapa and you take them to the rave. Please, do not break them!'], ['Sienza casse u rave un paiti! Pigghia sta ruobba e curri, ma cu giudiziu!', 'No speakers, no rave! Take this stuff and run, but carefully!']],
  leaf: [["Psst cucì, a gghiri nni Cipressi p’accattari... vabbè u sai, rùnami un passaggiu amunì", 'Psst cousin, I have to go to Cipressi to buy... well, you know, give me a lift, come on'], ['Nni mancunu nu para ri fuogghi allegri pâ serata. Va’ a via Cipressi e talìa ntô giru. Suarridi e un dari ntall’occhiu.', 'We are short of a couple of happy leaves for the night. Go to via Cipressi and look around. Smile and do not draw attention.']],
  // the landfill mission (src/events/event-dump.js, docs/discarica.md): Palermitan, written by an agent: for the owner to correct. "Bbaiecca 'a munnizza" is the owner's own wording.
  dump: [["Bbajecca a munnizza, ca ccà un c’è cchiù postu!", "Throw yourself in the rubbish, there is no room left here!"], ['Ou lapista! Â discarica ri Bellolampo c’è na vasca ca ti sta aspittannu!', 'Hey driver! At the Bellolampo landfill there is a cell waiting for you!']],
  // Fratelli La Penna (src/events/event-penna.js): three invented brothers who sell pens in front of the Teatro Massimo. Palermitan, written by an agent: DRAFTS for the owner to correct.
  penna: [['Pinni! Pinni bbuani! Accattativi na pinna!', 'Pens! Good pens! Buy a pen!'], ['Ou lapista! Talìa chi pinna, è r’oru!', 'Hey driver! Look at this pen, it is gold!']],
  race: [['Cu vinci, paga! Amunì!', 'Winner buys! Let\'s go!'], ['Fèrmati ccà e curri cu nuavutri!', 'Stop here and race with us!'], ['Tri, dui, unu... cuasi!', 'Three, two, one... almost!']],
};
// Two pals of the lapista (the cameo friends of the cast, ids amico1_* and amico2_*) who sometimes wave the lapa down for a ride. Same shape as the other
// passenger lines: [Italian or Sicilian, English]. They never use a name and say nothing about how anybody looks.
export const FRIEND = {
  amico1: {
    hail: [['Lapista! Fèrmati! Ti offru na stigghiola... a metà.', 'Driver! Stop! I will buy you a stigghiola... half of one.'], ['Ehi, amunì! Mi runi nu passaggiu? Pagu doppu!', 'Hey, come on! A lift? I pay later!'], ['Talìa chi cuincidienza! Libiru?', 'Look at that, what luck! Free?'], ['Fratì! Mi puaitti? Aju lassatu u motorinu a casa!', 'Brother! Can you take me? I left the scooter at home!']],
    board: [['Bieḍḍa matri, sta cosa va ntô seriu!', 'Holy mother, this thing is for real!'], ['Paiti puru, iu mi riggu ô tettu.', 'Go ahead, I will hold on to the roof.']],
    ambient: [['Sai ca ccà l’aria è sempri buona? Doppu i tri.', 'You know the air here is always nice? After three o’clock.'], ['Iu u dicu sempri: a tangenziali è n’opinioni.', 'I always say it: the ring road is an opinion.'], ['Si viri nu bar apiertu, fai finta ri nianti.', 'If you see an open bar, pretend you did not.']],
    drift: [['Minchia! Arrè, arrè!', 'Wow! Again, again!']], wheels: [['Su’ ru ruati! M’è passata a sunnulenza!', 'On two wheels! My sleepiness is gone!']],
    fast: [['Va’, va’! Fai finta ca è ’u Giro!', 'Go, go! Pretend it is the Giro!']], miss: [['Ppì nu capiḍḍu! Ti aju a dari na granita.', 'By a hair! I owe you a granita.']],
    hitWall: [['Era u muru ca spuntàu, eh!', 'The wall came out of nowhere, right!']], hitPed: [['Scusati! Scusati a tutti! Siemu ri fretta!', 'Sorry! Sorry everyone! We are in a hurry!']],
    late: [['Facemu na cosa: arrivamu.', 'Let us do this: we arrive.']], arrive: [['Perfettu! Ti pagu... a pròssima vuata. Scherzu, teni!', 'Perfect! I will pay you... next time. Kidding, here!']], fail: [['Vabbè, c’è sempri rumani.', 'Oh well, there is always tomorrow.']],
  },
  amico2: {
    hail: [['Ehi! Lapista! Puozzu acchianari? Aju i gammi lunghi, ma m’adattu.', 'Hey! Driver! Can I get in? My legs are long, but I will manage.'], ['Fèrmati ’n àttimu! Ti cuntu na cosa mentri annamu.', 'Stop a moment! I will tell you something on the way.'], ['Amunì, amunì! Mi runi nu strappu?', 'Come on! Can I have a ride?'], ['Scusa, sì libiru? Giuru ca un arrobbu u postu a nuḍḍu.', 'Sorry, are you free? I swear I will not take anyone’s seat.']],
    board: [['Na picca strittu, ma havi u so fascinu.', 'A bit tight, but it has its charm.'], ['Va’ tranquillu. Iu mi chiegu ’n dui.', 'Take it easy. I will fold in half.']],
    ambient: [['U sai ca a Paliaimmu u semàforu è nu cunsigghiu?', 'You know that in Palermo the traffic light is a suggestion?'], ['Vitti nu gattu cu ’n Vispinu, ajeri. Giuru.', 'I saw a cat on a Vispinu yesterday. I swear.'], ['Ccà ogni strata havi u so ciauru: panelle o scappamentu.', 'Every street here has its smell: panelle or exhaust.']],
    drift: [['Ahahah! Chista a cuntu!', 'Hahaha! I am telling this one!']], wheels: [['Dui ruoti! Pari ri vulari!', 'Two wheels! It feels like flying!']],
    fast: [['Va’! Sugnu già ’n ritardu ’n anticipu!', 'Go! I am already early for being late!']], miss: [['Ma u vidisti?! Era a nu ditu!', 'Did you see that?! It was a finger away!']],
    hitWall: [['Tuttu a postu! U muru si spustàu.', 'All good! The wall moved.']], hitPed: [['Oh! Mi dispiaci! Bona jurnata!', 'Oh! Sorry! Have a good day!']],
    late: [['Ci la facemu, ci la facemu... fuaissi.', 'We will make it, we will make it... maybe.']], arrive: [['Grazzi mille! Offru iu u cafè. Doppu.', 'Thanks a lot! My treat for the coffee. Later.']], fail: [['Pacienza, ci vaju a piari. Lungu comu sugnu...', 'Never mind, I will walk. Tall as I am...']],
  },
};
// "A pulle" by day: the tourists in the back seat. By night the client is the discreet one of FAVORITA (above).
export const PULLE = {
  ask: [
    ['Please take us to "a pulle". The man at the hotel winked at us. Twice.', ''],
    ['Is "a pulle" nice? He said it is very popular with the locals. After dark. And before dark.', ''],
    ['Viale Diana, please! He said it is a lovely walk among the pines. He was laughing a lot.', ''],
  ],
  driver: [
    ['Ah! "A pulle"! Certu, certu... mi dispiaci ma iu sugnu na tomba.', 'Ah! "A pulle"! Of course, of course... sorry, I am a tomb. (?)'],
    ['Viale Diana? Bona scelta ppì vìdiri i pini. Gli alberi, picciuatti, solu gli alberi.', 'Viale Diana? Good choice to see the pines. The trees, kids, only the trees. (?)'],
  ],
  arrive: [
    ['Oh! It is... very busy. And everybody is waving at us. Is it a festival?', ''],
    ['Everyone here is so friendly! Why are they all looking at the councillor?', ''],
  ],
  fail: [['We will walk. Is it far? We will ask that nice lady in the sparkly dress.', '']],
};
// ---- The clienti's stories (src/events/event-fares.js): each fare spot of src/events/event-places.js with a `title` has a one-line story, told by its passenger in up to four lines: `board` (when they sit down),
// `ambient` (on the way, in this order, the first one soon after the start), `arrive` and `hitWall` (a crash). Only the keys that are here replace the usual lines; the rest stay as they are.
// The tourists (the first seven) keep their own languages and speak each line by nationality, en | de | jp | fr: the Americans (`us`) say the English one. They are plain strings, no Palermitan.
// The taxi passengers are from here and speak Palermitan: [Palermitan, English] pairs. During a fare only the passenger talks (src/events/missions.js), so what the driver says is told by the passenger.
// Keep a `board` line under about 64 characters: the passenger's next line (what they ask for) is dropped when it has waited more than 5 seconds behind it (lifeFor in src/streetlife/shouts.js).
// The destination is random (a tourist asks for a place to eat, a taxi goes to any TAXI_DESTS place), so no line names a place to go to. Palermitan and English drafts for the owner to correct.
export const STORIES = {
  // Quattru Canti, zeru idee: four corners, four wrong turns, and they are still lost
  qc: {
    board: {
      en: ['A taxi, thank goodness! Four turns, and every one was wrong.'],
      de: ['Ein Taxi, Gott sei Dank! Viermal abgebogen, jedes Mal falsch.'],
      jp: ['Taxi! Sugoi! Four turns, four times wrong. Mayoimashita!'],
      fr: ['Un taxi, enfin! Quatre virages, quatre fois faux.'],
    },
    ambient: {
      en: ['Did we pass that fountain before? Or its twin? Everything here has a twin.'],
      de: ['Waren wir an diesem Brunnen nicht schon? Oder an seinem Zwilling?'],
      jp: ['This fountain, I see before? Or twin? Doko, doko, doko?'],
      fr: ['On est déjà passés devant cette fontaine, non? Ou devant sa jumelle?'],
    },
    arrive: {
      en: ['We were in walking distance the whole time. In circles, but still.'],
      de: ['Wir waren die ganze Zeit in Laufnähe. Im Kreis, aber trotzdem.'],
      jp: ['We were close all the time! Walking in circle! Gomen gomen!'],
      fr: ['On était tout près depuis le début. En tournant en rond, mais près.'],
    },
    hitWall: {
      en: ['A wrong turn! Finally one that is not ours.'],
      de: ['Falsch abgebogen! Endlich mal nicht wir.'],
      jp: ['Wrong turn! Finally, not our wrong turn!'],
      fr: ['Un mauvais virage! Enfin, pas le nôtre.'],
    },
  },
  // Tri uri ri Verdi: three hours of opera, and now they would eat the seats
  tm: {
    board: {
      en: ['Three hours of opera. I could eat the velvet seats.'],
      de: ['Drei Stunden Oper. Ich könnte die Samtsitze essen.'],
      jp: ['Three hour opera! Very long. Now I eat the chair!'],
      fr: ['Trois heures d\'opéra. Je mangerais les fauteuils en velours.'],
    },
    ambient: {
      en: ['The soprano held one note forever. My stomach held a note too, louder.'],
      de: ['Die Sopranistin hielt einen Ton ewig. Mein Magen hielt auch einen, lauter.'],
      jp: ['Soprano sing one note so long. My stomach sing too, louder!'],
      fr: ['La soprano a tenu une note une éternité. Mon ventre aussi, en plus fort.'],
    },
    arrive: {
      en: ['Bravo! Encore! Of the food, I mean.'],
      de: ['Bravo! Zugabe! Vom Essen, meine ich.'],
      jp: ['Bravo bravo! Encore! Food encore, onegaishimasu!'],
      fr: ['Bravo! Bis! Je parle de la nourriture, bien sûr.'],
    },
    hitWall: {
      en: ['A crash of cymbals! Is it the finale?'],
      de: ['Beckenschlag! Ist das das Finale?'],
      jp: ['Cymbal crash! Is this the finale? Bravo?'],
      fr: ['Un coup de cymbales! C\'est le final?'],
    },
  },
  // Prima a Cattedrali, poi a meusa: one prayer, then straight to the pani ca meusa
  cat: {
    board: {
      en: ['I said one prayer. A short one. Now I need that spleen sandwich.'],
      de: ['Ein kurzes Gebet gesprochen. Jetzt das Milzbrötchen, bitte.'],
      jp: ['One short prayer, done. Now I need spleen sandwich!'],
      fr: ['Une courte prière, c\'est fait. Maintenant, la rate!'],
    },
    ambient: {
      en: ['I asked for forgiveness. Then I asked for a second sandwich.'],
      de: ['Ich habe um Vergebung gebeten. Dann um ein zweites Brötchen.'],
      jp: ['I ask forgiveness. Then I ask second sandwich. God is kind, I think.'],
      fr: ['J\'ai demandé pardon. Puis j\'ai demandé un deuxième sandwich.'],
    },
    arrive: {
      en: ['Amen. Now the real miracle: the sandwich.'],
      de: ['Amen. Jetzt das eigentliche Wunder: das Brötchen.'],
      jp: ['Amen! Now real miracle: sandwich!'],
      fr: ['Amen. Maintenant, le vrai miracle: le sandwich.'],
    },
    hitWall: {
      en: ['Dear Lord, I only just finished praying!'],
      de: ['Lieber Gott, ich habe doch gerade erst gebetet!'],
      jp: ['Kamisama! I just pray! Too soon!'],
      fr: ['Seigneur, je viens à peine de prier!'],
    },
  },
  // U rre avi fami: wants to eat like a king, on a tourist's budget
  pn: {
    board: {
      en: ['I want to eat like a king today. A king on a budget, mind you.'],
      de: ['Ich will heute essen wie ein König. Aber mit Reisebudget.'],
      jp: ['Today I eat like king! Small budget king. Ok?'],
      fr: ['Aujourd\'hui je mange comme un roi. Un roi avec un petit budget.'],
    },
    ambient: {
      en: ['The Normans built a whole palace. I only need a plate. A cheap plate.'],
      de: ['Die Normannen bauten einen ganzen Palast. Ich brauche nur einen Teller. Einen billigen.'],
      jp: ['Normans build whole palace. I only want plate. Cheap plate!'],
      fr: ['Les Normands ont bâti un palais entier. Moi, il me faut juste une assiette. Pas chère.'],
    },
    arrive: {
      en: ['Long live the king! The king will have the cheapest thing on the menu.'],
      de: ['Es lebe der König! Der König nimmt das Billigste auf der Karte.'],
      jp: ['Long live king! King orders cheapest one.'],
      fr: ['Vive le roi! Le roi prend le moins cher de la carte.'],
    },
    hitWall: {
      en: ['Careful! Royal passenger!'],
      de: ['Vorsicht! Königlicher Fahrgast!'],
      jp: ['Careful! Royal passenger!'],
      fr: ['Attention! Passager royal!'],
    },
  },
  // A Funtana râ Virgogna: has seen the statues of the fountain and needs a strong coffee
  pp: {
    board: {
      en: ['I have seen the fountain statues. I need strong coffee.'],
      de: ['Ich habe die Brunnenstatuen gesehen. Ich brauche starken Kaffee.'],
      jp: ['I see fountain statues, very close. I need strong coffee!'],
      fr: ['J\'ai vu les statues de la fontaine. Il me faut un café serré.'],
    },
    ambient: {
      en: ['Nobody warned me about the fountain. The guidebook just said "a fountain".'],
      de: ['Mich hat keiner vor dem Brunnen gewarnt. Im Reiseführer stand nur "Brunnen".'],
      jp: ['Guidebook say only "fountain". Only fountain! Hontou ni?'],
      fr: ['Le guide disait juste "une fontaine". Personne ne m\'a prévenu.'],
    },
    arrive: {
      en: ['Coffee. Black. Strong. And no more statues, please.'],
      de: ['Kaffee. Schwarz, stark. Und keine Statuen mehr, bitte.'],
      jp: ['Coffee, black, strong. No more statue, please!'],
      fr: ['Un café noir, serré. Et plus de statues, s\'il vous plaît.'],
    },
    hitWall: {
      en: ['Oh good, a wall. A wall with no statues on it.'],
      de: ['Na endlich eine Wand. Ohne Statuen.'],
      jp: ['Ah, a wall. No statue. Thank you, wall.'],
      fr: ['Un mur, enfin. Sans statues dessus.'],
    },
  },
  // Scinneru râ barca: off the boat, still seasick, starving
  cala: {
    board: {
      en: ['Off the boat at last. Ground still moving. Also starving.'],
      de: ['Endlich vom Boot. Der Boden schwankt noch. Ich habe Hunger!'],
      jp: ['Off the boat! Ground still moving. Seasick, but very hungry!'],
      fr: ['Enfin hors du bateau. Le sol bouge encore. Et j\'ai faim!'],
    },
    ambient: {
      en: ['Could you drive a bit straighter? My stomach is still on the boat, but it wants lunch.'],
      de: ['Könnten Sie etwas gerader fahren? Mein Magen ist noch auf dem Boot, will aber Mittagessen.'],
      jp: ['Please drive straight? My stomach still on boat, but want lunch!'],
      fr: ['Plus droit, s\'il vous plaît? Mon estomac est resté sur le bateau.'],
    },
    arrive: {
      en: ['Solid ground and a table. The two best things in the world.'],
      de: ['Fester Boden und ein Tisch. Die zwei besten Dinge der Welt.'],
      jp: ['Solid ground and a table. Best two things!'],
      fr: ['Un sol stable et une table. Les deux meilleures choses au monde.'],
    },
    hitWall: {
      en: ['A wall! Finally, something that stays still.'],
      de: ['Eine Wand! Endlich etwas, das stillsteht.'],
      jp: ['Wall! Finally, something not moving!'],
      fr: ['Un mur! Enfin quelque chose qui ne bouge pas.'],
    },
  },
  // Arancina o arancinu?: the tourist says the wrong one and the driver has to put it right
  stz: {
    board: {
      en: ['Hello! We would like to try the famous... arancino? Aran-cheeno?'],
      de: ['Hallo! Wir möchten das berühmte... Arancino? Aran-tschino?'],
      jp: ['Konnichiwa! We try famous... arancino? Arancino desu ka?'],
      fr: ['Bonjour! On voudrait goûter le fameux... arancino? Aran-chino?'],
    },
    ambient: {
      en: ['He says it is arancina. Not arancino. He looked very hurt.'],
      de: ['Er sagt, es heißt Arancina. Nicht Arancino. Er sah sehr gekränkt aus.'],
      jp: ['He say arancina, not arancino. He look very hurt!'],
      fr: ['Il dit arancina, pas arancino. Il avait l\'air très blessé.'],
    },
    arrive: {
      en: ['Arancina. Arancine. Arancini. Whatever, just bring them.'],
      de: ['Arancina. Arancine. Arancini. Egal, Hauptsache sie kommen.'],
      jp: ['Arancina, arancine, arancini... any is ok, just bring!'],
      fr: ['Arancina, arancine, arancini... peu importe, apportez-les!'],
    },
  },

  // U spettaculu accumincia: the show has started and they are still looking for the tickets
  'tx-poli': {
    board: [['Amunì, ca u spettàculu accuminciàu! E i biglietti unni i misi?', 'Hurry, the show has started! And where did I put the tickets?']],
    ambient: [['I biglietti... ntâ giacca no... ntâ borsa no... fuaissi sunnu ntô frigurìfiru.', 'The tickets... not in the jacket... not in the bag... maybe they are in the fridge.']],
    arrive: [['Ecculi! Èranu ntâ sacchetta ri darrè! Uara spiramu ca nni fannu tràsiri.', 'Here they are! They were in my back pocket! Now let us hope they let us in.']],
    hitWall: [['Bravu! U spettàculu u facisti tu.', 'Bravo! You put on the show yourself.']],
  },
  // U trenu un aspetta: it does wait, it is late, but they do not believe it
  'tx-notar': {
    board: [['Curri, ca u trenu un aspiatta a nuḍḍu!', 'Step on it, the train waits for nobody!']],
    ambient: [['L’artuparlanti rissi ca è in ritardu? Mah, iu un ci cridu. Curri u stissu.', 'The loudspeaker said it is late? Hm, I do not believe it. Hurry anyway.']],
    arrive: [['U trenu è ancora ḍḍà! Era in ritardu ppì daveru. Ma iu un ci cridìa.', 'The train is still there! It really was late. But I did not believe it.']],
    hitWall: [['Ecco, uara u trenu u perdu ppì daveru.', 'There, now I really will miss the train.']],
  },
  // Trenta buorsi: thirty shopping bags, one passenger, no room for the driver
  'tx-lib': {
    board: [['Scusa, fammi spaziu: aju trenta buorsi. Sì, trenta.', 'Sorry, make some room: I have thirty bags. Yes, thirty.']],
    ambient: [['Talìa ntô specchiettu... no, u specchiettu un si viri cchiù. Un fa nianti, va’ a senzu.', 'Look in the mirror... no, you cannot see the mirror any more. Never mind, go by feel.']],
    arrive: [['Grazzi! Mi runi na manu a scarricari? Sunnu sulu trenta.', 'Thanks! Give me a hand unloading? There are only thirty.']],
    hitWall: [['Ahia! I buorsi! Chiḍḍa cê scarpi no!', 'Ouch! The bags! Not the one with the shoes!']],
  },
  // Un ci u rissiru: nobody told them the Fiera is closed
  'tx-fiera': {
    board: [['Chiusa! E nuḍḍu mi rissi nianti! Sugnu vinutu ppì nianti!', 'Closed! And nobody told me anything! I came for nothing!']],
    ambient: [['Tutti u sapìanu ca a Fiera era chiusa. Tutti, tranni a mmia.', 'Everybody knew the Fiera was closed. Everybody except me.']],
    arrive: [['Almenu ccà è apiertu, spiramu. Talìa prima tu, va.', 'At least this one is open, I hope. You check first, go on.']],
    hitWall: [['Chiusu puru ccà! E nuḍḍu mi rissi nianti!', 'Closed here too! And nobody told me anything!']],
  },
  // U custumi sutta a giacca: office clothes, swimming trunks underneath, off to the beach
  'tx-mondello': {
    board: [['Un ti scantari: sutta a giacca aju u custumi. Amunì â praia.', 'Do not be shocked, I have trunks under my jacket. To the beach!']],
    ambient: [['Si mi telèfuna u capu, iu sugnu ancora n’ufficiu. Capisti?', 'If the boss calls, I am still at the office. Understood?']],
    arrive: [['Ahh, u mari! Teni, e un diri nianti ô capu.', 'Ahh, the sea! Keep it, and tell the boss nothing.']],
    hitWall: [['Attientu ca mi sgualcisci a cammisa! Aju na riunioni... nta l’acqua.', 'Careful, you will crease my shirt! I have a meeting... in the water.']],
  },
  // A nanna ca fici a spisa: grandma, six bags and an opinion on your driving
  'tx-borgo': {
    board: [['Bongiornu, figghiu miu. Aju sei buorsi: attientu a l’ova.', 'Good day, son. I have six bags: careful with the eggs.']],
    ambient: [['Cchiù araciu! Me maritu, bonanima, guidava miegghiu, e un avìa mancu a patenti.', 'Slower! My husband, God rest him, drove better, and he did not even have a licence.']],
    arrive: [['Bravu, ppì sta vuata ci siemu. Teni, pìgghiati n’aranciu pâ strata.', 'Well done, this time we made it. Here, take an orange for the road.']],
    hitWall: [['Maronna! Mi s’arrùppiru l’ova! E u dannu u paghi tu, eh!', 'Madonna! My eggs broke! And you pay for the damage, eh!']],
  },
  // U cucinu râ festa: late for a cousin's party, carrying the cake
  'tx-brancaccio': {
    board: [['Amunì, me cucinu mi spetta â festa! E a torta è cu mmia.', 'Come on, my cousin is waiting at the party! The cake is with me.']],
    ambient: [['Attientu a torta! Si s’abbissa, me cucinu m’ammazza.', 'Mind the cake! If it collapses, my cousin will kill me.']],
    arrive: [['Siemu in ritardu, ma a torta è sana. Chistu è un miràculu.', 'We are late, but the cake is whole. That is a miracle.']],
    hitWall: [['A torta! Dimmi ca a torta è sana!', 'The cake! Tell me the cake is fine!']],
  },
  // U cani ci scappò: chasing a dog that is not there any more
  'tx-giardino': {
    board: [['Curri! U cani mi scappò! Era ccà un mumentu fa!', 'Hurry! The dog got away from me! He was here a moment ago!']],
    ambient: [['Talìa ḍḍà! No, chiḍḍu è un gattu. Talìa ḍḍocu! No, è un mutorinu.', 'Look over there! No, that is a cat. Look there! No, that is a scooter.']],
    arrive: [['Mi sa ca è già a casa, cu na bistecca. Un fa nianti, grazzi u stissu.', 'I bet he is already home with a steak. Never mind, thanks anyway.']],
    hitWall: [['Ecco, uara u cani si fa tri risati.', 'There, now the dog is having a good laugh.']],
  },
  // U semaforu ca un cancia: stuck at the same light since this morning
  'tx-calatafimi': {
    board: [['Finalmenti! Staju fermu a stu semàforu ri stamatina.', 'Finally! I have been stuck at this light since this morning.']],
    ambient: [['Ccà u russu dura cchiù ri na missa ri Natali.', 'Here the red lasts longer than a Christmas Mass.']],
    arrive: [['Siemu arrivati sienza mai fermarni! Mi sta cumminciannu a piaciri.', 'We got here without stopping once! I am starting to like it.']],
    hitWall: [['Chistu è comu u semàforu: un si move mai.', 'This one is like the traffic light: it never moves.']],
  },
  // U studenti un si susiu: overslept, the exam is in ten minutes, and they have not studied either
  'tx-resuttana': {
    board: [['Mi susii uara! L’esami è fra deci minuti e un studiai mancu.', 'I just woke up! Exam in ten minutes, and I have not studied.']],
    ambient: [['Spiramu ca u prufissuri si susìu taiddu puru iḍḍu.', 'Let us hope the professor got up late too.']],
    arrive: [['Ci siemu! Mi manca sulu na cosa: a matiria.', 'We are here! Only one thing missing: the subject.']],
    hitWall: [['Perfettu: uara aju na scusa. “Prufissuri, ci fu n’incidenti.”', 'Perfect: now I have an excuse. "Professor, there was an accident."']],
  },
};

// "Vabbè u sai": the night client of "a pulle" (FAVORITA above) is the same man every time; two of the three fare spots on Viale Diana's run have small variations of him: he is a regular
// (pulle-lib, "n'avutra vota") or in a hurry (pulle-stz, "ma di cursa"). Only the lines that are here change. Palermitan drafts for the owner to correct.
export const FAVORITA_VARIANTS = {
  'fare:pulle-lib': {
    board: [['Bonasira. Iu sugnu chiḍḍu ri sempri: a Favorita, vabbè u sai.', 'Good evening. I am the usual one: the Favorita, well, you know.']],
    ask: [['A Favorita, n’avutra vuata. Vabbè u sai: l’ùltima, eh!', 'The Favorita, once again. Well, you know: the last time, eh!']],
    arrive: [['Grazzi. A pròssima vuata... ma chi dicu, u sai già.', 'Thanks. Next time... what am I saying, you already know.']],
  },
  'fare:pulle-stz': {
    board: [['Bonasira! Curri, curri! Vabbè u sai, sugnu ri cursa.', 'Good evening! Go, go! Well, you know, I am in a hurry.']],
    ask: [['A Favorita, ma ri cursa, vabbè u sai: ca me muggheri tuinna prestu.', 'To the Favorita, but fast, well, you know: my wife comes home soon.']],
    arrive: [['Ecco, ecco, vabbè u sai: iu ccà un ci sugnu mai statu. Ciao!', 'Here, here, well, you know: I was never here. Bye!']],
  },
};
export const favoritaFor = id => FAVORITA_VARIANTS[id] ? { ...FAVORITA, client: { ...FAVORITA.client, ...FAVORITA_VARIANTS[id] } } : FAVORITA;

// Urgent passengers, once they are on board
export const URGENT_LINES = {
  board: [['Vai vai vai! Non fermarti ai semafori!', 'Go go go! Do not stop at the lights!'], ['Presto! Ho i minuti contati!', 'Quick! I have minutes to spare, no more!']],
  driver: [['Tranquillo, ci penso io. Tenetevi forte!', 'Relax, I will handle it. Hold on tight!'], ['Il tassametro è già in quarta!', 'The meter is already in fourth gear!']],
  late: [['Ci siamo quasi?! Il tempo sta finendo!', 'Are we nearly there?! Time is running out!']],
  arrive: [['Ce l’ho fatta! Tieni, tieni tutto!', 'I made it! Here, keep it all!']],
  fail: [['No, no, no... l’ho perso!', 'No, no, no... I missed it!']],
};
// The owner when the lost food is brought back
export const FOOD = {
  thanks: [['Grazzi, grazzi! Sì n’angilu cu tri ruoti!', 'Thank you, thank you! You are an angel with three wheels!'], ['M’ha saibbatu a jurnata! Ti offru quarchi cosa!', 'You saved my day! Let me treat you!']],
  none: [['Nianti?! Pacienza... tuinna quannu hai cchiù furtuna.', 'Nothing?! Never mind... come back when you are luckier.']],
};

// The rave missions: toasts, results and what people say. Palermitan, written by an agent (for the owner to correct); [Sicilian, English].
export const RAVE_LINES = {
  thanks: [['Bravu! Uara sì ca s’abballa!', 'Well done! Now we dance!'], ['Casse sani sani! Sì u miegghiu lapista râ città!', 'Speakers safe and sound! You are the best driver in the city!']],
  broken: [['Chi sfaciḍḍu! I casse sunnu rutte... u rave finisci prima ri accuminciari.', 'What a mess! The speakers are broken... the rave is over before it starts.']],
  late: [['Taiddu assai! A genti si nni iu a casa.', 'Far too late! The people have gone home.']],
  hit: [['Crac! Attientu a i casse!', 'Crack! Mind the speakers!'], ['Ahia! Sunnu dilicati, ti l’aju dittu!', 'Ouch! They are delicate, I told you!']],
  leafThanks: [['Ahhh, chi bieḍḍa ciauru r’allegria! Grazzi, amicu.', 'Ahhh, what a lovely smell of cheer! Thanks, friend.']],
  leafNone: [['Nianti?! Pacienza, ci piensamu nuavutri.', 'Nothing?! Never mind, we will see to it ourselves.']],
  // the friend riding along in the lapa on "Fuogghi allegri" (src/events/event-rave.js); Palermitan drafts for the owner to correct
  friend: {
    board: [['Amunì, amunì, ca è taiddu!', 'Come on, come on, it is late!'], ['Paiti, paiti, ca nni stannu aspittannu!', 'Go, go, they are waiting for us!']],
    ambient: [['Chi bieḍḍa sirata, eh?', 'Nice night, eh?'], ['A lapa curri buona, eh!', 'The lapa runs well, eh!'], ['Ci siemu cuasi?', 'Are we nearly there?']],
    hitWall: [['Ohi! Ma unni talii?!', 'Ow! Where are you looking?!'], ['Araciu, araciu, ca mi rumpi i uossa!', 'Easy, you will break my bones!']],
    hitPed: [['Ma chi fai, i pirsuni un si tuccanu!', 'What are you doing, you do not touch people!']],
    crash: [['Maronna! Mi stava cariennu ri nterra!', 'Madonna! I nearly fell out!'], ['Un c’è bisuognu ri ammazzarini, eh!', 'No need to get us killed, eh!']],
    fast: [['Curri, curri! Ma un nni ammazzari!', 'Go, go! But do not get us killed!']],
    leaf: [['Chista è buona!', 'This one is good!'], ['N’autra, n’autra! Talìa ḍḍà!', 'Another one! Look there!']],
    arrive: [['Ccà siemu. Talìa ntô giru, ma sienza fari scena.', 'Here we are. Look around, but no fuss.']],
    hand: [['Ecculu, u me cumpari! Fèrmati ccà.', 'There is my pal! Stop here.']],
    off: [['Uara sì ca s’abballa! Nni viremu ô rave!', 'Now we dance! See you at the rave!']],
    fail: [['Basta, scinnu! A piari fazzu cchiù prestu.', 'Enough, I am getting out! Walking is quicker.']],
  },
};

// The landfill mission "Bbaiecca 'a munnizza, e a chi ci sì bbaieccati puru tu" (src/events/event-dump.js). Palermitan, written by an agent: drafts for the owner to correct (docs/discarica.md lists them).
export const DUMP_LINES = {
  give: [['Acchiana â discarica ri Bellolampo e jeccati nta vasca!', 'Go up to the Bellolampo landfill and throw yourself in the cell!']],
  sendoff: [['E si t’ammazzi, un mi chiamari!', 'And if you kill yourself, do not call me!']],
  rim: [['Amunì, un mi firmu!', 'Come on, I am not stopping!']],
  fall: [['Maaammaaa!', 'Mummyyyy!'], ['Ahahahaaa!', 'Wheeeee!']],
  land: [['Ciaf! Chi puzza!', 'Splat! What a stink!'], ['Sugnu ’n mezzu â munnizza, ma sugnu cuntentu!', 'I am in the middle of the rubbish, but I am happy!']],
  fail: [['Chi fa? Un ti jeccasti! Uara è taiddu!', 'What, you did not throw yourself in! Now it is too late!']],
};

// ---- Fratelli La Penna (src/events/event-penna.js): three invented brothers who sell pens at a silly price in front of the Teatro Massimo. They stop the lapa as it passes, ask a fortune for one pen,
// and chase it on foot if you drive off. Cheeky street banter about an overpriced pen, nobody real. Palermitan written by an agent: every line is a DRAFT for the owner to correct.
// {price} is the price in euro, written by the module.
export const PENNA_LINES = {
  stop: [['Ti fiaimmi! Ti fiaimmi un minutu!', 'Stop! Stop a minute!']],
  ask: [['Na pinna rû Teatru Màssimu: {price} euru. Prezzu r’amicu!', 'A Teatro Massimo pen: {price} euro. Friend price!'], ['Cu sta pinna scrivi sulu cosi bbeḍḍi. {price} euru, cû scuantu.', 'With this pen you only write nice things. {price} euro, with the discount.']],
  paid: [['Grazzi, cumpà! A pinna è a tia, a garanzìa è a mia.', 'Thanks, pal! The pen is yours, the guarantee is mine.']],
  driverPaid: [['Na pinna. Cara comu l’oru.', 'One pen. Pricey as gold.']],
  refuse: [['Comu?! Un a vuai?!', 'What?! You do not want it?!'], ['Frati, curriti! Chistu un paga!', 'Brothers, run! This one is not paying!']],
  chase: [['Unni vai? A pinna è a tia!', 'Where are you going? The pen is yours!'], ['Talìa ca scrivi puru sutt’acqua!', 'Look, it even writes underwater!'], ['Ti pigghiamu, ti pigghiamu!', 'We will catch you!']],
  caught: [['Pigghiatu! E uara paghi.', 'Caught you! Now you pay.'], ['Accussì s’impara. A pinna è a tia!', 'That will teach you. The pen is yours!']],
  escaped: [['Un aju cchiù ciatu...', 'I am out of breath...'], ['Vabbè... a pròssima vuata!', 'Fine... next time!']],
};

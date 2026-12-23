import { installImpacts, beginImpactFrame } from './walls/street-impact.js';
import { rayMeets } from './core/ray-grid.js';
import { clearsOnFoot } from './walls/clearance.js';
import { footTakeoff, FOOT_GRAVITY, NORMAL_JUMP } from './player/foot-jump.js';
import { vehicleTypeForStreetModel } from './online/street-codes.js';
import { cassaroContact } from './render/cassaro.js';
import './diag/gl-recorder.js';   // first of all: with ?glrec it wraps the WebGL contexts before any is made (it does nothing without the parameter)
import { canvasStats } from './diag/canvas-tally.js';   // first of all: notes every canvas, for the ?coords box
import { onViewport } from './core/viewport.js';
import { LPC_PX, LPC_GROUND } from '../assets/peds/lpc/cast.js';   // the crowd's scale: the player on foot is drawn at it too
import { prewarmAudio } from './audio/audio-recover.js';   // first: wraps AudioContext so every context the game makes is resumed when the page comes back (phones)
import { SHADE, CHUNKS0 } from './render/shading.js';   // cheaper shader chunks, before anything compiles (src/render/shading.js)
import './render/grade.js';   // the colour grade, folded into the tone mapping before anything compiles (src/render/grade.js; ?grade=off to compare)
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { PLACE_STREETS } from './roads/place-streets.js';
import { D, FLOOR, LAT0, LON0, KX, KZ, proj, HAS_NEAR, NEAR, nearH, farH, inNear, groundY,
  Buf, pairs, signedArea, triUp, fillPoly, canvasTex, rnd, speckle, setCanvasRenderer } from './core/core.js';
import { hooks, typing } from './core/core.js';
import { T } from './core/lang.js';   // one language at a time (src/core/lang.js)
import { buildStreets, CURB } from './roads/streets.js'; // street building moved out of main.js so world tiles reuse it
import { createWorld } from './city/world.js';
import { buildPortYard } from './city/port-yard.js';   // the shipyard cranes, the hull in dock and the empty dock's walls, seen from far (src/city/port-yard.js)
import { buildSkyline } from './city/skyline.js';   // pylons, chimneys and a water tower seen from far (src/city/skyline.js)
import { buildBuildings, primeAtlas } from './buildings/buildings.js';
import { askFirstView, dropEarly } from './city/early.js';
import { buildProps, parked, warmStreetProps } from './props/props.js';
import { createSignageEngine } from './signage/index.js';
import { checkParking, parkingBakeStats, recordParking, setParkingBake } from './signage/parking.js';
import { wallBakeStats } from './walls/wall-place.js';   // (the walls' bake is loaded with the world's manifest, src/city/world.js)
import { prepareLandmarks } from './landmarks/landmarks.js';   // the centro landmarks themselves are built by the streamer (world.js, CENTRO_LANDMARKS)
import { buildContext } from './city/context.js';
import { renderTrial } from './services/render-trial.js';
import { transientDepth } from './render/frame-depth.js';
import { QUALITY, setupMobile } from './ui/mobile.js';
import { createVehicle, GARAGE_FOOTPRINTS } from './player/vehicle.js';
import { COAST_V } from './player/vehicle-coast.js';
import { driver } from './garage/driver.js';
import { localDriver } from './player/local-driver.js';
import { setupUI } from './ui/ui.js';
import { onPress } from './ui/press.js';   // in-game buttons act on the press
import { setupGamepad } from './ui/gamepad.js';   // a controller drives and navigates everything (src/ui/gamepad.js)
import { createTraffic } from './traffic/traffic.js';
import { modelsAhead } from './traffic/model-set.js';
import { footBox, collideFootTraffic, FOOT_RADIUS } from './player/foot-collisions.js';
import { createVehiclePrompt } from './ui/vehicle-prompt.js';
import { resolveParkedContact } from './player/vehicle-contact.js';
import { createPedestrians } from './streetlife/pedestrians.js';
import { createSlap } from './sciarra/slap.js';
import { createBrawl } from './sciarra/brawl.js';
import { strikeHooks } from './jobs/civic-hook.js';   // the civic offenders and the steamed-up cars take the slap before the crowd (src/jobs/job-civic.js, src/jobs/job-foot.js)
import { createSfida } from './sciarra/sfida.js';   // the turn-based street duel, step 1: only the ?sfida test link opens one (design: https://claude.ai/artifact/Bwr7ftL14HpgNgP6Q4WL1r)
import { nearAlbero, QUIET_R } from './landmarks/albero-falcone.js';
// the Cafuḍḍa stays off the Albero Falcone: a slap reaches 2.5 m, so it is off a little past the quiet circle, and the storm further still, so nothing inside it is ever hit
const SLAP_OFF = QUIET_R + 2.5;
import { createTrains } from './landmarks/trains.js';
import { createDancers } from './streetlife/dancers.js';
import { createDancehall } from './streetlife/dancehall.js';
import { createMissions } from './events/missions.js';
import { createWarm } from './render/warm.js';   // shader programs linked before the first draw that needs them (src/render/warm.js)
import { setupSpisa } from './spisa/street.js';
import { createInteriors } from './streetlife/interiors.js';
import { createDrunk } from './streetlife/drunk.js';   // a drink at a pub's door or at the rave: the screen wobbles (src/streetlife/drunk.js)
import { createShouts } from './streetlife/shouts.js';
import { createAmbience } from './audio/ambience.js';   // rain, the scirocco, the sea, gulls, cicadas, crickets, bells, trams and hooves
import { createFootSound } from './audio/foot-sound.js';   // steps, landings and the vehicle's door
import { setSfxSource, sfx } from './audio/sfx.js';   // the game's short sounds and beds, on the radio's AudioContext
import { createCityAudio } from './audio/city-audio.js';   // traffic noise, horns, l'arrotino, the market voices
import { createMarkets } from './streetlife/markets.js';   // Ballaro, the Vucciria and the Capo as living markets: stall lines along the real streets, awnings, crates, vendors
import { createCloudSave } from './services/cloud-save.js';   // progress saved to the server by itself, restored with a code (Options)
import { createRamps } from './roads/ramps.js';   // ramps and a car transporter trailer in the streets: the lapa leaves the ground from them (src/player/vehicle-sphere.js)
import { createCarrettoProp } from './traffic/carretto.js';   // the painted Sicilian cart that stands near the Cattedrale and the Quattro Canti
import { createStadium } from './stadium/stadium.js';   // the Barbera's crowd cheers while the lapa is on the pitch
import { createRoadWear } from './roads/roadwear.js';
import { createHorn } from './player/horn.js';
import { createSuca } from './progress/suca.js'; // SUCA wall tags to collect (src/progress/suca.js)
import { createGoals } from './progress/goals.js';   // everything there is to do, with its prize (src/progress/goals.js)
import { createTapes } from './progress/tapes.js'; // cassette tapes to collect, each plays a Short (src/progress/tapes.js)
import { createSea, SEA_Y } from './environment/sea.js';
import { createRadio } from './audio/radio.js';
import { POI_SPOTS } from './streetlife/pub-places.js';
import { createCoords } from './diag/coords.js'; // ?coords or Options: position on screen for bug reports (src/diag/coords.js)
import { createBoostChip } from './ui/boost-chip.js';   // the countdown of the push after a good mission (src/ui/boost-chip.js)
import { createWalletHud } from './ui/wallet-hud.js'; // the money you hold, always on the street (src/ui/wallet-hud.js)
import { garage as wallet } from './garage/garage.js';
import { createHitPop } from './progress/hit-pop.js'; // the reward floating up from the hit point (src/progress/hit-pop.js)
import { createHitPay } from './progress/hit-pay.js'; // a few cents for a person knocked over or a car sent flying (src/progress/hit-pay.js, numbers in src/progress/economy.js)
import { watchVersion } from './services/version.js'; // "new version" button on the title screen (src/services/version.js)
import { createPerf, frameCheck } from './render/perf.js';
import { createClouds } from './environment/clouds.js';   // 3D fair-weather cumulus round the camera, one draw (src/environment/clouds.js)
import { treeWind } from './props/tree-detail.js'; // the wind clock of the tree crowns and leaf cards
import { createWindLitter } from './environment/wind-litter.js';   // cartaccia, newspapers and dry leaves blown about round the player
import { createDayNight } from './environment/daynight.js'; // day/night cycle: sun, sky, fog, lamps, windows, headlights (src/environment/daynight.js)
import { createWeather, WX } from './environment/weather.js';   // the day's weather: clear, cumulus, overcast, scirocco, rain (src/environment/weather.js), stepped by the day/night cycle
import { arrival } from './guide/arrival.js';
import { mobileSeller } from './spisa/shops.js';
import { createMinimap } from './ui/minimap.js';
import { createMapPin } from './guide/map-pin.js';   // the player's own pin and Pòrtami ddà (src/guide/map-pin.js) // round minimap, per-tile pieces (src/ui/minimap.js)
import { zone } from './ui/hud.js'; // the HUD's zones: one place for each kind of message (src/ui/hud.js)
import { watchWorldRecovery } from './render/world-recovery.js';
import { createEnvPrograms } from './render/env-programs.js';
import { UNSEEN } from './render/lodfade.js';
import { createProgramGate } from './render/programs-ready.js';   // nothing is drawn behind the loading screen while a shader it needs is still being linked
import { watchGlContext } from './render/glcontext.js';
import { field } from './services/field.js';
import { createFrameProbe } from './services/frame-probe.js';
import { createPlayLog } from './services/playlog.js'; // anonymous play and performance counts to our own service, off until src/services/playlog-url.js has an address (src/services/playlog.js)
import { townAt } from './city/districts.js';   // (?rec names the district a stutter happened in)
import { areaAt } from './city/danger.js';
import { createLeanEngine, cutoutsLast } from './render/engine-lean.js'; // street-canyon culling, cached shadow map (docs/PERF-ENGINE.md); ?engine=off for comparing
import { setTreeFocus } from './props/tree-detail.js';   // trees right at the lens or between the camera and the lapa fade (the owner, 8 Dec 2026)

// Neighbourhoods for the start picker's second tab: OSM place=suburb/neighbourhood/quarter nodes inside the comune
// (plus Noce and Zisa from Nominatim, which have no place node).
const QUARTIERI = [
  ['Albergheria', 38.111251, 13.358334], ['Il Capo', 38.117661, 13.355602], ['Kalsa', 38.115137, 13.367461], ['La Loggia', 38.119866, 13.364662],
  ['Olivuzza', 38.120092, 13.342101], ['Zisa', 38.1161147, 13.3411786], ['Noce', 38.1219509, 13.3334578], ['Altarello', 38.110381, 13.324993],
  ['Baida', 38.114102, 13.297628], ['Boccadifalco', 38.108972, 13.306518], ['Borgo Nuovo', 38.129106, 13.294677], ['Bellolampo', 38.137249, 13.273214],
  ['Passo di Rigano', 38.126318, 13.313429], ['Uditore', 38.132088, 13.325215], ['Cruillas', 38.143188, 13.320218], ['Inserra', 38.153439, 13.301051],
  ['Quartiere Matteotti', 38.141886, 13.342916], ['Resuttana', 38.154198, 13.333469], ['San Lorenzo', 38.160828, 13.325925], ['Patti', 38.171209, 13.319675],
  ['Pallavicino', 38.172533, 13.327618], ['Cardillo', 38.174603, 13.299546], ['Zen', 38.180561, 13.317062], ['Tommaso Natale', 38.190099, 13.287014],
  ['Sferracavallo', 38.198467, 13.277152], ['Partanna', 38.196114, 13.310577], ['Mondello', 38.206214, 13.324552], ['Valdesi', 38.196173, 13.330951],
  ['Addaura', 38.188966, 13.351365], ['Vergine Maria', 38.165799, 13.367677], ['Arenella', 38.152782, 13.375014], ['Acquasanta', 38.145398, 13.367408],
  ['Villaggio Santa Rosalia', 38.09855, 13.350514], ['Pagliarelli', 38.089992, 13.331153], ['Villagrazia', 38.077792, 13.335862], ['Molara', 38.08161, 13.310733],
  ['Falsomiele', 38.089746, 13.357153], ['Chiavelli', 38.082498, 13.368055], ['Guadagna', 38.098424, 13.368817], ['Settecannoli', 38.10056, 13.38309],
  ['Romagnolo', 38.104641, 13.388605], ['Brancaccio', 38.095578, 13.383682], ['Ciaculli', 38.078302, 13.401197], ['Roccella', 38.092384, 13.410641],
  ['Bandita', 38.097383, 13.416877], ['Acqua dei Corsari', 38.091611, 13.430685], ['Pomara', 38.084645, 13.43419], ['Croce Verde', 38.069522, 13.417503],
  ['Monte Pellegrino', 38.1600, 13.3545], ['Parco della Favorita', 38.1620, 13.3330], ['Politeama / Libertà', 38.1315, 13.3520], // groupings for the start picker (no OSM place node of their own)
  // The towns around Palermo that have tiles (the bake box, docs/TILES.md). Each group sits on its start point below, a road vertex of the world tiles.
  ['Isola delle Femmine', 38.1964148, 13.248103],
  ['Monreale', 38.0821593, 13.2909174], ['Villabate', 38.0779382, 13.441592],
  // Quartieri players asked for by name that have no OSM place node (Nominatim street positions near their centres, 2026-12-07): the CEP is San Giovanni Apostolo
  ['CEP', 38.1343635, 13.309708], ['Sperone', 38.0987657, 13.4048986], ['Bonagia', 38.08217, 13.3570882], ['Borgo Vecchio', 38.1282784, 13.3585433],
  ['Malaspina', 38.1262311, 13.3449665], ['Santa Maria di Gesù', 38.0832869, 13.3796983],
];

const SPOTS = [
  ['Quattro Canti', 38.115684, 13.361460], // the crossing itself (17.5 m E of the projection origin)
  ['Teatro Massimo', 38.1199, 13.3573],
  ['Cattedrale', 38.1146, 13.3558],
  ['Palazzo dei Normanni', 38.1112, 13.3540],
  ['Piazza Pretoria', 38.1151, 13.3622],
  ['La Cala', 38.1203, 13.3676],
  ['Stazione Centrale', 38.1092, 13.3655],
  // More starting points (Nominatim/OSM positions). Keys 1-7 reach the first seven; the start picker lists all. A 4th item names the picker's group when the nearest quartiere centre is not the right one.
  ['Vucciria (Piazza Garraffello)', 38.1179401, 13.3649292],
  ['Piazza Marina', 38.1177752, 13.3686382],
  ['Mercato del Capo', 38.1186189, 13.3540701],
  ['Piazza Bellini', 38.1149189, 13.3625335],
  ['Piazza San Domenico', 38.1188139, 13.3629446],
  // outside the centro (Nominatim positions)
  ['Politeama (Piazza Ruggero Settimo)', 38.1247846, 13.3559943, 'Politeama / Libertà'],
  ['Via della Libertà', 38.1387821, 13.3465045, 'Politeama / Libertà'],
  ['Porta Felice e Foro Italico', 38.1196317, 13.3715234],   // on the Foro Italico in front of the gate (the old point was on the road between its two piers: the lapa stood inside them, the camera in the stone)
  ['Stadio Renzo Barbera', 38.1528194, 13.3420112],
  ['La Favorita (Palazzina Cinese)', 38.1667781, 13.3303513],
  ['Santuario di Santa Rosalia', 38.1680111, 13.3518430],
  ['Mondello (la piazza)', 38.2077898, 13.3266288],
  ['Castello Utveggio', 38.1520766, 13.3556805],
  ['Castello della Zisa', 38.1161147, 13.3411786],
  ['La Cuba (Corso Calatafimi)', 38.1080214, 13.3425349],
  ['Villa Giulia e Orto Botanico', 38.1134959, 13.3756082],
  ['Ponte dell\'Ammiraglio', 38.1051828, 13.3750044],
  ['Tonnara Florio (Arenella)', 38.1516884, 13.3744234],
  ['Giardino Inglese', 38.1312509, 13.3522947, 'Politeama / Libertà'],
  ['Fiera del Mediterraneo', 38.1445037, 13.3565490],
  ['Piazza Leoni (ingresso Favorita)', 38.1468260, 13.3433865],
  ['Piazza Sant\'Anna', 38.1149181, 13.3651434],
  ['Stazione Notarbartolo', 38.1315626, 13.3408256],
  // Starts near the secrets and vendors that have no pin of their own (the parked cars at night, the Ballarò and Noce corners, the Ponte Corleone). Each sits on a road vertex 20 to 45 m from what it leads to, with the lapa facing it when the road allows. Street names from the world tiles.
  ['Via Pietro Bonanno (Monte Pellegrino)', 38.152401, 13.361362, 'Monte Pellegrino'],
  ['Via Padre Giordano Cascini (Monte Pellegrino)', 38.17508, 13.361156, 'Monte Pellegrino'],
  ['Via Santuario (Monte Pellegrino)', 38.167059, 13.349603],
  ['Viale del Fante (Favorita)', 38.149991, 13.342344, 'Resuttana'],
  ['Via Antonino Cassarà', 38.151452, 13.339932],
  ['Viale Ercole (Favorita)', 38.151714, 13.347661, 'Parco della Favorita'],
  ['Piazza Ballarò', 38.1113556, 13.3615778],
  ['Piazza Noce', 38.1219451, 13.3329544],
  ['Ponte Corleone (Viale Regione Siciliana)', 38.090479, 13.343314],
];
SPOTS.push(...POI_SPOTS); // points of interest from the pubs work (Piazza Magione), src/streetlife/pub-places.js
// One start in each town around Palermo, on a named drivable road of the world tiles (the street names are the tiles' own), after the points above so no earlier number moves.
SPOTS.push(
  ['Bellolampo (Via Bellolampo)', 38.1365876, 13.2718908],
  ['Isola delle Femmine (Via Giuseppe Garibaldi)', 38.1964148, 13.248103],
  ['Monreale (Via Roma)', 38.0821593, 13.2909174],
  ['Villabate (Corso Vittorio Emanuele)', 38.0779382, 13.441592],
);
SPOTS.push(['Discarica di Bellolampo (la strada di servizio)', 38.1448135, 13.2798741]);   // the bend of the service road where the track to the pit of the landfill mission leaves it (src/events/event-places.js DUMP)
// One start in each neighbourhood of the start picker that had none within 1.2 km, on a named drivable road vertex of the world tiles close to its centre (the street names are the tiles' own), after the points above so no earlier number moves.
SPOTS.push(
  ['Altarello (Via Altarello)', 38.1098859, 13.3248704],
  ['Baida (Piazza Baida)', 38.1141604, 13.2963169],
  ['Boccadifalco (Via Boccadifalco)', 38.1085425, 13.3069445],
  ['Borgo Nuovo (Largo Cefalù)', 38.1284122, 13.294925],
  ['Passo di Rigano (Via Casalini)', 38.1262121, 13.3134949],
  ['Uditore (Via Uditore)', 38.1315206, 13.3241602],
  ['Cruillas (Via Andrea D\'Antoni)', 38.142608, 13.3200064],
  ['Inserra (Via Inserra)', 38.1535995, 13.3011854],
  ['Cardillo (Via Luigi Di Barca)', 38.1746037, 13.3003051],
  ['Zen (Via Senocrate di Agrigento)', 38.180919, 13.317007],
  ['Tommaso Natale (Piazza Tommaso Natale)', 38.1895756, 13.2867191],
  ['Partanna (Via Partanna Mondello)', 38.1963279, 13.3108231],
  ['Valdesi (Piazza Valdesi)', 38.1969141, 13.3320944],   // the owner, 3 Dec: in the square in front of U Barettu (the granita kiosk), on the piazza's ring
  ['Addaura (Lungomare Cristoforo Colombo)', 38.1886384, 13.3514601],
  ['Villagrazia (Via Agnetta)', 38.0785335, 13.3355221],
  ['Molara (Via Molara)', 38.0813469, 13.310532],
  ['Falsomiele (Largo Emilio Segre)', 38.0895485, 13.3571233],
  ['Chiavelli (Via Belmonte Chiavelli)', 38.0826406, 13.3679645],
  ['Brancaccio (Via Brancaccio)', 38.0952785, 13.3833271],
  ['Ciaculli (Via Ciaculli)', 38.0786447, 13.4014871],
  ['Roccella (Corso dei Mille)', 38.0921141, 13.4110643],
  ['Bandita (Via Bandita)', 38.0975365, 13.4167253],
  ['Acqua dei Corsari (Via Corselli ai Corsari)', 38.0918427, 13.4303969],
  ['Croce Verde (Via Ciaculli)', 38.0695557, 13.4175119],
);
SPOTS.push(['Albero Falcone (Via Notarbartolo)', 38.132688, 13.3457466], ["Ulivo di via D'Amelio", 38.1430985, 13.3548153]);   // the two memorial trees (Manny, 6 Dec: fast travel to both): the nearest point of the street in front of each (src/landmarks/albero-falcone.js)
// More neighbourhood pins (a player asked for "il CEP", 2026-12-07): the quartieri above that still had no pin of their own, and a few spots people name. Nominatim/OSM positions
// on a street or square; the start snaps to the nearest road. After the points above so no earlier number moves.
SPOTS.push(
  ['CEP (Via Filippo Paladini)', 38.1343635, 13.309708, 'CEP'],
  ['Sperone (Via Sperone)', 38.0987657, 13.4048986, 'Sperone'],
  ['Bonagia (Via dell\'Antilope)', 38.08217, 13.3570882, 'Bonagia'],
  ['Borgo Vecchio (Piazza Borgo Vecchio)', 38.1282784, 13.3585433, 'Borgo Vecchio'],
  ['Malaspina (Via Malaspina)', 38.1262311, 13.3449665, 'Malaspina'],
  ['Santa Maria di Gesù', 38.0832869, 13.3796983, 'Santa Maria di Gesù'],
  ['Sferracavallo (Piazza Sferracavallo)', 38.1982151, 13.276741, 'Sferracavallo'],
  ['Vergine Maria (Via Bordonaro)', 38.16538618, 13.36892133, 'Vergine Maria'],
  ['Acquasanta', 38.1453985, 13.3674078, 'Acquasanta'],
  ['San Lorenzo (Stazione San Lorenzo Colli)', 38.1627654, 13.3167936, 'San Lorenzo'],
  ['Pallavicino', 38.1725334, 13.3276181, 'Pallavicino'],
  ['Palasport Fondo Patti', 38.1914062, 13.3177749],
  ['Sampolo (Via Sampolo)', 38.1380508, 13.3533918, 'Quartiere Matteotti'],
  ['Villaggio Santa Rosalia (Piazza Montegrappa)', 38.1026193, 13.3522629, 'Villaggio Santa Rosalia'],
  ['Villa Tasca', 38.0994289, 13.3290336],
  ['Pagliarelli', 38.0899919, 13.3311531, 'Pagliarelli'],
  ['Guadagna', 38.0984238, 13.3688168, 'Guadagna'],
  ['Castello di Maredolce', 38.0923753, 13.387409, 'Settecannoli'],
  ['Romagnolo', 38.1046408, 13.3886051, 'Romagnolo'],
  ['Pomara', 38.0846449, 13.4341895, 'Pomara'],
);
// The university campus (the owner, 8 Dec 2026: a pin to teleport to). Viale delle Scienze beside Edificio 7; the start snaps to the nearest road, like every pin above, so the point
// is the campus entrance on the street. Named as the campus jobs and the lap races call it (src/progress/goals.js, src/events/races.js: "l'università", Viale delle Scienze). After the points above so no earlier number moves.
SPOTS.push(['Università (Viale delle Scienze)', 38.104552, 13.349332]);

// ---------- renderer / scene ----------
const canvas = document.getElementById('view');
// The browser composites this canvas under the HUD every frame. An opaque canvas is laid down without blending and nothing behind it is drawn; a canvas with alpha is blended over the page's background, all of it.
// three asks for alpha: true whatever it is given (and keeps the picture opaque with a clear alpha of 1), so the context is made here, with the attributes three would ask for but alpha, and handed to it.
// In the address: ?ctx=old is three's own context as before, for comparing; ?ctx=desync (desynchronized), ?ctx=hp and ?ctx=lp (powerPreference high-performance, low-power) are for measuring only. docs/PERF.md
const ctxQ = (new URLSearchParams(location.search).get('ctx') || '').split(','), aaQ = new URLSearchParams(location.search).get('aa'), antialias = aaQ === '1';   // no MSAA on any device (measured 1 to 2.5 ms a frame on a phone); ?aa=1 turns it on, for comparison
const context = ctxQ.includes('old') ? null : canvas.getContext('webgl2', { alpha: false, depth: true, stencil: false, antialias, premultipliedAlpha: true, preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: false,
  powerPreference: ctxQ.includes('hp') ? 'high-performance' : ctxQ.includes('lp') ? 'low-power' : 'default', desynchronized: ctxQ.includes('desync') });
// No 3D at all: the browser has blocked WebGL for the site (after the graphics chip crashed or reset once, Chrome says "Web page caused context loss and was blocked"
// until it is restarted) or the device has none. The loading screen says what to do instead of hanging.
function noWebGL(e) {
  field?.stage('error');
  const el = document.getElementById('loading'), it = !/^en/i.test(navigator.language || '');
  if (el) el.innerHTML = `<div style="max-width:min(88vw,560px);text-align:center;line-height:1.35;text-transform:none;letter-spacing:0;color:#fff">${it
    ? '<b style="font-size:1.2em">Il browser ha bloccato la grafica 3D</b><br><br>Chiudi del tutto il browser (tutte le finestre, o chiudi l\'app) e riaprilo, poi torna su palermo-drive.it.'
    : '<b style="font-size:1.2em">Your browser has blocked 3D graphics</b><br><br>Close the browser completely (every window, or quit the app), reopen it and come back to palermo-drive.it.'}</div>`;
  throw e;
}
let renderer;
try { renderer = new THREE.WebGLRenderer(context ? { canvas, context, antialias } : { canvas, antialias }); }   // no WebGL 2: three says so itself
catch (e) { noWebGL(e); }
field?.ready(renderer);
// What the first view needs from the network and from the workers is started now: from here on the page is busy for seconds on a phone. A worker comes up only when the page lets go for a moment,
// so it does here and once more before the city is made (nothing of the game listens to anything yet).
const letGo = () => new Promise(r => setTimeout(r, 0));
askFirstView();
primeAtlas();
await letGo();
const discardDepth = transientDepth(renderer, QUALITY.mobile && renderTrial.depth);
renderer.setPixelRatio(Math.min(devicePixelRatio, QUALITY.pixelRatio));
// [perf pass] The production build defines __PD_PROD__: skipping the per-program compile/link status query lets the browser compile shaders in parallel.
if (typeof __PD_PROD__ !== 'undefined') renderer.debug.checkShaderErrors = false;
const perf = createPerf({ renderer });   // the 60 fps ceiling and the pixel ratio (src/render/perf.js)
{ const maxA = renderer.capabilities.getMaxAnisotropy(); renderer.capabilities.getMaxAnisotropy = () => Math.min(4, maxA); } // [perf pass] cap anisotropic filtering at 4x whatever the modules ask for, on every device // [perf pass] moves the pixel ratio up to the ceiling set in applySettings()
setCanvasRenderer(renderer);   // (after the anisotropy cap above: the painted textures of the modules go up now)
renderer.shadowMap.enabled = true;
// PCFSoftShadowMap was folded into PCFShadowMap in r182 (PCFShadowMap is the soft one now). [perf pass]
renderer.shadowMap.type = +THREE.REVISION >= 182 ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;
const envPrograms = new URLSearchParams(location.search).get('warm') !== 'off' ? createEnvPrograms(renderer) : null;

const HAZE = new THREE.Color('#a9c4da'); // distance haze, towards the hazed-blue mountains
const scene = new THREE.Scene();
scene.background = HAZE;
scene.fog = new THREE.FogExp2(HAZE, 0.00014);

const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 40000);

// Late afternoon sun from the west-south-west, over Monreale.
const SUN_DIR = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 26), -1.18);
const sky = new Sky();
sky.scale.setScalar(30000);
// Sky writes no depth and sits at the far plane. Populate depth with the
// streets and buildings first so covered pixels skip atmospheric scattering.
// Keep it ahead of road paint and the transparent pass (sea, glass, effects).
sky.renderOrder = .5;
sky.material.uniforms.turbidity.value = 1.4;
sky.material.uniforms.rayleigh.value = 3.2;
sky.material.uniforms.mieCoefficient.value = 0.003;
sky.material.uniforms.mieDirectionalG.value = 0.84;
sky.material.uniforms.sunPosition.value.copy(SUN_DIR);
// [day/night] The sky shader patch (day look scaled by 0.42, twilight gradient, stars, moon) and the environment map now live in src/environment/daynight.js.
scene.add(sky);
// [day/night] The ambient/reflection map (a smooth sky gradient, re-baked as the sky changes) is made by src/environment/daynight.js.

const hemi = new THREE.HemisphereLight('#c9cfd4', '#9a8566', 0.4); // [day/night] colours/intensity are driven by src/environment/daynight.js
scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffe4bd', 2.9); // warm sun, the stone glows gold
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024); // the default tier (medium) on every device
Object.assign(sun.shadow.camera, { left: -160, right: 160, top: 160, bottom: -160, near: 1, far: 700 });
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.5;
scene.add(sun, sun.target);

// The picture follows the one measured size of the page (src/core/viewport.js): the canvas fills the page by CSS (index.html: fixed, inset 0, 100%), and its pixels are set here.
onViewport(({ w, h }) => {
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
});

// ---------- palettes ----------
const ROAD_COL = {
  primary: '#4b4a4e', secondary: '#4b4a4e', tertiary: '#504f53', unclassified: '#56555a', residential: '#56555a',
  living_street: '#8f8678', service: '#5e5d61', pedestrian: '#d3c6ac', footway: '#c6baa4', path: '#c6baa4',
  cycleway: '#a86a5a', pier: '#a29e95',
};
const SIDEWALK = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service']);
const DRIVABLE = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'pedestrian']);

// Raised-ground lookup so the car bumps up onto sidewalks.
let world = null; // world streamer (src/city/world.js): the whole city in 500 m tiles
// the tiles bring the raised-ground masks (src/city/world.js buildRaised); the baked centro's own street slab (D.streets.raised) is no longer used: the centro's tiles
// have the Comune's pavements, a slab of "everything near a building" would make the car climb onto courtyards
const raisedMask = (x, z) => world !== null && world.raised(x, z);

const MOUNTAIN_HAZE = new THREE.Color('#7297b4');

// The sea surface, shoreline foam and the drowning game over live in src/environment/sea.js.
const sea = createSea({ scene, camera, renderer, sun, SUN_DIR, D, groundY, getWorld: () => world });

// ---------- modules ----------
let freeCam = null;
let filmCam = null;   // a camera a capture tool drives (tools/film/shoot.mjs sets it through the debug handle): called in place of the chase camera, before anything is culled or streamed for the frame
const ctx = { scene, renderer, skip: new Set(), raisedMask, CURB };
prepareLandmarks(ctx);
// Props may return { collidePlayer(car, dt) } for parked cars, bins, scooters, breakable trees.
const propsApi = buildProps(ctx) || {};
// [perf pass] In the production build the far-city data (window.PALERMO_CONTEXT) arrives after the game has started (window.__pdLate, see
// tools/build/runtime/loader.js); the far city is then built once the browser is idle. In the dev tree the data is there at once.
await letGo();
if (window.__pdLate) await window.__pdLate; // the context group goes to the streamer, so wait for it
let contextGroup = window.PALERMO_CONTEXT ? buildContext(ctx) : null; // world: hidden chunk by chunk where real tiles stand
if (!contextGroup && window.__pdLate) window.__pdLate.then(() => (window.requestIdleCallback || setTimeout)(() => { contextGroup = buildContext(ctx); }, { timeout: 1500 }));

// ---------- spatial grids ----------
class Grid {
  constructor(cell) { this.cell = cell; this.m = new Map(); }
  key(ix, iz) { return ix * 100003 + iz; }
  addSeg(seg, x0, z0, x1, z1) {
    const c = this.cell;
    for (let ix = Math.floor(Math.min(x0, x1) / c); ix <= Math.floor(Math.max(x0, x1) / c); ix++)
      for (let iz = Math.floor(Math.min(z0, z1) / c); iz <= Math.floor(Math.max(z0, z1) / c); iz++) {
        const k = this.key(ix, iz); let a = this.m.get(k); if (!a) this.m.set(k, a = []); a.push(seg);
      }
  }
  removeSeg(seg) {
    // Broken pieces have moved. Their original endpoints identify the grid cells.
    const [x0,z0,x1,z1] = seg.o || seg, c=this.cell;
    for (let ix=Math.floor(Math.min(x0,x1)/c);ix<=Math.floor(Math.max(x0,x1)/c);ix++)
      for (let iz=Math.floor(Math.min(z0,z1)/c);iz<=Math.floor(Math.max(z0,z1)/c);iz++) {
        const k=this.key(ix,iz), list=this.m.get(k), i=list?.indexOf(seg);
        if(i>=0)list.splice(i,1);
        if(list && !list.length)this.m.delete(k);
      }
  }
  query(x0, z0, x1, z1, fn) {
    if (this.ext) this.ext.query(x0, z0, x1, z1, fn); // world: per-tile segments (src/city/world.js)
    const c = this.cell;
    for (let ix = Math.floor(x0 / c); ix <= Math.floor(x1 / c); ix++)
      for (let iz = Math.floor(z0 / c); iz <= Math.floor(z1 / c); iz++) { const a = this.m.get(this.key(ix, iz)); if (a) for (const s of a) fn(s); }
  }
  // is there a segment in the way of this line? (src/core/ray-grid.js)
  meets(x, z, hx, hz, len) { return !!this.ext?.meets(x, z, hx, hz, len) || rayMeets(this.m, this.cell, x, z, hx, hz, len); }
  // query that stops at the first segment fn says yes to: is there one in the box?
  some(x0, z0, x1, z1, fn) {
    if (this.ext && this.ext.some(x0, z0, x1, z1, fn)) return true;
    const c = this.cell;
    for (let ix = Math.floor(x0 / c); ix <= Math.floor(x1 / c); ix++)
      for (let iz = Math.floor(z0 / c); iz <= Math.floor(z1 / c); iz++) { const a = this.m.get(this.key(ix, iz)); if (a) for (let i = 0; i < a.length; i++) if (fn(a[i])) return true; }
    return false;
  }
}

const walls2d = new Grid(16);
// No wall along the coast: driving into the sea is allowed, and it's game over (src/environment/sea.js).

const streets = new Grid(30), roadVerts = [];
for (const r of D.roads) {
  const p = pairs(r.p);
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1];
    if (r.n) streets.addSeg([a[0], a[1], b[0], b[1], r.n, r.w], a[0], a[1], b[0], b[1]);
    if (DRIVABLE.has(r.k)) roadVerts.push([a[0], a[1], Math.atan2(b[0] - a[0], b[1] - a[1])]);
  }
}

for (const [n, x0, z0, x1, z1, w] of PLACE_STREETS) streets.addSeg([x0, z0, x1, z1, n, w], x0, z0, x1, z1);   // squares OSM leaves unnamed (src/roads/place-streets.js)
// ---------- world streaming (src/city/world.js) ----------
// Streams the whole-city tiles around the camera: terrain, streets, buildings, per-tile walls/road names/road vertices.
world = createWorld({ scene, camera, renderer, ctx, walls2d, streets, roadVerts, DRIVABLE, context: contextGroup });
if (!new URLSearchParams(location.search).has('noport')) buildPortYard({ scene, world });   // (?noport leaves them out, for before/after)
if (!new URLSearchParams(location.search).has('nosky')) buildSkyline({ scene, world });   // (?nosky leaves them out, for before/after)
// the parking fits baked per tile (src/signage/parking.js, tools/bake/parking.mjs): fetched before the first tile is built, a tile built before they arrive tests its bays live.
// ?parkbake records the live answers instead (window.__parkRec, for the bake); ?parkcheck tests live and counts where the bake disagrees (window.__parkCheck)
{ const q = new URLSearchParams(location.search);
  if (q.has('parkbake')) window.__parkRec = recordParking();
  else {
    if (q.has('parkcheck')) window.__parkCheck = checkParking();
    fetch(new URL('assets/world/parking.json', document.baseURI)).then(r => r.ok ? r.json() : null).then(j => setParkingBake(j, () => world.manifest)).catch(() => {});
  }
  if (q.has('debug')) { window.__parkStats = parkingBakeStats; window.__wallStats = wallBakeStats; }
}
propsApi.attachWorld?.(world); // street props are built per tile as it reaches full detail (src/props/props.js)

function closestOnSeg(px, pz, s) {
  const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((px - s[0]) * dx + (pz - s[1]) * dz) / l2)) : 0;
  return [s[0] + dx * t, s[1] + dz * t];
}

const keys = {};
addEventListener('keydown', e => {
  if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;   // a name being typed is not driving: no camera, no reset, no jump to a spot on a digit
  keys[e.code] = true;
  if (e.code === 'KeyC' && !e.repeat) vehicle.cycleCamera();
  if (e.code === 'KeyR' && !e.repeat) { if (car.onFoot) { if (game.state === 'play') callVehicle(); } else placeAt(car.x, car.z); }
  if (!e.repeat && (e.key === '?' || e.code === 'Slash' || e.code === 'F1')) { dispatchEvent(new Event('pd-controls')); e.preventDefault(); }   // the Controls screen of the menu (src/ui/ui.js)
  const n = parseInt(e.key, 10);
  if (!e.repeat && n >= 1 && n <= SPOTS.length) { dispatchEvent(new Event('pd-drunk-reset')); prepareTravel(); const [x, z] = proj(SPOTS[n - 1][1], SPOTS[n - 1][2]); placeAt(x, z); world?.teleport(x, z, () => { landAt(x, z, SPOTS[n-1][0]); finishTravel(); }); }
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// ---------- player car (src/player/vehicle.js) ----------
const ramps = createRamps({ scene, camera, groundY, walls2d, raisedMask, CURB });
propsApi.bindSlapCones?.(ramps.slapCones);
{ const near = parked.near, bump = parked.bump;   // the traffic steers round the work zones of the ramps as round parked cars (src/roads/ramps.js)
  parked.near = (x, z, r, out, reuse) => {
    const count = near(x, z, r, out, reuse);
    return ramps.zonesNear(x, z, r, out, count);
  };
  parked.bump = (c, ...a) => c.ramp ? 1 : bump(c, ...a); }
const vehicle = createVehicle({ rampAt: ramps.surfaceAt, scene, camera, keys, walls2d, closestOnSeg, raisedMask, CURB, roadVerts, viewBlock: propsApi.occlude, sea, world });   // sea, world: floats and wings (src/player/vehicle-water.js, src/player/vehicle-air.js)
const { car, camState, placeAt, physics, updateCamera } = vehicle;
const hullSize = {};
let onFoot = false;
let footDebug = null, footCollision = false;
const footPerf = /[?&]footperf(?:&|$)/.test(location.search)
  ? { collisionMs: 0, collisionSteps: 0, interactionMs: 0, interactionRefreshes: 0 } : null;
if (footPerf) window.__footPerf = footPerf;
let lastVehiclePose = null;
let ownInteractionAt = 0, ownInteractionVisible = false;
const abandonedVehicles = [];
const drivenDimensions = {};
function collideDrivenWithAbandoned() {
  if (!abandonedVehicles.length) return;
  const { length, width } = vehicle.getDimensions(drivenDimensions);
  const y = groundY(car.x, car.z) + car.lift + car.hop;
  for (const parkedVehicle of abandonedVehicles) {
    if (resolveParkedContact(car, length, width, parkedVehicle, y)) {
      car.vf = car.vx * Math.sin(car.th) + car.vz * Math.cos(car.th);
    }
  }
}
// The vehicle left rolling (src/player/vehicle-coast.js): one fixed step of it while its driver walks. It meets what a driven one meets: traffic, the crowd, props and the other
// left vehicles. Not the other players (their bumps are local to the player's own car, src/online/bump.js) and not the sea: it stops at the shore.
function stepCoast(dt) {
  const co = vehicle.coast, g = co.ghost;
  if (!g) return;
  if (co.pose !== lastVehiclePose) { co.stop(); return; }
  co.step(dt);
  if (!(g.agl > 3)) {
    traffic.collidePlayer?.(g); pedestrians.collidePlayer?.(g); propsApi.collidePlayer?.(g, dt);
    if (abandonedVehicles.length) {
      const { length, width } = co.pose, y = co.pose.y;
      for (const v of abandonedVehicles) resolveParkedContact(g, length, width, v, y);
    }
  }
  co.sync(dt, !world || world.isLand(g.x, g.z));
}
let abandonedCleanupAt = 0;
const INTERACTION_REACH = 1.65, INTERACTION_KEEP = 1.95;
const nearbyParkedVehicles = [];
function insideVehicle(x, z, v, margin = 0) {
  const p = v.pose || v, h = p.th ?? p.rot ?? p.h ?? 0, c = Math.cos(h), s = Math.sin(h);
  const dx = x - p.x, dz = z - p.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.abs(lx) < (v.width || v.sp?.W || v.ty?.W || 1.6) * 0.5 + margin && Math.abs(lz) < (v.length || v.sp?.L || v.ty?.L || 3.5) * 0.5 + margin;
}
// Test the approach to a door as a small capsule, excluding only the target.
// This prevents using a vehicle through another car, a tree or a bollard.
function clearVehicleApproach(x, z, target, kind) {
  const approachY = groundY(car.x, car.z) + (car.deck || 0);
  if (!vehicle.sightClear(car.x, car.z, x, z, approachY)) return false;
  const dx = x - car.x, dz = z - car.z, steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.28));
  const p = { x: 0, z: 0, footY: approachY }, radius = 0.16;
  for (let i = 1; i <= steps; i++) {
    p.x = car.x + dx * i / steps; p.z = car.z + dz * i / steps;
    const level = hooks.level?.(p.x, p.z, approachY + 0.3);
    p.footY = Number.isFinite(level) ? level : groundY(p.x, p.z);
    if (propsApi.collideFoot?.(p, radius, true, kind === 'parked' ? target : null)) return false;
    if (collideFootTraffic(p, traffic.vehicles, radius, true, traffic.vehicleY, target)) return false;
    for (const v of abandonedVehicles) {
      if (v === target || !v.root) continue;
      if (Number.isFinite(v.pose.y) && Math.abs(v.pose.y - p.footY) > 2.6) continue;
      if (footBox(p, v.pose.x, v.pose.z, v.pose.th, v.length, v.width, radius, true)) return false;
    }
    if (kind !== 'own' && lastVehiclePose && Math.abs(lastVehiclePose.y - p.footY) <= 2.6 && footBox(p, lastVehiclePose.x, lastVehiclePose.z, lastVehiclePose.th, lastVehiclePose.length, lastVehiclePose.width, radius, true)) return false;
  }
  return true;
}
function vehicleAccess(v, pose, length, width, reach, kind) {
  const h = pose.th ?? pose.rot ?? pose.h ?? 0, c = Math.cos(h), s = Math.sin(h);
  const dx = car.x - pose.x, dz = car.z - pose.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
  const doorZ = Math.max(-length * 0.3, Math.min(length * 0.3, lz));
  let best = Infinity;
  if (pose.exit) {
    const d = Math.hypot(car.x - pose.exit.x, car.z - pose.exit.z);
    if (d <= 0.6 && clearVehicleApproach(pose.exit.x, pose.exit.z, v, kind)) best = d;
  }
  for (const side of lx < 0 ? [-1, 1] : [1, -1]) {
    const doorX = side * (width * 0.5 + 0.2), x = pose.x + doorX * c + doorZ * s, z = pose.z - doorX * s + doorZ * c;
    const d = Math.hypot(car.x - x, car.z - z);
    if (d <= reach && d < best && clearVehicleApproach(x, z, v, kind)) best = d;
  }
  // When both doors are blocked, getting out at a bumper must still let the
  // player immediately return to the same vehicle from that safe point.
  if ((kind === 'own' || kind === 'abandoned') && Math.abs(lz) >= length * 0.5) {
    const endZ = Math.sign(lz) * (length * 0.5 + 0.2);
    const endX = Math.max(-width * 0.5, Math.min(width * 0.5, lx));
    const x = pose.x + endX * c + endZ * s, z = pose.z - endX * s + endZ * c;
    const d = Math.hypot(car.x - x, car.z - z);
    if (d <= reach && d < best && clearVehicleApproach(x, z, v, kind)) best = d;
  }
  return best;
}
function canEnterOwnVehicle() {
  const v = lastVehiclePose;
  if (!v) return false;
  if (vehicle.coast.speed > COAST_V) return false;   // still rolling at speed: no jumping on
  const playerY = groundY(car.x, car.z) + (car.deck || 0);
  if (Math.abs(v.y - playerY) > 2.6) return false;
  return Number.isFinite(vehicleAccess(v, v, v.length, v.width, INTERACTION_KEEP, 'own'));
}
function safeExitPoint(rolling = false, owner = null) {   // rolling: the vehicle goes on at speed, so not out of its nose (it would run the walker down); the sides, then behind
  const dims = vehicle.getDimensions(), s = Math.sin(car.th), c = Math.cos(car.th), w = dims.width * 0.5 + FOOT_RADIUS + 0.3, l = dims.length * 0.5 + FOOT_RADIUS + 0.3;
  const fwd = car.vx * s + car.vz * c;
  const door = avatar?.doorZ() || 0;
  const candidates = [[w,door],[-w,door]];
  if (Math.abs(door) > .4) candidates.push([w,0],[-w,0]);
  if (rolling) candidates.push([0,fwd > 0 ? -l : l]);
  else candidates.push([0,-l],[0,l]);
  if (owner) {
    // Open on the owner's side, leaving space between the two people.
    const sign = (owner.x-car.x)*c - (owner.z-car.z)*s >= 0 ? 1 : -1;
    candidates.unshift([sign*w,door-.85],[sign*w,door+.85]);
  }
  for (const [side, forward] of candidates) {
    const x = car.x + c * side + s * forward, z = car.z - s * side + c * forward;
    if (owner) {
      const gap = (owner.x-x)**2 + (owner.z-z)**2;
      if (gap < .65**2 || gap > 2.1**2) continue;
    }
    const bounds = hooks.bounds || D.bounds;
    if (x < bounds[0] || x > bounds[2] || z < bounds[1] || z > bounds[3]) continue;
    const here = groundY(car.x, car.z) + (car.deck || 0), surface = hooks.level?.(x, z, here + 0.3);
    if (!Number.isFinite(surface) && world?.manifest && !world.isLand(x, z)) continue;
    const floor = Number.isFinite(surface) ? surface : groundY(x, z);
    if (Math.abs(floor - here) > 0.65) continue;
    if (!clearVehicleApproach(x, z, null, 'own')) continue;
    let blocked = false;
    walls2d.query(x - FOOT_RADIUS, z - FOOT_RADIUS, x + FOOT_RADIUS, z + FOOT_RADIUS, wall => {
      if (wall.lv !== undefined && Math.abs(here - wall.lv) > 2.6) return;
      const q = closestOnSeg(x, z, wall); if (Math.hypot(q[0] - x, q[1] - z) < FOOT_RADIUS) blocked = true;
    });
    if (blocked || abandonedVehicles.some(v => (!Number.isFinite(v.pose.y) || Math.abs(v.pose.y - here) <= 2.6) && insideVehicle(x, z, v, FOOT_RADIUS))) continue;
    const probe = { x, z, footY: floor };
    if (collideFootTraffic(probe, traffic.vehicles, FOOT_RADIUS, true, traffic.vehicleY) || propsApi.collideFoot?.(probe, FOOT_RADIUS, true)) continue;
    return { x, z, floor };
  }
  return null;
}
let jumpLaunch = NORMAL_JUMP, footJump = 0, footJumpV = 0, footJumpHeld = false, footJumpRequested = false, footFallVelocity = 0;
// a jump pressed up to JUMP_BUFFER s before landing still happens on landing, and one pressed up to COYOTE_TIME s after stepping off an edge still takes off
const COYOTE_TIME = 0.1, JUMP_BUFFER = 0.12;
let footCoyote = 0, footBuffer = 0;
const pedestrian = (() => {
  // one size for everybody on foot (the owner, 6 Dec 2026): the 64 px LPC frame at the crowd's metres per pixel (LPC_PX), soles LPC_GROUND px over the frame's bottom like the crowd's cells
  const FOOT_S = 64 * LPC_PX, geo = new THREE.PlaneGeometry(FOOT_S, FOOT_S).translate(0, FOOT_S / 2 - LPC_GROUND * LPC_PX, 0), uv = geo.attributes.uv;
  const mat = new THREE.MeshBasicMaterial({ map: driver.streetTexture(), transparent: true, alphaTest: 0.08, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const sprite = new THREE.Mesh(geo, mat); sprite.frustumCulled = false; sprite.renderOrder = 3; sprite.visible = false; scene.add(sprite);
  sprite.name = 'player-on-foot';
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.28, 14), new THREE.MeshBasicMaterial({ color: 0x17151a, transparent: true, opacity: 0.25, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.025; shadow.visible = false; shadow.renderOrder = 1; scene.add(shadow);
  // the outline shadow: the sprite's own quad and cell (the same geometry, so the same frame) laid on the ground away from the sun, as the crowd's are (src/streetlife/pedestrians.js SIL); the blob stays for the shade
  const sil = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: mat.map, color: 0x0d0a0f, transparent: true, opacity: 0.36, alphaTest: 0.08, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
  sil.matrixAutoUpdate = false; sil.frustumCulled = false; sil.visible = false; sil.renderOrder = 1; sil.name = 'player-on-foot-shadow'; scene.add(sil);
  return { sprite, shadow, sil, silOn: new URLSearchParams(location.search).get('pedshadow') !== 'blob', uv, t: 0, cell: -1, flip: null, ready: false };
})();
// Keep the sprite path for fights, comparisons and devices unable to build the skin.
let avatar = null;
if (new URLSearchParams(location.search).get('driver') !== '2d') {
  try { avatar = localDriver({scene, vehicle, driver, car, sun, shadow:pedestrian.shadow}); }
  catch (e) { console.warn('[player] using sprites', e); }
}
// For other vehicles getting in and out is a little hop (the owner, 7 Dec 2026: "the going inside or outside of the vehicle is jarring, we should have the sprite hop in or out"): out, the sprite
// springs from the vehicle's side to where you land; in, it springs from where you stood into the vehicle and is gone the moment it is inside (the vehicle's own seated sprite takes over)
const HOP_T = 0.34, HOP_H = 0.55;
let hop = null;   // { mode: 'in'|'out', t, x, y, z } — x,y,z: the other end of the hop
const hopArc = k => 4 * HOP_H * k * (1 - k);
// Remember the look offset relative to the walker, not a compass bearing.
let footYaw = 0, footPitch = 0;
function setOnFoot(on, walkerHeading = car.th, from = null, owner = null) {
  if (on === onFoot) return;
  if (on && (car.flying || car.wet > 0.05 || car.agl > 2)) return;
  const bailV = on ? [car.vx, car.vz] : null;   // getting out while moving is allowed (the owner, 5 Dec 2026): you land with a little of its speed
  const rolling = on && Math.hypot(car.vx, car.vz) > COAST_V;   // and since 10 Dec 2026 the vehicle goes on with the speed it had until it stops (src/player/vehicle-coast.js); slower than that it stops where you jump
  const exit = on ? safeExitPoint(rolling, owner) : null;
  if (owner && !exit) return;
  if (on && !exit) { dispatchEvent(new CustomEvent('pd-shout', { detail: { x: car.x, z: car.z, text: T('Un c\u2019è spaziu ppì scìnniri!', 'No room to get out!') } })); return; }
  const transfer = on
    ? avatar?.start(rolling ? 'bail' : 'exit', exit.x, exit.floor + (raisedMask(exit.x,exit.z) ? CURB : 0), exit.z, car.th)
    : from && avatar?.start('enter', from.x, from.y, from.z, walkerHeading);
  if (!transfer) avatar?.reset();
  if (rolling) vehicle.coast.snapshot();   // the vehicle as it is now, before the car is given to the walker
  mobile.releaseAll();
  onFoot = on;
  car.onFoot = on;
  if (on) car.boostT = 0;   // and when the vehicle is left (src/player/vehicle.js BOOST_K)
  car.vx = car.vz = car.vf = 0;
  footJump = footJumpV = 0;
  footFallVelocity = 0;
  footJumpHeld = !!keys.Space;
  footJumpRequested = false;
  footCoyote = footBuffer = 0;
  footTurn = 0;
  if (on) {
    const dimensions = vehicle.getDimensions();
    lastVehiclePose = { x: car.x, z: car.z, y: groundY(car.x, car.z) + car.lift + car.hop, deck: car.deck || 0, th: car.th, exit, ...dimensions };
    vehicle.parkAt(lastVehiclePose);
    if (rolling) vehicle.coast.bind(lastVehiclePose);
    vehicle.resetFootView();
    vehicle.turnFootView(footYaw, footPitch);
    car.x = exit.x; car.z = exit.z;
    car.deck = exit.floor - groundY(exit.x, exit.z);
    car.lift = car.deck + (raisedMask(exit.x, exit.z) ? CURB : 0);
    ownInteractionAt = 0;
    car.vx = bailV[0] * 0.35; car.vz = bailV[1] * 0.35;
    car.hopIn = false;
    hop = transfer ? null : { mode: 'out', t: 0, x: lastVehiclePose.x + (exit.x - lastVehiclePose.x) * 0.45, y: lastVehiclePose.y + 0.35, z: lastVehiclePose.z + (exit.z - lastVehiclePose.z) * 0.45 };
  } else {
    footYaw = car.footViewHeading - walkerHeading;
    footPitch = car.footViewPitch;
    vehicle.coast.stop();
    vehicle.parkAt(null);
    const p = pedestrian.sprite.position;
    hop = !transfer && (avatar || pedestrian.sprite.visible) && Math.hypot(p.x - car.x, p.z - car.z) < 8 ? { mode: 'in', t: 0, x: p.x, y: p.y, z: p.z } : null;
    car.hopIn = !!hop;
  }
  vehicle.setVehicleVisible(true);
  pedestrian.sprite.visible = (on || !!hop) && pedestrian.ready;
  pedestrian.shadow.visible = on; if (!on) pedestrian.sil.visible = false;
  pedestrian.sprite.scale.setScalar(1);
  if (on) driver.ensureStreetSprite().then(() => { pedestrian.ready = true; if (onFoot) pedestrian.sprite.visible = true; driver.ensureSlapSprite(); }).catch(e => console.warn('[player] sprite composition failed', e));
  slap.cancel();
  if (on) showFootHint();
  else document.getElementById('foot-hint')?.remove();
  vehicle.camBlend(0.75);   // glide from the old view to the new one (src/player/vehicle.js camBlend)
  camState.init = false;
  updateFootButton();
}
function keyed(pad, label) {   // 'KEY · WORDS' -> the pad's sign (hidden without a pad), the key (hidden with one), the words
  const [key, words] = label.split(' · '), i = document.createElement('i'), k = document.createElement('span'), w = document.createElement('span');
  i.className = 'pdk'; i.dataset.k = pad; k.className = 'pd-nokey'; k.textContent = key + ' · '; w.textContent = words;
  return [i, k, w];
}
function updateFootButton() {
  const label = onFoot ? T('Q · ACCHIANA', 'Q · GET IN') : T('E · SCINNI', 'E · GET OUT');
  const aria = onFoot ? T('Acchiana nta màchina', 'Get into a car') : T('Scinni râ màchina', 'Get out of the car');
  const disabled = !onFoot && (car.flying || car.wet > 0.05 || car.agl > 2);
  if (actionButton.dataset.label !== label) {   // 'E · SCINNI': the key gives way to the pad's button while a pad is in use
    actionButton.dataset.label = label;
    actionButton.replaceChildren(...keyed('RB', label));
  }
  if (actionButton.getAttribute('aria-label') !== aria) actionButton.setAttribute('aria-label', aria);
  if (actionButton.disabled !== disabled) actionButton.disabled = disabled;
  const title = disabled ? T('Aspiatta ri èssiri nterra', 'Wait until you are on the ground') : '';
  if (actionButton.title !== title) actionButton.title = title;
  if (onFoot) {
    const now = performance.now();
    if (now >= ownInteractionAt) {
      ownInteractionAt = now + 120;
      ownInteractionVisible = canEnterOwnVehicle();
      if (footPerf) { footPerf.interactionMs += performance.now() - now; footPerf.interactionRefreshes++; }
    }
  }
  const actionHidden = avatar?.busy() || game.state !== 'play' || (onFoot && !ownInteractionVisible);
  if (actionButton.hidden !== actionHidden) actionButton.hidden = actionHidden;
  const footHidden = !onFoot || game.state !== 'play';   // written only when it changes: this runs every frame
  if (jumpButton.hidden !== footHidden) jumpButton.hidden = footHidden;
  if (punchButton.hidden !== footHidden) punchButton.hidden = footHidden;
  if (callButton.hidden !== footHidden) callButton.hidden = footHidden;
  document.documentElement.classList.toggle('pd-foot', onFoot);   // the touch pads change with it (src/mobile.css)
  updateStealPrompt();
}
addEventListener('pd-lang', updateFootButton);
driver.onChange(() => {
  if (!onFoot) return;
  pedestrian.ready = false; pedestrian.sprite.visible = false;
  driver.ensureStreetSprite().then(() => { pedestrian.ready = true; if (onFoot) pedestrian.sprite.visible = true; driver.ensureSlapSprite(); }).catch(e => console.warn('[player] sprite update failed', e));
});
let stealTarget = null, stealPromptInfo = null, stealCheckAt = 0;
function closestParkedCar(radius = 3.1) {
  const around = [], n = parked.near(car.x, car.z, radius, around);
  let best = null, bd = 3.7 * 3.7;
  bd = radius * radius;
  for (let i = 0; i < n; i++) { const p = around[i], d = (p.x - car.x) ** 2 + (p.z - car.z) ** 2; if (d < bd) { bd = d; best = p; } }
  return best;
}
function closestStealableVehicle(preferred = null) {
  let best = null, bd = Infinity;
  const playerY = groundY(car.x, car.z) + (car.deck || 0);
  const consider = (kind, v, pose, length, width) => {
    const reach = (length + width) * 0.5 + INTERACTION_KEEP + 0.2;
    if (Math.abs(car.x - pose.x) > reach || Math.abs(car.z - pose.z) > reach) return;
    const targetY = kind === 'traffic' ? traffic.vehicleY(v) : kind === 'parked' ? v.y0 : pose.y;
    if (Number.isFinite(targetY) && Math.abs(targetY - playerY) > 2.6) return;
    const keep = preferred?.kind === kind && preferred.vehicle === v;
    const d = vehicleAccess(v, pose, length, width, keep ? INTERACTION_KEEP : INTERACTION_REACH, kind);
    if (!Number.isFinite(d)) return;
    const score = d - (keep ? 0.25 : 0);
    if (score < bd) { bd = score; best = { kind, vehicle: v }; }
  };
  const pn = parked.near(car.x, car.z, 9, nearbyParkedVehicles);
  for (let i = 0; i < pn; i++) {
    const v = nearbyParkedVehicles[i]; if (!v || v.dead || v.ramp || v.sp?.kind !== 'park') continue;
    consider('parked', v, v, (v.sp.L || 3.5) * (v.s || 1), (v.sp.W || 1.6) * (v.s || 1));
  }
  for (const v of traffic.vehicles) if (!v.dead && !v.fly && v.ty && Math.abs(v.v || 0) < 4) consider('traffic', v, v, v.ty.L, v.ty.W);
  for (const v of abandonedVehicles) if (v.root) consider('abandoned', v, v.pose, v.length, v.width);
  return best;
}
function updateStealPrompt() {
  if (!onFoot || game.state !== 'play') { stealTarget = stealPromptInfo = null; vehiclePrompt.show(null); return; }
  const now = performance.now();
  if (now >= stealCheckAt) {
    stealCheckAt = now + 120;
    const previous = stealTarget;
    stealTarget = closestStealableVehicle(stealTarget);
    if (previous?.vehicle !== stealTarget?.vehicle || previous?.kind !== stealTarget?.kind) stealPromptInfo = describeStealTarget(stealTarget);
    if (footPerf) { footPerf.interactionMs += performance.now() - now; footPerf.interactionRefreshes++; }
  }
  vehiclePrompt.show(stealPromptInfo);
}
function describeStealTarget(target) {
  if (!target) return null;
  const v = target.vehicle;
  return { model: v.ty?.model || v.model || v.streetData?.model || v.look?.type, recover: target.kind === 'abandoned' };
}
function cleanupAbandonedVehicles() {
  if (!abandonedVehicles.length) return;
  if (performance.now() < abandonedCleanupAt) return;
  const now = performance.now(); abandonedCleanupAt = now + 2000;
  camera.updateMatrixWorld(true);
  cleanupAbandonedVehicles.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  cleanupAbandonedVehicles.frustum.setFromProjectionMatrix(cleanupAbandonedVehicles.viewProjection);
  for (let i = abandonedVehicles.length - 1; i >= 0; i--) {
    const v = abandonedVehicles[i], dx = v.pose.x - car.x, dz = v.pose.z - car.z;
    cleanupAbandonedVehicles.sphere.center.set(v.pose.x, v.pose.y ?? groundY(v.pose.x, v.pose.z), v.pose.z);
    cleanupAbandonedVehicles.sphere.radius = Math.hypot(v.length, v.width) * 0.5 + 1;
    const visible = cleanupAbandonedVehicles.frustum.intersectsSphere(cleanupAbandonedVehicles.sphere);
    const far = dx * dx + dz * dz > 180 * 180, expired = now - (v.abandonedAt || now) > 180000;
    // Keep what remains in view. Age out distant offscreen clones, and apply a
    // soft cap to bound geometry retained by repeated vehicle swaps.
    if (visible || !far || (!expired && abandonedVehicles.length <= 12)) continue;
    vehicle.disposeParked(v); abandonedVehicles.splice(i, 1);
  }
}
cleanupAbandonedVehicles.viewProjection = new THREE.Matrix4();
cleanupAbandonedVehicles.frustum = new THREE.Frustum();
cleanupAbandonedVehicles.sphere = new THREE.Sphere(new THREE.Vector3(), 1);
function walkerOrigin() {
  return {x:car.x, y:groundY(car.x, car.z)+(car.deck||0)+(raisedMask(car.x,car.z) ? CURB : 0), z:car.z};
}
function stealNearbyCar() {
  if (avatar?.busy()) return false;
  // What is in reach now, not what the prompt last found: it looks eight times a second, and a press right on arrival came before it and was lost.
  const target = closestStealableVehicle(stealTarget);
  if (!target) return false;
  const v = target.vehicle, street = target.kind === 'abandoned' ? null : target.kind === 'parked' ? parked.take(v) : traffic.takeVehicle(v);
  if (target.kind !== 'abandoned' && !street) return false;
  vehicle.coast.stop();   // a vehicle still rolling stands where it is when you take another
  const old = lastVehiclePose && vehicle.detachParked(lastVehiclePose);
  if (old) { old.abandonedAt = performance.now(); abandonedVehicles.push(old); }
  const walkerHeading = car.th, from = walkerOrigin();
  const pose = target.kind === 'abandoned' ? v.pose : { x: street.x, z: street.z, y: street.y, deck: street.deck, th: street.rot };
  if (target.kind === 'abandoned') { vehicle.attachParked(v); abandonedVehicles.splice(abandonedVehicles.indexOf(v), 1); }
  else {
    // Parked shells have opaque glass. Use the occupied variant of the same
    // model while driving, retaining this particular car's paint and size.
    const occupied = target.kind === 'parked' && traffic.streetLook(street.model);
    const visual = occupied?.geometry?.userData.seats
      ? { ...street, geometry: occupied.geometry, material: occupied.material } : street;
    vehicle.takeStreetVehicle(vehicleTypeForStreetModel(street.model), visual);
  }
  car.x = pose.x; car.z = pose.z; car.th = Number.isFinite(pose.th) ? pose.th : car.th;
  car.deck = Number.isFinite(pose.deck) ? pose.deck : 0;
  car.lift = Number.isFinite(pose.y) ? pose.y - groundY(car.x, car.z) : 0;
  lastVehiclePose = null;
  stealTarget = stealPromptInfo = null; vehiclePrompt.show(null);
  setOnFoot(false, walkerHeading, from);
  return true;
}
const slap = createSlap({ scene, camera, solid: !!avatar });
function punchOnFoot() {
  if (game.interior?.active) return game.interior.slap();
  if (avatar?.busy()) return;
  if (nearAlbero(car.x, car.z, SLAP_OFF)) return;   // no slapping at the Albero Falcone (src/landmarks/albero-falcone.js)
  if (slap.start(slapContact)) { sfx('swish', 1); net.swung?.(); }
}
// another player's slap on you (src/online/online.js): off your feet a little and sideways, as one of the street's own slaps does
const SHOVE = 0.9;   // seconds
let shove = null;
const shoved = () => shove && shove.t > 0 ? { vx: shove.nx * 6 * shove.t / SHOVE, vz: shove.nz * 6 * shove.t / SHOVE, lean: Math.sin((1 - shove.t / SHOVE) * Math.PI) * 1.0 * Math.sign(shove.nx || 1) } : null;
function slappedBy(nx, nz) {
  if (!onFoot) {   // a driver slapped from the street: the car is shoved aside and rocks, no more (the owner, 11 Dec 2026: slap other players' cars)
    car.vx += nx * 2.2; car.vz += nz * 2.2; car.vf = car.vx * Math.sin(car.th) + car.vz * Math.cos(car.th); car.roll = (car.roll || 0) + 0.12 * Math.sign(nx * Math.cos(car.th) - nz * Math.sin(car.th) || 1);
    sfx('slap', 1); vehicle.camFx?.({ trauma: 0.4 }); return;
  }
  shove = { nx, nz, t: SHOVE }; if (footJump < 0.02) jumpLaunch = footJumpV = 4.2;
  sfx('slap', 1); vehicle.camFx?.({ trauma: 0.5 });
}
// one buaffa for everyone on the street: the Timpulata, Tempiesta and A Boccia levels went on 8 Dec 2026 (the owner: "a single boffa to interact with the world"; the moves are the Sciarra's)
const cafuddaDown = () => punchOnFoot();
function slapContact() {
  if (!onFoot) return null;
  const fx = Math.sin(car.th), fz = Math.cos(car.th);
  { const foe = sfida?.helpSlap?.(car.x, car.z, fx, fz); if (foe) { sfx('slap', 1); vehicle.camFx?.({ trauma: 0.28 }); return foe; } }   // a foe of another player's Sciarra: a hand lent (src/sciarra/watch.js)
  const friend = net.slapHit?.(fx, fz);   // another player first: they are who you aimed at
  if (friend) { sfx('slap', 1); vehicle.camFx?.({ trauma: 0.28 }); return friend; }
  let at = brawl.strike(car.x, car.z, fx, fz);
  for (let i = 0; !at && i < strikeHooks.length; i++) at = strikeHooks[i](car.x, car.z, fx, fz, false);   // false: no heavy slap any more (it was the Timpulata)
  at = at || stadium.ball?.slap?.(car.x, car.z, fx, fz) || pedestrians.strikeNearest(car.x, car.z, fx, fz, 2) || traffic.knockRider?.(car.x, car.z, fx, fz, 2.6);   // riders are knocked off their scooters (src/traffic/traffic.js)   // the Barbera's ball: a slap sends it high (src/stadium/stadium-ball.js)
  if (at) { pedestrians.stimulus?.('slap', at.x, at.z, 15); sfx('slap', 1); vehicle.camFx?.({ trauma: 0.28 }); return at; }   // the street sees the slap (src/streetlife/pedestrians.js, the street's mind)
  { const hit = traffic.nudge?.(car.x, car.z, fx, fz, 2.2);   // the buaffa shoves a car and it rocks
    if (hit) { sfx('slap', 1); vehicle.camFx?.({ trauma: 0.25 }); return hit; } }
  const target = closestParkedCar(1.9);
  if (!target) {
    const floor = groundY(car.x, car.z) + (car.deck || 0) + footJump;
    const hit = propsApi.slap?.(car.x, floor, car.z, fx, fz, walls2d, hooks, car.deck);
    if (hit) { sfx('slap', .75); vehicle.camFx?.({ trauma: .18 }); }
    return hit;
  }
  { const dx = car.x - target.x, dz = car.z - target.z, d = Math.hypot(dx, dz) || 1;   // and only nudges a parked car
    parked.bump(target, dx / d, dz / d, 0.24, 1.7, 0, 0, 8, false); }
  sfx('slap', 0.7);
  return { x: car.x + fx * 1.2, y: groundY(car.x, car.z) + (car.deck || 0) + 1, z: car.z + fz * 1.2 };
}
// Your vehicle back. callVehicle(): on foot, your own Garage vehicle, as the Garage has it now, comes to the road beside you and you are in it (R, the pad's B, the
// button on the touch screen), not a stolen car you last got out of (the owner, 5 Dec 2026); in the night race the sulky stays.
function callVehicle({ own = car.type !== 'sulky', here = true } = {}) {
  avatar?.reset();
  if (onFoot) { lastVehiclePose = null; setOnFoot(false); stealTarget = stealPromptInfo = null; vehiclePrompt.show(null); }
  if (own) {
    if (vehicle.borrowed()) vehicle.restoreOwn();
    for (let i = abandonedVehicles.length - 1; i >= 0; i--) if (!abandonedVehicles[i].streetData) { vehicle.disposeParked(abandonedVehicles[i]); abandonedVehicles.splice(i, 1); }
  }
  if (here) placeAt(car.x, car.z);   // the nearest road
  updateFootButton();
}
function enterOwnCar() {
  if (avatar?.busy() || !canEnterOwnVehicle()) return false;
  const from = walkerOrigin();
  const rolled = vehicle.coast.active ? { ...vehicle.coast.ghost } : null;   // got in while it was still rolling (slowly): it goes on with its speed
  const walkerHeading = car.th;
  car.x = lastVehiclePose.x; car.z = lastVehiclePose.z; car.th = lastVehiclePose.th;
  car.deck = lastVehiclePose.deck || 0; car.lift = lastVehiclePose.y - groundY(car.x, car.z);
  setOnFoot(false, walkerHeading, from);
  if (rolled) { car.vx = rolled.vx; car.vz = rolled.vz; car.vf = car.vx * Math.sin(car.th) + car.vz * Math.cos(car.th); }
  lastVehiclePose = null;
  return true;
}
addEventListener('keydown', e => {
  if (e.repeat || game.state !== 'play' || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '') || e.target?.isContentEditable) return;
  if (avatar?.busy() || sfida?.active()) return;
  if (!onFoot && e.code === 'KeyE' && !actionButton.disabled) { useOwnVehicle(); e.preventDefault(); }
  else if (onFoot && e.code === 'KeyE') { if (stealNearbyCar()) e.preventDefault(); }
  else if (onFoot && e.code === 'KeyQ') { if (enterOwnCar()) e.preventDefault(); }
  else if (onFoot && (e.code === 'KeyF' || e.code === 'KeyH')) { cafuddaDown(); e.preventDefault(); }
  else if (onFoot && e.code === 'Space') { footJumpRequested = true; e.preventDefault(); }
});
const actionButton = document.createElement('button');
actionButton.type = 'button'; actionButton.className = 'pd-act'; actionButton.textContent = 'E · SCINNI'; actionButton.hidden = true;
actionButton.setAttribute('aria-label', 'Scinni râ màchina');
function useOwnVehicle() {
  if (avatar?.busy() || game.state !== 'play' || sfida?.active()) return;
  if (onFoot) enterOwnCar();
  else if (!actionButton.disabled) setOnFoot(true);
}
onPress(actionButton, useOwnVehicle);
zone('act').appendChild(actionButton);
const vehiclePrompt = createVehiclePrompt({
  parent: zone('act'),
  language: () => document.documentElement.lang,
  isTouch: () => document.documentElement.classList.contains('touch'),
  onUse: () => { if (game.state === 'play' && onFoot) stealNearbyCar(); },
});
const punchButton = document.createElement('button');
  punchButton.type = 'button'; punchButton.className = 'pd-act'; punchButton.replaceChildren(...keyed('LT', 'F · CAFUḌḌA')); punchButton.hidden = true;
  punchButton.setAttribute('aria-label', 'Cafuḍḍa');
punchButton.addEventListener('pointerdown', () => { if (game.state === 'play' && onFoot) cafuddaDown(); });
punchButton.addEventListener('click', e => { if (!e.detail && game.state === 'play' && onFoot) punchOnFoot(); });   // the keyboard's Enter on the button (a pointer's click has already slapped)
zone('act').appendChild(punchButton);
const jumpButton = document.createElement('button');
jumpButton.type = 'button'; jumpButton.className = 'pd-act pd-jump'; jumpButton.replaceChildren(...keyed('A', T('SPACE · SAUTA', 'SPACE · JUMP'))); jumpButton.hidden = true;
jumpButton.setAttribute('aria-label', T('Sauta', 'Jump'));
onPress(jumpButton, () => { if (game.state === 'play' && onFoot) footJumpRequested = true; });
zone('act').appendChild(jumpButton);
const callButton = document.createElement('button');
callButton.type = 'button'; callButton.className = 'pd-act'; callButton.hidden = true;
const labelCall = () => { callButton.replaceChildren(...keyed('B', T('R · CHIAMA U MEZZU', 'R · CALL YOUR RIDE'))); callButton.setAttribute('aria-label', T('Chiama u mezzu', 'Call your ride')); };   // DRAFT words for the owner
labelCall(); addEventListener('pd-lang', labelCall);
onPress(callButton, () => { if (game.state === 'play' && onFoot) callVehicle(); });
zone('act').appendChild(callButton);
// The touch pads walk with the forward pad and run with the CURRI pad above it (the owner, 6 Dec 2026: Cafuḍḍa went over the arrows to make room; src/ui/mobile.js). A keyboard walks, and runs with Shift.
// A controller's left stick is in proportion: a light push walks, a full push jogs, and RT runs (src/ui/gamepad.js sets car.footFwd).
// Speeds against real gait at the game's 1 unit = 1 m: a stroll is 1.4 m/s (the crowd walks at 1.1), a jog 3 to 3.5, a hard run 6 to 7, a sprinter 10.
// A game is quicker than life: walk 4, jog 6, run 10 (the owner, 6 Dec: 2.8 and 7 were way too slow; the run was once 18 m/s, way too fast). People are bumped only at a run (> 6.5).
// Left and right turn the walker and the camera together, they never step sideways (the owner, 4 December 2026). Forward is where the camera looks; back is a slower step
// backwards, still facing ahead, so the camera never has to swing round. A turn of the view is positive to the left.
const FOOT_TURN = 2.4;   // rad/s
const FOOT_SWIM = 2, FOOT_SWIM_FAST = 3.4;   // m/s in the sea: a swim, and a crawl with run (the owner, 6 Dec 2026: "we should be able to swim")
const inSea = (x, z) => !!world?.manifest && !world.isLand(x, z) && (!sea.isWater || sea.isWater(x, z));
const SWIM_SINK = 0.95;   // the swimmer's feet this far under the surface: head and shoulders out, a touch shallower than the crowd's swimmers (src/streetlife/pedestrians.js, 1.0 to 1.1) so the shoulders show from behind, now that the player is drawn at the crowd's scale
let swimFx = { swimmer: true, x: 0, z: 0, th: 0, vf: 0, vx: 0, vz: 0, wet: 1 }, swimSplashT = 0;
const FOOT_WALK = 4, FOOT_JOG = 6, FOOT_RUN = 10;   // m/s, see above (the owner, 6 Dec 2026: "the walk is way too slow, make both walk and run faster")
let footTurn = 0;
function walkPhysics(dt) {
  if (avatar?.walkingLocked()) {
    car.vx = car.vz = car.vf = 0;
    footJumpRequested = false;
    return;
  }
  if (sfida?.active()) { car.vx = car.vz = car.vf = 0; return; }   // in a Sfida the walker stands on their mark (src/sciarra/sfida.js)
  const look = Number(!!keys.KeyZ) - Number(!!keys.KeyX);
  if (look) vehicle.turnFootView(look * FOOT_TURN * dt);
  const throttle = Number(!!(keys.KeyW || keys.ArrowUp)) - Number(!!(keys.KeyS || keys.ArrowDown));
  const forward = throttle || car.touchForward || 0;
  const side = Number(!!(keys.KeyA || keys.ArrowLeft)) - Number(!!(keys.KeyD || keys.ArrowRight));
  // Reverse the heading when backing up so left still moves the walker left.
  const turn = (side || -(car.touchSteer || car.footStick || 0)) * (forward < 0 ? -1 : 1);
  footTurn += (turn * FOOT_TURN - footTurn) * (1 - Math.exp(-(turn ? 9 : 25) * dt));   // a tap is a small turn, and it stops as soon as you let go
  if (Math.abs(footTurn) > 0.01) { vehicle.turnFootView(footTurn * dt); car.th = car.footViewHeading; }
  const run = !!(keys.ShiftLeft || keys.ShiftRight), moveLen = Math.abs(forward), stick = car.footFwd || 0;
  const swimming = inSea(car.x, car.z);
  const pace = stick > 0.8 ? FOOT_JOG : FOOT_WALK + (FOOT_JOG - FOOT_WALK) * Math.max(0, ((car.touchForward || 0) - 0.7) / 0.3);
  const speed = (swimming ? (run ? FOOT_SWIM_FAST : FOOT_SWIM) : run ? FOOT_RUN : pace) * (forward < 0 ? 0.5 : 1);   // were 1.55 and 6.2, then 2.8 and 18 (5 Dec)
  let targetX = 0, targetZ = 0;
  if (shove) { shove.t -= dt; if (shove.t <= 0) shove = null; }
  const slapped = brawl.stunned() || sfida?.stunned() || shoved();
  if (slapped) { car.vx = targetX = slapped.vx; car.vz = targetZ = slapped.vz; }
  else if (forward) {
    const viewAngle = filmCam || freeCam
      ? Math.atan2(car.x - camera.position.x, car.z - camera.position.z)
      : car.footViewHeading;
    car.th = viewAngle;
    targetX = Math.sin(viewAngle) * forward * speed; targetZ = Math.cos(viewAngle) * forward * speed;
  }
  const blend = 1 - Math.exp(-(moveLen ? 12 : 18) * dt);
  car.vx += (targetX - car.vx) * blend; car.vz += (targetZ - car.vz) * blend;
  const stage = dancehall.surface?.(car.x, car.z);
  const monument = vehicle.walk.active.length && !hooks.inCut?.(car.x,car.z) ? vehicle.walk : null;
  const jumpDown = !!keys.Space;
  const grounded = footJump <= 0.02 && footJumpV <= 0 && footFallVelocity === 0;
  footCoyote = grounded ? COYOTE_TIME : Math.max(0, footCoyote - dt);
  footBuffer = footJumpRequested || (jumpDown && !footJumpHeld) ? JUMP_BUFFER : Math.max(0, footBuffer - dt);
  if (swimming) footBuffer = 0;   // no jumping out of the water
  if (footBuffer > 0 && footCoyote > 0) {
    const deck = car.deck || 0;
    jumpLaunch = footJumpV = Math.abs(deck) > 2.5 || hooks.inCut?.(car.x,car.z) ? NORMAL_JUMP
      : footTakeoff(walls2d, car.x, car.z, groundY(car.x, car.z) + deck, car.th, forward * speed);
    if (monument && forward) {
      const feet=groundY(car.x,car.z)+(car.lift||0), dir=Math.sign(forward);
      const dx=Math.sin(car.th)*dir,dz=Math.cos(car.th)*dir;
      for(let d=.4;d<=1.65;d+=.3) {
        const h=monument.floor(car.x+dx*d,car.z+dz*d,feet+1.6)-feet;
        if(h>.8) { jumpLaunch=footJumpV=Math.max(footJumpV,Math.sqrt(2*FOOT_GRAVITY*(h+.18)));break; }
      }
    }
    if (stage && forward) {
      const reach = Math.sign(forward)*1.3;
      const rise = stage.floor(car.x+reach*Math.sin(car.th), car.z+reach*Math.cos(car.th))
        - groundY(car.x,car.z) - deck - (raisedMask(car.x,car.z) ? CURB : 0);
      if (rise > .8 && rise < 1.5) jumpLaunch = footJumpV = Math.max(footJumpV, Math.sqrt(2*FOOT_GRAVITY*(rise+.2)));
    }
    footFallVelocity = 0; footCoyote = footBuffer = 0;
  }
  footJumpRequested = false;
  footJumpHeld = jumpDown;
  if (footJump > 0 || footJumpV > 0) {
    footJump = Math.max(0, footJump + footJumpV * dt);
    footJumpV -= FOOT_GRAVITY * dt;
    if (footJump === 0) footJumpV = 0;
  }
  const intendedSpeed = Math.hypot(car.vx, car.vz);
  const collisionStart = footPerf ? performance.now() : 0;
  const ox = car.x, oz = car.z;
  const oldFloor = groundY(ox, oz) + (car.deck || 0);
  // the move is taken in steps of at most 0.16 m, under the walker's 0.28 m radius, so a sprint on a slow frame cannot step clean through a thin wall (Marco's substeps)
  const stepDx = car.vx * dt, stepDz = car.vz * dt, substeps = Math.max(1, Math.min(24, Math.ceil(Math.hypot(stepDx, stepDz) / 0.16)));
  let px = ox, pz = oz, inCrowd=false;
  car.footY = oldFloor;
  const feet = oldFloor + footJump + (monument && raisedMask(ox,oz) ? CURB : 0);
  const onMonument = monument && monument.floor(ox,oz,feet+.05) >= oldFloor-.35;
  for (let sub = 0; sub < substeps; sub++) {
    // Use the same substeps for people as walls. Resolve hard geometry
    // last so a yielding crowd cannot squeeze the player through a facade.
    car.x=px+car.vx*dt/substeps;
    car.z=pz+car.vz*dt/substeps;
    if (pedestrians.collideFoot(car,footJump)) inCrowd=true;
    if (monument) monument.resolve(car,feet);
    if (stage) stage.resolve(car,oldFloor+footJump+(raisedMask(ox,oz)?CURB:0),dancehall.stacks);
    px=car.x; pz=car.z;
    walls2d.query(px - 0.28, pz - 0.28, px + 0.28, pz + 0.28, s => {
      if (s.lv !== undefined && Math.abs(oldFloor - s.lv) > 2.6) return;
      if (s.lv === undefined && ((!onMonument && Math.abs(car.deck || 0) > 2.5) || hooks.inCut?.(px, pz))) return;   // a house or a fence on the ground, under a deck or over a tunnel
      const [qx, qz] = closestOnSeg(px, pz, s), dx = px - qx, dz = pz - qz, d = Math.hypot(dx, dz);
      if (d < 0.28 && !clearsOnFoot(s, qx, qz, oldFloor, footJump)) {
        if (monument && s.lm && !s.railHeight && !s.pond && monument.crosses(qx,qz,px,pz,feet,s.footSite)) return;
        const ex = s[2] - s[0], ez = s[3] - s[1], el = Math.hypot(ex, ez) || 1;
        const ux = d > 1e-4 ? dx / d : -ez / el, uz = d > 1e-4 ? dz / d : ex / el, push = 0.28 - d;
        px += ux * push; pz += uz * push;
      }
    });
  }
  // The fine sea mask includes quays, piers and a slightly different
  // shoreline from the land polygon. A point outside the polygon that
  // inSea classifies as dry must still be reachable from either side.
  // Resolve swimming, floor height and deck transitions after collision.
  const bounds = hooks.bounds || D.bounds;
  if (px >= bounds[0] && px <= bounds[2] && pz >= bounds[1] && pz <= bounds[3]) { car.x = px; car.z = pz; }
  else { car.x=ox; car.z=oz; }
  footCollision = !!propsApi.collideFoot?.(car, FOOT_RADIUS, false, null, footJump) || !!inCrowd;
  if (lastVehiclePose && Math.abs(lastVehiclePose.y - car.footY) <= 2.6) footCollision = footBox(car, lastVehiclePose.x, lastVehiclePose.z, lastVehiclePose.th, lastVehiclePose.length, lastVehiclePose.width) || footCollision;
  for (const v of abandonedVehicles) if (!Number.isFinite(v.pose.y) || Math.abs(v.pose.y - car.footY) <= 2.6) footCollision = footBox(car, v.pose.x, v.pose.z, v.pose.th, v.length, v.width) || footCollision;
  footCollision = collideFootTraffic(car, traffic.vehicles, FOOT_RADIUS, false, traffic.vehicleY) || footCollision;
  if (monument && footCollision) monument.resolve(car,feet);
  if (stage) footCollision = stage.resolve(car,oldFloor+footJump+(raisedMask(ox,oz)?CURB:0),dancehall.stacks) || footCollision;
  if (footPerf) { footPerf.collisionMs += performance.now() - collisionStart; footPerf.collisionSteps++; }
  // Follow streamed bridge and tunnel levels; when leaving a deck, integrate
  // the drop instead of carrying the old deck offset across the whole city.
  const terrain = groundY(car.x, car.z);
  const level = hooks.level ? hooks.level(car.x, car.z, oldFloor + 0.3) : NaN;
  const destinationFloor = Number.isFinite(level) ? level : terrain;
  const wetNow = inSea(car.x, car.z);
  if (wetNow && !swimming) { sea.dip?.(car.x, car.z, 3, car.vx, car.vz); }   // in with a splash
  let blocked = !wetNow && !swimming && destinationFloor > oldFloor + 0.65;   // (out of the water up the beach: never a step too high)
  if (blocked) {
    // too high to step up: keep whichever part of the move along x or z stays low enough, so a diagonal walk into a kerb or a wall slides along it instead of stopping dead
    const mx = car.x, mz = car.z, floorAt = (x, z) => { const l = hooks.level ? hooks.level(x, z, oldFloor + 0.3) : NaN; return Number.isFinite(l) ? l : groundY(x, z); };
    const clear = (x, z) => { let ok = true; walls2d.query(x - 0.28, z - 0.28, x + 0.28, z + 0.28, sg => { if (!ok || (sg.lv !== undefined && Math.abs(oldFloor - sg.lv) > 2.6) || (sg.lv === undefined && (Math.abs(car.deck || 0) > 2.5 || hooks.inCut?.(x, z)))) return; const [qx, qz] = closestOnSeg(x, z, sg); if (Math.hypot(x - qx, z - qz) < 0.28 && !clearsOnFoot(sg, qx, qz, oldFloor, footJump)) ok = false; }); return ok; };
    const okX = Math.abs(mx - ox) > 1e-6 && floorAt(mx, oz) <= oldFloor + 0.65 && clear(mx, oz), okZ = Math.abs(mz - oz) > 1e-6 && floorAt(ox, mz) <= oldFloor + 0.65 && clear(ox, mz);
    car.x = ox; car.z = oz;
    if (okX && (!okZ || Math.abs(mx - ox) >= Math.abs(mz - oz))) car.x = mx;
    else if (okZ) car.z = mz;
    blocked = car.x === ox && car.z === oz;
  }
  if (wetNow) { footFallVelocity = 0; car.deck = 0; car.lift = 0; }
  else if (blocked) {
    footFallVelocity = 0;
  } else {
    const terrain = groundY(car.x, car.z), level = hooks.level ? hooks.level(car.x, car.z, oldFloor + 0.3) : NaN, destinationFloor = Number.isFinite(level) ? level : terrain;
    let floor = destinationFloor;
    if (stage || monument) {
      const top=Math.max(stage ? stage.floor(car.x,car.z) : -Infinity,
        monument ? monument.floor(car.x,car.z,feet+(footJump>.02 ? .045 : monument.step)) : -Infinity)-(raisedMask(car.x,car.z)?CURB:0);
      if (top>floor) {
        floor=top;
        // Transfer only the part of the jump below the new floor.
        if (footJump>0 && floor>oldFloor) {
          footJump=Math.max(0,footJump-(floor-oldFloor));
          if (!footJump) footJumpV=0;
        }
      }
    }
    if (floor < oldFloor - 0.04 && !((stage || monument) && floor>destinationFloor && oldFloor-floor<.12)) {
      footFallVelocity = Math.min(20, footFallVelocity + 18 * dt);
      floor = Math.max(floor, oldFloor - footFallVelocity * dt);
    } else footFallVelocity = 0;
    car.deck = floor - terrain;
    car.lift = car.deck + (raisedMask(car.x, car.z) ? CURB : 0);
  }
  car.vx = (car.x - ox) / dt; car.vz = (car.z - oz) / dt;
  // A depenetration is positional correction, not a burst of walking speed.
  const actualSpeed = Math.hypot(car.vx, car.vz), maxSpeed = intendedSpeed;
  if (actualSpeed > maxSpeed && actualSpeed > 0) { car.vx *= maxSpeed / actualSpeed; car.vz *= maxSpeed / actualSpeed; }
  car.vf = car.vx * Math.sin(car.th) + car.vz * Math.cos(car.th);
  car.swim = wetNow; car.swimK = (car.swimK || 0) + ((wetNow ? 1 : 0) - (car.swimK || 0)) * (1 - Math.exp(-5 * dt));
}
ramps.bindCar(car);   // the cones and the barrier boards of the work zones fly when the lapa hits them (src/roads/ramps.js)
zone('gauges').append(document.querySelector('.nosbar'));   // the nitro bar: inside the gauges pill, along its bottom edge (src/ui.css)
const walletHud = createWalletHud({ garage: wallet });
const boostChip = createBoostChip({ car });
const hitPops = createHitPop(camera);
createHitPay({ garage: wallet, onPay: amt => hitPops.pop(car.x + Math.sin(car.th) * 1.8 - Math.cos(car.th) * 1.2, groundY(car.x, car.z) + 1.3, car.z + Math.cos(car.th) * 1.8 + Math.sin(car.th) * 1.2, amt) });   // a little ahead of the nose and 1.2 m to the right, so it sits beside the path, not in it
world?.bind({ placeAt }); // world: lets ?at=x,z / world.teleport place the car once the destination has streamed in

// ---------- traffic and pedestrians (src/traffic/traffic.js, src/streetlife/pedestrians.js) ----------
// update(dt, camera) runs every frame while playing or on the title flyover; collidePlayer(car) runs
// after each fixed physics step and may push the player (car.x/z/vx/vz) like a wall hit.
// shout(x, y, z, text?) pops a swearing balloon over whoever the lapa just hit (src/streetlife/shouts.js).
const shouts = createShouts(camera, () => game.state !== 'play' || !!game.garage);   // no balloon over a menu or the Garage (the owner, 5 Dec 2026)
// Modules without env access (props) can raise a balloon with a 'pd-shout' event.
addEventListener('pd-shout', e => { const d = e.detail || {}; shouts.shout(d.x, d.y, d.z, d.text, d.follow, d.crowd ? { crowd: true } : undefined); });   // crowd: the small balloon of the street's people (src/streetlife/dancers.js onlookers); follow: a parked car in the air keeps its balloon (src/props/props.js)
let horn; // created once game settings exist (volume)
let clouds = null, weather = null; // src/environment/clouds.js, made after the day/night cycle
const windLitter = createWindLitter({ scene, car, camera, world, groundY, floorY: (x, z) => groundY(x, z) + (raisedMask(x, z) ? CURB : 0), walls2d, closestOnSeg, landNearby: (x,z,r) => world?.landNearby?.(x,z,r), isLand: (x, z) => !world?.manifest || world.isLand(x, z), hidden: () => !!sfida?.active?.() });
// The drive benchmark uses the same street scheduler with no relay traffic.
const streetQuery = new URLSearchParams(location.search);
const probeStreets = streetQuery.has('debug') && streetQuery.get('streets') === 'on';
let streetSession;
const sharedStreets = () => probeStreets || !!streetSession?.sharedStreets();
const worldEnv = { sharedStreets, streetPeers: () => streetSession?.streetPeers() ?? [], streetRemotes: () => streetSession?.streetRemotes() ?? null, scene, camera, car, groundY, raisedMask, CURB, walls2d, closestOnSeg, D, shout: shouts.shout, world, sea }; // world: the tile streamer, see docs/TILES.md for onTile; sea: isWater and shoreAt (the police stay off the water, src/police/police.js)
const stadium = createStadium({ ...worldEnv, vehicle });
const traffic = createTraffic({ ...worldEnv, models: await modelsAhead(), garageFootprints: GARAGE_FOOTPRINTS, abandonedVehicles, getLastVehiclePose: () => lastVehiclePose });
const pedestrians = createPedestrians({ ...worldEnv, garageFootprints: GARAGE_FOOTPRINTS, sharedHour: () => game.time.shared ? game.time.hour : null, traffic, props: propsApi });   // props: the sunbeds and umbrellas, which the sunbathers keep off
// someone of the street who comes back for one slap of their own (src/sciarra/brawl.js)
let sfida = null;   // made below, once the game's state exists (src/sciarra/sfida.js)
const brawl = createBrawl({ scene, camera, car, pedestrians, groundY, shout: shouts.shout, cam: o => vehicle.camFx?.(o) });
const carretto = createCarrettoProp({ ...worldEnv, proj }); carretto.bindPedestrians(pedestrians);
const markets = createMarkets({ ...worldEnv, proj, props: propsApi }); markets.bindPedestrians(pedestrians);
installImpacts(hooks,walls2d);
// Potholes, patches and tyre marks on the asphalt; collidePlayer jolts the lapa over holes.
const roadwear = createRoadWear({ ...worldEnv, vehicle });
const mapMarkers = []; // { x, z, color, size } drawn on the minimap
const mapRoute = []; // [x, z] points of the current route, drawn as a line on the minimap

// ---------- minimap (src/ui/minimap.js) ----------
const followRoute = []; // the way to the player we follow (src/online/online.js), blue on the minimap
const pinRoute = []; // the way to the player's own pin (src/guide/map-pin.js), gold on the minimap and the big map
const minimap = createMinimap({ canvas: document.getElementById('mini'), car, world, DRIVABLE, mapMarkers, mapRoute, followRoute, pinRoute,
  getPlaces: () => game.mapPlaces?.(car.x, car.z) });
let groundGuide = null;   // marks on the road along the route to the next objective (src/guide/ground-guide.js): a mission's way (pink) or a player we follow (blue)
{ const q = new URLSearchParams(location.search), gg = q.get('gg'), to = (q.get('ggto') || '').split(',').map(Number);   // ?gg=0: no marks; ?ggto=x,z: a test route from the car to there
  if (gg !== '0') Promise.all([import('./guide/ground-guide.js'), import('./guide/route-guide.js')]).then(([m, rg]) => {
    const testRoute = [], tg = rg.createGuide({ car, mapRoute: testRoute, graph: () => traffic.graph });
    let asked = !(to.length === 2 && to.every(Number.isFinite));
    groundGuide = m.createGroundGuide({ scene, car, groundY, heightAt: (x, z) => groundY(x, z) + (raisedMask(x, z) ? CURB : 0), routes: [[testRoute, '#ff8ac0'], [mapRoute, '#ff8ac0'], [followRoute, '#5fe3ff'], [pinRoute, '#ffd35a']] });
    const upd = groundGuide.update; groundGuide.update = dt => { if (!asked && game.state === 'play') { asked = true; tg.to(to[0], to[1]); } if (testRoute.length) tg.update(dt); upd(dt); };
    if (window.game) { window.game.gg = groundGuide; window.game.ggTo = (x, z) => { asked = true; tg.to(x, z); }; window.game.ggPath = pts => { asked = true; tg.path(pts, { fixed: true }); }; }
  }); }

// ---------- HUD ----------
const elStreet = document.getElementById('street'), elLand = document.getElementById('landmark'), elSpeed = document.getElementById('speed');
let flightHintShown = false;
let hudTimer = 0, hudSpd = -1, hudUnit = '', hudStreet = '', hudLand = '', hudGone = 0;
function updateHud(dt) {
  cleanupAbandonedVehicles();
  updateFootButton();
  if (car.wings && !car.flightLocked && !onFoot && !flightHintShown && game.state === 'play' && document.documentElement.classList.contains('pd-gp')) {
    flightHintShown = true;
    document.getElementById('keyhint')?.remove();
    const el = document.createElement('div');
    el.id = 'flight-hint';
    el.setAttribute('role', 'status');
    el.append(...keyed('LB', 'F · ' + T('Teni ppì vulari', 'Hold to fly')));
    zone('act').appendChild(el);
    setTimeout(() => el.remove(), 4800);
  }
  const v = Math.abs(car.vf || 0) * 3.6, mph = game.settings.units === 'mph', n = Math.round(mph ? v * 0.6214 : v), u = mph ? 'mph' : 'km/h';
  // [perf pass] text only when it changes: a DOM write every frame, even of the same string, restyles the page (about 0.4 ms a frame at 4x CPU)
  if (!onFoot && n !== hudSpd) { hudSpd = n; elSpeed.firstChild.nodeValue = n; }
  if (u !== hudUnit) { hudUnit = u; elSpeed.lastChild.textContent = u; }
  if ((hudTimer -= dt) > 0) return;
  hudTimer = 0.25;
  let best = null, bd = Infinity;
  streets.query(car.x - 30, car.z - 30, car.x + 30, car.z + 30, s => {
    const [qx, qz] = closestOnSeg(car.x, car.z, s), d = Math.hypot(car.x - qx, car.z - qz) - s[5] / 2;
    if (d < bd) { bd = d; best = s[4]; }
  });
  // a street that is gone for a moment (a junction, a gap in the data) keeps its name for a second, so the card does not jump on and off the row
  const found = best && bd < 8 ? best : '';
  hudGone = found ? 0 : hudGone + 1;
  { const t = found || (hudGone < 4 ? hudStreet : ''); if (t !== hudStreet) { hudStreet = t; elStreet.textContent = t; } }
  let lm = null, ld = Infinity;
  for (const l of D.labels) { const d = Math.hypot(l.x - car.x, l.z - car.z) / l.r; if (d < 1 && d < ld) { ld = d; lm = l.n; } }
  { const t = lm || ''; if (t !== hudLand) { hudLand = t; elLand.textContent = t; } }
}

// ---------- loop ----------
// Touch controls, landscape prompt and HUD layout for phones write into the same keys map.
const mobile = setupMobile({ car, keys, camState, renderer, camera });
mobile.adopt({ exit: actionButton, steal: vehiclePrompt.el, call: callButton, punch: punchButton });   // in this order: src/mobile.css shows the first that applies
placeAt(0, 0);
{ // ?spot=2&cam=1&turn=135 starts at a teleport spot, camera mode and heading offset in degrees
  const q = new URLSearchParams(location.search), spot = +q.get('spot'), turn = +q.get('turn');
  if (spot >= 1 && spot <= SPOTS.length) { // far spots wait for their tiles before the lapa looks for a road
    const [x, z] = proj(SPOTS[spot - 1][1], SPOTS[spot - 1][2]);
    placeAt(x, z); world?.teleport(x, z, () => { landAt(x, z, SPOTS[spot-1][0]); if (turn) car.th += turn * Math.PI / 180; });
  }
  if (turn) car.th += turn * Math.PI / 180;
  if (q.has('cam')) camState.mode = +q.get('cam');
  // ?campos=x,y,z&look=x,y,z pins a free camera (for screenshots); proj() gives x,z from lat/lon.
  if (q.has('campos')) {
    const [p, l] = ['campos', 'look'].map(k => (q.get(k) || '0,0,0').split(',').map(Number));
    const aerial = q.has('aerial'); // ?aerial: no haze and a far clip plane, for whole-map overview shots
    freeCam = () => {
      camera.position.set(...p); camera.lookAt(...l);
      if (aerial) { if (camera.far < 90000) { camera.far = 90000; camera.updateProjectionMatrix(); } if (scene.fog) scene.fog.density = 0.000004; }
    };
    if (!q.has('hud')) document.querySelectorAll('.hud').forEach(e => e.style.display = 'none');
  }
  // ?clean: the picture only, no HUD, menu, minimap or toasts (the share images, assets/ui/make-cover.sh)
  if (q.has('clean')) { const st = document.createElement('style'); st.textContent = 'body > :not(#view) { visibility: hidden !important; }'; document.head.appendChild(st); }
}
const signageParams = new URLSearchParams(location.search);
const signage = createSignageEngine({ registerSigns: propsApi.registerSigns, scene, world, car, groundY, raisedMask, curb: CURB,
  preview: signageParams.has('signagePreview'), showStats: signageParams.has('signageStats'),
  vertical: signageParams.get('signageVertical') !== 'off', bays: signageParams.get('signageBays') !== 'off',
  controls: signageParams.get('signageControls') !== 'off' });
if (location.search.includes('debug')) window.game = { sea, ramps, perf, world, car, keys, physics, renderer, scene, camera, placeAt, proj, updateCamera, groundY, walls2d, markets, shout: shouts.shout, props: propsApi, signage, hooks, pedestrians, vehicle, get pedestrianState() { const target = stealTarget?.vehicle; let color = target?.col?.getHex?.() ?? null; if (stealTarget?.kind === 'parked' && target.im?.instanceColor) { const c = new THREE.Color(); target.im.getColorAt(target.i, c); color = c.getHex(); } return { onFoot, jumpHeight: footJump, current: lastVehiclePose && { ...lastVehiclePose }, target: stealTarget?.kind || null, targetInfo: target ? { id: target.id ?? null, model: target.ty?.model || target.model || target.streetData?.model || target.look?.type, color } : null, abandoned: abandonedVehicles.map(v => ({ id: v.id, pose: { ...v.pose }, length: v.length, width: v.width, model: v.streetData?.model || v.look?.type })) }; }, set filmCam(f) { filmCam = typeof f === 'function' ? f : null; } };   // props, hooks: tools/route-check reads the solid props and the bridge levels
// ---------- game state and settings (title screen, menus and options live in src/ui/ui.js) ----------
if (window.game) window.game.mapRoute = mapRoute;
if (window.game) Object.assign(window.game, { walkPhysics, setOnFoot, driver3d: avatar?.state, footStep: () => vehicle.footStep() });   // the bridge traversal test (tools/traverse) walks and drives without the frame loop
// state: 'title' (menus over a flyover, no driving), 'play', 'pause'. ui.js may set game.titleCam
// to a function (camera, seconds) that moves the camera while not playing.
const game = {
  state: 'title', titleCam: null, noRender: false, garage: null, // garage: set while the Garage is open (src/garage/garage-scene.js): its own scene, the city is neither simulated nor drawn
  time: { hour: 16.5, isNight: false, night: 0, dusk: 0 }, // [day/night] filled in by src/environment/daynight.js every frame; modules may also listen for 'pd-time'
  settings: { quality: 'high', drawDistance: 1, volume: 0.8, units: 'kmh', camera: -1, ...{} },
  start() { this.state = 'play'; document.documentElement.classList.remove('pd-paused'); camState.mode = this.settings.camera; camState.init = false; showKeyHint(); },
  pause() { if (this.state === 'play') { mobile.releaseAll(); this.state = 'pause'; document.documentElement.classList.add('pd-paused'); } },   // pd-paused: the call card and the tape offer stand aside while a menu is open (src/ui.css)
  resume() { if (this.state === 'pause') { this.state = 'play'; last = performance.now(); document.documentElement.classList.remove('pd-paused'); } },
};
// Fast travel moves the controlled actor. A parked vehicle stays behind
// until explicitly recalled. Reset transients, never ownership or upgrades.
function prepareTravel() {
  if (!onFoot) return;
  avatar?.reset(); slap.cancel(); hop=null; shove=null;
  footJump=footJumpV=footFallVelocity=footBuffer=footCoyote=footTurn=0;
  footJumpRequested=false;
  stealTarget=stealPromptInfo=null; vehiclePrompt.show(null);
}
function finishTravel() {
  if (!onFoot) return;
  car.deck=0; car.lift=raisedMask(car.x,car.z)?CURB:0;
  car.footY=groundY(car.x,car.z)+car.lift;
  vehicle.resetFootView();
}
game.prepareTravel=prepareTravel;
game.finishTravel=finishTravel;
addEventListener('pd-own-vehicle-back', () => { if (onFoot) callVehicle({ own: true, here: false }); });   // the gang block or the black-out caught you on foot (src/player/vehicle-events.js)
game.backOnRoad = () => { if (onFoot) callVehicle(); else placeAt(car.x, car.z); };   // In strada in the pause: on foot it is the call for your vehicle, not the person snapped onto the road
// One place where options touch the renderer; ui.js calls it after changing game.settings.
// One look for everyone: every device gets the full graphics, the same on a phone and a desktop (the owner's decision, 4 Nov, and again 10 Dec 2026: "one
// single graphic setting for EVERYTHING"), and the work goes into making that run well. There is no other tier, not even for the tests: what a test sees is
// what a player sees (the ?gfx, ?pr, ?sh, ?crowd and ?road flags and the automatic graphics went on 10 Dec 2026).
function applySettings() {
  const st = game.settings;
  mobile.setJoystick(st.touchControls === 'stick');
  perf.configure({ ratio: Math.min(devicePixelRatio, 2) });
  vehicle.setVolume?.(st.volume);
  traffic.setVolume?.(st.volume);
}
// The look itself, once: fog and far plane, half the shadow map on every device (a quarter of the texels of 2048, about 45 MB less GPU memory)
function applyLook() {
  scene.fog.density = 0.00014;
  if (camera.far !== 40000) { camera.far = 40000; camera.updateProjectionMatrix(); }
  if (sun.shadow.mapSize.x !== 1024) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  if (!renderer.shadowMap.enabled) { renderer.shadowMap.enabled = true; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
  world?.setFenceDist?.(700, 200); world?.setDetailDist?.(150);   // the fences and walls within 700 m, the balconies and roof clutter of the buildings within 150 m (their base from 450 m)
}
// First drive on a keyboard: say once where the controls are, then get out of the way.
// A single short reminder per input family. Leave the street clear afterwards.
const footHints = new Set();
function showFootHint() {
  const root = document.documentElement, pad = root.classList.contains('pd-gp');
  if (!onFoot || game.state !== 'play' || (!pad && root.classList.contains('touch')) || sfida?.active()) return;
  const family = pad ? root.dataset.pad : 'keyboard';
  if (footHints.has(family)) return;
  footHints.add(family);
  document.getElementById('keyhint')?.remove();
  document.getElementById('foot-hint')?.remove();
  const el = document.createElement('div');
  el.id = 'foot-hint';
  el.setAttribute('role', 'status');
  for (const [button, key, action] of [['LT','F','Cafuḍḍa'], ['A','Space',T('Sauta','Jump')], ['B','R',T('Chiama','Call ride')]]) {
    const item = document.createElement('span');
    item.append(...keyed(button, key + ' · ' + action));
    el.append(item);
  }
  zone('act').appendChild(el);
  setTimeout(() => el.remove(), 4800);
}
addEventListener('pd-padmode', () => {
  document.getElementById('foot-hint')?.remove();
  if (onFoot) showFootHint();
});
function showKeyHint() {
  if (QUALITY.mobile || document.getElementById('keyhint')) return;
  try { if (localStorage.getItem('palermoDrive.keyhint')) return; localStorage.setItem('palermoDrive.keyhint', '1'); } catch (e) { /* private mode: show it anyway */ }
  const el = document.createElement('div');
  el.id = 'keyhint';
  el.textContent = T('Premi ? ppì comandi', 'Press ? for controls');
  zone('act').appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 700); }, 4500);
}
const params = new URLSearchParams(location.search);
if (params.has('footdebug')) import('./diag/foot-debug.js').then(m => { footDebug = m.createFootDebug({ scene, groundY, props: propsApi, camera }); }).catch(e => console.warn('[footdebug]', e));
if (params.has('bench')) try { performance.setResourceTimingBufferSize(4000); } catch (e) { /* the default of 250 files then */ }   // the bench reads the browser's record of every file to say what the loading was spent on (src/diag/bench.js)
horn = createHorn({ keys, car, getVolume: () => game.settings.volume ?? 0.8 });
// Game audio starts inside the user's tap: the shell dispatches 'pd-gesture' on the title tap, Drive and Resume (src/ui/ui.js gesture(), which also calls vehicle.unlockAudio; the radio listens to the event too),
// and the horn's own context is made here as well, so that the first honk does not create it outside a gesture.
addEventListener('pd-gesture', () => { vehicle.unlockAudio?.(); horn.unlock(); });
for (const ev of ['pointerdown', 'pointerup', 'keydown', 'touchend']) addEventListener(ev, () => horn.unlock(), { passive: true });
// Screenshot/debug links skip the title screen.
if (['spot', 'campos', 'debug', 'play', 'bench', 'sfida'].some(k => params.has(k))) game.state = 'play';
// An ordinary pavement mask excludes main roads. Test the actual path
// to the door and round the bonnet only when someone is about to exit.
function driverClear(x,z,r) {
  if (inSea(x,z) || propsApi.solidWithin?.(x,z,r)) return false;
  const floor=groundY(x,z)+(car.deck||0);
  let ok=true;
  walls2d.query(x-r,z-r,x+r,z+r,w=>{
    if (!ok || (w.lv!=null ? Math.abs(floor-w.lv)>2.6 : Math.abs(car.deck||0)>2.5 || hooks.inCut?.(x,z))) return;
    const [qx,qz]=closestOnSeg(x,z,w);
    if ((x-qx)**2+(z-qz)**2<r*r && !clearsOnFoot(w,qx,qz,floor,0)) ok=false;
  });
  return ok;
}
sfida = createSfida({ stolenId: () => vehicle.borrowed() ? vehicle.activeVehicleId() : null,
    pullOver(owner) {
      if (!vehicle.borrowed() || avatar?.busy() || car.boarding || car.flying || car.wet > .05 || car.agl > 2) return false;
      setOnFoot(true, car.th, null, owner);
      return onFoot;
    }, driverClear, scene, camera, car, pedestrians, groundY, floorY: (x, z) => groundY(x, z) + (raisedMask(x, z) ? CURB : 0), shout: shouts.shout, sfx, shake: k => vehicle.camFx?.({ trauma: k }), swing: (contact, how) => slap.start(contact, how), parked: () => onFoot ? lastVehiclePose : null, sweep: (x, z, r) => propsApi.sweep?.(x, z, r) || 0, clearVehicles: (x, z, r, loose) => propsApi.clearVehicles?.(x, z, r, loose) || null, fixed: (x, z, r) => !!propsApi.fixedWithin?.(x, z, r), solid: (x,z,r) => !!propsApi.solidWithin?.(x,z,r), traffic, game });
if (window.game) window.game.sfida = sfida;
if (params.has('memcheck')) import('./diag/memory-check.js').then(m => m.startMemoryCheck(renderer, sfida, canvasStats, game));
game.inSfida = () => !!sfida?.active();   // the call cards wait while a Sciarra is open (src/jobs/mission-director.js)
if (params.has('sfida')) {   // ?sfida=picciottu[&sfidaat=x,z,deg]: a Sfida in a fixed test ring, on the lawn of Piazza Magione unless sfidaat says where (x, z from proj) and which way the fighters face (degrees)
  const type = params.get('sfida') || 'picciottu', at = (params.get('sfidaat') || '').split(',').map(Number);
  const [x0, z0] = at.length >= 2 && Number.isFinite(at[0]) && Number.isFinite(at[1]) ? at : [776, 156], deg = Number.isFinite(at[2]) ? at[2] : 0;   // the lawn of Piazza Magione (src/streetlife/dancehall.js SPOT): open, flat and quiet by day
  let tries = 0;
  const go = () => {
    if (++tries > 40) return;
    if (game.state !== 'play') return setTimeout(go, 500);
    if (!onFoot) { car.th = a0; setOnFoot(true); }
    if (!onFoot || !sfida.start(type, { x: x0, z: z0, a: deg * Math.PI / 180, foes: parseInt(params.get('sfidafoes'), 10) || 1, trans: true })) setTimeout(go, 500);
  };
  const a0 = deg * Math.PI / 180, px = x0 - Math.cos(a0) * 6.6, pz = z0 + Math.sin(a0) * 6.6;   // the vehicle parks right by the ring (the owner, 6 Dec 2026), just outside the chalk on the far side from the camera, along the fight
  placeAt(px, pz, a0); if (world) world.teleport(px, pz, () => { placeAt(px, pz, a0); setTimeout(go, 800); }); else setTimeout(go, 800);   // th given: exactly there, not the nearest road
  if (window.game) window.game.sfida = sfida;
}
// ---------- game modes and multiplayer (src/events/missions.js, src/online/online.js) ----------
// Both get the world, the player and the shell state. update(dt) runs every frame (missions only while
// playing); they draw their own DOM and push minimap markers into mapMarkers.
const missions = createMissions({ ...worldEnv, game, vehicle, pedestrians, traffic, mapMarkers, mapRoute, placeAt, proj });
const mapPin = createMapPin({ car, traffic, missions, pinRoute, mapRoute, mapMarkers, host: document.getElementById('where') });   // the player's own pin and the way there (Pòrtami ddà on the big map)
if (window.game) window.game.mapPin = mapPin;
// Multiplayer goes through one relay (src/online/online.js, docs/ONLINE.md), and nothing connects until the player says yes on its name card. ?p2p=off leaves it out: the game then has no multiplayer UI at all.
const net = (typeof __PD_ONLINE__ === 'undefined' || __PD_ONLINE__) && params.get('p2p') !== 'off' ? (await import('./online/online.js')).createOnline({ ...worldEnv, footSurface: (x,z) => Math.max(dancehall.surface?.(x,z)?.floor(x,z) ?? -Infinity,
  vehicle.walk.active.length ? vehicle.walk.floor(x,z,groundY(x,z)+.60) : -Infinity), props: propsApi, sun, pedestrians, parkedPose: () => lastVehiclePose, getOut: () => { if (!onFoot) { car.vx = car.vz = car.vf = 0; setOnFoot(true); } return onFoot; }, footState: () => ({ jump: footJump, lean: shoved()?.lean || brawl.stunned()?.lean || 0 }), slapped: slappedBy, game, vehicle, mapMarkers, getDrunk: () => drunk, missions, traffic, followRoute, sfida }) : {};
if (net.sharedStreets) streetSession = net;
game.onlineClock = net.isOnline; // follows the selected mode through reconnects
if (net.debug) field?.multiplayer?.(() => net.debug.stats, () => net.debug.streetStats);
const playlog = createPlayLog({ game, car, renderer, perf, getName: () => net.statsName?.() || '', getPlayers: () => net.players?.().length || 0, getMissionId: () => missions.state?.ev?.slot?.id, getShadow: () => renderer.shadowMap.enabled ? sun.shadow.mapSize.x : 0, getGfx: () => 'high' });
const suca = createSuca({ scene, D, skip: ctx.skip, drivable: DRIVABLE, mapMarkers, world, getVolume: () => game.settings.volume ?? 0.8 });
if (window.game) window.game.suca = suca;
let radio = null;   // (made below, after the UI)
const trains = params.get('trains') === 'off' ? null : createTrains(scene,car,groundY);
if (params.has('debug') && window.game) window.game.trains = trains;
const dancers = createDancers({ pedestrians, props: propsApi, game, camera, scene, groundY, anchor: proj(SPOTS.find(s => s[0] === 'Piazza Bellini')[1], SPOTS.find(s => s[0] === 'Piazza Bellini')[2]) });   // the folk dancers of Piazza Bellini on summer evenings (src/streetlife/dancers.js)
const dancehall = createDancehall({ pedestrians, game, camera, scene, groundY: (x,z) => groundY(x,z)+(raisedMask(x,z)?CURB:0), hooks });   // the Shakalab dancehall on the lawn of Piazza Magione, nights (src/streetlife/dancehall.js)
const tapes = createTapes({ scene, car, groundY, proj, mapMarkers, getRadio: () => radio, getVolume: () => game.settings.volume ?? 0.8, QUARTIERI });
if (window.game) window.game.tapes = tapes;
const goals = createGoals({ game, car, proj, quartieri: QUARTIERI, suca, tapes });
if (window.game) window.game.goals = goals;
const drunk = createDrunk({ game, car, missions });
const interiors = game.interior = createInteriors({ game, car, keys, mobile, renderer, missions, drunk, wallet, sfx });
if (window.game) Object.assign(window.game, {drunk,interiors});
// The mirror pass also rebuilds the forward crowd before the camera wobbles.
const drawPedestrians = cam => pedestrians.draw(cam, drunk.level > 0.001);
if (window.game) window.game.traffic = traffic;
traffic.bindClock(game.time);   // the knife-grinders work from 07:30 to 20:00 (src/traffic/arrotini.js)
// With the streamed world, a far start spot has to load before the lapa can find a road there. Returns a Promise that resolves once the start
// tile is at full detail and the lapa stands on its road (or after 12 s, so a shell transition never stays covered for ever).
function landAt(x,z,name) {
  const view = name && arrival(name,x,z,roadVerts,vehicle.sightClear);
  if (view) placeAt(...view); else placeAt(x,z);
}
const placeStart = (x, z, name) => new Promise(done => {
  try { placeAt(x, z); } catch (e) { /* no road yet */ }
  if (!world) return done();
  const t = setTimeout(done, 12000);
  world.teleport(x, z, () => { landAt(x, z, name); clearTimeout(t); done(); });
});
const cloud = createCloudSave(); cloud.start();
setupUI({ getMobile: () => traffic.vehicles.filter(mobileSeller), getArrotini: () => traffic.arrotini, cloud, game, goals, applySettings, missions, suca, tapes, mapMarkers, mapPin, getRadio: () => radio, world, net, camera, renderer, scene, vehicle, placeAt: placeStart, SPOTS, QUARTIERI, proj, groundY, D });
if (params.has('mapdebug') && window.game) window.game.goTo=game.goTo;
const updateSpisa = setupSpisa({makeBeacon:missions.makeBeacon,grillSites:missions.grillSites,game,car,wallet,drunk,scene,groundY,walls2d,raisedMask,CURB,traffic,pedestrians,shout:shouts.shout,sfx});
setupGamepad({ game, car, useOwnVehicle, stealNearbyCar, turnFootView: vehicle.turnFootView });
let footLookDrag = null;
const canLookOnFoot = () => game.state === 'play' && !game.garage && car.onFoot && !freeCam && !filmCam;
canvas.addEventListener('pointerdown', e => {
  if (!canLookOnFoot() || footLookDrag || (e.button !== 0 && e.button !== 2)) return;
  footLookDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
  e.preventDefault();
});
canvas.addEventListener('pointermove', e => {
  if (!footLookDrag || footLookDrag.id !== e.pointerId || !canLookOnFoot()) return;
  vehicle.turnFootView((footLookDrag.x - e.clientX) * 0.006, (e.clientY - footLookDrag.y) * 0.004);
  footLookDrag.x = e.clientX;
  footLookDrag.y = e.clientY;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(type, e => { if (footLookDrag?.id === e.pointerId) footLookDrag = null; });
}
canvas.addEventListener('contextmenu', e => { if (canLookOnFoot()) e.preventDefault(); });
radio = createRadio({ game }); // car radio (src/audio/radio.js): starts on the first tap/key; its controls live in the side menu
setSfxSource(() => radio);
const ambience = createAmbience({ camera, car, game, traffic, groundY, getWorld: () => world });
const footSound = createFootSound({ car });
const cityAudio = createCityAudio({ scene, camera, car, game, traffic, getRadio: () => radio, mapMarkers, groundY });   // on the radio's AudioContext, so also from the first tap
if (window.game) { window.game.cityAudio = cityAudio; window.game.ambience = ambience; import('./audio/sfx.js').then(m => { window.game.sfx = m; }); }
watchVersion(game, { busy: () => missions?.busy?.(), keys });   // a new version: a wall over the game, after the mission in progress (src/services/version.js)
const coords = createCoords({ game, car, camera, groundY, perf, minimap });
applyLook(); applySettings();
// [day/night] after setupUI so the saved start time and cycle speed are known. SUN_DIR becomes the live light direction (sun, then moon).
await envPrograms?.wait();   // asked for before the data arrived, so usually nothing is left to wait for
weather = createWeather({ scene, renderer, camera, game });
if (window.game) window.game.weather = weather;
const dayNight = createDayNight({ scene, renderer, sun, sky, hemi, camera, game, SUN_DIR, car, vehicle, world, weather, envPrograms });   // world: the streamed tiles' roads for the night light field
if (window.game) window.game.dayNight = dayNight;
clouds = createClouds({ scene, renderer, camera, sky, sun, hemi, game, SUN_DIR });   // after the day/night cycle: they read its sun, sky light and fog
if (window.game) window.game.clouds = clouds;
renderer.setOpaqueSort(cutoutsLast);   // solid draws, then cut-outs, then (as ever) the transparent ones; ?order=off for three's own order (src/render/engine-lean.js)
const lean = params.get('engine') !== 'off' ? createLeanEngine({ renderer, scene, camera, sun, world, parts: (params.get('lean') || 'occ,shadow,walk').split(',') }) : null; if (lean && window.game) window.game.lean = lean;   // ?engine=off draws as three.js does on its own (for comparing)
if (params.get('warm') === 'off') renderer.compile(scene, camera); // [perf pass] issue every program link up front so the driver compiles them in parallel instead of one by one on first use
// and the ones that arrive later (a tile's bridge or fence, a mission's beams, the shadow pass's depth programs, the drink shader) are linked when they join the scene, not at their first draw; ?warm=off for comparing
let uploadStreetMap;
const programs = createProgramGate(renderer);
let warmAhead = () => {}, warmDrip = () => false, twinMissing = null, prepareGarage = null, warmHeld = false, covered = false;
addEventListener('pd-cover', e => { covered = e.detail; });   // the squares of a transition (src/ui/transition.js) are over the whole screen
if (params.get('warm') !== 'off') {
  const warm = createWarm({ renderer, scene, camera, prewash: dayNight.prewash, programs });
  warm.first();
  warm.warmDepth();
  warm.warmLate();
  dayNight.warmNight();
  uploadStreetMap = warmStreetProps(warm.prepareOne, renderer);
  dancers.warmPatrol?.(warm.prepareOne);
  hooks.prep = warm.prepare;
  hooks.prepOne = warm.prepareOne;
  hooks.prepFade = warm.prepareFade;
  warmDrip = (loading = false) => { const menu = game.state === 'title' || !!game.garage; if (loading) return warm.drip(false, false, true); const shown = warm.drip(covered && !menu, !menu); if (UNSEEN.hold && !warm.fadesLeft && programs.allReady()) { UNSEEN.hold = null; warm.stats.held = performance.now() - liftAt; } return shown; };
  // A transition reveals nothing before its shaders are there (src/ui/transition.js): the drive waits for the last of what was put off; the title's own screens and the Garage draw none of it.
  hooks.programsReady = () => game.state === 'title' || game.garage ? programs.ready() : !warm.soonLeft && programs.ready() && programs.unfinished() <= 4;
  hooks.programsIdle = programs.ready;   // a tile's part waits outside the scene until its programs are linked (src/city/world.js place)
  hooks.initTex = t => renderer.initTexture(t);   // Send a texture to the GPU before its first draw (src/streetlife/pubs.js).
  drunk.warm(renderer);
  if (window.game) window.game.warm = warm;
  warmAhead = warm.ahead;
  twinMissing = warm.twinMissing;
  prepareGarage = () => warm.askAhead(() => game.prepareGarage?.());
  game.claimPrograms = warm.claim;
  warm.soon({ ask: () => { vehicle.prepareCabin(renderer); return true; } });
  warm.soon({ draw: true, ask: () => { vehicle.warmCabin(renderer); return true; } });
  // A restored context has no programs. Ask for all of them together again, as at the start: one at a time, each at its first draw, took a phone longer than the first load.
  canvas.addEventListener('webglcontextrestored', () => { renderer.compile(scene, camera); warm.again(); dayNight.warmNight(); });
}
// ?bench: the device measures itself and shows the numbers (src/diag/bench.js, docs/PERF.md). A file of its own that only this link fetches: without the parameter nothing of it loads or runs.
if (params.has('bench')) import('./diag/bench.js').then(m => m.runBench({ game, renderer, scene, camera, vehicle, world, lean, cutoutsLast, canvasStats, roadVerts, CHUNKS0: SHADE && CHUNKS0, sys: { traffic, pedestrians, world, dayNight, clouds, weather, minimap, sea, cityAudio, missions, roadwear, markets, shouts, net, drunk, suca, stadium, carretto, coords, playlog, horn, vehicle, props: propsApi } }));
// ?rec: the stutter recorder (src/diag/rec.js, docs/PERF.md). Also a file of its own that only this link fetches. `rec` stays null without the parameter: the loop below then does what it always did.
let rec = null;
if (params.has('rec')) import('./diag/rec.js').then(m => { rec = m.startRec({ game, renderer, camera, vehicle, world, perf, T, district: (x, z) => townAt(x, z) || areaAt(x, z) || 'Palermo', sys: { traffic, pedestrians, world, dayNight, clouds, minimap, sea, cityAudio, missions, roadwear, markets, shouts, net, drunk, suca, stadium, carretto, coords, playlog, horn, vehicle, props: propsApi } }); });
// The loading screen stays up until everything the first view can see is built (world.visiblePending() is 0 for two frames), so the title
// never shows tiles popping in; the rest of the ring keeps building behind it. The flyover clock holds at 0 meanwhile (a moving camera
// would bring new tiles into view), and world.hurry lets the streamer use most of each frame while the screen is covered. The wait is
// capped so a slow phone still gets in.
let titleT0 = -1, liftAt = 0;
// While the loading screen covers the canvas a drawn frame shows nobody anything, and drawing took a fifth of the load on a slow CPU: one frame in every LOAD_DRAW_MS is drawn (the draw is still what uploads
// textures and buffers and links programs, so it is not stopped; a longer gap made the load slower), the rest of each frame goes to the streamer, and the props builders, which take their turn in a draw, get it in every frame (drawing
// every frame instead built them no sooner). ?loaddraw=0 draws every frame, as before.
const LOAD_DRAW_MS = params.has('loaddraw') ? +params.get('loaddraw') : 250; let loadingUp = true, loadDrawn = -1e9;
UNSEEN.on = true;
if (world) world.hurry = 2;   // 2: the long build budget of the first loading screen (src/city/world.js cfg.loadMs)
(function waitForCity(t0 = performance.now(), calm = 0) {
  calm = !world || world.visiblePending() === 0 ? calm + 1 : 0;
  const settled = calm >= 2 || performance.now() - t0 >= 25000;
  if (settled) warmAhead();
  if (!settled || !programs.open()) {
    if (settled && prepareGarage) { prepareGarage(); prepareGarage = null; }
    warmDrip(true);   // while the driver has room it gets the programs of what comes after the title, so the first drive does not wait for them
    // The first quiet frame has the near geometry. Draw it under cover
    // instead of deferring all its buffer uploads to the first reveal.
    if (calm === 1) loadDrawn = -Infinity;
    uploadStreetMap?.();
    if (params.get('warm') !== 'off') missions.warmRival?.();
    return requestAnimationFrame(() => waitForCity(t0, calm));
  }
  if (world) world.hurry = false;
  if (params.get('warm') !== 'off') {
    signage.warm(renderer);
  }
  const el = document.getElementById('loading');
  loadingUp = UNSEEN.on = false; UNSEEN.hold = twinMissing; dropEarly();
  titleT0 = liftAt = performance.now();
  if (window.pdLoading) pdLoading.leave(() => { titleT0 = performance.now(); });   // the screen fades out, then the squares flip away (src/loading-tips.js); the screen stays in the page, hidden, for the long transitions
  else { el.classList.add('out'); setTimeout(() => el.classList.add('gone'), 500); }
  prewarmAudio(1);   // one spare audio context: the first one the page makes opens the audio device (100 to 200 ms, the rest are about 1 ms), so it is made here and not in the first tap (src/audio/audio-recover.js). Not before the lift: that would hold the first screen back
})();
let last = performance.now(), acc = 0, rotHeld = false;
const STEP = 1 / 120;
// What is drawn is the lapa between its last two physics steps, not at the last one: on a display that shows 120 frames a second the steps a frame gets come out 0, 1 or 2 by the hair the refresh
// clock is off, so the lapa would stand still for a frame and jump the next, and the chase camera, which looks at it from behind, would pitch up and down by the jump. The physics is untouched; only
// updateVisual and updateCamera see the blend (drawBlend(true) ... drawBlend(false)), and the true state goes back at once, so everything else (net, sea, missions, the sun) reads the steps as they were.
// ?lerp=off draws the last step as before.
const LERP = new URLSearchParams(location.search).get('lerp') !== 'off';
const BLEND = ['x', 'z', 'th', 'hop', 'lift', 'pitch', 'roll', 'lean', 'steer'], prevPose = {}, curPose = {}, mixed = {};
let blended = false;
const savePose = () => { for (const k of BLEND) prevPose[k] = car[k]; };
function drawBlend(on) {
  if (on) {
    const a = acc / STEP;
    if (!LERP || game.state !== 'play' || !(a > 0) || prevPose.x === undefined || car.flying || Math.abs(car.x - prevPose.x) > 3 || Math.abs(car.z - prevPose.z) > 3) return;
    const dth = Math.atan2(Math.sin(car.th - prevPose.th), Math.cos(car.th - prevPose.th));
    if (Math.abs(dth) > 1) return;
    const f = a > 1 ? 1 : a;
    for (const k of BLEND) { curPose[k] = car[k]; car[k] = k === 'th' ? car.th - dth * (1 - f) : prevPose[k] + (car[k] - prevPose[k]) * f; mixed[k] = car[k]; }
    blended = true;
  } else if (blended) {
    blended = false;
    for (const k of BLEND) car[k] = curPose[k] + (car[k] - mixed[k]);   // (what the drawing changed in the pose, a knock on the pitch, stays)
  }
}
const recovery = watchWorldRecovery(canvas, game, world);
watchGlContext(canvas);   // a context that stays lost: say so and offer a reload (src/render/glcontext.js)
const checkFrames = params.has('framecheck') ? frameCheck(params.get('framecheck') === 'trip') : null;
let probe, probing = false, firstWorldDraw = true;
renderer.setAnimationLoop(now => {
  if (recovery.lost) return;
  if (rec) rec.begin(now);
  const skip = perf.frame(now);
  if (!skip) {
    const began = checkFrames && performance.now();
    if (field) {
      const active = !loadingUp && !interiors.active && !game.garage && game.state === 'play' && !game.noRender && !document.hidden;
      field.frame(now, car, active, onFoot);
      probing = active;
      if (probing) {
        probe ||= createFrameProbe(renderer, world, field);
        probe.begin(now, car, camState.mode);
      } else if (probe) probe.reset();
    }
    frame(now);
    if (checkFrames) checkFrames(!loadingUp && !game.garage && game.state === 'play' && !game.noRender, began, car);
  } else { field?.skip(); if (probing && field?.timing) probe.skip(); }
  if (rec) rec.end(skip);
});
function frame(now) {
  propsApi.beginFrame?.();
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); const away = now - last; last = now; // never negative (headless virtual time)
  if (game.garage && (interiors.active || interiors.near)) interiors.outside();
  if (game.garage) { // the Garage: draw its scene and nothing else, so the street is exactly as it was when we come back (the flyover clock is held too)
    if (titleT0 >= 0) titleT0 += Math.max(0, away);
    acc = 0; if (!programs.open()) return;   // the vehicle just picked is still being linked: what was there stays up, and the menu answers meanwhile
    if (!loadingUp && warmDrip()) warmHeld = true;   // the queue goes on under the menus, so the city is ready sooner
    shouts.update(0); game.garage.frame(dt, now / 1000);   // (shouts: clears the street's balloons, which would stand over the Garage)
    clouds.noShadows?.();   // the vehicles' materials carry the clouds' shadows, and the Garage stands at the city's origin
    renderer.render(game.garage.scene, game.garage.camera);
    return;
  }
  // Behind the loading screen, between two drawn frames (LOAD_DRAW_MS), only the city is built and the street fills up. The sea, the map, the missions, the light and the rest have nobody to show
  // themselves to: they had more of the processor than the city did, which stood ready to be built. They run in the frames that are drawn, so everything is where it should be at the first picture.
  if (loadingUp && loadDrawn > 0 && performance.now() - loadDrawn < LOAD_DRAW_MS) {
    traffic.update?.(dt, camera);
    pedestrians.update?.(dt, camera);
    net.update?.(dt);
    world?.update(dt, camera, null);
    propsApi.pump?.(camera);
    return;
  }
  // the "turn your phone" prompt covers the screen in portrait: the game waits behind it (paused, with no menu opened) and goes on when the phone is turned
  if (mobile.rotatePrompt()) { if (game.state === 'play') { game.pause(); rotHeld = true; } } else if (rotHeld) { rotHeld = false; game.resume(); }
  if (interiors.update(dt, away / 1000)) { acc = 0; shouts.update(0); net.update?.(dt); return; }
  avatar?.advance(game.state === 'play' ? dt : 0, sfida?.active() || game.state === 'title');
  if (game.state === 'play') {
    beginImpactFrame();
    vehicle.updateWalk(car,dt);
    for (acc += dt; acc >= STEP; acc -= STEP) {
      savePose();
      // The props solver assumes the player is the full size and mass of a car.
      // Applying it to the pedestrian pushes the actor back from parked props
      // every fixed step, which can cancel the small walking displacement.
      // Foot movement already has its own wall and map-boundary collision in
      // walkPhysics; keep the vehicle-only props response out of this branch.
      if (onFoot) { walkPhysics(STEP); vehicle.footStep(); net.pushWalker?.(car); stepCoast(STEP); if (!vehicle.coast.active) propsApi.stepLoose?.(STEP); }   // (stepCoast's props pass steps what is loose itself)   // stepLoose: what was knocked flying (a Sciarra's sweep) still lands
      else physics(STEP);
      const high = car.agl > 3, wet = car.wet > 0.5;   // up in the air the street cannot touch the lapa (src/player/vehicle-air.js); on the water there are no potholes or sand
      if (!onFoot) {
        if (!high) { traffic.collidePlayer?.(car); pedestrians.collidePlayer?.(car); net.collidePlayer?.(car); }
        if (!high && !wet) roadwear.collidePlayer?.(car, STEP);
        if (!high) {
          propsApi.collidePlayer?.(car, STEP);
          collideDrivenWithAbandoned();
        } else propsApi.stepLoose?.(STEP);
        if (!high && !wet) world?.drivePlayer(car, STEP); /* world: off-road grip and bumps */
      }
    }
  } else acc = 0;
  if (probing) probe.physics();
  if (game.state !== 'pause') {
    traffic.update?.(dt, camera);
    if (probing) probe.phase('traffic');
    pedestrians.update?.(dt, camera);
    if (probing) probe.phase('crowd');
  }
  brawl.update(game.state === 'play' ? dt : 0, onFoot);
  sfida?.update(dt);
  if (game.state === 'play') trains?.update(dt);
  dancers.update(dt);   // after the crowd's step: the people it places are drawn by pedestrians.draw below; it holds still (and the song stops) while the game is paused
  dancehall.update(dt);   // the Shakalab dancehall of Piazza Magione at night (src/streetlife/dancehall.js), the same way
  cityAudio.update(dt, game.state === 'pause'); ambience.update(dt);
  vehicle.audio.setRoom(radio?.heard ? 0 : 1);   // the engine comes up when no music is on
  if (game.state === 'play') { missions.update?.(dt); mapPin.update(dt); }
  drunk.update(dt, away / 1000);
  updateSpisa();
  if (game.state === 'play') { suca.update(dt, car); tapes.update(dt, car); }
  if (game.state === 'play') { stadium.update(dt); carretto.update(dt); ramps.update(dt); markets.update(dt); }
  coords.update();
  roadwear.update?.(dt);
  net.update?.(dt);
  playlog.update(dt);
  shouts.update(game.state === 'pause' ? 0 : dt);
  hitPops.update(game.state === 'pause' ? 0 : dt);
  horn.update(dt, game.state === 'play');
  // sea.update animates the water; checkPlayer ends the run when the lapa drives into the sea.
  sea.update?.(dt, camera);
  if (!onFoot && car.wet > 0.05 && game.state === 'play') sea.wake?.(car, dt, vehicle.getDimensions(hullSize));   // a lapa on floats: foam and spray (src/environment/sea.js)
  // world: the baked coastline only covers the centro, so outside it the manifest's land polygon decides what is dry
  if (!onFoot && game.state === 'play' && !(world && world.isLand(car.x, car.z))) sea.checkPlayer?.({ car, game, vehicle, placeAt, shout: shouts.shout });

  treeWind.value = (treeWind.value + Math.min(dt, 0.1)) % 600;   // the trees sway (src/props/tree-detail.js)
  windLitter.update(game.state === 'pause' ? 0 : dt);   // the litter in the wind (src/environment/wind-litter.js)
  dayNight.update(dt); // advances the clock (offline pauses with play) and relights everything; rewrites SUN_DIR
  drawBlend(true);
  const carPos = vehicle.updateVisual(dt);
  cassaroContact(car, vehicle, onFoot);
  const spriteMode = !avatar;
  pedestrian.sprite.visible = spriteMode && pedestrian.ready && (onFoot || !!hop);
  let water = 0, swing = -1;
  if (onFoot) {
    const floorY = groundY(car.x, car.z) + (car.deck || 0) + (raisedMask(car.x, car.z) ? CURB : 0), moving = Math.abs(car.vf) > 0.12;
    pedestrian.t += dt * (moving ? Math.min(3.6, 1.15 * Math.sqrt(Math.abs(car.vf))) : 0);   // walk cycles a second: a faster gait is a longer stride as well as a quicker one (the same 1.9 at the walk, 2.4 at the jog, 3 at the run; was capped at 2.3, so the run slid)
    const sk = car.swimK || 0, swimY = SEA_Y - SWIM_SINK + 0.06 * Math.sin(performance.now() / 260);   // swimming: down to the shoulders, bobbing
    pedestrian.sprite.position.set(car.x, sk > 0.01 ? floorY + (swimY - floorY) * sk : floorY + footJump + (sfida?.lift() || 0), car.z);
    pedestrian.shadow.position.set(car.x, floorY + 0.025, car.z); pedestrian.shadow.visible = sk < 0.5;
    if (car.swim && game.state === 'play') {   // the stroke's little wake, and a splash now and then
      const sp = Math.abs(car.vf); Object.assign(swimFx, { x: car.x + Math.sin(car.th) * 1.1, z: car.z + Math.cos(car.th) * 1.1, th: car.th, vf: sp * 2.6, vx: car.vx, vz: car.vz });
      sea.wake?.(swimFx, dt);
      if (sp > 0.5 && (swimSplashT -= dt) <= 0) { swimSplashT = 1.4 - sp * 0.2; sea.dip?.(car.x + Math.sin(car.th) * 0.4, car.z + Math.cos(car.th) * 0.4, 0.6, car.vx, car.vz, true); }
    }
    slap.update(game.state === 'pause' ? 0 : dt, car.x, floorY + footJump, car.z, car.th);
    swing = slap.pose();
    pedestrian.sprite.rotation.z = brawl.stunned()?.lean || shoved()?.lean || sfida?.lean() || 0;
    if (!spriteMode) {
      water = sk;
      pedestrian.sprite.position.y += sk * SWIM_SINK; // skin animation handles submersion
      pedestrian.sil.visible = false;
    } else {
      const a = Math.atan2(camera.position.x - car.x, camera.position.z - car.z), rel = Math.atan2(Math.sin(a - car.th), Math.cos(a - car.th));
      let dir = 1, flip = false;
      if (Math.abs(rel) < Math.PI / 4) dir = 0;
      else if (Math.abs(rel) > Math.PI * 3 / 4) dir = 2;
      else { dir = 1; flip = rel < 0; }   // the side cell faces left: flip it when the camera sees the person's right side (was rel > 0, so side views faced backwards)
      const phase = Math.floor(pedestrian.t * 4) % 4; let cell = moving ? 3 + phase * 3 + dir : dir;
      // during a swing the sprite shows the swing sheet (when this person has one)
      const swingTex = swing >= 0 ? driver.slapTexture() : null, map = swingTex || driver.streetTexture(), cells = swingTex ? 9 : 15;
      if (swingTex) cell = swing * 3 + dir;
      if (pedestrian.sprite.material.map !== map) { pedestrian.sprite.material.map = map; pedestrian.cell = -1; }
      if (cell !== pedestrian.cell || flip !== pedestrian.flip) {
        const u0 = cell / cells, u1 = (cell + 1) / cells, l = flip ? u1 : u0, r = flip ? u0 : u1;
        pedestrian.uv.setXY(0, l, 1); pedestrian.uv.setXY(1, r, 1); pedestrian.uv.setXY(2, l, 0); pedestrian.uv.setXY(3, r, 0); pedestrian.uv.needsUpdate = true;
        pedestrian.cell = cell; pedestrian.flip = flip;
      }
      pedestrian.sprite.rotation.y = a;
      {   // in the sun the outline, in the shade the blob (asked of the crowd, which knows the walls and the sun)
        const S = pedestrian.silOn && pedestrian.sprite.visible && sk < 0.5 ? pedestrians.sunAt?.(car.x, car.z) : null, on = !!S && S.sun > 0, sl = pedestrian.sil;
        sl.visible = on; if (on) pedestrian.shadow.visible = false;
        if (on) {
          let ax = S.hz, az = -S.hx; if ((camera.position.z - car.z) * ax - (camera.position.x - car.x) * az < 0) { ax = -ax; az = -az; }   // across the sun's way, the same hand as the picture on screen
          sl.material.map = map; sl.matrix.set(ax, -S.hx * S.len, 0, car.x, 0, 0, 1, floorY + 0.03, az, -S.hz * S.len, 0, car.z, 0, 0, 0, 1); sl.matrixWorldNeedsUpdate = true;
        }
      }
    }
    if (hop && hop.mode === 'out') {   // from the vehicle's side to the feet: the offset shrinks to nothing along a little arc
      if (avatar || pedestrian.sprite.visible) hop.t += game.state === 'pause' ? 0 : dt;   // the first time out the sprite is still being put together: the hop waits for it
      const k = Math.min(1, hop.t / HOP_T), e = 1 - (1 - k) * (1 - k), p = pedestrian.sprite.position;
      p.set(hop.x + (p.x - hop.x) * e, hop.y + (p.y - hop.y) * e + hopArc(k), hop.z + (p.z - hop.z) * e);
      pedestrian.sprite.scale.setScalar(0.8 + 0.2 * e);
      if (k >= 1) { hop = null; pedestrian.sprite.scale.setScalar(1); }
    }
  } else if (hop && hop.mode === 'in') {   // from where you stood into the vehicle, shrinking a little; then no sprite at all
    hop.t += game.state === 'pause' ? 0 : dt; const k = Math.min(1, hop.t / HOP_T), e = k * k, ty = carPos.y + 0.45;
    if (k >= 1 || Math.hypot(car.x - hop.x, car.z - hop.z) > 9) { hop = null; car.hopIn = false; pedestrian.sprite.visible = false; pedestrian.sprite.scale.setScalar(1); }
    else {
      pedestrian.sprite.position.set(hop.x + (car.x - hop.x) * e, hop.y + (ty - hop.y) * e + hopArc(k), hop.z + (car.z - hop.z) * e);
      pedestrian.sprite.scale.setScalar(1 - 0.3 * e);
      pedestrian.sprite.rotation.y = Math.atan2(camera.position.x - pedestrian.sprite.position.x, camera.position.z - pedestrian.sprite.position.z);
    }
  } else if (pedestrian.sprite.visible) pedestrian.sprite.visible = false;   // in a vehicle the walker is never drawn (the owner saw it still there after getting in)
  if (footDebug) footDebug.update({ actor: car, onFoot, traffic: traffic.vehicles, abandoned: abandonedVehicles, current: onFoot ? lastVehiclePose : { x: car.x, z: car.z, th: car.th, ...vehicle.getDimensions() }, selected: stealTarget, interactionRadius: INTERACTION_REACH, collision: footCollision });
  const sunY = car.flying ? Math.min(carPos.y, groundY(car.x, car.z) + 25) : carPos.y;   // up in the air the shadows stay on the city below (the shadow box is 320 m wide)
  sun.position.set(carPos.x, sunY, carPos.z).addScaledVector(SUN_DIR, 300);
  sun.target.position.set(carPos.x, sunY, carPos.z);
  if (game.state === 'play' && !freeCam && !filmCam) setTreeFocus(carPos.x, carPos.y + 1.1, carPos.z); else setTreeFocus(0, -1e5, 0);   // trees in the way of the lapa fade (src/props/tree-detail.js)

  if (freeCam) { vehicle.hideCockpit(); freeCam(); }
  else if (sfida?.camOn() && game.state !== 'title') { vehicle.hideCockpit(); sfida.camera(camera, game.state === 'pause' ? 0 : dt, () => updateCamera(dt)); }
  else if (filmCam && game.state === 'play') { vehicle.hideCockpit(); filmCam(camera, car, dt); }
  else if ((game.state === 'title' || game.state === 'pause') && game.titleCam && !game.spisaUI?.isOpen()) { vehicle.hideCockpit(); if (camera.near !== 1.5) { camera.near = 1.5; camera.updateProjectionMatrix(); } game.titleCam(camera, titleT0 < 0 ? 0 : (now - titleT0) / 1000); }   // flyover on the title, the garage turntable from the side menu; high above the roofs, so a far near plane and a sharp depth buffer
  else updateCamera(game.state === 'pause' ? 0 : dt);   // paused, the lapa stands still but keeps its speed: with time going on the camera's buzz (it grows with speed) shook the whole picture
  if (avatar) {
    const jump = footJump > 0 ? (jumpLaunch-footJumpV)/(2*jumpLaunch) : null;
    avatar.draw(game.state === 'pause' ? 0 : dt, pedestrian.sprite, jump, footTurn, water, swing, sfida?.body?.(), hop);
  }
  footSound.update(avatar, footJump, game.state === 'play', WX.wet);
  drawBlend(false);
  if (world) world.overview = game.state === 'title';
  if (game.state === 'title') car.boostT = 0;   // the push after a good mission is lost when play is left (back to the title)
  boostChip.update();
  if (probing) probe.mark();
  traffic.draw?.(camera, SUN_DIR, (!game.noRender && vehicle.needsMirrorFrame(now)) || drunk.level > 0.001 || drunk.post); // keep rear traffic on frames that refresh the mirrors
  if (probing) probe.phase('traffic');
  // Traffic fills the passenger slots before the shared crowd batch is submitted.
  drawPedestrians(camera); // the crowd's instances, for where the camera is now
  if (probing) probe.phase('crowd');
  world?.update(dt, camera, probing ? probe : null); // stream tiles around the camera
  if (probing) probe.world();
  clouds.update(dt); // after dayNight.update (it reads the lights and may thicken the fog inside a cloud) and once the camera is placed (the puffs face it and are sorted from it)
  if (probing) probe.mark();
  mobile.setFlying(!car.onFoot && car.flying && !vehicle.air.state.rest);
  updateHud(dt);
  minimap.draw(dt);
  if (probing) probe.phase('hud');
  if (groundGuide) { groundGuide.mesh.visible = !sfida?.active(); groundGuide.update(dt); }   // no marks on the road during a Sciarra (the owner, 11 Dec 2026)
  if (loadingUp && LOAD_DRAW_MS > 0) { const tn = performance.now(); if (tn - loadDrawn < LOAD_DRAW_MS) { propsApi.pump?.(camera); return; } loadDrawn = tn; }
  propsApi.held = loadingUp || covered || recovery.rebuilding;   // the props' turn comes before the question, not inside the draw: what it asks for would stand in front of whatever the draw still needs
  if (!loadingUp && warmDrip()) warmHeld = true;   // something showed itself before its shader's turn: the picture on the screen stays until the shader is there
  if (warmHeld) { if (!programs.open()) return; warmHeld = false; }
  if (propsApi.held) { propsApi.pump?.(camera); warmAhead(); if (!programs.open()) return; }
  if (!game.noRender) {
    if (probing) probe.draw();
    vehicle.drawCockpitDisplays(renderer, radio?.view, now, drawPedestrians, minimap, hudStreet || hudLand, game.settings.units);
    const body = vehicle.beginBodyLens();
    if (probing) probe.scene();
    try {
      drunk.render(renderer, scene, camera, !!freeCam, probing ? probe : null);
      discardDepth?.();
    }
    finally { vehicle.endBodyLens(body); if (probing) probe.end(); }
    if (recovery.rebuilding) recovery.drawn(now);
    if (firstWorldDraw) { firstWorldDraw = false; field?.stage('draw'); }
  }
}

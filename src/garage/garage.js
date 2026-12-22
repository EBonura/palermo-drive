// Garage data: the bases (seven, the lorry and the city bus), the customisation catalogue, the fare wallet and the saved setup of each base. Owned by the driving work.
// Pure data and persistence (no three.js), so the shell (src/garage/garage-ui.js) and the vehicle (src/player/vehicle.js) can both import it.
//
// The garage works in two steps: choose a BASE vehicle (VEHICLES), then customise it by category (CATEGORIES -> PARTS, LIVERIES).
// Every base remembers its own paint and parts (st.cfg[base]); the last base you used is the one you drive. Parts you buy stay
// yours and can be fitted to any base they apply to (partOpts).
//
// Money: the "Turisti affamati" mode credits every paid fare by dispatching a 'pd-fare' window event ({ detail: { amount } },
// see the one-line hook in src/events/missions.js). The wallet persists in localStorage and is spent on vehicles and parts in the Garage.
// A wallet saved in debt (the pen sellers charged into debt until 11 December 2026) is kept: nothing can be bought while it is below the price, fines, thefts and the pen (debit)
// take nothing from a wallet at or below zero, and fares pay the debt off first.
// Test links: ?cash=500 (adds cash for this page load), ?own=all (everything unlocked, nothing saved),
// ?veh=vespa&liv=rosso&parts=spoiler:gt,neon:rosa,rims:spinner (forces the look for screenshots, nothing saved).
// A custom colour is a livery id "c" + body hex, optionally "-" + trim hex: ?liv=cc42f2a-f2f0ea

import { TIER_PRICE } from '../progress/economy.js';

const KEY = 'palermoDrive.garage.v1';        // the save format is versioned inside the payload (ver 2: per-base setups)
const SETTINGS_KEY = 'palermoDrive.settings.v1';

// kind: 'lapa' (three wheels, tips), 'bike' (two wheels, leans, wheelies), 'car' (four wheels, grips)
// stats: the six of STATS below, out of 10 (speed, acceleration, grip, stability, nitro, style). They rise with price and depth in the Mezzi tree, every vehicle at least
// as good as the one it hangs from and the cheaper ones (the owner's rebalance, 5 December 2026), and the handling in src/player/vehicle.js PRESET follows them: top gear speed
// from speed, first gear thrust from acceleration, lateral grip from grip, the tipping threshold of the lapas from stability, the seconds of nitro from nitro.
const CAMION_PRICE = 200;                   // the top of the cargo line, after the Cassone (the owner, 5 December 2026)
const CAMION_STATS = [7, 7, 7, 9, 7, 7];    // the owner, 5 December 2026: better than the Cassone everywhere, slower than the Tascia; src/player/vehicle.js PRESET.camion drives to them
const AUTOBUS_PRICE = 300;                  // the city bus, after the camion (200)
const AUTOBUS_STATS = [8, 8, 8, 9, 8, 8];    // the owner, 5 December 2026: better than the Camion (7, 7, 7, 9, 7, 7) everywhere; src/player/vehicle.js PRESET.autobus drives to them
// Five stats since 7 Dec 2026 (the owner: "5 for the driving"): Tinuta and Stabilità are one Tinuta. The six-number lists below are kept as written and folded here
// (Tinuta = the two averaged, rounded up), and a part's Stabilità ticks count as Tinuta (TN).
const five = st => (Array.isArray(st) && st.length === 6 ? [st[0], st[1], Math.ceil((st[2] + st[3]) / 2), st[4], st[5]] : st);
const V = (id, kind, name_it, name_en, sub_it, sub_en, price, stats, desc_it, desc_en) => ({ id, kind, name_it, name_en, sub_it, sub_en, price, stats: five(stats), desc_it, desc_en });
export const VEHICLES = [
  V('calessino', 'lapa', 'Calessino', 'Calessino', 'Il taxi dei turisti', 'The tourist taxi', 0, [6, 6, 5, 5, 5, 1],
    'Scarrozza i turisti da Quattro Canti al Foro Italico, musica a palla.', 'Carries tourists from Quattro Canti to Foro Italico, music blasting.'),
  V('cassone', 'lapa', 'Lapa Cassone', 'Cargo lapa', 'Cassoni di arance', 'Crates of oranges', 40, [7, 7, 6, 8, 5, 2],
    'Cassoni di arance e limoni: lenta, carica e pronta a ribaltarsi.', 'Crates of oranges and lemons: slow, loaded and ready to tip over.'),
  V('lapa50', 'lapa', 'Lapa 50', 'Lapa 50', 'Il furgoncino', 'The little van', 20, [6, 7, 6, 5, 5, 2],
    'Il furgoncino di Ballarò: piccolo, svelto e sempre in ritardo.', 'The Ballarò market van: small, quick and always late.'),
  V('vespa', 'bike', 'Vispinu', 'Vispinu', 'Classica, rotonda', 'Classic and round', 90, [8, 8, 7, 6, 7, 4],
    'Mezza Palermo ci va al mare: rotonda, scattante, pronta all’impennata.', 'Half of Palermo rides one to the beach: round, nippy, ready to wheelie.'),
  V('scooterone', 'bike', 'Scooterone', 'Big-wheel scooter', 'Ruote grandi, bauletto', 'Big wheels, top box', 140, [9, 8, 8, 8, 7, 4],
    'Ruote grandi e bauletto: si mangia le buche e non si ferma mai.', 'Big wheels and a top box: eats potholes and never slows down.'),
  V('motorino', 'bike', 'Motorino', 'Little motorbike', 'Nudo, nervoso', 'Naked and twitchy', 60, [8, 8, 6, 5, 6, 3],
    'Il cinquantino nervoso: due ruote, zero pazienza, mille impennate.', 'The twitchy little bike: two wheels, zero patience, a thousand wheelies.'),
  V('tascia', 'car', 'Macchina tascia', 'Tamarro hatchback', 'Bassa, rumorosa, tutta adesivi', 'Low, loud, all stickers', 250, [9, 9, 9, 8, 8, 5],
    'La tamarra: bassa, rumorosa, bassi nel baule e adesivi ovunque.', 'The tamarro special: low, loud, bass in the boot and stickers everywhere.'),
  // The lorry (the vehicle work, 5 December 2026). APPENDED LAST: the online info frame carries the index in this list (src/online/wire.js), so a game from before
  // reads a lorry as the lapa. In the Mezzi tree it follows the Cassone (src/garage/garage-ui.js TREE), at CAMION_PRICE with the owner's CAMION_STATS.
  V('camion', 'car', 'Camion', 'Lorry', 'Il bestione del mercato', 'The market heavyweight', CAMION_PRICE, CAMION_STATS,
    'Il vecchio camion dell’ortofrutta: lento a partire, largo in curva, lungo in frenata.', 'The old lorry from the fruit market: slow off the line, wide in the bends, long on the brakes.'),
  // The city bus of AMAT, twelve metres (the vehicle work, 5 December 2026: "the 803 should be buyable"). APPENDED LAST, AFTER THE LORRY, for the same reason: its
  // index is what the online info frame carries. In the Mezzi tree it follows the camion (src/garage/garage-ui.js TREE; the owner, 5 December 2026);
  // it is also what a bus taken from the street drives as (src/main.js vehicleTypeForStreetModel).
  // AUTOBUS_PRICE and AUTOBUS_STATS are placeholders. The line on its destination board is the part 'line' below.
  V('autobus', 'car', 'Autobus', 'City bus', 'L’ottocentotré, quando passa', 'The 803, when it turns up', AUTOBUS_PRICE, AUTOBUS_STATS,
    'Dodici metri di AMAT: parte piano, frena lungo e in curva la coda va dove vuole lei. Il numero lo scegli tu.', 'Twelve metres of AMAT: slow away, long on the brakes, and in a bend the tail goes where it likes. You choose the number.'),
];
// Event-only vehicles: not in the garage, never saved as your vehicle (the "corse clandestine" night event swaps one in).
export const EVENT_VEHICLES = [{ id: 'sulky', kind: 'horse', name_it: 'Calesse da corsa', name_en: 'Racing sulky', price: 0 }];
export const vehicleById = id => VEHICLES.find(v => v.id === id) || EVENT_VEHICLES.find(v => v.id === id) || VEHICLES[0];

// Paint presets per vehicle. The Calessino keeps its three original liveries; the others share a "rosanero" (Palermo pink and black).
// color is the swatch shown in the garage. Models read the matching entry in src/player/vehicle-art.js. Paint is free.
const P = (id, name_it, name_en, color) => ({ id, name_it, name_en, color });
const ROSANERO = P('rosanero', 'Rosanero', 'Pink and black', '#f08cb4');
export const LIVERIES = {
  calessino: [P('blu', 'Blu reale', 'Royal blue', '#1d4fd0'), P('bianco', 'Bianco e bordeaux', 'White and burgundy', '#f1efe8'), P('carretto', 'Carretto siciliano', 'Sicilian cart', '#f0c000'), ROSANERO,
    P('verde', 'Verde Conca d\'Oro', 'Conca d\'Oro green', '#2f7a52'), P('rosso', 'Rosso ciliegia', 'Cherry red', '#c42f2a'), P('nero', 'Nero e oro', 'Black and tan', '#25262a')],
  cassone: [P('verde', 'Verde fruttivendolo', 'Greengrocer green', '#4f8a55'), P('azzurro', 'Azzurro', 'Sky blue', '#6aa7d8'), P('giallo', 'Giallo limone', 'Lemon yellow', '#f0c92a'), ROSANERO,
    P('rosso', 'Rosso', 'Red', '#c9342a'), P('arancio', 'Arancio', 'Orange', '#ee7a1e'), P('crema', 'Crema', 'Cream', '#efe2bf')],
  lapa50: [P('bianco', 'Bianco', 'White', '#f1efe8'), P('rosso', 'Rosso pomodoro', 'Tomato red', '#c9342a'), P('azzurro', 'Azzurro', 'Sky blue', '#6aa7d8'), ROSANERO,
    P('verde', 'Verde', 'Green', '#4f8a55'), P('giallo', 'Giallo', 'Yellow', '#f0c92a'), P('nero', 'Nero e oro', 'Black and gold', '#25262a')],
  vespa: [P('menta', 'Verde menta', 'Mint green', '#8fd0b0'), P('crema', 'Crema', 'Cream', '#efe2bf'), P('rosso', 'Rosso', 'Red', '#c42f2a'), P('azzurro', 'Azzurro', 'Sky blue', '#5aa0d8'), ROSANERO,
    P('nero', 'Nero', 'Black', '#25262a'), P('giallo', 'Giallo', 'Yellow', '#f0c92a'), P('bianco', 'Bianco', 'White', '#f2f0ea')],
  scooterone: [P('grigio', 'Grigio metallo', 'Metal grey', '#8e949b'), P('nero', 'Nero', 'Black', '#25262a'), P('perla', 'Bianco perla', 'Pearl white', '#f2f0ea'), P('rosso', 'Rosso', 'Red', '#c42f2a'), ROSANERO,
    P('blu', 'Blu notte', 'Night blue', '#1d3f8a'), P('verde', 'Verde bosco', 'Forest green', '#2f6b4a'), P('oro', 'Oro', 'Gold', '#c9a23a')],
  motorino: [P('nero', 'Nero opaco', 'Matt black', '#2a2b2e'), P('rosso', 'Rosso', 'Red', '#c42f2a'), P('arancio', 'Arancio', 'Orange', '#ee7a1e'), P('verde', 'Verde acido', 'Acid green', '#9ad12e'), ROSANERO,
    P('bianco', 'Bianco', 'White', '#f2f0ea'), P('blu', 'Blu', 'Blue', '#1d4fd0'), P('viola', 'Viola', 'Violet', '#7a3bc0')],
  sulky: [P('baio', 'Baio', 'Bay', '#7a4a2a'), P('sauro', 'Sauro', 'Chestnut', '#a8582a'), P('morello', 'Morello', 'Black', '#26262a'), P('grigio', 'Grigio', 'Grey', '#aaaaaa')],
  camion: [P('blu', 'Blu sbiadito', 'Faded blue', '#5f90b8'), P('rosso', 'Rosso', 'Red', '#b3382c'), P('verde', 'Verde Conca d\'Oro', 'Conca d\'Oro green', '#3f7a4e'), P('bianco', 'Bianco e rosso', 'White and red', '#ece9de'), ROSANERO],
  autobus: [P('amat', 'Bianco e blu AMAT', 'AMAT white and blue', '#f4f3ee'), P('crema', 'Crema dell’806', 'Cream of the 806', '#ece3c2'), ROSANERO, P('giallo', 'Giallo scuolabus', 'School-bus yellow', '#f0c92a'), P('verde', 'Verde', 'Green', '#3f7a4e')],
  tascia: [P('viola', 'Viola metallizzato', 'Metallic purple', '#7a3bc0'), P('arancio', 'Arancio sole', 'Sun orange', '#f07a14'), P('giallo', 'Giallo', 'Yellow', '#f2d020'), P('nero', 'Nero lucido', 'Gloss black', '#1b1b20'), ROSANERO,
    P('rosso', 'Rosso', 'Red', '#c9342a'), P('azzurro', 'Azzurro elettrico', 'Electric blue', '#2aa6e0'), P('bianco', 'Bianco', 'White', '#f2f0ea')],
};
export const defaultLivery = type => (LIVERIES[type] || LIVERIES.calessino)[0].id;

// Custom colours: the body and the details (trim) picked from a palette. The id carries both colours, so it travels in the look unchanged.
export const PALETTE = [
  P('rosso', 'Rosso', 'Red', '#c42f2a'), P('arancio', 'Arancio', 'Orange', '#ee7a1e'), P('giallo', 'Giallo', 'Yellow', '#f2d020'), P('lime', 'Lime', 'Lime', '#9ad12e'),
  P('verde', 'Verde', 'Green', '#2f7a52'), P('turchese', 'Turchese', 'Teal', '#17a398'), P('azzurro', 'Azzurro', 'Sky blue', '#3aa0e0'), P('blu', 'Blu', 'Blue', '#1d4fd0'),
  P('viola', 'Viola', 'Violet', '#7a3bc0'), P('fucsia', 'Fucsia', 'Fuchsia', '#e8559a'), P('rosa', 'Rosa', 'Pink', '#f08cb4'), P('bordeaux', 'Bordeaux', 'Burgundy', '#7a1830'),
  P('bianco', 'Bianco', 'White', '#f2f0ea'), P('grigio', 'Grigio', 'Grey', '#8e949b'), P('nero', 'Nero', 'Black', '#1b1b20'), P('oro', 'Oro', 'Gold', '#c9a23a'),
];
const HEX = /^[0-9a-f]{6}$/;
export const isCustomLivery = id => typeof id === 'string' && /^c[0-9a-f]{6}(-[0-9a-f]{6})?$/.test(id);
// '#rrggbb' pair of a custom id (trim may be null = the base's own), or null for a preset
export const parseLivery = id => isCustomLivery(id) ? { body: '#' + id.slice(1, 7), trim: id.length > 8 ? '#' + id.slice(8, 14) : null } : null;
export const customLivery = (body, trim) => 'c' + String(body).replace('#', '').toLowerCase() + (trim && HEX.test(String(trim).replace('#', '').toLowerCase()) ? '-' + String(trim).replace('#', '').toLowerCase() : '');
const validLivery = (type, id) => (LIVERIES[type] || LIVERIES.calessino).some(l => l.id === id) || (type !== 'sulky' && isCustomLivery(id));

// ---------------------------------------------------------------------------------------------
// Parts. Each part has options (id, names, price in euro); '' (empty) is always "stock" and free.
// Where it fits: part.kinds / option.kinds (vehicle kinds), option.only / option.not (vehicle ids).
// ---------------------------------------------------------------------------------------------
const O = (id, name_it, name_en, price, extra = {}) => ({ id, name_it, name_en, price, ...extra });
const LC = ['lapa', 'car'], BIKE = ['bike'];
const L = (ref, to) => O(ref, ref + ' ' + to.replace(/\B[A-Z]/g, c => c.toLowerCase()), ref + ' ' + to.replace(/\B[A-Z]/g, c => c.toLowerCase()), 0, { ref, to });   // a line of the bus: '803', 'MONDELLO' -> "803 Mondello"
export const PARTS = [
  { id: 'rims', name_it: 'Cerchi', name_en: 'Rims', opts: [
    O('neri', 'Cerchi neri', 'Black rims', 15), O('cromati', 'Cerchi cromati', 'Chrome rims', 18), O('oro', 'Cerchi dorati', 'Gold rims', 30),
    O('spinner', 'Spinner', 'Spinners', 45), O('rosa', 'Cerchi rosa', 'Pink rims', 20), O('bianchi', 'Cerchi bianchi', 'White rims', 16)] },
  { id: 'stance', name_it: 'Assetto', name_en: 'Suspension', kinds: LC, opts: [
    O('basso', 'Ribassato', 'Lowered', 20), O('raso', 'Rasoterra', 'Slammed', 35), O('alto', 'Rialzato', 'Lifted', 25)] },
  { id: 'chrome', name_it: 'Paraurti', name_en: 'Bodywork', opts: [
    O('cromo', 'Cromature', 'Chrome trim', 22), O('oro', 'Dorature', 'Gold trim', 40), O('nero', 'Nero lucido', 'Gloss black', 18), O('rosa', 'Rosa Palermo', 'Palermo pink', 20)] },
  { id: 'exhaust', name_it: 'Scarico', name_en: 'Exhaust', opts: [
    O('marmitta', 'Marmitta sportiva', 'Sport exhaust', 18), O('doppio', 'Doppio scarico', 'Twin exhaust', 35),
    O('tromba', 'Piritiara', 'Piritiara', 38), O('oro', 'Doppio dorato', 'Gold twin', 55)] },
  { id: 'spoiler', name_it: 'Alettone', name_en: 'Spoiler', opts: [
    O('basso', 'Alettone basso', 'Lip spoiler', 12), O('gt', 'Alettone GT', 'GT wing', 25), O('gigante', 'Alettone gigante', 'Giant wing', 40),
    O('anatra', 'Coda d’anatra', 'Ducktail', 18), O('biplano', 'Biplano', 'Biplane', 48)] },
  { id: 'neon', name_it: 'Neon sotto', name_en: 'Underglow', opts: [
    O('rosa', 'Rosa Palermo', 'Palermo pink', 15, { color: '#ff2f9e' }), O('ciano', 'Ciano', 'Cyan', 15, { color: '#18e6ff' }),
    O('verde', 'Verde acido', 'Acid green', 15, { color: '#37ff6a' }), O('viola', 'Viola', 'Violet', 15, { color: '#9b4dff' }),
    O('ambra', 'Ambra', 'Amber', 15, { color: '#ffb020' }), O('arcobaleno', 'Arcobaleno', 'Rainbow', 45, { color: '#ffffff' })] },
  { id: 'stickers', name_it: 'Adesivi', name_en: 'Stickers', opts: [
    O('palermo', 'Palermo', 'Palermo', 10), O('rosanero', 'Strisce rosanero', 'Pink-black stripes', 10), O('trinacria', 'Trinacria', 'Trinacria', 15),
    O('fiamme', 'Fiamme', 'Flames', 15), O('scacchi', 'Scacchi', 'Chequers', 12), O('numero', 'Numero da corsa', 'Race number', 12),
    // (these two fill the part: the wire's partCodes have 3 bits for the option, so an adesivo more needs a wire change)
    O('invidia', 'La tua invidia è la mia forza', 'La tua invidia è la mia forza', 15), O('800a', '800A', '800A', 12)] },
  { id: 'horn', name_it: 'Clacson', name_en: 'Horn', opts: [
    O('tarantella', 'Tarantella', 'Tarantella', 15), O('fanfara', 'Fanfara', 'Fanfare', 15), O('camion', 'Camion', 'Truck horn', 20),
    O('mandolino', 'Mandolino', 'Mandolin', 18), O('bip', 'Bip bip', 'Beep beep', 12)] },
  { id: 'roof', name_it: 'Sul tetto', name_en: 'On the roof', opts: [
    O('megafono', 'Megafono', 'Loudspeaker', 30, { kinds: LC }), O('insegna', 'Insegna taxi', 'Taxi sign', 25, { kinds: LC }), O('antenna', 'Antenna e bandierina', 'Aerial and pennant', 14)] },
  { id: 'load', name_it: 'Carico', name_en: 'Load', kinds: LC, opts: [
    O('casse', 'Casse', 'Crates', 22), O('valigie', 'Valigie', 'Suitcases', 20), O('materasso', 'Materasso', 'Mattress', 16)] },
  { id: 'box', name_it: 'Borse', name_en: 'Luggage', kinds: BIKE, opts: [
    O('bauletto', 'Bauletto', 'Top box', 25, { not: ['scooterone'] }), O('borse', 'Borse laterali', 'Saddlebags', 28)] },
  { id: 'screen', name_it: 'Cupolino', name_en: 'Windscreen', kinds: BIKE, opts: [
    O('basso', 'Cupolino basso', 'Flyscreen', 14), O('alto', 'Cupolino alto', 'Tall screen', 20)] },
  { id: 'sub', name_it: 'Subwoofer', name_en: 'Subwoofer', opts: [O('sub', 'Subwoofer', 'Subwoofer', 35)] },
  // The two endgame upgrades (floats: drive on the sea, src/player/vehicle-water.js; wings: fly, src/player/vehicle-air.js). Far dearer than anything else (the next dearest part is 55, the dearest vehicle 120),
  // so they take real play to earn. Fitted like any part (per base), so "None" switches them off. hint_*: the line under the section name in the Garage.
  { id: 'swim', name_it: 'Mare', name_en: 'Sea', hint_it: 'Guida puru supra u mari', hint_en: 'Drive on the sea', opts: [O('galleggianti', 'Galleggianti e fuoribordo', 'Floats and outboard', 300, { desc_it: 'Galleggianti e un fuoribordu: guida puru supra u mari, comu na varca.', desc_en: 'Floats and an outboard: your ride drives on the sea like a boat.' })] },
  { id: 'fly', name_it: 'Cielo', name_en: 'Sky', hint_it: 'Vola comu n’aciaḍḍu', hint_en: 'Fly like a bird', opts: [O('ali', 'Ali', 'Wings', 1500, { desc_it: 'Doppu i galleggianti. Si vola sulu fora ri missioni.', desc_en: 'Requires floats. Fly in free roam only.' })] },
  // (the on-foot slap's levels, Timpulata/Tempiesta/A Boccia, were here until 8 Dec 2026: the owner wants a single buaffa on the street; the moves live in the Sciarra)
  // The line on the city bus's LED destination board (src/vehicles/led-board.js; the owner, 5 December 2026: "you should be able to decide the number"). Eight lines,
  // which is all a part can hold (3 bits on the wire). ref and to are what the board shows; the lines and their ends are those of AMAT's own timetable feed
  // (assets/traffic/bus-routes.js), except the 803, which that feed does not have: it is the owner's bus, and its destination here is a PLACEHOLDER for him to
  // correct. No option fitted ('' = stock) shows the first, the 803. Prices are PLACEHOLDERS (0: free).
  // wire: this part is the seventeenth and a part code has 4 bits for the part, so on the wire it borrows the codes of 'screen' (the flyscreen, two-wheelers only:
  // never worn by the bus), see partCodes below. Nothing changes for the relay or for a game from before, which shows a bus as the lapa and drops a flyscreen on it.
  { id: 'line', name_it: 'Linea', name_en: 'Line', only: ['autobus'], wire: 'screen', hint_it: 'Scegghi u nùmmaru', hint_en: 'The number on the destination board', opts: [
    L('803', 'MONDELLO'), L('806', 'MONDELLO'), L('101', 'STADIO'), L('102', 'STAZIONE NOTARBARTOLO'),
    L('108', 'OSPEDALE CIVICO'), L('389', 'MONREALE'), L('704', 'MONDELLO VALDESI'), L('812', 'MONTEPELLEGRINO')] },
];
// what the bus's board shows for a look's parts: { ref, to }
export const busLine = parts => { const o = PARTS.find(p => p.id === 'line').opts; return o.find(x => x.id === (parts && parts.line)) || o[0]; };
// ---------------------------------------------------------------------------------------------
// Stats (the owner, 5 December 2026; five since 7 Dec 2026):  shown in the Garage as bars of STAT_TICKS ticks. A vehicle fills up to 9 with its own stats (VEHICLES), the parts it wears
// add at most PART_CAP more to each. Every tick of a part changes the handling by `per` percent of the vehicle's own preset (src/player/vehicle.js applyPreset), and Style
// raises the fare tips (src/events/event-fares.js). line_* is what the player reads when they tap the name.
// ---------------------------------------------------------------------------------------------
const ST = (id, name_it, name_en, line_it, line_en, per, what_it, what_en) => ({ id, name_it, name_en, line_it, line_en, per, what_it, what_en });
export const STATS = [
  ST('V', 'Vilocità', 'Speed', 'Quantu vai fuaitti a tavuliatta.', 'How fast you go flat out.', 4, 'vilocità massima', 'top speed'),
  ST('R', 'Ripresa', 'Accel', 'Quantu scatti ri fermu e all’uscita râ curva.', 'How quickly you pull away from a stop or out of a turn.', 5, 'spinta rû muturi', 'engine pull'),
  ST('T', 'Tinuta', 'Grip', 'Quantu poi curvari prima ri sciḍḍicari, e quantu reggi buchi, sterratu e botti sienza ribbaltàriti.', 'How hard you can corner before you slide, and how well you take potholes, rough ground and knocks without tipping.', 4, 'tinuta', 'grip'),
  ST('N', 'Nitro', 'Nitro', 'Quantu dura u nitro e quantu spinci.', 'How long the nitro lasts and how hard it pushes.', 8, 'durata rû nitro', 'nitro time'),
  ST('St', 'Stile', 'Style', 'Quantu ti talìanu: cchiù stili, cchiù manci rê turisti, sordi quannu fai u spacchiusu e nitro cchiù prestu.', 'How much people stare: more style, bigger tips, cash for showing off and faster nitro.', 3, 'manci', 'tips'),
];
// Past PART_CAP the ticks are not lost (the owner, 11 December 2026: "every part should add stats", the subwoofer added none once the other Style parts filled the cap): what
// is over it is spread over PART_OVER more, so a vehicle wearing the best of everything reaches PART_CAP + PART_OVER and every part still adds a fraction of a tick.
export const STAT_TICKS = 18, PART_CAP = 6, PART_OVER = 3;

// ---------------------------------------------------------------------------------------------
// Upgrade trees (the owner, 5 December 2026): every part is a tree like the vehicles' one. A node opens when the one it hangs from (from, '' = stock) is yours,
// and each is stronger than its parent (gain: ticks per stat, see STATS). The price is TIER_PRICE by tier (src/progress/economy.js).
// The criterion: the SHAPE climbs the tree and moves the stats; the FINISH (a colour, a sticker design, a horn tune) is a free pick and never does.
//   look: the PARTS option the model draws for this node ('' = the stock look). No look: the finish picked decides it, from fin { option: tier it opens from }.
// What the model draws and the wire carries is still a PARTS option (cfg.parts, partCodes), so remote players see the same thing as before; the node is only ours.
// ---------------------------------------------------------------------------------------------
const foldS = g => { if (!g || g.S === undefined) return g; const o = { ...g }; o.T = (o.T || 0) + o.S; delete o.S; if (!o.T) delete o.T; return o; };   // Stabilità ticks are Tinuta now
const TN = (id, name_it, name_en, tier, from, gain, x = {}) => ({ id, name_it, name_en, tier, from, gain: foldS(gain), ...x });
export const TREES = {
  rims: { def: 'cromati', fin: { neri: 1, bianchi: 1, cromati: 1, rosa: 1, oro: 3 }, nodes: [
    TN('lega', 'In lega', 'Alloy', 1, '', { T: 1 }), TN('sportivi', 'Sportivi', 'Sport', 2, 'lega', { T: 1, R: 1 }),
    TN('larghi', 'Larghi', 'Wide', 3, 'sportivi', { T: 3 }), TN('slick', 'Slick', 'Slicks', 4, 'larghi', { T: 4, S: 1 }),
    TN('leggeri', 'Leggeri', 'Forged', 3, 'sportivi', { R: 2, T: 1 }), TN('spinner', 'Spinner', 'Spinners', 4, 'leggeri', { R: 3, T: 1, St: 1 }, { look: 'spinner' })] },
  stance: { nodes: [
    TN('sportivo', 'Sportivo', 'Sport', 1, '', { T: 1 }, { look: '' }), TN('regolabile', 'Regolabile', 'Adjustable', 2, 'sportivo', { T: 1, S: 1 }, { look: 'basso' }),
    TN('ribassato', 'Ribassato', 'Lowered', 3, 'regolabile', { T: 3 }, { look: 'basso' }), TN('rasoterra', 'Rasoterra', 'Slammed', 4, 'ribassato', { T: 5, S: -1 }, { look: 'raso' }),
    TN('rialzato', 'Rialzato', 'Lifted', 3, 'regolabile', { S: 3 }, { look: 'alto' }), TN('fuoristrada', 'Fuoristrada', 'Off-road', 4, 'rialzato', { S: 4, T: 1, V: -1 }, { look: 'alto' })] },
  chrome: { def: 'cromo', fin: { cromo: 1, nero: 1, rosa: 1, oro: 3 }, nodes: [
    TN('profili', 'Profili', 'Trim strips', 1, '', { S: 1 }), TN('rinforzati', 'Rinforzati', 'Reinforced', 2, 'profili', { S: 2 }),
    TN('bullbar', 'Bull bar', 'Bull bar', 3, 'rinforzati', { S: 3 }), TN('rostro', 'Rostro', 'Ram', 4, 'bullbar', { S: 4 }),
    TN('minigonne', 'Minigonne', 'Side skirts', 3, 'rinforzati', { T: 1, S: 1, V: 1 }), TN('kitlargo', 'Kit largo', 'Wide kit', 4, 'minigonne', { T: 2, S: 1, V: 1 })] },
  exhaust: { nodes: [
    TN('marmitta', 'Marmitta sportiva', 'Sport exhaust', 1, '', { R: 1 }, { look: 'marmitta' }), TN('doppio', 'Doppio scarico', 'Twin exhaust', 2, 'marmitta', { R: 1, V: 1 }, { look: 'doppio' }),
    TN('tromba', 'Piritiara', 'Piritiara', 3, 'doppio', { R: 2, V: 1 }, { look: 'tromba' }), TN('sparafiamme', 'Sparafiamme', 'Flamethrower', 4, 'tromba', { R: 2, V: 1, N: 1 }, { look: 'tromba' }),
    TN('racing', 'Racing', 'Racing', 3, 'doppio', { V: 2, R: 1 }, { look: 'doppio' }), TN('oro', 'Doppio dorato', 'Gold twin', 4, 'racing', { V: 3, R: 1 }, { look: 'oro' })] },
  spoiler: { nodes: [
    TN('basso', 'Alettone basso', 'Lip spoiler', 1, '', { T: 1 }, { look: 'basso' }), TN('anatra', 'Coda d’anatra', 'Ducktail', 2, 'basso', { T: 1, V: 1 }, { look: 'anatra' }),
    TN('gt', 'Alettone GT', 'GT wing', 3, 'anatra', { T: 3 }, { look: 'gt' }), TN('gigante', 'Alettone gigante', 'Giant wing', 4, 'gt', { T: 5, V: -1 }, { look: 'gigante' }),
    TN('biplano', 'Biplano', 'Biplane', 3, 'anatra', { V: 2, T: 1 }, { look: 'biplano' }), TN('biracing', 'Biplano racing', 'Racing biplane', 4, 'biplano', { V: 3, T: 1 }, { look: 'biplano' })] },
  neon: { def: 'rosa', fin: { rosa: 1, ciano: 1, verde: 1, viola: 1, ambra: 1 }, nodes: [
    TN('sotto', 'Neon sotto', 'Underglow', 1, '', { St: 1 }), TN('doppio', 'Neon doppio', 'Double neon', 2, 'sotto', { St: 2 }),
    TN('arcobaleno', 'Arcobaleno', 'Rainbow', 3, 'doppio', { St: 2, N: 1 }, { look: 'arcobaleno' }), TN('strobo', 'Strobo a tempo', 'Beat strobe', 4, 'arcobaleno', { St: 3, N: 1 }, { look: 'arcobaleno' })] },
  // the designs are the tree (the owner, 10 December 2026: no Adesivi piccoli, Strisce and the rest, the tree is just the finishes): two rows of four, each its own look.
  // The old nodes (piccoli, strisce, grafica, livrea) are migrated at load (OLD_STICKERS below)
  stickers: { nodes: [
    TN('palermo', 'Palermo', 'Palermo', 1, '', { St: 1 }, { look: 'palermo' }), TN('rosanero', 'Strisce rosanero', 'Pink-black stripes', 2, 'palermo', { St: 2 }, { look: 'rosanero' }),
    TN('trinacria', 'Trinacria', 'Trinacria', 3, 'rosanero', { St: 3 }, { look: 'trinacria' }), TN('invidia', 'La tua invidia è la mia forza', 'La tua invidia è la mia forza', 4, 'trinacria', { St: 3, N: 1 }, { look: 'invidia' }),
    TN('800a', '800A', '800A', 1, '', { St: 1 }, { look: '800a' }), TN('numero', 'Numero da corsa', 'Race number', 2, '800a', { St: 2 }, { look: 'numero' }),
    TN('scacchi', 'Scacchi', 'Chequers', 3, 'numero', { St: 3 }, { look: 'scacchi' }), TN('fiamme', 'Fiamme', 'Flames', 4, 'scacchi', { St: 3, N: 1 }, { look: 'fiamme' })] },
  // the tunes are horns of their own in the tree (the owner, 5 December 2026: no Finitura for the horn); Melodia, the old tune node, is migrated at load (MELODIA below)
  horn: { nodes: [
    TN('bip', 'Bip bip', 'Beep beep', 1, '', { St: 1 }, { look: 'bip' }),
    TN('tarantella', 'Tarantella', 'Tarantella', 2, 'bip', { St: 2 }, { look: 'tarantella' }), TN('camion', 'Camion', 'Truck horn', 3, 'tarantella', { St: 3 }, { look: 'camion' }),
    TN('fanfara', 'Fanfara', 'Fanfare', 2, 'bip', { St: 2 }, { look: 'fanfara' }), TN('mandolino', 'Mandolino', 'Mandolin', 3, 'fanfara', { St: 3 }, { look: 'mandolino' })] },
  sub: { nodes: [
    TN('sub', 'Subwoofer', 'Subwoofer', 1, '', { St: 1 }, { look: 'sub' }), TN('doppio', 'Doppio sub', 'Twin sub', 2, 'sub', { St: 2 }, { look: 'sub' }), TN('impianto', 'Impianto', 'Full system', 3, 'doppio', { St: 3 }, { look: 'sub' })] },
  roof: { nodes: [
    TN('antenna', 'Antenna e bandierina', 'Aerial and pennant', 1, '', { St: 1 }, { look: 'antenna' }), TN('insegna', 'Insegna taxi', 'Taxi sign', 2, 'antenna', { St: 2 }, { look: 'insegna' }),
    TN('megafono', 'Megafono', 'Loudspeaker', 3, 'insegna', { St: 3 }, { look: 'megafono' })] },
  load: { nodes: [
    TN('materasso', 'Materasso', 'Mattress', 1, '', { S: 1 }, { look: 'materasso' }), TN('valigie', 'Valigie', 'Suitcases', 2, 'materasso', { S: 2 }, { look: 'valigie' }), TN('casse', 'Casse', 'Crates', 3, 'valigie', { S: 3 }, { look: 'casse' })] },
  box: { nodes: [TN('bauletto', 'Bauletto', 'Top box', 1, '', { S: 1 }, { look: 'bauletto' }), TN('borse', 'Borse laterali', 'Saddlebags', 2, 'bauletto', { S: 2 }, { look: 'borse' })] },
  screen: { nodes: [TN('basso', 'Cupolino basso', 'Flyscreen', 1, '', { V: 1 }, { look: 'basso' }), TN('alto', 'Cupolino alto', 'Tall screen', 2, 'basso', { V: 1, S: 1 }, { look: 'alto' })] },
};
export const treeOf = part => TREES[part] || null;
const nodeOf = (part, id) => (TREES[part] ? TREES[part].nodes.find(n => n.id === id) : null);
const nodeFits = (type, part, n) => (n.look ? partApplies(type, part, n.look) : partOpts(part, type).length > 0);
// the nodes of a part that fit a base, each with its price and the node it hangs from on that base (a parent that does not fit is skipped, e.g. the top box on the Scooterone)
export function treeNodes(part, type) {
  const t = TREES[part]; if (!t || !partOpts(part, type).length) return [];
  const fit = t.nodes.filter(n => nodeFits(type, part, n)), ids = new Set(fit.map(n => n.id));
  const up = n => { let f = n.from; while (f && !ids.has(f)) f = nodeOf(part, f).from; return f || ''; };
  return fit.map(n => ({ ...n, from: up(n), price: TIER_PRICE[n.tier] || 0 }));
}
export const treeNode = (part, id, type) => treeNodes(part, type).find(n => n.id === id) || null;
// the finishes a node takes on a base: option ids of PARTS, those open at its tier ([] when the node has its own look)
export function nodeFinishes(part, id, type) {
  const t = TREES[part], n = nodeOf(part, id);
  if (!t || !n || n.look !== undefined || !t.fin) return [];
  return Object.keys(t.fin).filter(f => t.fin[f] <= n.tier && partApplies(type, part, f));
}
// every finish of a part with the tier it opens from (for the swatch row)
export const partFinishes = (part, type) => (TREES[part] && TREES[part].fin ? Object.keys(TREES[part].fin).filter(f => partApplies(type, part, f)).map(f => ({ id: f, tier: TREES[part].fin[f] })) : []);
// what the model draws for a node and a finish
function lookFor(type, part, id, fin) {
  const n = nodeOf(part, id); if (!n) return '';
  if (n.look !== undefined) return n.look;
  const fs = nodeFinishes(part, id, type), t = TREES[part];
  return fs.includes(fin) ? fin : fs.includes(t.def) ? t.def : fs[0] || '';
}
// the most the best node of every tree could add to each stat on a base
const mostMemo = {};
const mostOf = type => mostMemo[type] || (mostMemo[type] = Object.keys(TREES).reduce((sum, part) => {
  const best = {}; for (const n of treeNodes(part, type)) for (const [k, x] of Object.entries(n.gain)) best[k] = Math.max(best[k] || 0, x);
  for (const k of Object.keys(best)) sum[k] = (sum[k] || 0) + best[k];
  return sum;
}, {}));
const softTick = (x, most) => (x <= PART_CAP ? Math.max(-PART_CAP, x) : PART_CAP + PART_OVER * Math.min(1, (x - PART_CAP) / Math.max(1, most - PART_CAP)));
export const nodeLook = (type, part, id, fin) => lookFor(type, part, id, fin);
export const partById = id => PARTS.find(p => p.id === id);
// The arrotino's half price (src/audio/city-audio.js): whoever finds him gets SALE_ITEMS things the player does not own yet at half price for SALE_TIME seconds of play
// (the clock stands while the game is paused or in the Garage). Not saved. An item is named by its key: 'v:id' a vehicle, 'p:part:opt' a part, 'n:part:id' an upgrade.
export const SALE_TIME = 300;
export const SALE_ITEMS = 3;
let sale = 0, saleKeys = new Set();
// the vehicle each one opens from in the tree of Mezzi: it is bought once that one is yours (src/garage/garage-ui.js draws the tree from this)
export const VEHICLE_FROM = { lapa50: 'calessino', motorino: 'calessino', tascia: 'calessino', cassone: 'lapa50', camion: 'cassone', autobus: 'camion', vespa: 'motorino', scooterone: 'vespa' };
const fits = (x, v) => (!x.kinds || x.kinds.includes(v.kind)) && (!x.only || x.only.includes(v.id)) && !(x.not && x.not.includes(v.id));
// the options of a part that fit a base (empty when the whole part does not apply)
export const partOpts = (part, typeId) => { const p = partById(part), v = vehicleById(typeId); return p && fits(p, v) && v.kind !== 'horse' ? p.opts.filter(o => fits(o, v)) : []; };
export const partApplies = (typeId, part, opt) => partOpts(part, typeId).some(o => o.id === opt);

// The customisation tabs. 'paint' is the colour screen (presets and custom colours); the others list parts, with a section per part.
export const CATEGORIES = [
  { id: 'paint', name_it: 'Colore', name_en: 'Paint', paint: true },
  { id: 'wheels', name_it: 'Ruote', name_en: 'Wheels', parts: ['rims'] },
  { id: 'stance', name_it: 'Assetto', name_en: 'Stance', parts: ['stance'] },
  { id: 'trim', name_it: 'Cromi', name_en: 'Trim', parts: ['chrome'] },
  { id: 'exhaust', name_it: 'Scarico', name_en: 'Exhaust', parts: ['exhaust'] },
  { id: 'spoiler', name_it: 'Alettone', name_en: 'Spoiler', parts: ['spoiler'] },
  { id: 'neon', name_it: 'Neon', name_en: 'Neon', parts: ['neon'] },
  { id: 'stickers', name_it: 'Adesivi', name_en: 'Stickers', parts: ['stickers'] },
  { id: 'horn', name_it: 'Clacson', name_en: 'Horn', parts: ['horn'] },
  { id: 'extra', name_it: 'Extra', name_en: 'Extras', parts: ['roof', 'load', 'box', 'screen', 'sub'] },
  { id: 'line', name_it: 'Linea', name_en: 'Line', parts: ['line'] },   // the city bus only
  { id: 'upgrade', name_it: 'Mare e cielo', name_en: 'Sea and sky', parts: ['swim', 'fly'] },
];
// the tabs a base shows: paint always, the others only when something fits
export const categoriesFor = typeId => CATEGORIES.filter(c => c.paint || c.parts.some(p => partOpts(p, typeId).length));

// ---------------------------------------------------------------------------------------------
// State: st.cfg[base] = { liv, parts, tree, fin } is the saved setup of each base; st.type is the base you drive.
// tree { part: node } is the upgrade fitted on each part, fin { part: option } the finish picked for it; parts is what the model draws, kept in step by fitNode.
// ---------------------------------------------------------------------------------------------
const st = { type: 'calessino', cfg: {}, owned: {}, cash: 0 };
let forced = false;       // test link overrides: nothing is saved
const listeners = new Set();
const params = typeof location === 'object' ? new URLSearchParams(location.search) : new URLSearchParams();

const cleanParts = (type, parts) => {
  const out = {};
  if (parts && typeof parts === 'object') for (const p of PARTS) if (!p.power) { const o = parts[p.id]; if (typeof o === 'string' && partApplies(type, p.id, o)) out[p.id] = o; }
  return out;
};
const cfgOf = type => st.cfg[type] || (st.cfg[type] = { liv: defaultLivery(type), parts: {}, tree: {}, fin: {} });
const ownsNodeKey = (part, id) => !id || !!st.owned[`n:${part}:${id}`];
// a node fitted on a base: what the model draws follows it (and the finish), the stats follow the node
function fitNode(type, part, id) {
  const c = cfgOf(type);
  if (!id || !treeNode(part, id, type)) { delete c.tree[part]; delete c.parts[part]; return; }
  c.tree[part] = id;
  const l = lookFor(type, part, id, c.fin[part]);
  if (l && partApplies(type, part, l)) c.parts[part] = l; else delete c.parts[part];
}
// Before the trees a part option was bought whole (owned 'p:part:option'). Each one opens the node that draws it, or, for a colour or design that is now a finish,
// the first branch of the tree up to the tier that finish opens at (gold rims: In lega, Sportivi and Larghi), so nothing anyone paid for is lost. Also the first-run present.
function grantOld(part, opt) {
  const t = TREES[part]; if (!t) return;
  const own = n => { while (n) { st.owned[`n:${part}:${n.id}`] = 1; n = n.from ? nodeOf(part, n.from) : null; } };
  const drawn = t.nodes.find(n => n.look === opt && n.look);
  if (drawn) { own(drawn); return; }
  const tier = t.fin && t.fin[opt]; if (!tier) return;
  let n = t.nodes.find(x => !x.from);
  while (n && n.tier < tier) n = t.nodes.find(x => x.from === n.id);
  if (n) own(n);
}
// the node to fit for a look option (a saved setup from before the trees, a present, a test link): the one that draws it, else the lowest owned node that takes it as a finish
function nodeForLook(type, part, opt, owned = true) {
  const ns = treeNodes(part, type).filter(n => !owned || ownsNodeKey(part, n.id));
  const drawn = ns.find(n => n.look === opt && n.look);
  if (drawn) return { id: drawn.id };
  const f = ns.filter(n => nodeFinishes(part, n.id, type).includes(opt)).sort((a, b) => a.tier - b.tier)[0];
  return f ? { id: f.id, fin: opt } : null;
}
function adoptLooks(type) {   // a setup without nodes: fit the node of every part it draws
  const c = cfgOf(type);
  for (const part of Object.keys(c.parts)) if (TREES[part] && !c.tree[part]) { const m = nodeForLook(type, part, c.parts[part]); if (m) { if (m.fin) c.fin[part] = m.fin; fitNode(type, part, m.id); } }
}
for (const v of VEHICLES) cfgOf(v.id);

try {
  const s = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (s && typeof s === 'object') {
    if (VEHICLES.some(v => v.id === s.type)) st.type = s.type;
    if (s.owned && typeof s.owned === 'object') st.owned = s.owned;
    if (s.spisa && typeof s.spisa === "object") st.spisa = s.spisa;
    if (Number.isFinite(s.cash)) st.cash = s.cash;   // a debt is kept (charge below)
    // Melodia (a horn node whose tunes were finishes) became Tarantella, Fanfara and Mandolino: whoever owned it owns all three, and the tune they had on is fitted as its node
    if (st.owned['n:horn:melodia']) { delete st.owned['n:horn:melodia']; for (const id of ['tarantella', 'fanfara', 'mandolino']) st.owned['n:horn:' + id] = 1; }
    if (s.cfg && typeof s.cfg === 'object') for (const k of Object.keys(s.cfg)) { const c = s.cfg[k]; if (c && c.tree && c.tree.horn === 'melodia') c.tree.horn = ['tarantella', 'fanfara', 'mandolino'].includes(c.fin && c.fin.horn) ? c.fin.horn : 'tarantella'; }
    // OLD_STICKERS: the stickers' nodes were sizes with the designs as finishes (piccoli tier 1 .. livrea tier 4, a design opened at its tier); now each design is a node.
    // Whoever owned a size owns every design it opened, with the nodes it hangs from, and the design they had on is fitted as its node
    { const OPEN = { piccoli: ['palermo', '800a', 'numero'], strisce: ['rosanero', 'scacchi'], grafica: ['fiamme', 'trinacria', 'invidia'], livrea: ['fiamme', 'trinacria', 'invidia'] }, ORDER = ['piccoli', 'strisce', 'grafica', 'livrea'];
      let top = -1; for (let i = 0; i < ORDER.length; i++) if (st.owned['n:stickers:' + ORDER[i]]) { top = i; delete st.owned['n:stickers:' + ORDER[i]]; }
      for (let i = 0; i <= top; i++) for (const id of OPEN[ORDER[i]]) { let n = nodeOf('stickers', id); while (n) { st.owned['n:stickers:' + n.id] = 1; n = n.from ? nodeOf('stickers', n.from) : null; } }
      if (s.cfg && typeof s.cfg === 'object') for (const k of Object.keys(s.cfg)) { const c = s.cfg[k]; if (c && c.tree && ORDER.includes(c.tree.stickers)) { const d = [c.fin && c.fin.stickers, c.parts && c.parts.stickers].find(x => x && nodeOf('stickers', x)); c.tree.stickers = d || 'palermo'; } } }
    if (s.cfg && typeof s.cfg === 'object') {              // ver 2: a setup per base
      for (const v of VEHICLES) { const c = s.cfg[v.id]; if (c && typeof c === 'object') st.cfg[v.id] = { liv: validLivery(v.id, c.liv) ? c.liv : defaultLivery(v.id), parts: cleanParts(v.id, c.parts), travelSet: c.travelSet ?? !!(c.parts?.fly || c.parts?.swim), tree: {}, fin: {} }; }
      if (s.ver >= 3) for (const v of VEHICLES) {           // ver 3: the upgrade trees
        const c = s.cfg[v.id], my = cfgOf(v.id); if (!c || typeof c !== 'object') continue;
        if (c.fin && typeof c.fin === 'object') for (const part of Object.keys(TREES)) if (typeof c.fin[part] === 'string' && partApplies(v.id, part, c.fin[part])) my.fin[part] = c.fin[part];
        if (c.tree && typeof c.tree === 'object') for (const part of Object.keys(TREES)) if (typeof c.tree[part] === 'string' && ownsNodeKey(part, c.tree[part])) fitNode(v.id, part, c.tree[part]);
      }
    } else {                                               // ver 1: one livery per vehicle and one set of parts worn by whatever you drove
      if (s.liv && typeof s.liv === 'object') for (const v of VEHICLES) if (validLivery(v.id, s.liv[v.id])) cfgOf(v.id).liv = s.liv[v.id];
      if (s.parts && typeof s.parts === 'object') cfgOf(st.type).parts = cleanParts(st.type, s.parts);
    }
  } else { // first run: keep the livery the old garage saved
    const old = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (old && typeof old.livery === 'string' && LIVERIES.calessino.some(l => l.id === old.livery)) cfgOf('calessino').liv = old.livery;
  }
  if (!s || !(s.ver >= 3)) {   // from before the trees: what was bought opens its nodes, what was fitted is fitted again as a node
    for (const k of Object.keys(st.owned)) { const m = /^p:([^:]+):(.+)$/.exec(k); if (m && TREES[m[1]]) grantOld(m[1], m[2]); }
    for (const v of VEHICLES) adoptLooks(v.id);
  }
} catch (e) { /* storage unavailable or damaged: defaults */ }

function save() {
  if (forced) return;
  try { localStorage.setItem(KEY, JSON.stringify({ ver: 3, type: st.type, cfg: st.cfg, owned: st.owned, cash: st.cash, spisa: st.spisa })); } catch (e) { /* storage unavailable */ }
}
const emit = () => { for (const f of listeners) { try { f(); } catch (e) { console.warn('garage listener', e); } } };

if (params.has('cash')) st.cash += Math.max(0, +params.get('cash') || 0);
if (params.get('own') === 'all') {
  forced = true;
  for (const v of VEHICLES) st.owned['v:' + v.id] = 1;
  for (const p of PARTS) for (const o of p.opts) st.owned[`p:${p.id}:${o.id}`] = 1;
  for (const part of Object.keys(TREES)) for (const n of TREES[part].nodes) st.owned[`n:${part}:${n.id}`] = 1;
}
if (params.has('veh') || params.has('liv') || params.has('parts')) {
  forced = true;
  const v = params.get('veh'); if (v && VEHICLES.some(x => x.id === v)) st.type = v;
  const l = params.get('liv'); if (l && validLivery(st.type, l)) cfgOf(st.type).liv = l;
  if (params.has('parts')) {
    const raw = {};
    for (const kv of params.get('parts').split(',')) { const [k, o] = kv.split(':'); if (k && o && partById(k)) raw[k] = o; }
    cfgOf(st.type).parts = cleanParts(st.type, raw);
    const c = cfgOf(st.type); c.tree = {};
    for (const part of Object.keys(c.parts)) if (TREES[part]) { const m = nodeForLook(st.type, part, c.parts[part], false); if (m) c.tree[part] = m.id; }   // the stats of what is shown
  }
}

const ownedKey = {
  v: id => 'v:' + id,
  p: (part, opt) => `p:${part}:${opt}`,
};
// Purchases are shared. Until a player selects a specific tier (including
// None) for a base, give it the highest tier they have already unlocked.
function travelDefaults() {
  for (const v of VEHICLES) {
    const cfg = cfgOf(v.id);
    if (cfg.travelSet) continue;
    cfg.travelSet = false;
    if (st.owned[ownedKey.p('swim','galleggianti')]) cfg.parts.swim = 'galleggianti';
    if (st.owned[ownedKey.p('fly','ali')]) cfg.parts.fly = 'ali';
  }
}
if (!forced) travelDefaults();

export const garage = {
  get type() { return st.type; },
  get cash() { return st.cash; },
  get spisa() { return st.spisa; },
  // Commit both halves of the purchase together. Fines still round to whole euros.
  saveSpisa(stock, cost) {
    if (!Number.isFinite(cost) || cost < 0 || (cost && cost > st.cash)) throw Error('Invalid checkout');
    st.spisa = stock;
    st.cash -= cost;
    save();
    if (cost) emit();
  },
  get vehicle() { return vehicleById(st.type); },
  liveryOf(type = st.type) { return cfgOf(type).liv; },
  partsOf(type = st.type) { return cfgOf(type).parts; },
  get parts() { return cfgOf(st.type).parts; },
  // the look a base wears: { type, livery, parts: { spoiler: 'gt', ... } }; look() is the base you drive
  lookOf(type) { return { type, livery: this.liveryOf(type), parts: { ...cfgOf(type).parts } }; },
  look() { return this.lookOf(st.type); },
  ownsVehicle(id) { const v = vehicleById(id); return v.price === 0 || !!st.owned[ownedKey.v(id)]; },
  ownsPart(part, opt) { return !opt || !!st.owned[ownedKey.p(part, opt)] || partById(part)?.opts.find(x => x.id === opt)?.price === 0; },   // a free option (the bus's lines) is everyone's
  price: (full, key) => (sale > 0 && key && saleKeys.has(key) ? Math.ceil(full / 2) : full),   // what a thing costs now, in whole euros (key: see SALE_TIME)
  onSale: key => sale > 0 && saleKeys.has(key),
  partPrice(part, opt) { const p = partById(part); const o = p && p.opts.find(x => x.id === opt); return o ? this.price(o.price, `p:${part}:${opt}`) : 0; },
  saleLeft: () => sale,
  // three things that are not yours yet, that you can open now (not behind another purchase) and that fit a vehicle you own; the ones half price would put in reach first
  saleCandidates() {
    const out = new Map(), mine = VEHICLES.filter(v => this.ownsVehicle(v.id)), add = (key, price) => { if (price > 0 && !out.has(key)) out.set(key, price); };
    for (const v of VEHICLES) if (!this.ownsVehicle(v.id) && !(VEHICLE_FROM[v.id] && !this.ownsVehicle(VEHICLE_FROM[v.id]))) add('v:' + v.id, v.price);
    for (const p of PARTS) {
      if (p.id === 'fly') continue;   // Keep the flight unlock at full price even during a sale.
      for (const v of mine) {
        if (TREES[p.id]) { for (const n of treeNodes(p.id, v.id)) if (!ownsNodeKey(p.id, n.id) && !this.nodeLockedBy(p.id, n.id, v.id)) add(`n:${p.id}:${n.id}`, n.price); }
        else for (const o of partOpts(p.id, v.id)) if (!this.ownsPart(p.id, o.id)) add(`p:${p.id}:${o.id}`, o.price);
      }
    }
    return out;
  },
  startSale() {   // true when it was not already on; found again, it keeps its things and the clock starts over
    const fresh = sale <= 0;
    if (fresh) {
      const c = [...this.saleCandidates()].sort(() => Math.random() - 0.5), ok = c.filter(([, pr]) => Math.ceil(pr / 2) <= st.cash), rest = c.filter(x => !ok.includes(x)).sort((a, b) => a[1] - b[1]);
      saleKeys = new Set([...ok, ...rest].slice(0, SALE_ITEMS).map(x => x[0]));
    }
    sale = SALE_TIME; if (fresh) emit(); return fresh;
  },
  tickSale(dt) { if (sale > 0 && (sale -= dt) <= 0) { sale = 0; saleKeys = new Set(); emit(); } },
  // everything below changes the saved state and notifies listeners
  setVehicle(id) { if (!VEHICLES.some(v => v.id === id)) return; st.type = id; save(); emit(); },
  setLivery(id, type = st.type) { if (!validLivery(type, id)) return; cfgOf(type).liv = id; save(); emit(); },
  setPart(part, opt, type = st.type) {
    if (part === 'swim' || part === 'fly') cfgOf(type).travelSet = true;
    if (partById(part)?.power) return;
    if (TREES[part]) { const m = opt && nodeForLook(type, part, opt); if (m && m.fin) cfgOf(type).fin[part] = m.fin; fitNode(type, part, m ? m.id : ''); save(); emit(); return; }   // a look on a tree part: its node
    if (opt && partApplies(type, part, opt)) cfgOf(type).parts[part] = opt; else delete cfgOf(type).parts[part]; save(); emit();
  },
  // ---- the upgrade trees ----
  ownsNode: (part, id) => ownsNodeKey(part, id),
  nodeOf(part, type = st.type) { return cfgOf(type).tree[part] || ''; },
  finPick(part, type = st.type) { return cfgOf(type).fin[part] || ''; },   // the finish last picked for a part, kept while a node without finishes is fitted
  finOf(part, type = st.type) { const c = cfgOf(type), id = c.tree[part]; return id && nodeOf(part, id).look === undefined ? c.parts[part] || '' : ''; },
  // a node can be bought once the one it hangs from is yours ('' = what it hangs from when it is stock)
  nodeLockedBy(part, id, type = st.type) { const n = treeNode(part, id, type); return n && n.from && !ownsNodeKey(part, id) && !ownsNodeKey(part, n.from) ? n.from : null; },
  nodePrice(part, id, type = st.type) { const n = treeNode(part, id, type); return n ? this.price(n.price, `n:${part}:${id}`) : 0; },
  // what a thing costs without the sale, for the old price struck through
  listPrice(key, type = st.type) { const [k, a, b] = key.split(':'); if (k === 'v') return vehicleById(a).price; if (k === 'p') { const o = partById(a)?.opts.find(x => x.id === b); return o ? o.price : 0; } const n = treeNode(a, b, type); return n ? n.price : 0; },
  setNode(part, id, type = st.type) { if (id && !ownsNodeKey(part, id)) return; fitNode(type, part, id); save(); emit(); },
  setFinish(part, fin, type = st.type) { const c = cfgOf(type); if (!c.tree[part] || !nodeFinishes(part, c.tree[part], type).includes(fin)) return; c.fin[part] = fin; fitNode(type, part, c.tree[part]); save(); emit(); },
  buyNode(part, id, type = st.type) {
    if (ownsNodeKey(part, id)) return true;
    if (!treeNode(part, id, type) || this.nodeLockedBy(part, id, type)) return false;
    const pr = this.nodePrice(part, id, type); if (st.cash < pr) return false;
    st.cash -= pr; st.owned[`n:${part}:${id}`] = 1; save(); emit(); return true;
  },
  // the ticks the fitted parts add to each stat ({ V, R, T, N, St }; past PART_CAP fractions of a tick, softTick); over = { part, id } swaps one node for a preview ('' = stock)
  bonusOf(type = st.type, over = null) {
    const out = {}; for (const s of STATS) out[s.id] = 0;
    if (!VEHICLES.some(v => v.id === type)) return out;
    const tree = { ...cfgOf(type).tree }; if (over) { if (over.id) tree[over.part] = over.id; else delete tree[over.part]; }
    for (const part of Object.keys(tree)) { const n = treeNode(part, tree[part], type); if (n) for (const k of Object.keys(n.gain)) out[k] += n.gain[k]; }
    for (const k of Object.keys(out)) out[k] = softTick(out[k], mostOf(type)[k] || 0);
    return out;
  },
  // [{ stat, base, bonus }] for the bars
  statsOf(type = st.type, over = null) { const v = vehicleById(type), b = this.bonusOf(type, over); return STATS.map((s, i) => ({ stat: s, base: (v.stats && v.stats[i]) || 0, bonus: b[s.id] })); },
  // Style raises the fare tips (src/events/event-fares.js): STATS' per percent for every tick of the vehicle you drive, its own and its parts'
  tipMul() { const i = STATS.findIndex(s => s.id === 'St'); return 1 + STATS[i].per / 100 * this.styleTicks(); },
  // the Style ticks of a vehicle, its own and its parts' (the tips above, the pay for showing off in src/progress/show-off.js, the nitro refill in src/player/vehicle.js)
  styleTicks(type = st.type) { const i = STATS.findIndex(s => s.id === 'St'), v = vehicleById(type); return Math.max(0, ((v && v.stats && v.stats[i]) || 0) + this.bonusOf(type).St); },
  buyVehicle(id) {
    const v = vehicleById(id); if (this.ownsVehicle(id)) return true;
    const pr = this.price(v.price, 'v:' + id); if (st.cash < pr) return false;
    st.cash -= pr; st.owned[ownedKey.v(id)] = 1; save(); emit(); return true;
  },
  buyPart(part, opt) {
    if (this.ownsPart(part, opt)) return true;
    if (part === 'fly' && !this.ownsPart('swim', 'galleggianti')) return false;   // the powers are a tree too: the sea, then the sky (the owner, 5 December 2026)
    const pr = this.partPrice(part, opt); if (st.cash < pr) return false;
    st.cash -= pr; st.owned[ownedKey.p(part, opt)] = 1;
    if (part === 'swim' || part === 'fly') travelDefaults();
    save(); emit(); return true;
  },
  // a present from the first-run screens (src/garage/garage-ui.js): yours without paying
  gift(part, opt) { if (!this.partPrice(part, opt)) return; st.owned[ownedKey.p(part, opt)] = 1; grantOld(part, opt); save(); emit(); },
  // Fines (src/police/police.js): takes at most what the wallet holds and returns what was actually taken.
  debit(amount) { amount = Math.min(Math.max(0, Math.round(+amount) || 0), Math.max(0, st.cash)); if (amount > 0) { st.cash -= amount; save(); emit(); } return amount; },
  // A price that is paid whatever the wallet holds (src/events/event-penna.js): the wallet may go below zero. Returns what was taken.
  charge(amount) { amount = Math.max(0, Math.round(+amount) || 0); if (amount > 0) { st.cash -= amount; save(); emit(); } return amount; },
  credit(amount) { if (amount > 0 && Number.isFinite(amount)) { st.cash += amount; save(); emit(); } },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  // which parts a look wears that the player does not own (test links and previews): used by the garage to warn
  forced: () => forced,
};

// Hook for src/events/missions.js: every paid fare is credited here.
if (typeof addEventListener === 'function') addEventListener('pd-fare', e => { const a = e.detail && e.detail.amount; if (a > 0) garage.credit(a); });

// A look from outside (garage preview or a remote player): fills defaults and drops junk (including parts that do not fit the base).
export function cleanLook(l) {
  const type = l && (VEHICLES.some(v => v.id === l.type) || l.type === 'sulky') ? l.type : 'calessino';
  const list = LIVERIES[type], livery = l && validLivery(type, l.livery) ? l.livery : list[0].id;
  return { type, livery, parts: type === 'sulky' ? {} : cleanParts(type, l && l.parts) };
}
export const lookKey = l => `${l.type}|${l.livery}|${PARTS.map(p => (l.parts && l.parts[p.id]) || '').join(',')}`;

// Parts on the wire (src/online/wire.js carries them as invisible tag characters after the name): one 7 bit code for each fitted part, part index in PARTS (4 bits) then option index in that part (3 bits).
// PARTS and every part's options may only grow at the end, or a page from before would read the codes wrongly.
// A part past the sixteenth has no index of its own in 4 bits: it names (wire) an earlier part that never fits the same vehicle and travels under that part's index
// (the bus's line as the two-wheelers' flyscreen). The vehicle says which of the two a code means.
const wireIndex = p => (p.wire ? PARTS.findIndex(q => q.id === p.wire) : PARTS.indexOf(p));
export const partCodes = (type, parts) => {
  const out = [];
  if (parts && type !== 'sulky') PARTS.forEach(p => { const pi = wireIndex(p), oi = p.opts.findIndex(o => o.id === parts[p.id]); if (oi >= 0 && oi < 8 && pi >= 0 && pi < 16 && partApplies(type, p.id, parts[p.id])) out.push(pi << 3 | oi); });
  return out;
};
export const partsFromCodes = (type, codes) => {
  const parts = {};
  for (const c of codes || []) { const q = PARTS[c >> 3], p = (q && PARTS.find(x => x.wire === q.id && partOpts(x.id, type).length)) || q, o = p && p.opts[c & 7]; if (o) parts[p.id] = o.id; }
  return cleanParts(type, parts);
};

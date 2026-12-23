import { inNightHours, NIGHT_HOURS } from '../core/night-hours.js';
import { untilHour, DAY_MS } from '../core/world-hour.js';
import { fullscreen, canFull, isFull } from './swipe-full.js';
// Title screen, main menu, options, credits, the big map (start picker: map and list; in the game the minimap opens it) and the in-game side menu. Owned by the game-shell work.
// game.state: 'title' | 'play' | 'pause'; call game.start(), game.pause(), game.resume(). 'pause' is the side menu: the simulation is stopped, the
// world keeps drawing behind the panel so option changes show at once. Menu to game, game to menu and a new start point all go through
// transition() (src/ui/transition.js), which stays covered until the world around the start has streamed in.
// Change game.settings ({ volume: 0..1,
// units: 'kmh'|'mph', camera: 0..5 }) and then call applySettings().
//
// Everything is created from JS (styles in ui.css). Debug/test links: ?ui=menu|options|credits|support|spots
// opens that screen (?ui=missions the Missioni list, ?ui=none hides the shell, ?rs=PX pre-scrolls the credits), ?play&ui=pause opens the side menu (?ui=collections the Collezioni
// card, ?ui=start the picker, &view=list its list), ?tt=SECONDS shifts the title flyover, ?lang=en|it, ?ui=garage (with ?fakeliv to stub vehicle.LIVERIES),
// ?fakeevents stubs missions.events() with a few pins (and ?fakeprogress the progress calls, the Cassette list too) until the events work lands.

import { driver } from '../garage/driver.js';
const picciuattu = () => (driver.spec()?.body === 'female' ? ['Picciuatta', 'Picciuatta'] : ['Picciuattu', 'Picciuattu']);
import { browseOnSwipe } from './journey.js';
import { CATS } from '../progress/goals.js';
import { menuAnim, menuExit, readyCrew, slideIn } from './menu-anim.js';
import { setupGarageUI, missingPartHint, cleanName, readName, writeName, onboardDone } from '../garage/garage-ui.js';
import { vp } from '../core/viewport.js';   // the one measured size of the page (menus scale from it)
import { garageProgress } from '../progress/garage-parts.js';
import { garage, VEHICLES } from '../garage/garage.js';   // the menu and the welcome screen show the wallet, what is owned and the ride
import { createGarageScene } from '../garage/garage-scene.js';   // the place it happens in: its own scene, not the street
import { transition } from './transition.js';     // rosanero squares + spinning lapa, covers loading
import { createStartMap } from './startmap.js';   // the illustrated city map of the start picker
import { esc } from '../core/esc.js';
import { KIND_COLOR } from '../events/event-calls.js';   // the colour of each kind of mission, for the Missioni list
import { getLang, setLang } from '../core/lang.js';   // the one language at a time (src/core/lang.js)
import { setupHubScrub, setupMenuFeedback } from './menu-feedback.js';
import { sfx } from '../audio/sfx.js';
import { STATIONS } from '../audio/radio.js';   // the radio's stations, for the Options row
import { eur } from '../core/money.js';
import { setupPress, pressBlocker, echo, onPress, inScroller } from './press.js';   // every press shows it was taken (src/ui/press.js)   // one way to write money (src/core/money.js)
import { assetUrl } from '../core/asset-url.js';

const SETTINGS_KEY = 'palermoDrive.settings.v1';

// ---------------------------------------------------------------------------------------------
// Strings: [italiano, english]. The language option (src/core/lang.js) decides which one is shown; the other is never on screen beside it.
// ---------------------------------------------------------------------------------------------
const S = {
  tapTouch: ['Tocca ppì accuminciari', 'Tap to start'],
  tapKey: ['Premi ppì accuminciari', 'Press to start'],
  drive: ['Guida', 'Drive'],
  welTitle: ['Benvenutu m’Paliaimmu · cu guida?', 'Welcome to Palermo · who drives?'], welWho: ['Cu guida?', 'Who is driving?'], welNetOn: ['Guidi cu l’avutri ca ghiuòcanu.', 'You drive with the other players in town.'],
  welNetOff: ['Guidi sulu: un ti viri nuḍḍu.', 'You drive alone: nobody sees you.'], welCash: ['Pìcciuli', 'Wallet'], welRide: ['U tò mezzu', 'Your ride'],
  welCustom: ['Vernici, cerchi, neon, adesivi', 'Paint, rims, neon, stickers'], welDriver: ['Capiḍḍi, occhiali, vestiti', 'Hair, glasses, clothes'], welDriverT: ['U tò autista', 'Your driver'], welEdit: ['Cancia', 'Customise'],
  welCops: ['Accura ca ci su sbirri: si fai danni t’assicutanu, e si ti fiaimmi cu iḍḍi vicinu paghi a multa.', 'Mind the cops: cause damage and they chase you, stop with them close and you pay a fine.'],
  welRadio: ['Radio', 'Radio'],
  welTips: ['Cunsigghi', 'Tips'],   // the small header over the two warnings; the loading screen's own tips are labelled Cunsigghiu / Tip (src/loading-tips.js)
  welFermo: ['A piari, unni u pirìculu è avutu, ti fannu u fiaimmu: parti a Sciarra, e si un vinci ti futtinu i pìcciuli. U nùmmaru rû pirìculu è sutta u nomu rû quaittiari, in avutu a destra.', 'On foot, where the danger is high, people stop you: a Sciarra starts, and if you don’t win they take your money. The danger number is under the quarter’s name, top right.'], welGo: ['Parti', 'Drive'], welNeedName: ['Scrivi un nomu ppì guidari online, o metti Offline.', 'Type a name to drive online, or pick Offline.'], welEarn: ['Guadagni euru cu i missioni pâ città, e ti sblocchi mezzi, vernici e pezzi.', 'Earn euros from missions around town to unlock rides, paint and parts.'],
  options: ['Opzioni', 'Options'],
  credits: ['Crediti', 'Credits'],
  // the support screen (the owner, 9 Dec 2026, after the Instagram poll on donations): what a donation is and is not, then the link to Buy Me a Coffee. The words are the owner's own
  supCoffee: ['Amunì, òffrimi u cafè', 'Come on, buy me a coffee'], supEntry: ['Vuoi supportare il progetto?', 'Want to support the project?'], supTitle: ['Vuoi supportare il progetto?', 'Want to support the project?'],
  sup1: ['Palermo Drive è e rimarrà sempre gratuito e open source.', 'Palermo Drive is and will always be free and open source.'],
  sup2: ['Le donazioni non comprano niente: niente pubblicità, niente “ti do i soldi e mi aggiungi”. Il gioco è aperto a chiunque.', 'Donations don’t buy anything: no ads, no “I pay you and you add me in”. The game is open to everyone.'],
  sup3: ['Tenerlo online mi costa circa 80 € l’anno e li metto di tasca mia senza problemi.', 'Keeping it online costs me about 80 € a year, and I’m happy to pay that myself.'],
  sup4: ['Le donazioni non velocizzano lo sviluppo: è il tempo per lavorarci che manca, non i picciuli.', 'Donations won’t speed up development: what’s missing is time to work on it, not money.'],
  supThanks: ['È solo un modo per dire grazie e darmi la carica. Se ti va, offrimi un caffè.', 'It’s just a way to say thanks and keep me going. If you feel like it, buy me a coffee.'], supOk: ['M’accuallu', 'Got it'],
  hubGo: ['Amunì', 'Drive'],
  back: ['Arrieri', 'Back'],
  menu: ['Menu', 'Menu'],
  quit: ['Menu principali', 'Main menu'],
  toDrive: ['Tuinna a guidari', 'Back to driving'],
  quitBusy: ['Lassi a missioni a mità', 'You drop the current event'],
  collections: ['Collezioni', 'Collections'],
  radioNext: ['Cancia canzuna', 'Next track'], radioPower: ['Radio addumata o stutata', 'Radio on or off'],
  qSpisa: ['Sacchiatta','Sacchiatta'],
  qCam: ['Camera', 'Camera'], qReset: ['Nta strata', 'On the road'], qFull: ['Schermu', 'Screen'],
  colSuca: ['Scritti SUCA e 800A', 'SUCA and 800A tags'], colTapes: ['Cassetti', 'Tapes'], tapeLbl: ['Cassetta', 'Tape'], tapePlay: ['Sienti', 'Play'], colSecrets: ['Segreti', 'Secrets'], colFood: ['Manciari truvatu', 'Food found'], colRaces: ['Cuoisi vinciuti', 'Races won'], colFares: ['Clienti puaittati', 'Fares driven'],
  colNone: ['Ancora nianti', 'Nothing yet'],
  missions: ['Missioni', 'Missions'], mDone: ['fatti', 'completed'], mGo: ['Amunì', 'Go'],
  mKick: ['Missioni', 'Mission'], mStart: ['Accumincia a missioni', 'Start mission'], mNotNow: ['No mi siḍḍia', 'Not now'],   // the card that asks whether to start (the owner's words)
  mFare: ['Clienti', 'Fares'], mUrgent: ['Cuoisi ri prescia', 'Urgent runs'], mFood: ['Manciari', 'Food'], mRace: ['Cuoisi', 'Races'], mPub: ['Pub', 'Pubs'], mMalu: ['Maluchiffari', 'Shady Business'],   // the group of the rave, the happy leaves and the horns (the English title is a draft for the owner)
  mDoneRow: ['Fatta', 'Done'], mTodo: ['Ri fari', 'To do'], mTried: ['Pruvata', 'Tried'], mBest: ['A megghiu', 'Best'], mRunning: ['Accuminciata', 'Running'],
  mNight: ['Ri notti', 'At night'], mDay: ['Ri jornu', 'By day'], mAny: ['Sempri', 'Any time'], mLeafNote: ['Ti chiama n’amicu ô rave', 'A friend calls you at the rave'],
  mOnlyNight: ['Sta missioni c’è sulu ri notti', 'This mission only runs at night'], mOnlyDay: ['Sta missioni c’è sulu ri jornu', 'This mission only runs by day'],
  mSkipNight: ['Sauta â notti, amunì', 'Skip to night and go'], mSkipDay: ['Sauta ô jornu, amunì', 'Skip to day and go'], mGoAnyway: ['Amunì u stissu', 'Go anyway'],
  quality: ['Grafica', 'Graphics'],
  auto: ['Auto', 'Auto'], low: ['Vascia', 'Low'], medium: ['Media', 'Medium'], high: ['Avuta', 'High'],
  draw: ['Distanza', 'Draw distance'],
  volume: ['Volume', 'Volume'],
  musicVolume: ['Mùsica', 'Music'],
  radio: ['Radio', 'Radio'],
  get hubDriver() { return picciuattu(); },   // was Autista: the game is not only driving now (the owner, 7 Dec 2026); follows the body picked
  hubMap: ['Mappa', 'Map'], hubResume: ['Cuntinua', 'Resume'],
  menuVibration: ['Vibrazioni menù', 'Menu vibration'], lowRes: ['Grafica', 'Graphics'], lowResOff: ['Biedda', 'Full'], lowResOn: ['Scatò', 'Half'],
  radioOn: ['Addumata', 'On'], radioOff: ['Stutata', 'Off'], station: ['Stazioni', 'Station'], stationRights: ['Tutti i brani e gli audio restano di proprietà dei rispettivi artisti, autori e titolari dei diritti, e sono trasmessi senza scopo di lucro per far conoscere la musica e la lingua palermitana. Per un credito diverso o la rimozione di un brano o di un audio manda un’email a bonniestudiosdev@gmail.com. I dettagli sono nei Crediti.', 'All songs and recordings remain the property of their artists, authors and rights holders, played without profit to support the music and the language of Palermo. To have a song or recording credited differently or removed, send an email to bonniestudiosdev@gmail.com. Details are in the Credits.'], onAir: ['Sta sunannu', 'On air'],
  tabAudio: ['Audio e radio', 'Audio & radio'], tabDrive: ['Guida e camera', 'Driving & camera'], tabTime: ['Tiempu', 'Time'], tabMore: ['Avutru', 'More'], radioStation: ['Cancia stazioni', 'Change station'], radioVideo: ['Talìa u video', 'Watch the video'], radioChannel: ['Talìa u canali', 'Watch the channel'],
  units: ['Unità', 'Units'],
  camera: ['Camera', 'Camera'],
  fov: ['Campu visivu', 'Field of view'], mapPos: ['Minimappa', 'Minimap'], mapTop: ['Avuta', 'Top'], mapBottom: ['Vascia', 'Bottom'],
  cam0: ['Ri fora', 'Chase'], cam1: ['Ri rintra', 'Cockpit'], cam2: ['Cofanu', 'Hood'], camRider: ['In prima', 'First person'], camBus: ['Parabrezza', 'Windscreen'], cam3: ['Luntanu', 'Far chase'], cam4: ['Tablet', 'Tablet'], cam5: ['Specchi', 'Mirrors'], cam6: ['Ri supra', 'Top-down'],
  language: ['Lingua', 'Language'],
  cloudH: ['Saibbari ntô cloud', 'Cloud save'],
  cloudNote: ['I tò progressi si saibbanu suli ntô nostru server (nta l’UE) cu stu còdici a casu. Scrìvilu a quacchi banna: nta n’avutru dispositivu, o si cancelli i dati rû browser, ti sierbi ppì truvalli arrè.', 'Your progress saves itself to our server (in the EU) under this random code. Write it down: on another device, or after you clear your browser data, you need it to get it back.'],
  cloudCopy: ['Copia', 'Copy'], cloudCopied: ['Cupiatu', 'Copied'], cloudRestore: ['Ripìgghia', 'Restore'], cloudDelete: ['Cancella rû server', 'Delete from server'], cloudOn: ['Adduma arrè', 'Turn on'],
  cloudNew: ['Ancora un si saibbò nianti', 'Waiting for the first save'], cloudSaved: ['Saibbatu', 'Saved'], cloudBusy: ['Staju saibbannu…', 'Saving…'], cloudError: ['Un c’è rete: ci ripruovu', 'No network: trying again'], cloudRefused: ['U server un u vosi saibbari', 'The server did not accept this save'], cloudOff: ['Cloud stutatu', 'Cloud save is off'],
  cloudBad: ['Còdici sbagghiatu', 'Not a valid code'], cloudNone: ['Un c’è nianti saibbatu cu stu còdici', 'No save with that code'], cloudNet: ['U server un rispunni', 'Server not reachable'], cloudGone: ['Cancillatu rû server. Un si saibba cchiù sulu.', 'Deleted from the server. Automatic saving is off.'],
  sure: ['Sicuru?', 'Sure?'], cloudDelAsk: ['Si cancella a copia nta lu server. I progressi nta stu dispositivu riestanu.', 'This deletes the copy on the server. Your progress on this device stays.'],
  cloudAsk: ['Stu dispositivu avi cchiù progressi rû cloud. I canciamu?', 'This device has more progress than the cloud save. Replace it?'],
  nameLabel: ['U tò nomu', 'Your name'], namePh: ['Nomu', 'Name'], netOn: ['Online', 'Online'], netOff: ['Offline', 'Offline'],
  controls: ['Comandi', 'Controls'], ctlKb: ['Tastiera', 'Keyboard'], ctlTouch: ['Schermu a tocco', 'Touch screen'],
  ctlHorn: ['Clacson a terra, frenu nta l’aria', 'Horn on the ground, brake in flight'],
  ctlTouchHorn: ['Clacson a terra', 'Horn on the ground'],
  ctlAirBrake: ['Nta l’aria frena senza scinniri', 'In flight, slow down without diving'],
  ctlJoystick: ['Sterza. A pedi, spingi avanti o arrieri', 'Steer. Push forward or back on foot'],
  touchControls: ['Comandi touch', 'Touch controls'],
  touchArrows: ['Frecce', 'Arrows'],
  ctlTouchBag: ['Tocca a sacchiatta e scegli chi usari','Tap the bag, then an item to use it'],
  ctlTouchShop: ['Fèrmati â porta, scegli cu + e paga','Stop by a shop, tap + and pay'],
  ctlSpisa: ['Sacchiatta · usa cu Invìu o A, chiudi cu Esc o B','Sacchiatta · use with Enter or A, close with Esc or B'],
  ctlAccatta: ['Accatta â porta · si vidi Vivi, teni ↓ e poi {X}','Shop at a door · if Drink is shown, hold ↓ then {X}'],
  ctlDrink: ['Vivi (â puaitta ri un pub o ô rave, ri sira)', 'Drink (at a pub door or the rave, after dark)'],
  ctlFly: ['Acchiana (cull’ali)', 'Fly with wings'],
  ctlSwap: ['Cancia mezzu', 'Swap vehicle'], ctlCam: ['Cancia visuali / centra a camera a piari', 'Change view / centre camera on foot'], ctlPadCall: ['A piari: chiama u tò mezzu', 'On foot: call your ride'],
  ctlTouchJump: ['Sauta a piari', 'Jump on foot'], ctlTouchNitro: ['Nitro', 'Nitro'],
  ctlExitCar: ['Scinni râ màchina e camina', 'Get out and walk'], ctlEnterCar: ['Acchiana nta tò màchina', 'Get into your car'], ctlStealCar: ['Futti a màchina vicina', 'Steal a nearby car'], ctlWalk: ['Scinni / acchiana (buttuni ntô schermu)', 'Get out / get in (on-screen button)'],
  ctlPadRun: ['Curri a piari', 'Run on foot'], ctlPadPunch: ['Cafuḍḍa a piari', 'Cafuḍḍa (slap) on foot'],
  ctlFootLook: ['Talìa attuornu a piari', 'Look around on foot'],
  ctlPadEnter: ['Acchiana ntô mezzu ca lassasti', 'Get back into your vehicle'],
  ctlMap: ['Mappa ranni, cancia puastu (o clicca a minimappa)', 'Big map, change place (or click the minimap)'],
  ctlJump: ['Sauta a un puntu ri paittenza (1 è i Quattro Canti)', 'Jump to a starting point (1 is Quattro Canti)'],
  ctlNext: ['A canzuna appriessu', 'Next track'], ctlStation: ['Cancia stazioni radio', 'Change radio station'], ctlRadio: ['Radio addumata o stutata', 'Radio on or off'], ctlTalk: ['Parra cu cu è vicinu (online)', 'Talk to nearby players (online)'],
  ctlAnswer: ['Arrispunni a na chiamata, sienti na cassetta', 'Answer a call, play a tape'], ctlRefuse: ['Rifiuta na chiamata o na cassetta', 'Refuse a call or a tape'], ctlLights: ['Fari: stutati, vasci, avuti', 'Lights: off, low, high'], ctlBlink: ['Frecci a sinistra e a destra', 'Left and right indicators'], ctlHazard: ['Quattru frecci', 'Hazard lights'], ctlDoors: ['Rapi o chiuri i spuitteḍḍi (ri fiaimmu)', 'Open or close the doors (stopped)'], ctlHood: ['Rapi o chiuri cofanu e bagagliaiu (ri fiaimmu)', 'Open or close bonnet and boot (stopped)'],
  ctlOffer: ['Accetta o rifiuta un cicchettu ca t’offri unu ca ghiuoca', 'Accept or refuse a drink a player offers you'],
  ctlMenu: ['Menu', 'Menu'], ctlThis: ['Sti comandi', 'This screen'],
  ctlPadTabs: ['Nta menu: i schedi râ schermata', 'In menus: the screen\u2019s own tabs'], ctlPadHub: ['Nta menu: i schedi rû menu', 'In menus: the menu\u2019s tabs'], ctlSelect: ['Mappa ranni', 'Big map'], ctlPadGas: ['Gas', 'Gas'], ctlPadRev: ['Frenu, marcia arrieri e frenu a manu nta curva. Nta l’aria scinni', 'Brake, reverse, or handbrake in turns. Descend in flight'], ctlPadSteer: ['Sterzu', 'Steer'], ctlPadPlayers: ['Cu c’è online', 'Players online'], ctlPadMap: ['Mappa: lista o mappa', 'Picker: list or map'], ctlPadPan: ['Mappa: muovi', 'Map: pan'], ctlPadZoom: ['Mappa: zoom', 'Map: zoom'], ctlMove: ['Muòviti nta menu', 'Move in menus'], ctlOk: ['Conferma', 'Confirm'], ctlBack: ['Arrieri', 'Back'],
  ctlSteer: ['Sterza a sinistra e a destra', 'Steer left and right'], ctlGas: ['Accelera', 'Accelerate'], ctlRev: ['Frenu, marcia arrieri e frenu a manu nta curva. Nta l’aria scinni', 'Brake, reverse, or handbrake in turns. Descend in flight'],
  ctlTapMap: ['Tocca a minimappa: mappa ranni, cancia puastu', 'Tap the minimap: big map, change place'], ctlTapMenu: ['Menu: missioni, garage, autista, mappa, opzioni', 'Menu: missions, garage, driver, map, options'],
  ctlTapTalk: ['Parra cu cu è vicinu (online)', 'Talk to nearby players (online)'], ctlTapDrink: ['Vivi: u buttuni niesci nta pub e ô rave', 'Drink: the button shows up at pubs and at the rave'],
  timeStart: ['Ura ri paittenza', 'Start time'], tMorning: ['Matina', 'Morning'], tAfternoon: ['Doppupranzu', 'Afternoon'], tSunset: ['Tramuntu', 'Sunset'], tNight: ['Notti', 'Night'],
  igMe: ['Cu fici u jocu', 'Game creator'], igStudio: ['U studiu, jochi PS1', 'The studio, PS1 games'], igHead: ['Palermitani, a radio è a vostra', 'Palermo musicians, the radio is yours'], igMusic: ['Sei di Palermo e vuoi la tua mùsica aggiunta alla radiu ri stu jocu? Màndami un messaggiu su IG ca nn’uigganizzamu', 'From Palermo and want your music on this game\'s radio? Message me on IG and we\'ll sort it out'],
  balloons: ['Fumetti', 'Speech balloons'], bS: ['Nichi', 'Small'], bM: ['Menzani', 'Medium'], bL: ['Ranni', 'Large'], balloonAlpha: ['Trasparenza ri fumetti', 'Balloon transparency'],
  coords: ['Debug', 'Debug'], cOff: ['Stutati', 'Off'], cOn: ['Addumati', 'On'],
  timeNow: ['Ura', 'Time'], timeSpeed: ['Comu passa u tiempu', 'Time flow'], tOff: ['Fiaimmu', 'Frozen'], tSlow: ['Araciu', 'Slow'], tNormal: ['Normali', 'Normal'], tFast: ['Viloci', 'Fast'],
  garage: ['U tò mezzu', 'Your ride'], garageName: ['Garage', 'Garage'],
  startQ: ["Runni vo’ pàittiri?", 'Where do you start?'], whereQ: ['Unni vai?', 'Where to?'], whereBusy: ['Unni vai? Lassi a missioni a mità', 'Where to? You drop the current event'],
  tabMap: ['Mappa', 'Map'], tabList: ['Lista', 'List'],
  pickLivery: ['Pìgghiati a livrea', 'Choose a livery'],
  pinH: ['A schermu sanu comu n’app', 'Full screen, like an app'], obAgainH: ['I primi scelti', 'First choices'], obAgain: ['Rifalli ri capu', 'Do them again'],
  pinDroid: ['Menu rû browser (⋮), poi «Aggiungi a schermata Home». S’apri a schermu sanu, sienza barra.', 'Browser menu (⋮), then “Add to Home screen”. It opens full screen, with no browser bar.'],
  pinIos: ['Tocca Condividi, poi «Aggiungi alla schermata Home». S’apri a schermu sanu, sienza barra.', 'Tap Share, then “Add to Home Screen”. It opens full screen, with no browser bar.'],
  menuBtn: ['Menu', 'Menu'], openMap: ['Rapi a mappa', 'Open map'],
  fullscreen: ['Schermu sanu', 'Fullscreen'],
  credCreated: ['Fattu ri', 'Created by'],
  credData: ['Dati e mappi', 'Data and maps'],
  credAssets: ['Modelli e suoni', 'Models and sound'],
  credFonts: ['Caràttiri', 'Fonts'],
  credWith: ['Cu l’ajutu ri', 'With contributions by'],
  credLang: ['Supporto linguistico', 'Language support'],   // the Sicilian spelling follows their orthography (assets/ORTOGRAFIA.md)
  credPale: ['Grazzi a {h} ppì l’idea ri PaleMMO', 'Thanks to {h} for the PaleMMO idea'],   // the splash over the logo (PaleMMO!) is his line, from a comment of 3 Dec
  credGT800A: ['Grazzi a Marco Piva ppì l’idea ri GT800A', 'Thanks to Marco Piva for the GT800A idea'],
  credThanks: ['Grazzi ca guidasti', 'Thanks for driving'],
  credStreet: ['Palermo, centru stòricu (clacson cumpresu)', 'Palermo\'s historic centre (horn included)'],
};

// ---------------------------------------------------------------------------------------------
// Logo: original artwork, built as inline SVG (also used by assets/ui/cover*.html).
// Retro sunset disc with slats, a skyline of domes and palms, neon script plus a chrome racing sans.
// `u` makes the gradient/filter ids unique when the logo appears more than once in a document.
// ---------------------------------------------------------------------------------------------
export function logoSVG(u = 'a') {
  const id = n => `${n}-${u}`;
  // sun disc: centre (360,136) radius 122, cut by slats that widen towards the horizon
  const SY = 136, SR = 122;
  const slats = [[SY + 18, 3], [SY + 36, 5], [SY + 55, 7], [SY + 76, 10], [SY + 100, 13]].map(([y, hh]) => `<rect x="200" y="${y}" width="320" height="${hh}" fill="#000"/>`).join('');
  return `
<svg viewBox="0 0 720 420" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Palermo Drive">
  <defs>
    <linearGradient id="${id('sun')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffe3a0"/><stop offset=".42" stop-color="#ff9a6a"/><stop offset=".78" stop-color="#ee5a9a"/><stop offset="1" stop-color="#b83a82"/>
    </linearGradient>
    <mask id="${id('slats')}" maskUnits="userSpaceOnUse" x="200" y="0" width="320" height="320">
      <rect x="200" y="0" width="320" height="320" fill="#fff"/>${slats}
    </mask>
    <radialGradient id="${id('halo')}" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#f5a9c9" stop-opacity=".45"/><stop offset=".6" stop-color="#e8559a" stop-opacity=".2"/><stop offset="1" stop-color="#e8559a" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${id('sil')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3a1a2a"/><stop offset=".7" stop-color="#170b12"/><stop offset="1" stop-color="#0b0709"/>
    </linearGradient>
    <linearGradient id="${id('neon')}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f5a9c9"/><stop offset=".5" stop-color="#f06fae"/><stop offset="1" stop-color="#e8559a"/>
    </linearGradient>
    <linearGradient id="${id('chrome')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/><stop offset=".38" stop-color="#ffe3ef"/><stop offset=".5" stop-color="#f5a9c9"/>
      <stop offset=".52" stop-color="#e8559a"/><stop offset="1" stop-color="#b8326f"/>
    </linearGradient>
    <linearGradient id="${id('streakL')}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e8559a" stop-opacity="0"/><stop offset="1" stop-color="#f5a9c9"/></linearGradient>
    <linearGradient id="${id('streakR')}" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#e8559a" stop-opacity="0"/><stop offset="1" stop-color="#f5a9c9"/></linearGradient>
    <linearGradient id="${id('hz')}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e8559a" stop-opacity="0"/><stop offset=".25" stop-color="#e8559a" stop-opacity=".8"/><stop offset=".75" stop-color="#e8559a" stop-opacity=".8"/><stop offset="1" stop-color="#e8559a" stop-opacity="0"/></linearGradient>
    <filter id="${id('glow')}" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="9"/></filter>
    <filter id="${id('soft')}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter>
    <symbol id="${id('palm')}" viewBox="-14 -30 140 206" overflow="visible">
      <path d="M49 176 C53 132 45 92 56 42 L63 42 C56 92 64 132 64 176Z" fill="currentColor"/>
      <g fill="currentColor" stroke="#f5a9c9" stroke-opacity=".5" stroke-width="1">
        <path d="M58 40 Q20 6 -12 62 Q24 30 58 40Z"/><path d="M58 40 Q22 -6 -6 14 Q30 4 58 40Z"/>
        <path d="M58 40 Q34 -22 14 -26 Q46 -12 58 40Z"/><path d="M58 40 Q50 -26 62 -34 Q72 -14 58 40Z"/>
        <path d="M58 40 Q82 -22 102 -26 Q70 -12 58 40Z"/><path d="M58 40 Q94 -6 122 14 Q86 4 58 40Z"/>
        <path d="M58 40 Q96 6 128 62 Q92 30 58 40Z"/>
        <circle cx="55" cy="46" r="4.5"/><circle cx="63" cy="47" r="4.5"/>
      </g>
    </symbol>
  </defs>

  <ellipse cx="360" cy="170" rx="310" ry="160" fill="url(#${id('halo')})"/>
  <circle cx="360" cy="${SY}" r="${SR}" fill="url(#${id('sun')})" mask="url(#${id('slats')})"/>

  <!-- skyline: a great dome, the red domes of San Giovanni degli Eremiti, campanili, palms -->
  <g fill="url(#${id('sil')})" stroke="#f5a9c9" stroke-width="1.4" stroke-opacity=".8">
    <path d="M276 268 V226 H318 V198 H402 V226 H444 V268Z"/>
    <path d="M318 198 C318 150 340 122 360 122 C380 122 402 150 402 198Z"/>
    <path d="M352 124 H368 V102 H352Z"/><path d="M349 102 Q360 82 371 102Z"/><path d="M359 86 H361 V68 H359Z"/><circle cx="360" cy="66" r="3.6"/>
    <path d="M300 226 V210 H312 V226Z" opacity=".0"/>
    <path d="M178 268 V186 H196 V268Z"/><path d="M175 186 L187 160 L199 186Z"/>
    <path d="M206 268 V222 H276 V268Z"/>
    <path d="M210 222 Q226 186 242 222Z"/><path d="M244 222 Q256 196 268 222Z"/><path d="M225 192 H227 V178 H225Z"/><path d="M255 200 H257 V188 H255Z"/>
    <path d="M120 268 V232 H178 V268Z"/>
    <path d="M444 268 V230 H500 V268Z"/>
    <path d="M450 230 Q470 192 490 230Z"/><path d="M469 196 H471 V182 H469Z"/>
    <path d="M500 268 V196 H516 V268Z"/><path d="M498 196 L508 168 L518 196Z"/>
    <path d="M516 268 V236 H586 V268Z"/>
  </g>
  <use href="#${id('palm')}" x="42" y="82" width="116" height="170" style="color:#1a0d14"/>
  <use href="#${id('palm')}" x="126" y="152" width="70" height="104" style="color:#2c1722"/>
  <use href="#${id('palm')}" x="566" y="92" width="112" height="164" style="color:#1a0d14"/>
  <use href="#${id('palm')}" x="516" y="160" width="66" height="98" style="color:#2c1722"/>
  <rect x="0" y="266" width="720" height="4" fill="url(#${id('hz')})"/>

  <!-- PALERMO: neon script -->
  <g transform="rotate(-5 360 300)" font-family="'Mr Dafoe','Brush Script MT',cursive" font-size="176" text-anchor="middle">
    <text x="360" y="322" fill="none" stroke="url(#${id('neon')})" stroke-width="22" stroke-linejoin="round" filter="url(#${id('glow')})" opacity=".95">Palermo</text>
    <text x="360" y="324" fill="#0b0709" stroke="#0b0709" stroke-width="14" stroke-linejoin="round" transform="translate(3 5)" opacity=".7" filter="url(#${id('soft')})">Palermo</text>
    <text x="360" y="322" fill="none" stroke="url(#${id('neon')})" stroke-width="12" stroke-linejoin="round">Palermo</text>
    <text x="360" y="322" fill="#ffffff">Palermo</text>
  </g>

  <!-- DRIVE: chrome racing sans with speed streaks -->
  <g>
    <path d="M18 352 H138 L130 359 H18Z" fill="url(#${id('streakL')})"/><path d="M40 370 H150 L143 376 H40Z" fill="url(#${id('streakL')})"/><path d="M70 388 H146 L141 393 H70Z" fill="url(#${id('streakL')})"/>
    <path d="M702 352 H582 L590 359 H702Z" fill="url(#${id('streakR')})"/><path d="M680 370 H570 L577 376 H680Z" fill="url(#${id('streakR')})"/><path d="M650 388 H574 L579 393 H650Z" fill="url(#${id('streakR')})"/>
    <g transform="translate(360 404) skewX(-12) translate(-360 -404)" font-family="'Racing Sans One','Barlow Condensed',Impact,sans-serif" font-size="108" text-anchor="middle" letter-spacing="26">
      <text x="368" y="410" fill="#000" stroke="#000" stroke-width="16" stroke-linejoin="round" opacity=".85">DRIVE</text>
      <text x="360" y="404" fill="none" stroke="#0b0709" stroke-width="13" stroke-linejoin="round">DRIVE</text>
      <text x="360" y="404" fill="none" stroke="#e8559a" stroke-width="5" stroke-linejoin="round">DRIVE</text>
      <text x="360" y="404" fill="url(#${id('chrome')})">DRIVE</text>
    </g>
  </g>
</svg>`;
}

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------
function h(tag, cls, html, attrs) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
  return e;
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ICON_MENU = '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
const ICON_HUD = '<svg viewBox="0 0 24 24"><path class="l1" d="M4 7h16"/><path class="l2" d="M4 12h16"/><path class="l3" d="M4 17h16"/></svg><i class="pd-bdot" aria-hidden="true"></i>';   // the top left button while driving: three lines that cross when its card is open, and a dot that beats while the radio plays
const ICON_GEAR = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/></svg>';
const ICON_CAM = '<svg viewBox="0 0 48 48"><path d="M8 17h8l3-5h10l3 5h8v21H8z" /><circle cx="24" cy="26" r="6" /></svg>';
const ICON_RESET = '<svg viewBox="0 0 48 48"><path d="M12 24a12 12 0 1 0 4-9" /><path d="M10 8v9h9" /></svg>';
const ICON_PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>';
const ICON_NEXT = '<svg viewBox="0 0 24 24"><path d="M6 5l9 7-9 7z"/><path d="M19 5v14"/></svg>';
const ICON_YT = '<svg viewBox="0 0 28 20" aria-hidden="true"><rect width="28" height="20" rx="6" fill="#f00"/><path d="M11.2 5.6v8.8L19 10z" fill="#fff"/></svg>';   // the play-button style of the video site, inline: a station that is someone's own channel (view.link) offers it
const YT_A = `<a class="pd-bbtn pd-byt" data-nav href="#" target="_blank" rel="noopener noreferrer" hidden>${ICON_YT}</a>`;
const ICON_STATION = '<svg viewBox="0 0 24 24"><path d="M12 12.5V21"/><circle cx="12" cy="10" r="2"/><path d="M8.5 6.5a5 5 0 0 0 0 7M15.5 6.5a5 5 0 0 1 0 7M5.6 3.6a9 9 0 0 0 0 12.8M18.4 3.6a9 9 0 0 1 0 12.8"/></svg>';   // another station
const ICON_FULL = '<svg viewBox="0 0 48 48"><path d="M8 18V8h10M30 8h10v10M40 30v10H30M18 40H8V30" /></svg>';
const ICON_EXIT = '<svg viewBox="0 0 48 48"><path d="M18 8v10H8M40 18H30V8M30 40V30h10M8 30h10v10" /></svg>';
const CHEV = '<svg class="pd-chev" viewBox="0 0 12 18"><path d="M2 2l8 7-8 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function readSaved() {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null') || {}; } catch (e) { return {}; }
}

// ---------------------------------------------------------------------------------------------
// credits.md -> html (assets/CREDITS.md is written by the driving agent and read at runtime)
// ---------------------------------------------------------------------------------------------
// the line under the author's name; also the first line of assets/CREDITS.md and README.md, which the roll skips
const MOTTO = 'Stu jocu è gratis e open source, si u pagaisti ti futtiaru i pìcciuli';
// one pass over the raw text: the few markdown pieces we use become elements, every other character goes through esc()
// (code, **bold**, <https://autolink>, [label](url), a bare URL, a backslash escape, an &amp; style entity); only http(s) addresses ever become links
const MD_INLINE = /`([^`]*)`|\*\*(.+?)\*\*|<(https?:[^\s<>]+)>|\[([^\]]+)\]\(((?:[^\s()]|\([^\s()]*\))*)\)|(https?:\/\/[^\s<>"]+)|\\([\\`*_\[\]()|<>#])|&(amp|lt|gt|quot|apos|#39);/g;
const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };
// a relative link in CREDITS.md (the music and sprite credits shipped beside it) points at that file's place on this site; anything else off-site stays text
const hrefOf = (u, base) => { if (/^https?:/i.test(u)) return u; try { const r = new URL(u, base); return r.origin === base.origin ? r.href : null; } catch (e) { return null; } };
const anchor = (u, label) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(label)}</a>`;
function inline(s, base) {
  let out = '', at = 0;
  for (const m of s.matchAll(MD_INLINE)) {
    out += esc(s.slice(at, m.index)); at = m.index + m[0].length;
    if (m[1] != null) out += esc(m[1]);
    else if (m[2] != null) out += `<strong>${esc(m[2])}</strong>`;
    else if (m[3] != null) out += anchor(m[3], urlLabel(m[3]));
    else if (m[4] != null) { const h = hrefOf(m[5], base); out += h ? anchor(h, m[4]) : esc(m[4]); }
    else if (m[6] != null) {
      let u = m[6], tail = '';   // keep brackets and commas that belong to the address (Commons file names), give back what closes the sentence
      while (/[),.;:]$/.test(u) && (!u.endsWith(')') || (u.match(/\(/g) || []).length < (u.match(/\)/g) || []).length)) { tail = u.slice(-1) + tail; u = u.slice(0, -1); }
      if (m.index && !/[\s(]/.test(s[m.index - 1])) out += esc(m[6]);   // mid-word, not an address
      else { out += anchor(u, urlLabel(u)); at = m.index + u.length; }
    } else if (m[7] != null) out += esc(m[7]);
    else out += esc(ENTITY[m[8]]);
  }
  return out + esc(s.slice(at));
}
// credits are for players: drop file paths from row titles and headings ("facades/photo/riso.jpg (Palazzo Riso)" and "Impact sound (audio/impact.wav)" -> the name)
const creditName = s => s.replace(/^`?[\w./-]+\.(?:jpg|png|webp|mp3|wav|ogg|m4a|glb|js)`?\s*\((.+)\)$/i, '$1')
  .replace(/\s*\(`?[\w./-]+\.(?:jpg|png|webp|mp3|wav|ogg|m4a|glb|js)`?\)$/i, '');
const creditHead = s => s.replace(/\s*\([^)]*[/.][^)]*\)\s*$/, '');
// a bare URL as readable text: decoded, no scheme, Commons files by name, YouTube by name, long addresses by site (the link keeps the full address)
function urlLabel(u) {
  let s = u; try { s = decodeURIComponent(s); } catch (e) { /* keep as is */ }
  s = s.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  const f = s.match(/^commons\.wikimedia\.org\/wiki\/File:(.+)$/);
  if (f) s = 'Wikimedia Commons: ' + f[1].replace(/_/g, ' ').replace(/\s*\.(jpe?g|png|ogg|wav|webp)$/i, '');
  else if (/^youtube\.com\/watch/.test(s)) s = 'YouTube';
  else if (s.length > 48) s = s.split('/')[0];
  return s;
}
function creditsMarkdown(md, base) {
  const out = []; let head = null, para = [];
  const inl = s => inline(s, base), flush = () => { if (para.length) out.push(`<p>${inl(para.join(' '))}</p>`); para = []; };   // a wrapped paragraph is one <p>
  for (const raw of md.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {   // markers left by tools/facade_photos.py and notes for the repo, on a line of their own or not
    const line = raw.trim();
    if (line.startsWith('|')) {
      flush();
      const cells = line.replace(/\\\|/g, '\u0001').replace(/^\||\|$/g, '').split('|').map(c => c.trim().replace(/\u0001/g, '\\|'));   // \| stays inside its cell
      if (!head) { head = cells; continue; }
      if (cells.every(c => /^:?-{3,}:?$/.test(c))) continue;
      const find = re => head.findIndex(x => re.test(x));
      const [iA, iL, iS, iC] = [find(/author/i), find(/licen/i), find(/source/i), find(/change/i)];
      const who = [iA, iL].filter(i => i > 0).map(i => cells[i]).filter(Boolean).join(' · ');
      out.push(`<p><b>${inl(creditName(cells[0]))}</b>${inl(who)}${iS > 0 ? `<small>${inl(cells[iS])}</small>` : ''}${iC > 0 && cells[iC] && !/^none$/i.test(cells[iC]) ? `<small>${inl(cells[iC])}</small>` : ''}</p>`);
      continue;
    }
    head = null;
    if (!line || /^# /.test(line) || /^(-{3,}|\*{3,}|_{3,})$/.test(line)) { flush(); continue; }
    if (line.replace(/^\*\*|\*\*$/g, '') === MOTTO) { flush(); continue; }   // shown under the author's name instead
    if (/^##+ /.test(line)) { flush(); out.push(`<h3 style="font-size:.8em;margin-top:calc(var(--vh, 1vh) * 3)">${inl(creditHead(line.replace(/^#+ /, '')))}</h3>`); }
    else if (/^[-*] /.test(line)) { flush(); out.push(`<p>${inl(line.slice(2))}</p>`); }
    else para.push(line);
  }
  flush();
  return out.join('');
}

// ---------------------------------------------------------------------------------------------
// The shell
// ---------------------------------------------------------------------------------------------
export function setupUI({ getMobile, getArrotini, cloud, game, goals, applySettings, missions, suca, tapes, mapMarkers, mapPin, getRadio, world, net, camera, renderer, scene, vehicle, placeAt, SPOTS, QUARTIERI = [], proj, groundY, D }) {
  const params = new URLSearchParams(location.search);
  const root = document.documentElement;
  if (params.get('layers') === '0') root.classList.add('pd-flat');   // test switch: the HUD's zones and the pads are not layers of their own (src/ui.css, .hz)

  // ---- settings: defaults from main.js, then localStorage, then validation ----
  const st = game.settings;
  const saved = readSaved();
  if (Number.isFinite(saved.volume)) st.volume = clamp(saved.volume, 0, 1);
  st.musicVolume = Number.isFinite(saved.musicVolume) ? clamp(saved.musicVolume, 0, 1) : (st.musicVolume ?? 0.5); // car radio (src/audio/radio.js)
  st.radio = 'on'; st.radioStation = STATIONS.some(x => x.id === saved.radioStation) ? saved.radioStation : STATIONS[0].id;   // the station chosen stays chosen   // every game starts with the radio on, on Radio Abbanniata (the owner's choice, 21 Nov 2026); Options and the bar change it for the session. src/audio/radio.js reads both
  if (['kmh', 'mph'].includes(saved.units)) st.units = saved.units;
  if (Number.isInteger(saved.camera) && saved.camera >= 0 && saved.camera <= 6) st.camera = saved.camera;
  // Direct play bypasses game.start(). Keep explicit camera links authoritative.
  if (game.state === 'play' && !params.has('cam') && vehicle?.camState) vehicle.camState.mode = st.camera;
  st.menuVibration = saved.menuVibration === 'on' ? 'on' : 'off';
  st.coords = saved.coords === 'on' ? 'on' : 'off';
  st.lowRes = saved.lowRes === 'on' ? 'on' : 'off';   // the one graphics choice, the player's: the 3D scene drawn at half the resolution, the menus and text as sharp as ever (applySettings in src/main.js); never switched by itself
  st.fov = Number.isFinite(saved.fov) ? clamp(Math.round(saved.fov / 5) * 5, 50, 90) : 60; vehicle?.setFov?.(st.fov);   // the chase camera's field of view, degrees (src/player/vehicle.js)
  st.touchControls = saved.touchControls === 'stick' ? 'stick' : 'buttons';
  st.mapPos = saved.mapPos === 'bottom' ? 'bottom' : 'top'; document.documentElement.classList.toggle('pd-map-low', st.mapPos === 'bottom');   // where the map capsule stands (src/ui.css, .pd-map-low)
  st.balloons = ['s', 'm', 'l'].includes(saved.balloons) ? saved.balloons : 'm'; dispatchEvent(new CustomEvent('pd-balloon', { detail: st.balloons }));   // the size of the speech balloons (src/streetlife/shouts.js)
  st.balloonAlpha = Number.isFinite(saved.balloonAlpha) ? clamp(saved.balloonAlpha, 0, 0.8) : 0; dispatchEvent(new CustomEvent('pd-balloon-alpha', { detail: st.balloonAlpha }));
  st.timeStart = 'palermo'; // The Ura slider can still override this session's clock.
  st.timeSpeed = ['off', 'slow', 'normal', 'fast'].includes(saved.timeSpeed) ? saved.timeSpeed : (st.timeSpeed ?? 'normal');
  // handling: Arcade (the sphere physics of src/player/vehicle.js) is the only driving style (owner, 5 Dec 2026); a save that chose Classica drives Arcade too
  st.handling = 'sphere';
  vehicle?.setPhysics?.(st.handling);
  let livery = typeof saved.livery === 'string' ? saved.livery : null;
  let lang = getLang();   // ?lang=, then the saved choice, then Palermitan: decided in src/core/lang.js
  const save = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...st, lang, livery })); } catch (e) { /* storage unavailable: fine */ } };
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const baseFov = camera.fov;

  if (params.has('fakeliv') && vehicle && !vehicle.LIVERIES) { // test stub until vehicle.js ships its own
    vehicle.LIVERIES = [{ id: 'a', name_it: 'Crema e rosso', name_en: 'Cream and red' }, { id: 'b', name_it: 'Arancio', name_en: 'Orange' }, { id: 'c', name_it: 'Blu mare', name_en: 'Sea blue' }];
    vehicle.setLivery = () => {};
  }

  // ---- DOM ----
  const ui = h('div', '', null, { id: 'pd-ui' });
  const scrim = h('div', 'pd-scrim'), dim = h('div', 'pd-dim');
  ui.append(scrim, dim);

  const two = (key, extra = '') => `<span class="pd-in" data-k="${key}" data-two ${extra}></span>`;   // data-two: written as one line, in the language shown
  const screens = {};
  const mk = (name, cls, html) => { const s = h('section', `pd-screen pd-gone pd-s-${name} ${cls || ''}`, html, { 'data-name': name }); screens[name] = s; ui.append(s); return s; };
  // A screen out of sight keeps its endless animations ("tap to start" pulsing, the "more below" arrow), and the browser works out their styles on every frame of the game. .pd-gone holds them still (src/ui.css):
  // it comes when the screen has finished fading out (the end of the visibility transition of .pd-screen) and goes when the screen is shown, so the fade looks as before.
  ui.addEventListener('transitionend', e => { const s = e.target; if (e.propertyName === 'visibility' && s.classList.contains('pd-screen')) s.classList.toggle('pd-gone', !s.classList.contains('on')); });

  // a line slanted over the logo's top right corner, pulsing, in the manner of a game's splash text: the name a player suggested (3 Dec)
  // the splash over the logo, one picked at random each time the game loads (the owner, 10 Dec 2026), the same on the title and in the menu
  const SPLASHES = ['PaleMMO!', 'GT800A'];
  const SPLASH = `<div class="pd-splash" aria-hidden="true"><span>${SPLASHES[Math.floor(Math.random() * SPLASHES.length)]}</span></div>`;
  // title
  mk('title', '', `<div class="pd-logo">${logoSVG('t')}${SPLASH}</div>
    <div class="pd-tagline">3 ruote 2 frecce 1 clacson 0 dignità</div>
    <div class="pd-by"><span>a game by</span><img src="assets/ui/bonnie-studios.png" alt="Bonnie Studios" width="512" height="512"></div>
    <div class="pd-tap" data-k="${coarse ? 'tapTouch' : 'tapKey'}" data-two></div>
    <div class="pd-vslot"></div>
`);
  // main menu
  const IG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none"/></svg>';
  const igLink = (h, k) => `<a class="pd-ig" href="https://www.instagram.com/${h}/" target="_blank" rel="noopener noreferrer"><b>@${h}</b><small data-k="${k}"></small></a>`;
  const igHandle = h => `<a href="https://www.instagram.com/${h}/" target="_blank" rel="noopener noreferrer">${IG}@${h}</a>`;   // the menu's neon handles
  const COFFEE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M12 3v3"/></svg>';
  const NOTE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M9 18.5a3 3 0 1 1-2-2.83V5.2l12-2.2v13.5a3 3 0 1 1-2-2.83V7.4L9 8.87z"/></svg>';
  // the main menu in the live game's format (owner, 5 Dec 2026): the logo and the call to Palermo's musicians on the left, the big buttons stacked on the right
  // (Amunì, Garage and Missioni with their counts, Autista), Opzioni and Crediti small under them, then the language
  mk('menu', '', `<div class="pd-hmoney"></div><div class="pd-mbody"><div class="pd-mleft"><div class="pd-hlogo pd-logo">${logoSVG('m')}${SPLASH}</div>
      <div class="pd-msoc"><div class="pd-msh">${igHandle('palermo_drive')}${igHandle('izzy88izzy')}${igHandle('bonnie_studios_')}</div><a class="pd-msn" href="https://ig.me/m/izzy88izzy" target="_blank" rel="noopener noreferrer"><b>${NOTE}<span data-k="igHead"></span></b><span data-k="igMusic"></span></a>
        <button class="pd-msn pd-msup" data-nav data-do="support" type="button"><b>${COFFEE}<span data-k="supEntry"></span></b><span data-k="supCoffee"></span></button></div></div>
    <nav class="pd-menu">
      <button class="pd-btn drive go" data-nav data-do="drive" type="button" style="font-size:clamp(22px,calc(var(--vh, 1vh) * 5.4),34px)">${two('hubGo')}${CHEV}</button>
      <button class="pd-btn gar" data-nav data-do="garage" data-garage type="button">${two('garageName')}<small class="pd-bcount"></small>${CHEV}</button>
      <button class="pd-btn aut" data-nav data-do="welDriver" type="button">${two('hubDriver')}${CHEV}</button>
      <button class="pd-btn mis" data-nav data-do="missions" type="button">${two('missions')}<small class="pd-bcount"></small>${CHEV}</button>
      <div class="pd-hlinks"><button data-nav data-do="options" type="button"><span data-k="options"></span></button><button data-nav data-do="credits" type="button"><span data-k="credits"></span></button></div>
    </nav></div>
    <div class="pd-mfoot"><div class="pd-vslot"></div></div>
`);
  // options
  const OPTS = [
    // the effects volume on a curve (the owner, 9 Dec 2026: turned down, the car hits stayed loud): the slider's place p gives the gain p², so 30% is a tenth of the sound
    // (-21 dB) instead of -10 dB. The saved number is still the gain, so nobody's level changes: 0.8 shows as 89%
    { key: 'touchControls', tab: 'drive', label: 'touchControls', type: 'seg', vals: [['buttons', 'touchArrows'], ['stick', null, 'Joystick']] },
    { key: 'volume', tab: 'audio', label: 'volume', type: 'slider', min: 0, max: 1, step: 0.05, pos: v => Math.sqrt(v), val: p => p * p, fmt: v => Math.round(Math.sqrt(v) * 100) + '%' },
    { key: 'musicVolume', tab: 'audio', label: 'musicVolume', type: 'slider', min: 0, max: 1, step: 0.05, fmt: v => Math.round(v * 100) + '%' },
    { key: 'radio', tab: 'audio', label: 'radio', type: 'seg', vals: [['on', 'radioOn'], ['off', 'radioOff']] },
    { key: 'radioStation', tab: 'audio', label: 'station', type: 'seg', vals: STATIONS.map(x => [x.id, null, x.name.replace(/^Radio /, '')]) },
    { key: 'units', tab: 'drive', label: 'units', type: 'seg', vals: [['kmh', null, 'km/h'], ['mph', null, 'mph']] },
    { key: 'camera', tab: 'drive', label: 'camera', type: 'seg', vals: [[0, 'cam0'], [1, 'cam1'], [2, 'cam2'], [3, 'cam3'], [4, 'cam4'], [5, 'cam5'], [6, 'cam6']] },
    { key: 'fov', tab: 'drive', label: 'fov', type: 'slider', min: 50, max: 90, step: 5, fmt: v => v + '°' },
    { key: 'mapPos', tab: 'drive', label: 'mapPos', type: 'seg', vals: [['top', 'mapTop'], ['bottom', 'mapBottom']] },
    { key: 'timeNow', tab: 'time', label: 'timeNow', type: 'slider', min: 0, max: 23.5, step: 0.5, fmt: v => `${Math.floor(v)}:${v % 1 ? '30' : '00'}` }, // sets the clock now (src/environment/daynight.js)
    { key: 'timeSpeed', tab: 'time', label: 'timeSpeed', type: 'seg', vals: [['off', 'tOff'], ['slow', 'tSlow'], ['normal', 'tNormal'], ['fast', 'tFast']] },
    { key: 'balloons', tab: 'more', label: 'balloons', type: 'seg', vals: [['s', 'bS'], ['m', 'bM'], ['l', 'bL']] }, // how big the speech balloons are (src/streetlife/shouts.js)
    { key: 'balloonAlpha', tab: 'more', label: 'balloonAlpha', type: 'slider', min: 0, max: 0.8, step: 0.1, fmt: v => Math.round(v * 100) + '%' }, // how see-through they are (src/streetlife/shouts.js)
    { key: 'menuVibration', tab: 'more', label: 'menuVibration', type: 'seg', vals: [['off', 'cOff'], ['on', 'cOn']] },
    { key: 'lowRes', tab: 'more', label: 'lowRes', type: 'seg', vals: [['off', 'lowResOff'], ['on', 'lowResOn']] },   // half-resolution 3D: more frames a second on a phone that is short of them
    { key: 'coords', tab: 'more', label: 'coords', type: 'seg', vals: [['off', 'cOff'], ['on', 'cOn']] }, // position on screen, for reporting a spot (src/diag/coords.js)
  ];
  const OPT_TABS = [['audio', 'tabAudio'], ['drive', 'tabDrive'], ['time', 'tabTime'], ['more', 'tabMore'], ['controls', 'controls']];   // Options in tabs on the left; Comandi is one of them, a list that scrolls
  const LANG_OPT = { key: 'lang', label: 'language', type: 'seg', vals: [['it', null, 'Sicilianu'], ['en', null, 'English']] };   // each language is named in itself; 'Sicilianu' is a draft for the owner
  OPTS.push(LANG_OPT);
  // the stations as two cards: the name, its line, and IN ONDA on the one playing (src/audio/radio.js STATIONS; the card is a .pd-segb so the click and aria-pressed work as for any choice)
  // The station: one switch like the other choices of the tab (the short names, as on the welcome screen), and under it one line about the chosen station with the (i) of the music rights.
  const stationHTML = o => `<div class="pd-row pd-strow" data-opt="${o.key}">
      <div class="pd-lab"><span data-k="${o.label}" data-two></span></div>
      <div class="pd-stbox">
        <div class="pd-seg pd-stcards" role="group">${STATIONS.map(x => `<button class="pd-segb pd-stcard" data-nav type="button" data-v="${x.id}" aria-pressed="false" title="${esc(x.name)}"><span>${esc(x.name.replace(/^Radio /, ''))}</span></button>`).join('')}</div>
        <p class="pd-stline"><i class="pd-stair" data-k="onAir" hidden></i><span class="pd-stdesc"></span><button class="pd-stinfo" type="button" aria-expanded="false" aria-label="Diritti della musica · Music rights" title="Diritti della musica · Music rights">i</button></p>
      </div>
      <p class="pd-stnote" hidden data-k="stationRights"></p>
    </div>`;
  const LIVE = ['fov', 'timeNow'];   // the sliders whose change is seen on the street: in the pause the menu fades while one is held (livePeek); the camera row does the same (camPeek)
  const rowHTML = o => o.key === 'radioStation' ? stationHTML(o) : `<div class="pd-row" data-opt="${o.key}">
      <div class="pd-lab"><span data-k="${o.label}" data-two></span>${o.type === 'slider' ? '<span class="pd-val"></span>' : ''}</div>
      ${o.type === 'seg'
        ? `<div class="pd-seg" role="group">${o.vals.map(v => `<button class="pd-segb" data-nav type="button" data-v="${v[0]}" aria-pressed="false"><span ${v[1] ? `data-k="${v[1]}"` : ''}>${v[2] || ''}</span></button>`).join('')}</div>`
        : `<div class="pd-slider" data-nav role="slider" tabindex="0" aria-valuemin="${o.min}" aria-valuemax="${o.max}"><div class="pd-track"><div class="pd-fill"></div></div><div class="pd-thumb"></div></div>`}
    </div>`;
  // How to pin the game to the home screen (a phone in a browser tab; hidden once it runs standalone or fullscreen, in CSS and here for iOS): one platform, one language, no popup
  const IOS = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // the player's name (the store the Garage edits too, palermoDrive.net.v1) and next to it online or offline (src/online/online.js 'pd-net-mode'). Only when multiplayer exists (html.pd-mp, src/online/online.js)
  const NAME_ROW = `<div class="pd-row pd-name" data-name>
      <div class="pd-lab"><span data-k="nameLabel" data-two></span></div>
      <div class="pd-namerow"><input class="pd-namein" data-nav type="text" maxlength="16" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="done">
        <div class="pd-seg pd-netseg"><button class="pd-segb" data-nav data-net="on" type="button" aria-pressed="false"><span data-k="netOn"></span></button><button class="pd-segb" data-nav data-net="off" type="button" aria-pressed="true"><span data-k="netOff"></span></button></div></div>
    </div>`;
  const CLOUD_ROW = `<div class="pd-row pd-cloud" data-cloud>
      <div class="pd-lab"><span data-k="cloudH"></span></div>
      <div class="pd-cloudbody">
        <p class="pd-pint" data-k="cloudNote"></p>
        <div class="pd-namerow"><input class="pd-cloudf pd-cloudcode" data-nav type="text" readonly spellcheck="false"><button class="pd-btn sm" data-nav data-cl="copy" type="button"><span data-k="cloudCopy"></span></button></div>
        <div class="pd-namerow"><input class="pd-cloudf pd-cloudin" data-nav type="text" maxlength="40" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-X"><button class="pd-btn sm" data-nav data-cl="restore" type="button"><span data-k="cloudRestore"></span></button></div>
        <div class="pd-namerow"><button class="pd-btn sm" data-nav data-cl="remove" type="button"><span data-k="cloudDelete"></span></button></div>
        <p class="pd-pint pd-cloudmsg"></p>
      </div>
    </div>`;
  // the five first-run screens again (the owner, 5 Dec 2026); from the main menu only, so the row hides in game (see case 'options')
  const OBAGAIN_ROW = `<div class="pd-row pd-obagain"><div class="pd-lab"><span data-k="obAgainH"></span></div><div class="pd-namerow"><button class="pd-btn sm" data-nav data-do="obAgain" type="button"><span data-k="obAgain"></span></button></div></div>`;
  const PIN_ROW = `<div class="pd-row pd-pin"${navigator.standalone === true ? ' hidden' : ''}><div class="pd-lab"><span data-k="pinH"></span></div><p class="pd-pint" data-k="${IOS ? 'pinIos' : 'pinDroid'}"></p></div>`;
  mk('options', '', `<div class="pd-card">
      <div class="pd-head"><h2 class="pd-h" data-k="options" data-two></h2><span class="pd-topcash"></span></div>
      <div class="pd-otabs" role="tablist">${OPT_TABS.map(([t, k]) => `<button class="pd-otab" data-nav data-do="optTab" data-tab="${t}" role="tab" type="button" aria-selected="false"><span data-k="${k}"></span></button>`).join('')}</div>
      <div class="pd-scrollwrap">
        <div class="pd-grid">${OPT_TABS.map(([t]) => `<div class="pd-tabp" data-tab="${t}">${t === 'more' ? rowHTML(LANG_OPT) : ''}${OPTS.filter(o => o.tab === t).map(rowHTML).join('')}${t === 'more' ? NAME_ROW + (cloud ? CLOUD_ROW : '') + OBAGAIN_ROW + PIN_ROW : ''}${t === 'controls' ? '<div class="pd-ctlgrid"></div>' : ''}</div>`).join('')}</div>
        <div class="pd-rail" aria-hidden="true"><div class="pd-railthumb"></div></div>
        <button class="pd-more" type="button" tabindex="-1" aria-hidden="true"><svg viewBox="0 0 18 12"><path d="M2 2l7 8 7-8"/></svg></button>
      </div>
      <div class="pd-quick">
        <button class="pd-qbtn" data-nav data-do="qCam" type="button">${ICON_CAM}<span data-k="qCam"></span></button>
        <button class="pd-qbtn" data-nav data-do="qReset" type="button">${ICON_RESET}<span data-k="qReset"></span></button>
        <button class="pd-qbtn pd-qfull" data-nav data-do="qFull" type="button">${ICON_FULL}<span data-k="qFull"></span></button>
        <button class="pd-qbtn pd-quit" data-nav data-do="quit" type="button"><span data-k="quit"></span><small class="pd-quitsub" data-k="quitBusy" hidden></small></button>
      </div>
      <div class="pd-actions"><button class="pd-btn sm" data-nav data-do="back" type="button">${two('back')}</button></div>
    </div>`);
  // the same two language buttons at the foot of the main menu's buttons, as wide as they are (the options screen, reached from the menu and from the side menu, has them too)
  { const btn = screens.options.querySelector('.pd-stinfo'), note = screens.options.querySelector('.pd-stnote');   // the (i) by Stazione: the music rights notice, short (the full one is in the credits)
    const show = on => { note.hidden = !on; btn.setAttribute('aria-expanded', String(on)); btn.classList.toggle('on', on); };
    btn.addEventListener('click', e => { e.stopPropagation(); show(note.hidden); }); note.addEventListener('click', e => { e.stopPropagation(); show(false); }); }   // a tap on the note closes it
  { const row = h('div', 'pd-menulang', rowHTML(LANG_OPT).replace('class="pd-row"', 'class="pd-row pd-lang"').replace(/<div class="pd-lab">.*?<\/div>/s, '')); screens.menu.querySelector('.pd-menu').append(row); }
  // credits
  mk('credits', '', `<div class="pd-roll"><div class="pd-rollin"></div></div>
    <div class="pd-actions"><button class="pd-btn sm" data-nav data-do="back" type="button">${two('back')}</button></div>`);
  // support: what a donation is and is not, and "Ho capito" as a real link to Buy Me a Coffee. A link and not a button that calls window.open: a tab opened from pointerdown is
  // refused as a popup by Safari on iOS (and by Chrome on Android, where touch activation starts at the lift), a link is never refused. It echoes on pointerdown like the other buttons.
  mk('support', '', `<div class="pd-card pd-sup">
      <h2 class="pd-h" data-k="supTitle" data-two></h2>
      <div class="pd-supbody"><ul class="pd-suplist">${[1, 2, 3, 4].map(n => `<li data-k="sup${n}"></li>`).join('')}</ul><p class="pd-supthanks" data-k="supThanks"></p></div>
      <div class="pd-actions"><a class="pd-btn sm pd-hot pd-supgo" data-nav href="https://buymeacoffee.com/bonniestudios" target="_blank" rel="noopener noreferrer">${two('supOk')}</a>
        <button class="pd-btn sm" data-nav data-do="back" type="button">${two('back')}</button></div>
    </div>`);
  { const go = screens.support.querySelector('.pd-supgo');
    go.addEventListener('pointerdown', e => { if (e.button === 0) { echo(go); sfx('tick'); } });
    go.addEventListener('click', e => { if (!e.detail) sfx('tick'); });   // from the keys or the pad (no pointerdown): the sound here, the ring comes from src/ui/press.js
    pressBlocker(e => e.detail > 0 && go.contains(e.target)); }   // a mouse or touch click already had its ring on the press
  // The one menu (the owner, 4 Dec 2026): the same bar of tabs from the main menu and in the pause, over the same screens. Map and Riprendi only in the pause.
  mk('sacchiatta', '', '');
  const HUB = [['missions', 'missions', '<path d="M5 3v18M5 4h13l-3 4 3 4H5"/>'], ['garage', 'garageName', '<path d="M3 11l9-7 9 7v9H3zM7 20v-6h10v6"/>'], ['welDriver', 'hubDriver', '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>'],
    ['sacchiatta', 'qSpisa', '<path d="M4 8h16l1 13H3zM8 10V7a4 4 0 0 1 8 0v3"/>'],
    ['map', 'hubMap', '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15"/>'], ['options', 'options', '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/>']];
  const hub = h('div', 'pd-hubbar', `<div class="pd-hubtabs"><i class="pdk" data-k="LB"></i>${HUB.map(([t, k, icon]) => `<button data-nav data-hub="${t}" type="button"><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg><span data-k="${k}"></span></button>`).join('')}<i class="pdk" data-k="RB"></i></div>
    <div class="pd-hubend"><div class="pd-hubview" role="group"><button data-nav data-do="viewMap" aria-pressed="true" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15"/></svg><span data-k="tabMap"></span></button><button data-nav data-do="viewList" aria-pressed="false" type="button"><i class="pdk" data-k="Y"></i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg><span data-k="tabList"></span></button></div><button class="pd-bbtn pd-bpow" data-nav data-do="radioPower" type="button"></button><button class="pd-bbtn pd-bnext" data-nav data-do="radioNext" type="button">${ICON_NEXT}</button><span class="pd-hubcash"></span>
      <button class="pd-hubgo" data-nav data-do="resume" type="button"><span data-k="hubResume"></span> →</button><button class="pd-hubgo pd-hubback" data-nav data-do="back" type="button"><span data-k="back"></span></button></div>`);
  ui.append(hub);
  setupMenuFeedback(ui,sfx,()=>st.menuVibration==='on');
  setupHubScrub(hub.querySelector('.pd-hubtabs'));
  // collections: what the player has found or won so far
  mk('collections', '', `<div class="pd-j cat pd-coll">
      <div class="pd-jtop"><button class="pd-jback" data-nav data-do="back" type="button"><b>\u2039</b><span data-k="missions"></span></button><h2 data-k="collections"></h2><span class="pd-jcash"></span></div>
      <div class="pd-colrows"></div>
    </div>`);

  // missions: the journal of everything there is to do (src/progress/goals.js): ten category tiles, then a category's goals with their prizes
  mk('missions', '', `<div class="pd-j">
      <div class="pd-jtop"><button class="pd-jback" data-nav data-do="back" type="button" ><b>\u2039</b><span data-k="missions"></span></button><button type="button" class="pd-browse" data-jstep="-1">‹</button><h2 aria-live="polite"></h2><button type="button" class="pd-browse" data-jstep="1">›</button><span class="pd-jcash"></span></div>
      <div class="pd-jsum"><b></b><span></span><i><i></i></i></div>
      <div class="pd-jgrid"></div>
      <div class="pd-jlist"></div>
      <div class="pd-msask"></div>
    </div>`);


  mk('garage', '', `<div class="pd-card pd-garage">
      <div class="gx-root"></div>
    </div>`);   // the garage draws its own Back / Done row (src/garage/garage-ui.js): step 2 backs out to step 1

  // welcome: after Guida from the title, before the start picker. Who you are (name, online or alone), your ride and what money unlocks, then the map
  mk('welcome', '', `<div class="pd-card pd-wel">
      <div class="pd-weltop"><div class="pd-welk" data-k="welTitle"></div><button class="pd-btn sm" data-nav data-do="back" type="button">${two('back')}</button></div>
      <div class="pd-welnamerow">
        <input class="pd-namein pd-welname" data-nav type="text" maxlength="16" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="done">
        <div class="pd-welcash"><small data-k="welCash"></small><b></b></div>
      </div>
      <div class="pd-welsw">
        <div class="pd-welnet" role="group"><button data-nav data-wnet="on" type="button" aria-pressed="false"><i></i><span data-k="netOn"></span></button><button data-nav data-wnet="off" type="button" aria-pressed="true"><span data-k="netOff"></span></button></div>
        <div class="pd-welnote"></div>
      </div>
      <div class="pd-welsw">
        <div class="pd-welnet pd-welst3" role="group">${STATIONS.map(x => `<button data-nav data-st="${x.id}" type="button" aria-pressed="false"><span>${esc(x.name.replace(/^Radio /, ''))}</span></button>`).join('')}</div>
        <div class="pd-welradnote"></div>
      </div>
      <div class="pd-welcust">
        <button class="pd-welcard" data-nav data-do="garage" type="button"><small data-k="welRide"></small><b class="pd-welveh"></b><span data-k="welCustom"></span><svg class="pd-weled" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/></svg></button>
        <button class="pd-welcard" data-nav data-do="welDriver" type="button"><small data-k="welDriverT"></small><b class="pd-weldrv"></b><span data-k="welDriver"></span><svg class="pd-weled" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/></svg></button>
      </div>
      <div class="pd-weltips">
        <div class="pd-weltiph" data-k="welTips"></div>
        <p><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18v-6a5 5 0 0 1 10 0v6"/><path d="M5 18h14v3H5z"/><path d="M12 2v2M4.2 5.2l1.4 1.4M19.8 5.2l-1.4 1.4"/></svg><span data-k="welCops"></span></p>
        <p><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17v.5"/></svg><span data-k="welFermo"></span></p>
      </div>
      <div class="pd-welearn" data-k="welEarn"></div>
      <div class="pd-welgo"><button class="pd-btn drive" data-nav data-do="welGo" type="button">${two('welGo')}</button></div>
    </div>`);   // the panel stands on the right, the garage's turntable shows the ride on the left (src/garage/garage-scene.js)

  // start picker: the map fills the screen, or a list grouped by quartiere docks on the right
  // The one map (the owner, 5 Dec 2026): from the minimap, from Amunì and from its tab it is the Mappa tab of the menu, under the same top row: the tabs on the left, the map's own
  // controls (Eventi | Legenda | zoom, map or list) on the right of that row, so the map has every pixel under it
  mk('start', '', `<div class="pd-mp" data-view="map"></div>
    <div class="pd-startnote" data-k="whereBusy" hidden></div>
    <div class="pd-sl pd-card"><div class="pd-stack pd-liveries pd-startlist"></div></div>`);

  const menuBtn = h('button', 'pd-menubtn', ICON_HUD, { type: 'button', 'aria-label': 'Menu', 'aria-expanded': 'false' });
  // The slim bar top left: the round menu button (while driving), play or pause for the radio, next track, and what is playing in one line. It is the radio's only face on the street and the menus
  // (the menu panel has the same controls on top); the words come from the radio's view (src/audio/radio.js, event 'pd-radio').
  const bar = h('div', 'pd-bar', `<button class="pd-bbtn pd-bpow" data-do="radioPower" type="button"></button><button class="pd-bbtn pd-bnext" data-do="radioNext" type="button">${ICON_NEXT}</button><button class="pd-bbtn pd-bstation" data-do="radioStation" type="button">${ICON_STATION}</button><button class="pd-btitle" type="button" aria-expanded="false"><small class="pd-bt0"></small><span class="pd-bt1"></span><small class="pd-bt2"></small></button>${YT_A}<i class="pd-bspin" aria-hidden="true"></i><canvas class="pd-bbars" aria-hidden="true"></canvas><div class="pd-brow2"><button class="pd-btile" data-do="hudMenu" type="button">${ICON_GEAR}<span data-k="options"></span></button><button class="pd-btile" data-do="hudBag" type="button"><svg viewBox="0 0 24 24" aria-hidden="true">${HUB.find(t=>t[0]==='sacchiatta')[2]}</svg><span data-k="qSpisa"></span></button><button class="pd-btile" data-do="qCam" type="button">${ICON_CAM}<span data-k="qCam"></span></button></div><i class="pd-bring" aria-hidden="true"></i>`, { role: 'group' });
  // While driving the bar is closed to its round button (the owner, 7 Dec 2026): a tap opens it into a small card, the radio's row as it was and under it Opzioni and Camera; the button again, a tap anywhere
  // else or a few seconds without a tap close it. On the menus the bar is whole as before. The look and the moves are in ui.css (.hud-open).
  bar.prepend(menuBtn);
  const fsBtn = h('button', 'pd-fsbtn' + (canFull ? ' ok' : ''), ICON_FULL, { type: 'button', 'aria-label': 'Fullscreen' });
  const onFs = () => { fsBtn.innerHTML = isFull() ? ICON_EXIT : ICON_FULL; };
  addEventListener('pd-fullscreen', onFs); onFs();
  if (params.has('campos') && !params.has('hud')) ui.hidden = true; // free-camera screenshots: no shell on top
  ui.append(bar, fsBtn);
  // The menu layer is laid out bigger than the screen and scaled down (src/core/viewport.js, #pd-ui in ui.css). A fixed box bigger than the screen made Chrome and DuckDuckGo on
  // iPhone shift the page off the notch side (a light strip on the left): this frame, exactly the screen and clipping, holds it so nothing reaches past the screen.
  const uiFrame = h('div', '', null, { id: 'pd-uiframe' }); uiFrame.append(ui); document.body.append(uiFrame);
  ui.addEventListener('touchstart', e => e.stopPropagation(), { passive: true }); // keep mobile.js's page lockdown off our scrolling
  ui.addEventListener('touchmove', e => e.stopPropagation(), { passive: true });
  ui.addEventListener('touchend', e => e.stopPropagation(), { passive: true });

  // ---- language ----
  function applyLangTo(e) {
    const i = lang === 'it' ? 0 : 1, s = S[e.dataset.k]; if (!s) return;
    if (e.hasAttribute('data-sub')) e.innerHTML = `<span class="pd-l1">${esc(e.dataset.sub)}</span><span class="pd-l2">${esc(s[i])}</span>`;
    else e.innerHTML = e.hasAttribute('data-two') ? `<span class="pd-l1">${esc(s[i])}</span>` : esc(s[i]);
  }
  function applyLang() {
    const i = lang === 'it' ? 0 : 1;
    for (const e of ui.querySelectorAll('[data-k]')) applyLangTo(e);
    miniEl.setAttribute('aria-label', S.whereQ[i]); miniEl.title = S.whereQ[i];
    menuBtn.setAttribute('aria-label', S.menuBtn[i]);
    for (const e of ui.querySelectorAll('.pd-namein')) e.placeholder = S.namePh[i];
    buildCredits(); syncRadio(); renderControls(); startMap?.applyLang(); if (cur === 'missions') renderMissions();
  }

  // ---- state and screen management ----
  let cur = null, stack = [], busy = false, lockUntil = 0;
  const lastFocus = { welcome: screens.welcome.querySelector('[data-do=welGo]') };   // the welcome screen's keys and pad start on Parti
  const now = () => performance.now();

  function syncState() {
    root.classList.toggle('pd-title', game.state === 'title');
    const oldState = ui.dataset.st;
    ui.dataset.st = game.state === 'pause' && game.hold ? 'play' : game.state;   // game.hold: paused by the Online list (src/online/online.js), the screen stays as it is while driving
    if (oldState !== ui.dataset.st) dispatchEvent(new Event('pd-screen-state'));
    ui.dataset.screen = cur || '';
    if (typeof kickBars === 'function') kickBars();   // the bar may have come on screen
    if (game.state !== 'play' && typeof hudOpen === 'function' && bar.classList.contains('hud-open')) hudOpen(false);
  }
  function focusables(name = cur) { return name ? [...screens[name].querySelectorAll('[data-nav]'), ...(hub.classList.contains('on') ? hub.querySelectorAll('[data-nav]') : [])].filter(e => e.offsetParent !== null) : []; }
  // the main menu: the wallet and how much of the garage and of the missions is yours
  function renderHub() {
    const M = screens.menu, { have, of } = garageProgress(garage);
    const sum = goals?.summary?.();
    M.querySelector('.pd-hmoney').textContent = welEur(garage.cash);
    M.querySelector('.gar small').textContent = `${have} / ${of}`;
    M.querySelector('.mis small').textContent = sum ? `${sum.done} / ${sum.total}` : '';
  }
  // The tap on the title: the logo flies from the middle of the screen to its corner of the menu while the cards come up (src/ui.css, .pd-opening)
  let openingT = 0;
  function openMenu(from) {
    const M = screens.menu, logo = M.querySelector('.pd-hlogo');
    clearTimeout(openingT); M.classList.add('pd-opening');
    const to = logo.getBoundingClientRect(), k = from.width / to.width;
    if (to.width && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // one straight glide into place, easing out (the owner, 5 Dec 2026: the hop and tilt halfway made it go up, then left)
      logo.animate([{ transform: `translate(${(from.left - to.left) / vp.z}px, ${(from.top - to.top) / vp.z}px) scale(${k})` },
        { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.22,.8,.24,1)' });
    }
    openingT = setTimeout(() => M.classList.remove('pd-opening'), 1000);
  }
  const HUB_OF = { sacchiatta:'sacchiatta', missions: 'missions', collections: 'missions', options: 'options', garage: 'garage', start: 'map' };
  let lastHub = 'options';   // the pause opens on Opzioni the first time, then where it was left (the owner, 6 December 2026)
  const hubTab = () => (cur === 'garage' && garageUI.view() === 'driver' ? 'welDriver' : HUB_OF[cur]);
  function syncHub(name) {
    const on = !!HUB_OF[name] && !(name === 'garage' && garageUI.onboarding()) && (name === 'start' || stack.every(x => x === 'menu' || (HUB_OF[x] && x !== 'start')));   // the map is always the Mappa tab, however it was reached
    if (name) screens[name].classList.toggle('pd-hubbed', on);   // kept by the screen when it is left, so that the way out is drawn as it was
    hub.classList.toggle('on', on); ui.toggleAttribute('data-hub', on);
    if (!on) return;
    const paused = game.state === 'pause', tab = hubTab();
    hub.querySelector('[data-hub=sacchiatta]').hidden = !!game.inSfida?.();
    hub.classList.toggle('paused', paused); hub.dataset.tab = tab;   // on Mappa the row holds the map's controls (ui.css)
    for (const b of hub.querySelectorAll('[data-hub]')) b.setAttribute('aria-selected', String(b.dataset.hub === tab));
    const hc = hub.querySelector('.pd-hubcash');   // the balance on every tab (Design A); the garage also flashes what was just bought in it (src/garage/garage-ui.js paintTop)
    hc.textContent = welEur(garage.cash); hc.classList.remove('pop'); hc.classList.toggle('neg', garage.cash < 0);
    if (paused && tab !== 'sacchiatta') lastHub = tab;
  }
  function showTab(tab) {   // put a tab's screen up, with no way back but out of the menu
    const paused = game.state === 'pause';
    stack = paused ? [] : ['menu'];
    if (!paused) fromCard = CARD_SEL[tab] ? tab : null;   // going back shrinks into this tab's card
    if (tab === 'garage' || tab === 'welDriver') {
      if (cur === 'garage') { garageUI.show(tab === 'welDriver' ? 'driver' : 'garage'); syncHub(cur); return; }
      if (tab === 'welDriver') garageUI.driverNext();
      return go('garage', { back: true });
    }
    if (tab === 'map') { delete lastFocus.start; return go('start', { back: true }); }
    if (tab === 'missions') { jCat = null; jDealt = true; }
    go(tab, { back: true });
  }
  function hubGo(tab) {
    if (busy || tab === hubTab() && (cur === tab || cur === 'garage' || cur === 'start')) return;
    closeAsk(true);
    const order = HUB.map(x => x[0]), dir = Math.sign(order.indexOf(tab) - order.indexOf(hubTab()));
    showTab(tab);
    if (dir && screens[cur] && !matchMedia('(prefers-reduced-motion: reduce)').matches) screens[cur].animate([{ opacity: 0, translate: `${24 * dir}px 0` }, { opacity: 1, translate: '0 0' }], { duration: 180, easing: 'ease-out' });
  }
  function go(name, { push = false, back = false, directBag = false } = {}) {
    const titleLogo = cur === 'title' && name === 'menu' ? screens.title.querySelector('.pd-logo').getBoundingClientRect() : null;
    if (cur && push) stack.push(cur);
    if (!push && !back) stack = [];
    ui.classList.remove('pd-live');   // leaving Opzioni (or the pause) brings the whole menu back (a held live row, the camera row's peek)
    if (name === 'options') { const r = screens.options.querySelector('.pd-obagain'); if (r) r.hidden = game.state !== 'title'; }   // the first choices again only from the main menu
    if (cur) { const a = document.activeElement; if (a && screens[cur].contains(a)) lastFocus[cur] = a; }
    setCam();
    if (cur === 'sacchiatta') game.spisaUI.leaveTab();
    if (cur === 'garage' && name !== 'garage') garageUI.leave();
    if (name === 'garage' && cur !== 'garage') garageUI.enter();
    if (name === 'welcome' && !game.garage) { document.documentElement.classList.add('pd-in-garage'); garageScene.enter(); }   // back from the Garage: its turntable again
    if (cur === 'welcome' && name !== 'welcome' && name !== 'garage') { garageScene.leave(); document.documentElement.classList.remove('pd-in-garage'); }
    if (cur === 'start' && name !== 'start') startMap.hide();
    if ((cur === 'start') !== (name === 'start')) dispatchEvent(new CustomEvent('pd-start-map', { detail: name === 'start' }));   // the start map opens or closes (src/online/online.js joins the relay to show who is playing)
    cur = name;
    for (const k in screens) { screens[k].classList.toggle('on', k === name); if (k === name) screens[k].classList.toggle('pd-gone', false); }   // (.pd-gone comes back when it has faded out again)
    lockUntil = name === 'menu' && back ? 0 : now() + 260;   // back on the main menu the next tap counts at once (the owner, 5 Dec 2026: the first tap on Amunì after Arrieri was lost); the Back tap itself was a click, so no ghost of it can land here
    syncHub(name);
    game.noRender = false; // the start map is opaque: main.js skips drawing the world under it
    syncState();
    if (name === 'menu') renderHub();
    if (titleLogo) openMenu(titleLogo);
    if (name) {
      if (name === 'options') { if (game.time) st.timeNow = Math.round(game.time.hour * 2) / 2 % 24; syncOptions(); syncName(); } // the time slider opens on the current game time
      if (name === 'start') openStart();
      if (name === 'welcome') { renderWelcome(); setTimeout(fitWelcome, 30); }
      if (name === 'options') quitSub.hidden = !missions?.busy?.();
      if (name === 'collections') { renderCollections(); screens.collections.querySelector('.pd-jcash').textContent = welEur(garage.cash); }
      if (name === 'missions') { if (!back) { jCat = null; jDealt = false; } renderMissions(); }
      if (name === 'options') screens.options.querySelector('.pd-topcash').textContent = welEur(garage.cash);
      if (name === 'menu') {
        readyCrew(driver.spec());
      }
      if (name === 'options') renderControls();
      let want = lastFocus[name];
      if (!want || !want.isConnected || !want.offsetParent) want = (name === 'menu' && screens.menu.querySelector('[data-do=drive]')) || focusables(name)[0];   // the main menu starts on Amunì, not on the first thing in the page (the support card)
      if (name === 'garage') want = garageUI.focusEl() || want;
      if (name === 'options') want = screens.options.querySelector('.pd-otab[aria-selected=true]') || want;   // the column row of the open tab (Design A)   // the garage focuses the current base (step 1) or tab (step 2)
      if (want && name !== 'title') want.focus({ preventScroll: true });
      if (name === 'sacchiatta') game.spisaUI.openTab(screens[name], directBag ? closePause : () => showTab(lastHub), directBag);
      if (name === 'credits') startRoll();
    } else if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  // The camera behind the screens: the flyover on the title, the normal chase camera in the side menu (the garage has a camera of its own)
  function setCam() {
    if (game.state === 'title') game.titleCam = flyCam;
    else if (game.state === 'pause' && game.titleCam) { game.titleCam = null; leaveTitleCam(); }
  }
  function goBack() {
    if (game.state === 'pause' && !stack.length) return closePause();
    if (cur === 'garage') return leaveGarage();
    if (stack.length === 1 && exitToMenu(() => go(stack.pop(), { back: true }))) return;
    if (stack.length) go(stack.pop(), { back: true });
    else if (game.state === 'pause') closePause();   // the big map, opened from the minimap: straight back to the street
  }
  // The garage is a place of its own (src/garage/garage-scene.js): in and out go through the checkerboard. While it is open main.js draws the garage
  // instead of the city and does not simulate it, so the street (title flyover or driving, camera, position, heading) is exactly as it was on the way out.
  const garageFrames = n => new Promise(r => { const f = () => (--n > 0 ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); });   // a few drawn frames, so the garage's shaders and textures are up before the reveal
  // from a card of the main menu the card's own moment (src/ui/menu-anim.js) is the transition: nothing else on top of it
  const across = fn => (playing ? Promise.resolve(fn()) : transition(fn));
  function enterGarage() {
    if (busy) return; busy = true; gesture();
    return across(async () => { go('garage', { push: true }); await garageFrames(3); }).catch(() => {}).then(() => { busy = false; });
  }
  function enterWelcome() {   // through the checkerboard, as the Garage: the turntable's room is built and drawn under it
    if (busy) return; busy = true; gesture();
    welPick = null;   // every visit from the title starts on Online
    return across(async () => { go('welcome', { push: true }); await garageFrames(3); }).catch(() => {}).then(() => { busy = false; });
  }
  function leaveWelcome() {
    if (busy) return; busy = true;
    return across(async () => { go('start', { push: true }); await startMap.whenReady(4000); await garageFrames(2); }).catch(() => {}).then(() => { busy = false; });
  }
  // The tap on the title. Who has not made the first choices yet (new players, and once those who already play) goes straight into them; Back from the first one is the menu, and Amunì asks again.
  // Test links (?help=0) skip them unless they ask with ?ob=1.
  const firstChoices = () => !onboardDone() && !(params.get('help') === '0' && params.get('ob') !== '1');
  function leaveTitle() {
    if (busy) return;
    go('menu');
    if (!firstChoices()) return;
    garageUI.onboardNext({ multiplayer: document.documentElement.classList.contains('pd-mp'), done: () => leaveOnboard() });
    enterGarage();
  }
  function leaveOnboard() {   // from the last choice to the start map; Back from there goes to the menu, not into the choices again
    if (busy) return; busy = true;
    transition(async () => { go('start', {}); stack = ['menu']; await startMap.whenReady(4000); await garageFrames(2); }).catch(() => {}).then(() => { busy = false; });
  }
  function leaveGarage() {
    if (busy) return;
    if (game.state === 'pause' && !stack.length) return closePause();
    if (exitToMenu(async () => { go(stack.pop(), { back: true }); await garageFrames(2); })) return;
    busy = true;
    transition(async () => { if (stack.length) go(stack.pop(), { back: true }); await garageFrames(2); }).catch(() => {}).then(() => { busy = false; });
  }

  // ---- title flyover ----
  const FLY = [
    // [camera x, height above ground, z], [look x, height above ground, z]   (metres, x east, z south, Quattro Canti at 0,0)
    [[40, 92, 330], [-250, 40, -330]],       // south of Quattro Canti, up Via Maqueda
    [[-70, 98, -90], [-345, 38, -470]],      // over the crossing, Teatro Massimo ahead
    [[-215, 104, -330], [-347, 36, -462]],   // closing in on the dome
    [[-420, 104, -500], [-300, 30, -300]],   // past the Teatro, swinging round
    [[-300, 120, -760], [60, 20, -560]],     // north of the theatre, over the Politeama side
    [[40, 128, -800], [560, 10, -520]],      // sea side towards La Cala
    [[400, 118, -520], [-250, 90, -1700]],  // above La Cala, the view swings out to Monte Pellegrino
    [[600, 120, -240], [-760, 340, -5400]],  // Foro Italico, mountain behind the harbour
    [[700, 112, 90], [250, 24, -130]],       // south along the coast
    [[520, 100, 420], [80, 30, 20]],         // Kalsa
    [[250, 96, 430], [-20, 34, 40]],         // back through Via Roma
  ];
  const SPEED = 19; // m/s along the path
  const seg = FLY.map((k, i) => { const n = FLY[(i + 1) % FLY.length][0]; return Math.hypot(n[0] - k[0][0], n[2] - k[0][2]) / SPEED; });
  const LOOP = seg.reduce((a, b) => a + b, 0);
  const cr = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
  const tOff = Number(params.get('tt')) || 0;
  function flyAt(sec) {
    let u = ((sec + tOff) % LOOP + LOOP) % LOOP, i = 0;
    while (u > seg[i]) { u -= seg[i]; i = (i + 1) % FLY.length; }
    const f = u / seg[i], n = FLY.length, at = j => FLY[(i + j + n) % n];
    const out = [];
    for (const w of [0, 1]) for (let c = 0; c < 3; c++) out.push(cr(at(-1)[w][c], at(0)[w][c], at(1)[w][c], at(2)[w][c], f));
    return out;
  }
  game.titleCam = (cam, sec) => {
    if (cam.fov !== 52) { cam.fov = 52; cam.updateProjectionMatrix(); }
    const [px, ph, pz, lx, lh, lz] = flyAt(sec);
    cam.position.set(px, groundY(px, pz) + ph + Math.sin(sec * 0.31) * 1.6, pz);
    cam.lookAt(lx, groundY(lx, lz) + lh, lz);
  };
  const flyCam = game.titleCam;

  // ---- actions ----
  function leaveTitleCam() { if (camera.fov !== baseFov) { camera.fov = baseFov; camera.updateProjectionMatrix(); } }
  function gesture() { window.dispatchEvent(new Event('pd-gesture')); vehicle?.unlockAudio?.(); }
  // Wait until everything the camera can see is built (world.visiblePending() is 0 for two frames, so a frame is drawn after the last
  // build) or maxMs. The rest of the ring keeps building behind the reveal. The first two frames are skipped: they still carry the
  // numbers of the camera's old position.
  function settle(maxMs = 7000) {
    return new Promise(res => {
      if (!world || !world.visiblePending) return res();
      const t0 = now(); let calm = 0, n = 0;
      const poll = () => {
        calm = ++n > 2 && world.visiblePending() === 0 ? calm + 1 : 0;
        if (calm >= 2 || now() - t0 > maxMs) res(); else requestAnimationFrame(poll);
      };
      requestAnimationFrame(poll);
    });
  }
  // The streamer gets most of every frame while the transition covers the screen (world.hurry): the hitches are not seen.
  const hurried = async work => { if (world) world.hurry = true; try { return await work(); } finally { if (world) world.hurry = false; } };
  // Menu or picker to the game, or a new start point from the side menu: cover, place the lapa, wait for the world, reveal.
  // how (the Missioni list): { id: the mission to stand at (its caller is made ready), hour: jump the clock there first }; (a mission's pin on the big map): { ask: the mission }: stand at it, nothing starts until the answer
  function startAt(x, z, how = {}) {
    if (busy) return; busy = true; gesture(); answerArrival(false); window.game?.sfida?.close?.();   // a Sciarra does not follow the player to another place
    const fromTitle = game.state === 'title';
    dispatchEvent(new Event('pd-drunk-reset'));
    transition(() => hurried(async () => {
      if (!fromTitle) missions?.stop?.();
      game.prepareTravel?.();
      const at = how.id ? missions?.ready?.(how.id) : how.ask ? missions?.stand?.(how.ask.id) : (missions?.arrive?.(), null);   // the mission's own spot beside its caller
      await placeAt(x, z, how.place); // main.js: places the lapa and resolves once the start tile is at full detail
      if (at) vehicle.placeAt(...at);   // the nearest road vertex can be 30 m off on a long street: stand at the caller, facing along the road
      game.finishTravel?.();
      leaveTitleCam(); game.titleCam = null;
      if (fromTitle) game.start(); else game.resume();
      if (how.hour != null && !clockLocked()) { if (fromTitle) await garageFrames(2); dispatchEvent(new CustomEvent('pd-time-hour', { detail: how.hour })); }   // from the title the clock first goes to the start time (src/environment/daynight.js), so the skip comes after it
      stack = []; go(null);
      if (how.ask) showArrival(how.ask);
      await settle();
    })).catch(() => {}).then(() => { busy = false; });
  }
  game.goTo = (x, z) => startAt(x, z);   // the Online list's Raggiungi (src/online/online.js): the same cover, placing and streaming as the start map
  // The bag shortcut uses the actual tab. Back returns straight to play
  // when opened from the street, including while standing by a vendor.
  game.openSacchiatta = () => {
    if (game.state !== 'play' || busy || game.inSfida?.()) return;
    for (const k in screens) delete lastFocus[k];
    game.pause();
    go('sacchiatta', {directBag:true});
  };
  function openPause() {
    if (game.state !== 'play' || busy) return;
    for (const k in screens) delete lastFocus[k];
    game.pause(); showTab(lastHub); sfx('open');
  }
  function closePause() {
    if (game.state !== 'pause') return;
    stack = []; go(null); game.resume(); gesture(); sfx('close');
  }
  // The minimap opens the big map: that is how a player changes place. It is the pause on its Mappa tab (the one map, the owner, 5 Dec 2026); Back goes straight back to the street,
  // and the next pause still opens where the player left it
  function openMap() {
    if (game.state !== 'play' || busy) return;
    const was = lastHub;
    for (const k in screens) delete lastFocus[k];
    game.pause(); showTab('map'); lastHub = was; sfx('open');
  }
  const miniEl = document.getElementById('mini');
  // A tap opens the map from pointerup as well as click: while another finger holds a steering pad the browser sends the second finger's tap no click at all (pointerdown,
  // touchstart, pointerup and touchend arrive, the click does not), so while driving with a thumb on the pad it took several taps. openMap ignores a second call.
  // Now on the press (src/ui/press.js onPress), which also drops the lift's click so nothing follows onto the big map that is then under the finger.
  function wireMapOpener(el) {
    onPress(el, () => { if (game.state === 'play' && !busy) openMap(); });
    el.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });   // the page lockdown (src/ui/mobile.js) leaves this tap alone
    el.addEventListener('touchend', e => e.stopPropagation());
  }
  wireMapOpener(miniEl);
  // The sea's game-over "Menu" button asks the shell to go back to the menu instead of reloading.
  addEventListener('pd-quit-to-title', e => { e.preventDefault(); busy = false; quit(); });
  function quit() {
    if (busy) return; busy = true; answerArrival(false); window.game?.sfida?.close?.();   // nor to the menu (it stayed open, and the next start landed in the ring unable to drive)
    dispatchEvent(new Event('pd-drunk-reset'));
    transition(() => hurried(async () => {
      missions?.stop?.();
      game.state = 'title'; stack = []; go('menu');
      await placeAt(...proj(SPOTS[0][1], SPOTS[0][2]));
      await settle(2500); // the flyover keeps moving the view, so do not wait long for it to be complete
    })).catch(() => {}).then(() => { busy = false; });
  }
  let playing = false, fromCard = null;   // the card of the main menu the open screen came from
  // back from a screen a card opened: that card's own way out (src/ui/menu-anim.js)
  const CARD_SEL = { garage: '.gar', welDriver: '.aut', missions: '.mis', options: '[data-do=options]', credits: '[data-do=credits]' };
  const exitToMenu = run => {
    const name = fromCard;
    if (!name || game.state !== 'title' || stack[stack.length - 1] !== 'menu') return false;
    if (!menuExit(ui, name, run, () => screens.menu.querySelector(CARD_SEL[name]), screens[cur], renderer.domElement, hub.classList.contains('on') ? hub : null)) return false;
    fromCard = null; return true;
  };
  function act(name, el) {
    // a card of the main menu plays its moment first (src/ui/menu-anim.js), then does what it does
    if (cur === 'menu' && el?.closest?.('.pd-s-menu') && !playing) fromCard = CARD_SEL[name] ? name : null;
    if (cur === 'menu' && el?.closest?.('.pd-s-menu') && !playing && menuAnim(ui, name, el, () => { playing = true; try { return act(name, el); } finally { playing = false; } }, n => screens[n])) return;
    switch (name) {
      case 'optTab': return setOptTab(el.dataset.tab);
      case 'drive': {
        if (game.state !== 'title') return go('start', { push: true });
        // the first time (and once for those who already play): the five choices. After that, straight to the map. Test links (?help=0) keep the old welcome screen unless they ask with ?ob=1
        if (params.get('help') === '0' && params.get('ob') !== '1') return enterWelcome();
        if (onboardDone()) return leaveWelcome();
        garageUI.onboardNext({ multiplayer: document.documentElement.classList.contains('pd-mp'), done: () => leaveOnboard() });
        return enterGarage();
      }
      case 'welGo': {   // Online is the default here (the owner, 22 Nov 2026): Parti with it still on puts the player online, and online needs a name
        welSaveName();
        if (welPick === null && !net?.isOnline?.()) {
          if (!readName()) { const note = W.querySelector('.pd-welnote'); note.textContent = S.welNeedName[lang === 'it' ? 0 : 1]; note.classList.add('warn'); welName.focus(); return; }
          dispatchEvent(new CustomEvent('pd-net-mode', { detail: true })); syncNet();
        }
        return leaveWelcome();
      }
      case 'welDriver': garageUI.driverNext?.(); return enterGarage();
      case 'viewMap': case 'viewList': { const v = name === 'viewMap' ? 'map' : 'list'; return v === startView ? undefined : setView(v); }
      case 'mapgo': return startMap.startSelected();
      case 'mapdrive': startMap.driveSelected(); return;   // Pòrtami ddà: the way is set (src/guide/map-pin.js), back to the street (onDrive)
      case 'mapunpin': return startMap.unpinSelected();
      case 'options': return go('options', { push: true });
      case 'obAgain': {
        if (game.state !== 'title') return;
        garageUI.onboardNext({ multiplayer: document.documentElement.classList.contains('pd-mp'), done: () => leaveOnboard() });
        return enterGarage();
      }
      case 'credits': return go('credits', { push: true });
      case 'support': return go('support', { push: true });
      case 'garage': return enterGarage();
      case 'collections': return go('collections', { push: true });
      case 'missions': return go('missions', { push: true });
      case 'back': if (cur === 'missions' && (closeAsk() || closeCat())) return; return goBack();
      case 'resume': return closePause();
      case 'quit': return quit();
      case 'radioNext': getRadio?.()?.next(); return;
      case 'radioStation': { const r = getRadio?.(); if (!r) return; r.unlock(); r.setStation(); return; }   // the next station; a radio not started yet starts on it
      case 'radioPower': { const r = getRadio?.(); if (!r) return; const first = idleAtDown; idleAtDown = false; if (first || r.view.mode === 'idle') r.unlock(); else r.toggle(); return; }   // the very first tap only starts the radio, it does not also switch it off
      case 'qCam': vehicle.cycleCamera?.(); return;
      case 'hudBag':
        hudOpen(false);
        if (game.state === 'play' && !busy && !game.inSfida?.()) game.spisaUI.action('spisa');
        return;
      case 'hudMenu': hudOpen(false); if (game.state === 'play' && !busy) { openPause(); showTab('options'); } return;
      case 'qReset': return game.backOnRoad ? game.backOnRoad() : vehicle.placeAt(vehicle.car.x, vehicle.car.z);
      case 'qFull': return fullscreen();
    }
  }

  // ---- garage: vehicle, paint and tamarro parts (src/garage/garage-ui.js) in their own scene (src/garage/garage-scene.js) ----
  const garageScene = createGarageScene({ renderer, vehicle, game });
  const garageUI = setupGarageUI({ screen: screens.garage, button: ui.querySelector('[data-garage]'), scene: garageScene, getLang: () => lang, onExit: () => goBack(),
    radio: {
      list: () => STATIONS.map(x => ({ id: x.id, name: x.name, genre: x.sub[lang === 'it' ? 0 : 1].split(' · ')[0] })),
      rights: () => S.stationRights[lang === 'it' ? 0 : 1],
      play: id => { setOpt('radioStation', id); getRadio?.()?.unlock(); },
      on: () => { const r = getRadio?.(); return r ? (r.enabled ? r.station : null) : (st.radio === 'off' ? null : (STATIONS.find(x => x.id === st.radioStation) || STATIONS[0])?.id || null); },   // the station the game is already playing (none when the radio is off)
    } });
  { const wc = screens.welcome.querySelector('.pd-wel'), own = garageScene.panel; garageScene.setPanel(() => (cur === 'welcome' ? (wc?.offsetWidth || 0) * vp.z : own?.())); }   // the turntable frames the ride left of whichever panel is up

  // ---- the radio on screen: the bar, the top of the menu panel (both fed by the radio's view, src/audio/radio.js), the busy warning, the fullscreen button ----
  const barS = bar.querySelector('.pd-bt0'), barT = bar.querySelector('.pd-bt1'), barA = bar.querySelector('.pd-bt2'), barTitle = bar.querySelector('.pd-btitle');   // three lines: the station (or the pub that has the line), the song, the artist
  // a tap on the track name opens it to the right, so a long title shows whole. Another tap, or a few seconds, closes it.
  let barOpenT = 0;
  const openBar = on => { clearTimeout(barOpenT); bar.classList.toggle('open', on); barTitle.setAttribute('aria-expanded', String(on)); if (on) barOpenT = setTimeout(() => openBar(false), 5000); };
  barTitle.addEventListener('click', () => openBar(!bar.classList.contains('open')));
  let hudT = 0;
  const hudRing = bar.querySelector('.pd-bring');
  const hudArm = (ms = 7000) => { clearTimeout(hudT); hudT = setTimeout(() => hudOpen(false), ms); };
  // A tap outside the card does not shut it at once (the owner, 8 Dec 2026): it starts a HUD_OUT_MS countdown and the card goes when that runs out, so a thumb that lands on the game while
  // the player is still reading Opzioni does not take it away. hudOut says that countdown is the one running; the first outside tap starts it and the later ones leave it alone (they do not
  // push the end further away), a press on the card itself puts the card back on its ordinary few seconds without a tap (hudArm). Whatever else opens (the menu's pause, the Online list, a
  // question's card, a call that rings) closes it at once to make room: those all go through hudOpen(false) below.
  const HUD_OUT_MS = 10000;
  let hudOut = false;
  function hudOpen(on, ms) {
    on = !!on && game.state === 'play'; clearTimeout(hudT); hudOut = false;
    const was = bar.classList.contains('hud-open'); bar.classList.toggle('hud-open', on); menuBtn.setAttribute('aria-expanded', String(on));
    if (on) { hudArm(ms); if (!was) { dispatchEvent(new Event('pd-hud-card'));   // the Online card folds (src/online/panel.js): one card at a time
      hudRing.classList.remove('go'); void hudRing.offsetWidth; hudRing.classList.add('go'); } }
  }
  bar.addEventListener('click', () => { if (bar.classList.contains('hud-open')) { hudOut = false; hudArm(); } });   // a tap on the card keeps it open
  addEventListener('pointerdown', e => {
    if (!bar.classList.contains('hud-open')) return;
    if (bar.contains(e.target)) { if (hudOut) { hudOut = false; hudArm(); } return; }   // a press on the card cancels the countdown
    if (!hudOut) { hudOut = true; hudArm(HUD_OUT_MS); }   // outside: the countdown starts (and the game gets the tap, as before: the capture phase never stops it)
  }, true);
  for (const ev of ['pd-ask-card', 'pd-ask-ring']) addEventListener(ev, () => { if (bar.classList.contains('hud-open') && (ev === 'pd-ask-card' || hudOut)) hudOpen(false); });   // a question's card opened (src/ui/hud-ask.js), or one rings while the countdown runs: room is made at once
  const quitSub = screens.options.querySelector('.pd-quitsub');
  screens.options.querySelector('.pd-qfull').hidden = !canFull;
  let lastStation = '', lastSong = '', lastSongStation = '';
  // a line of the bar that changes (a new song, a new station) slides in from the right, the three lines one after the other
  const slideTo = (el, text, delay) => {
    if (el.textContent === text) return;
    el.textContent = text;
    if (!text || !el.dataset.shown) { if (text) el.dataset.shown = '1'; return; }   // the first text a line gets just appears
    el.classList.remove('pd-slide'); void el.offsetWidth; el.style.animationDelay = delay + 'ms'; el.classList.add('pd-slide');
  };
  function syncRadio(view) {   // view: the one in the 'pd-radio' event (the radio announces itself before getRadio() can return it)
    const v = view && view.title !== undefined && !(view instanceof Event) ? view : getRadio?.()?.view, i = lang === 'it' ? 0 : 1;
    const mode = v ? v.mode : st.radio === 'off' ? 'off' : 'idle', playing = mode === 'on';
    const title = v ? v.title : '', label = v ? v.label : '', sub = v ? v.sub : '';
    for (const b of ui.querySelectorAll('.pd-bpow')) {
      b.innerHTML = playing ? ICON_PAUSE : ICON_PLAY; b.setAttribute('aria-pressed', String(playing));
      b.setAttribute('aria-label', S.radioPower[i]); b.title = S.radioPower[i];
    }
    for (const b of ui.querySelectorAll('.pd-bnext')) { b.setAttribute('aria-label', S.radioNext[i]); b.title = S.radioNext[i]; }
    for (const b of ui.querySelectorAll('.pd-bstation')) { b.setAttribute('aria-label', S.radioStation[i]); b.title = S.radioStation[i]; }
    const link = v && v.mode !== 'off' ? v.link || '' : '';   // a station of someone's own channel: the button for the song's video, or the channel
    for (const b of ui.querySelectorAll('.pd-byt')) { b.hidden = !link; if (link) { b.href = link; const t = link.includes('/shorts/') ? S.radioVideo[i] : S.radioChannel[i]; b.setAttribute('aria-label', t); b.title = t; } }
    bar.dataset.yt = link ? '1' : '';
    bar.classList.toggle('venue-next', !!v?.venueNext);
    if (v && v.station && lastStation && v.station !== lastStation && cur == null) { openBar(true); hudOpen(true, 5000); }   // a new station: the bar opens on it for a few seconds, its name under the title
    if (v && v.station) lastStation = v.station;
    {   // a new song (the owner, 9 Dec 2026): the menu's card opens on it for 2.5 seconds, then closes by itself. Not for the first song of the game, not while the player has the card open (it stays as they left it), nor with a menu, a call, a question or the Online list up
      const song = playing && v.title ? v.title + '|' + (v.station || '') : '';
      const fresh = !!song && !!lastSong && song !== lastSong && v.station === lastSongStation;   // (a station change opens the card above, for longer)
      if (song) { lastSong = song; lastSongStation = v.station; }
      if (fresh && cur == null && game.state === 'play' && !document.querySelector('#pd-ui .pd-bar.hud-open, .mpx.list, #pd-call.on.open, .pd-askcard.on.open')) hudOpen(true, 2500);
    }
    slideTo(barS, label, 0); slideTo(barT, title, 70); slideTo(barA, v ? v.artist || '' : '', 140); bar.classList.toggle('loading', !!(v && v.loading)); bar.dataset.theme = v ? v.theme : ''; bar.dataset.mode = mode; bar.title = [label, title, sub].filter(Boolean).join(' · ');
    {   // the station switch in Options: the line under it is about the chosen station, in the language shown, with IN ONDA while it is the one playing
      const stn = STATIONS.find(x => x.id === st.radioStation) || STATIONS[0];   // the chosen one, by the setting (the radio may still be on its way to it)
      const d = screens.options.querySelector('.pd-stdesc'), air = screens.options.querySelector('.pd-stair');
      if (d) d.textContent = `${stn.name} · ${stn.sub[i]} · ${stn.tracks.length} ${i ? 'tracks' : 'brani'}`;
      if (air) air.hidden = !(v && v.station === stn.id && playing);
    }
  }
  addEventListener('pd-radio', e => { syncRadio(e.detail); kickBars(); });

  // ---- the music bars in the slim bar: a few bars that follow the radio's spectrum (src/audio/radio.js spectrum()). Cheap on purpose: a 36 x 20 canvas drawn about 30 times a second, and only while the bar
  // is on screen, the page is visible and something plays or the bars are still falling; the loop stops by itself and starts again with the radio's next change or when the bar comes back ----
  const barCv = bar.querySelector('.pd-bbars'), bg = barCv.getContext('2d'), NB = 7, BW = 3, BGAP = 2.5, CW = NB * BW + (NB - 1) * BGAP, CH = 20, lvl = new Float32Array(NB);
  let barRaf = 0, barLast = 0, gradP = null, gradM = null, barDpr = 0;
  function sizeBars() {
    barDpr = Math.min(2, window.devicePixelRatio || 1);
    barCv.width = Math.round(CW * barDpr); barCv.height = Math.round(CH * barDpr); barCv.style.width = CW + 'px'; barCv.style.height = CH + 'px';
    bg.setTransform(barDpr, 0, 0, barDpr, 0, 0);
    gradP = bg.createLinearGradient(0, 0, 0, CH); gradP.addColorStop(0, '#ffd1e6'); gradP.addColorStop(.45, '#f06fae'); gradP.addColorStop(1, '#8a3a62');
    gradM = bg.createLinearGradient(0, 0, 0, CH); gradM.addColorStop(0, '#ffb199'); gradM.addColorStop(.35, '#ff2a1a'); gradM.addColorStop(1, '#2b0204');
  }
  sizeBars();
  // Reading offsetParent on every game frame forces the browser to
  // resolve pending HUD layout. Observe the canvas itself so the radio
  // also sleeps when the expanded title or video button covers the bars.
  const observeBars = typeof IntersectionObserver === 'function';
  let barsVisible = !observeBars;
  if (observeBars) {
    const observer = new IntersectionObserver(entries => {
      barsVisible = entries[entries.length - 1].isIntersecting;
      if (barsVisible) kickBars();
    });
    observer.observe(barCv);
  }
  function drawBars(t) {
    barRaf = 0;
    const r = getRadio?.();
    if (!r || document.hidden || !barsVisible || (!observeBars && !barCv.offsetParent)) return;   // hidden bar or hidden page: no loop
    if (t - barLast < 30) { barRaf = requestAnimationFrame(drawBars); return; }
    barLast = t;
    const live = r.spectrum(lvl);
    bg.clearRect(0, 0, CW, CH); bg.fillStyle = bar.dataset.theme === 'metal' ? gradM : gradP;
    for (let i = 0; i < NB; i++) { if (!live && lvl[i] < 0.04) continue; const h = Math.max(2, Math.round(lvl[i] * CH)); bg.fillRect(i * (BW + BGAP), CH - h, BW, h); }   // nothing playing: nothing drawn once they have fallen
    if (live) barRaf = requestAnimationFrame(drawBars); else bg.clearRect(0, 0, CW, CH);   // settled: the loop ends with an empty canvas
  }
  function kickBars() { if (!barRaf && !document.hidden) barRaf = requestAnimationFrame(drawBars); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kickBars(); });
  addEventListener('resize', () => { if ((window.devicePixelRatio || 1) !== barDpr) { sizeBars(); kickBars(); } });

  // ---- the player's name (Options): the same store as the Garage, and the button that opens the name card of src/online/online.js ----
  const nameIn = screens.options.querySelector('.pd-namein');
  const syncName = () => { if (document.activeElement !== nameIn) nameIn.value = readName(); };
  function saveName() { const n = cleanName(nameIn.value); if (n && n !== readName()) writeName(n); nameIn.value = readName(); }
  nameIn.addEventListener('change', saveName);
  nameIn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (e.key === 'Enter') saveName(); else nameIn.value = readName(); nameIn.blur(); } });   // the keys of a text field stay in the field (the shell's own handler skips inputs)
  addEventListener('pd-name', syncName);
  // online or offline: online needs a name, so with none the box takes the focus and the toggle stays where it is
  const netBtns = [...screens.options.querySelectorAll('[data-net]')];
  const syncNet = () => { const on = !!net?.isOnline?.(); for (const b of netBtns) b.setAttribute('aria-pressed', String((b.dataset.net === 'on') === on)); };
  for (const b of netBtns) b.addEventListener('click', () => {
    if (b.dataset.net === 'on') { saveName(); if (!readName()) { nameIn.focus(); return; } }
    dispatchEvent(new CustomEvent('pd-net-mode', { detail: b.dataset.net === 'on' }));
    syncNet();
  });
  addEventListener('pd-net-changed', syncNet); syncNet();

  // ---- the cloud save (Options, More): the code, restoring from a code, and deleting the server's copy (src/services/cloud-save.js) ----
  if (cloud) {
    const box = screens.options.querySelector('[data-cloud]'), code = box.querySelector('.pd-cloudcode'), inp = box.querySelector('.pd-cloudin'), msg = box.querySelector('.pd-cloudmsg');
    const rm = box.querySelector('[data-cl="remove"]'), say = k => { msg.textContent = (S[k] || [k, k])[lang === 'it' ? 0 : 1]; };
    const sync = () => { const s = cloud.status(), off = s.state === 'off'; code.value = off ? '' : cloud.code(); rm.firstElementChild.dataset.k = off ? 'cloudOn' : 'cloudDelete'; if (!rm.classList.contains('ask')) rm.firstElementChild.textContent = S[off ? 'cloudOn' : 'cloudDelete'][lang === 'it' ? 0 : 1];
      if (!msg.dataset.keep) { const k = 'cloud' + s.state[0].toUpperCase() + s.state.slice(1); msg.textContent = (S[k] || S.cloudNew)[lang === 'it' ? 0 : 1] + (s.t && s.state === 'saved' ? ' · ' + new Date(s.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''); } };
    const flash = k => { msg.dataset.keep = '1'; say(k); setTimeout(() => { delete msg.dataset.keep; sync(); }, 4000); };
    // the two buttons that lose something ask first: the first press turns the button into "Sicuru?" and says what goes, the second within 6 seconds does it
    let askT = 0;
    const unsure = () => { clearTimeout(askT); for (const x of box.querySelectorAll('.ask')) { x.classList.remove('ask'); const w = x.firstElementChild; w.textContent = S[w.dataset.k][lang === 'it' ? 0 : 1]; } };
    function sure(b, why) {
      if (b.classList.contains('ask')) { unsure(); return true; }
      unsure(); b.classList.add('ask'); b.firstElementChild.textContent = S.sure[lang === 'it' ? 0 : 1];
      msg.dataset.keep = '1'; say(why); askT = setTimeout(() => { unsure(); delete msg.dataset.keep; sync(); }, 6000);
      return false;
    }
    box.addEventListener('click', async e => {
      const b = e.target.closest('[data-cl]'); if (!b) return;
      if (!b.classList.contains('ask')) unsure();
      if (b.dataset.cl === 'copy') { try { await navigator.clipboard.writeText(code.value); flash('cloudCopied'); } catch (err) { code.select(); } }
      else if (b.dataset.cl === 'restore') {
        const r = await cloud.restore(inp.value);
        if (r.ok) return;
        if (r.why === 'ask') { if (!sure(b, 'cloudAsk')) return; r.apply(); return; }
        flash(r.why === 'bad' ? 'cloudBad' : r.why === 'none' ? 'cloudNone' : 'cloudNet');
      } else if (b.dataset.cl === 'remove') {
        if (cloud.status().state === 'off') { cloud.enable(); sync(); return; }
        if (!sure(b, 'cloudDelAsk')) return;
        flash((await cloud.remove()) ? 'cloudGone' : 'cloudNet'); sync();
      }
    });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); box.querySelector('[data-cl="restore"]').click(); } else e.stopPropagation(); });   // a text field keeps its keys
    setInterval(() => { if (box.offsetParent) sync(); }, 1500); sync();
  }

  // ---- the welcome screen: the same name store and online switch as Options, the wallet, the ride, and the next things money buys ----
  const W = screens.welcome, welName = W.querySelector('.pd-welname'), welNet = [...W.querySelectorAll('[data-wnet]')];
  const welEur = eur;   // as the Garage writes it (src/core/money.js)
  function welSaveName() { const n = cleanName(welName.value); if (n && n !== readName()) writeName(n); welName.value = readName(); W.querySelector('.pd-weldrv').textContent = readName() || S.welEdit[lang === 'it' ? 0 : 1]; }
  welName.addEventListener('change', welSaveName);
  welName.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (e.key === 'Enter') welSaveName(); else welName.value = readName(); welName.blur(); } });
  let welPick = null;   // what the player pressed on this screen in this visit; null: nothing yet, and Online shows as chosen
  function syncWelNet() {
    const on = welPick === null || !!net?.isOnline?.(), i = lang === 'it' ? 0 : 1;
    for (const b of welNet) b.setAttribute('aria-pressed', String((b.dataset.wnet === 'on') === on));
    const note = W.querySelector('.pd-welnote'); note.textContent = S[on ? 'welNetOn' : 'welNetOff'][i]; note.classList.remove('warn');
  }
  for (const b of W.querySelectorAll('.pd-welst3 button')) b.addEventListener('click', () => { setOpt('radioStation', b.dataset.st); renderWelcome(); });   // the same setting as Options
  for (const b of welNet) b.addEventListener('click', () => {
    if (b.dataset.wnet === 'on') { welSaveName(); if (!readName()) { const note = W.querySelector('.pd-welnote'); note.textContent = S.welNeedName[lang === 'it' ? 0 : 1]; note.classList.add('warn'); welName.focus(); return; } }
    welPick = b.dataset.wnet === 'on';
    dispatchEvent(new CustomEvent('pd-net-mode', { detail: welPick }));
    syncWelNet(); syncNet();
  });
  addEventListener('pd-net-changed', syncWelNet);
  // The welcome panel always shows all of itself: when its rows are taller than the room it has, the whole panel is zoomed down until they fit (text, switches and Parti together),
  // never scrolled under Parti. Measured after every render and on every resize (the phone turning, the browser bars sliding).
  const welCard = W.querySelector('.pd-wel');
  function fitWelcome() {
    if (cur !== 'welcome') return;
    welCard.style.zoom = '';
    const need = welCard.scrollHeight, have = welCard.clientHeight;
    if (need > have + 1) welCard.style.zoom = Math.max(0.5, have / need).toFixed(3);
  }
  addEventListener('pd-viewport', () => setTimeout(fitWelcome, 30));
  function renderWelcome() {
    const i = lang === 'it' ? 0 : 1, v = VEHICLES.find(x => x.id === garage.type) || VEHICLES[0];
    if (document.activeElement !== welName) welName.value = readName();
    W.querySelector('.pd-welcash b').textContent = welEur(garage.cash);
    W.querySelector('.pd-welveh').textContent = i ? v.name_en : v.name_it;
    W.querySelector('.pd-weldrv').textContent = readName() || S.welEdit[i];   // the driver's name, as the card above shows the vehicle
    const stn = STATIONS.find(x => x.id === st.radioStation) || STATIONS[0];   // the radio switch, and what the station is
    for (const b of W.querySelectorAll('.pd-welst3 button')) b.setAttribute('aria-pressed', String(b.dataset.st === stn.id));
    W.querySelector('.pd-welradnote').textContent = `${stn.name} · ${stn.sub[i]} · ${stn.tracks.length} ${i ? 'tracks' : 'brani'}`;
    syncWelNet();
  }

  // ---- controls: what the buttons do on this device. The list is made again each time the screen opens (a phone gets its pads, a computer its keys and the gamepad) ----
  const ctlGrid = screens.options.querySelector('.pd-ctlgrid');
  function renderControls() {
    const i = lang === 'it' ? 0 : 1, touchUI = root.classList.contains('touch');
    const sect = k => `<div class="pd-ctlh">${esc(S[k][i])}</div>`;
    const row = (keys, k) => `<div class="pd-ctlr"><span class="pd-ctlk">${keys.filter(Boolean).map(x => `<kbd>${esc(x)}</kbd>`).join('')}</span><span class="pd-ctlt">${esc(S[k][i])}</span></div>`;
    const hold = key => (i ? 'Hold ' : 'Teni ') + key;
    const family = root.dataset.pad || 'xbox';
    const labels = {
      ps: { A:'✕', B:'○', X:'□', Y:'△', LB:'L1', RB:'R1', LT:'L2', RT:'R2', Start:'Options', Select:'Create' },
      switch: { A:'B', B:'A', X:'Y', Y:'X', LB:'L', RB:'R', LT:'ZL', RT:'ZR', Start:'+', Select:'−' }
    }[family] || {};
    const padName = family === 'ps' ? 'PlayStation' : family === 'switch' ? 'Nintendo' : 'Xbox';
    const caps = (s, pad) => s.split('|').filter(Boolean).map(key => {
      const value = key.replace(/^~/, '');
      const label = pad ? labels[value] || value : value;
      return '<kbd>' + esc(key.startsWith('~') ? hold(label) : label) + '</kbd>';
    }).join('');
    const group = (title, rows) => {
      const line = (action, kb, pad, header = false) => '<div class="pd-ctlpair' + (header ? ' head' : '') + '"><span>' + action + '</span><span>' + kb + '</span><span>' + pad + '</span></div>';
      return line(esc(title[i]), S.ctlKb[i], padName, true) + rows.map(([kb, pad, text]) =>
        line(esc((S[text] || text)[i].replace('{X}', labels.X || 'X')), caps(kb, false), caps(pad, true))).join('');
    };
    const foot = group(['A piari','On foot'], [
      ['F|H','LT','ctlPadPunch'],
      ['WASD|↑↓←→','LS',['Camina / nata','Walk / swim']],
      ['Shift','RT',['Curri / nata cchiù forti','Run / swim faster']],
      ['Space','A','ctlTouchJump'], ['Z|X','RS','ctlFootLook'],
      ['Q','RB','ctlPadEnter'], ['E','LB','ctlStealCar'], ['R','B','ctlPadCall'],
      ['J','X',['Ntô circulu trasi nta Sciarra. ' + (labels.LT || 'LT') + ' ppì cafuḍḍari', 'Inside the ring, join Sciarra. Use ' + (labels.LT || 'LT') + ' to slap']]
    ]);
    const fight = group(['Sciarra','Sciarra'], [
      ['1–4|Enter','A',['Usa na mossa','Play a move']],
      ['↑↓←→','D-pad|LS',['Scegli a carta','Select card']],
      ['I','Y',['Talìa chi fa','Move details']],
      ['Q|E','LB|RB',['Cancia avvirsariu','Switch target']],
      ['~R','~B',['Scappa','Flee']], ['Enter|Space','A',['Chiudi u risultatu','Dismiss result']]
    ]);
    const drive = group(['Ô vulanti','Driving'], [
      ['E','RB','ctlExitCar'], ['W|↑','RT','ctlPadGas'], ['S|↓|Space','LT','ctlPadRev'],
      ['A|D|←→','LS','ctlPadSteer'], ['Shift','A','ctlTouchNitro'], ['H','B','ctlHorn'],
      ['~F','~LB',['Acchiana cull’ali. Lassa ppì planari','Fly with wings. Release to glide']], ['R','L3',['Tuinna nta strata','Reset on the road']],
      ['V','~L3','ctlSwap'], ['L','RS ↑','ctlLights'], ['[|]','RS ← →','ctlBlink'],
      ['X','RS ↓','ctlHazard'], ['O','X','ctlDoors'], ['J','~X','ctlHood']
    ]);
    const other = group(['Strata e radio','Street and radio'], [
      ['C','Y','ctlCam'], ['1–9','','ctlJump'], ['B','D-pad ↓','ctlDrink'], ['I','~D-pad ↓','ctlSpisa'], ['Enter','D-pad ↓','ctlAccatta'],
      ['N','D-pad ←','ctlRadio'],
      ['M','D-pad →','ctlNext'], ['K','~D-pad →','ctlStation']
    ]) + group(['Online','Online'], [
      ['U','R3','ctlPadPlayers'], ['↑↓←→','D-pad|LS','ctlMove'], ['Enter','A','ctlOk'], ['Esc','B','ctlBack'],
      ['T','D-pad ↑','ctlTalk'], ['1–8','LS|A',['Scegli chi diri','Pick a phrase']],
      [',|.','LB|RB',['Cancia catigurìa','Change category']]
    ]) + group(['Quannu t’arriva na dumanna','While a prompt is open'], [
      [',','X','ctlAnswer'], ['.','D-pad ↓','ctlRefuse'], ['Y|N','A|B','ctlOffer']
    ]) + group(['Mappa','Map'], [
      ['G','Select','ctlSelect'], ['L','Y','ctlPadMap'], ['WASD|↑↓←→','LS','ctlPadPan'],
      ['−|+','LT|RT','ctlPadZoom'], ['Tab|Enter','RS|A',['Scegli un puastu','Choose a place']],
      ['P','R3',['Metti un signali ô centru','Drop pin at centre']], ['E','X',['Ammustra / ammuccia eventi','Toggle events']]
    ]) + group(['Menu','Menus'], [
      ['Esc|P','Start','ctlMenu'], ['?|F1','','ctlThis'], ['WASD|↑↓←→','D-pad|LS','ctlMove'],
      ['Enter|Space','A','ctlOk'], ['Esc','B','ctlBack'], ['','LT|RT','ctlPadTabs'], ['','LB|RB','ctlPadHub']
    ]);
    const tc = [st.touchControls === 'stick' ? [['Joystick'], 'ctlJoystick'] : [['‹', '›'], 'ctlSteer'], [['GAS'], 'ctlGas'], [['FRENO', i ? 'DESCEND' : 'SCINNI'], 'ctlRev'], [[i ? 'JUMP' : 'SAUTA'], 'ctlTouchJump'], [[i ? 'RUN' : 'CURRI'], 'ctlPadRun'], [['CAFUḌḌA'], 'ctlPadPunch'], [['NOS'], 'ctlTouchNitro'], [['CLACSON'], 'ctlTouchHorn'], [[i ? 'BRAKE' : 'FRENO'], 'ctlAirBrake'], [['ACCHIANA'], 'ctlFly'],
      [['☰'], 'ctlTapMenu'], [['◎'], 'ctlTapMap'], [['💬'], 'ctlTapTalk'], [['BERE'], 'ctlTapDrink'], [['Sacchiatta'],'ctlTouchBag'], [['Accatta'],'ctlTouchShop']];
    const hasPad = root.classList.contains('pd-gp-seen') || !!root.dataset.pad || !touchUI;   // a pad has been used on this page (a phone with a pad), or a computer
    const touch = touchUI ? sect('ctlTouch') + tc.map(r => row(...r)).join('') + row([''], 'ctlWalk') : '';
    const pad = root.dataset.padStatus;
    const familyName = { xbox:'Xbox', ps:'PlayStation', switch:'Nintendo' }[family];
    const message = pad === 'connected'
      ? (i ? 'Connected' : 'Attaccata') + ' · ' + (i ? 'Button layout ' : 'Tasti ') + familyName
      : pad === 'blocked'
        ? (i ? 'Gamepad access unavailable in this browser' : 'Stu browser un fa usari a manetta')
        : (i ? 'Waiting for input. Click the game and press a controller button.' : 'Aspittannu. Tocca u jocu e premi un tastu râ manetta.');
    const status = hasPad ? `<div class="pd-ctlr" role="status"><span class="pd-ctlk"><kbd>${i ? 'Controller' : 'Manetta'}</kbd></span><span class="pd-ctlt">${esc(message)}</span></div>` : '';
    ctlGrid.innerHTML = status + touch + (hasPad ? foot + fight + drive + other : '');
  }
  addEventListener('pd-padfamily', () => { if (cur === 'options') renderControls(); });
  addEventListener('pd-controls', () => { if (game.state === 'play' && !busy) { openPause(); showControls(); } });   // the ? key (src/main.js)
  function showControls() { showTab('options'); setOptTab('controls'); screens.options.querySelector('.pd-otab[data-tab=controls]').focus({ preventScroll:true }); }

  // ---- collections: SUCA / 800A tags, food events, races, fares ----
  const colRows = screens.collections.querySelector('.pd-colrows'), fakeProg = params.has('fakeprogress');
  const sucaProgress = () => suca?.progress?.() || (fakeProg ? { found: 14, total: 800 } : null);
  const missionProgress = () => missions?.progress?.() || (fakeProg ? { food: { done: 1, total: 4 }, races: { won: 2, total: 5 }, fares: 7 } : null);
  const FAKE_TAPES = Array.from({ length: 31 }, (_, n) => ({ id: 'fake' + n, title: 'Cassetta ' + (n + 1), place: 'Piazza di prova ' + (n + 1), quartiere: ['Kalsa', 'Capo', 'Zisa', 'Ballar\u00f2'][n % 4], link: 'https://www.youtube.com/shorts/fake' + n, found: n % 3 === 0 || n === 30 }));   // test stub: 31 like the real list, every third found
  const tapeProgress = () => fakeProg ? { found: FAKE_TAPES.filter(x => x.found).length, total: FAKE_TAPES.length } : tapes?.progress?.() || null;   // (with ?fakeprogress the stub wins: the real list may be all unfound)
  const tapeList = () => fakeProg ? FAKE_TAPES : tapes?.list?.() || [];
  let tapeView = null;   // the radio's last view: the tape that is on now is marked in the list (a tape plays with the label "Cassetta" / "Tape")
  function markTape() {
    const on = tapeView && tapeView.mode === 'on' && S.tapeLbl.includes(tapeView.label) ? tapeView.title : null;
    for (const r of colRows.querySelectorAll('.pd-tape')) r.classList.toggle('run', on != null && r.dataset.title === on);
  }
  addEventListener('pd-radio', e => { tapeView = e.detail; markTape(); });
  function renderCollections() {
    const i = lang === 'it' ? 0 : 1, sp = sucaProgress(), mp = missionProgress(), tp = tapeProgress();
    const bar = (label, done, total) => `<div class="pd-col"><div class="pd-colh"><span>${esc(label)}</span><b>${done == null ? '-' : total ? `${done} / ${total}` : done}</b></div>${total ? `<div class="pd-colbar"><i style="width:${Math.round(clamp(done / total, 0, 1) * 100)}%"></i></div>` : ''}</div>`;
    colRows.innerHTML = bar(S.colSuca[i], sp && sp.found, sp && sp.total)
      + bar(S.colFood[i], mp && mp.food && mp.food.done, mp && mp.food && mp.food.total)
      + bar(S.colRaces[i], mp && mp.races && mp.races.won, mp && mp.races && mp.races.total)
      + bar(S.colFares[i], mp && mp.fares, 0)
      + (tp ? `<div class="pd-colsec"><span>${esc(S.colTapes[i])}</span><b>${tp.found} / ${tp.total}</b></div><div class="pd-coltwo">${tapeList().map(x => x.found
        ? `<div class="pd-tape on" data-title="${esc(x.title)}"><button class="pd-tapeb" data-nav data-tape="${esc(x.id)}" type="button" aria-label="${esc(S.tapePlay[i] + ': ' + x.title)}">${ICON_PLAY}<span class="pd-tapem"><span class="pd-tapen">${esc(x.title)}</span><span class="pd-tapep">${esc(x.place)}</span></span></button><a class="pd-tapeyt" data-nav href="${esc(x.link)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(S.radioVideo[i])}" title="${esc(S.radioVideo[i])}">${ICON_YT}</a></div>`
        : `<div class="pd-tape"><span class="pd-tapem"><span class="pd-tapen">???</span><span class="pd-tapep">${esc(x.quartiere)}</span></span></div>`).join('')}</div>` : '')
      + (mp && mp.secrets && mp.secrets.length ? `<div class="pd-colsec"><span>${S.colSecrets[i]}</span><b>${mp.secrets.filter(x => x.on).length} / ${mp.secrets.length}</b></div><div class="pd-coltwo">`   // secrets: a locked card shows only "???" (src/progress/achievements.js)
        + mp.secrets.map(x => `<div class="pd-tape"><span class="pd-tapem"><span class="pd-tapen">${x.on ? '\u2605 ' + esc(x.title[i]) : '???'}</span>${x.on ? `<span class="pd-tapep">${esc(x.note[i])}</span>` : ''}</span></div>`).join('') + '</div>' : '');
    markTape();
  }

  // ---- start picker ("Da dove parti?"): the city map or a list grouped by quartiere. Both start through startAt(). ----
  const QX = QUARTIERI.map(([name, la, lo]) => { const [x, z] = proj(la, lo); return { name, x, z }; });
  const SP = SPOTS.map(sp => { // each start point belongs to the nearest quartiere, unless it names its group (a 4th item: Politeama and Via della Libertà are 800 m and more from the Il Capo and Matteotti centres they would fall into)
    const [x, z] = proj(sp[1], sp[2]); let q = null, bd = Infinity;
    for (const c of QX) { const d = (c.x - x) * (c.x - x) + (c.z - z) * (c.z - z); if (d < bd) { bd = d; q = c; } }
    return { name: sp[0], x, z, q: sp[3] && QX.some(c => c.name === sp[3]) ? sp[3] : q ? q.name : '' };
  });
  let startView = params.get('view') === 'list' ? 'list' : 'map', listDone = false;
  const startBox = screens.start.querySelector('.pd-startlist');
  const fakeEvents = params.has('fakeevents') && !missions?.events ? [ // test stub until the events work lands
    { id: 'f1', kind: 'fare', name: 'Turisti in Piazza Pretoria', x: 150, z: 20 }, { id: 'f2', kind: 'food', name: 'Benny e le pizzette', x: -480, z: -120 },
    { id: 'f3', kind: 'race', name: 'Corsa su Viale Regione Siciliana', x: 1800, z: 700, night: true }, { id: 'f4', kind: 'urgent', name: 'Aeroporto, di corsa!', x: -9000, z: 300 },
    { id: 'f5', kind: 'food', name: 'Arancine a Mondello', x: -2700, z: -10000 }, { id: 'f6', kind: 'fare', name: 'Turisti al Foro Italico', x: 700, z: -250, night: true }] : null;
  const startMap = createStartMap({
    getMobile, getArrotini, host: screens.start.querySelector('.pd-mp'), world, D, spots: SP, quarters: QX, getLang: () => lang,
    getCar: () => game.state === 'pause' && vehicle && vehicle.car ? vehicle.car : null,
    getPlayers: () => (net && net.mapPlayers ? net.mapPlayers() : []),   // (empty unless the player is online by their own yes)
    getTapes: () => tapes?.map?.() || [],
    getTagFound: id => !!suca?.has?.(id),   // the SUCA and 800A wall tags already collected (src/progress/suca.js)
    getMarkers: () => [...(mapMarkers || []).filter(m => m.icon !== 'arrotino'), ...(getArrotini?.() || []).filter(e => e.on).map(e => ({ icon: 'arrotino', x: e.x, z: e.z }))],   // every knife-grinder on his round, wherever he is   // the minimap's markers: the stalls, the shrine and the friends' stops are on the big map too   // other players (src/online/online.js)
    getEvents: () => fakeEvents || (missions?.events?.() || []).filter(e => !e.call),   // the jobs come as calls (src/jobs/mission-director.js): they have no pin
    pin: mapPin, onDrive: () => { if (game.state === 'pause') closePause(); },   // the player's own pin and Pòrtami ddà (src/guide/map-pin.js): only in a game
    onStart: (x, z, it) => it?.kind === 'event' && !it.ref.plain ? startAt(x, z, { ask: it.ref }) : it?.ref?.go ? startAt(it.ref.go[0], it.ref.go[1]) : startAt(x, z, {place:it?.kind==='spot' ? it.ref.name : undefined}),
  });
  game.routeToShop = shop => {
    mapPin.go(shop.x, shop.z, shop.name, true);
    closePause();
  };
  game.mapPlaces = startMap.nearby;
  if (params.has('mapdebug')) window.__pdMap = startMap;
  hub.querySelector('.pd-hubview').prepend(startMap.legend);
  function setView(v) {
    startView = v;
    screens.start.dataset.view = v;
    for (const b of hub.querySelectorAll('.pd-hubview [data-do]')) b.setAttribute('aria-pressed', String((b.dataset.do === 'viewMap') === (v === 'map')));
    hub.dataset.view = v;
    game.noRender = cur === 'start' && v === 'map';
    if (v === 'map') startMap.show(); else { startMap.hide(); renderList(); }
  }
  function openStart() {
    const note = screens.start.querySelector('.pd-startnote'); note.hidden = game.state === 'title' || !missions?.busy?.(); applyLangTo(note);   // leaving now drops the event under way: said in a line over the map
    setView(startView); if (startView === 'map') lastFocus.start = hub.querySelector('.pd-hubview [data-do=viewList]');
  }
  function renderList() {
    if (!listDone) {
      listDone = true;
      const by = new Map(QX.map(q => [q.name, []])); SP.forEach((s, i) => by.get(s.q)?.push([s, i]));
      const order = QX.map((q, i) => [q, i]).sort((a, b) => (a[0].x * a[0].x + a[0].z * a[0].z) - (b[0].x * b[0].x + b[0].z * b[0].z));
      startBox.innerHTML = order.map(([q, i]) => `<button class="pd-btn sm pd-qh" data-nav data-pt="q:${i}" type="button"><span class="pd-in">${esc(q.name)}</span>${CHEV}</button>`
        + by.get(q.name).map(([s, j]) => `<button class="pd-btn sm pd-poi" data-nav data-pt="s:${j}" type="button"><span class="pd-in">${esc(s.name)}</span></button>`).join('')).join('');
    }
    lastFocus.start = startBox.querySelector('[data-pt]');
  }
  function startFromList(pt) {
    const [k, i] = pt.split(':'), it = (k === 'q' ? QX : SP)[+i];
    if (it) startAt(it.x, it.z, {place:k==='s' ? it.name : undefined});
  }
  if (startView === 'list') screens.start.dataset.view = 'list'; else screens.start.dataset.view = 'map';

  // ---- options ----
  let applyTimer = 0;
  const scheduleApply = () => { clearTimeout(applyTimer); applyTimer = setTimeout(() => applySettings(), 220); };
  function clockLocked() { return !!net?.isOnline?.(); }
  function setOpt(key, value, immediate = true) {
    if ((key === 'timeNow' || key === 'timeSpeed' || key === 'timeStart') && clockLocked()) return;
    if (key === 'lang') { lang = value; setLang(value); applyLang(); garageUI.applyLang(); }   // setLang: <html lang> and the 'pd-lang' event, for everything outside this file
    else if (key === 'musicVolume' || key === 'radio' || key === 'radioStation') { st[key] = value; dispatchEvent(new Event('pd-music-setting')); if (key === 'radioStation') syncRadio(); } // src/audio/radio.js listens; the line under the station switch follows the choice at once
    else {
      st[key] = value;
      if (key === 'touchControls') renderControls();
      if (key === 'volume') vehicle?.setVolume?.(value);
      if (key === 'camera' && game.state !== 'title') vehicle.camState.mode = value;
      if (key === 'timeStart') dispatchEvent(new Event('pd-time-set')); // src/environment/daynight.js: jump the clock to the chosen start, even when it is the same choice again
      if (key === 'timeNow') dispatchEvent(new CustomEvent('pd-time-hour', { detail: value }));
      if (key === 'handling') vehicle?.setPhysics?.(value);
      if (key === 'fov') vehicle?.setFov?.(value);
      if (key === 'lowRes') dispatchEvent(new Event('pd-lowres'));
      if (key === 'mapPos') document.documentElement.classList.toggle('pd-map-low', value === 'bottom');
      if (key === 'balloons') dispatchEvent(new CustomEvent('pd-balloon', { detail: value }));
      if (key === 'balloonAlpha') dispatchEvent(new CustomEvent('pd-balloon-alpha', { detail: value }));
      if (key === 'menuVibration' || key === 'units' || key === 'fov' || key === 'mapPos' || key === 'balloons' || key === 'balloonAlpha' || key === 'timeStart' || key === 'timeSpeed' || key === 'timeNow' || key === 'handling') { /* main.js / src/environment/daynight.js read it every frame */ } else if (immediate) applySettings(); else scheduleApply();
    }
    save(); syncOptions();
  }
  // the Options tabs: one panel shown at a time, the last one chosen kept for the session
  const timePane = screens.options.querySelector('.pd-tabp[data-tab=time]');
  const clockCard = h('div', 'pd-world-clock');
  clockCard.innerHTML = `<div><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg><strong></strong><time></time></div>
    <p></p><button type="button" data-nav></button>`;
  timePane.prepend(clockCard);
  const clockLabel = clockCard.querySelector('time');
  const modeLink = clockCard.querySelector('button');
  modeLink.addEventListener('click', () => {
    setOptTab('more');
    const off = netBtns.find(b => b.dataset.net === 'off');
    off.focus({ preventScroll: true });
    off.scrollIntoView({ block: 'center' });
  });
  function updateClockLabel() {
    const m = Math.floor((game.time?.hour ?? 0) * 60) % 1440;
    const label = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    if (clockLabel.textContent !== label) clockLabel.textContent = label;
  }
  function syncClockPanel() {
    const locked = clockLocked(), it = lang === 'it';
    timePane.classList.toggle('clock-locked', locked);
    if (!locked) return;
    const mins = DAY_MS / 60000;
    clockCard.querySelector('strong').textContent = it ? 'Online · Uara ppì tutti' : 'Online · Shared time';
    clockCard.querySelector('p').textContent = it
      ? `Online un poi canciari l’uara nè a velocità rû tiempu. Na jurnata dura ${mins} minuti ppì tutti.`
      : `You can’t change the time or its speed online. A day lasts ${mins} minutes for everyone.`;
    modeLink.textContent = it ? 'Avutru → Online / Offline' : 'More → Online / Offline';
    updateClockLabel();
  }
  addEventListener('pd-net-changed', () => {
    if (game.time) st.timeNow = Math.round(game.time.hour * 2) / 2 % 24;
    syncOptions();
  });
  let optTab = 'audio';
  function setOptTab(t) {
    const at = k => OPT_TABS.findIndex(x => x[0] === k), dir = Math.sign(at(t) - at(optTab));
    optTab = t;
    if (t === 'time') syncClockPanel();
    for (const b of screens.options.querySelectorAll('.pd-otab')) b.setAttribute('aria-selected', String(b.dataset.tab === t));
    for (const p of screens.options.querySelectorAll('.pd-tabp')) p.classList.toggle('on', p.dataset.tab === t);
    if (dir) slideIn(screens.options.querySelectorAll('.pd-tabp.on'), 36 * dir);
    const g = screens.options.querySelector('.pd-grid'); if (g) { g.scrollTop = 0; g.dispatchEvent(new Event('scroll')); }
  }
  setOptTab(optTab);
  const optValue = o => o.key === 'lang' ? lang : st[o.key];
  function syncOptions() {
    syncClockPanel();
    for (const o of OPTS) {
      const row = screens.options.querySelector(`[data-opt="${o.key}"]`), v = optValue(o);
      if (o.type === 'seg') for (const b of ui.querySelectorAll(`[data-opt="${o.key}"] .pd-segb`)) b.setAttribute('aria-pressed', String(String(b.dataset.v) === String(v)));   // ui, not just the options screen: the language is in the menu too
      else {
        const r = ((o.pos ? o.pos(v) : v) - o.min) / (o.max - o.min) * 100;
        row.querySelector('.pd-fill').style.width = r + '%';
        const th = row.querySelector('.pd-thumb'); th.style.left = `calc(8px + (100% - 16px) * ${r / 100})`;
        row.querySelector('.pd-val').textContent = o.fmt(v);
        const sl = row.querySelector('.pd-slider'); sl.setAttribute('aria-valuenow', v); sl.setAttribute('aria-valuetext', o.fmt(v));
      }
    }
    syncCamRow();
  }
  // The camera row offers the views the vehicle you are in really has, by their own names: seven in a car with a cabin, four in the others
  // (it used to show seven with two meanings each, 'Interna / distante', and three of them did nothing in a lapa). The saved number is the
  // same as ever; src/player/vehicle.js normalizeCameraMode reads it the same way.
  function syncCamRow() {
    // the saved number always counts in the car's seven views (src/player/vehicle.js normalizeCameraMode); a vehicle with no cabin shows four of the
    // same buttons (Ri fora, Cofanu, Luntanu, Ri supra) and marks the one it is really using, so a choice made there means the same in a car
    const carViews = !!vehicle?.cameraCar?.(), c = st.camera < 0 ? 3 : st.camera % 7, at = carViews ? c : [0, 3, 6].includes(c) ? c : 2;
    for (const b of screens.options.querySelectorAll('[data-opt="camera"] .pd-segb')) {
      const v = +b.dataset.v;
      if (v === 2) {
        const label = b.firstElementChild;
        label.dataset.k = !carViews ? 'camRider' : vehicle.cameraBusLength?.() ? 'camBus' : 'cam2';
        applyLangTo(label);
      }
      b.hidden = !carViews && ![0, 2, 3, 6].includes(v); b.setAttribute('aria-pressed', String(v === at));
    }
  }
  // Live preview (Design A): in the pause, while the field of view or the hour is being moved, the menu fades and only that row stays, so the street behind shows the change.
  // The touched row keeps its place on a dark backing; the menu comes back on release, or 0.8 s after the last pad or key step.
  let liveT = 0;
  function livePeek(row, on) {
    clearTimeout(liveT);
    const show = on && game.state === 'pause' && cur === 'options';
    ui.classList.toggle('pd-live', show);
    for (const r of screens.options.querySelectorAll('.pd-liverow')) if (r !== row || !show) r.classList.remove('pd-liverow');
    if (show) row.classList.add('pd-liverow');
  }
  // The camera row (the owner, 5 Dec 2026): in the pause, picking a view hides the menu but that row and the game camera jumps to it behind
  // (src/player/vehicle.js snaps while paused), so the view can be judged and the next one picked. Mouse and touch: the next tap outside the row
  // only brings the menu back (it lands on nothing that was hidden). Pad and keys: Left/Right walk the views, Up/Down or Back leave the row and the menu returns.
  const camRow = screens.options.querySelector('[data-opt="camera"]');
  addEventListener('pd-camera', e => { st.camera = e.detail; save(); syncCamRow(); });   // C or the quick camera button changed the view: that is the choice now (src/player/vehicle.js cycleCamera)
  let camPeeking = false, peekRow = camRow;
  function camPeek(on, row = peekRow) {
    peekRow = row;
    camPeeking = on && game.state === 'pause' && cur === 'options';
    livePeek(row, camPeeking);
  }
  for (const row of [camRow]) {
    row.addEventListener('click', e => { if (e.target.closest('.pd-segb')) setTimeout(() => camPeek(true, row)); });   // after the delegated handler has set the choice
    row.addEventListener('focusout', e => { if (camPeeking && peekRow === row && !row.contains(e.relatedTarget) && e.relatedTarget) camPeek(false); });
  }
  addEventListener('pointerdown', e => {
    if (!camPeeking) return;
    if (!ui.classList.contains('pd-live')) { camPeeking = false; return; }   // the menu came back another way (a screen change)
    if (peekRow.contains(e.target)) return;
    camPeek(false); e.preventDefault(); e.stopPropagation();
    const swallow = ev => { ev.preventDefault(); ev.stopPropagation(); };   // the tap that brings the menu back does nothing else
    addEventListener('click', swallow, { capture: true, once: true }); setTimeout(() => removeEventListener('click', swallow, true), 600);
  }, true);
  function sliderEvents(row, o) {
    const sl = row.querySelector('.pd-slider'), live = LIVE.includes(o.key);
    const fromEvent = e => {
      const r = sl.getBoundingClientRect(), t = clamp((e.clientX - r.left - 8) / (r.width - 16), 0, 1);
      const p = clamp(Math.round((o.min + t * (o.max - o.min)) / o.step) * o.step, o.min, o.max), v = o.val ? o.val(p) : p;   // (o.val: a slider on a curve)
      setOpt(o.key, +v.toFixed(4), false);
    };
    // Mouse and pen grab the slider at once. A finger first has to prove it is going sideways: a vertical swipe is left to the browser
    // (the slider is touch-action: pan-y), so it scrolls the options list instead of moving the slider. A tap still sets the value.
    let drag = false, id = -1, x0 = 0, y0 = 0, moved = false;
    sl.addEventListener('pointerdown', e => {
      if (o.key === 'timeNow' && clockLocked()) return;
      sl.focus({ preventScroll: true });
      if (e.pointerType !== 'touch') { drag = true; sl.setPointerCapture(e.pointerId); if (live) livePeek(row, true); fromEvent(e); e.preventDefault(); return; }
      id = e.pointerId; x0 = e.clientX; y0 = e.clientY; moved = false;
    });
    sl.addEventListener('pointermove', e => {
      if (drag) return fromEvent(e);
      if (e.pointerId !== id) return;
      const dx = e.clientX - x0, dy = e.clientY - y0;
      if (Math.abs(dx) > 7 && Math.abs(dx) > Math.abs(dy)) { drag = true; sl.setPointerCapture(e.pointerId); if (live) livePeek(row, true); fromEvent(e); }
      else if (Math.abs(dy) > 7) id = -1; // going vertical: the list scrolls
    });
    const end = e => {
      if (e.type === 'pointerup' && !drag && e.pointerId === id && now() - lastListScroll > 160) fromEvent(e); // a tap, not the end of a fling
      drag = false; id = -1;
      if (live) livePeek(row, false);
    };
    sl.addEventListener('pointerup', end); sl.addEventListener('pointercancel', end);
  }
  function stepSlider(el, dir) {
    const row = el.closest('[data-opt]'), o = OPTS.find(x => x.key === row.dataset.opt);
    if (o.key === 'timeNow' && clockLocked()) return;
    const p = clamp(Math.round(((o.pos ? o.pos(st[o.key]) : st[o.key]) + dir * o.step) / o.step) * o.step, o.min, o.max);
    setOpt(o.key, +(o.val ? o.val(p) : p).toFixed(4), false);
    if (LIVE.includes(o.key)) { livePeek(row, true); liveT = setTimeout(() => livePeek(row, false), 800); }
  }
  OPTS.forEach(o => { if (o.type === 'slider') sliderEvents(screens.options.querySelector(`[data-opt="${o.key}"]`), o); });
  // The options list is a scroll area with a rail you can see and drag, a fade and a "more below" arrow while there is more.
  let lastListScroll = 0;
  const scrollRail = screen => {
    const wrap = screen.querySelector('.pd-scrollwrap'), list = wrap.querySelector('.pd-grid');
    const rail = wrap.querySelector('.pd-rail'), thumb = wrap.querySelector('.pd-railthumb'), more = wrap.querySelector('.pd-more');
    let th = 0, room = 0;
    function sync() {
      const max = list.scrollHeight - list.clientHeight, can = max > 2;
      wrap.classList.toggle('can-scroll', can);
      if (!can) { wrap.classList.remove('more-below', 'more-above'); return; }   // nothing to scroll: no arrow and no fade either (they stayed on from a tab that did scroll: the arrow over the buttons, the last row faded out, and a list that would not move)
      const rh = rail.clientHeight; th = Math.max(52, rh * list.clientHeight / list.scrollHeight); room = Math.max(1, rh - th);
      thumb.style.height = th + 'px'; thumb.style.transform = `translateY(${list.scrollTop / max * room}px)`;
      wrap.classList.toggle('more-below', list.scrollTop < max - 4); wrap.classList.toggle('more-above', list.scrollTop > 4);
    }
    list.addEventListener('scroll', () => { lastListScroll = now(); sync(); }, { passive: true });
    new ResizeObserver(sync).observe(list);
    new MutationObserver(sync).observe(screen, { attributes: true, attributeFilter: ['class'] }); // opening the screen
    rail.addEventListener('wheel', e => { list.scrollTop += e.deltaY; e.preventDefault(); }, { passive: false });
    more.addEventListener('click', () => {   // a tap on the arrow: on down the list, smoothly where the browser can, and at once where a smooth scroll did nothing
      const from = list.scrollTop, by = list.clientHeight * .8;
      try { list.scrollBy({ top: by, behavior: 'smooth' }); } catch (e) { list.scrollTop = from + by; }
      setTimeout(() => { if (Math.abs(list.scrollTop - from) < 2) list.scrollTop = from + by; }, 350);
    });
    let grab = null;
    rail.addEventListener('pointerdown', e => {
      rail.setPointerCapture(e.pointerId); e.preventDefault();
      const tr = thumb.getBoundingClientRect(), onThumb = e.clientY >= tr.top && e.clientY <= tr.bottom;
      grab = onThumb ? e.clientY - tr.top : th / 2; // a press on the bare rail centres the handle there and keeps dragging
      move(e);
    });
    const move = e => { if (grab != null) list.scrollTop = (e.clientY - rail.getBoundingClientRect().top - grab) / room * (list.scrollHeight - list.clientHeight); };
    rail.addEventListener('pointermove', move);
    rail.addEventListener('pointerup', () => { grab = null; }); rail.addEventListener('pointercancel', () => { grab = null; });
    return sync;
  };
  scrollRail(screens.options);

  // ---- missions: the journal. Ten categories, their goals (src/progress/goals.js: progress and prizes), and for a goal that can be gone to, a button: Amunì starts one of its missions, Truova puts the lapa
  // by the nearest of its places, Garage opens the Garage. Going goes through startAt(), the path of the start map, so the lapa is placed on the nearest road and the world streams in under the transition.
  const NIGHT_HOUR = 22.5, DAY_HOUR = 12;   // where "skip to night / day" puts the clock (src/environment/daynight.js START_HOURS.night is 22.5)
  const jScreen = screens.missions, jCard = jScreen.querySelector('.pd-j'), jGrid = jScreen.querySelector('.pd-jgrid'), jList = jScreen.querySelector('.pd-jlist'), msAsk = jScreen.querySelector('.pd-msask');
  let jCat = null, jGoals = [], askFor = null, jDealt = false;
  const wrongTime = e => e.night ? !inNightHours(game.time?.hour, e.hours) : !!e.day && inNightHours(game.time?.hour);
  function timeNotice(e) {
    const target = e.hours?.[0] ?? NIGHT_HOURS[e.night ? 0 : 1];
    const start = String(target).padStart(2, '0') + ':00';
    const left = untilHour(game.time.hour, target);
    return lang === 'it' ? `Online un poi canciari l’uara. Accumincia ê ${start} (fra ${left}).`
      : `You can’t change time online. Starts at ${start} (in ${left}).`;
  }
  function nearestQ(x, z) { let q = '', bd = Infinity; for (const c of QX) { const d = (c.x - x) * (c.x - x) + (c.z - z) * (c.z - z); if (d < bd) { bd = d; q = c.name; } } return q; }
  // the mission an "Amunì" starts: one not yet done if there is one, the nearest to the lapa
  function missionFor(goal) {
    const car = vehicle.car, all = (missions?.events?.() || []).filter(e => !e.plain && goal.go.missions(e.id)).map(e => ({ ...e, ...(missions?.status?.(e.id) || {}) }));
    all.sort((a, b) => (!!a.done - !!b.done) || (Math.hypot(a.x - car.x, a.z - car.z) - Math.hypot(b.x - car.x, b.z - car.z)));
    return all[0] || null;
  }
  const goalAction = goal => goal.done || !goal.go ? null : goal.go.missions ? (missionFor(goal) ? ['go', 'Amunì', 'Go'] : null) : goal.go.garage ? ['garage', 'Garage', 'Garage'] : ['find', 'Truova', 'Find'];
  const ofCat = id => jGoals.filter(x => x.cat === id);
  function renderMissions() {
    const i = lang === 'it' ? 0 : 1;
    jGoals = goals?.list?.() || [];
    const cat = CATS.find(c => c.id === jCat), rows = cat ? ofCat(cat.id) : jGoals;
    const n = rows.filter(x => x.done).length, pct = rows.length ? Math.round(n / rows.length * 100) : 0;
    jScreen.querySelector('.pd-jtop h2').textContent = cat ? cat.name[i] : S.missions[i];
    for (const b of jScreen.querySelectorAll('[data-jstep]')) {
      const next = adjacentCat(+b.dataset.jstep);
      b.setAttribute('aria-label',next.name[i]);
      b.title = next.name[i];
    }
    jScreen.querySelector('.pd-jcash').textContent = welEur(garage.cash);
    jScreen.querySelector('.pd-jsum b').textContent = cat ? `${n} / ${rows.length}` : ['Tuttu chiḍḍu ca poi fari', 'Everything you can do'][i];
    jScreen.querySelector('.pd-jsum span').textContent = cat ? pct + ' %' : `${n} / ${rows.length} · ${pct} %`;
    jScreen.querySelector('.pd-jsum > i > i').style.width = pct + '%';
    jCard.classList.toggle('cat', !!cat);
    if (!cat) {
      jList.innerHTML = '';
      jGrid.innerHTML = CATS.map((c, k) => {
        const l = ofCat(c.id), d = l.filter(x => x.done).length;
        return `<button class="pd-jt${c.img ? '' : ' plain'}${jDealt ? '' : ' deal'}" style="--d:${(k % 5) * 55 + Math.floor(k / 5) * 90}ms" data-nav data-jcat="${c.id}" type="button">${c.img ? `<i style="background-image:url(assets/ui/journal/${c.img}.jpg)"></i>` : ''}${goals.isNew(c.id, d) ? '<em>Nuavu</em>' : ''}<b>${esc(c.name[i])}</b><small>${d} / ${l.length}</small><u><u style="width:${l.length ? d / l.length * 100 : 0}%"></u></u></button>`;
      }).join('');
      jDealt = true;
    } else {
      jGrid.innerHTML = '';
      goals.see(cat.id, n);
      // what can still be done first, the nearest to done on top; the done ones after it
      jList.innerHTML = (cat.id === 'coll' ? `<button class="pd-jrow pd-jfound" data-nav data-do="collections" type="button"><span class="pd-jmain"><span class="pd-jline"><b>${['Chiḍḍu ca truvasti', 'What you have found'][i]}</b><small></small><s>→</s></span></span></button>` : '') + rows.slice().sort((a, b) => (a.done - b.done) || (b.have / b.of - a.have / a.of)).map(x => {
        const act = goalAction(x), secret = x.secret && !x.done;
        const name = secret ? '???' : x.name[i];
        const hint = x.id === 'parts' && !x.done ? missingPartHint(i) : '';
        const line = hint || (x.secret && x.done ? x.note[i] : x.hint[i]);
        const num = x.done ? ['Fattu', 'Done'][i] : x.of > 1 && x.cat !== 'radio' ? `${x.have} / ${x.of}` : '';
        return `<button class="pd-jrow${x.done ? ' done' : ''}${act ? '' : ' still'}" data-nav data-goal="${x.id}" type="button"><span class="pd-jmain"><span class="pd-jline"><b>${esc(name)}</b><small>${esc(line)}</small><s>${num}</s></span><u><u style="width:${x.have / x.of * 100}%"></u></u></span><span class="pd-jprize">${x.done ? '✓' : '+' + x.prize + ' €'}</span>${act ? `<span class="pd-jgo">${act[1 + i]}</span>` : '<span class="pd-jgo none"></span>'}</button>`;
      }).join('');
    }
    closeAsk(true);
  }
  const adjacentCat = dir => CATS[(CATS.findIndex(c => c.id === jCat) + dir + CATS.length) % CATS.length];
  function stepCategory(dir) {
    if (jCat && !askFor && !busy) openCat(adjacentCat(dir).id, dir);
  }
  for (const b of jScreen.querySelectorAll('[data-jstep]')) b.addEventListener('click', () => stepCategory(+b.dataset.jstep));
  browseOnSwipe(jList, stepCategory);
  browseOnSwipe(jScreen.querySelector('.pd-jtop h2'), stepCategory);
  function openCat(id, dir = 1) { jCat = id; renderMissions(); jList.scrollTop = 0; slideIn(jList.children, dir * 36, 0, 30); (jList.querySelector('.pd-jrow') || jScreen.querySelector('.pd-jback'))?.focus({ preventScroll: true }); }
  function closeCat() {   // true when a category was open: back goes to the tiles before it leaves the screen
    if (!jCat) return false;
    const id = jCat; jCat = null; renderMissions(); slideIn(jGrid.children, -36, 0, 15); jGrid.querySelector(`[data-jcat="${id}"]`)?.focus({ preventScroll: true });
    return true;
  }
  function goGoal(id) {
    const x = jGoals.find(g => g.id === id), ga = x && goalAction(x); if (!ga) return;   // not 'act': that is the shell's own act(name, el)
    if (ga[0] === 'garage') return act('garage');
    if (ga[0] === 'go') { const m = missionFor(x); if (m) askGo({ ...m, goal: id }); return; }
    const p = goals.places(x)[0]; if (p) askGo({ goal: id, name: x.name[lang === 'it' ? 0 : 1], x: p[0], z: p[1], night: x.go.night, day: x.go.day });
  }
  // Vai: straight there, unless a mission is running (the same warning as "Back to menu") or the mission only exists at the other time of day, which is offered as a clock skip.
  function askGo(e, refresh = false) {
    const want = e.night, skip = wrongTime(e), locked = clockLocked(), drop = game.state === 'pause' && !!missions?.busy?.();
    if (!skip && !drop && !refresh) return goMission(e);
    const i = lang === 'it' ? 0 : 1, msg = k => `<div class="pd-msq"><span class="pd-l1">${esc(S[k][i])}</span></div>`;
    const btn = (a, k, cls = '') => `<button class="pd-btn sm ${cls}" data-nav data-ask="${a}" type="button"><span class="pd-in"><span class="pd-l1">${esc(S[k][i])}</span></span></button>`;
    askFor = { e, locked, skip, hour: skip && !locked ? (want ? NIGHT_HOUR : DAY_HOUR) : undefined };
    msAsk.innerHTML = `<div class="pd-msinfo"><div class="pd-msmain"><div class="pd-jname">${esc(e.title || e.name)}</div><div class="pd-msm"><span>${esc(nearestQ(e.x, e.z))}</span></div></div></div>`
      + (skip && locked ? `<div class="pd-msq pd-wait">${esc(timeNotice(e))}</div>` : skip ? msg(want ? 'mOnlyNight' : 'mOnlyDay') : '') + (drop ? msg('quitBusy') : '')
      + (skip && locked ? btn('asis', 'mGoAnyway', 'drive') : skip ? btn('skip', want ? 'mSkipNight' : 'mSkipDay', 'drive') + btn('asis', 'mGoAnyway') : btn('asis', 'mGo', 'drive')) + btn('cancel', 'back');
    jCard.classList.add('asking'); slideIn(msAsk.children, 0, 24, 40);
    msAsk.querySelector('[data-ask]')?.focus({ preventScroll: true });
  }
  function closeAsk(quiet) {   // true when an answer was open (Escape closes it before it leaves the screen)
    if (!askFor) return false;
    const id = askFor.e.goal; askFor = null; msAsk.innerHTML = ''; jCard.classList.remove('asking');
    if (!quiet) { slideIn(jList.children, 0, 14); const b = jList.querySelector(`[data-goal="${CSS.escape(id)}"]`); if (b) { b.focus({ preventScroll: true }); b.scrollIntoView?.({ block: 'nearest' }); } }
    return true;
  }
  function answerAsk(a) {
    const f = askFor; if (!f) return;
    if (a === 'cancel') return void closeAsk();
    goMission(f.e, a === 'skip' ? f.hour : undefined);
  }
  function goMission(e, hour) {
    // Travelling to a closed event is fine. Arming it early is not.
    if (clockLocked() && wrongTime(e)) return startAt(e.x, e.z);
    startAt(e.x, e.z, { id: e.id, hour });
  }
  // Arriving at a mission from the big map: the lapa stands beside its caller and a big card in the look of the game over card asks: kicker (MISSIONE · the quartiere), the mission's name, what
  // to do in one sentence, COMINCIA MISSIONE or NO MI SIDDIA. Offline, start moves the clock first when the mission only exists at the other time of day (the pink button then says so). Not now, or Escape / B,
  // or the lapa put more than 25 m away (the R key, a swap) leaves it. Enter and A start. The lapa is held still while the card is up (vehicle.holdSim): the card covers the road, so there is no driving
  // away to answer. The card's look is the .sea-* classes of src/environment/sea.js (the game over card) plus .pd-mc-* in ui.css. It is hidden under the side menu and comes back when the game does.
  const askEl = h('div', 'pd-mcard', null, { role: 'dialog' });
  ui.append(askEl);
  for (const ev of ['touchstart', 'touchend']) askEl.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  let arrived = null;   // { e, hour, x, z } while the card asks
  function showArrival(e) {
    const i = lang === 'it' ? 0 : 1, wrong = wrongTime(e), locked = clockLocked(), car = vehicle.car;
    const desc = missions?.describe?.(e.id), go = wrong ? S[e.night ? 'mSkipNight' : 'mSkipDay'] : S.mStart;
    askEl.innerHTML = `<div class="sea-card pd-mc"><p class="sea-sub pd-mc-k">${esc(S.mKick[i])} \u00b7 ${esc(nearestQ(e.x, e.z))}</p>
      <h2 class="pd-mc-h${(e.title || e.name).length > 24 ? ' long' : ''}">${esc(e.title || e.name)}</h2>${desc ? `<p class="sea-it pd-mc-d">${esc(desc[i])}</p>` : ''}${wrong ? `<p class="pd-mc-w">${esc(S[e.night ? 'mOnlyNight' : 'mOnlyDay'][i])}</p>` : ''}
      <div class="sea-btns"><button type="button" class="sea-btn main" data-a="go"><span><i class="pdk" data-k="A"></i> ${esc(go[i])}</span></button><button type="button" class="sea-btn" data-a="stay"><span><i class="pdk" data-k="B"></i> ${esc(S.mNotNow[i])}</span></button></div></div>`;
    if (locked && wrong) {
      askEl.querySelector('.pd-mc-w').textContent = timeNotice(e);
      askEl.querySelector('[data-a=go]').remove();
    }
    arrived = { e, locked, wrong, hour: wrong && !locked ? (e.night ? NIGHT_HOUR : DAY_HOUR) : undefined, x: car.x, z: car.z };
    vehicle.holdSim?.(true);
    syncAsk();
  }
  const syncAsk = () => askEl.classList.toggle('on', !!arrived && game.state === 'play');
  function answerArrival(yes) {
    const a = arrived; if (!a) return;
    arrived = null; askEl.classList.remove('on'); vehicle.holdSim?.(false);
    if (!yes) return;
    if (clockLocked() && wrongTime(a.e)) return;
    if (a.hour != null && !clockLocked()) dispatchEvent(new CustomEvent('pd-time-hour', { detail: a.hour }));
    missions?.ready?.(a.e.id);
  }
  askEl.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { b.blur(); answerArrival(b.dataset.a === 'go'); } });
  if (params.has('debug')) window.__pdAsk = { show: showArrival, answer: answerArrival, open: () => !!arrived };   // test hook: put the card up for any event

  // ---- credits roll ----
  let assetsHTML = '', assetsLoaded = false, rollPause = 0, rollY = 0;
  const roll = screens.credits.querySelector('.pd-roll'), rollIn = screens.credits.querySelector('.pd-rollin');
  function buildCredits() {
    const i = lang === 'it' ? 0 : 1, T = k => esc(S[k][i]);
    rollIn.innerHTML = `
      <div class="pd-logo">${logoSVG('c')}</div>
      <h3>${T('credCreated')}</h3><div class="pd-big">Emanuele Bonura</div><p class="pd-motto">${esc(MOTTO)}</p>
      <h3 class="pd-cr2">${T('credLang')}</h3><div class="pd-big pd-cr2"><a href="https://cademiasiciliana.org" target="_blank" rel="noopener noreferrer">Cademia Siciliana</a></div>
      <h3 class="pd-cr2">${T('credWith')}</h3><div class="pd-big pd-cr2">Marco Costanza</div>
      <h3>${T('credData')}</h3>
      <p><b>Map data © OpenStreetMap contributors</b>ODbL · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">openstreetmap.org/copyright</a></p>
      <p><b>Lidar DTM/DSM</b>© Ministero dell'Ambiente e della Sicurezza Energetica, Geoportale Nazionale (CC BY 4.0)</p>
      <p><b>Terrain</b>AWS Terrain Tiles (Mapzen terrarium; sources include SRTM)</p>
      <p><b>Three.js</b>MIT licence</p>
      <h3>${T('credAssets')}</h3>
      <div class="pd-assets">${assetsHTML}</div>
      <h3>${T('credFonts')}</h3>
      <p><b>Mr Dafoe, Racing Sans One, Barlow, Barlow Condensed</b>SIL Open Font License 1.1 · Google Fonts</p>
      <p>${T('credPale').replace('{h}', '<a href="https://www.instagram.com/giulioaterno/" target="_blank" rel="noopener noreferrer">Giulio “Giù nel Dungeon” Aterno</a>')}</p>
      <p>${T('credGT800A')}</p>
      <div class="pd-end">${esc(S.credThanks[i])}</div>
      <p style="margin-top:calc(var(--vh, 1vh) * 2);opacity:.7"><small>${esc(S.credStreet[i])}</small></p>`;
  }
  function loadAssetCredits() {
    if (assetsLoaded) return; assetsLoaded = true;
    let url; try { url = assetUrl('CREDITS.md'); } catch (e) { url = 'assets/CREDITS.md'; }
    fetch(url).then(r => r.ok ? r.text() : Promise.reject(r.status)).then(md => { assetsHTML = creditsMarkdown(md, new URL(url, location.href)); buildCredits(); })
      .catch(() => { assetsLoaded = false; });
  }
  function startRoll() { loadAssetCredits(); roll.scrollTop = rollY = Number(params.get('rs')) || 0; rollPause = now() + 1200; }
  for (const t of ['pointerdown', 'wheel', 'touchstart']) roll.addEventListener(t, () => { rollPause = now() + 3500; }, { passive: true });

  // ---- input: keyboard, gamepad, pointer ----
  const setKb = on => root.classList.toggle('pd-kb', on);
  const KEYMAP = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
    Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', Escape: 'back', Backspace: 'back', KeyP: 'pause' };
  function move(dir) {
    if (cur === 'credits') { rollPause = now() + 3500; if (dir === 'up' || dir === 'down') { roll.scrollBy({ top: dir === 'up' ? -90 : 90 }); return; } }
    const items = focusables(), a = document.activeElement;
    if (!items.length) return;
    if (cur === 'garage' && !(a && hub.contains(a)) && garageUI.nav?.(dir)) return;   // the Garage's column layout walks its own groups (src/garage/garage-ui.js nav)
    if (!items.includes(a)) { items[0].focus({ preventScroll: true }); return; }
    if (cur === 'missions' && jList.contains(a) && (dir === 'left' || dir === 'right')) {
      stepCategory(dir === 'left' ? -1 : 1);
      return;
    }
    if (cur === 'options' && optNav(a, dir)) return;
    if (a.classList.contains('pd-slider') && (dir === 'left' || dir === 'right')) { stepSlider(a, dir === 'left' ? -1 : 1); return; }
    const r = a.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let best = null, bs = Infinity;
    for (const it of items) {
      if (it === a) continue;
      const q = it.getBoundingClientRect(), dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy;
      const along = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx;
      const vert = dir === 'up' || dir === 'down';
      const gap = vert ? Math.max(0, Math.max(r.left, q.left) - Math.min(r.right, q.right)) : Math.max(0, Math.max(r.top, q.top) - Math.min(r.bottom, q.bottom));   // how far off the line the two boxes are (0 when they overlap): a wide slider under a tab counts as straight below it
      const off = gap * 2.2 + (vert ? Math.abs(dx) : Math.abs(dy)) * 0.25;
      if (!vert && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) < Math.min(r.height, q.height) * 0.4) continue;   // Left and Right stay in their row
      if (along < Math.max(4, (vert ? r.height : r.width) * 0.25)) continue;   // beside it, not just the 6 px a focused card slides over its neighbour
      const s = along + off;
      if (s < bs) { bs = s; best = it; }
    }
    if (best) { best.focus({ preventScroll: true }); best.scrollIntoView?.({ block: 'nearest' }); }
    else if (dir === 'up' || dir === 'down') (cur === 'options' && optTab === 'controls' ? screens.options.querySelector('.pd-grid') : cur === 'collections' ? colRows : null)?.scrollBy({ top: dir === 'up' ? -90 : 90 });   // lists to read, with little or nothing to focus
  }
  // Options in the column layout: Up and Down walk the tabs on the left (each opens on focus), Right enters the open panel;
  // in the panel Left and Right change a choice or step a slider, and Left from a row's first choice goes back to the tabs
  function optNav(a, dir) {
    const tabs = [...screens.options.querySelectorAll('.pd-otab')].filter(e => e.offsetParent !== null);
    if (a.classList.contains('pd-otab')) {
      if (optTab === 'controls' && a.dataset.tab === 'controls') {
        const grid = screens.options.querySelector('.pd-grid');
        // Controls is the final tab and has no focusable settings. Scroll
        // directly from its tab, then let Up leave it at the top.
        if (dir === 'down' || (dir === 'up' && grid.scrollTop > 0)) {
          grid.scrollBy({top: dir === 'up' ? -96 : 96});
          return true;
        }
      }
      if (dir === 'up' || dir === 'down') { const n = tabs[tabs.indexOf(a) + (dir === 'down' ? 1 : -1)]; if (n) { n.focus({ preventScroll: true }); n.click(); } return true; }
      if (dir === 'right') { const f = [...screens.options.querySelectorAll('.pd-tabp.on [data-nav]')].find(e => e.offsetParent !== null); if (f) { f.focus({ preventScroll: true }); f.scrollIntoView?.({ block: 'nearest' }); } return true; }
      return dir === 'left';
    }
    if (!a.closest('.pd-tabp.on')) return false;
    const toTab = () => { const t = tabs.find(e => e.getAttribute('aria-selected') === 'true') || tabs[0]; t?.focus({ preventScroll: true }); return true; };
    if (a.classList.contains('pd-segb') && (dir === 'left' || dir === 'right')) {
      const seg = [...a.parentElement.querySelectorAll('.pd-segb')].filter(e => !e.hidden && e.offsetParent !== null), n = seg[seg.indexOf(a) + (dir === 'right' ? 1 : -1)];
      if (n) { n.focus({ preventScroll: true }); n.click(); return true; }
      return dir === 'left' ? toTab() : true;
    }
    if (dir === 'left' && !a.classList.contains('pd-slider')) {   // a field or a button with nothing to its left in the panel
      const r = a.getBoundingClientRect(), left = [...screens.options.querySelectorAll('.pd-tabp.on [data-nav]')].some(e => { const q = e.getBoundingClientRect(); return e !== a && q.right <= r.left + 2 && q.bottom > r.top && q.top < r.bottom; });
      if (!left) return toTab();
    }
    return false;
  }
  function input(a) {
    if (busy) return;
    if (game.state === 'over') return; // the sea's game-over overlay handles its own input
    if (game.state === 'play') { if (arrived && (a === 'ok' || a === 'back')) return answerArrival(a === 'ok'); if (a === 'pause' || a === 'back') openPause(); else if (a === 'map') openMap(); return; }
    if (cur === 'title') { if (a === 'ok') leaveTitle(); return; }
    if (a === 'pause' && game.state === 'pause') return closePause();
    if (a === 'back') { if (cur === 'garage' && garageUI.back()) return; if (cur === 'options') { const el = document.activeElement, t = screens.options.querySelector('.pd-otab[aria-selected=true]'); if (el && t && el.closest('.pd-tabp.on')) { t.focus({ preventScroll: true }); return; } } if (cur === 'start' && startView === 'map' && startMap.closePop()) return; if (cur === 'missions' && (closeAsk() || closeCat())) return; if (stack.length) goBack(); else if (game.state === 'pause') closePause(); return; }
    if (a === 'ok') { const el = document.activeElement; if (cur && screens[cur] && el && el.closest && (screens[cur].contains(el) || hub.contains(el))) el.click(); return; }
    if (['up', 'down', 'left', 'right'].includes(a)) { if (cur === 'start' && startView === 'map') startMap.key(MAPKEY[a]); else move(a); }
  }
  const MAPKEY = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
  addEventListener('keydown', e => {
    if (game.spisaUI?.isOpen()) return; // Spisa has its own keyboard focus while the street is paused.
    if (e.target && e.target.tagName === 'INPUT') return; // a text field (the driver's name in the Garage, the name card of src/online/online.js) types normally; it handles its own Enter and Escape
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const a = KEYMAP[e.code];
    if (game.state === 'play') {
      if (arrived && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Escape')) { if (!e.repeat) input(e.code === 'Escape' ? 'back' : 'ok'); e.preventDefault(); e.stopImmediatePropagation(); }
      else if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) input('pause'); e.preventDefault(); e.stopImmediatePropagation(); }
      else if (e.code === 'KeyG' && !e.repeat) input('map');
      return;
    }
    e.stopImmediatePropagation(); // no driving shortcuts while a menu is up
    if (cur === 'options' && optTab === 'controls' && /^(PageUp|PageDown|Home|End)$/.test(e.code)) {
      e.preventDefault();
      const grid = screens.options.querySelector('.pd-grid');
      if (e.code === 'Home' || e.code === 'End') grid.scrollTop = e.code === 'Home' ? 0 : grid.scrollHeight;
      else grid.scrollBy({top: (e.code === 'PageUp' ? -1 : 1) * grid.clientHeight * 0.85});
      return;
    }
    if (cur === 'start' && !busy) { // the picker: L swaps map and list; on the map arrows pan, +/- zoom, Tab walks the pins, E toggles events
      if (e.code === 'KeyL') { e.preventDefault(); setKb(true); return setView(startView === 'map' ? 'list' : 'map'); }
      if (startView === 'map' && startMap.key(e.code, e.shiftKey)) { e.preventDefault(); setKb(true); return; }
    }
    if (e.code === 'Tab' || e.code.startsWith('F') && e.code.length <= 3) return;
    e.preventDefault(); setKb(true);
    if (cur === 'title') { if (!e.repeat && e.code !== 'Escape') input('ok'); return; }
    if (a && !(e.repeat && (a === 'ok' || a === 'back' || a === 'pause'))) input(a);
  }, true);
  addEventListener('pointerdown', () => setKb(false), true);
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) setKb(false); }, true);

  let idleAtDown = false;   // the radio had not started when this press began: the first gesture starts it (src/audio/radio.js), and the press on the play button must not undo that
  addEventListener('pointerdown', () => { const r = getRadio?.(); idleAtDown = !!r && r.view.mode === 'idle'; if (idleAtDown) setTimeout(() => { idleAtDown = false; }, 700); }, true);
  setupPress(); pressBlocker(e => ui.contains(e.target) && (busy || (e.detail && now() < lockUntil)));   // the echo: none for the taps dropped just below
  // pointer: one delegated click handler (click, not pointerdown, so a tap never lands on the next screen)
  ui.addEventListener('click', e => {
    if (busy || (e.detail && now() < lockUntil)) return; // pointer taps right after a screen change are ignored; keyboard clicks (detail 0) are not
    const t = e.target.closest ? e.target.closest('button, .pd-s-title') : null;
    if (!t) return;
    if (t.dataset.do !== 'hudMenu' && t.dataset.do !== 'resume' && !t.classList.contains('pd-s-title')) sfx(t.dataset.do === 'back' || t.dataset.do === 'quit' ? 'back' : 'tick');   // (the menu button and Torna a guidare have the pause menu's own two sounds)
    if (t === menuBtn) return hudOpen(!bar.classList.contains('hud-open'));   // the menu itself is one tap further, on the card (hudMenu)   // (the bar's own buttons, play or pause and next, carry data-do like the panel's)
    if (t === fsBtn) return fullscreen();
    if (t.classList.contains('pd-s-title')) { gesture(); return leaveTitle(); }
    if (t.dataset.v != null) { const o = OPTS.find(x => x.key === t.closest('[data-opt]').dataset.opt); return setOpt(o.key, typeof o.vals[0][0] === 'number' ? +t.dataset.v : t.dataset.v); }
    if (t.dataset.pt != null) return startFromList(t.dataset.pt);
    if (t.dataset.tape != null) return void tapes?.play?.(t.dataset.tape);   // the radio then announces the tape ('pd-radio') and the row is marked
    if (t.dataset.hub != null) return hubGo(t.dataset.hub);
    if (t.dataset.jcat != null) return openCat(t.dataset.jcat);
    if (t.dataset.goal != null) return goGoal(t.dataset.goal);
    if (t.dataset.ask != null) return answerAsk(t.dataset.ask);
    if (t.dataset.do) return act(t.dataset.do, t);
  });
  // ...and it runs at the press (the owner, 8 Dec 2026: "we should always act on press not on lift"): onPress (src/ui/press.js) drops the click the same press makes on the lift,
  // so a press that changes the screen never lands on the next one, which is why this was a click before. Left on the click: a button in a list that can scroll at that moment
  // (a swipe may be starting), the title, fullscreen and the radio's play (a phone grants fullscreen and sound only on the lift), and the Garage (its own presses, src/garage/garage-ui.js).
  const ACTS = 'button[data-do], button[data-v], button[data-pt], button[data-tape], button[data-hub], button[data-jcat], button[data-goal], button[data-ask], .pd-menubtn';
  onPress(ui, (e, t) => { if (e.type === 'pointerdown' && !busy && !(now() < lockUntil)) t.click(); }, ACTS, (t,e) => (e.pointerType==='touch' && t.hasAttribute('data-hub')) || t.classList.contains('pd-jrow') || inScroller(t, ui) || !!t.closest('.gx-root') || /^(radioPower|qFull)$/.test(t.dataset.do || ''));

  // the gamepad presses these same keys (src/ui/gamepad.js)

  // ---- loop: state sync, gamepad, credits scroll ----
  let lastT = now(), lastState = '', nextLivCheck = 0;
  let nextClockTick = 0;
  function tick(t) {
    if (t >= nextClockTick && (arrived || askFor || (cur === 'options' && optTab === 'time'))) {
      nextClockTick = t + 400;
      const locked = clockLocked();
      if (locked && cur === 'options' && optTab === 'time') updateClockLabel();
      if (arrived) {
        if (arrived.locked !== locked || wrongTime(arrived.e) !== arrived.wrong) showArrival(arrived.e);
        else if (locked && arrived.wrong) askEl.querySelector('.pd-mc-w').textContent = timeNotice(arrived.e);
      }
      if (askFor) {
        // Never start travelling just because the clock ticked past the opening.
        if (askFor.locked !== locked || askFor.skip !== wrongTime(askFor.e)) {
          askGo(askFor.e, true);
        } else if (locked && askFor.skip) msAsk.querySelector('.pd-wait').textContent = timeNotice(askFor.e);
      }
    }
    const dt = Math.min(0.1, (t - lastT) / 1000); lastT = t;
    if (game.state !== lastState) { lastState = game.state; syncState(); kickBars(); }
    if (arrived && game.state === 'play' && Math.hypot(vehicle.car.x - arrived.x, vehicle.car.z - arrived.z) > 25) answerArrival(false);   // put elsewhere (R, a swap): that is an answer too
    if (arrived) syncAsk();
    garageUI.tick(dt);
    if (cur === 'credits' && t > rollPause) {
      if (Math.abs(roll.scrollTop - rollY) > 1.5) rollY = roll.scrollTop; // the user scrolled by hand
      rollY += dt * 34; roll.scrollTop = rollY;
    }
    requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && game.state === 'play') openPause(); });
  addEventListener('resize', () => { if (cur === 'start' && startView === 'map') startMap.resize(); });

  // ---- boot ----
  applyLang();
  syncOptions();
  const want = params.get('ui');
  if (game.state === 'play') {
    syncState(); lastState = 'play';
    if (want === 'pause') setTimeout(openPause, 50);
    if (want === 'collections') setTimeout(() => { openPause(); showTab('missions'); go('collections', { push: true }); }, 50);
    if (want === 'missions') setTimeout(() => { openPause(); showTab('missions'); }, 50);
    if (want === 'controls') setTimeout(() => { openPause(); showControls(); }, 50);
  } else {
    syncState();
    go(['menu', 'options', 'credits', 'support', 'garage', 'start', 'missions', 'welcome'].includes(want) ? want : want === 'none' ? null : 'title');
    if (want === 'options' || want === 'credits' || want === 'support' || want === 'garage' || want === 'start' || want === 'missions' || want === 'welcome') stack = ['menu'];
  }
  lastState = game.state;
  requestAnimationFrame(tick);
  // The font swap would shift the logo: show the shell once the display fonts are in (or after a short timeout).
  if (document.fonts && document.fonts.load) {
    ui.style.visibility = 'hidden';
    const reveal = () => { ui.style.visibility = ''; };
    Promise.race([Promise.all([document.fonts.load('1em "Mr Dafoe"'), document.fonts.load('1em "Racing Sans One"'), document.fonts.load('700 1em "Barlow Condensed"')]), new Promise(r => setTimeout(r, 2500))]).then(reveal, reveal);
  }
}

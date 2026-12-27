// Car radio: shuffled Sicilian / southern-Italian tracks with crossfades. Owned by the music work.
//
//   import { createRadio } from './radio.js';
//   createRadio({ game });          // once, after setupUI(); everything else is automatic
//
// - Starts on the first user gesture (window event 'pd-gesture', or the first pointer / key press).
// - Streams with two <audio> elements routed through Web Audio gain nodes (iOS ignores element.volume),
//   so nothing is decoded up front. Nothing is requested before the radio is switched on: a track's file is only
//   fetched when it starts to play, and the next one starts loading in the last PRELOAD seconds of the current
//   one (so the crossfade is instant). A slot that has faded out drops its file again.
// - Files: the Alamia e Sperandeo tracks are HE-AAC in .m4a (about 40 kbps), which every browser plays, iOS Safari included;
//   the index is up front so playback starts while they download.
// - Keys (in play): M = next track, N = radio on/off. The on-screen controls (play or pause, next track) are the slim bar top left and the menu panel (src/ui/ui.js),
//   which use the API returned here: next(), toggle(), enabled, current, and the view below.
// - Settings live in game.settings (musicVolume 0..1, radio 'on'|'off') and in localStorage under
//   palermoDrive.settings.v1, next to the shell's own keys. src/ui/ui.js shows them in Options and fires the
//   window event 'pd-music-setting' when one changes.
// - Ducks under the pause menu and the title screen. Credits for every track: assets/music/CREDITS.md.
// - The radio has no widget of its own. What the player should read (the label, the title, the credits, and whether a pub or a scene has borrowed the line) is one small
//   `view`, and a change of it is announced with the window event 'pd-radio' (detail: the view); src/ui/ui.js draws it in the bar and in the menu panel.

import { onAudioRecover, duckGame } from './audio-recover.js';
import { musicUrl, musicCross } from './music-url.js';   // where the files are: next to the game, or a bucket

const SETTINGS_KEY = 'palermoDrive.settings.v1';

// id (the file is <id>.m4a), title, artist (shown in the radio widget: the artist's name alone, the licences are in the credits).
// Credits for every track: assets/music/CREDITS.md.
const ALAMIA = [   // [id, title as tagged]; Alamia e Sperandeo, Seamusica S.r.l.
  ['abbiamo-arrivato', 'Abbiamo Arrivato'],
  ['broadway-un-sogno-americano', 'Broadway (Un Sogno Americano)'],
  ['brutti-sporchi-e-monelli', 'Brutti, Sporchi E Monelli'],
  ['cachi', 'Cachi'],
  ['canzoncine-per-bambini', 'Canzoncine Per Bambini'],
  ['cu-dici-ca-lu-carceri-e-galera', 'Cu dici ca lu carceri è galera'],
  ['discorsi-di-taverna', 'Discorsi Di Taverna'],
  ['inno-del-palermo', 'Inno Del Palermo'],
  ['lonorevole', 'L\'onorevole'],
  ['la-bicicletta', 'La Bicicletta'],
  ['la-farmacia', 'La Farmacia'],
  ['la-partita', 'La Partita'],
  ['la-punta', 'La Punta'],
  ['la-scampagnata', 'La Scampagnata'],
  ['malacarne', 'Malacarne'],
  ['mare-mare', 'Mare Mare'],
  ['minchia-pititto', 'Minchia Pititto'],
  ['passeggiando-in-un-ponticello', 'Passeggiando In Un Ponticello'],
  ['passeggiata-alla-marina', 'Passeggiata Alla Marina'],
  ['rap-ghiaccio', 'Rap Ghiaccio'],
  ['sai-che-ti-dico', 'Sai Che Ti Dico'],
  ['tirituppiti', 'Tirituppiti'],
  ['tram-elettrico', 'Tram Elettrico'],
  ['trazzieri', 'Trazzieri'],
  ['tutti-per-la-press', 'Tutti Per La Press'],
  ['una-giornata-qualunque', 'Una Giornata Qualunque'],
  ['una-storia-disonesta', 'Una Storia Disonesta'],
  ['una-storia-ose', 'Una Storia Osè'],
  ['via-pitre', 'Via Pitrè'],
  ['vucciria', 'Vucciria'],
].map(([id, title]) => ({ id, title, by: 'Alamia e Sperandeo' }));
export const TRACKS = [
  { id: 'bushwick-tarantella', title: 'Bushwick Tarantella', by: 'Kevin MacLeod' },
  { id: 'tarantella-air-force-strings', title: 'Tarantella', by: 'Air Force Strings, US Air Force Band' },
  ...ALAMIA,
];
// Radio Lamiera: rock and metal from Palermo bands. Sources and permissions for every track: assets/music/CREDITS.md.
const LAMIERA = [   // [id, title, artist]
  ['ego-divided-fury-of-hatred', 'Fury of Hatred', 'Ego Divided'],
  ['terrorage', 'DIY Violence', 'Terrorage'],
  ['crimson-wind-rain-from-the-universe', 'Rain from the Universe', 'Crimson Wind'],
  ['crimson-wind-hold-your-dreams', 'Hold Your Dreams', 'Crimson Wind'],
  ['der-geist-the-court-of-guilty-ones-cut', 'The Court of Guilty Ones', 'Der Geist'],
  ['the-ace-drops-zombie-horde-cut', 'Zombie Horde', 'The Ace Drops'],
  ['trinakrius-killerotomia', 'Killerotomia', 'Trinakrius'],
  ['anthirya-silver-thread', 'Silver Thread', 'AnthiryA'],
  ['cadaver-mutilator-u-viteddazzu', 'U Viteddazzu', 'Cadaver Mutilator'],
  ['maddaus-scappeddami', 'Scappeddami', 'Maddaus'],
  ['diskonnekt-piombo', 'Piombo', 'Diskonnekt'],
  ['necrass-amore-ittico', 'Amore Ittico', 'Necrass'],
  ['thy-majestie-the-chosen-cut', 'The Chosen', 'Thy Majestie'],
  ['throne-of-molok-seed-of-revenge', 'Seed of Revenge', 'Throne of Molok'],
  ['lamiera-to-the-truth', 'To The Truth', 'Lamiera'],
  ['meet-my-maker-the-fall', 'The Fall', 'Meet My Maker'],
  ['eraser-curriculum-mortis', 'Curriculum Mortis', 'Eraser'],
  ['stesso-sporco-sangue-no-work', 'No Work', 'Stesso Sporco Sangue'],
  ['inside-the-hole-beer-sex-and-fuckin-roll', "Beer! Sex!... And Fuckin' Roll!!!", 'Inside The Hole'],
  ['lemmerde-playboy', 'Playboy', 'Lemmerde'],
  ['cerberus-heads-mind-eulogy', 'Mind Eulogy', 'Cerberus Heads'],
  ['not-another-prayer-24-luglio', '24 Luglio', 'Not Another Prayer'],
  ['adamel333-wont-make-a-sound', "won't make a sound", 'adamel333'],   // moved from Palifornia (the owner, 9 Dec 2026)
  ['state-of-neptune-killersplinter', 'Killersplinter', 'State Of Neptune'],
].map(([id, title, by]) => ({ id, title, by }));
// Radio Palifornia: the owner adds tracks as they arrive (21 Nov 2026). Sources and permissions: assets/music/CREDITS.md.
const PALIFORNIA = [   // [id, title, artist]
  ['diastema-al-gelido-gia-perso', 'Al Gelido Già Perso', 'Diastema'],
  ['enneo2-spirito-funky-45', 'Spirito Funky', 'Enneo 2 feat. Dalila Galati e Izzy Bonura'],
  ['collateral-effect-dissociazione', 'Dissociazione', 'Collateral Effect'],
  ['azzardo-moto-continuo', 'Moto Continuo', 'Azzardo ft. SieroBrownie'],
  ['sierobrownie-aria-fresca', 'Aria Fresca', 'SieroBrownie'],
  ['magikaarp-2-am', '2 Am', 'magikAAAAArp'],
  ['mario-bajardi-aura', 'Aura', 'Mario Bajardi'],
  ['loro-my-girlfriend-is-a-nazi-zombie', 'My girlfriend is a nazi zombie', 'Loro'],
  ['bunnyblack-nucleus', 'Nucleus', 'Bunnyblack'],
  ['francesco-less-la-vampa', 'La Vampa', 'Francesco Less'],
  ['roofsize-manicomio', 'Manicomio', 'Roofsize'],
  ['dharma-svegliami-se-puoi', 'Svegliami (se puoi)', 'DHARMA'],
  ['sidera-cara-ninfa', 'Cara Ninfa', 'Sidéra'],
  ['nudi-a-palermo-lacrima', 'Nudi a Palermo', 'Lacrima'],
  ['kid-gamma-prima-che-il-cielo-si-chiuda', 'Prima che il cielo si chiuda', 'Kid Gamma'],
  ['shakalab-reggaeby', 'Reggaeby', 'Shakalab feat. Sud Sound System'],
  ['tina-scarlet-nemmeno-un-secondo', 'Nemmeno Un Secondo', 'Tina Scarlet'],
  ['ryox-path', 'Path', 'RyoX'],
  ['alex-vecchietti-portrait', 'Portrait', 'Alex Vecchietti'],
  ['gavriel-silencio-amuni', 'Amunì', 'Gavriel Silencio'],
  ['robson-de-almeida-bella-come-palermo', 'Bella come Palermo', 'Robson De Almeida'],
  ['mated-mi-siddia', 'Mi siddia', 'Mated'],
  ['manuel-wolf-costa-occidentale', 'Costa Occidentale', 'Manuel Wolf'],
  ['juju-riot-1991', '19#91', 'Juju Riot'],
  ['doublecheck-purosangue-batman', 'BATMAN', 'Doublecheck & Purosangue'],
  ['lil-nexus-lamborghini-rosso', 'LAMBORGHINI ROSSO', 'Lil Nexus'],
  ['invena-non-sei-lei', 'non sei lei', 'invena'],
  ['alex-daq-wacky-tier', 'wacky tier', 'ALEX DAQ'],
  ['smalldream-bruniallu', 'BRUNIALLU', 'SmallDream'],
  ['presabene-rosa-nero', 'ROSA NERO (prod. kev)', 'Presabene'],
  ['hawell-mao-mao', 'MAO MAO', 'hawell'],
].map(([id, title, by]) => ({ id, title, by }));
// The credit line of the tapes (src/progress/tapes-data.js): the Sessanta SeCunti YouTube Shorts of Dario Cascio (The Sicilian Wanderer), used with his authorization (23 Nov 2026). Credits: assets/music/CREDITS.md.
export const SESSANTA_BY = 'Dario Cascio - Sicilian Wanderer';
// The stations, in the order the station button goes through them. name: what the bar and the menu panel show before a track starts.
export const STATIONS = [
  { id: 'abbanniata', name: 'Radio Abbanniata', sub: ['Musica popolare', 'Folk and popular'], tracks: TRACKS },
  { id: 'lamiera', name: 'Radio Lamiera', sub: ['Rock & metal', 'Rock & metal'], tracks: LAMIERA },   // sub: draft
  { id: 'palifornia', name: 'Radio Palifornia', sub: ['Rap, funk & rock', 'Rap, funk & rock'], tracks: PALIFORNIA },   // sub: draft
];

const XFADE = 4;          // seconds of overlap when a track runs out
const PRELOAD = 30;       // start loading the next track when this many seconds of the current one are left
const SKIP_FADE = 1.2;    // seconds when the player skips or switches on
const OFF_FADE = 0.5;
const TAPE_DUCK = 0.15;   // the rest of the game's sound while a cassette plays (about 16 dB down)
const DUCK = { play: 1, pause: 0.22, title: 0.6, over: 0.3 };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const T = {   // [italiano, english]
  now: ['In onda', 'Now playing'],
  off: ['Radio spenta', 'Radio off'],
  idle: ['Tocca ppì sèntiri', 'Tap to listen'],
  offSub: ['Accendila col tasto', 'Switch on with the button'],
  tape: ['Cassetta', 'Tape'],
};

// A venue has its own rotation so visiting it never advances the player's queue.
export function stationPicker(tracks) {
  let bag = [], last = -1;
  return function pick() {
    if (!bag.length) {
      bag = tracks.map((_, i) => i);
      for (let i = bag.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [bag[i], bag[j]] = [bag[j], bag[i]]; }
      if (bag.length > 1 && bag[bag.length - 1] === last) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
    }
    last = bag.pop();
    return tracks[last];
  };
}

let instance = null;
export const getRadio = () => instance;   // the radio if it exists, without making one (src/stadium/stadium.js)

export function createRadio({ game, stations = STATIONS } = {}) {
  if (instance) return instance;
  if (typeof document === 'undefined' || !stations.length) return null;
  const settings = game?.settings || {};

  // ---- settings ----
  const readSaved = () => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null') || {}; } catch (e) { return {}; } };
  const persist = patch => {
    Object.assign(settings, patch);
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...readSaved(), ...patch })); } catch (e) { /* storage unavailable: fine */ }
  };
  const saved = readSaved();
  let volume = Number.isFinite(settings.musicVolume) ? settings.musicVolume : Number.isFinite(saved.musicVolume) ? saved.musicVolume : 0.5;
  let enabled = (settings.radio ?? saved.radio) !== 'off';
  volume = clamp(volume, 0, 1);
  let station = stations.find(x => x.id === (settings.radioStation ?? saved.radioStation)) || stations[0], tracks = station.tracks;   // the station on air, remembered (palermoDrive.settings.v1 radioStation)
  settings.radioStation = station.id;
  settings.musicVolume = volume; settings.radio = enabled ? 'on' : 'off';
  const lang = () => (readSaved().lang === 'en' ? 1 : 0);

  // ---- audio graph ----
  let ctx = null, master = null, useGain = false, analyser = null, freq = null;
  const slots = [0, 1].map(() => {
    const el = new Audio();
    el.preload = 'none'; el.loop = false; el.setAttribute('playsinline', ''); if (musicCross) el.crossOrigin = 'anonymous';
    return { el, node: null, gain: null, track: null, loaded: null, level: 0, target: 0, fade: 1, playing: false, keep: false, buffering: false };   // buffering: asked to play, no sound yet (a slow connection): the bar shows a spinner   // keep: stopped by a pause, the file stays loaded where it was
  });
  let cur = 0, started = false, blocked = false, failures = 0, duck = DUCK.title, lastSwitch = -1e9;
  let ambient = 1;   // duckAmbient(k): the city's own voices (the knife-grinder's loudspeaker, src/audio/city-audio.js) turn the radio down a little; apart from outer so a pub's song does not undo it
  let still = 1;   // hush(k): at a memorial (src/landmarks/albero-falcone.js) the radio and the cassette fall silent, k 0 .. 1 silent
  let outer = 1;   // duckFor(k): other music nearby (a pub's song, src/streetlife/pubs.js) turns the radio down without touching the player's volume
  let pick = stationPicker(tracks), upcoming = null;
  let mem = null;   // a pause or a hand-over to a pub song: { track } on slots[cur] (its element keeps the position); resuming goes on there. Only next, or a track that ends, moves on
  let tape = null, tapeOnly = false;   // playTape(): the tape on air (null when a station track is); tapeOnly: the radio is off in the saved setting and is on for this tape alone
  let pend = false; // something asked to play while a pub song or the stadium had the line: starts when it is released
  const srcOf = track => musicUrl(track.id + '.m4a');

  function buildGraph() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.pdOutput || ctx.destination);   // past the game's bus: a cassette is not turned down with the rest
      for (const s of slots) {
        s.el.volume = 1;
        s.node = ctx.createMediaElementSource(s.el);
        s.gain = ctx.createGain(); s.gain.gain.value = 0;
        s.node.connect(s.gain); s.gain.connect(master);
      }
      useGain = true;
      try {   // spectrum tap for the bars in the top bar: a dead-end branch off the slot outputs (before the master volume and ducking), it changes nothing that is heard
        analyser = ctx.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.55;
        freq = new Uint8Array(analyser.frequencyBinCount);
        for (const s of slots) s.gain.connect(analyser);
        const mute = ctx.createGain(); mute.gain.value = 0; analyser.connect(mute); mute.connect(ctx.destination);   // some browsers only run an analyser that reaches the output; this branch is silent
      } catch (e) { analyser = null; freq = null; }
    } catch (e) { ctx = null; useGain = false; analyser = null; freq = null; }   // fall back to element.volume (desktop browsers)
  }

  const tapeOnAir = () => !!tape && !taken && enabled && !blocked && slots[cur].playing && slots[cur].track === tape;
  function applyGains(dt) {
    const onAir = tapeOnAir();
    duckGame(onAir && volume > 0 ? TAPE_DUCK : 1);
    const m = enabled ? volume * 0.9 * duck * still * (onAir ? 1 : outer * ambient) : 0;   // the street's other music does not turn a cassette down: it is turned down itself
    if (useGain) {
      const t = ctx.currentTime;
      master.gain.setTargetAtTime(m, t, 0.12);
      for (const s of slots) s.gain.gain.setTargetAtTime(s.level, t, 0.06);
    } else {
      for (const s of slots) s.el.volume = clamp(s.level * m, 0, 1);
    }
  }

  // ---- loading: the current track, and the next one in its last PRELOAD seconds ----
  function load(s, track) {
    if (s.loaded === track) return;   // already requested (preloaded): keep the buffered data
    s.loaded = track;
    s.el.preload = 'auto';
    s.el.src = srcOf(track);
  }
  function release(s) {   // drop the file and abort a download that is still running
    if (!s.loaded) return;
    s.loaded = null;
    s.el.removeAttribute('src');
    s.el.preload = 'none';
    s.el.load();
  }
  function preloadNext() {
    const idle = slots[cur ^ 1];
    if (idle.playing || tapeOnly) return;   // still fading out; or a tape alone (nothing follows it)
    if (!upcoming) upcoming = pick();
    load(idle, upcoming);
  }

  // ---- playback ----
  function playTrack(fadeSec) {
    if (!started || !enabled) return;
    if (document.hidden) return;
    if (taken) { pend = true; return; }   // a pub's own song (or the stadium) has the line: the radio stays silent until it is released
    if (tape && upcoming !== tape) {   // the tape ran out or was skipped: the station carries on, or the radio goes back off when it was on for the tape alone
      tape = null;
      if (tapeOnly) { tapeOnly = false; enabled = false; mem = null; stopAll(fadeSec); sync(); return; }
    }
    mem = null; pend = false;
    const old = slots[cur];
    cur ^= 1;
    const s = slots[cur];
    const track = upcoming || pick();
    upcoming = null;
    if (s.loaded !== track) release(s);
    s.track = track; s.level = 0; s.target = 1; s.fade = fadeSec; s.playing = true; s.buffering = true;
    load(s, track);
    const p = s.el.play();
    if (p && p.catch) p.catch(err => {
      if (err && err.name === 'NotAllowedError') { blocked = true; s.playing = false; s.target = 0; }  // retry on the next gesture
      else if (err && err.name !== 'AbortError') trackFailed(s);
    });
    if (old.playing) { old.target = 0; old.fade = track === tape ? Math.min(fadeSec, 0.25) : fadeSec; }   // the station goes at once for a cassette (the owner, 11 Dec 2026: the radio's music fully off while it plays)
    else if (old.keep) { old.keep = false; release(old); }   // a paused track that is left behind
    lastSwitch = performance.now();
    onTrack(track);
  }
  function trackFailed(s) {
    if (s !== slots[cur]) return;
    s.playing = false; s.target = 0;
    if (++failures < tracks.length) playTrack(0.3);     // skip a track that will not load
  }
  for (const s of slots) {
    s.el.addEventListener('playing', () => { s.buffering = false; if (s === slots[cur]) failures = 0; });
    s.el.addEventListener('waiting', () => { if (s.playing) s.buffering = true; });   // ran out of data mid-song: the spinner again until it plays
    s.el.addEventListener('error', () => { if (s.loaded) trackFailed(s); });   // not for a src that was just removed
    s.el.addEventListener('ended', () => { if (s === slots[cur] && s.playing) playTrack(0.2); });
  }
  function stopAll(fadeSec) {
    for (const s of slots) if (s.playing) { s.target = 0; s.fade = fadeSec; }
  }
  // Pausing keeps the track and its place: the current slot fades out and is paused with its file still loaded (tick), whatever else was fading out goes as before.
  function hold(fadeSec) {
    const c = slots[cur];
    for (const s of slots) if (s.playing) { s.target = 0; s.fade = fadeSec; }
    if (c.playing && c.track) { c.keep = true; mem = { track: c.track }; }
  }
  // Resuming goes on in the same track from where it stopped; with nothing remembered it is a new track from the bag.
  function resume(fadeSec) {
    if (taken) { pend = true; return; }
    const c = slots[cur];
    if (mem && c.track === mem.track && c.loaded === mem.track && c.keep) {
      c.keep = false; c.target = 1; c.fade = fadeSec; c.playing = true; mem = null; pend = false; lastSwitch = performance.now();
      const p = c.el.play();
      if (p && p.catch) p.catch(err => { if (err && err.name === 'NotAllowedError') { blocked = true; c.playing = false; c.target = 0; c.keep = true; mem = { track: c.track }; } else if (err && err.name !== 'AbortError') trackFailed(c); });
      sync();
    } else playTrack(fadeSec);
  }

  function next() {
    if (taken) return taken.onNext?.();
    if (!started) return;
    if (!enabled) { mem = null; return setEnabled(true); }   // next on a paused radio goes to a new track
    if (performance.now() - lastSwitch < 500) return;   // button mashing: one change at a time
    playTrack(SKIP_FADE);
  }
  // setStation(id or nothing): that station, or the next one in the list. A new track from its own shuffle starts at once with the skip's crossfade; a paused radio switches on.
  function setStation(id) {
    const st = id ? stations.find(x => x.id === id) : stations[(stations.indexOf(station) + 1) % stations.length];
    if (!st || st === station) return;
    station = st; tracks = st.tracks; pick = stationPicker(tracks); upcoming = null; mem = null; failures = 0;
    persist({ radioStation: st.id });
    const idle = slots[cur ^ 1]; if (!idle.playing) release(idle);   // a track of the old station loading for later
    if (!started || taken) { pend = !!taken; sync(); return; }
    if (!enabled) return setEnabled(true);
    lastSwitch = -1e9; playTrack(SKIP_FADE);
  }
  function setEnabled(on, save = true) {
    on = !!on;
    if (tapeOnly) { tapeOnly = false; if (!on) { tape = null; mem = null; } }   // the player takes the switch: the radio is on or off for real now
    if (save) persist({ radio: on ? 'on' : 'off' }); else settings.radio = on ? 'on' : 'off';
    if (on === enabled) return;
    enabled = on;
    if (started) {
      if (on) { resume(SKIP_FADE); }
      else { hold(OFF_FADE); sync(); }
    }
  }
  const toggle = () => setEnabled(!enabled);
  function setVolume(v, save = true) {
    volume = clamp(+v || 0, 0, 1);
    if (save) persist({ musicVolume: volume }); else settings.musicVolume = volume;
    // the first nudge of the slider while the radio is on but stuck behind autoplay rules: try again
    if (blocked) unlock();
  }

  // ---- first gesture ----
  function unlock() {
    buildGraph();
    if (ctx && ctx.state !== 'running') ctx.resume?.().catch?.(() => {});
    blocked = false;
    if (!started) {
      started = true;
      if (enabled) playTrack(2);
    } else if (enabled && !slots[cur].playing) {
      resume(SKIP_FADE);
    } else {
      for (const s of slots) if (s.playing && s.el.paused) s.el.play().catch(() => {});
    }
  }
  const onGesture = () => unlock();
  window.addEventListener('pd-gesture', onGesture);
  const first = e => {
    if (e.type === 'keydown' && (e.ctrlKey || e.metaKey || e.altKey)) return;
    unlock();
    for (const ev of ['pointerdown', 'keydown', 'touchend']) window.removeEventListener(ev, first, true);
  };
  for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, first, true);
  // autoplay was refused (e.g. a debug link that skipped the title): any later tap or key tries again
  const retry = () => { if (blocked) unlock(); };
  window.addEventListener('pointerdown', retry, true);
  window.addEventListener('keydown', retry, true);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { for (const s of slots) if (s.playing) s.el.pause(); ctx?.suspend?.().catch?.(() => {}); }
  });
  // coming back (src/audio/audio-recover.js resumes the contexts, this restarts the radio): only what was playing, and only while the radio is on. The browser pauses the elements
  // in the background (and on a call or a lock screen), so any element that should be playing but is paused gets play() again; a refusal waits for the next tap.
  onAudioRecover(why => {
    if (!started || !enabled || document.hidden) return;
    if (blocked) { unlock(); return; }
    for (const s of slots) {
      if (s.playing && s.target > 0 && s.el.paused && !s.el.ended) s.el.play().catch(err => { if (err && err.name === 'NotAllowedError') blocked = true; });
    }
    if (why === 'return' && !slots[cur].playing && !taken) resume(SKIP_FADE);
  });

  // ---- keyboard ----
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (game?.state !== 'play') return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.code === 'KeyM') next();
    else if (e.code === 'KeyN') toggle();
    else if (e.code === 'KeyK') setStation();
  });

  // ---- what the shell shows: one view, announced when it changes ----
  const view = { mode: 'idle', label: '', title: '', sub: '', artist: '', theme: '', station: '', loading: false, link: '' };   // link: a web address the shell offers as a small button (a station of someone's own channel), or ''   // loading: a song is asked for and has not started to sound (src/ui/ui.js shows a spinner)   // artist: the name of the artist alone, or '' when there is none to show (the bar's expanded title, src/ui/ui.js). mode: 'on' | 'off' | 'idle' (not started, or waiting for a tap); theme: '' | 'metal' | 'match' while a pub or a scene has borrowed the line
  let taken = null;   // takeover() while a pub or a scene has borrowed the line
  let lastKey = '', lv = new Float32Array(0), edges = [1];
  const langNow = () => { const l = document.documentElement.lang; return l ? (l === 'en' ? 1 : 0) : lang(); };
  function setView(v) {
    Object.assign(view, v);
    view.venueNext = !!taken?.onNext;
    const key = `${view.mode}|${view.label}|${view.title}|${view.sub}|${view.artist}|${view.theme}|${view.station}|${view.loading}|${view.isTape}|${view.link}|${view.venueNext}`;
    if (key !== lastKey) { lastKey = key; dispatchEvent(new CustomEvent('pd-radio', { detail: view })); }
  }
  function sync() {   // 10 Hz, from tick(): the event only goes out when something changed
    if (taken) return;
    const l = langNow();
    const mode = !enabled ? 'off' : (!started || blocked) ? 'idle' : (slots[cur].playing && slots[cur].track) ? 'on' : 'idle';
    const track = mode === 'on' ? slots[cur].track : null;
    setView({ mode, isTape: !!track && track === tape, label: track && track === tape ? T.tape[l] : station.name, title: track ? track.title : mode === 'off' ? T.off[l] : T.idle[l], sub: track ? track.by : mode === 'off' ? T.offSub[l] : station.sub[l], artist: track ? track.by : '', theme: '', station: station.id, loading: mode === 'on' && slots[cur].buffering, link: (track && track.link) || station.link || '' });
  }
  const onTrack = () => sync();

  // ---- the shell changed a setting in Options ----
  window.addEventListener('pd-music-setting', () => {
    if (Number.isFinite(settings.musicVolume)) volume = clamp(settings.musicVolume, 0, 1);
    const on = settings.radio !== 'off';
    if (tapeOnly && on) tapeOnly = false;
    if (!tapeOnly && on !== enabled) { enabled = on; if (started) { if (on) resume(SKIP_FADE); else { hold(OFF_FADE); sync(); } } }
    if (settings.radioStation && settings.radioStation !== station.id) setStation(settings.radioStation);
  });

  // ---- main tick: fades, ducking, auto-advance, button and toast visibility ----
  let lastTick = performance.now();
  function tick() {
    const now = performance.now(), dt = Math.min(0.5, (now - lastTick) / 1000); lastTick = now;
    const state = game?.state || 'play';
    duck += (( DUCK[state] ?? 1) - duck) * Math.min(1, dt * 5);
    for (const s of slots) {
      if (s.level !== s.target) {
        const step = dt / Math.max(0.05, s.fade);
        s.level = s.level < s.target ? Math.min(s.target, s.level + step) : Math.max(s.target, s.level - step);
      }
      if (s.playing && s.target === 0 && s.level === 0) { s.playing = false; s.el.pause(); if (!s.keep) release(s); }
    }
    applyGains(dt);
    const c = slots[cur];
    if (started && enabled && c.playing && !blocked) {   // run-out: start the next one early enough to overlap
      const d = c.el.duration;
      if (Number.isFinite(d) && d > XFADE * 2) {
        if (c.el.currentTime >= d - XFADE && now - lastSwitch > 2000 && c.track !== tape) playTrack(XFADE);   // a cassette is not crossfaded into the station: its end ('ended') starts the station, so no station music is ever heard under it
        else if (c.el.currentTime >= d - PRELOAD) preloadNext();
      }
    }
    sync();
  }
  const timer = setInterval(tick, 100);
  tick();

  // playTape(track = { id, title, by, link }): a collected tape (src/progress/tapes.js) plays now through the same crossfade. False when it cannot: the first gesture has not started the radio, the page is
  // hidden, or a pub's song or the stadium has the line. A radio that is off comes on for the tape alone and goes back off when it ends or is skipped, without touching the saved switch.
  function playTape(track) {
    if (!track || !started || taken || document.hidden) return false;
    if (!enabled) { tapeOnly = true; enabled = true; }
    tape = track; upcoming = track;
    playTrack(SKIP_FADE);
    return true;
  }

  instance = {
    next, playTape, toggle, setEnabled, setVolume, unlock, setStation, stations,
    get station() { return station.id; },
    // takeover({ label, title, artist, theme: 'metal' | 'match', onNext }): a pub or a scene borrows the line. The three strings replace the label, the title and the credits line in the bar and the panel (src/ui/ui.js);
    // theme 'metal' is the dark red look, 'match' rosanero and black (La partita). Only a venue with onNext can skip its own song; retext({ label, title, artist }) changes the lines live.
    // analyser (an AnalyserNode that is only read) or else level (a function returning 0..1) drives the bars in the top bar while the line is borrowed. While it is borrowed the radio itself is paused,
    // fully silent (not ducked) and on the same track, and next / play in the bar do nothing to it; release() resumes it where it was.
    takeover({ label = '', title = '', artist = '', stationId = '', theme = 'metal', lock = false, onNext = null, analyser: an = null, level = null } = {}) {
      const was = !!taken;
      taken = { onNext: lock ? null : onNext, theme, analyser: an && an.getByteFrequencyData ? an : null, level: typeof level === 'function' ? level : null, buf: null };
      if (taken.analyser) taken.buf = new Uint8Array(taken.analyser.frequencyBinCount);
      if (!was && started && enabled) hold(0.4);   // the radio goes quiet, not just lower, and stays on its track
      setView({ mode: 'on', isTape: false, station: stationId, label, title, sub: artist, artist: theme === 'match' ? '' : artist, theme, loading: false, link: '' });   // the match card's line is the commentary, not an artist
    },
    retext({ label, title, artist } = {}) {
      if (!taken) return;
      setView({ ...(label != null && { label }), ...(title != null && { title }), ...(artist != null && { sub: artist, artist: taken.theme === 'match' ? '' : artist }) });
    },
    release() {
      if (!taken) return;
      taken = null; lastKey = ''; sync();
      if (started && enabled && !document.hidden && (mem || pend)) resume(1.2);   // back to the same track and place
    },
    get takenOver() { return !!taken; },
    // spectrum(out): fills out (a Float32Array of any length, 0..1 per bar) for the bars in the top bar (src/ui/ui.js), smoothed, and says whether anything is live. Cheap: one getByteFrequencyData
    // and a few additions, called only while the bar is on screen and the page is visible.
    spectrum(out) {
      const n = out.length, tk = taken, an = tk ? tk.analyser : analyser, fq = tk ? tk.buf : freq;
      if (lv.length !== n) { lv = new Float32Array(n); edges = [1]; for (let i = 1; i <= n; i++) edges.push(Math.max(edges[i - 1] + 1, Math.round(Math.pow(72, i / n)))); }
      const live = !!tk || (started && enabled && !blocked && slots[cur].playing && (!ctx || ctx.state === 'running'));
      if (live && an) an.getByteFrequencyData(fq);
      const now = performance.now(), tl = tk && !an ? (tk.level ? clamp(+tk.level() || 0, 0, 1) : 0.55) : 0;
      let sum = 0;
      for (let i = 0; i < n; i++) {
        let v = 0;
        if (live && an) {
          let a = 0; const lo = Math.min(edges[i], fq.length - 1), hi = Math.max(lo + 1, Math.min(edges[i + 1], fq.length));
          for (let k = lo; k < hi; k++) a += fq[k];
          v = a / (hi - lo) / 255;
          v = Math.min(1, v * (0.85 + 0.6 * i / Math.max(1, n - 1)));   // the top of the spectrum is quiet in music: lift it a little
          v = v * v * 0.95;
        } else if (tk) v = tl * (0.3 + 0.7 * Math.random());
        else if (live) v = 0.25 + 0.2 * Math.sin(now / 170 + i * 1.7) * Math.sin(now / 410 + i);   // no Web Audio: a gentle stand-in
        v = Math.min(1, v);
        lv[i] += (v - lv[i]) * (v > lv[i] ? 0.7 : 0.2);
        out[i] = lv[i]; sum += lv[i];
      }
      return live || sum > 0.3;   // false once the bars have settled: the caller stops its loop
    },
    get view() { return view; },   // what the bar and the menu panel show (src/ui/ui.js)
    duckFor(k, depth = 0.88) { outer = 1 - depth * clamp(k || 0, 0, 1); },   // k: 0 (no other music) .. 1 (other music at full); depth 1 silences the radio at k = 1 (the stadium)
    hush(k) { still = 1 - clamp(k || 0, 0, 1); },   // a memorial: 1 silences the radio and the cassette, 0 gives it back
    duckAmbient(k, depth = 0.4) { ambient = 1 - depth * clamp(k || 0, 0, 1); },   // k: 0 (nothing loud in the street) .. 1; depth 0.4 takes the radio down to 60 % at k = 1
    get duck() { return duck; },   // 1 while driving, lower under the pause menu and the title (the stadium's sound follows it)
    get context() { return ctx; },   // the radio's AudioContext (null until the first tap): src/stadium/stadium-audio.js builds the Barbera's sound on it, so it starts with the game's own first gesture
    get sfxVolume() { return Number.isFinite(settings.volume) ? settings.volume : 0.8; },   // the Options volume (effects), as the horn reads it
    get enabled() { return enabled; },
    get heard() { return !!taken || (enabled && !blocked && volume > 0.02 && slots[cur].playing); },   // is any music on: without it the engine and the street come up a little (src/main.js, src/audio/city-audio.js)
    get volume() { return volume; },
    get current() { return slots[cur].playing ? slots[cur].track : null; },
    get tracks() { return tracks; },
    debug: () => ({ useGain, ctx: ctx && ctx.state, levels: slots.map(s => +s.level.toFixed(2)), duck: +duck.toFixed(2), master: master ? +master.gain.value.toFixed(3) : null, vols: slots.map(s => s.el.volume), started, blocked, failures }),
    destroy() { clearInterval(timer); stopAll(0.1); for (const s of slots) s.el.pause(); instance = null; },
  };
  if (location.search.includes('debug')) window.__pdRadio = instance;   // test hook
  return instance;
}

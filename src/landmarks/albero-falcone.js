// The Albero Falcone on Via Emanuele Notarbartolo (the model is src/landmarks/lmc-falcone.js): a memorial, kept quiet in the game (the owner's choice, 5 December 2026).
//   - a short caption, once a visit, when you go past it slowly
//   - a marker of its own on the minimap and the big map ('memorial', src/ui/map-icons.js), only when near on the minimap
//   - within QUIET_R of it: no street balloons (src/streetlife/shouts.js), no spot for an event's characters (src/events/missions.js findSpot), no Style pay for stunts (src/progress/show-off.js)
export const ALBERO_XZ = [-1362.2, -1886.9];   // OSM n13004387627, the tree's foot
export const QUIET_R = 25;
// the quiet memorials (MEMORIALS below): the Albero Falcone, the olive of Via D'Amelio (src/landmarks/lmc-amelio.js), the Capaci stelae, via Carini...; every check through nearAlbero keeps them all quiet
export const nearAlbero = (x, z, r = QUIET_R) => MEMORIALS.some(({ xz: [qx, qz], pad = 0 }) => (x - qx) ** 2 + (z - qz) ** 2 < (r + pad) ** 2);   // pad: a memorial spread wider than one spot

// the quiet memorials, each with its caption [palermitan, english]; the two trees (Albero Falcone, the D'Amelio olive) have the tree marker, the stones and plaques icon 'stele': shown once a visit, when you go past slowly; each has the 'memorial' marker (src/events/missions.js)
export const MEMORIALS = [
  { xz: ALBERO_XZ, it: ['Albero Falcone', 'Qui viveva Giovanni Falcone: dal 1992 Palermo gli lascia i suoi messaggi.'], en: ['Albero Falcone', 'Giovanni Falcone lived here: since 1992 Palermo has left him its messages.'] },
  { xz: [-572, -3019], it: ["L'ulivu ri via D'Amelio", "Ccà, u 19 ri giugnettu 1992, ammazzaru Paolo Borsellino e a so scorta. L'ulivu crisci unni scuppiau a bumma."], en: ["The olive of Via D'Amelio", 'Here, on 19 July 1992, Paolo Borsellino and his escort were killed. The olive grows where the bomb went off.'] },
  { xz: [-5729, -6621], icon: 'stele', it: ['Strage della Circonvallazione', "Ccà, u 16 ri giugnu 1982, ammazzaru i carrabbineri Salvatore Raiti, Silvano Franzolin e Luigi Di Barca, l'autista Giuseppe Di Lavore e Alfio Ferlito, ca purtàvanu ô carzaru."], en: ['Circonvallazione massacre', 'Here, on 16 June 1982, carabinieri Salvatore Raiti, Silvano Franzolin and Luigi Di Barca, the driver Giuseppe Di Lavore and the prisoner they were moving, Alfio Ferlito, were killed.'] },   // the stele in src/landmarks/lmc-busts.js (CIRC)
  { xz: [-475.6, -1439.7], icon: 'stele', it: ['Via Carini', "Ccà, u 3 ri sittèmmiru 1982, ammazzaru u prefettu Carlo Alberto dalla Chiesa, so mugghieri Emanuela Setti Carraro e l'agenti râ scorta Domenico Russo."], en: ['Via Carini', 'Here, on 3 September 1982, Prefect Carlo Alberto dalla Chiesa, his wife Emanuela Setti Carraro and their escort officer Domenico Russo were killed.'] },   // the bronze relief in src/landmarks/lmc-busts.js (CARINI)
  { xz: [-10184.7, -7429.8], pad: 8, icon: 'stele', it: ['A stele ri Capaci', 'Ccà, u 23 ri maiu 1992, ammazzaru Giovanni Falcone, Francesca Morvillo e i picciuatti râ scorta: Antonio Montinaro, Rocco Dicillo, Vito Schifani.'], en: ['The Capaci memorial', 'Here, on 23 May 1992, Giovanni Falcone, Francesca Morvillo and their escort Antonio Montinaro, Rocco Dicillo and Vito Schifani were killed.'] },   // between the two stelae on the A29 (src/landmarks/lmc-monuments.js), 55 m apart
];
// the radio and the cassettes fall silent at a memorial: full hush inside QUIET_R, fading back in by HUSH_OUT (src/audio/radio.js hush)
const HUSH_OUT = 45;
export const memorialHush = (x, z) => { let k = 0; for (const { xz, pad = 0 } of MEMORIALS) { const d = Math.hypot(x - xz[0], z - xz[1]) - pad; k = Math.max(k, d <= QUIET_R ? 1 : d >= HUSH_OUT ? 0 : (HUSH_OUT - d) / (HUSH_OUT - QUIET_R)); } return k; };
const SHOW_R = 22, SLOW = 9, REARM_R = 90, SHOW_MS = 6500;   // metres, metres a second (about 32 km/h), metres, ms

// createAlberoCaption({ car, toast, lang, radio }) -> { update() }: the captions of every memorial, and the radio's hush near them (radio: () => the radio or null); toast(text, sub, neg, ms) is the event HUD's line (src/events/event-hud.js)
export function createAlberoCaption({ car, toast, lang, radio }) {
  const armed = MEMORIALS.map(() => true);
  let hush = -1;
  return {
    update() {
      const h = memorialHush(car.x, car.z); if (Math.abs(h - hush) > 0.01) { hush = h; radio?.()?.hush?.(h); }
      MEMORIALS.forEach((m, i) => {
        const d2 = (car.x - m.xz[0]) ** 2 + (car.z - m.xz[1]) ** 2;
        if (!armed[i]) { if (d2 > REARM_R * REARM_R) armed[i] = true; return; }
        if (d2 > SHOW_R * SHOW_R || Math.hypot(car.vx || 0, car.vz || 0) > SLOW) return;
        armed[i] = false;
        const [t, s] = lang() === 'en' ? m.en : m.it;
        toast(t, s, false, SHOW_MS);
      });
    },
  };
}

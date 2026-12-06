// The Albero Falcone on Via Emanuele Notarbartolo (the model is src/lmc-falcone.js): a memorial, kept quiet in the game (the owner's choice, 5 December 2026).
//   - a short caption, once a visit, when you go past it slowly
//   - a marker of its own on the minimap and the big map ('memorial', src/map-icons.js), only when near on the minimap
//   - within QUIET_R of it: no street balloons (src/shouts.js), no spot for an event's characters (src/missions.js findSpot), no Style pay for stunts (src/show-off.js)
export const ALBERO_XZ = [-1362.2, -1886.9];   // OSM n13004387627, the tree's foot
export const QUIET_R = 25;
// the quiet memorials: the Albero Falcone and the olive of Via D'Amelio (src/lmc-amelio.js); every check through nearAlbero keeps both quiet
export const QUIET_SPOTS = [ALBERO_XZ, [-572, -3019]];
export const nearAlbero = (x, z, r = QUIET_R) => QUIET_SPOTS.some(([qx, qz]) => (x - qx) ** 2 + (z - qz) ** 2 < r * r);

const CAPTION = ['Albero Falcone', 'Qui viveva Giovanni Falcone: dal 1992 Palermo gli lascia i suoi messaggi.'];
const CAPTION_EN = ['Albero Falcone', 'Giovanni Falcone lived here: since 1992 Palermo has left him its messages.'];
const SHOW_R = 22, SLOW = 9, REARM_R = 90, SHOW_MS = 6500;   // metres, metres a second (about 32 km/h), metres, ms

// createAlberoCaption({ car, toast, lang }) -> { update() }; toast(text, sub, neg, ms) is the event HUD's line (src/event-hud.js)
export function createAlberoCaption({ car, toast, lang }) {
  let armed = true;
  return {
    update() {
      const d2 = (car.x - ALBERO_XZ[0]) ** 2 + (car.z - ALBERO_XZ[1]) ** 2;
      if (!armed) { if (d2 > REARM_R * REARM_R) armed = true; return; }
      if (d2 > SHOW_R * SHOW_R || Math.hypot(car.vx || 0, car.vz || 0) > SLOW) return;
      armed = false;
      const [t, s] = lang() === 'en' ? CAPTION_EN : CAPTION;
      toast(t, s, false, SHOW_MS);
    },
  };
}

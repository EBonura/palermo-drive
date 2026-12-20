// Alcohol. Stop at a pub's door after dark (src/streetlife/pubs.js) or on the rave's dance floor at night (src/events/rave.js) and a Vivi button appears (key B, or a tap on the phone). A drink costs
// a couple of euros from the Garage wallet (src/garage/garage.js debit; the rave is free once the speakers are in, because the lapa brought them, and a pub is free for the rest of the night
// after its errand is brought home, as its thanks promise). Each drink stacks, and the screen goes: a slow roll and sway of the camera, and (the part that makes it unmistakable) a screen-space
// shader pass: the whole picture ripples and swims, breathes in and out, blurs in pulses every few seconds and, from three drinks, sees double. It is plain from the first drink and properly
// silly at six. It loses one glass every 30 seconds of play, is cleared when the game goes back to the menu and is never saved. The wobble is the picture only: steering and physics are untouched,
// and the camera is changed just for the render and put back straight after (render below, called from src/main.js), so no other module ever sees it.
// Sober play costs exactly nothing: until the first drink there is no extra texture and no extra draw, the scene goes to the canvas as ever; while drunk the scene still goes to the canvas as ever,
// is copied to a texture the size of the drawing buffer, and one full-screen triangle with the shader draws it back. Never draw the scene to a render target here: three.js builds another version of
// every material's shader for one (no tone mapping, another colour space), and the first drink froze the game for up to 1.5 s compiling them. The texture is freed a moment after the last drink wears off.
// Six drinks and you pass out: 'pd-pass-out' goes to src/player/vehicle-events.js, which plays the gang block's sequence (stripped to the frame, some of the wallet gone) and answers 'pd-sober' in the dark.
// createDrunk({ game, car, camera, missions }) -> { update(dt), render(renderer, scene, camera, skip), reset(), drink(), setUnits(n), units, level, spot, price }
//   missions: the missions api (src/events/missions.js), for its pubs (doors) and its rave; both are optional, without them there is simply nothing to drink at.
//   Test links: ?debug puts it on window.game.drunk (setUnits(n) stacks n drinks at once). Reduced motion (prefers-reduced-motion) keeps a much gentler version: a slow soft blur and a slight, slow roll,
//   with no rippling, no zoom, no sway and no double vision.
import * as THREE from 'three';
import { wearOff } from './drink-clock.js';
import { garage } from '../garage/garage.js';
import { zone } from '../ui/hud.js';
import { nightEventsNow, pubServing } from '../core/night-hours.js';

import { pubPour } from '../spisa/pub-pour.js';
const RAVE_PRICE = 2;
const COOL = 1.4;           // seconds before the next drink can be asked for
const MAX = 6;              // drinks that can be stacked; the sixth and you pass out (src/player/vehicle-events.js)
// Where a pub pours: near its door (a little more than the 7 m of the 'pd-pub-stop' event of src/streetlife/pubs.js) or near the road point that its errand ends at (src/streetlife/pub-routes.js).
// Some doors sit in pedestrian piazzas with buildings between them and the road, so the lapa gets only so close (measured by driving at each door from eight sides): they have a wider reach.
const DOOR_R = 9, ROAD_R = 12, REACH = { taverna: 14, magione: 16, monkey: 16 };
const RAVE_R = 55;          // metres from the middle of the dance floor: its rim is 15 m out, the place where the speakers are delivered 7 m, the track to it leaves the service road 38 m away
const STILL = 1.5, GO = 3;  // m/s: standing still counts below STILL (for 0.4 s), the button goes away above GO
const ROLL = 0.16, YAW = 0.06, PITCH = 0.025, ZOOM = 0.04, SIDE = 0.45;   // the camera wobble at full strength: radians, a fraction of the field of view, metres
const IDLE = 2;             // seconds sober before the render target is freed

// What a pub pours (the drink of its own errand where there is one) and what the rave has; [palermitan, english] pairs are for the owner to correct.
const RAVE_DRINKS = ['Vodka e Red Bull', 'Spritz', 'Amaro', 'Birra a canna'];
// after the nth drink of the stack
const LINES = [
  ['Ah, accussì sì!', 'Ah, now we are talking!'],
  ['A strata accumincia ad abballari.', 'The road is starting to dance.'],
  ['Dui strati? Pigghiu chiḍḍa ri mienzu.', 'Two roads? I will take the one in the middle.'],
  ['A lapa va sula. Iu mi fidu.', 'The lapa drives itself. I trust it.'],
  ['Chi è sta giuastra?', 'What is this merry-go-round?'],
  ['Tuttu gira, ma iu mi siantu u rre.', 'Everything spins, but I feel like a king.'],
];
// now and then, at any drink, instead of the line for that drink (owner's lines)
const BOAST = [["L’acqua fa ruggine!", 'Water makes you rust!'], ["E ppì gradiri si nn’ammucco 60 litra!", 'And just to be polite, he downed 60 litres!']];
const drinkLine = (n, pick) => pick(Math.random() < 0.3 ? BOAST[(Math.random() * BOAST.length) | 0] : LINES[Math.min(LINES.length, n) - 1]);
const CUT = ['Basta! Un ti n’addunaisti ca parri cû lampiuni?', 'Enough! Haven\'t you noticed you\'re talking to a lamp post?'];
const BROKE = [
  ['Sienza pìcciuli un si vivi. Va’ a travagghiari!', 'No money, no drink. Go and work!'],
  ['Un ai pìcciuli? Talìa sutta u sidili.', 'No money? Look under the seat.'],
  ['Ci vonnu dui euru, un abbasta taliari.', 'It takes two euros, looking is not enough.'],
  ['Acqua rû rubinettu? Chiḍḍa è gratis.', 'Tap water? That one is free.'],
];
const FREE = ['Aggratis! I casse i puaittasti tu.', 'On the house! You brought the speakers.'];
// A finished errand (src/events/event-pubs.js) pays in drinks too, as the thanks of the house promise (src/streetlife/pub-places.js): how many are free for the rest of that night.
// Krust says the beer is free tonight; Whisky, Taverna, PunkFunk, Monkey, Sanlorenzo and Dal polacco promise one (a shot, a glass, the first round, a Paulaner, the first beer); Magione and Lizard promise none.
const FREE_ROUND = { krust: Infinity, whisky: 1, taverna: 1, punkfunk: 1, monkey: 1, sanlorenzo: 1, polacco: 1, drunks: 1 };   // Drunks promises the first shot; Mind House free entry, not a drink
const FREE_PUB = ['Offri a casa, comu ti rissi!', 'On the house, as I told you!'];
const GONE = ['Tutti cuasi passaru!', 'It all wore off!'], GONE_SUB = ['Tuinni a vìdiri una strata sula.', 'You see just one road again.'];

// The picture of a drunk: ripples, a swirl and a breathing zoom (uWave), a blur in pulses (uBlur, a radius as a fraction of the picture height), a second image (uGhost, its offset) and a dimming
// of the edges (uVig). The target wraps mirrored, so the edge of the picture never smears however far it is pushed.
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FRAG = `
uniform sampler2D tDiffuse; uniform float uTime, uAspect, uWave, uBlur, uGhost, uVig; varying vec2 vUv;
void main() {
  vec2 c = vUv - 0.5, a = vec2(uAspect, 1.0);
  float r2 = dot(c * a, c * a), t = uTime;
  float ang = uWave * 0.07 * sin(t * 0.5) * (0.4 + r2 * 2.0);
  c = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * c;
  c *= 1.0 - 0.03 * uWave - uWave * (0.045 * sin(t * 0.63) + 0.05 * r2 * sin(t * 0.77 + 1.0));
  vec2 uv = c + 0.5;
  uv.x += uWave * (0.011 * sin(uv.y * 10.0 + t * 1.9) + 0.005 * sin(uv.y * 23.0 - t * 2.9));
  uv.y += uWave * (0.010 * sin(uv.x * 8.0 + t * 1.5) + 0.004 * sin(uv.x * 19.0 + t * 2.3));
  vec3 col = texture2D(tDiffuse, uv).rgb;
  if (uBlur > 0.0004) {
    vec2 s = vec2(uBlur / uAspect, uBlur); float rot = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
    for (int i = 0; i < 8; i++) {
      float f = (float(i) + 0.5) / 8.0, q = rot + float(i) * 2.39996;
      col += texture2D(tDiffuse, uv + vec2(cos(q), sin(q)) * sqrt(f) * s).rgb;
    }
    col /= 9.0;
  }
  if (uGhost > 0.0004) {
    vec2 o = vec2(cos(t * 0.45), 0.4 * sin(t * 0.63 + 1.0)) * uGhost;
    col = mix(col, texture2D(tDiffuse, uv + o).rgb, 0.5) ;
  }
  col *= 1.0 - uVig * smoothstep(0.25, 0.95, sqrt(r2));
  gl_FragColor = vec4(col, 1.0);
}`;

const CSS = `
#pd-drink { display: none; }
#pd-drink.on { display: block; pointer-events: auto; }
#pd-drink button { display: flex; align-items: center; gap: 10px; min-width: 150px; min-height: 48px; padding: 6px 22px 6px 12px; margin: 0; border: 0; border-radius: 24px; cursor: pointer;
  background: rgba(13,7,10,.84); box-shadow: 0 0 18px rgba(232,85,154,.4), 0 2px 10px rgba(0,0,0,.4); color: #fff; text-align: left;
  font-family: 'Barlow Condensed','Arial Narrow',system-ui,sans-serif; text-transform: uppercase; -webkit-tap-highlight-color: transparent; touch-action: none; }
#pd-drink.wait button { opacity: .55; }
#pd-drink kbd { flex: 0 0 auto; width: 26px; height: 26px; display: flex; align-items: center; justify-content: center; border-radius: 5px; background: #e8559a; color: #0b0709; font: 700 15px/1 system-ui, sans-serif; }
html.touch #pd-drink kbd { display: none; }
#pd-drink b { display: block; font: 400 clamp(20px, 5.4vh, 30px)/1 'Racing Sans One','Barlow Condensed',Impact,sans-serif; letter-spacing: .06em; text-shadow: 0 0 12px #e8559a; }
#pd-drink small { display: block; margin-top: 2px; font-weight: 700; font-size: clamp(10px, 2.3vh, 13px); letter-spacing: .12em; color: #f5a9c9; white-space: nowrap; }
`;

export function createDrunk({ game, car, missions }) {
  const lang = () => (document.documentElement.lang === 'en' ? 1 : 0);
  const pick = a => a[lang()];
  const toast = (text, sub, neg) => dispatchEvent(new CustomEvent('pd-toast', { detail: { text, sub, neg } }));   // shown by src/events/event-hud.js
  const rm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  let calm = !!(rm && rm.matches);
  rm?.addEventListener?.('change', e => { calm = e.matches; });

  let units = 0, shown = 0, clock = 0, cool = 0, count = 0, still = 0, spot = null, visible = false, key = '', lastBroke = -1, noted = '', nightNo = 0, wasDark = false;
  // Krust's tight camera needs a short reaction, independent of the alcohol
  // stack. Carry it out of the door so leaving never restarts the wobble.
  let swayLeft = Infinity;
  const perks = {}, paid = new WeakSet();   // perks[pub id] = { night, left }: free drinks earned by an errand, valid in the night they were earned
  const sp = new THREE.Vector3(), rt = new THREE.Vector3(), sq = new THREE.Quaternion(), qq = new THREE.Quaternion(), ee = new THREE.Euler(0, 0, 0, 'YXZ');
  let sf = 0, saved = false;

  // ------------------------------------------------------------------ the button
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const box = document.createElement('div'); box.id = 'pd-drink'; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = '<button type="button" tabindex="-1"><i class="pdk" data-k="DD"></i><kbd class="pd-nokey">B</kbd><span><b></b><small></small></span></button>';
  zone('act').appendChild(box);
  const elB = box.querySelector('b'), elS = box.querySelector('small');
  box.querySelector('button').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); drink(); });   // on the press, like the driving pads
  addEventListener('keydown', e => {
    if (e.code !== 'KeyB' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (visible) drink();
  });

  // ------------------------------------------------------------------ where a drink can be had
  function findSpot() {
    if (game.interior?.active && !game.interior.atBar) return null;
    if (car.agl > 3) return null;   // up on the wings (src/player/vehicle-air.js) nothing is poured
    const night = nightEventsNow(game);   // src/core/night-hours.js
    if (missions?.state?.ev) { const k = missions.state.ev.slot && missions.state.ev.slot.kind; if (k !== 'pub' && k !== 'leaf') return null; }   // a fare, a race, a delivery: no button in a timed run (the pub errand and the leaves keep it)
    const r = missions?.rave;
    if (r && r.live() && Math.hypot(car.x - r.site.x, car.z - r.site.z) < RAVE_R) return { id: 'rave', price: RAVE_PRICE, free: r.powered(), name: '', rave: true };
    let best = null, bd = Infinity;   // the nearest pub in reach: Monkey and Drunks share Piazza Sant'Anna, so the first one in the list is not always the one you stand at
    if (missions?.pubs) for (const v of missions.pubs.venues) {
      if (v.def.id === 'krust' && !game.interior?.atBar) continue;
      if (!pubServing(night,game.time?.hour,v.def.open)) continue;   // after dark at every pub, and by day at one that is open by then (the Taverna from 10, the Monkey...): walking up for a pint at 18 did nothing
      const id = v.def.id, dd = Math.hypot(car.x - v.door.x, car.z - v.door.z), ds = Math.hypot(car.x - v.slot.x, car.z - v.slot.z);
      if (dd >= (REACH[id] || DOOR_R) && ds >= ROAD_R) continue;
      if (Math.min(dd, ds) < bd) { bd = Math.min(dd, ds); best = v; }
    }
    if (!best) return null;
    const id = best.def.id, pk = perks[id];
    return { id: 'pub:' + id, free: !!(pk && pk.night === nightNo && pk.left > 0), perk: pk, ...pubPour(id) };
  }

  // ------------------------------------------------------------------ drinking
  function drink() {
    if (spot?.id === 'pub:krust' && !game.interior?.atBar) return;
    if (!visible || !spot || cool > 0 || game.state !== 'play') return;
    cool = COOL;
    if (units > MAX - 1 + 0.001) { toast(pick(CUT), pick(['Un tinni rugnu cchiù.', 'No more for you.']), true); return; }
    if (!spot.free) {
      if (!(garage.cash >= spot.price && garage.debit(spot.price) >= spot.price)) {
        let i = Math.floor(Math.random() * BROKE.length); if (i === lastBroke) i = (i + 1) % BROKE.length; lastBroke = i;
        toast(pick(['Sienza pìcciuli!', 'No money!']), pick(BROKE[i]), true); return;
      }
    }
    swayLeft = spot.id === 'pub:krust' ? 5 : Infinity;
    units += 1; count += 1; dispatchEvent(new CustomEvent('pd-drink', { detail: { id: spot.id, foot: !!car.onFoot } }));
    const n = Math.ceil(units), name = spot.id === 'rave' ? RAVE_DRINKS[(count - 1) % RAVE_DRINKS.length] : spot.name;
    let sub = drinkLine(n, pick);
    if (spot.free && spot.perk) spot.perk.left--;
    if (spot.free && noted !== spot.id) { noted = spot.id; sub = pick(spot.rave ? FREE : FREE_PUB); }
    toast(name + (n > 1 ? '  ×' + n : ''), sub);
    // Leaving an interior invalidates spot synchronously. Finish this round first.
    if (n >= MAX) dispatchEvent(new Event('pd-pass-out'));
  }

  // A drink offered by another player (src/online/online.js): no pub needed and nothing to pay here (the giver paid). Returns false when the stack is full.
  function gift(name) {
    if (game.state !== 'play') return false;
    if (units > MAX - 1 + 0.001) { toast(pick(CUT), pick(['Un tinni rugnu cchiù.', 'No more for you.']), true); return false; }
    swayLeft = Infinity;
    units += 1; count += 1;
    const n = Math.ceil(units);
    toast(name + (n > 1 ? '  ×' + n : ''), drinkLine(n, pick));
    if (n >= MAX) dispatchEvent(new Event('pd-pass-out'));
    return true;
  }

  function reset() { units = 0; shown = 0; count = 0; cool = 0; still = 0; noted = ''; visible = false; spot = null; for (const k in perks) delete perks[k]; dispatchEvent(new Event('pd-sober')); }
  addEventListener('pd-drunk-reset', reset);   // a teleport from the map or a jump to a start, and the way back to the menu: the drink stays behind (src/ui/ui.js, src/main.js)
  addEventListener('pd-woke-sober', () => { units = 0; shown = 0; count = 0; });   // passed out: the wake-up is sober (src/player/vehicle-events.js)

  // ------------------------------------------------------------------ per frame
  let resumed = false;
  document.addEventListener('visibilitychange', () => { resumed = true; });
  function update(dt, elapsed=dt) {
    if (resumed || document.hidden) elapsed=0;
    resumed=false;
    if (game.state === 'title') { if (units || shown || visible || Object.keys(perks).length) reset(); }
    const play = game.state === 'play';
    const dark = nightEventsNow(game);
    if (dark && !wasDark) nightNo++;   // a new night: the free drinks of the last one are used up
    wasDark = dark;
    const er = missions?.pubs?.errand?.state;   // an errand that has just been brought home (src/events/event-pubs.js finish(true) sets pay)
    if (er && er.phase === 'done' && er.pay > 0 && !paid.has(er)) { paid.add(er); const n = FREE_ROUND[er.venue.def.id]; if (n) perks[er.venue.def.id] = { night: nightNo, left: n }; }
    if (play) {
      if (swayLeft !== Infinity && elapsed > 0 && elapsed <= 1) swayLeft = Math.max(0, swayLeft - elapsed);
      clock += dt; cool = Math.max(0, cool - dt);
      if (units > 0) { units = wearOff(units,elapsed); if (units === 0) { toast(pick(GONE), pick(GONE_SUB)); count = 0; dispatchEvent(new Event('pd-sober')); } }
    }
    // the picture follows the stack gently, so a drink swells in over a couple of seconds and a wearing-off drifts away
    shown += (Math.min(1, Math.pow(units / MAX, 0.7)) - shown) * Math.min(1, dt * 0.9);
    // No wobble tail after the final glass or a coffee. Taper the last
    // three seconds of distortion too, including the shader's base ripple.
    shown=Math.min(shown,units*1.5,smooth(0, 2, swayLeft));
    // the button
    spot = play ? findSpot() : null;
    const v = spot ? Math.hypot(car.vx, car.vz) : 1e9;
    still = v < STILL ? still + dt : v >= GO ? 0 : still;
    const want = !!spot && still >= 0.4;
    if (want !== visible) { visible = want; box.classList.toggle('on', want); box.setAttribute('aria-hidden', want ? 'false' : 'true'); if (!want && !spot) noted = ''; }
    if (!visible) return;
    box.classList.toggle('wait', cool > 0);
    const price = spot.free ? pick(['Gratis', 'Free']) : '€ ' + spot.price, k = [lang(), spot.id, spot.free].join('~');
    if (k !== key) {
      key = k;
      elB.textContent = pick(['Vivi', 'Drink']);
      elS.textContent = spot.id === 'rave' ? price : spot.name + ' · ' + price;   // the place and the price: the button's word is the only one in a language
    }
  }

  // ------------------------------------------------------------------ the wobble: the camera's own frame, then the screen pass (src/main.js calls render instead of renderer.render)
  function apply(k, camera) {
    saved = false;
    sp.copy(camera.position); sq.copy(camera.quaternion); sf = camera.fov; saved = true;
    const a = calm ? 0.25 : 1, t = clock * (calm ? 0.6 : 1);
    const lurch = calm ? 0 : k * k * k * Math.sin(t * 1.35 + 0.4);   // only the stack of several drinks gets the quicker second beat
    const roll = a * k * (ROLL * (0.65 * Math.sin(t * 0.55) + 0.35 * Math.sin(t * 0.93 + 1.7)) + 0.03 * lurch);
    const yaw = a * k * (YAW * Math.sin(t * 0.37 + 0.6) + 0.02 * k * lurch);
    const pitch = a * k * PITCH * Math.sin(t * 0.47 + 2.2);
    camera.quaternion.multiply(qq.setFromEuler(ee.set(pitch, yaw, roll)));
    if (!calm) {
      camera.position.addScaledVector(rt.set(1, 0, 0).applyQuaternion(camera.quaternion), k * SIDE * Math.sin(t * 0.42 + 1));   // sideways across the view
      camera.fov = sf * (1 + k * ZOOM * Math.sin(t * 0.8));
      camera.updateProjectionMatrix();
    }
  }
  function restore(camera) {
    if (!saved) return;
    saved = false;
    camera.position.copy(sp); camera.quaternion.copy(sq);
    if (camera.fov !== sf) { camera.fov = sf; camera.updateProjectionMatrix(); }
  }

  // the copy of the picture and the full-screen pass, made at the first drink and dropped IDLE seconds after the last one wore off
  let post = null, idleAt = 0;
  const sz = new THREE.Vector2();
  function makeCopy(w, h) {   // holds what the canvas shows, tone mapped and in its colour space already, so the pass draws it back untouched
    const t = new THREE.FramebufferTexture(w, h);
    t.format = THREE.RGBFormat; t.internalFormat = 'RGB8';   // the canvas has no alpha (src/main.js, alpha: false): copying it into an RGBA texture is an invalid operation and left the copy, so the screen, black
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
    return t;
  }
  function makePost(w, h) {
    const copy = makeCopy(w, h);
    const uniforms = { tDiffuse: { value: copy }, uTime: { value: 0 }, uAspect: { value: 1.78 }, uWave: { value: 0 }, uBlur: { value: 0 }, uGhost: { value: 0 }, uVig: { value: 0 } };
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
    const scn = new THREE.Scene(); scn.add(quad);
    return { copy, uniforms, mat, quad, scn, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
  }
  // the screen pass's program, linked at load: a first drink would otherwise stall the frame for it. The material stays alive (the program stays cached) while the copy texture and the geometry go.
  let kept = null;
  function warm(renderer) { if (kept) return; try { const p = makePost(2, 2); renderer.compile(p.scn, p.cam); kept = p.mat; p.copy.dispose(); p.quad.geometry.dispose(); } catch (e) { /* the first drink will do it */ } }
  function dropPost() { idleAt = 0; if (!post) return; post.copy.dispose(); post.mat.dispose(); post.quad.geometry.dispose(); post = null; }
  const smooth = (e0, e1, x) => { const u = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return u * u * (3 - 2 * u); };

  // Draws the frame: the plain way when sober (nothing extra at all), through the target and the shader pass while drunk. Returns nothing.
  function render(renderer, scene, cam, skip, probe) {
    if (skip || game.state !== 'play' || shown <= 0.002) {
      if (post && shown <= 0.002) { const now = performance.now(); if (!idleAt) idleAt = now; else if (now - idleAt > IDLE * 1000) dropPost(); }
      renderer.render(scene, cam);
      return;
    }
    idleAt = 0;
    // a floor under the first drink so it reads at once, then the stack takes it to full
    const k = shown, fade = smooth(0, .1, units), lvl = (.5 + .5*k)*fade, t = clock * (calm ? 0.6 : 1);
    apply(k, cam);
    renderer.getDrawingBufferSize(sz);
    if (!post) post = makePost(sz.x, sz.y);
    else if (post.copy.image.width !== sz.x || post.copy.image.height !== sz.y) { post.copy.dispose(); post.copy = post.uniforms.tDiffuse.value = makeCopy(sz.x, sz.y); }
    // the blur comes in pulses: every few seconds the picture goes soft for a moment, more often and deeper with more drinks
    const wave = Math.sin(t * 0.8 + 0.7 * Math.sin(t * 0.23)), pulse = smooth(0.62 - 0.35 * k, 0.97, wave);
    const u = post.uniforms;
    u.uTime.value = t; u.uAspect.value = sz.x / sz.y;
    if (calm) { u.uWave.value = 0; u.uGhost.value = 0; u.uBlur.value = pulse * 0.0035 * lvl; u.uVig.value = 0; }
    else {
      u.uWave.value = lvl;
      u.uBlur.value = pulse * (0.004 * fade + 0.014 * k) + 0.0012 * k;
      u.uGhost.value = smooth(0.4, 0.75, k) * (0.45 + 0.55 * smooth(-0.2, 0.7, Math.sin(t * 0.37 + 2))) * (0.004 + 0.018 * k);   // double vision from about three drinks, coming and going
      u.uVig.value = 0.5 * k * k * (0.5 + 0.5 * pulse);
    }
    renderer.render(scene, cam);
    const start = probe && performance.now();
    restore(cam);
    renderer.copyFramebufferToTexture(post.copy);
    probe?.saveMain();
    renderer.render(post.scn, post.cam);
    probe?.post(start);
  }

  return { update, render, warm, reset, drink, gift, setUnits(n) { if (n > units) swayLeft = Infinity; units = Math.max(0, Math.min(MAX, n)); if (!units) shown=count=0; }, get price() { return spot?.free ? 0 : spot?.price ?? RAVE_PRICE; }, max: MAX, get full() { return units > MAX - 1 + 0.001; }, get units() { return units; }, get post() { return !!post; }, get level() { return shown; }, get spot() { return spot; }, get visible() { return visible; }, get cool() { return cool; } };
}

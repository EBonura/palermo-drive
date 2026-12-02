// The folk dancers of Piazza Bellini: every evening (from 19:00 to 01:00, window event 'pd-time' {hour, isNight, dusk}) a ring of twelve people dances a tarantella on the bare paving
// of the piazza, to the music of Radio Abbanniata's Bushwick Tarantella (Kevin MacLeod, CC BY 4.0, the same file as the radio's: assets/music/CREDITS.md), which plays from the ring.
// Nothing is made until the camera is within SPAWN_R metres of the piazza in the evening: then the ring is found (the largest bare patch of paving near the start spot, checked against the
// walkability mask of src/pedestrians.js and the solid props), twelve people of the cast are placed (the dancers' own types, DANCE_TYPES of assets/peds/sprites.js, drawn by the crowd's
// scripted instances: pedestrians.spawnDancer / dance) and the song is opened. All of it goes again when the camera is gone or the evening is over.
//
// The dance is a pure function of the song's playback position, so it keeps time with it. The tarantella is not at a steady tempo (it speeds up in steps, from about 138 to 156 beats
// a minute), so BEATS is the list of its beats measured from the file (onset detection and a dynamic-programming beat tracker, ffmpeg-decoded, 10 ms resolution). The clock runs by the frame
// and is eased towards the audio element's currentTime while it plays, so the dance goes on in time without sound (volume 0, autoplay refused, a slow download) and stays in time after a pause.
// 32 beats make one round of four phrases of eight (the first tracked beat is taken to be the first of a phrase). Every pose is a frame of the LPC source's own animations
// (tools/lpc/frames.mjs DANCE_FRAME): the walk cycle, and for the accents emote 3 (both arms up, a leap), spellcast 5 (both arms out) and 6 (both arms raised):
//   beats  0-8   the ring turns one way, 90 degrees, on the walk cycle: a leap with both arms up on the first beat, arms out on the 6th, arms raised on the 8th
//   beats  8-16  it stops (a leap on the 9th beat) and turns back the other way to where it began, walking, arms out on the 12th, arms raised on the 16th
//   beats 16-24  a leap, then everyone steps in to the middle facing it (walking), arms raised in the middle for two beats, then out again with the arms out
//   beats 24-32  the pairs (a man and a woman, side by side in the ring) swap places walking half a circle round each other, then arms out facing the middle, then two leaps
// The pairs have changed places by the end, so the next round starts with each dancer in the slot the partner had.
// Knocked over by the lapa (src/pedestrians.js collideDancers counts it for chaos like any pedestrian), a dancer flies, lies, gets up and walks back at 2.3 m/s to where the ring has got to by then,
// and joins the pattern at the beat the song is at; the rest of the ring dances on.
// Sound: an <audio> element through a gain and a stereo pan on a context of its own (like the pubs' songs, src/pubs.js): full within NEAR metres, nothing beyond FAR, scaled by the music volume
// of the Options, paused while the game is paused or the tab is hidden; the car radio is turned down by the same amount (radio.duckFor).
import * as THREE from 'three';
import { musicUrl, musicCross } from './music-url.js';
import { getRadio } from './radio.js';
import { onAudioRecover } from './audio-recover.js';

// the beats of bushwick-tarantella.m4a in hundredths of a second (494 of them; the file is 202.34 s long)
const BEATS = [10,54,98,140,183,226,271,315,361,401,441,482,524,565,605,647,687,728,771,814,858,900,943,985,1027,1069,1112,1153,1194,1234,1274,1315,1357,1399,1441,1482,1524,1564,1604,1644,1687,1729,1770,1808,1844,1886,1927,1966,2004,2042,2081,2123,2163,2204,2245,2286,2334,2377,2421,2465,2508,2550,2593,2637,2681,2724,2768,2811,2854,2896,2940,2983,3025,3067,3114,3156,3200,3243,3286,3329,3372,3415,3460,3502,3545,3589,3633,3675,3718,3764,3807,3850,3894,3936,3978,4023,4067,4109,4153,4196,4240,4282,4325,4369,4411,4453,4497,4542,4585,4629,4671,4715,4758,4801,4845,4888,4932,4975,5018,5060,5103,5147,5188,5232,5276,5318,5361,5403,5446,5489,5531,5574,5616,5658,5700,5740,5782,5828,5871,5912,5955,5997,6040,6081,6123,6165,6206,6250,6293,6334,6378,6419,6462,6508,6550,6592,6634,6676,6716,6760,6802,6844,6887,6928,6970,7011,7052,7092,7136,7179,7221,7263,7307,7347,7388,7430,7472,7513,7556,7598,7641,7681,7723,7765,7806,7850,7892,7934,7976,8017,8057,8101,8143,8184,8227,8269,8311,8352,8392,8433,8477,8520,8561,8603,8644,8687,8729,8773,8813,8854,8897,8938,8980,9022,9064,9105,9146,9189,9229,9273,9316,9356,9399,9440,9482,9521,9563,9606,9647,9688,9729,9768,9813,9853,9895,9936,9977,10019,10060,10101,10141,10183,10223,10266,10307,10349,10390,10430,10473,10513,10554,10594,10635,10675,10713,10755,10796,10835,10876,10916,10956,10996,11034,11076,11117,11157,11197,11237,11277,11317,11358,11397,11438,11478,11519,11558,11599,11639,11679,11718,11760,11801,11841,11881,11921,11961,11999,12041,12082,12122,12163,12202,12243,12282,12321,12363,12402,12443,12484,12524,12564,12604,12645,12684,12725,12764,12805,12845,12885,12926,12966,13005,13045,13086,13124,13166,13207,13247,13288,13327,13368,13407,13448,13488,13528,13568,13608,13649,13689,13729,13770,13809,13850,13890,13930,13970,14010,14050,14090,14130,14170,14210,14251,14291,14329,14368,14407,14446,14485,14524,14562,14602,14641,14680,14719,14758,14797,14835,14874,14914,14951,14989,15031,15069,15109,15147,15186,15225,15264,15303,15343,15381,15420,15459,15498,15536,15575,15617,15655,15694,15733,15772,15810,15849,15889,15927,15966,16005,16045,16083,16122,16161,16199,16237,16277,16317,16356,16395,16434,16473,16511,16550,16590,16628,16668,16706,16747,16785,16822,16862,16900,16940,16980,17018,17057,17096,17136,17175,17213,17252,17291,17329,17369,17406,17447,17486,17526,17564,17603,17642,17682,17719,17759,17797,17835,17875,17914,17953,17993,18031,18070,18108,18145,18184,18223,18261,18300,18338,18376,18413,18454,18492,18531,18568,18607,18644,18684,18723,18762,18799,18838,18877,18916,18953,18991,19030,19068,19107,19147,19184,19225,19268,19311,19353,19395,19437,19477,19517,19558,19599,19641,19682,19723,19764,19805,19847,19888,19929,19970,20012,20053,20094,20135,20176];
const BT = Float32Array.from(BEATS, v => v / 100), NB = BT.length;

const TAU = Math.PI * 2, N = 12, R0 = 3.6, R_IN = 2.0, TURN = Math.PI / 2;   // dancers, the ring's radius (so the spacing is 1.9 m), the middle's, how far the ring turns in a phrase
const SPAWN_R = 110, DROP_R = 150, NEAR = 10, FAR = 120, LOAD_R = 140;         // metres from the camera: the ring appears, goes; the song is full, silent; its file is asked for
const NEED = 6.2, SEARCH = 42;                                                   // the bare paving the ring needs round its middle, and how far from the start spot it is looked for
const PATTERN = 'UWWWWOWH' + 'UWWOWWWH' + 'UWWWHHOO' + 'WWWWOOUU';             // one letter a beat: U a leap, arms up; W the walk cycle; O arms out; H arms raised
const POSE_UP = 5, POSE_OUT = 6, POSE_HIGH = 7;                                  // the dancers' cells (POSE_UP, POSE_JUMP, POSE_SIDE of assets/peds/sprites.js: leap, arms out, arms raised)
const STATE = { DANCE: 0, FLY: 1, LIE: 2, GETUP: 3, BACK: 4 };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
const ease = u => 0.4 * u + 0.6 * smooth(u);   // a ring that has slowed at the ends of a phrase but is never quite standing
const rand = (a, b) => a + Math.random() * (b - a);

export function createDancers({ pedestrians, props, game, camera, anchor }) {
  const params = new URLSearchParams(location.search);
  if (params.get('dancers') === 'off' || !pedestrians.spawnDancer || !anchor) return { update() {} };
  const ids = new Int32Array(N), X = new Float32Array(N), Z = new Float32Array(N), TH = new Float32Array(N), ST = new Uint8Array(N), VX = new Float32Array(N), VZ = new Float32Array(N), VY = new Float32Array(N);
  const HOP = new Float32Array(N), ROLL = new Float32Array(N), RD = new Float32Array(N), TF = new Float32Array(N), TMR = new Float32Array(N), OX = new Float32Array(N), OZ = new Float32Array(N), PH = new Float32Array(N);
  const RX = new Float32Array(N), RZ = new Float32Array(N), hit = { nx: 0, nz: 0, vx: 0, vz: 0, vy: 0, tf: 0, rd: 1 };
  let active = false, evening = false, ring = null, tryT = 0, gateT = 0, par = 0, bias = 0, lastPar = 0, camD = 1e9;
  let vt = 0, bi = 0, manual = null, pulse = 0, glide = false, fresh = true;   // the song's clock, its beat pointer, a pulse fixed by a test, the beat now; glide: the dancers' places are not the ones of the last frame
  let px = 0, pz = 0;

  // ---- the evening
  const inEvening = h => h >= 19 || h < 1;
  const setHour = h => { if (Number.isFinite(h)) evening = inEvening(((h % 24) + 24) % 24); };
  if (game.time) setHour(game.time.hour);
  addEventListener('pd-time', e => setHour(e.detail && e.detail.hour));

  // ---- the beat the song is at, from its playback position (the table's last interval goes on at the pace of the one before it)
  function beatAt(t) {
    if (t < BT[0]) return (t - BT[0]) / (BT[1] - BT[0]);
    while (bi + 1 < NB && BT[bi + 1] <= t) bi++;
    while (bi > 0 && BT[bi] > t) bi--;
    const j = bi + 1 < NB ? bi + 1 : bi, i = bi + 1 < NB ? bi : bi - 1;
    return i + (t - BT[i]) / (BT[j] - BT[i]);
  }

  // ---- finding the ring: the middle of the largest bare patch of paving within SEARCH metres of the start spot
  const ringOk = (x, z, r) => {
    if (pedestrians.walkAt(x, z) !== 1) return false;
    for (let k = 0; k < 16; k++) { const a = k * TAU / 16, c = Math.cos(a), s = Math.sin(a); if (pedestrians.walkAt(x + c * r, z + s * r) !== 1 || pedestrians.walkAt(x + c * r * 0.5, z + s * r * 0.5) !== 1) return false; }
    return !(props && props.solidWithin && props.solidWithin(x, z, r));
  };
  function findRing() {
    if (pedestrians.walkAt(anchor[0], anchor[1]) === 0 && pedestrians.walkAt(anchor[0] + 6, anchor[1] - 6) === 0) return null;   // the mask round the spot is not drawn yet
    let best = null, bc = 0, bd = 1e9;
    for (let dz = -SEARCH; dz <= SEARCH; dz += 3) for (let dx = -SEARCH; dx <= SEARCH; dx += 3) {
      const x = anchor[0] + dx, z = anchor[1] + dz, d = Math.hypot(dx, dz); if (d > SEARCH || !ringOk(x, z, NEED)) continue;
      let c = NEED; while (c < 12 && ringOk(x, z, c + 0.5)) c += 0.5;
      if (c > bc + 0.01 || (Math.abs(c - bc) <= 0.01 && d < bd)) { best = [x, z]; bc = c; bd = d; }
    }
    if (!best) return null;
    for (let dz = -2; dz <= 2; dz += 1) for (let dx = -2; dx <= 2; dx += 1) {   // a metre either way: nearest to the middle of the clear patch
      const x = best[0] + dx, z = best[1] + dz; let c = NEED; if (!ringOk(x, z, NEED)) continue; while (c < 12 && ringOk(x, z, c + 0.5)) c += 0.5;
      if (c > bc + 0.01) { best = [x, z]; bc = c; }
    }
    return { x: best[0], z: best[1], clear: bc };
  }

  // ---- where the dance puts dancer d at beat c of the round (0..32) into px, pz
  function ringPos(d, c) {
    const h = d ^ par;
    if (c >= 24 && c < 28) {   // the pairs swap: both of a pair turn half a circle in the same direction about the middle of their two places, so they pass on opposite sides
      const h0 = h & ~1, a0 = h0 * TAU / N, a1 = (h0 + 1) * TAU / N, ax = Math.cos(a0) * R0, az = Math.sin(a0) * R0, bx = Math.cos(a1) * R0, bz = Math.sin(a1) * R0;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, dx = (h & 1 ? bx : ax) - mx, dz = (h & 1 ? bz : az) - mz;
      const ang = ((h0 >> 1) & 1 ? 1 : -1) * Math.PI * smooth((c - 24) / 4), ca = Math.cos(ang), sa = Math.sin(ang);
      px = ring.x + mx + dx * ca - dz * sa; pz = ring.z + mz + dx * sa + dz * ca; return;
    }
    let a = h * TAU / N, r = R0;
    if (c < 8) a += TURN * ease(c / 8);
    else if (c < 16) a += TURN * (1 - ease((c - 8) / 8));
    else if (c < 24) r = c < 20 ? R0 + (R_IN - R0) * smooth((c - 16) / 4) : c < 22 ? R_IN : R_IN + (R0 - R_IN) * smooth((c - 22) / 2);
    else a = (h ^ 1) * TAU / N;   // the swap is done: each stands in the place the partner had
    px = ring.x + Math.cos(a) * r; pz = ring.z + Math.sin(a) * r;
  }

  // ---- placing and taking away
  const men = [], women = [];
  function place() {
    for (const id of ['folk_m', 'folk_m2']) men.push(...pedestrians.variantsOf(id));
    for (const id of ['folk_w', 'folk_w2']) women.push(...pedestrians.variantsOf(id));
    if (men.length < N / 2 || women.length < N / 2) return false;
    for (let d = 0; d < N; d++) {
      ids[d] = pedestrians.spawnDancer(d & 1 ? women[d >> 1] : men[d >> 1]); if (ids[d] < 0) { for (let k = 0; k < d; k++) pedestrians.remove(ids[k]); return false; }
      ST[d] = STATE.DANCE; OX[d] = OZ[d] = 0; HOP[d] = ROLL[d] = 0; TH[d] = 0; PH[d] = 0;
    }
    return true;
  }
  function take() { for (let d = 0; d < N; d++) pedestrians.remove(ids[d]); }

  // ---- the song
  let el = null, ctx = null, gain = null, pan = null, lvl = 0, wantPlay = false, END = 202.34;
  const mv = () => Number.isFinite(game.settings && game.settings.musicVolume) ? game.settings.musicVolume : 0.5;
  function open() {
    if (el) return;
    el = new Audio(); el.preload = 'auto'; el.loop = true; el.setAttribute('playsinline', ''); if (musicCross) el.crossOrigin = 'anonymous'; el.src = musicUrl('bushwick-tarantella.m4a');
    el.addEventListener('loadedmetadata', () => { if (el && Number.isFinite(el.duration) && el.duration > 60) END = el.duration; });
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      const src = ctx.createMediaElementSource(el); gain = ctx.createGain(); gain.gain.value = 0; src.connect(gain);
      if (ctx.createStereoPanner) { pan = ctx.createStereoPanner(); gain.connect(pan); pan.connect(ctx.destination); } else gain.connect(ctx.destination);
    } catch (e) { gain = null; pan = null; }
  }
  function close() {
    if (!el) return;
    el.pause(); el.removeAttribute('src'); el.load(); el = null; gain = null; pan = null; wantPlay = false; lvl = 0; getRadio()?.duckFor?.(0); borrow(false);
  }
  // While the song is audible the radio is taken over as a pub's song takes it (src/pubs.js, src/radio.js takeover): the radio pauses on its track, the bar shows the tarantella, and
  // it goes on where it was once the ring is out of earshot (the owner, 2 Dec 2026: the dance overrides the radio as Terrorage does at Krust). One call per change.
  let taken = false;
  function borrow(on) {
    if (on === taken) return; taken = on;
    const r = getRadio(); if (!r) return;
    if (on) r.takeover?.({ label: 'Piazza Bellini', title: 'Bushwick Tarantella', artist: 'Kevin MacLeod', theme: 'metal', level: () => lvl }); else r.release?.();
  }
  const camV = new THREE.Vector3();
  function sound(dt, paused) {
    if (!active) { if (el) close(); return; }
    if (!el && camD < LOAD_R) open();
    if (!el) return;
    const d = camD, t = d <= NEAR ? 1 : d >= FAR ? 0 : (1 - (d - NEAR) / (FAR - NEAR)) ** 2;
    const on = game.state === 'play' && !paused && !document.hidden;
    lvl += ((on ? t : 0) - lvl) * Math.min(1, dt * 1.6);   // (a paused game stops the element below at once; the level is eased for when it goes on)
    if (lvl < 0.004 && !on) lvl = 0;
    if (on && t > 0.003 && !wantPlay) { wantPlay = true; ctx && ctx.resume && ctx.resume().catch(() => {}); const p = el.play(); if (p && p.catch) p.catch(() => { wantPlay = false; }); }   // refused before the first tap: asked again next time
    else if ((!on || t <= 0.003) && wantPlay) { wantPlay = false; el.pause(); }
    const v = lvl * mv() * 0.9;
    if (gain) {
      gain.gain.setTargetAtTime(v, ctx.currentTime, 0.08);
      if (pan) { camera.getWorldDirection(camV); const yaw = Math.atan2(camV.x, camV.z); pan.pan.value = clamp(Math.sin(Math.atan2(ring.x - camera.position.x, ring.z - camera.position.z) - yaw) * 0.55, -0.6, 0.6); }
    } else el.volume = clamp(v, 0, 1);
    getRadio()?.duckFor?.(lvl);
    borrow(taken ? lvl > 0.03 : lvl > 0.08);   // (the same thresholds as the pubs: no flicker at the edge of earshot)
  }
  onAudioRecover(() => { if (el && wantPlay && el.paused) el.play().catch(() => { wantPlay = false; }); });

  // ---- every frame
  let lastT = 0;
  function update(dt) {
    dt = Math.min(dt, 0.05);
    const paused = game.state === 'pause';
    camD = ring ? Math.hypot(camera.position.x - ring.x, camera.position.z - ring.z) : Math.hypot(camera.position.x - anchor[0], camera.position.z - anchor[1]);
    gateT -= dt;
    if (gateT <= 0) {   // twice a second: is anyone near, in the evening?
      gateT = 0.5;
      const near = Math.hypot(camera.position.x - anchor[0], camera.position.z - anchor[1]);
      if (active && (!evening || near > DROP_R)) { take(); active = false; }
      else if (!active && evening && near < SPAWN_R && (tryT -= 0.5) <= 0) {
        tryT = 1.5;
        if (!ring) ring = findRing();
        if (ring && place()) { active = true; fresh = true; }
      }
    }
    sound(dt, paused);
    if (!active || paused) return;
    // the clock: by the frame, eased to the audio element while it plays
    if (manual === null) {
      vt += dt;
      if (el && !el.paused && !el.seeking && el.readyState >= 2) { const df = el.currentTime - vt; if (Math.abs(df) > 0.4) vt = el.currentTime; else vt += df * Math.min(1, 4 * dt); }
      if (vt >= END) vt -= END;
    }
    const wrapped = manual === null && vt < lastT - 60; lastT = vt;
    pulse = manual !== null ? manual : beatAt(vt);
    const k = Math.floor(pulse / 32), c = pulse - k * 32;
    if (wrapped) { bias = (lastPar ^ (k & 1)) & 1; glide = true; }   // the song began again: the round restarts at its beginning, from the places the dancers are in
    par = (k + bias) & 1; lastPar = par;
    const bi2 = Math.floor(c), f = c - bi2, ch = PATTERN.charCodeAt(bi2 & 31);
    const ex = Math.exp(-5 * dt);
    for (let d = 0; d < N; d++) {
      ringPos(d, c); const tx = px, tz = pz;
      if (fresh) { OX[d] = OZ[d] = 0; } else if (glide) { OX[d] += RX[d] - tx; OZ[d] += RZ[d] - tz; }   // the places moved at once (the song looped): glide over from the old ones
      RX[d] = tx; RZ[d] = tz;
      let pose = 0, lift = 0, th = TH[d], down = false, roll = 0, st = ST[d];
      if (pedestrians.takeHit(ids[d], hit) && (st === STATE.DANCE || st === STATE.BACK)) {   // knocked over: flies like the crowd
        ST[d] = st = STATE.FLY; TMR[d] = 0; VX[d] = hit.vx; VZ[d] = hit.vz; VY[d] = hit.vy; TF[d] = hit.tf; RD[d] = hit.rd; ROLL[d] = 0; HOP[d] = 0.05;
      }
      if (st === STATE.DANCE) {
        OX[d] *= ex; OZ[d] *= ex;
        X[d] = tx + OX[d]; Z[d] = tz + OZ[d];
        // which way it faces: along its way in the turns and the swap, to the middle everywhere else
        if (c < 16 || (c >= 24 && c < 28)) {
          const keep = px, keepz = pz; ringPos(d, c + 0.03); const mx = px - tx, mz = pz - tz; px = keep; pz = keepz;
          if (mx * mx + mz * mz > 1e-6) th = Math.atan2(mx, mz);
        } else th = Math.atan2(ring.x - X[d], ring.z - Z[d]);
        if (ch === 85) { pose = POSE_UP; lift = 0.24 * Math.sin(Math.PI * f); }
        else if (ch === 79) { pose = POSE_OUT; lift = 0.07 * Math.sin(Math.PI * f); }
        else if (ch === 72) { pose = POSE_HIGH; lift = 0.07 * Math.sin(Math.PI * f); }
        else pose = 1 + ((Math.floor(c * 2) + (d & 1) * 2) & 3);   // the walk cycle, two steps a beat; the women a step behind the men
        PH[d] = 0;
      } else if (st === STATE.FLY) {
        TMR[d] += dt; const nx = X[d] + VX[d] * dt, nz = Z[d] + VZ[d] * dt;
        if (pedestrians.walkAt(nx, nz) > 0) { X[d] = nx; Z[d] = nz; } else { VX[d] *= -0.2; VZ[d] *= -0.2; }
        VY[d] -= 12 * dt; HOP[d] += VY[d] * dt; const kk = Math.exp(-0.8 * dt); VX[d] *= kk; VZ[d] *= kk;
        ROLL[d] = RD[d] * Math.PI * (0.5 + 2 * Math.max(1, Math.round(1 + 1.5 * TF[d]))) * Math.min(1, TMR[d] / Math.max(0.2, TF[d]));
        if (HOP[d] <= 0) { HOP[d] = 0; if (VY[d] < -2) { VY[d] = -VY[d] * 0.3; VX[d] *= 0.5; VZ[d] *= 0.5; } else { ST[d] = STATE.LIE; TMR[d] = rand(1.4, 2.4); ROLL[d] = RD[d] * Math.PI / 2; } }
        pose = 1; down = true; lift = HOP[d]; roll = ROLL[d];
      } else if (st === STATE.LIE) {
        TMR[d] -= dt; const kk = Math.exp(-5 * dt); VX[d] *= kk; VZ[d] *= kk; const nx = X[d] + VX[d] * dt, nz = Z[d] + VZ[d] * dt; if (pedestrians.walkAt(nx, nz) > 0) { X[d] = nx; Z[d] = nz; }
        if (TMR[d] <= 0) { ST[d] = STATE.GETUP; TMR[d] = 0; }
        pose = 0; down = true; roll = ROLL[d];
      } else if (st === STATE.GETUP) {
        TMR[d] += dt; const u = Math.min(1, TMR[d] / 0.45); ROLL[d] = RD[d] * Math.PI / 2 * (1 - u * u); HOP[d] = 0.25 * Math.sin(Math.PI * u);
        if (u >= 1) { ST[d] = STATE.BACK; ROLL[d] = 0; HOP[d] = 0; }
        pose = 0; down = true; lift = HOP[d]; roll = ROLL[d];
      } else {   // walking back to where the ring has got to; when it is within a step it is in the pattern again, the little that is left of the gap eased away
        const dx = tx - X[d], dz = tz - Z[d], dist = Math.hypot(dx, dz), step = 2.3 * dt;
        if (dist <= step + 0.3) { ST[d] = STATE.DANCE; OX[d] = X[d] - tx; OZ[d] = Z[d] - tz; X[d] = tx + OX[d]; Z[d] = tz + OZ[d]; th = Math.atan2(ring.x - X[d], ring.z - Z[d]); }
        else { X[d] += dx / dist * step; Z[d] += dz / dist * step; th = Math.atan2(dx, dz); PH[d] += step / 1.2; }
        pose = 1 + (Math.floor(PH[d] * 4) & 3);
      }
      TH[d] = th;
      pedestrians.dance(ids[d], X[d], Z[d], th, pose, lift, roll, down);
    }
    glide = fresh = false;
  }
  if (params.has('debug')) window.__dancers = {
    state: () => ({ active, evening, ring, pulse, vt, par, camD, audio: !!el, paused: el ? el.paused : null, t: el ? el.currentTime : null, lvl }),
    setPulse: p => { manual = p; }, free: () => { manual = null; }, ids, X, Z, ST, hit: d => { for (let q = 0; q < N; q++) if (ids[q] === d) { return q; } return -1; },
    beatAt: t => beatAt(t), BT, setEvening: b => { evening = b; },
  };
  return { update };
}

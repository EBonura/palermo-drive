// The moments between the main menu and what its cards open. Each is drawn on an 844 x 390 stage laid over the whole screen, as a function of time; `run` (the card's own action)
// happens while the stage covers the screen. Times are milliseconds of the drawing; FAST plays them quicker. Nothing here holds state: when the stage is gone, so is the animation.
const W = 844, H = 390, FAST = 1.4;
const cl = t => Math.max(0, Math.min(1, t)), P = (t, a, b) => cl((t - a) / (b - a));
const out = t => 1 - Math.pow(1 - t, 3), io = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), back = t => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
const mix = (a, b, t) => a + (b - a) * t;
const box = (x, y, w, h, css) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${css}"></div>`;
const layer = (html, css = '') => `<div style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;${css}">${html}</div>`;
const letters = (txt, t, at, y, size) => layer([...txt.replace(/ /g, '\u00a0')].map((c, i) => { const p = P(t, at + i * 45, at + i * 45 + 260), e = back(p); return `<span style="display:inline-block;opacity:${cl(p * 3)};transform:translateY(${-60 * (1 - e)}px) scale(${mix(2.4, 1, out(p))}) rotate(${(i % 2 ? 8 : -8) * (1 - out(p))}deg);text-shadow:3px 3px 0 #f48fbc,6px 6px 0 #140c11">${c}</span>`; }).join(''), `top:${y}px;height:auto;display:flex;justify-content:center;font-size:${size}px;line-height:1;text-transform:uppercase`);
const shake = (html, t, at, amp) => { const p = P(t, at, at + 250); return p <= 0 || p >= 1 ? html : layer(html, `transform:translate(${Math.sin(t / 17) * amp * (1 - p) * .5}px,${Math.cos(t / 13) * amp * (1 - p)}px)`); };

function sunset(t) {
  let a = box(-138, -360, 1120, 1120, 'border-radius:50%;background:linear-gradient(#ffd98a 30%,#ff9a76 52%,#f48fbc 68%,#7a2a62 90%)');
  for (let i = 0; i < 7; i++) a += box(0, 272 + i * i * 2 + i * 11, W, (2 + i * 2.6) * P(t, 500 + i * 35, 750 + i * 35), 'background:#2a0f2c');
  const up = out(P(t, 500, 850)), ink = 'background:#140c11';
  for (const [x, w, h] of [[0, 60, 40], [70, 46, 70], [140, 90, 34], [620, 70, 48], [705, 40, 96], [760, 90, 38]]) a += box(x, H - h * up, w, h, ink);
  for (const [x, k] of [[104, 1], [220, .7], [640, .8], [736, 1.1]]) { const h = (k < 1 ? 150 * k : 140 * k) * up; a += box(x, H - h, 5, h, ink); for (let j = 0; j < 7; j++) a += box(x + 2, H - h, 46 * k * up, 7, `transform-origin:0 50%;transform:rotate(${-175 + j * 28}deg);border-radius:0 100% 0 100%;${ink}`); }
  const d = up * 100;   // the dome
  return a + box(332, H - d * .45, 180, d * .45, ink) + box(377, H - d, 90, d * .56, `border-radius:45px 45px 0 0;${ink}`) + box(419, H - d - 18 * up, 6, 20 * up, ink);
}
// Amunì: the sun of the logo swallows the screen, the pink band and the word slam in, a rush, a pink flash into the start map
function amuni(t, r) {
  if (t >= 1850) return box(0, 0, W, H, `background:#ffe3ef;opacity:${1 - P(t, 1850, 2150)}`);
  if (t < 700) { const g = io(P(t, 250, 700)), R = mix(20, 560, g), cx = mix(r.x + r.w / 2, 422, g), cy = mix(r.y + r.h / 2, 200, g); return t < 250 ? '' : box(cx - R, cy - R, 2 * R, 2 * R, 'border-radius:50%;background:linear-gradient(#ffd98a 25%,#ff9a76 50%,#f48fbc 70%,#7a2a62)'); }
  const rush = Math.pow(P(t, 1250, 1850), 3);
  let b = layer(sunset(t), `transform-origin:50% 75%;transform:scale(${1 + 1.4 * rush})`);
  for (let i = 0; i < 44; i++) { const a = i * 2.39996, v = ((t * (.9 + (i % 5) * .22) + i * 197) % 900) / 900, R = 90 + v * v * 520; b += box(422 + Math.cos(a) * R, 215 + Math.sin(a) * R * .62, 20 + 110 * v, 1.5 + 2 * v, `transform-origin:0 50%;transform:rotate(${Math.atan2(Math.sin(a) * .62, Math.cos(a))}rad);background:linear-gradient(90deg,transparent,#fff);opacity:${v * P(t, 800, 1100)}`); }
  const s = out(P(t, 700, 940)), gone = Math.pow(P(t, 1580, 1830), 2);
  b += box(-60 - 964 * (1 - s) + 1000 * gone, 72, 964, 118, 'background:#f48fbc;transform:skewY(-5deg);box-shadow:0 -6px 0 #140c11,0 14px 30px rgba(20,8,16,.45)');
  b += box(-60 + 964 * (1 - s) - 1000 * gone, 190, 964, 22, 'background:#140c11;transform:skewY(-5deg)');
  b += layer(letters('Amunì!', t, 800, 76, 108), `transform:translateX(${1100 * gone}px) skewY(-5deg)`);
  return layer(shake(b, t, 1080, 7), 'overflow:hidden') + box(0, 0, W, H, `background:#ffe3ef;opacity:${P(t, 1720, 1850)}`);
}
// Garage: the roller shutter drops, dust, and goes up on the garage
function garage(t) {
  const d = P(t, 100, 480), fall = d < .7 ? Math.pow(d / .7, 2) : 1 - Math.sin((d - .7) / .3 * Math.PI) * .06, up = io(P(t, 800, 1250));
  const y = -H + H * fall - H * up;
  let a = layer(layer('GARAGE', `top:150px;height:auto;text-align:center;font-size:76px;text-shadow:4px 4px 0 #140c11`) + box(0, H - 14, W, 14, 'background:#140c11'), `transform:translateY(${y}px);background:repeating-linear-gradient(#5d6a58 0 22px,#3d473a 22px 26px)`);
  const p = P(t, 400, 850);
  if (p > 0 && p < 1) for (let i = 0; i < 14; i++) { const s = (i / 13 - .5) * 2, R = (6 + (i % 3) * 5) * (1 + p); a += box(422 + s * 420 * (.4 + .6 * out(p)) - R, H - 8 - R - 18 * out(p), 2 * R, 2 * R, `border-radius:50%;background:rgba(230,215,200,${.55 * (1 - p)})`); }
  return shake(a, t, 400, 6);
}
// Autista (the mockup's moment): the card grows, the two beside hop off, yours jumps onto the turntable, "U tò look"
const crew = [];   // three drivers as pictures: yours in the middle (made when the menu opens)
export async function readyCrew(mine) {
  try {
    const dc = await import('./driver-compose.js'); await dc.loadManifest();
    const specs = [dc.randomSpec(), mine || dc.defaultSpec(), dc.randomSpec()];
    for (let k = 0; k < 3; k++) {
      if (k !== 1 && crew[k]) continue;
      const f = (await dc.compose(specs[k])).idle.front, c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'), im = g.createImageData(64, 64); im.data.set(f); g.putImageData(im, 0, 0); crew[k] = c.toDataURL();
    }
  } catch (e) { /* the plain card grows instead */ }
}
const sprite = (src, cx, bottom, k, o = 1, sx = 1, sy = 1) => `<img src="${src}" style="position:absolute;image-rendering:pixelated;width:${64 * k}px;height:${64 * k}px;left:${cx - 32 * k}px;top:${bottom - 61 * k}px;opacity:${o};transform-origin:50% 95%;transform:scale(${sx},${sy})">`;
function autista(t, r) {
  const g = out(P(t, 60, 420)), gone = P(t, 1350, 1600), e = io(g);
  let a = box(mix(r.x, 0, e), mix(r.y, 0, e), mix(r.w, W, e), mix(r.h, H, e), 'background:radial-gradient(ellipse at 50% 80%,#5a2b44,#1a1016 75%)');
  if (crew.length === 3 && crew.every(Boolean)) {
    const away = P(t, 500, 900), j = P(t, 500, 950), jump = Math.sin(Math.PI * j);
    a += box(312, 318, 220, 40, `border-radius:50%;background:#3b2c35;box-shadow:inset 0 0 0 5px #e8c64a;opacity:${g}`);
    for (const [src, x, to, dir] of [[crew[0], 200, 222, -1], [crew[2], 640, 622, 1]]) a += sprite(src, mix(x, to, g) + dir * 420 * io(away), 340 - 70 * Math.sin(Math.PI * away), mix(1.8, 3, g), 1 - away * away);
    a += sprite(crew[1], 422, mix(340, 338, io(j)) - 130 * jump, mix(3, 4.4, io(j)), 1, 1 - .08 * jump, 1 + .14 * jump);
  }
  if (t > 950) a += letters('U tò look', t, 950, 16, 56);
  return layer(a, `opacity:${1 - gone}`);
}
// Missioni: the card grows, the count runs up and flies to the top
function missions(t, r) {
  const g = io(P(t, 60, 420)), fly = io(P(t, 800, 1100)), n = Math.round(r.done * out(P(t, 350, 750))), pop = 1 + .18 * Math.sin(Math.PI * P(t, 750, 900));
  let a = box(mix(r.x, 0, g), mix(r.y, 0, g), mix(r.w, W, g), mix(r.h, H, g), 'background:radial-gradient(circle,#4a1f37,#1a1016 70%)');
  if (t > 300) a += layer(letters(r.name, t, 300, 90, 56) + `<div style="position:absolute;left:0;width:${W}px;top:170px;text-align:center;font-size:76px;transform:scale(${pop})">${n} / ${r.total}</div>`, `transform-origin:50% 0;transform:translateY(${-90 * fly}px) scale(${1 - .55 * fly})`);
  return layer(a, `opacity:${1 - P(t, 1150, 1400)}`);
}
const KINDS = {
  drive: { draw: amuni, at: 1850, end: 2150 },
  garage: { draw: garage, at: 700, end: 1250 },
  welDriver: { draw: autista, at: 1300, end: 1600 },
  missions: { draw: missions, at: 1100, end: 1400 },
};
const SLIDE = { options: 'translateX(100%)', credits: 'translateY(100%)' };

let busy = false;
// the 844 x 390 stage of the drawings, laid over the whole screen; toCard gives an element's box in the stage's own units
function makeStage(ui) {
  const stage = document.createElement('div'), box0 = ui.getBoundingClientRect(), s = Math.max(box0.width / W, box0.height / H);
  const ox = (box0.width - W * s) / 2, oy = (box0.height - H * s) / 2, k1 = box0.width / ui.offsetWidth || 1;   // the interface may be laid out on a scaled virtual screen (src/viewport.js)
  stage.style.cssText = `position:absolute;left:${ox / k1}px;top:${oy / k1}px;width:${W}px;height:${H}px;transform-origin:0 0;transform:scale(${s / k1});z-index:60;font-family:var(--pd-race);color:#fff9f6;pointer-events:auto`;
  ui.append(stage);
  const toCard = el => {
    if (!el) return { done: 0, total: 0, name: '', x: W / 2, y: H / 2, w: 0, h: 0 };
    const r = el.getBoundingClientRect(), counts = (el.querySelector('small')?.textContent || '').match(/\d+/g) || [0, 0];
    return { done: +counts[0], total: +counts[1], name: el.querySelector('.pd-hname')?.textContent || '', x: (r.left - box0.left - ox) / s, y: (r.top - box0.top - oy) / s, w: r.width / s, h: r.height / s };
  };
  return { stage, toCard };
}
export function menuAnim(ui, name, el, run, screenOf) {
  if (busy) return true;   // a second tap while it plays is not a second action
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (SLIDE[name]) { run(); screenOf(name)?.animate([{ transform: SLIDE[name] }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' }); return true; }
  const k = KINDS[name]; if (!k) return false;
  busy = true;
  const { stage, toCard } = makeStage(ui), card = toCard(el);
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(.93)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 230 });
  let t0 = null, done = false, wait = false;
  const finish = () => { stage.remove(); busy = false; };
  const act = () => {
    if (done) return; done = true;
    try { const p = run(); if (p?.then) { wait = true; const go = () => { wait = false; t0 = null; }; p.then(go, go); } } catch (e) { console.warn(e); }
  };
  const step = now => {
    if (!busy) return;
    if (wait) return requestAnimationFrame(step);   // the screen under the stage is still being made ready
    if (t0 === null) t0 = done ? now - k.at / FAST : now;
    const t = (now - t0) * FAST;
    if (t >= k.at && !done) { stage.innerHTML = k.draw(k.at, card); act(); t0 = null; return requestAnimationFrame(step); }   // opening may cost a long frame: the rest plays after it
    if (t >= k.end) return finish();
    stage.innerHTML = k.draw(t, card);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  setTimeout(() => { if (busy && stage.isConnected) { act(); finish(); } }, 6000);   // a hidden page draws no frames
  return true;
}

// Back to the menu. `run` shows the menu; `card()` is the card the screen came from; `screen` is the screen being left.
// The Garage's shutter comes down and goes up on the menu. Every other screen shrinks back into its button, quickly; `scene` is the canvas to take along when the screen is drawn in 3D.
const SHRINK_MS = 190;
export function menuExit(ui, name, run, card, screen, scene) {
  if (busy) return true;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (name !== 'garage') { shrink(run, card, screen, name === 'welDriver' ? scene : null); return true; }
  const k = KINDS.garage;
  busy = true;
  const { stage, toCard } = makeStage(ui), speed = FAST * 1.35;
  let t0 = null, done = false, wait = false;
  const finish = () => { stage.remove(); busy = false; };
  const act = () => {
    if (done) return; done = true;
    const after = () => { wait = false; t0 = null; };
    try { const p = run(); if (p?.then) { wait = true; p.then(after, after); } else after(); } catch (e) { console.warn(e); }
  };
  const step = now => {   // forwards: the shutter drops over the Garage and rises on the menu
    if (!busy) return;
    if (wait) return requestAnimationFrame(step);
    if (t0 === null) t0 = now;
    const t = (now - t0) * speed, r = toCard(null);
    if (t >= k.at && !done) { stage.innerHTML = k.draw(k.at, r); act(); return requestAnimationFrame(step); }
    const at = done ? k.at + t : t;
    if (at >= k.end) return finish();
    stage.innerHTML = k.draw(at, r);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  setTimeout(() => { if (busy && stage.isConnected) { act(); finish(); } }, 6000);
  return true;
}
// A picture of the screen being left (its canvases and, for a 3D one, the scene behind) is laid over the menu and shrunk into the button.
function shrink(run, card, screen, scene) {
  busy = true;
  // the next frame, so that the 3D canvas still holds the picture the game has just drawn
  requestAnimationFrame(() => {
    const wrap = document.createElement('div');
    wrap.inert = true;
    wrap.style.cssText = 'position:absolute;inset:0;z-index:60;overflow:hidden;pointer-events:none;background:' + (scene ? '#1a1016' : 'rgba(26,16,22,.94)');
    if (scene) {
      const shot = document.createElement('canvas'); shot.width = scene.width; shot.height = scene.height;
      shot.getContext('2d').drawImage(scene, 0, 0);
      shot.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%';
      wrap.append(shot);
    }
    const copy = screen.cloneNode(true), to = copy.querySelectorAll('canvas');
    screen.querySelectorAll('canvas').forEach((c, i) => { if (c.width && c.height) to[i].getContext('2d')?.drawImage(c, 0, 0); });
    for (const n of copy.querySelectorAll('*')) for (const a of ['id', 'data-nav']) n.removeAttribute(a);
    const scrolled = [...screen.querySelectorAll('*')].map((n, i) => [i, n.scrollTop]).filter(x => x[1]);
    for (const n of [copy, ...copy.querySelectorAll('*')]) { n.style.animation = 'none'; n.style.transition = 'none'; }   // a copy must not play the screen's entrance again
    wrap.append(copy);
    const parent = screen.parentNode;
    const end = () => { wrap.remove(); busy = false; };
    screen.style.transition = 'none';   // the copy is the way out: the screen itself goes at once, no fade of its own underneath
    try { run(); } catch (e) { console.warn(e); }
    setTimeout(() => { screen.style.transition = ''; }, 400);
    parent.append(wrap);
    const all = copy.querySelectorAll('*');
    for (const [i, y] of scrolled) all[i].scrollTop = y;
    const box = wrap.getBoundingClientRect(), r = card()?.getBoundingClientRect(), k = box.width / wrap.offsetWidth || 1;
    const to2 = r && box.width ? `translate(${(r.left - box.left) / k}px,${(r.top - box.top) / k}px) scale(${r.width / box.width},${r.height / box.height})` : 'scale(.2)';
    wrap.style.transformOrigin = '0 0';
    const a = wrap.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .6 }, { transform: to2, opacity: 0 }], { duration: SHRINK_MS, easing: 'cubic-bezier(.5,0,.75,.6)', fill: 'forwards' });
    a.onfinish = a.oncancel = () => { end(); card()?.animate([{ transform: 'scale(1.06)' }, { transform: 'none' }], { duration: 120 }); };
    setTimeout(() => { if (wrap.isConnected) end(); }, 1500);
  });
}

// The small moves inside a screen (a step, a tab, a section, a list): what comes in slides the last few pixels and fades up. `translate` leaves an element's own transform alone.
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export function slideIn(els, dx = 0, dy = 0, stagger = 0) {
  if (calm()) return;
  [...els].filter(Boolean).forEach((el, i) => el.animate([{ opacity: 0, translate: `${dx}px ${dy}px` }, { opacity: 1, translate: '0 0' }],
    { duration: 240, delay: Math.min(i, 8) * stagger, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
}
// A copy of what is about to be replaced, which slides off over what replaced it. Make it before the repaint; the call it returns plays it. It answers to no tap and no search.
export function goingOut(el) {
  if (calm()) return () => {};
  const copy = el.cloneNode(true);
  for (const n of [copy, ...copy.querySelectorAll('*')]) for (const a of ['id', 'data-nav']) n.removeAttribute(a);
  copy.style.pointerEvents = 'none'; copy.inert = true;
  return (dx = 0) => {
    el.after(copy);
    const a = copy.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: `${dx}px 0` }], { duration: 200, easing: 'ease-out', fill: 'forwards' });
    a.onfinish = a.oncancel = () => copy.remove(); setTimeout(() => copy.remove(), 1000);
  };
}

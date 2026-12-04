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
// the other cards: the card grows over the screen under its name, then clears
const grow = (word, bg) => (t, r) => {
  const g = io(P(t, 60, 420)), gone = P(t, 640, 900);
  return layer(box(mix(r.x, 0, g), mix(r.y, 0, g), mix(r.w, W, g), mix(r.h, H, g), `border-radius:${4 * (1 - g)}px;background:${bg};box-shadow:0 0 0 ${1.5 * (1 - g)}px #f48fbc`) + (t > 260 ? letters(word || r.name, t, 260, 150, 70) : ''), `opacity:${1 - gone}`);
};
const KINDS = {
  drive: { draw: amuni, at: 1850, end: 2150 },
  garage: { draw: garage, at: 700, end: 1250 },
  welDriver: { draw: grow('U tò look', 'url(assets/ui/menu/autista.jpg) center/cover'), at: 520, end: 900 },
  missions: { draw: grow('', 'url(assets/ui/menu/missioni.jpg) center/cover'), at: 520, end: 900 },
};
const SLIDE = { options: 'translateX(100%)', credits: 'translateY(100%)' };

let busy = false;
export function menuAnim(ui, name, el, run, screenOf) {
  if (busy) return true;   // a second tap while it plays is not a second action
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (SLIDE[name]) { run(); screenOf(name)?.animate([{ transform: SLIDE[name] }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' }); return true; }
  const k = KINDS[name]; if (!k) return false;
  busy = true;
  const stage = document.createElement('div'), r = el.getBoundingClientRect(), box0 = ui.getBoundingClientRect(), s = Math.max(box0.width / W, box0.height / H);
  const ox = (box0.width - W * s) / 2, oy = (box0.height - H * s) / 2;
  stage.style.cssText = `position:absolute;left:${ox}px;top:${oy}px;width:${W}px;height:${H}px;transform-origin:0 0;transform:scale(${s});z-index:60;font-family:var(--pd-race);color:#fff9f6;pointer-events:auto`;
  ui.append(stage);
  const k1 = box0.width / ui.offsetWidth || 1;   // the interface may be laid out on a scaled virtual screen (src/viewport.js)
  stage.style.left = ox / k1 + 'px'; stage.style.top = oy / k1 + 'px'; stage.style.transform = `scale(${s / k1})`;
  const card = { name: el.querySelector('.pd-hname')?.textContent || '', x: (r.left - box0.left - ox) / s, y: (r.top - box0.top - oy) / s, w: r.width / s, h: r.height / s };
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(.93)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 230 });
  let t0 = null, done = false;
  const finish = () => { stage.remove(); busy = false; };
  const act = () => { if (!done) { done = true; try { run(); } catch (e) { console.warn(e); } } };
  const step = now => {
    if (!busy) return;
    if (t0 === null) t0 = now;
    const t = (now - t0) * FAST;
    if (t >= k.at && !done) { act(); t0 = now - k.at / FAST; stage.innerHTML = k.draw(k.at, card); return requestAnimationFrame(step); }   // opening may cost a long frame: the rest plays after it
    if (t >= k.end) return finish();
    stage.innerHTML = k.draw(t, card);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  setTimeout(() => { if (busy && stage.isConnected) { act(); finish(); } }, 6000);   // a hidden page draws no frames
  return true;
}

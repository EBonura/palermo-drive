// The Garage screen, in two steps (and a side room for the driver). Owned by the driving work; src/ui.js (the shell) mounts it into its 'garage' screen and forwards enter/leave,
// the language and the Back key (garageUI.back()). The place itself (workshop, turntable, camera, lights) is src/garage-scene.js: this file only
// tells it which look to show and where to look.
//   Step 1  BASE: pick one of the bases (lape, scooters, the hatchback) with its description and handling bars, a live 3D view, the price when locked.
//   Step 2  CUSTOMISE: one tab per category (colour, wheels, stance, trim, exhaust, spoiler, neon, stickers, horn, extras), only what fits that base.
//           Hovering or focusing an option previews it on the model; clicking an owned option fits it, clicking a new one asks to buy it.
//   Driver  "Il tuo autista" (from step 1): make the person who drives the lapa, from the Universal LPC layers (src/driver-compose.js, loaded when the screen opens); src/driver.js keeps and shows it.
// Every base keeps its own setup (src/garage.js). Money comes from fares ("Turisti affamati" credits src/garage.js).
// Test links: ?ui=garage&gveh=vespa&gstep=2&gcat=neon&gfix (still camera) &gnight / &gday (the workshop's light); &gstep=driver&gtab=clothes opens the driver screen (&gdrv=rnd: a random driver)
import { Component, createElement, setPressed, setText } from '../ui/components.js';
import { vp } from '../viewport.js';
import { driver } from './driver.js';
import { garage, LIVERIES, PALETTE, categoriesFor, partOpts, partById, vehicleById, customLivery, parseLivery, cleanName, readName, writeName, writeOffline } from './garage.js';
export { cleanName, readName, writeName, writeOffline } from './garage.js';
import { sfx } from '../sfx.js';
import { formatWallet } from '../wallet-hud.js';
import { VEHICLE_FAMILIES, RIM_PROFILES } from './parametric-vehicles.js';
import { APPEARANCE_DATA } from './appearance-engine.js';

const S = {
  pick: ['Scegli il mezzo', 'Choose your ride'], custom: ['Personalizza', 'Customise'], step: ['Passo', 'Step'],
  speed: ['Velocità', 'Speed'], accel: ['Accelerazione', 'Accel'], grip: ['Tenuta', 'Grip'],
  back: ['Arrieri', 'Back'], vehicles: ['Mezzi', 'Vehicles'], next: ['Personalizza', 'Customise'], done: ['Fatto', 'Done'],
  buy: ['Compra', 'Buy'], need: ['Servono altri', 'Need'], bought: ['Comprato!', 'Bought!'],
  stock: ['Di serie', 'Stock'], mine: ['Tuo', 'Owned'], inUse: ['In uso', 'In use'], none: ['Nessuno', 'None'],
  livery: ['Livrea', 'Livery'], body: ['Carrozzeria', 'Body colour'], trim: ['Dettagli', 'Details'], auto: ['Originale', 'Original'],
  earn: ['Guadagna euro con i Turisti affamati', 'Earn euros in Hungry tourists'],
  set: ['montati', 'fitted'],
  driver: ['Il tuo autista', 'Your driver'], who: ['Chi guida?', 'Who drives?'], driverBtn: ['Autista', 'Driver'], random: ['Casuale', 'Random'], orig: ['Originale', 'Original'], loading: ['Un attimo…', 'One moment…'],
  nameL: ['Nome', 'Name'], nameP: ['Scrivi il tuo nome', 'Type your name'],
  diagnostic: ['Anteprima diagnostica', 'Diagnostic preview'], diagnosticNote: ['Solo anteprima: non si acquista e non si salva.', 'Preview only: nothing is purchased or saved.'],
  tBody: ['Corpo', 'Body'], tHair: ['Capelli', 'Hair'], tHead: ['Testa', 'Head'], tClothes: ['Vestiti', 'Clothes'],
  sBody: ['Corporatura', 'Build'], sAge: ['Età', 'Age'], sSkin: ['Pelle', 'Skin'], sEye: ['Occhi', 'Eyes'], sHair: ['Taglio', 'Style'], sHairCol: ['Colore', 'Colour'], sBeard: ['Barba', 'Beard'],
  sGlasses: ['Occhiali', 'Glasses'], sHat: ['Cappello', 'Hat'], sHatCol: ['Colore del cappello', 'Hat colour'], sTop: ['Maglia', 'Top'], sTopCol: ['Colore della maglia', 'Top colour'],
  sBottom: ['Sotto', 'Bottom'], sBotCol: ['Colore', 'Colour'], sShoes: ['Scarpe', 'Shoes'], sShoeCol: ['Colore delle scarpe', 'Shoe colour'], sExtra: ['Extra', 'Extras'],
  man: ['Uomo', 'Man'], woman: ['Donna', 'Woman'], young: ['Giovane', 'Young'], older: ['Anziano', 'Older'],
  scarf: ['Sciarpa rosanero', 'Rosanero scarf'], chain: ['Catena d’oro', 'Gold chain'], earring: ['Orecchino', 'Earring'], tattoo: ['Tatuaggi', 'Tattoos'], leather: ['Giubbotto di pelle', 'Leather jacket'],
};
const SHORT = { cassone: ['Cassone', 'Cargo'], tascia: ['Tascia', 'Hatch'], scooterone: ['Scooterone', 'Big scooter'], motorino: ['Motorino', 'Minibike'] };
const ORDER = ['calessino', 'cassone', 'lapa50', 'tascia', 'vespa', 'scooterone', 'motorino'];
const BODY_IDS = ['rosso', 'arancio', 'giallo', 'lime', 'verde', 'azzurro', 'blu', 'viola', 'rosa', 'bianco', 'grigio', 'nero'];
const TRIM_IDS = ['nero', 'bianco', 'rosa', 'oro', 'bordeaux', 'grigio', 'rosso', 'blu'];

// camera focus for the category being browsed: where to look from
const FOCUS = {
  wheels: { mode: 'side', d: 5.4, h: 1.1, ly: 0.4 }, stance: { mode: 'side', d: 5.2, h: 0.8, ly: 0.4 }, trim: { mode: 'orbit', d: 6.4, h: 1.7, ly: 0.7 },
  spoiler: { mode: 'rear', d: 5.6, h: 1.9, ly: 0.9 }, exhaust: { mode: 'rear', d: 5.0, h: 1.0, ly: 0.45 }, extra: { mode: 'rear', d: 6.4, h: 2.4, ly: 1.0 }, upgrade: { mode: 'orbit', d: 7.4, h: 2.3, ly: 0.9 },
  driver: { mode: 'orbit', d: 4.6, h: 2.3, ly: 1.2 }, stickers: { mode: 'side', d: 5.6, h: 1.4, ly: 0.7 }, neon: { mode: 'orbit', d: 5.8, h: 0.9, ly: 0.2 }, horn: { mode: 'orbit', d: 7, h: 2.2, ly: 0.7 },
};

export function setupGarageUI({ screen, button, scene, getLang, onExit }) {
  const root = screen.querySelector('.gx-root'), card = screen.querySelector('.pd-garage');
  scene.setPanel(() => card ? card.offsetWidth * vp.z : 0);   // (the panel is laid out on the virtual screen of src/viewport.js; the scene works in real pixels)
  scene.setInput(screen, card);                          // drag to turn round the vehicle, pinch or wheel to zoom; not over the panel   // the scene frames the vehicle in the space left of the panel
  button.hidden = false;
let wantDriver = false;
  const Q = new URLSearchParams(location.search);   // test links: ?ui=garage&gveh=vespa&gstep=2&gcat=neon
  let step = 1, sel = garage.type, cat = 'paint', pending = null, hv = null, popMsg = '', popT = 0, entered = false, lastPtr = 'mouse', downSel = null;
  let localMutation = 0;
  const mutate = fn => { localMutation++; try { return fn(); } finally { localMutation--; } };
  const diagnostic = { family: 'city-micro', bodyColor: APPEARANCE_DATA.colors.ivory, component: '', panelColor: APPEARANCE_DATA.colors.red, rim: '', decal: '' };
  const lastCat = {};
  const D = { dc: null, M: null, spec: null, tab: 'body', ver: 0, idle: null, wait: false };   // the driver screen: the composer (loaded on first use), its manifest, the options being edited
  const li = () => getLang() === 'it' ? 0 : 1;
  const tr = k => S[k][li()];
  const nm = o => li() === 0 ? o.name_it : o.name_en;
  const baseName = v => nm(v);
  const shortName = v => (SHORT[v.id] ? SHORT[v.id][li()] : nm(v));

  root.innerHTML = '<div class="gx-head"></div><div class="gx-name" hidden><label for="gx-name-in"></label><input id="gx-name-in" type="text" maxlength="16" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="done"></div><div class="gx-tabs" hidden></div><div class="gx-main gx-m1"></div><div class="gx-main gx-m2" hidden></div><div class="gx-main gx-m3" hidden></div><div class="gx-foot"></div>';
  const $ = q => root.querySelector(q);
  const elHead = $('.gx-head'), elName = $('.gx-name'), elNameIn = $('.gx-name input'), elTabs = $('.gx-tabs'), elM1 = $('.gx-m1'), elM2 = $('.gx-m2'), elM3 = $('.gx-m3'), elFoot = $('.gx-foot');
  const elBody = () => (step === 3 ? elM3 : elM2);
  // the player's name (driver screen only): a plain text field, saved on every change. Its keys must not reach the driving shortcuts (W A S D, B, V, digits...): the shell (src/ui.js) lets text fields type, and we stop the rest here.
  new Component(elNameIn)
    .listen('input', () => { const c = cleanName(elNameIn.value); if (c !== readName()) writeName(c); })
    .listen('change', () => { elNameIn.value = readName(); })
    .listen('blur', () => { elNameIn.value = readName(); })
    .listen('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); elNameIn.blur(); } })
    .listen('keypress', e => e.stopPropagation());
  function paintName() {
    elName.hidden = step !== 3;
    $('.gx-name label').textContent = tr('nameL'); elNameIn.placeholder = tr('nameP');
    if (document.activeElement !== elNameIn) elNameIn.value = readName();
  }

  // ---- what is shown on the vehicle: the base you browse, its saved setup, then the option you clicked (pending) and the one under the pointer / focus (hv) ----
  function previewLook() {
    if (step === 3) return garage.lookOf('calessino');   // the driver sits in a lapa
    const l = garage.lookOf(sel);
    if (step === 2) for (const o of [pending, hv]) { if (!o) continue; if (o.k === 'liv') l.livery = o.id; else if (o.id) l.parts[o.part] = o.id; else delete l.parts[o.part]; }
    return l;
  }
  function showPreview() {
    if (step === 4) {
      scene.setFocus(null);
      scene.setDiagnosticLook({ family: diagnostic.family, bodyColor: diagnostic.bodyColor,
        componentColors: diagnostic.component ? { [diagnostic.component]: diagnostic.panelColor } : {},
        rimProfile: diagnostic.rim, decal: diagnostic.decal });
      return;
    }
    scene.setFocus(step === 2 ? FOCUS[cat] : step === 3 ? FOCUS.driver : null);
    scene.setLook(previewLook());
  }

  // ---- small renderers ----
  function keep(fn) {   // run a repaint and put the focus back on the same control
    const a = document.activeElement, fk = a && root.contains(a) ? a.dataset.gx : null, sc = elBody().querySelector('.gx-body') ? elBody().querySelector('.gx-body').scrollTop : 0;
    fn();
    const b = elBody().querySelector('.gx-body'); if (b) b.scrollTop = sc;
    if (fk) { const el = [...root.querySelectorAll('[data-gx]')].find(e => e.dataset.gx === fk); if (el && el !== document.activeElement) el.focus({ preventScroll: true }); }
  }
  function element(tag, classes, ...content) {
    const node = document.createElement(tag);
    if (classes) node.className = classes;
    if (content.length === 1 && typeof content[0] === 'string') node.textContent = content[0];
    else if (content.length) node.append(...content);
    return node;
  }
  function action(classes, key, selected, ...content) {
    const button = createElement('button', classes);
    button.type = 'button';
    button.append(...content);
    button.dataset.nav = '';
    button.dataset.gx = key;
    if (selected !== undefined) setPressed(button, selected);
    return button;
  }
  function menuButton(classes, key, selected, label, ...detail) {
    return action('pd-btn sm' + (classes ? ' ' + classes : ''), key, selected,
      element('span', 'pd-in', element('span', 'pd-l1', label), ...detail));
  }
  const headTitle = element('h2', 'pd-h'), headCrumb = element('span', 'gx-crumb'), headCash = element('div', 'gx-cash');
  elHead.replaceChildren(element('div', 'gx-ttl', headTitle, headCrumb), headCash);
  const detail = element('div', 'gx-detail'), detailName = element('span', 'gx-dname'), detailTag = element('span', 'gx-dtag'), detailDescription = element('div', 'gx-ddesc');
  const statRows = ['speed', 'accel', 'grip'].map(key => {
    const label = element('span'), blocks = Array.from({ length: 10 }, () => element('i'));
    return { key, label, blocks, row: element('div', 'gx-stat', label, element('span', 'gx-bar', ...blocks)) };
  });
  detail.append(element('div', 'gx-dh', detailName, detailTag), detailDescription, element('div', 'gx-stats', ...statRows.map(stat => stat.row)));
  function paintHead() {
    const title = step === 1 ? tr('pick') : step === 3 ? tr('driver') : step === 4 ? tr('diagnostic') : baseName(vehicleById(sel));
    const crumb = popT > 0 ? popMsg : step === 4 ? tr('diagnosticNote') : step === 3 ? tr('who') : tr('step') + ' ' + step + ' / 2';
    setText(headTitle, title); setText(headCrumb, crumb); setText(headCash, formatWallet(garage.cash));
    headCrumb.classList.toggle('pop', popT > 0); headCash.classList.toggle('neg', garage.cash < 0);
  }
  function paintBases() {
    const bases = ORDER.map(id => {
      const v = vehicleById(id), own = garage.ownsVehicle(id);
      const detail = own ? (garage.type === id ? '✓' : tr('mine')) : formatWallet(v.price);
      return menuButton(own ? 'pd-liv gx-base' : 'pd-liv gx-base gx-lock', 'base:' + id, sel === id,
        shortName(v), element('span', 'gx-sub', detail));
    });
    elM1.replaceChildren(element('div', 'gx-bases', ...bases), detail);
    paintDetail();
  }
  function paintDetail() {
    if (!detail.isConnected) return;
    const v = vehicleById(sel), own = garage.ownsVehicle(sel);
    const tag = own ? (garage.type === sel ? tr('inUse') + ' ✓' : tr('mine')) : formatWallet(v.price);
    setText(detailName, baseName(v)); setText(detailTag, tag); setText(detailDescription, li() === 0 ? v.desc_it : v.desc_en);
    for (const [index, stat] of statRows.entries()) {
      setText(stat.label, tr(stat.key));
      stat.blocks.forEach((block, i) => block.classList.toggle('on', i < v.stats[index]));
    }
    for (const b of elM1.querySelectorAll('.gx-base')) setPressed(b, b.dataset.gx === 'base:' + sel);
  }
  const DTABS = [['body', 'tBody'], ['hair', 'tHair'], ['head', 'tHead'], ['clothes', 'tClothes']];
  let tabsKey = '';
  function paintTabs() {
    const tab = (key, selected, label) => action('pd-segb', key, selected, element('span', '', label));
    if (step === 3) {
      const key = 'driver:' + li();
      if (key !== tabsKey) { tabsKey = key; elTabs.replaceChildren(...DTABS.map(([id, label]) => tab('dtab:' + id, D.tab === id, tr(label)))); }
      else for (const button of elTabs.children) setPressed(button, button.dataset.gx === 'dtab:' + D.tab);
      return;
    }
    const cats = categoriesFor(sel);
    if (!cats.some(c => c.id === cat)) cat = 'paint';
    const key = sel + ':' + li();
    if (key !== tabsKey) { tabsKey = key; elTabs.replaceChildren(...cats.map(c => tab('tab:' + c.id, cat === c.id, nm(c)))); }
    else for (const button of elTabs.children) setPressed(button, button.dataset.gx === 'tab:' + cat);
    const on = elTabs.querySelector('[aria-pressed=true]'); if (on && on.scrollIntoView && elTabs.scrollWidth > elTabs.clientWidth) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function paintColour() {
    const list = LIVERIES[sel] || [], cur = garage.liveryOf(sel), custom = parseLivery(cur);
    const hex = color => color.replace('#', '').toLowerCase();
    const bodyHex = custom ? hex(custom.body) : null, trimHex = custom?.trim ? hex(custom.trim) : null;
    const palName = color => { const match = PALETTE.find(p => p.color === '#' + color); return match ? nm(match) : ''; };
    const palette = (ids, key, chosen) => ids.map(id => PALETTE.find(p => p.id === id)).filter(Boolean).map(p => ({
      action: key + hex(p.color), color: p.color, label: nm(p), selected: !!custom && chosen === hex(p.color),
    }));
    const section = (key, hint, choices) => choiceSection({ title: tr(key), hint, value: true, choices, chips: true, swatchRow: true });
    const preset = custom ? null : list.find(l => l.id === cur);
    return [section('livery', preset ? nm(preset) : '', list.map(l => ({
      action: 'liv:' + l.id, color: l.color, label: nm(l), selected: !custom && cur === l.id,
    }))), section('body', bodyHex ? palName(bodyHex) : '', palette(BODY_IDS, 'bd:', bodyHex)),
    section('trim', trimHex ? palName(trimHex) : custom ? tr('auto') : '', [
      { action: 'tr:', color: '#2a1c23', label: tr('auto'), selected: !!custom && !trimHex, none: true },
      ...palette(TRIM_IDS, 'tr:', trimHex),
    ]), element('div', 'gx-sec', menuButton('', 'diagnostic', undefined, tr('diagnostic')), element('small', '', tr('diagnosticNote')))];
  }

  // Shared section and choice renderers keep garage parts and driver options on the
  // same component path. The garage controller still owns every selection and price.
  function choiceSection({ title, hint, value, stock, choices, chips = false, swatchRow = false }) {
    const section = createElement(swatchRow ? 'div' : 'section', 'gx-sec');
    const head = document.createElement('div'); head.className = 'gx-sh';
    const name = document.createElement('span'); name.className = 'gx-sn'; name.textContent = title;
    if (hint !== undefined) { const small = document.createElement('small'); small.textContent = hint; if (value) small.dataset.def = hint; name.append(small); }
    head.append(name);
    if (stock) head.append(action('gx-stock', stock.action, stock.selected, element('span', '', stock.label)));
    const list = createElement('div', chips ? 'gx-chips' : 'gx-grid');
    for (const option of choices) {
      const button = action('', option.action, option.selected);
      if (chips) {
        button.className = option.none ? 'gx-chip none' : 'gx-chip'; button.dataset.name = option.label; button.setAttribute('aria-label', option.label); button.title = option.label; button.style.setProperty('--sw', option.color);
      } else {
        button.className = `pd-btn sm pd-liv gx-card${option.locked ? ' gx-lock' : ''}${option.pending ? ' gx-pend' : ''}`;
        const inner = document.createElement('span'); inner.className = 'pd-in'; const label = document.createElement('span'); label.className = 'pd-l1';
        if (option.dot) { const dot = document.createElement('span'); dot.className = `gx-dot${option.rainbow ? ' rb' : ''}`; dot.style.setProperty('--dot', option.dot); label.append(dot); }
        label.append(document.createTextNode(option.label)); inner.append(label); button.append(inner);
        if (option.tag !== undefined) { const tag = document.createElement('span'); tag.className = 'gx-tag'; tag.textContent = option.tag; button.append(tag); }
      }
      list.append(button);
    }
    section.append(head, list); return section;
  }
  function paintParts(c) {
    return c.parts.flatMap(pid => {
      const opts = partOpts(pid, sel); if (!opts.length) return [];
      const part = partById(pid), eq = garage.partsOf(sel)[pid] || '', pend = pending && pending.part === pid ? pending.id : null;
      return [choiceSection({ title: nm(part), hint: part.hint_it ? (li() === 0 ? part.hint_it : part.hint_en) : undefined,
        stock: { action: `opt:${pid}:`, selected: eq === '', label: tr(['sub', 'roof', 'load', 'box', 'screen', 'swim', 'fly'].includes(pid) ? 'none' : 'stock') },
        choices: opts.map(o => { const own = garage.ownsPart(pid, o.id); return {
          action: `opt:${pid}:${o.id}`, label: nm(o), selected: eq === o.id, locked: !own, pending: pend === o.id,
          dot: pid === 'neon' ? (o.color || '#fff') : null, rainbow: o.id === 'arcobaleno', tag: own ? '\u2713' : formatWallet(o.price),
        }; }),
      })];
    });
  }
  function paintDriver() {
    if (!D.M || !D.spec) { const wait = document.createElement('div'); wait.className = 'gx-wait'; wait.textContent = tr('loading'); return [wait]; }
    const sp = D.spec, O = D.M.options, nameOf = o => o.name[li()], vis = list => list.filter(o => o.bodies.includes(sp.body));
    const cards = (key, field, list, cur, chips = false) => choiceSection({ title: tr(key), chips,
      hint: chips ? (list.find(o => o.id === cur)?.name[li()] || '') : undefined, value: chips,
      choices: list.map(o => ({ action: `dsp:${field}:${o.id}`, selected: cur === o.id, label: nameOf(o), color: o.sw })),
    });
    const two = (key, field, entries, cur) => cards(key, field, entries.map(([id, label]) => ({ id, name: [tr(label), tr(label)] })), cur);
    const extras = names => choiceSection({ title: tr('sExtra'), choices: names.map(fx => ({ action: `dtg:${fx}`, selected: sp[fx], label: tr(fx) })) });
    if (D.tab === 'body') return [two('sBody', 'body', [['male', 'man'], ['female', 'woman']], sp.body), two('sAge', 'old', [['young', 'young'], ['old', 'older']], sp.old ? 'old' : 'young'), cards('sSkin', 'skin', O.skin, sp.skin, true), cards('sEye', 'eye', O.eye, sp.eye, true)];
    if (D.tab === 'hair') return [cards('sHair', 'hair', vis(O.hair), sp.hair), cards('sHairCol', 'hairCol', O.hairCol, sp.hairCol, true), cards('sBeard', 'beard', vis(O.beard), sp.beard)];
    if (D.tab === 'head') return [cards('sGlasses', 'glasses', O.glasses, sp.glasses), cards('sHat', 'hat', O.hat, sp.hat), ...(['coppola', 'cap'].includes(sp.hat) ? [cards('sHatCol', 'hatCol', O.cloth, sp.hatCol, true)] : []), extras(['earring'])];
    return [cards('sTop', 'top', vis(O.top), sp.top), cards('sTopCol', 'topCol', O.cloth, sp.topCol, true), cards('sBottom', 'bottom', vis(O.bottom), sp.bottom), cards('sBotCol', 'botCol', O.cloth, sp.botCol, true), cards('sShoes', 'shoes', vis(O.shoes), sp.shoes), cards('sShoeCol', 'shoeCol', O.cloth, sp.shoeCol, true), extras(['scarf', 'chain', 'tattoo', ...(/^(long|longpolo)$/.test(sp.top) ? ['leather'] : [])])];
  }
  function drawPortrait() {   // the standing person, front, side and back, next to each other (the pictures are 64 pixels, shown big and sharp)
    const cv = elM3.querySelector('.gx-port canvas'); if (!cv || !D.idle) return;
    const g = cv.getContext('2d'), im = g.createImageData(192, 64);
    ['front', 'left', 'back'].forEach((d, k) => { const f = D.idle[d]; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const i = (y * 64 + x) * 4, o = (y * 192 + k * 64 + x) * 4; im.data[o] = f[i]; im.data[o + 1] = f[i + 1]; im.data[o + 2] = f[i + 2]; im.data[o + 3] = f[i + 3]; } });
    g.putImageData(im, 0, 0);
  }
  async function composeDriver() {
    const my = ++D.ver;
    try {
      const out = await D.dc.compose(D.spec); if (my !== D.ver) return;
      D.idle = out.idle; D.spec = out.spec; driver.set(out.sit, out.spec, out.idle); drawPortrait();
    } catch (e) { console.warn('driver compose failed', e); }
  }
  async function toDriver() {
    step = 3; pending = null; hv = null; paintAll(); showPreview(); focusFirst();
    try {
      if (!D.dc) { D.dc = await import('./driver-compose.js'); D.M = await D.dc.loadManifest(); }
      if (step !== 3) return;
      if (!D.spec) D.spec = D.dc.cleanSpec(driver.spec() || (Q.get('gdrv') === 'rnd' ? D.dc.randomSpec() : D.dc.defaultSpec()));
      paintAll(); await composeDriver();
    } catch (e) { console.warn('driver screen failed', e); }
  }
  function setDrv(field, id) {
    if (!D.spec) return;
    const sp = { ...D.spec };
    if (field === 'old') sp.old = id === 'old'; else sp[field] = id;
    D.spec = D.dc.cleanSpec(sp); paintAll(); composeDriver();
  }
  function toggleDrv(fx) { if (!D.spec) return; D.spec = D.dc.cleanSpec({ ...D.spec, [fx]: !D.spec[fx] }); paintAll(); composeDriver(); }
  function randomDrv() { if (!D.dc || !D.M) return; D.spec = D.dc.randomSpec(); paintAll(); composeDriver(); }
  function originalDrv() { driver.clear(); D.spec = null; D.idle = null; flash(tr('orig') + ' ✓'); toStep(1); }   // back to the default driver; the next visit starts again from the default person
  function paintBody() {
    const body = element('div', 'gx-body');
    if (step === 3) {
      const portrait = element('canvas'); portrait.width = 192; portrait.height = 64;
      elM3.replaceChildren(element('div', 'gx-port', portrait), body);
      body.append(...paintDriver()); drawPortrait(); return;
    }
    if (step === 4) {
      const field = (name, label, values) => {
        const select = element('select', 'gx-diagnostic-select');
        select.dataset.diag = name;
        for (const [id, title] of values) {
          const option = element('option', '', title);
          option.value = id; option.selected = diagnostic[name] === id; select.append(option);
        }
        return element('label', 'gx-sec', element('span', 'gx-sn', label), select);
      };
      const colors = Object.entries(APPEARANCE_DATA.colors).map(([name, value]) => [value, name]);
      const sideDecals = Object.values(APPEARANCE_DATA.decals).filter(d => d.targetComponent === 'frontLeftDoor' || d.targetComponent === 'frontRightDoor');
      body.append(element('p', '', tr('diagnosticNote')),
        field('family', 'Vehicle', Object.values(VEHICLE_FAMILIES).map(f => [f.id, f.label])),
        field('bodyColor', 'Body color', colors),
        field('component', 'Component', [['', 'None'], ...['roof', 'hood', 'frontLeftDoor', 'frontRightDoor', 'trunk', 'frontBumper', 'rearBumper', 'mirrors'].map(id => [id, id])]),
        field('panelColor', 'Component color', colors),
        field('rim', 'Rim', [['', 'Default'], ...Object.values(RIM_PROFILES).map(r => [r.id, r.label])]),
        field('decal', 'Side decal', [['', 'None'], ...sideDecals.map(d => [d.id, d.label])]));
      elM2.replaceChildren(body); return;
    }
    const c = categoriesFor(sel).find(x => x.id === cat) || categoriesFor(sel)[0];
    elM2.replaceChildren(body);
    body.append(...(c.paint ? paintColour() : paintParts(c)));
  }
  function paintFoot() {
    const button = (key, label) => menuButton('', key, undefined, label);
    const primary = (key, label) => menuButton('drive gx-go', key, undefined, label);
    const back = button('back', step === 1 ? tr('back') : '◀ ' + tr('vehicles'));
    const done = () => primary('done', tr('done') + ' ✓');
    const purchase = (key, price) => garage.cash >= price ? primary(key, tr('buy') + ' · ' + formatWallet(price))
      : element('div', 'gx-need', tr('need'), element('b', '', formatWallet(price - garage.cash)));
    elFoot.className = 'gx-foot f3';
    if (step === 4) { elFoot.className = 'gx-foot'; elFoot.replaceChildren(back); return; }
    if (step === 3) {
      elFoot.replaceChildren(back, button('drrnd', tr('random')), button('drorig', tr('orig')), done());
      return;
    }
    if (step === 1) {
      const main = garage.ownsVehicle(sel) ? primary('next', tr('next') + ' ▶') : purchase('buyv', vehicleById(sel).price);
      elFoot.replaceChildren(back, button('driver', tr('driverBtn')), main);
      return;
    }
    elFoot.replaceChildren(back, button('rndlook', tr('random')), pending ? purchase('buyp', garage.partPrice(pending.part, pending.id)) : done());
  }

  function paintAll() {
    keep(() => {
      elTabs.hidden = step === 1 || step === 4; elM1.hidden = step !== 1; elM2.hidden = step !== 2 && step !== 4; elM3.hidden = step !== 3;
      paintHead(); paintName(); paintFoot();
      if (step === 1) paintBases(); else { if (step !== 4) paintTabs(); paintBody(); }
    });
  }

  // ---- actions ----
  const flash = msg => { popMsg = msg; popT = 1.6; };
  let nopeTimer = 0;
  function denyBuy() {   // tried to buy something the wallet cannot pay: the sound, and the "Servono altri" box goes red and shakes
    sfx('no');
    const n = elFoot.querySelector('.gx-need'); if (!n) return;
    n.classList.remove('gx-nope'); void n.offsetWidth; n.classList.add('gx-nope');
    clearTimeout(nopeTimer); nopeTimer = setTimeout(() => n.classList.remove('gx-nope'), 900);
  }
  function focusFirst() {
    const el = step === 1 ? elM1.querySelector(`[data-gx="base:${sel}"]`) : elTabs.querySelector('[aria-pressed=true]');
    if (el) el.focus({ preventScroll: true });
  }
  function toStep(n) {
    step = n; pending = null; hv = null; D.ver++;
    if (n === 2) { mutate(() => garage.setVehicle(sel)); const cats = categoriesFor(sel); cat = cats.some(c => c.id === lastCat[sel]) ? lastCat[sel] : 'paint'; if (Q.get('gcat') && cats.some(c => c.id === Q.get('gcat')) && !lastCat[sel]) cat = Q.get('gcat'); }
    paintAll(); showPreview(); focusFirst();
  }
  function setCat(c) { if (c === cat) return; cat = c; lastCat[sel] = c; pending = null; hv = null; paintAll(); showPreview(); }
  function goBack() {
    if (step === 4) { toStep(2); return true; }
    if (step === 2 || step === 3) { toStep(1); return true; }
    return false;
  }
  function buyVehicle() {
    const had = garage.ownsVehicle(sel);
    if (!mutate(() => garage.buyVehicle(sel))) { sfx('no'); return; }
    if (!had) sfx('buy');
    flash(tr('bought')); toStep(2);
  }
  function buyPart() {
    if (!pending) return;
    const p = pending;
    const had = garage.ownsPart(p.part, p.id);
    if (!mutate(() => garage.buyPart(p.part, p.id))) sfx('no');
    else { if (!had) sfx('buy'); pending = null; mutate(() => garage.setPart(p.part, p.id, sel)); flash(tr('bought')); paintAll(); showPreview(); }
  }
  function pickBase(id, e) {
    const was = downSel; sel = id; pending = null;
    const touchFirst = lastPtr === 'touch' && e.detail && was !== id;
    if (garage.ownsVehicle(id) && !touchFirst) return toStep(2);
    paintDetail(); paintFoot(); showPreview();
    if (!garage.ownsVehicle(id) && !touchFirst && garage.cash < vehicleById(id).price) denyBuy();   // a click on a vehicle that is not yours and not affordable
  }
  function pickOpt(part, id) {
    if (id === '' || garage.ownsPart(part, id)) { pending = null; mutate(() => garage.setPart(part, id, sel)); } else pending = { k: 'part', part, id };
    if (part === 'horn' && id) scene.testHorn();
    hv = { k: 'part', part, id };
    paintAll(); showPreview();
    if (pending && garage.cash < garage.partPrice(pending.part, pending.id)) denyBuy();   // the part is not yours and not affordable
  }
  function pickLiv(id) { pending = null; hv = null; mutate(() => garage.setLivery(id, sel)); paintAll(); showPreview(); }
  // Casuale: a new look from what is free and what the wallet already owns, so it never spends money: a colour (a body and a details colour, or a preset for the horse),
  // and for every part either stock or one of the options that are yours. The sea floats and the wings stay as they are.
  function randomLook() {
    const pick = a => a[(Math.random() * a.length) | 0];
    if (sel === 'sulky') mutate(() => garage.setLivery(pick(LIVERIES.sulky).id, sel));
    else {
      const col = id => PALETTE.find(p => p.id === id).color;
      mutate(() => garage.setLivery(customLivery(col(pick(BODY_IDS)), Math.random() < 0.3 ? null : col(pick(TRIM_IDS))), sel));
    }
    for (const pid of categoriesFor(sel).flatMap(c => c.parts || [])) {
      if (pid === 'swim' || pid === 'fly') continue;
      const mine = partOpts(pid, sel).filter(o => garage.ownsPart(pid, o.id));
      mutate(() => garage.setPart(pid, !mine.length || Math.random() < 0.4 ? '' : pick(mine).id, sel));
    }
    pending = null; hv = null; sfx('tick'); paintAll(); showPreview();
  }
  function swatchLivery(channel, hex) {
    const current = garage.liveryOf(sel), custom = parseLivery(current);
    if (channel === 'bd') return customLivery('#' + hex, custom?.trim);
    const body = custom?.body ?? LIVERIES[sel]?.find(livery => livery.id === current)?.color ?? '#f2f0ea';
    return customLivery(body, hex ? '#' + hex : null);
  }
  function click(e) {
    if (e.target.closest && e.target.closest('.gx-need')) return denyBuy();
    const b = e.target.closest && e.target.closest('[data-gx]'); if (!b) return;
    const [k, a, c] = b.dataset.gx.split(':');
    if (k === 'base') pickBase(a, e);
    else if (k === 'tab') setCat(a);
    else if (k === 'opt') pickOpt(a, c || '');
    else if (k === 'liv') pickLiv(a);
    else if (k === 'bd' || k === 'tr') pickLiv(swatchLivery(k, a));
    else if (k === 'next') toStep(2);
    else if (k === 'driver') toDriver();
    else if (k === 'diagnostic') { step = 4; pending = null; hv = null; paintAll(); showPreview(); }
    else if (k === 'dtab') { D.tab = a; paintAll(); }
    else if (k === 'dsp') setDrv(a, c);
    else if (k === 'dtg') toggleDrv(a);
    else if (k === 'drrnd') randomDrv();
    else if (k === 'drorig') originalDrv();
    else if (k === 'rndlook') randomLook();
    else if (k === 'back') { if (!goBack() && onExit) onExit(); }
    else if (k === 'done') { if (onExit) onExit(); }
    else if (k === 'buyv') buyVehicle();
    else if (k === 'buyp') buyPart();
  }
  // browsing: the option under the pointer or the keyboard focus is previewed without being fitted
  function browse(next) {
    const same = (hv === null && next === null) || (hv && next && hv.k === next.k && hv.id === next.id && hv.part === next.part);
    if (same) return;
    hv = next; showPreview();
  }
  // colour chips carry no label: the row caption shows the name of the one under the pointer or focus
  function caption(el) {
    for (const sm of elBody().querySelectorAll('.gx-sn small[data-def]')) sm.textContent = sm.dataset.def;
    const sec = el && el.closest && el.closest('.gx-sec'), sm = sec && sec.querySelector('.gx-sn small[data-def]');
    if (sm && el.dataset.name) sm.textContent = el.dataset.name;
  }
  const hvOf = el => {
    const [k, a, c] = el.dataset.gx.split(':');
    if (k === 'opt') return { k: 'part', part: a, id: c || '' };
    if (k === 'liv') return { k: 'liv', id: a };
    if (k === 'bd' || k === 'tr') return { k: 'liv', id: swatchLivery(k, a) };
    return null;
  };
  new Component(root)
    .listen('click', click)
    .listen('change', e => { const key = e.target?.dataset?.diag; if (step === 4 && Object.hasOwn(diagnostic, key)) { diagnostic[key] = e.target.value; showPreview(); } })
    .listen('pointerdown', e => { lastPtr = e.pointerType || 'mouse'; downSel = sel; }, true)
    .listen('focusin', e => {
      const b = e.target.closest && e.target.closest('[data-gx]'); if (!b) return;
      const [k, a] = b.dataset.gx.split(':');
      if (k === 'base') { if (sel !== a) { sel = a; pending = null; paintDetail(); paintFoot(); showPreview(); } }
      else if (k === 'tab') setCat(a);
      else if (k === 'dtab') { if (D.tab !== a) { D.tab = a; paintAll(); } }
      else { browse(hvOf(b)); caption(b); }
    })
    .listen('pointerover', e => {
      if (e.pointerType !== 'mouse') return;
      const b = e.target.closest && e.target.closest('[data-gx]'); if (!b) return;
      const [k, a] = b.dataset.gx.split(':');
      if (k === 'base') { if (sel !== a) { sel = a; pending = null; paintDetail(); paintFoot(); showPreview(); } }
      else { browse(hvOf(b)); caption(b); }
    })
    .listen('pointerleave', e => { if (e.pointerType === 'mouse') { if (hv) browse(null); caption(null); } });
  const unsubscribe = garage.onChange(() => { if (entered && !localMutation) paintAll(); });   // a fare paid while the garage is open updates the wallet

  return {
    enter() {
      entered = true; sel = Q.get('gveh') && vehicleById(Q.get('gveh')) ? vehicleById(Q.get('gveh')).id : garage.type; pending = null; hv = null; popT = 0;
      document.documentElement.classList.add('pd-in-garage'); scene.enter(garage.lookOf(sel));
      step = 1; paintAll(); showPreview();
      if (Q.get('gstep') === '2' && garage.ownsVehicle(sel)) toStep(2);
      if (wantDriver) { wantDriver = false; toDriver(); }   // the welcome screen's Autista button (src/ui.js)
      if (Q.get('gstep') === 'driver') { if (Q.get('gtab') && DTABS.some(t => t[0] === Q.get('gtab'))) D.tab = Q.get('gtab'); toDriver(); }
    },
    driverNext() { wantDriver = true; },
    leave() { entered = false; if (document.activeElement === elNameIn) elNameIn.blur(); pending = null; hv = null; scene.leave(); document.documentElement.classList.remove('pd-in-garage'); },
    dispose() { unsubscribe(); scene.dispose(); },
    render() { if (entered) paintAll(); },
    applyLang() { if (entered) paintAll(); },
    // Esc / B: one step back; returns false at step 1 so the shell leaves the garage
    back() { return entered ? goBack() : false; },
    // the control the shell focuses when the screen opens
    focusEl() { return step === 1 ? elM1.querySelector(`[data-gx="base:${sel}"]`) : elTabs.querySelector('[aria-pressed=true]'); },
    tick(dt) { if (popT > 0) { popT -= dt; if (popT <= 0) keep(paintHead); } },
  };
}

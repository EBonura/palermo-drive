import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const { server, port } = await startServer(path.resolve('.'), '');
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}/src/event-hud.js`);
  await page.setContent(`<script type="importmap">{"imports":{"three":"/tools/build/node_modules/three/build/three.module.js","three/addons/":"/tools/build/node_modules/three/examples/jsm/"}}</script><div id="hud"><div class="hz-obj"></div><div class="hz-feed"></div><div class="hz-moment"></div><div class="hz-alert"></div><div class="hz-act"></div></div>`);
  const result = await page.evaluate(async () => {
    const { createEventHud } = await import('/src/event-hud.js');
    const hud = createEventHud({ camera: {}, car: {} });
    const root = document.querySelector('#ev-hud');
    const records = [];
    const observer = new MutationObserver(changes => records.push(...changes));
    observer.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
    const base = { label: 'Job', title: 'Destination', sub: '10 m', time: '0:10', low: false, frac: 0.5,
      ledger: ['<img src=x onerror=alert(1)>', { t: '€ 2', neg: true }] };
    hud.set(base);
    await Promise.resolve();
    const spans = [...root.querySelectorAll('.ev-ledger span')];
    const first = { text: spans.map(node => node.textContent), negative: spans[1].classList.contains('neg'), images: root.querySelectorAll('img').length };
    records.length = 0;
    hud.set({ ...base, time: '0:09' });
    await Promise.resolve();
    const changes = records.map(change => ({ name: change.target.className, type: change.type, attribute: change.attributeName }));
    hud.hide();
    hud.set({ ...base, title: 'New destination', low: true, frac: null });
    const reopened = { title: root.querySelector('.ev-title').textContent, low: root.querySelector('.ev-time').classList.contains('low'), off: root.querySelector('.ev-bar').classList.contains('off'), visible: root.classList.contains('on') };
    hud.set({ ...base, low: true, target: { x: 1, z: 2 } });
    hud.set({ label: 'Done', title: 'Complete' });
    hud.update(0);
    const defaults = { label: root.querySelector('.ev-lab').textContent, title: root.querySelector('.ev-title').textContent,
      sub: root.querySelector('.ev-sub').textContent, time: root.querySelector('.ev-time').textContent,
      low: root.querySelector('.ev-time').classList.contains('low'), off: root.querySelector('.ev-bar').classList.contains('off'),
      ledger: root.querySelector('.ev-ledger').childElementCount };
    hud.leash(true, 12, 'Return');
    const leash = document.querySelector('.ev-leash'), leashMutations = [];
    const leashObserver = new MutationObserver(changes => leashMutations.push(...changes));
    leashObserver.observe(leash, { subtree: true, childList: true, characterData: true, attributes: true });
    for (let i = 0; i < 120; i++) hud.leash(true, 12, 'Return');
    await Promise.resolve();
    const leashState = { unchangedWrites: leashMutations.length, initial: leash.textContent };
    hud.leash(false); hud.leash(true, 4, 'Come back');
    leashState.reopened = { text: leash.textContent, visible: leash.classList.contains('on') };
    leashObserver.disconnect();
    hud.result('<script>bad()</script>', [['Prize', '<img src=x>', true, true], false, ['No value']],
      2, undefined, { href: 'https://www.youtube.com/@TheSicilianWanderer', text: '▶ Channel' });
    const panel = document.querySelector('.ev-result'), link = panel.querySelector('a');
    const card = { title: panel.querySelector('h3').textContent, rows: [...panel.querySelectorAll('.row')].map(row => row.textContent),
      total: panel.querySelector('.tot .neg').textContent, href: link.href, rel: link.rel, target: link.target,
      unsafe: panel.querySelectorAll('script, img').length, visible: panel.classList.contains('on') };
    hud.update(2.1);
    card.expired = !panel.classList.contains('on');
    hud.result('Invalid URL', [], 1, undefined, { href: 'javascript:alert(1)', text: 'Unsafe' });
    card.unsafeLink = !!panel.querySelector('a');
    const { createCallCard } = await import('/src/call-card.js');
    const call = createCallCard({ T: (it, en) => en, eur: value => `€ ${value}` });
    const offer = { ped: 'suit', who: '<img src=x>', line: 'Where?', where: 'Palermo', tag: 'Job', pay: 10, note: '<b>bonus</b>' };
    call.show(offer);
    const callElement = document.querySelector('#pd-call');
    const originalLabel = callElement.querySelector('.pc-lab span'), originalAmount = callElement.querySelector('.pc-pay').firstChild;
    call.hide();
    document.documentElement.classList.add('pd-gp');
    call.show({ ...offer, pay: 20, note: '' });
    const callState = { who: callElement.querySelector('.pc-who').textContent, unsafe: callElement.querySelectorAll('img').length,
      labelReused: originalLabel === callElement.querySelector('.pc-lab span'), amountReused: originalAmount === callElement.querySelector('.pc-pay').firstChild,
      pay: callElement.querySelector('.pc-pay').textContent, shortcut: callElement.querySelector('.pc-lab b')?.textContent,
      noteRemoved: !callElement.querySelector('.pc-pay small') };
    callElement.click(); callState.answer = call.update(0);
    const { createVehiclePrompt } = await import('/src/vehicles/vehicle-prompt.js');
    let used = null, isTouch = false, language = 'en';
    const prompt = createVehiclePrompt({ parent: document.body, onUse: info => { used = info; }, language: () => language, isTouch: () => isTouch });
    const vehicle = { model: 'panda', recover: true, keyLabel: 'F' };
    prompt.show(vehicle);
    const promptElement = document.querySelector('.pd-context');
    const promptState = { label: promptElement.querySelector('strong').textContent, model: promptElement.querySelector('small').textContent,
      key: promptElement.querySelector('kbd').textContent, hiddenKey: promptElement.querySelector('kbd').hidden };
    promptElement.dispatchEvent(new MouseEvent('click', { bubbles: true })); promptState.used = used === vehicle;
    prompt.show(null); language = 'it'; isTouch = true; prompt.show(vehicle);
    promptState.reopened = { label: promptElement.querySelector('strong').textContent, hiddenKey: promptElement.querySelector('kbd').hidden };
    prompt.destroy();
    window.PALERMO_DATA = { bounds: [-1e4, -1e4, 1e4, 1e4] };
    const THREE = await import('three');
    const { createBall } = await import('/src/stadium-ball.js');
    const { FP } = await import('/src/landmark-footprints.js');
    const { obb } = await import('/src/lmc-kit.js');
    const { PITCH_Y } = await import('/src/stadium-ground.js');
    const f = FP.stadio.holes[0], corners = []; for (let i = 0; i < f.length; i += 2) corners.push([f[i], f[i + 1]]);
    const pitch = obb(corners);
    localStorage.removeItem('palermoDrive.stadium.best.v1');
    document.documentElement.lang = 'en';
    const ball = createBall({ scene: new THREE.Scene(), car: { x: 1e6, z: 1e6, vx: 0, vz: 0, th: 0 }, shout() {}, seat: () => null, boost() {} });
    ball.update(0.01, true);
    const scoreCard = document.querySelector('.st-card'), firstScore = scoreCard.querySelector('b');
    ball.set(pitch.cx + pitch.ux * 52.7, PITCH_Y + 1, pitch.cz + pitch.uz * 52.7, 0, 0, 0);
    ball.update(0.01, true);
    const stadium = { goals: ball.goals, score: ball.score, card: scoreCard.textContent,
      reused: firstScore === scoreCard.querySelector('b'), banner: document.querySelector('.st-gol').textContent };
    ball.update(0.01, false); ball.update(0.01, true);
    stadium.reopened = scoreCard.textContent;
    const policeSource = await (await fetch('/src/police.js')).text();
    const policeCard = policeSource.match(/  const card = createElement\('div'\);[\s\S]*?(?=  \/\/ ---------- siren)/)[0];
    const ui = await import('/src/ui/components.js');
    const makeBusted = new Function('createElement', 'setText', 'zone', `
      const level = () => 1, FINE_PER_LEVEL = 10, garage = { cash: 10, debit: amount => amount };
      const BUSTED_LINES = [['<img src=x>', '<img src=x>']], langIdx = () => 0, sfx = () => {}, pursuers = () => [], disengage = () => {};
      let busted, grace, heat, armed, bustT, seen, unseenT;
      ${policeCard}
      return { card, bust };
    `);
    const busted = makeBusted(ui.createElement, ui.setText, () => document.querySelector('.hz-moment'));
    busted.bust(); const line = busted.card.querySelector('p'); busted.bust();
    const police = { title: busted.card.querySelector('h3').textContent, line: line.textContent, reused: line === busted.card.querySelector('p'),
      fine: busted.card.querySelector('.fine').textContent, unsafe: busted.card.querySelectorAll('img').length };
    const { createDrunk } = await import('/src/drunk.js');
    const drink = createDrunk({ game: { state: 'play', time: { night: 1 } }, car: { x: 0, z: 0, vx: 0, vz: 0, agl: 0 },
      camera: new THREE.PerspectiveCamera(), missions: { rave: { live: () => true, powered: () => true, site: { x: 0, z: 0 } } } });
    drink.update(0.5);
    const drinkBox = document.querySelector('#pd-drink');
    const drinkState = { visible: drink.visible, label: drinkBox.querySelector('b').textContent, price: drinkBox.querySelector('small').textContent };
    drink.drink(); drink.update(0.01);
    drinkState.waiting = drinkBox.classList.contains('wait');
    let waitWrites = 0;
    const drinkObserver = new MutationObserver(changes => { waitWrites += changes.filter(change => change.attributeName === 'class').length; });
    drinkObserver.observe(drinkBox, { attributes: true });
    for (let i = 0; i < 50; i++) drink.update(0.01);
    await Promise.resolve(); drinkState.unchangedWrites = waitWrites;
    drink.reset();
    drinkState.reset = { visible: drinkBox.classList.contains('on'), waiting: drinkBox.classList.contains('wait'), aria: drinkBox.getAttribute('aria-hidden') };
    drink.update(0.5);
    drinkState.reopened = { visible: drinkBox.classList.contains('on'), waiting: drinkBox.classList.contains('wait'), aria: drinkBox.getAttribute('aria-hidden') };
    drinkObserver.disconnect();
    observer.disconnect();
    return { first, changes, reopened, defaults, leashState, card, callState, promptState, stadium, police, drinkState };
  });
  assert.deepEqual(result.first, { text: ['<img src=x onerror=alert(1)>', '€ 2'], negative: true, images: 0 });
  assert.equal(result.changes.some(change => /ev-bar|ev-ledger/.test(change.name)), false, 'time changes do not rewrite the ledger or bar');
  assert.deepEqual(result.reopened, { title: 'New destination', low: true, off: true, visible: true });
  assert.deepEqual(result.defaults, { label: 'Done', title: 'Complete', sub: '', time: '', low: false, off: true, ledger: 0 });
  assert.deepEqual(result.leashState, { unchangedWrites: 0, initial: '12Return', reopened: { text: '4Come back', visible: true } });
  assert.deepEqual(result.card, { title: '<script>bad()</script>', rows: ['Prize<img src=x>', 'No value', '▶ Channel'],
    total: '<img src=x>', href: 'https://www.youtube.com/@TheSicilianWanderer', rel: 'noopener noreferrer', target: '_blank',
    unsafe: 0, visible: true, expired: true, unsafeLink: false });
  assert.deepEqual(result.callState, { who: '<img src=x>', unsafe: 0, labelReused: true, amountReused: true,
    pay: '€ 20', shortcut: 'X', noteRemoved: true, answer: 'yes' });
  assert.deepEqual(result.promptState, { label: 'Get in', model: 'Panda', key: 'F', hiddenKey: false, used: true,
    reopened: { label: 'Acchiana', hiddenKey: true } });
  assert.deepEqual(result.stadium, { goals: 1, score: 10, card: 'Goals1Points10Best 10', reused: true,
    banner: 'GOL!+10 points · +€ 2', reopened: 'Goals0Points0Best 10' });
  assert.deepEqual(result.police, { title: 'T’INCUCCIARU!', line: '<img src=x>', reused: true, fine: 'MULTA −€10', unsafe: 0 });
  assert.deepEqual(result.drinkState, { visible: true, label: 'Drink', price: 'Free', waiting: true, unchangedWrites: 0,
    reset: { visible: false, waiting: false, aria: 'true' }, reopened: { visible: true, waiting: false, aria: 'false' } });
  console.log('Event, call, vehicle, police, stadium and drink HUD updates and reopening passed.');
} finally {
  await browser?.close();
  server.close();
}

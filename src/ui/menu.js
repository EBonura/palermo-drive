// Render static menu descriptors; the screen owns action dispatch and focus.
// Labels and attributes come from trusted application configuration.
export function menuMarkup(entries, { label, chevron = '', compact = false } = {}) {
  return entries.filter(entry => entry.visible !== false).map(entry => {
    if (entry.entries) return `<div class="${entry.className}">${menuMarkup(entry.entries, { label, chevron, compact })}</div>`;
    const classes = ['pd-btn', compact && 'sm', entry.className].filter(Boolean).join(' ');
    const attrs = [entry.attributes, entry.hidden && 'hidden', entry.disabled && 'disabled', entry.selected != null && `aria-pressed="${!!entry.selected}"`].filter(Boolean).join(' ');
    return `<button class="${classes}" data-nav data-do="${entry.action}" ${attrs} type="button">${label(entry.label)}${entry.chevron === false ? '' : chevron}</button>`;
  }).join('');
}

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
  <use class="pd-logo-palm" href="#${id('palm')}" x="42" y="82" width="116" height="170"/>
  <use class="pd-logo-palm pd-logo-palm-distant" href="#${id('palm')}" x="126" y="152" width="70" height="104"/>
  <use class="pd-logo-palm" href="#${id('palm')}" x="566" y="92" width="112" height="164"/>
  <use class="pd-logo-palm pd-logo-palm-distant" href="#${id('palm')}" x="516" y="160" width="66" height="98"/>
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

export const MENU_CHEVRON = '<svg class="pd-chev" viewBox="0 0 12 18"><path d="M2 2l8 7-8 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function mainMenuMarkup(label, chevron = MENU_CHEVRON) {
  const IG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none"/></svg>';
  const igHandle = h => `<a href="https://www.instagram.com/${h}/" target="_blank" rel="noopener noreferrer">${IG}@${h}</a>`;   // the menu's neon handles
  const NOTE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M9 18.5a3 3 0 1 1-2-2.83V5.2l12-2.2v13.5a3 3 0 1 1-2-2.83V7.4L9 8.87z"/></svg>';
  return `<div class="pd-mbody"><div class="pd-mleft"><div class="pd-logo">${logoSVG('m')}</div>
      <div class="pd-msoc"><div class="pd-msh">${igHandle('izzy88izzy')}${igHandle('bonnie_studios_')}</div><a class="pd-msn" href="https://ig.me/m/izzy88izzy" target="_blank" rel="noopener noreferrer"><b>${NOTE}<span data-k="igHead"></span></b><span data-k="igMusic"></span></a></div></div>
    <nav class="pd-menu">
      ${menuMarkup([
        { action: 'drive', label: 'drive', className: 'drive' },
        { action: 'garage', label: 'garageName', attributes: 'data-garage', hidden: true },
        ...['missions', 'options', 'credits'].map(action => ({ action, label: action })),
      ], { label, chevron })}
    </nav></div>
    <div class="pd-mfoot"><div class="pd-vslot"></div></div>
`;
}

export const garagePanelMarkup = "<div class=\"pd-card pd-garage\"><div class=\"gx-root\"></div></div>";

export function welcomeMarkup({ label, radioChoices }) {
  return `<div class="pd-card pd-wel">
      <div class="pd-weltop"><div class="pd-welk" data-k="welTitle"></div><button class="pd-welback" data-nav data-do="back" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><span data-k="back"></span></button></div>
      <div class="pd-welnamerow">
        <input class="pd-namein pd-welname" data-nav type="text" maxlength="16" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="done">
        <div class="pd-welcash"><small data-k="welCash"></small><b></b></div>
      </div>
      <div class="pd-welsw">
        <div class="pd-welnet" role="group"><button data-nav data-wnet="on" type="button" aria-pressed="false"><i></i><span data-k="netOn"></span></button><button data-nav data-wnet="off" type="button" aria-pressed="true"><span data-k="netOff"></span></button></div>
        <div class="pd-welnote"></div>
      </div>
      <div class="pd-welsw">
        ${radioChoices}
        <div class="pd-welradnote"></div>
      </div>
      <div class="pd-welcust">
        <button class="pd-welcard" data-nav data-do="garage" type="button"><small data-k="welRide"></small><b class="pd-welveh"></b><span data-k="welCustom"></span><svg class="pd-weled" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/></svg></button>
        <button class="pd-welcard" data-nav data-do="welDriver" type="button"><small data-k="welDriverT"></small><b data-k="welEdit"></b><span data-k="welDriver"></span><svg class="pd-weled" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/></svg></button>
      </div>
      <div class="pd-weltips">
        <div class="pd-weltiph" data-k="welTips"></div>
        <p><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18v-6a5 5 0 0 1 10 0v6"/><path d="M5 18h14v3H5z"/><path d="M12 2v2M4.2 5.2l1.4 1.4M19.8 5.2l-1.4 1.4"/></svg><span data-k="welCops"></span></p>
        <p><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17v.5"/></svg><span data-k="welFermo"></span></p>
      </div>
      <div class="pd-welearn" data-k="welEarn"></div>
      <div class="pd-welgo"><button class="pd-btn drive" data-nav data-do="welGo" type="button">${label('welGo')}</button></div>
    </div>`;
}

export function startScreenMarkup({ backButton }) {
  return `<div class="pd-mp" data-view="map"></div>
    <div class="pd-sbar">
      ${backButton}
      <h2 class="pd-h" data-k="startQ" data-two></h2>
      <div class="pd-seg pd-starttabs"><button class="pd-segb" data-nav data-do="viewMap" aria-pressed="true" type="button"><span data-k="tabMap"></span></button><button class="pd-segb" data-nav data-do="viewList" aria-pressed="false" type="button"><span data-k="tabList"></span></button></div>
    </div>
    <div class="pd-sl pd-card"><div class="pd-stack pd-liveries pd-startlist"></div></div>`;
}

export function bindNameInput(input, { cleanName, readName, writeName, signal } = {}) {
  const save = () => {
    const name = cleanName(input.value);
    if (name && name !== readName()) writeName(name);
    input.value = readName();
  };
  const opts = signal ? { signal } : undefined;
  input.addEventListener('change', save, opts);
  input.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Enter') save(); else input.value = readName();
    input.blur();
  }, opts);
  return save;
}

export function fitCardZoom(card) {
  card.style.zoom = '';
  const need = card.scrollHeight, have = card.clientHeight;
  if (need > have + 1) card.style.zoom = Math.max(0.5, have / need).toFixed(3);
}

export function stationSummary(station, langIndex) {
  return `${station.name} · ${station.sub[langIndex]} · ${station.trackCount} ${langIndex ? 'tracks' : 'brani'}`;
}

export function createWelcomeSummary(root, { name, readName, garage, vehicles, stations, formatWallet, setPressed, setText }) {
  const cash = root.querySelector('.pd-welcash b'), vehicle = root.querySelector('.pd-welveh');
  const note = root.querySelector('.pd-welradnote'), buttons = root.querySelectorAll('.pd-welst3 button');
  return (language, stationId) => {
    if (root.ownerDocument.activeElement !== name) {
      const currentName = readName();
      if (name.value !== currentName) name.value = currentName;
    }
    const ride = vehicles.find(item => item.id === garage.type) || vehicles[0];
    const station = stations.find(item => item.id === stationId) || stations[0];
    setText(cash, formatWallet(garage.cash));
    setText(vehicle, language ? ride.name_en : ride.name_it);
    for (const button of buttons) setPressed(button, button.dataset.st === station.id);
    setText(note, stationSummary(station, language));
  };
}

export function updateWelcomeNetwork(buttons, note, on, text, setPressed, setText) {
  for (const button of buttons) setPressed(button, (button.dataset.wnet === 'on') === on);
  setText(note, text);
  note.classList.remove('warn');
}

export function updateStartTabs(screen, view, setPressed) {
  for (const button of screen.querySelectorAll('.pd-starttabs [data-do]')) setPressed(button, (button.dataset.do === 'viewMap') === (view === 'map'));
}

export function startListMarkup(quarters, spots, { actionMarkup, escape, chevron = MENU_CHEVRON }) {
  const byQuarter = new Map(quarters.map(q => [q.name, []]));
  spots.forEach((spot, index) => byQuarter.get(spot.q)?.push([spot, index]));
  const order = quarters.map((q, index) => [q, index]).sort((a, b) => (a[0].x ** 2 + a[0].z ** 2) - (b[0].x ** 2 + b[0].z ** 2));
  return order.map(([q, index]) => actionMarkup('pd-qh', `data-pt="q:${index}"`, `<span class="pd-in">${escape(q.name)}</span>${chevron}`)
    + byQuarter.get(q.name).map(([spot, spotIndex]) => actionMarkup('pd-poi', `data-pt="s:${spotIndex}"`, `<span class="pd-in">${escape(spot.name)}</span>`)).join('')).join('');
}

export function localizeElement(element, messages, pick, formatted = false) {
  const value = messages[element.dataset.k];
  if (value === undefined) return;
  const text = String(pick(value));
  const sub = formatted && element.hasAttribute('data-sub');
  if (formatted && (sub || element.hasAttribute('data-two'))) {
    const count = sub ? 2 : 1;
    let lines = element.children;
    if (element.childNodes.length !== count || lines.length !== count ||
        [...lines].some((line, i) => line.tagName !== 'SPAN' || line.className !== `pd-l${i + 1}`)) {
      lines = Array.from({ length: count }, (_, i) => {
        const line = element.ownerDocument.createElement('span');
        line.className = `pd-l${i + 1}`;
        return line;
      });
      element.replaceChildren(...lines);
    }
    const first = sub ? element.dataset.sub : text;
    if (lines[0].textContent !== first) lines[0].textContent = first;
    if (sub && lines[1].textContent !== text) lines[1].textContent = text;
  } else if (element.children.length || element.textContent !== text) {
    element.textContent = text;
  }
}

export function localizeTree(root, messages, pick, formatted = false) {
  for (const element of root.querySelectorAll('[data-k]')) localizeElement(element, messages, pick, formatted);
}

export const directionKeys = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
export const visibleControls = (root, selector) => [...root.querySelectorAll(selector)].filter(element => element.offsetParent !== null);

export const MENU_KEYS = { ...Object.fromEntries(Object.entries(directionKeys).map(([direction, key]) => [key, direction])),
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', Escape: 'back', Backspace: 'back', KeyP: 'pause' };

export function navigateMenu(event, action, screen, { windowOnly = false, prepared = false } = {}) {
  if (Object.hasOwn(directionKeys, action)) {
    if (!prepared) { event.preventDefault(); document.documentElement.classList.add('pd-kb'); }
    moveMenuFocus(action, visibleControls(screen, '[data-nav]'));
  } else if (action === 'ok' && !event.repeat && (!windowOnly || event.target === window) && screen.contains(document.activeElement)) {
    if (!prepared) event.preventDefault();
    document.activeElement.click();
  }
}

export function moveMenuFocus(dir, items, a = document.activeElement) {
  if (!items.length) return;
  if (!items.includes(a)) { items[0].focus({ preventScroll: true }); return; }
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
}

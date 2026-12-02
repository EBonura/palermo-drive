// Lightweight Drive startup path: Welcome and 2D Start Map without Three.js,
// WebGL, core.bin, or Garage 3D construction. Destination tiles prefetch only
// after the player selects a start point.
import STATIONS from '../../assets/audio/radio-stations.json' with { type: 'json' };
import startPoints from '../../assets/gameplay/start-points.json' with { type: 'json' };
import pubPlacesData from '../../assets/missions/pub-places.json' with { type: 'json' };
import TAPES from '../../assets/missions/tapes.json' with { type: 'json' };
import messages from '../../assets/ui/menu-messages.json' with { type: 'json' };
import { esc } from '../esc.js';
import { getLang } from '../lang.js';
import { createScreenGate, sharedResources } from '../resource-manager.js';
import { cleanName, formatWallet, garage, readName, VEHICLES, writeName, writeOffline } from '../vehicles/garage.js';
import { actionMarkup, setPressed } from './components.js';
import { directionKeys, MENU_CHEVRON, MENU_KEYS, moveMenuFocus, startScreenMarkup, visibleControls, welcomeMarkup } from './menu.js';
import { applyStoredSettings, DEFAULT_SETTINGS, OPTS, readSavedSettings, saveSettings, settingChoicesMarkup } from './settings.js';

const LAT0 = 38.11572, LON0 = 13.36126;
const KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KZ = 110540;
const proj = (lat, lon) => [(lon - LON0) * KX, -(lat - LAT0) * KZ];
const TILE_SIZE = 500, GUARD_RADIUS = 150;
const TAPE_KEY = 'palermoDrive.tapes.v1';

let placesCache = null;
function getPlaces() {
  if (placesCache) return placesCache;
  const quarters = startPoints.quarters.map(([name, la, lo]) => {
    const [x, z] = proj(la, lo);
    return { name, x, z };
  });
  const nearestQ = (x, z) => {
    let best = '', bestD = Infinity;
    for (const q of quarters) {
      const d = (q.x - x) ** 2 + (q.z - z) ** 2;
      if (d < bestD) { bestD = d; best = q.name; }
    }
    return best;
  };
  const rawSpots = [...startPoints.spots, ...pubPlacesData.POI_SPOTS, ...startPoints.towns, startPoints.landfill];
  const spots = rawSpots.map(sp => {
    const [x, z] = proj(sp[1], sp[2]);
    return { name: sp[0], x, z, q: sp[3] && quarters.some(q => q.name === sp[3]) ? sp[3] : nearestQ(x, z) };
  });
  placesCache = { quarters, spots, nearestQ };
  return placesCache;
}

function readFoundTapes() {
  const found = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(TAPE_KEY));
    if (Array.isArray(saved)) for (const id of saved) found.add(id);
  } catch { /* private mode */ }
  return found;
}

function getStartupTapes() {
  const { nearestQ } = getPlaces();
  const found = readFoundTapes();
  return TAPES.filter(t => t.x !== null).map(t => {
    const [px, pz] = proj(t.lat, t.lon);
    return { x: t.x, z: t.z, found: found.has(t.id), title: t.title, place: t.place, quartiere: nearestQ(px, pz) };
  });
}

let tileShimPromise = null;
function ensureTileShim() {
  if (typeof __PD_TILES__ === 'undefined' || !__PD_TILES__) return Promise.resolve();
  return tileShimPromise ??= import('pd-tile-shim').then(mod => mod.installTileShim());
}

function prefetchManifest(signal) {
  return ensureTileShim().then(() => sharedResources.acquire(
    'world:manifest:world/',
    s => fetch(new URL('world/manifest.json', document.baseURI).href, { signal: s }).then(r => {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }),
    { signal, cache: true },
  ));
}

function prefetchStartMapData(signal) {
  return sharedResources.acquire(
    'startmap:data',
    s => fetch(new URL('assets/ui/startmap.json', document.baseURI).href, { signal: s }).then(r => {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }),
    { signal, cache: true },
  );
}

function rectDist(x, z, i, j) {
  const x0 = i * TILE_SIZE, z0 = j * TILE_SIZE;
  const dx = Math.max(x0 - x, 0, x - (x0 + TILE_SIZE));
  const dz = Math.max(z0 - z, 0, z - (z0 + TILE_SIZE));
  return Math.hypot(dx, dz);
}

// Prefetch only the selected tile and guard neighbours after player choice is locked in.
function prefetchSelectedTiles(x, z) {
  const manifest = sharedResources.get('world:manifest:world/');
  if (!manifest?.tiles) return;
  window.__pdHurry = () => 2;
  const targets = [];
  for (let i = Math.floor((x - GUARD_RADIUS) / TILE_SIZE); i <= Math.floor((x + GUARD_RADIUS) / TILE_SIZE); i++) {
    for (let j = Math.floor((z - GUARD_RADIUS) / TILE_SIZE); j <= Math.floor((z + GUARD_RADIUS) / TILE_SIZE); j++) {
      const id = i + '_' + j;
      if (!manifest.tiles[id]) continue;
      const d = rectDist(x, z, i, j);
      if (d < GUARD_RADIUS) targets.push({ id, d });
    }
  }
  targets.sort((a, b) => a.d - b.d);
  for (const { id } of targets) {
    const key = 'world:tile:' + id;
    if (sharedResources.has(key)) continue;
    sharedResources.acquire(
      key,
      signal => fetch(new URL('world/tiles/' + id + '.json', document.baseURI).href, { signal }).then(r => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }),
      { cache: true },
    ).catch(() => {});
  }
}

export function openStartupDrive({ host, onBack, onGarage, onLaunch }) {
  const params = new URLSearchParams(location.search);
  const saved = readSavedSettings();
  const settings = { ...DEFAULT_SETTINGS };
  const livery = applyStoredSettings(settings, saved, params);
  const onlineAllowed = (typeof __PD_ONLINE__ === 'undefined' || __PD_ONLINE__) && params.get('p2p') !== 'off';
  const two = key => `<span class="pd-in" data-k="${key}" data-two></span>`;
  const radioChoices = settingChoicesMarkup(OPTS.find(o => o.key === 'radioStation'), {
    groupClass: 'pd-welnet pd-welst3', buttonClass: '', attribute: 'st', escape: esc,
  });

  const welScreen = document.createElement('section');
  welScreen.className = 'pd-screen pd-s-welcome pd-wel-standalone on';
  welScreen.dataset.name = 'welcome';
  welScreen.innerHTML = welcomeMarkup({ label: two, radioChoices });

  const startScreen = document.createElement('section');
  startScreen.className = 'pd-screen pd-s-start pd-gone';
  startScreen.dataset.name = 'start';
  startScreen.dataset.view = 'map';
  startScreen.innerHTML = startScreenMarkup({ backButton: actionMarkup('', 'data-do="back"', two('back')) });

  host.append(welScreen, startScreen);
  host.dataset.screen = 'welcome';

  const welCard = welScreen.querySelector('.pd-wel');
  const welName = welScreen.querySelector('.pd-welname');
  const welNet = [...welScreen.querySelectorAll('[data-wnet]')];
  const welNote = welScreen.querySelector('.pd-welnote');
  const startBox = startScreen.querySelector('.pd-startlist');
  const listeners = new AbortController();
  const { signal } = listeners;
  const preloadGate = createScreenGate();
  const preload = preloadGate.begin();

  // Non-invasive predictive preload while on Welcome: manifest + 2D startmap only (zero tiles / zero WebGL).
  const startMapModPromise = import('../startmap.js');
  prefetchManifest(preload.signal).catch(() => {});
  prefetchStartMapData(preload.signal).catch(() => {});

  let active = 'welcome', welPick = onlineAllowed ? null : false, onlineChoice = false;
  let startMap = null, startView = 'map', listDone = false, inGarage = false, closed = false;
  const li = () => getLang() === 'it' ? 0 : 1;

  function applyLangTo(el) {
    const s = messages[el.dataset.k];
    if (!s) return;
    const text = s[li()];
    if (el.hasAttribute('data-two')) el.innerHTML = `<span class="pd-l1">${esc(text)}</span>`;
    else el.textContent = text;
  }

  function syncWelNet() {
    const on = onlineAllowed && welPick !== false;
    for (const b of welNet) setPressed(b, (b.dataset.wnet === 'on') === on);
    welNote.textContent = messages[on ? 'welNetOn' : 'welNetOff'][li()];
    welNote.classList.remove('warn');
  }

  function fitWelcome() {
    if (closed || active !== 'welcome' || inGarage) return;
    welCard.style.zoom = '';
    const need = welCard.scrollHeight, have = welCard.clientHeight;
    if (need > have + 1) welCard.style.zoom = Math.max(0.5, have / need).toFixed(3);
  }

  function renderWelcome() {
    const i = li();
    for (const el of welScreen.querySelectorAll('[data-k]')) applyLangTo(el);
    for (const el of startScreen.querySelectorAll('[data-k]')) applyLangTo(el);
    welName.placeholder = messages.namePh[i];
    if (document.activeElement !== welName) welName.value = readName();
    const v = VEHICLES.find(x => x.id === garage.type) || VEHICLES[0];
    welScreen.querySelector('.pd-welcash b').textContent = formatWallet(garage.cash);
    welScreen.querySelector('.pd-welveh').textContent = i ? v.name_en : v.name_it;
    const stn = STATIONS.find(x => x.id === settings.radioStation) || STATIONS[0];
    for (const b of welScreen.querySelectorAll('.pd-welst3 button')) setPressed(b, b.dataset.st === stn.id);
    welScreen.querySelector('.pd-welradnote').textContent = `${stn.name} · ${stn.sub[i]} · ${stn.trackCount} ${i ? 'tracks' : 'brani'}`;
    syncWelNet();
    startMap?.applyLang();
  }

  function saveName() {
    const name = cleanName(welName.value);
    if (name && name !== readName()) writeName(name);
    welName.value = readName();
  }

  welName.addEventListener('change', saveName, { signal });
  welName.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Enter') saveName(); else welName.value = readName();
    welName.blur();
  }, { signal });

  for (const b of welScreen.querySelectorAll('.pd-welst3 button')) {
    b.addEventListener('click', () => {
      settings.radioStation = b.dataset.st;
      saveSettings({ ...saved, ...settings }, getLang(), livery);
      renderWelcome();
    }, { signal });
  }

  for (const b of welNet) {
    b.addEventListener('click', () => {
      if (b.dataset.wnet === 'on') {
        if (!onlineAllowed) return;
        saveName();
        if (!readName()) {
          welNote.textContent = messages.welNeedName[li()];
          welNote.classList.add('warn');
          welName.focus();
          return;
        }
      }
      welPick = b.dataset.wnet === 'on';
      writeOffline(!welPick);
      syncWelNet();
    }, { signal });
  }

  function renderList() {
    if (listDone) return;
    listDone = true;
    const { quarters, spots } = getPlaces();
    const by = new Map(quarters.map(q => [q.name, []]));
    spots.forEach((s, i) => by.get(s.q)?.push([s, i]));
    const order = quarters.map((q, i) => [q, i]).sort((a, b) => (a[0].x ** 2 + a[0].z ** 2) - (b[0].x ** 2 + b[0].z ** 2));
    startBox.innerHTML = order.map(([q, i]) => actionMarkup('pd-qh', `data-pt="q:${i}"`, `<span class="pd-in">${esc(q.name)}</span>${MENU_CHEVRON}`)
      + by.get(q.name).map(([s, j]) => actionMarkup('pd-poi', `data-pt="s:${j}"`, `<span class="pd-in">${esc(s.name)}</span>`)).join('')).join('');
  }

  function setStartView(view) {
    startView = view;
    startScreen.dataset.view = view;
    for (const b of startScreen.querySelectorAll('.pd-starttabs [data-do]')) {
      setPressed(b, (b.dataset.do === 'viewMap') === (view === 'map'));
    }
    if (view === 'map') startMap?.show();
    else { startMap?.hide(); renderList(); }
  }

  function selectStartPoint(x, z) {
    if (closed) return;
    window.__pdPendingStart = { x, z, onlineChoice };
    prefetchSelectedTiles(x, z);
    close(false);
    onLaunch?.();
  }

  async function openStartMap() {
    if (closed) return;
    active = 'start';
    host.dataset.screen = 'start';
    welScreen.classList.remove('on');
    welScreen.classList.add('pd-gone');
    startScreen.classList.remove('pd-gone');
    startScreen.classList.add('on');
    if (!startMap) {
      const [{ createStartMap }] = await Promise.all([
        startMapModPromise,
        prefetchManifest(preload.signal).catch(() => {}),
      ]);
      if (closed || active !== 'start') return;
      const { quarters, spots } = getPlaces();
      const worldStub = { get manifest() { return sharedResources.get('world:manifest:world/') || null; } };
      startMap = createStartMap({
        host: startScreen.querySelector('.pd-mp'),
        world: worldStub,
        D: null,
        spots,
        quarters,
        getLang,
        getCar: () => null,
        getEvents: () => [],
        getPlayers: () => [],
        getTapes: getStartupTapes,
        getMarkers: () => [],
        getDangerZone: () => null,
        onStart: (x, z, item) => {
          const go = item?.ref?.go;
          selectStartPoint(go ? go[0] : x, go ? go[1] : z);
        },
      });
      if (params.has('mapdebug')) window.__pdMap = startMap;
      startMap.applyLang();
    }
    setStartView(startView);
    startScreen.querySelector('.pd-starttabs [aria-pressed=true]')?.focus({ preventScroll: true });
  }

  function showWelcome() {
    if (closed) return;
    active = 'welcome';
    host.dataset.screen = 'welcome';
    startMap?.hide();
    startScreen.classList.remove('on');
    startScreen.classList.add('pd-gone');
    welScreen.classList.remove('pd-gone');
    welScreen.classList.add('on');
    renderWelcome();
    setTimeout(fitWelcome, 30);
    welScreen.querySelector('[data-do=welGo]')?.focus({ preventScroll: true });
  }

  function close(abortPreloads = true) {
    if (closed) return;
    closed = true;
    if (abortPreloads) preloadGate.cancel();
    listeners.abort();
    unsubscribeGarage();
    startMap?.hide();
    welScreen.remove();
    startScreen.remove();
  }

  function openGarageFromWelcome(driver) {
    if (inGarage || closed) return;
    inGarage = true;
    welScreen.classList.remove('on');
    welScreen.inert = true;
    Promise.resolve(onGarage?.({
      driver,
      onReturn: () => {
        inGarage = false;
        if (closed) return;
        welScreen.inert = false;
        showWelcome();
      },
    })).catch(() => {
      inGarage = false;
      if (!closed) { welScreen.inert = false; showWelcome(); }
    });
  }

  welScreen.addEventListener('click', e => {
    if (inGarage || closed) return;
    const btn = e.target.closest('button[data-do]');
    if (!btn) return;
    if (btn.dataset.do === 'back') { close(true); onBack?.(); return; }
    if (btn.dataset.do === 'garage') return openGarageFromWelcome(false);
    if (btn.dataset.do === 'welDriver') return openGarageFromWelcome(true);
    if (btn.dataset.do === 'welGo') {
      saveName();
      if (onlineAllowed && welPick !== false) {
        if (!readName()) {
          welNote.textContent = messages.welNeedName[li()];
          welNote.classList.add('warn');
          welName.focus();
          return;
        }
        onlineChoice = true;
        writeOffline(false);
      } else {
        onlineChoice = false;
        writeOffline(true);
      }
      void openStartMap();
    }
  }, { signal });

  startScreen.addEventListener('click', e => {
    if (closed) return;
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.pt != null) {
      const { quarters, spots } = getPlaces();
      const [kind, idx] = btn.dataset.pt.split(':');
      const item = (kind === 'q' ? quarters : spots)[+idx];
      if (item) selectStartPoint(item.x, item.z);
      return;
    }
    if (btn.dataset.do === 'back') return showWelcome();
    if (btn.dataset.do === 'viewMap') return setStartView('map');
    if (btn.dataset.do === 'viewList') return setStartView('list');
    if (btn.dataset.do === 'mapgo') return startMap?.startSelected();
  }, { signal });

  addEventListener('keydown', e => {
    if (closed || inGarage || e.target?.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
    const action = MENU_KEYS[e.code];
    if (active === 'start') {
      if (e.code === 'KeyL') {
        e.preventDefault();
        document.documentElement.classList.add('pd-kb');
        setStartView(startView === 'map' ? 'list' : 'map');
        return;
      }
      if (startView === 'map' && startMap?.key(e.code, e.shiftKey)) {
        e.preventDefault();
        document.documentElement.classList.add('pd-kb');
        return;
      }
      if (action === 'back' && !e.repeat) {
        e.preventDefault();
        if (startView === 'map' && startMap?.closePop()) return;
        showWelcome();
        return;
      }
    } else if (action === 'back' && !e.repeat) {
      e.preventDefault();
      close(true);
      onBack?.();
      return;
    }
    const screen = active === 'start' ? startScreen : welScreen;
    if (Object.hasOwn(directionKeys, action)) {
      e.preventDefault();
      document.documentElement.classList.add('pd-kb');
      moveMenuFocus(action, visibleControls(screen, '[data-nav]'));
    } else if (action === 'ok' && !e.repeat && screen.contains(document.activeElement)) {
      e.preventDefault();
      document.activeElement.click();
    }
  }, { signal });

  addEventListener('pd-viewport', () => { fitWelcome(); if (active === 'start' && startView === 'map') startMap?.resize(); }, { signal });
  addEventListener('resize', () => { fitWelcome(); if (active === 'start' && startView === 'map') startMap?.resize(); }, { signal });
  addEventListener('pd-lang', renderWelcome, { signal });
  const unsubscribeGarage = garage.onChange(renderWelcome);

  renderWelcome();
  setTimeout(fitWelcome, 30);
  welScreen.querySelector('[data-do=welGo]')?.focus({ preventScroll: true });

  return { dispose: () => close(true) };
}

// Files the first view cannot do without, asked for as soon as the game's code runs. Whoever needs one comes for it seconds later on a phone (the vehicles, the crowd and the menus are built in
// between, all on the main thread), and until then the line stood idle. take() gives the answer already on its way, or asks for the file as before.
const asked = new Map();

export function askEarly(url) {
  const p = fetch(url);
  p.catch(() => {});   // take() asks again
  asked.set(url, p);
}
export function take(url) {
  const p = asked.get(url);
  if (!p) return fetch(url);
  asked.delete(url);
  return p.catch(() => fetch(url));
}
// The city stands: what nobody came for (the game began somewhere else) is let go, answer and all.
export function dropEarly() {
  for (const p of asked.values()) p.then(r => r.body?.cancel()).catch(() => {});
  asked.clear();
}

// The game opens on the flight over the old town (src/ui/ui.js FLY), so the tiles in its first picture are always these, the nearest first.
const FIRST_TILES = ['-1_0', '0_0', '-1_-1', '0_-1', '1_0', '1_-1', '0_-2', '1_1', '1_-2'];
export function askFirstView() {
  const Q = new URLSearchParams(location.search), at = p => new URL(p, document.baseURI).href;
  if (Q.has('worldurl')) return;   // another bake of the city (src/city/world.js)
  for (const p of ['world/manifest.json', 'assets/world/walls.json', ...FIRST_TILES.map(id => 'world/tiles/' + id + '.json'), 'assets/world/far.bin', 'assets/world/hills.bin']) askEarly(at(p));
}

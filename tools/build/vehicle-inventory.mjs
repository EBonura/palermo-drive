// Offline inventory of the actual runtime constructors, not a rendering benchmark.
import { registerHooks } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const paths = ['assets/traffic/models.js', 'src/vehicles/vehicle-models.js',
  'src/vehicles/vehicle-art.js', 'src/trams.js', 'src/engine/assets/compiled.js'];
const hashes = () => Object.fromEntries(paths.map(path =>
  [path, createHash('sha256').update(readFileSync(path)).digest('hex')]));
const sourceHashes = hashes();
const libraries = new URL('./node_modules/three/', import.meta.url);
registerHooks({ resolve(specifier, context, next) {
  if (specifier === 'three') return { url: new URL('build/three.module.js', libraries).href, shortCircuit: true };
  if (specifier.startsWith('three/addons/')) return { url: new URL('examples/jsm/' + specifier.slice(13), libraries).href, shortCircuit: true };
  return next(specifier, context);
} });
const gradient = { addColorStop() {} };
const context = new Proxy({}, { get: (_, name) => name.startsWith('create') ? () => gradient : () => {} });
globalThis.document = { createElement: () => ({ getContext: () => context }), getElementById: () => null };
globalThis.window = { PALERMO_DATA: { bounds: [-10000, -10000, 10000, 10000] } };
globalThis.location = { search: '' };
globalThis.Image = class {};
globalThis.requestAnimationFrame = () => {};
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null } });

const THREE = await import('three');
const traffic = await import('../../assets/traffic/models.js');
const { buildVehicleModel } = await import('../../src/vehicles/vehicle-models.js');
const { VEHICLES, EVENT_VEHICLES, defaultLivery } = await import('../../src/vehicles/garage.js');
const { hooks } = await import('../../src/core.js');
const { initTrams, tramStats } = await import('../../src/trams.js');
const { manifest } = await import('../../src/engine/assets/compiled.js');

function geometry(g) {
  g.computeBoundingBox();
  return {
    vertices: g.attributes.position.count,
    triangles: (g.index?.count ?? g.attributes.position.count) / 3,
    bytes: Object.values(g.attributes).reduce((n, a) => n + a.array.byteLength, g.index?.array.byteLength ?? 0),
    bounds: [g.boundingBox.min.toArray(), g.boundingBox.max.toArray()].map(p => p.map(v => +v.toFixed(3))),
  };
}
function models(map) {
  return Object.fromEntries(Object.entries(map).map(([name, g]) => {
    const stats = geometry(g);
    g.dispose();
    return [name, stats];
  }));
}
const mat = traffic.makeMaterial();
const out = {
  method: 'Node runtime constructors; no renderer; player rig.meshes only; default livery and no upgrades',
  node: process.version, three: THREE.REVISION, catalogHash: manifest.hash,
  sourceHashes,
  trafficMaterial: { transparent: mat.transparent, opacity: mat.opacity, depthWrite: mat.depthWrite, vertexColors: mat.vertexColors },
  traffic: models(traffic.buildModels()), parked: models(traffic.buildParkedModels()), special: models(traffic.buildPoliceModels()),
  extras: models({ busSigns: traffic.busSignGeometry(), carrettoDecal: traffic.carrettoDecalGeometry(), apeTarp: traffic.apePick('tarp').geometry() }),
  player: {},
};
for (const { id } of [...VEHICLES, ...EVENT_VEHICLES]) {
  const rig = buildVehicleModel({ type: id, livery: defaultLivery(id), parts: {} });
  const meshes = rig.meshes, materials = new Set(meshes.flatMap(mesh => [].concat(mesh.material)));
  const stats = meshes.map(mesh => geometry(mesh.geometry));
  out.player[id] = {
    meshes: meshes.length, materials: materials.size, transparentMeshes: meshes.filter(mesh => [].concat(mesh.material).some(m => m.transparent)).length,
    vertices: stats.reduce((n, s) => n + s.vertices, 0), triangles: stats.reduce((n, s) => n + s.triangles, 0),
    bytes: stats.reduce((n, s) => n + s.bytes, 0), wheels: rig.wheels.length,
  };
  rig.dispose();
}
hooks.ground = () => 0;
const scene = new THREE.Scene();
initTrams({ raised: () => false, scene });
const tram = scene.getObjectByName('trams');
out.tram = { ...geometry(tram.geometry), instances: tram.count, stats: tramStats(), transparent: tram.material.transparent };
if (JSON.stringify(sourceHashes) !== JSON.stringify(hashes())) throw new Error('Vehicle sources changed during measurement; retry.');
console.log(JSON.stringify(out, null, 2));

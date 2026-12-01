import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { entries, manifest } from '../src/engine/assets/compiled.js';
import { createMeshBuilder } from '../src/geometry/mesh-builder.js';
import { createFurnitureCatalog, createFurnitureMaterial } from '../src/props/street-furniture.js';

const el = id => document.getElementById(id);
const select = el('asset'), variant = el('variant');
const host = el('preview'), metadata = el('metadata');
const started = performance.now();
const catalog = createFurnitureCatalog(entries);
const validatedMs = performance.now() - started;
const models = new Map(), materials = new Map();
const generated = performance.now();
catalog.register(createMeshBuilder(THREE), hex => new THREE.Color(hex), (key, geometry, material) => {
  if (!materials.has(material.dbl)) {
    materials.set(material.dbl, createFurnitureMaterial(THREE, material.dbl));
  }
  models.set(key, { geometry, material: materials.get(material.dbl) });
});
const generatedMs = performance.now() - generated;
const props = entries.filter(entry => entry.definition.category === 'prop');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
host.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#272e31');
const camera = new THREE.PerspectiveCamera(42, 1, 0.02, 100);
const orbit = new OrbitControls(camera, renderer.domElement);
scene.add(new THREE.HemisphereLight('#f5faff', '#7d6a56', 2.4));
const light = new THREE.DirectionalLight('#fff0dc', 2.6);
light.position.set(3, 5, 2);
scene.add(light, new THREE.GridHelper(12, 24, '#627374', '#405052'), new THREE.AxesHelper(0.5));
const colliderMaterial = new THREE.LineBasicMaterial({ color: '#ffc16b' });
const colliders = new THREE.Group();
scene.add(colliders);

const render = () => renderer.render(scene, camera);
orbit.addEventListener('change', render);
new ResizeObserver(() => {
  const { clientWidth: width, clientHeight: height } = host;
  if (!width || !height) return;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
  render();
}).observe(host);

let mesh, bounds;
function show() {
  const { source } = props.find(entry => entry.definition.id === select.value);
  const asset = catalog.registry.get(select.value, variant.value || undefined);
  const key = variant.value ? select.value + ':' + variant.value : select.value;
  const { geometry, material } = models.get(key);
  if (mesh) {
    scene.remove(mesh, bounds);
    bounds.dispose();
  }
  for (const child of [...colliders.children]) {
    colliders.remove(child);
    child.geometry.dispose();
  }
  mesh = new THREE.Mesh(geometry, material);
  geometry.computeBoundingBox();
  bounds = new THREE.Box3Helper(geometry.boundingBox, '#9ccaff');
  bounds.visible = el('bounds').checked;
  scene.add(mesh, bounds);
  for (const [x, z, radius] of asset.collider.c) {
    const points = Array.from({ length: 48 }, (_, index) => {
      const t = index * Math.PI / 24;
      return new THREE.Vector3(x + Math.cos(t) * radius, 0.02, z + Math.sin(t) * radius);
    });
    colliders.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), colliderMaterial));
  }
  colliders.visible = el('colliders').checked;
  const size = geometry.boundingBox.getSize(new THREE.Vector3());
  const extent = Math.max(size.length(), 0.25);
  orbit.target.copy(geometry.boundingBox.getCenter(new THREE.Vector3()));
  camera.position.copy(orbit.target).add(new THREE.Vector3(1.05, 0.7, 1.25).multiplyScalar(extent));
  orbit.update();
  const vertices = geometry.attributes.position.count;
  metadata.textContent = [
    source, key + ' | ' + vertices + ' vertices | ' + vertices / 3 + ' triangles',
    size.toArray().map(value => value.toFixed(2)).join(' × ') + ' m (X/Y/Z)',
    asset.material + ' | Instanced by model and cell in game',
    new Set([...models.values()].map(model => model.geometry)).size + ' catalog geometries / ' + materials.size + ' materials',
    'Registry ' + validatedMs.toFixed(2) + ' ms | generation ' + generatedMs.toFixed(2) + ' ms',
    'Catalog ' + manifest.hash.slice(0, 12),
  ].join('\n');
  metadata.style.whiteSpace = 'pre-line';
  el('definition').textContent = JSON.stringify(asset, null, 2);
  render();
}

function selectAsset() {
  const { definition } = props.find(entry => entry.definition.id === select.value);
  variant.replaceChildren(new Option('Base', ''), ...Object.keys(definition.variants ?? {}).map(id => new Option(id, id)));
  variant.disabled = variant.options.length < 2;
  show();
}

select.replaceChildren(...props.map(({ definition }) => new Option(definition.id, definition.id)));
select.addEventListener('change', selectAsset);
variant.addEventListener('change', show);
el('colliders').addEventListener('change', event => { colliders.visible = event.target.checked; render(); });
el('bounds').addEventListener('change', event => { bounds.visible = event.target.checked; render(); });
selectAsset();

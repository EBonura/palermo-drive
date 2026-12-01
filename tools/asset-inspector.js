import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { entries, manifest } from '../src/engine/assets/compiled.js';
import { assetValidators } from '../src/engine/assets/validators.js';
import { createMeshBuilder } from '../src/geometry/mesh-builder.js';
import { CompositionModelBuilder } from '../src/geometry/composition-model.js';
import { resolveModel } from '../src/geometry/composition-schema.js';
import { createCompositionPreview } from './asset-inspector-composition.js';
import { createFurnitureCatalog, createFurnitureMaterial } from '../src/props/street-furniture.js';
import { treeDetail } from '../src/tree-detail.js';
import { registerParkedVehicles } from '../src/props/parked-vehicles.js';
import { buildBusPreviewGeometry, busGlassGeometry, buildParkedModels, makeMaterial as makeParkedMaterial } from '../assets/traffic/models.js';
import { buildRuntimePreview } from './asset-inspector-runtime.js';

const el = id => document.getElementById(id);
const select = el('asset'), variant = el('variant');
const host = el('preview'), metadata = el('metadata');
const started = performance.now();
const catalog = createFurnitureCatalog(entries);
const validatedMs = performance.now() - started;
const models = new Map(), materials = new Map();
const MeshBuilder = createMeshBuilder(THREE);
const color = hex => new THREE.Color(hex);
const composer = new CompositionModelBuilder(MeshBuilder, color, catalog.registry);
const architectureMaterials = new Map();
function materialFor(id) {
  const definition = id == null ? { doubleSided: false } : catalog.registry.get(id);
  if (definition.generator === 'architectural-material') {
    if (!architectureMaterials.has(id)) architectureMaterials.set(id, new THREE.MeshStandardMaterial({
      color: definition.color, vertexColors: true, roughness: 0.9,
      side: definition.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    }));
    return architectureMaterials.get(id);
  }
  const { doubleSided } = definition;
  if (!materials.has(doubleSided)) materials.set(doubleSided, createFurnitureMaterial(THREE, doubleSided));
  return materials.get(doubleSided);
}
const generated = performance.now();
catalog.register(MeshBuilder, color, (key, geometry, material) => {
  const materialKey = material.detailShading ? 'tree-detail' : material.dbl;
  if (!materials.has(materialKey)) {
    const base = createFurnitureMaterial(THREE, material.dbl);
    materials.set(materialKey, material.detailShading ? treeDetail(base) : base);
  }
  models.set(key, { geometry, material: materials.get(materialKey) });
});
materials.set('traffic-paint', makeParkedMaterial());
registerParkedVehicles(catalog.registry, buildParkedModels, (model, geometry, appearance) => {
  models.set('parked-' + model, { geometry, material: materials.get(appearance) });
});
const generatedMs = performance.now() - generated;
const busPalette = entries.find(({ definition }) => definition.id === 'traffic-presets').definition.presets
  .find(({ id }) => id === 'bus').colors.map(([color], index) => [
    ['AMAT Yellow', 'Orange', 'Blue', 'Black'][index] || `Color ${index + 1}`, color,
  ]);
let busPreviewGeometry, busPreviewGlass;
const profileSummaries = {
  building: asset => asset.styles.length + ' facade styles | ' + asset.palettes.length + ' palettes',
  fence: asset => Object.keys(asset.wallKinds).length + ' wall types | ' + asset.panelStyles.length + ' panel styles',
  landmark: asset => Object.keys(asset.footprints).length + ' footprints | ' + asset.churches.length + ' parametric churches',
  vehicle: asset => {
    if (asset.presets) return asset.presets.length + ' traffic driving presets';
    if (asset.vehicles) return asset.vehicles.length + ' garage vehicles | ' + asset.parts.length + ' parts';
    if (asset.classic) return Object.keys(asset.classic.presets).length + ' player driving presets';
    if (asset.generator === 'player-vehicle-assembly') return asset.components.length + ' shared vehicle assembly entries';
    if (asset.generator === 'tram-vehicle') return asset.module.count + ' modules per tram';
    if (asset.generator === 'special-traffic-models') return asset.models.length + ' special traffic models';
    if (asset.generator === 'public-traffic-bodies') return Object.keys(asset.models).length + ' public traffic body profiles';
    return Object.keys(asset.models).length + ' traffic car body profiles';
  },
  road: asset => {
    if (asset.spots) return Object.keys(asset.kinds).length + ' ramp profiles | ' + asset.spots.length + ' surveyed placements';
    return asset.layers ? asset.layers.length + ' street surface layers' : Object.keys(asset.widths).length + ' carriageway width defaults';
  },
  signage: asset => asset.signs.length + ' road sign definitions | ' + asset.markings.catalog.length + ' markings',
  vegetation: asset => asset.species.length + ' species | ' + asset.forests.length + ' forest models',
  commerce: asset => asset.brands ? asset.brands.length + ' supermarket signs' : asset.parts.length + ' pub front parts',
  collectible: asset => asset.parts.length + ' collectible parts',
  marine: asset => Object.keys(asset.models).length + ' fleet models',
};
const inspectable = entries.filter(({ definition }) =>
  definition.category === 'prop' || definition.category === 'component' || definition.category === 'parked'
  || Object.prototype.hasOwnProperty.call(profileSummaries, definition.category));
metadata.style.whiteSpace = 'pre-line';
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
host.append(renderer.domElement);
const scene = new THREE.Scene();
const composition = createCompositionPreview(scene, el('composition'), materialFor);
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
function addCircles(circles = []) {
  for (const [x, z, radius] of circles) {
    const points = Array.from({ length: 48 }, (_, index) => {
      const t = index * Math.PI / 24;
      return new THREE.Vector3(x + Math.cos(t) * radius, 0.02, z + Math.sin(t) * radius);
    });
    colliders.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), colliderMaterial));
  }
}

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

let mesh, bounds, editedAsset, runtimePreview, isolatedRuntime;
let displayVersion = 0;
function resolveProfile(asset) {
  if (!asset.profile || !asset.parameters) return asset;
  return resolveModel(asset, asset.parameters, (field, message) => { throw new Error(field + ': ' + message); });
}
const selectedAsset = () => catalog.registry.get(select.value,
  select.value === 'public-traffic-bodies' ? undefined : variant.value || undefined);
function showBusPreview(source, key, color) {
  busPreviewGeometry ||= buildBusPreviewGeometry();
  busPreviewGlass ||= busGlassGeometry();
  const group = new THREE.Group(), paint = materials.get('traffic-paint');
  busPreviewGeometry.setAttribute('wheelSpin', new THREE.InstancedBufferAttribute(new Float32Array([0]), 1));
  busPreviewGeometry.setAttribute('wheelSteer', new THREE.InstancedBufferAttribute(new Float32Array([0]), 1));
  const body = new THREE.InstancedMesh(busPreviewGeometry, paint, 1);
  body.setColorAt(0, new THREE.Color(color)); body.frustumCulled = false; group.add(body);
  const glass = new THREE.Mesh(busPreviewGlass, new THREE.MeshStandardMaterial({ color: '#b8d1d9', transparent: true,
    opacity: 0.24, roughness: 0.3, depthWrite: false, side: THREE.DoubleSide }));
  glass.renderOrder = 2; group.add(glass);
  mesh = group; scene.add(group);
  const box = new THREE.Box3().setFromObject(group), size = box.getSize(new THREE.Vector3()), extent = Math.max(size.length(), 0.25);
  bounds = new THREE.Box3Helper(box, '#9ccaff'); bounds.visible = el('bounds').checked; scene.add(bounds);
  el('bounds').disabled = false; el('colliders').disabled = true;
  orbit.target.copy(box.getCenter(new THREE.Vector3())); camera.far = Math.max(100, extent * 4);
  camera.position.copy(orbit.target).add(new THREE.Vector3(1.05, 0.7, 1.25).multiplyScalar(extent));
  camera.updateProjectionMatrix(); orbit.update();
  const vertices = busPreviewGeometry.attributes.position.count + busPreviewGlass.attributes.position.count;
  metadata.textContent = [source, key + ' | ' + vertices + ' vertices | ' + vertices / 3 + ' triangles',
    size.toArray().map(value => value.toFixed(2)).join(' × ') + ' m (X/Y/Z)', `City bus exterior | ${color} | shared body and glass geometry`,
    'Three right-side doors | transparent glazing | simplified interior', '2 preview batches | traffic uses instancing',
    'Catalog ' + manifest.hash.slice(0, 12)].join('\n');
  render();
}
function show() {
  const version = ++displayVersion;
  const { source } = inspectable.find(entry => entry.definition.id === select.value);
  const authoring = editedAsset ?? selectedAsset();
  const asset = resolveProfile(authoring);
  el('architecture-parameters').hidden = !(asset.category === 'component' && asset.profile);
  el('profile').value = authoring.profile ? JSON.stringify(authoring.profile, null, 2) : '';
  el('parameter-fields').hidden = !authoring.parameters;
  el('parameter-values').value = JSON.stringify(authoring.parameters ?? {}, null, 2);
  el('profile-error').textContent = '';
  const key = variant.value ? select.value + ':' + variant.value : select.value;
  composition.set(null);
  if (isolatedRuntime) {
    scene.remove(isolatedRuntime);
    runtimePreview.disposeIsolated(isolatedRuntime);
    isolatedRuntime = null;
  }
  runtimePreview?.dispose();
  runtimePreview = null;
  if (mesh) scene.remove(mesh);
  if (bounds) {
    scene.remove(bounds);
    bounds.dispose();
  }
  mesh = bounds = null;
  for (const child of [...colliders.children]) {
    colliders.remove(child);
    child.geometry.dispose();
  }
  const component = asset.category === 'component';
  const physicalModel = asset.category === 'prop' || asset.category === 'parked';
  el('bounds').disabled = !physicalModel && !component;
  el('colliders').disabled = !physicalModel || asset.collider === null;
  el('definition').textContent = JSON.stringify(asset, null, 2);
  if (['package', 'player-vehicle-rig', 'pub-front', 'collectible-mesh', 'marine-fleet'].includes(asset.generator)) {
    metadata.textContent = 'Building runtime preview';
    buildRuntimePreview(asset).then(result => {
      if (version !== displayVersion) {
        result.dispose();
        return;
      }
      runtimePreview = result;
      mesh = result.root;
      scene.add(mesh);
      const box = new THREE.Box3().setFromObject(mesh);
      const size = box.getSize(new THREE.Vector3()), extent = Math.max(size.length(), 0.25);
      camera.far = Math.max(100, extent * 4);
      camera.updateProjectionMatrix();
      bounds = new THREE.Box3Helper(box, '#9ccaff');
      bounds.visible = el('bounds').checked;
      el('bounds').disabled = false;
      scene.add(bounds);
      orbit.target.copy(box.getCenter(new THREE.Vector3()));
      camera.position.copy(orbit.target).add(new THREE.Vector3(1.05, 0.7, 1.25).multiplyScalar(extent));
      orbit.update();
      for (const [x0, z0, x1, z1] of result.walls) {
        const points = [new THREE.Vector3(x0, 0.02, z0), new THREE.Vector3(x1, 0.02, z1)];
        colliders.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), colliderMaterial));
      }
      addCircles(result.circles);
      colliders.visible = el('colliders').checked;
      el('colliders').disabled = colliders.children.length === 0;
      let vertices = 0, triangles = 0;
      mesh.traverse(child => {
        const geometry = child.geometry;
        if (!geometry) return;
        vertices += geometry.attributes.position.count;
        triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
      });
      metadata.textContent = [source, key + ' | ' + vertices + ' vertices | ' + triangles + ' triangles',
        result.circles ? result.circles.length + ' collision circles' : result.walls.length + ' collision segments',
        'Catalog ' + manifest.hash.slice(0, 12)].join('\n');
      composition.set(result.tree, (_isolated, node) => {
        if (isolatedRuntime) {
          scene.remove(isolatedRuntime);
          result.disposeIsolated(isolatedRuntime);
          isolatedRuntime = null;
        }
        if (result.isolate) {
          mesh.visible = !node?.packageGroup;
          if (node?.packageGroup) {
            isolatedRuntime = result.isolate(node.packageGroup);
            scene.add(isolatedRuntime);
          }
        }
        render();
      });
    }).catch(error => {
      if (version === displayVersion) metadata.textContent = error.message;
    });
    return;
  }
  if (authoring.id === 'public-traffic-bodies') {
    el('bounds').disabled = false;
    showBusPreview(source, 'city-bus', variant.value || busPalette[0][1]);
    return;
  }
  if (!physicalModel && !component) {
    metadata.textContent = [
      source, key + ' | ' + profileSummaries[asset.category](asset),
      'Catalog ' + manifest.hash.slice(0, 12),
    ].join('\n');
    render();
    return;
  }
  const preview = component || asset.generator === 'composition'
    ? composer.build(asset, { diagnostics: true }) : null;
  const model = models.get(key);
  const previewBatches = preview ? [...preview.batches, ...preview.movable.flatMap(part => part.batches)] : [];
  const box = new THREE.Box3();
  if (model) {
    mesh = new THREE.Mesh(model.geometry, model.material);
    model.geometry.computeBoundingBox();
    box.copy(model.geometry.boundingBox);
    scene.add(mesh);
  }
  if (component && preview) {
    box.makeEmpty();
    const visit = node => {
      if (node.worldBounds) box.expandByPoint(new THREE.Vector3(...node.worldBounds.min))
        .expandByPoint(new THREE.Vector3(...node.worldBounds.max));
      if (node.collisionFootprint) {
        const world = new THREE.Matrix4().fromArray(node.worldMatrix);
        const points = node.collisionFootprint.map(([x, z]) => new THREE.Vector3(x, 0.02, z).applyMatrix4(world));
        colliders.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), colliderMaterial));
      }
      node.children?.forEach(visit);
    };
    (Array.isArray(preview.tree) ? preview.tree : [preview.tree]).forEach(visit);
    if (box.isEmpty()) box.setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3());
  }
  bounds = new THREE.Box3Helper(box, '#9ccaff');
  bounds.visible = el('bounds').checked;
  scene.add(bounds);
  if (preview) {
    composition.set(preview.tree, isolated => {
      if (mesh) mesh.visible = !isolated;
      composition.visible = isolated || component;
      render();
    });
  }
  addCircles(asset.collider?.c);
  colliders.visible = el('colliders').checked;
  el('colliders').disabled = colliders.children.length === 0;
  const size = box.getSize(new THREE.Vector3());
  const extent = Math.max(size.length(), 0.25);
  orbit.target.copy(box.getCenter(new THREE.Vector3()));
  camera.position.copy(orbit.target).add(new THREE.Vector3(1.05, 0.7, 1.25).multiplyScalar(extent));
  orbit.update();
  const counted = model ? [model.geometry] : previewBatches.map(batch => batch.geometry);
  const vertices = counted.reduce((total, item) => total + item.attributes.position.count, 0);
  const triangles = counted.reduce((total, item) => total + (item.index?.count ?? item.attributes.position.count) / 3, 0);
  for (const batchGeometry of new Set(previewBatches.map(batch => batch.geometry))) batchGeometry.dispose();
  const sharedBy = model ? [...models.values()].filter(candidate => candidate.geometry === model.geometry).length : 0;
  metadata.textContent = [
    source, key + ' | ' + vertices + ' vertices | ' + triangles + ' triangles',
    size.toArray().map(value => value.toFixed(2)).join(' × ') + ' m (X/Y/Z)',
    component ? 'Reusable component | Preview at rest' : (asset.material ?? asset.appearance) + ' | Instanced by model and cell in game',
    model ? 'Geometry shared by ' + sharedBy + ' catalog models'
      : previewBatches.length + ' material batches | Component cache ' + preview.stats.cacheHits
        + ' hits, ' + preview.stats.cacheMisses + ' misses',
    ...(component && asset.profile ? ['Landmark material colors | ' + colliders.children.length + ' collision footprints'] : []),
    new Set([...models.values()].map(model => model.geometry)).size + ' catalog geometries / ' + materials.size + ' materials',
    'Registry ' + validatedMs.toFixed(2) + ' ms | generation ' + generatedMs.toFixed(2) + ' ms',
    'Catalog ' + manifest.hash.slice(0, 12),
  ].join('\n');
  render();
}

function selectAsset() {
  editedAsset = undefined;
  const { definition } = inspectable.find(entry => entry.definition.id === select.value);
  variant.replaceChildren(new Option('Base', ''), ...Object.keys(definition.variants ?? {}).map(id => new Option(id, id)),
    ...(definition.id === 'public-traffic-bodies' ? busPalette.map(([name, color]) => new Option(name, color)) : []));
  variant.disabled = variant.options.length < 2;
  show();
}

select.replaceChildren(...inspectable.map(({ definition }) => new Option(definition.id, definition.id)));
select.addEventListener('change', selectAsset);
variant.addEventListener('change', () => { editedAsset = undefined; show(); });
el('architecture-parameters').addEventListener('submit', event => {
  event.preventDefault();
  const previous = editedAsset;
  try {
    const asset = { ...selectedAsset(), profile: JSON.parse(el('profile').value) };
    if (asset.parameters) asset.parameters = JSON.parse(el('parameter-values').value);
    const fail = (field, message) => { throw new Error(field + ': ' + message); };
    assetValidators.component(asset, fail);
    assetValidators.component.references(asset, (id, variant) => catalog.registry.get(id, variant), fail);
    editedAsset = asset;
    show();
  } catch (error) {
    editedAsset = previous;
    el('profile-error').textContent = error.message;
  }
});
el('architecture-parameters').addEventListener('reset', event => {
  event.preventDefault();
  editedAsset = undefined;
  show();
});
el('export').addEventListener('click', () => {
  const asset = resolveProfile(editedAsset ?? selectedAsset());
  const url = URL.createObjectURL(new Blob([JSON.stringify([asset], null, 2) + '\n'], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = select.value + (variant.value ? '-' + variant.value : '') + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
el('colliders').addEventListener('change', event => { colliders.visible = event.target.checked; render(); });
el('bounds').addEventListener('change', event => {
  if (bounds) bounds.visible = event.target.checked;
  render();
});
selectAsset();

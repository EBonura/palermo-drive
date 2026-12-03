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
import { accessoryPreviewOptions, buildRuntimePreview } from './asset-inspector-runtime.js';
import { APPEARANCE_DATA, generateVehicleAppearance, attachDecalToTarget } from '../src/vehicles/appearance-engine.js';
import { Component, createElement, setText } from '../src/ui/components.js';
import { validateAssetGeometry, formatValidationReport } from '../src/baking/geometry-validator.js';
import { classifyAssetRole } from '../src/engine/assets/entity-schema.js';
import { resolveSurfaceMaterial } from '../src/texture-engine.js';

const el = id => document.getElementById(id);
const select = el('asset'), variant = el('variant');
const host = el('preview'), metadata = el('metadata');
const started = performance.now();
const catalog = createFurnitureCatalog(entries);
const registryMs = performance.now() - started;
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
const wireframeMaterial = new THREE.LineBasicMaterial({ color: '#9cf5ff', opacity: 0.45, transparent: true });
const normalOverlayMaterial = new THREE.LineBasicMaterial({ color: '#6bffb8' });
const wireframeGroup = new THREE.Group();
const normalsGroup = new THREE.Group();
scene.add(colliders, wireframeGroup, normalsGroup);

function clearOverlayGroup(group) {
  for (const child of [...group.children]) {
    group.remove(child);
    child.geometry?.dispose?.();
  }
}

function rebuildMeshOverlays(rootObject) {
  clearOverlayGroup(wireframeGroup);
  clearOverlayGroup(normalsGroup);
  if (!rootObject) return;
  const targets = [];
  rootObject.traverse(node => {
    if (node.isMesh && node.geometry?.attributes?.position) targets.push(node);
  });
  for (const node of targets) {
    node.updateWorldMatrix(true, false);
    const wire = new THREE.LineSegments(new THREE.WireframeGeometry(node.geometry), wireframeMaterial);
    wire.applyMatrix4(node.matrixWorld);
    wireframeGroup.add(wire);

    const pos = node.geometry.attributes.position;
    const norm = node.geometry.attributes.normal;
    if (norm && pos.count <= 12000) {
      const segs = new Float32Array(pos.count * 6);
      const scaleLen = 0.08;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.array[i * 3], py = pos.array[i * 3 + 1], pz = pos.array[i * 3 + 2];
        const nx = norm.array[i * 3], ny = norm.array[i * 3 + 1], nz = norm.array[i * 3 + 2];
        segs[i * 6] = px;
        segs[i * 6 + 1] = py;
        segs[i * 6 + 2] = pz;
        segs[i * 6 + 3] = px + nx * scaleLen;
        segs[i * 6 + 4] = py + ny * scaleLen;
        segs[i * 6 + 5] = pz + nz * scaleLen;
      }
      const nGeo = new THREE.BufferGeometry();
      nGeo.setAttribute('position', new THREE.BufferAttribute(segs, 3));
      const nLines = new THREE.LineSegments(nGeo, normalOverlayMaterial);
      nLines.applyMatrix4(node.matrixWorld);
      normalsGroup.add(nLines);
    }
  }
  wireframeGroup.visible = Boolean(el('wireframe')?.checked);
  normalsGroup.visible = Boolean(el('normals')?.checked);
}

function updateValidationPanel(target, key) {
  const panel = el('wcf-validation');
  if (!panel) return;
  if (!target?.geometry) {
    panel.hidden = true;
    panel.textContent = '';
    return;
  }
  try {
    const asset = target.asset || {};
    const report = validateAssetGeometry(target.geometry, {
      allowOpenBottom: true,
      allowOpenSurface: target.allowOpenSurface,
      allowNoCollider: true,
      allowDisconnected: true,
      collider: target.collider,
    });
    const role = classifyAssetRole(asset, target.collider);
    const surface = resolveSurfaceMaterial(asset.material || 'concrete').descriptor;
    const header = [
      `Role: ${role} | Physical surface: ${surface.family} (mu=${surface.friction}, e=${surface.restitution})`,
      `Collider: ${target.collider ? (target.collider.kind || target.collider.type || 'defined') : 'none'}`,
    ].join('\n');
    panel.textContent = header + '\n' + formatValidationReport(report, key);
    panel.hidden = false;
  } catch (err) {
    panel.textContent = `Validation unavailable: ${err.message}`;
    panel.hidden = false;
  }
}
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

const vehicleControls = createElement('section');
vehicleControls.id = 'vehicle-controls';
vehicleControls.hidden = true;
vehicleControls.setAttribute('aria-label', 'Vehicle preview controls');
vehicleControls.innerHTML = [
  '<h2>Vehicle Preview</h2>',
  '<label><input id="vehicle-spin" type="checkbox"> Spin wheels</label>',
  '<label>Steer <input id="vehicle-steer" type="range" min="-35" max="35" step="1" value="0"> <output id="vehicle-steer-value">0°</output></label>',
  '<label><input id="vehicle-headlights" type="checkbox"> Headlights</label>',
  '<label><input id="vehicle-brake" type="checkbox"> Brake</label>',
  '<label><input id="vehicle-reverse" type="checkbox"> Reverse</label>',
  '<label><input id="vehicle-hazard" type="checkbox"> Hazards</label>',
  '<h3>Appearance &amp; Decals</h3>',
  '<label>Palette <select id="vehicle-palette"></select></label>',
  '<label>Tint <select id="vehicle-color"></select></label>',
  '<label>Decal <select id="vehicle-decal"></select></label>',
  '<button id="vehicle-randomize-seed" type="button">Randomize Seed</button>',
  '<output id="vehicle-appearance-status" role="status"></output>',
  '<button id="vehicle-reset" type="button">Reset</button>',
].join('');
el('composition').before(vehicleControls);

const vehicleInputs = {
  spin: el('vehicle-spin'),
  steer: el('vehicle-steer'),
  steerValue: el('vehicle-steer-value'),
  headlights: el('vehicle-headlights'),
  brake: el('vehicle-brake'),
  reverse: el('vehicle-reverse'),
  hazard: el('vehicle-hazard'),
  palette: el('vehicle-palette'),
  color: el('vehicle-color'),
  decal: el('vehicle-decal'),
  randomizeSeed: el('vehicle-randomize-seed'),
  appearanceStatus: el('vehicle-appearance-status'),
  reset: el('vehicle-reset'),
};
vehicleInputs.palette.replaceChildren(
  ...Object.keys(APPEARANCE_DATA.palettes).map(id => new Option(id, id)),
);
vehicleInputs.color.replaceChildren(
  new Option('Default', ''),
  ...Object.entries(APPEARANCE_DATA.colors).map(([name, hex]) => new Option(`${name} (${hex})`, hex)),
);
vehicleInputs.decal.replaceChildren(
  new Option('None', ''),
  ...Object.values(APPEARANCE_DATA.decals).map(decal => new Option(decal.label, decal.id)),
);
let vehiclePreview = null, vehicleAnim = 0, vehicleLastTime = 0, appearanceSeedCounter = 0;

function collectVehicleParts(tree) {
  const pivots = [], spins = [];
  let bar = null;
  const walk = node => {
    if (!node) return;
    if (node.name?.startsWith('Front wheel') && node.object) pivots.push(node.object);
    else if (node.name === 'Rolling assembly' && node.object) spins.push(node.object);
    else if (node.name === 'Steering' && node.object) bar = node.object;
    node.children?.forEach(walk);
  };
  walk(tree);
  return { pivots, spins, bar };
}

function createVehicleLightOverlay(box, anchors = {}) {
  const group = new THREE.Group();
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const halfW = Math.max(size.x * 0.34, 0.12);
  const frontZ = box.max.z + 0.03;
  const rearZ = box.min.z - 0.03;
  const lampY = box.min.y + size.y * 0.36;
  const bulbGeo = new THREE.SphereGeometry(Math.min(0.11, Math.max(0.045, size.x * 0.055)), 12, 8);
  const coneGeo = new THREE.ConeGeometry(Math.min(0.55, Math.max(0.22, size.x * 0.25)), Math.min(2.6, Math.max(1.2, size.z * 0.45)), 14, 1, true);
  coneGeo.translate(0, -coneGeo.parameters.height / 2, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const mats = {
    head: new THREE.MeshBasicMaterial({ color: '#fff4cc' }),
    beam: new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
    brake: new THREE.MeshBasicMaterial({ color: '#ff2b2b' }),
    reverse: new THREE.MeshBasicMaterial({ color: '#eef7ff' }),
    hazard: new THREE.MeshBasicMaterial({ color: '#ff9d1c' }),
  };
  const makeGroup = () => { const g = new THREE.Group(); g.visible = false; group.add(g); return g; };
  const headlights = makeGroup(), brake = makeGroup(), reverse = makeGroup(), hazard = makeGroup();
  const addBulb = (target, mat, x, y, z) => {
    const m = new THREE.Mesh(bulbGeo, mat);
    m.position.set(x, y, z);
    target.add(m);
  };
  const frontPoints = size.x < 0.9
    ? [[center.x, anchors.head ? anchors.head[1] : lampY + 0.18, frontZ]]
    : [[center.x - halfW, lampY, frontZ], [center.x + halfW, lampY, frontZ]];
  for (const [x, y, z] of frontPoints) {
    addBulb(headlights, mats.head, x, y, z);
    const beam = new THREE.Mesh(coneGeo, mats.beam);
    beam.position.set(x, y, z);
    headlights.add(beam);
  }
  const tailAnchors = Object.entries(anchors).filter(([k]) => k.startsWith('taillight ')).map(([, p]) => p);
  const rearPoints = tailAnchors.length
    ? tailAnchors.map(([x, y, z]) => [x, y, z - 0.03])
    : size.x < 0.9
      ? [[center.x, lampY + 0.12, rearZ]]
      : [[center.x - halfW, lampY, rearZ], [center.x + halfW, lampY, rearZ]];
  for (const [x, y, z] of rearPoints) addBulb(brake, mats.brake, x, y, z);
  const revOffset = size.x < 0.9 ? [0] : [-halfW * 0.65, halfW * 0.65];
  for (const dx of revOffset) addBulb(reverse, mats.reverse, center.x + dx, lampY - 0.04, rearZ);
  const hazX = size.x < 0.9 ? [-0.18, 0.18] : [-halfW * 1.08, halfW * 1.08];
  for (const dx of hazX) {
    addBulb(hazard, mats.hazard, center.x + dx, lampY, frontZ);
    addBulb(hazard, mats.hazard, center.x + dx, lampY, rearZ);
  }
  scene.add(group);
  return {
    headlights, brake, reverse, hazard,
    dispose() {
      scene.remove(group);
      bulbGeo.dispose();
      coneGeo.dispose();
      for (const mat of Object.values(mats)) mat.dispose();
    },
  };
}

function stopVehicleAnimation() {
  if (vehicleAnim) cancelAnimationFrame(vehicleAnim);
  vehicleAnim = 0;
  vehicleLastTime = 0;
}

function updateVehiclePreviewState(now = performance.now()) {
  if (!vehiclePreview) return;
  const steerDeg = Number(vehicleInputs.steer.value);
  vehicleInputs.steerValue.textContent = steerDeg + '°';
  vehiclePreview.setSteer(THREE.MathUtils.degToRad(steerDeg));
  vehiclePreview.lights.headlights.visible = vehicleInputs.headlights.checked;
  vehiclePreview.lights.brake.visible = vehicleInputs.brake.checked;
  vehiclePreview.lights.reverse.visible = vehicleInputs.reverse.checked;
  vehiclePreview.lights.hazard.visible = vehicleInputs.hazard.checked && Math.floor(now / 420) % 2 === 0;
  render();
}

function syncVehicleAnimation() {
  const needsLoop = Boolean(vehiclePreview && (vehicleInputs.spin.checked || vehicleInputs.hazard.checked));
  if (!needsLoop) {
    stopVehicleAnimation();
    return;
  }
  if (vehicleAnim) return;
  vehicleLastTime = performance.now();
  const tick = now => {
    vehicleAnim = 0;
    if (!vehiclePreview || (!vehicleInputs.spin.checked && !vehicleInputs.hazard.checked)) return;
    const dt = Math.min((now - vehicleLastTime) / 1000, 0.1);
    vehicleLastTime = now;
    if (vehicleInputs.spin.checked) {
      vehiclePreview.spinAngle += dt * 4.5;
      vehiclePreview.setSpin(vehiclePreview.spinAngle);
    }
    vehiclePreview.lights.hazard.visible = vehicleInputs.hazard.checked && Math.floor(now / 420) % 2 === 0;
    render();
    vehicleAnim = requestAnimationFrame(tick);
  };
  vehicleAnim = requestAnimationFrame(tick);
}

function clearVehicleDecalOverlay() {
  if (!vehiclePreview?.decalGroup) return;
  for (const child of [...vehiclePreview.decalGroup.children]) {
    vehiclePreview.decalGroup.remove(child);
    child.geometry?.dispose?.();
    child.material?.dispose?.();
  }
}

function applyVehicleDecalPreview(decalId) {
  if (!vehiclePreview) return;
  clearVehicleDecalOverlay();
  if (!decalId) {
    render();
    return;
  }
  const spec = APPEARANCE_DATA.decals[decalId];
  if (!spec) return;
  const { box, decalGroup } = vehiclePreview;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  let position = [box.max.x + 0.01, center.y, center.z];
  let rotation = [0, Math.PI / 2, 0];
  if (spec.targetComponent === 'hood') {
    position = [center.x, box.max.y + 0.01, center.z + size.z * 0.22];
    rotation = [-Math.PI / 2, 0, 0];
  } else if (spec.targetComponent === 'trunk') {
    position = [center.x, center.y + size.y * 0.1, box.min.z - 0.01];
    rotation = [0, Math.PI, 0];
  } else if (spec.targetComponent === 'frontLeftDoor') {
    position = [box.min.x - 0.01, center.y, center.z];
    rotation = [0, -Math.PI / 2, 0];
  }
  attachDecalToTarget(decalGroup, spec, { position, rotation });
  render();
}

function createRigTintController(root) {
  const originals = new Map();
  return {
    setTint(hex) {
      const tint = new THREE.Color(hex);
      root.traverse(child => {
        if (!child.isMesh || !child.material) return;
        for (const mat of [].concat(child.material)) {
          if (!mat?.color || mat.transparent) continue;
          if (!originals.has(mat)) {
            const hsl = { h: 0, s: 0, l: 0 };
            mat.color.getHSL(hsl);
            if (hsl.l < 0.14) continue;
            originals.set(mat, mat.color.clone());
          }
          mat.color.copy(tint);
        }
      });
    },
    resetTint() {
      for (const [mat, orig] of originals.entries()) {
        mat.color.copy(orig);
      }
    },
  };
}

function clearVehiclePreview() {
  stopVehicleAnimation();
  clearVehicleDecalOverlay();
  if (vehiclePreview?.decalGroup) scene.remove(vehiclePreview.decalGroup);
  vehiclePreview?.lights.dispose();
  vehiclePreview = null;
  vehicleControls.hidden = true;
}

function attachVehiclePreview({ box, anchors, setSteer, setSpin, setTint, resetTint, vehicleId = 'vehicle' }) {
  clearVehiclePreview();
  const decalGroup = new THREE.Group();
  scene.add(decalGroup);
  vehiclePreview = {
    spinAngle: 0,
    box,
    vehicleId,
    decalGroup,
    setSteer,
    setSpin,
    setTint,
    resetTint,
    lights: createVehicleLightOverlay(box, anchors),
  };
  vehicleInputs.color.value = '';
  vehicleInputs.decal.value = '';
  vehicleInputs.appearanceStatus.textContent = '';
  vehicleControls.hidden = false;
  updateVehiclePreviewState();
  syncVehicleAnimation();
}

const motionInputs = new Set([vehicleInputs.steer, vehicleInputs.headlights, vehicleInputs.brake, vehicleInputs.reverse, vehicleInputs.hazard, vehicleInputs.spin]);
const updateMotion = event => { if (motionInputs.has(event.target)) { updateVehiclePreviewState(); syncVehicleAnimation(); } };
new Component(vehicleControls).listen('input', updateMotion).listen('change', updateMotion);
vehicleInputs.color.addEventListener('change', () => {
  if (!vehiclePreview) return;
  const hex = vehicleInputs.color.value;
  if (hex) vehiclePreview.setTint?.(hex);
  else vehiclePreview.resetTint?.();
  setText(vehicleInputs.appearanceStatus, hex ? `Preview tint: ${hex}` : '');
  render();
});
vehicleInputs.decal.addEventListener('change', () => {
  applyVehicleDecalPreview(vehicleInputs.decal.value);
});
vehicleInputs.randomizeSeed.addEventListener('click', () => {
  if (!vehiclePreview) return;
  const seed = `${vehiclePreview.vehicleId}#${++appearanceSeedCounter}`;
  const appearance = generateVehicleAppearance({
    vehicleId: vehiclePreview.vehicleId,
    seed,
    family: 'civilian',
    palette: vehicleInputs.palette.value,
  });
  vehicleInputs.color.value = appearance.mainColor;
  vehiclePreview.setTint?.(appearance.mainColor);
  const mismatch = appearance.mismatchedPanel
    ? ` | Mismatched ${appearance.mismatchedPanel.component}: ${appearance.mismatchedPanel.colorName}`
    : '';
  vehicleInputs.appearanceStatus.textContent =
    `${appearance.mainColorName} (${appearance.colorTier}) | Plate: ${appearance.plateText}${mismatch}`;
  render();
});
vehicleInputs.reset.addEventListener('click', () => {
  vehicleInputs.spin.checked = false;
  vehicleInputs.steer.value = '0';
  vehicleInputs.headlights.checked = false;
  vehicleInputs.brake.checked = false;
  vehicleInputs.reverse.checked = false;
  vehicleInputs.hazard.checked = false;
  vehicleInputs.color.value = '';
  vehicleInputs.decal.value = '';
  vehicleInputs.appearanceStatus.textContent = '';
  if (vehiclePreview) {
    vehiclePreview.spinAngle = 0;
    vehiclePreview.setSpin(0);
    vehiclePreview.resetTint?.();
    clearVehicleDecalOverlay();
  }
  updateVehiclePreviewState();
  syncVehicleAnimation();
});
function resolveProfile(asset) {
  if (!asset.profile || !asset.parameters) return asset;
  return resolveModel(asset, asset.parameters, (field, message) => { throw new Error(field + ': ' + message); });
}
let accessoryVariants = new Map();
const selectedAccessory = () => accessoryVariants.get(variant.value);
const selectedAsset = () => catalog.registry.get(select.value,
  select.value === 'public-traffic-bodies' || selectedAccessory() ? undefined : variant.value || undefined);
function showBusPreview(source, key, color) {
  busPreviewGeometry ||= buildBusPreviewGeometry();
  busPreviewGlass ||= busGlassGeometry();
  const group = new THREE.Group(), paint = materials.get('traffic-paint');
  const spinAttr = new THREE.InstancedBufferAttribute(new Float32Array([0]), 1);
  const steerAttr = new THREE.InstancedBufferAttribute(new Float32Array([0]), 1);
  busPreviewGeometry.setAttribute('wheelSpin', spinAttr);
  busPreviewGeometry.setAttribute('wheelSteer', steerAttr);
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
  attachVehiclePreview({
    box,
    vehicleId: key,
    setSteer(angle) { steerAttr.array[0] = angle; steerAttr.needsUpdate = true; },
    setSpin(angle) { spinAttr.array[0] = angle; spinAttr.needsUpdate = true; },
    setTint(hex) { body.setColorAt(0, new THREE.Color(hex)); if (body.instanceColor) body.instanceColor.needsUpdate = true; },
    resetTint() { body.setColorAt(0, new THREE.Color(color)); if (body.instanceColor) body.instanceColor.needsUpdate = true; },
  });
  render();
}
function show() {
  clearVehiclePreview();
  const version = ++displayVersion;
  const { source } = inspectable.find(entry => entry.definition.id === select.value);
  const authoring = editedAsset ?? selectedAsset();
  const asset = resolveProfile(authoring);
  const accessory = selectedAccessory();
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
  clearOverlayGroup(wireframeGroup);
  clearOverlayGroup(normalsGroup);
  updateValidationPanel(null, '');
  const component = asset.category === 'component';
  const physicalModel = asset.category === 'prop' || asset.category === 'parked';
  el('bounds').disabled = !physicalModel && !component;
  el('colliders').disabled = !physicalModel || asset.collider === null;
  el('definition').textContent = JSON.stringify(accessory?.recipe ?? asset, null, 2);
  if (['package', 'player-vehicle-rig', 'pub-front', 'collectible-mesh', 'marine-fleet', 'fence-profile',
    'species-distribution', 'food-vendor', 'garage-bake-assembly'].includes(asset.generator)) {
    metadata.textContent = 'Building runtime preview';
    buildRuntimePreview(asset, accessory ? { parts: accessory.parts } : undefined).then(result => {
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
      if (asset.generator === 'player-vehicle-rig') {
        const { pivots, spins, bar } = collectVehicleParts(result.tree);
        const tintCtrl = createRigTintController(result.root);
        attachVehiclePreview({
          box,
          vehicleId: key,
          anchors: result.tree.anchors,
          setSteer(angle) {
            for (const pivot of pivots) pivot.rotation.y = angle;
            if (bar) bar.rotation.y = angle;
          },
          setSpin(angle) {
            for (const spin of spins) spin.rotation.x = angle;
          },
          setTint: tintCtrl.setTint,
          resetTint: tintCtrl.resetTint,
        });
      }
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
  rebuildMeshOverlays(mesh);
  if (mesh && el('mesh-visible')) mesh.visible = el('mesh-visible').checked;
  if (model) updateValidationPanel({ geometry: model.geometry, collider: asset.collider, asset }, key);
  metadata.textContent = [
    source, key + ' | ' + vertices + ' vertices | ' + triangles + ' triangles',
    size.toArray().map(value => value.toFixed(2)).join(' × ') + ' m (X/Y/Z)',
    component ? 'Reusable component | Preview at rest' : (asset.material ?? asset.appearance) + ' | Instanced by model and cell in game',
    model ? 'Geometry shared by ' + sharedBy + ' catalog models'
      : previewBatches.length + ' material batches | Component cache ' + preview.stats.cacheHits
        + ' hits, ' + preview.stats.cacheMisses + ' misses',
    ...(component && asset.profile ? ['Landmark material colors | ' + colliders.children.length + ' collision footprints'] : []),
    new Set([...models.values()].map(model => model.geometry)).size + ' catalog geometries / ' + materials.size + ' materials',
    'Registry ' + registryMs.toFixed(2) + ' ms | generation ' + generatedMs.toFixed(2) + ' ms',
    'Catalog ' + manifest.hash.slice(0, 12),
  ].join('\n');
  render();
}

function selectAsset() {
  editedAsset = undefined;
  const { definition } = inspectable.find(entry => entry.definition.id === select.value);
  accessoryVariants = new Map(accessoryPreviewOptions(definition).map(accessory => [accessory.id, accessory]));
  variant.replaceChildren(new Option('Base', ''), ...Object.keys(definition.variants ?? {}).map(id => new Option(id, id)),
    ...Array.from(accessoryVariants.values(), accessory => new Option(accessory.label, accessory.id)),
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
  const asset = selectedAccessory()?.recipe ?? resolveProfile(editedAsset ?? selectedAsset());
  const url = URL.createObjectURL(new Blob([JSON.stringify([asset], null, 2) + '\n'], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = select.value + (variant.value ? '-' + variant.value : '') + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
el('mesh-visible')?.addEventListener('change', event => {
  if (mesh) mesh.visible = event.target.checked;
  render();
});
el('colliders').addEventListener('change', event => { colliders.visible = event.target.checked; render(); });
el('bounds').addEventListener('change', event => {
  if (bounds) bounds.visible = event.target.checked;
  render();
});
el('wireframe')?.addEventListener('change', event => {
  wireframeGroup.visible = event.target.checked;
  render();
});
el('normals')?.addEventListener('change', event => {
  normalsGroup.visible = event.target.checked;
  render();
});
selectAsset();

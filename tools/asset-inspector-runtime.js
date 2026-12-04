import * as THREE from 'three';
import { entries } from '../src/engine/assets/compiled.js';
import { getPlayerDrivingTuning } from '../src/vehicles/vehicle-tuning.js';
import { accessoryProfiles, partById, partOpts } from '../src/vehicles/garage.js';

export function accessoryPreviewOptions(definition) {
  if (definition.generator !== 'player-vehicle-rig') return [];
  return Object.entries(accessoryProfiles.parts).flatMap(([part, recipes]) =>
    partOpts(part, definition.vehicle).flatMap(option => {
      const recipe = recipes[option.id];
      if (!recipe || !definition.anchors[recipe.anchor]) return [];
      return [{
        id: `accessory-${part}-${option.id}`,
        label: partById(part).name_en + ' · ' + option.name_en,
        parts: { [part]: option.id },
        recipe,
      }];
    }));
}

function vehicleAnchors({ seats = [], exh = [], tails = [], ...anchors }) {
  const points = {};
  for (const [name, value] of Object.entries(anchors)) {
    if (value && [value.x, value.y, value.z].every(Number.isFinite)) points[name] = [value.x, value.y, value.z];
  }
  seats.forEach(({ x, y, z }, i) => { points['seat ' + (i + 1)] = [x, y, z]; });
  exh.forEach((point, i) => { points['exhaust ' + (i + 1)] = point; });
  tails.forEach((point, i) => { points['taillight ' + (i + 1)] = point; });
  return points;
}

function snapshotObject(object, name, anchors = {}, labels = new Map()) {
  const box = new THREE.Box3().setFromObject(object);
  return {
    name, object, visible: object.visible, geometry: object.geometry,
    localMatrix: object.matrix.toArray(), worldMatrix: object.matrixWorld.toArray(),
    worldPivot: new THREE.Vector3().setFromMatrixPosition(object.matrixWorld).toArray(),
    worldBounds: box.isEmpty() ? undefined : { min: box.min.toArray(), max: box.max.toArray() },
    material: object.material ? [].concat(object.material).map(material => material.name || material.type) : undefined,
    anchors, worldAnchors: Object.fromEntries(Object.entries(anchors).map(([key, value]) => [
      key, new THREE.Vector3(...value).applyMatrix4(object.matrixWorld).toArray(),
    ])),
    children: object.children.map((child, index) =>
      snapshotObject(child, labels.get(child) ?? (child.name || child.type + ' ' + (index + 1)), {}, labels)),
  };
}

export async function buildRuntimePreview(definition, look) {
  // The actual runtime builders depend on core's terrain interface. The inspector supplies level terrain.
  window.PALERMO_DATA ??= { bounds: [0, 0, 0, 0] };
  if (definition.generator === 'species-distribution') {
    const [{ vegetationGeometry }, { treeDetail }] = await Promise.all([
      import('../src/props/vegetation-geometry.js'), import('../src/tree-detail.js'),
    ]);
    const material = treeDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
    const root = new THREE.Group();
    let edge = 0;
    for (const profile of definition.forests) {
      const geometry = vegetationGeometry(THREE, profile);
      geometry.computeBoundingBox();
      const model = new THREE.Mesh(geometry, material);
      model.name = profile.key;
      model.position.x = edge - geometry.boundingBox.min.x;
      edge = model.position.x + geometry.boundingBox.max.x + 1;
      root.add(model);
    }
    root.updateMatrixWorld(true);
    return { root, tree: snapshotObject(root, definition.id), walls: [], dispose: () => material.dispose() };
  }
  if (definition.generator === 'fence-profile') {
    const { buildFencePanels } = await import('../src/fence-profile.js');
    const panels = buildFencePanels(THREE, definition);
    const root = new THREE.Group();
    for (const [index, panel] of panels.entries()) {
      const mesh = new THREE.Mesh(panel.geometry, panel.material);
      mesh.name = panel.name;
      mesh.position.x = index * (definition.dimensions.panelLength + 0.25);
      root.add(mesh);
    }
    root.updateMatrixWorld(true);
    return { root, tree: snapshotObject(root, definition.id), walls: [], dispose() {
      for (const geometry of new Set(panels.map(panel => panel.geometry))) geometry.dispose();
      for (const { material } of panels) {
        material.map.dispose();
        material.dispose();
      }
    } };
  }
  if (definition.generator === 'marine-fleet') {
    const { buildMarineModel, createMarineMaterial, createCourseModelBuilder, createCourseMaterial } = await import('../src/sea.js');
    const { buildCourseModel } = createCourseModelBuilder(definition.course);
    const root = new THREE.Group(), material = createMarineMaterial(), courseMaterial = createCourseMaterial();
    let edge = 0;
    function append(kind, geometry, material) {
      geometry.computeBoundingBox();
      const model = new THREE.InstancedMesh(geometry, material, 1);
      model.name = kind;
      model.position.x = edge - geometry.boundingBox.min.x;
      edge = model.position.x + geometry.boundingBox.max.x + 3;
      root.add(model);
      return model;
    }
    for (const [kind, { liveries }] of Object.entries(definition.models)) {
      const geometry = buildMarineModel(kind, 1), [primary, secondary] = liveries[0];
      new THREE.Color(primary).toArray(geometry.attributes.iCol1.array);
      new THREE.Color(secondary).toArray(geometry.attributes.iCol2.array);
      append(kind, geometry, material);
    }
    const { boatColors, buoyColors } = definition.course;
    const coursePreviews = [
      ['pedalo', 'pedalo', boatColors[0]], ['pedalo-slide', 'slide', boatColors[1]], ['course-buoy', 'buoy', buoyColors[0]],
    ];
    for (const [name, kind, color] of coursePreviews) {
      append(name, buildCourseModel(kind), courseMaterial).setColorAt(0, new THREE.Color(color));
    }
    root.updateMatrixWorld(true);
    return { root, tree: snapshotObject(root, definition.id), walls: [], dispose() {
      for (const mesh of root.children) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
      material.dispose();
      courseMaterial.dispose();
    } };
  }
  if (definition.generator === 'collectible-mesh') {
    const { buildCollectible } = await import('../src/item-art.js');
    const geometry = buildCollectible(definition);
    const material = definition.category === 'component'
      ? new THREE.MeshStandardMaterial({ vertexColors: true, ...definition.surface })
      : new THREE.MeshBasicMaterial({ vertexColors: true });
    const root = new THREE.Mesh(geometry, material);
    root.updateMatrixWorld(true);
    return { root, tree: snapshotObject(root, definition.id), walls: [], dispose: () => { geometry.dispose(); material.dispose(); } };
  }
  if (definition.generator === 'pub-front') {
    const { buildFrontDefinition } = await import('../src/pub-fronts.js');
    const front = buildFrontDefinition(definition);
    const root = front.group;
    front.update(0.65, true, 0);
    root.updateMatrixWorld(true);
    return { root, tree: snapshotObject(root, definition.id), dispose: () => front.dispose(), walls: [] };
  }
  if (definition.generator === 'food-vendor') {
    const { previewFoodVendors } = await import('../src/food-vendors.js');
    const result = previewFoodVendors(definition);
    return { ...result, tree: snapshotObject(result.root, definition.id) };
  }
  if (definition.generator === 'garage-bake-assembly') {
    const [{ previewOfficinaFurnishings }, { disposeTree }] = await Promise.all([
      import('../src/vehicles/garage-officina.js'), import('../src/vehicles/garage-kit.js'),
    ]);
    const root = previewOfficinaFurnishings(definition);
    root.updateMatrixWorld(true);
    return { root, tree: snapshotObject(root, definition.id), walls: [], dispose: () => disposeTree(root) };
  }
  if (definition.generator === 'player-vehicle-rig') {
    const { previewPlayerVehicleRig } = await import('../src/vehicles/vehicle-models.js');
    const rig = previewPlayerVehicleRig(definition, look);
    rig.root.updateMatrixWorld(true);
    const { classic } = getPlayerDrivingTuning(entries);
    const { R, AXLE } = { ...classic.base, ...classic.presets[definition.vehicle] };
    const labels = new Map([[rig.lean, 'Lean frame'], [rig.tilt, 'Body'], [rig.bar, 'Steering'],
      [rig.driver, 'Driver'], [rig.sub, 'Subwoofer'], [rig.cone, 'Speaker cone'], [rig.glow, 'Underglow']]);
    rig.wheels.forEach(({ pivot, spin, spinner, front }, index) => {
      labels.set(pivot, (front ? 'Front' : 'Rear') + ' wheel ' + (index + 1));
      labels.set(spin, 'Rolling assembly');
      labels.set(spinner, 'Spinner');
    });
    return {
      root: rig.root, tree: snapshotObject(rig.root, definition.id, vehicleAnchors(rig.A), labels),
      dispose: () => rig.dispose(), walls: [], circles: [[0, -AXLE, R], [0, AXLE, R]],
    };
  }
  const { build, frames } = definition.centro
    ? await import('../src/landmarks.js').then(({ buildCentroPackage, centroPackageFrames }) =>
      ({ build: buildCentroPackage, frames: centroPackageFrames }))
    : await import('../src/landmarks/package-builder.js').then(({ buildLandmarkPackage, landmarkPackageFrames }) =>
      ({ build: buildLandmarkPackage, frames: landmarkPackageFrames }));
  // Shoreline assemblies use the land/water threshold to place their instances.
  const options = { terrain: () => definition.layout?.type === 'shoreline' ? 1 : 0 };
  if (definition.materialLibrary === 'monument-atlas') {
    const { setup } = await import('../src/lmc-monuments.js');
    options.prepareMaterials = setup;
  }
  const root = build(definition, options);
  const assembly = definition.centro ?? definition;
  const groups = frames(definition, options).map(({ name, matrix, materials }, index) => {
    const group = assembly.groups?.[index];
    const parts = definition.palace
      ? definition.palace.groups.filter(group => group.frame === name).flatMap(group => group.parts)
      : group?.parts ?? assembly.components?.[group?.component] ?? [];
    return {
      name, packageGroup: name, localMatrix: matrix, worldMatrix: matrix,
      worldPivot: [matrix[12], matrix[13], matrix[14]],
      material: materials ?? [...new Set(parts.flatMap(part => part.material ?? []))],
    };
  });
  const dispose = object => object.traverse(child => {
    child.geometry?.dispose();
    const release = child.userData.releaseMaterial;
    if (release) {
      child.userData.releaseMaterial = null;
      release();
    }
  });
  const walls = [...(definition.placement.walls ?? []), ...(definition.centro?.passage?.walls ?? [])];
  if (definition.passage) {
    const { passageWalls } = await import('../src/landmarks/passage-parts.js');
    walls.push(...passageWalls(definition.passage));
  }
  return {
    root, tree: { ...snapshotObject(root, definition.id), children: groups },
    dispose: () => dispose(root), walls,
    isolate: onlyGroup => build(definition, { ...options, onlyGroup }),
    disposeIsolated: dispose,
  };
}

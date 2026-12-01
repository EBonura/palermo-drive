import * as THREE from 'three';
import { createMeshBuilder } from '../../src/geometry/mesh-builder.js';
import { PrimitiveModelBuilder } from '../../src/geometry/primitive-model.js';
import { createFurnitureCatalog, createFurnitureMaterial } from '../../src/props/street-furniture.js';
import { entries } from '../../src/engine/assets/compiled.js';

const color = hex => new THREE.Color(hex);
const MeshBuilder = createMeshBuilder(THREE);
const measure = (work, times, key) => {
  const started = performance.now();
  const result = work();
  times[key] = performance.now() - started;
  return result;
};
const definition = entries.find(entry => entry.definition.id === 'meter').definition;
const item = { k: 'meter', x: 2, z: 3, dir: 90 };
const context = {
  snapOff: (x, z) => [x, z], inBounds: () => true, nearRoad: () => null,
  gy: () => 0, occAdd() {}, put() {},
};

function trial(count, useCatalog) {
  const times = {};
  const catalog = useCatalog ? measure(() => createFurnitureCatalog(entries), times, 'validationAndRegistration') : null;
  let geometry;
  let uniqueGeometries = 1;
  measure(() => {
    if (catalog) {
      const owned = new Set();
      catalog.register(MeshBuilder, color, (id, geo) => {
        if (id === 'meter') geometry = geo;
        else owned.add(geo);
      });
      uniqueGeometries += owned.size;
      for (const geo of owned) geo.dispose();
    } else {
      const builder = new PrimitiveModelBuilder(MeshBuilder, color);
      for (const { definition: prop } of entries.filter(entry => entry.definition.category === 'prop')) {
        const geo = builder.build(prop.id, prop.geometry).geo();
        if (prop === definition) geometry = geo;
        else { uniqueGeometries++; geo.dispose(); }
      }
    }
  }, times, 'catalogGeometry');
  const material = measure(() => createFurnitureMaterial(THREE, false), times, 'material');
  const instances = measure(() => new THREE.InstancedMesh(geometry, material, count), times, 'instanceAllocation');
  const matrices = new THREE.Matrix4();
  const heading = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const position = new THREE.Vector3(), scale = new THREE.Vector3(1, 1, 1);
  function put(model, x, y, z, rot) {
    matrices.compose(position.set(x + index % 20, y, z + Math.floor(index / 20)), heading.setFromAxisAngle(up, rot), scale);
    instances.setMatrixAt(index, matrices);
  }
  let index = 0;
  context.put = put;
  measure(() => {
    for (; index < count; index++) {
      if (catalog) catalog.place(item, context);
      else {
        const pos = context.snapOff(item.x, item.z);
        if (!pos || !context.inBounds(...pos)) continue;
        const near = context.nearRoad(...pos, 20), dir = item.dir;
        const rot = dir >= 0 && dir <= 360 ? Math.PI - dir * Math.PI / 180 : near ? Math.atan2(near.px - pos[0], near.pz - pos[1]) : 0;
        context.put('meter', pos[0], context.gy(...pos), pos[1], rot);
        context.occAdd(...pos, 0.3);
      }
    }
    instances.instanceMatrix.needsUpdate = true;
    instances.computeBoundingSphere();
  }, times, 'placementAndBatch');
  const circles = catalog ? catalog.colliders.meter.c : [[0, 0, 0.28]];
  const collisions = measure(() => Array.from({ length: count }, (_, index) => ({ index, circles })), times, 'colliderRecordAllocation');
  measure(() => {
    collisions.length = 0;
    instances.dispose();
    geometry.dispose();
    material.dispose();
  }, times, 'dispose');
  return { times, triangles: geometry.attributes.position.count * count / 3, uniqueGeometries };
}

const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
const counts = [1, 100, 1000, 10000];
for (const count of counts) {
  for (let i = 0; i < 6; i++) { trial(count, false); trial(count, true); }
}
const results = counts.map(count => {
  const before = [], after = [];
  for (let iteration = 0; iteration < 21; iteration++) {
    if (iteration % 2) { after.push(trial(count, true)); before.push(trial(count, false)); }
    else { before.push(trial(count, false)); after.push(trial(count, true)); }
  }
  const metrics = runs => Object.fromEntries(Object.keys(runs[0].times).map(key =>
    [key, +median(runs.map(run => run.times[key])).toFixed(4)]));
  return { count, triangles: before[0].triangles, geometries: after[0].uniqueGeometries, materials: 1,
    before: metrics(before), after: metrics(after) };
});
console.log(JSON.stringify({ node: process.version, unit: 'ms, median of 21 alternating samples', results }, null, 2));

// Reuses procedural scooter-prop positions as approximate gameplay parking.
// The props system owns the location and collider; this module owns only the
// temporary replacement visual. No official parking classification is implied.
import * as THREE from 'three';
import { buildTwoWheeler, getTwoWheelModel } from './two-wheel-builder.js';

const MODELS = ['urban-scooter', 'sport-scooter', 'delivery-scooter', 'naked-moto', 'sport-moto', 'classic-moto', 'city-bike', 'mountain-bike', 'trekking-bike', 'urban-e-scooter', 'commuter-e-scooter'];

function modelAt(source) {
  const x = Math.round(source.x0 * 10), z = Math.round(source.z0 * 10);
  const hash = (Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) >>> 0;
  return MODELS[hash % MODELS.length];
}

/**
 * update should be called periodically after props have streamed in. Records
 * returned by near remain valid only until the next update or take.
 */
export function createParkedTwoWheelers(scene, parked, { radius = 35, limit = 12 } = {}) {
  const records = new Map();
  const scratch = [];
  const color = new THREE.Color();

  function remove(source, restore) {
    const record = records.get(source);
    if (!record) return;
    if (restore) parked.showScooter(source, true);
    record.rig.dispose();
    records.delete(source);
  }

  function update(x, z) {
    parked.nearbyScooters(x, z, radius, scratch);
    scratch.sort((a, b) => ((a.x - x) ** 2 + (a.z - z) ** 2) - ((b.x - x) ** 2 + (b.z - z) ** 2));
    const wanted = new Set(scratch.slice(0, limit));
    for (const source of records.keys()) if (!wanted.has(source) || source.dead || source.st !== 0) remove(source, !source.dead && source.st === 0);
    for (const source of wanted) {
      if (records.has(source) || source.dead || source.st !== 0) continue;
      const modelId = modelAt(source), model = getTwoWheelModel(modelId);
      if (source.im.instanceColor) source.im.getColorAt(source.i, color); else color.set(model.frameColor);
      const frameColor = `#${color.getHexString()}`;
      const vehicleId = `parked-two-wheel:${Math.round(source.x0 * 10)}:${Math.round(source.z0 * 10)}`;
      const rig = buildTwoWheeler(modelId, { frameColor, vehicleId });
      rig.root.position.set(source.x, source.y0, source.z);
      rig.root.rotation.y = source.rot;
      scene.add(rig.root);
      if (!parked.showScooter(source, false)) { rig.dispose(); continue; }
      records.set(source, { source, rig, modelId, model: modelId, options: { frameColor, vehicleId }, appearance: { mainColor: frameColor, plateText: rig.plates?.userData.plateText }, pose: { x: source.x, y: source.y0, z: source.z, th: source.rot }, width: model.dimensions[0], length: model.dimensions[2] });
    }
  }

  function near(x, z, r, out = []) {
    let n = 0;
    for (const record of records.values()) if ((record.pose.x - x) ** 2 + (record.pose.z - z) ** 2 <= r * r) out[n++] = record;
    out.length = n;
    return n;
  }

  function take(record) {
    if (!record || records.get(record.source) !== record || !parked.takeScooter(record.source)) return null;
    const result = { modelId: record.modelId, options: { ...record.options }, appearance: record.appearance, pose: { ...record.pose }, width: record.width, length: record.length };
    remove(record.source, false);
    return result;
  }

  function dispose() { for (const source of records.keys()) remove(source, true); }
  return { update, near, take, dispose };
}

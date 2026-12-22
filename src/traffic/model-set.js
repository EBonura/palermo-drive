// The geometry of every vehicle of the traffic, from close by to far away. It needs no page, so src/vehicles/car-worker.js builds it while the game's own file is still on its way
// (src/loading-tips.js starts it); without a worker the traffic builds it here, the same function and the same result.
import * as THREE from 'three';
import { buildModels, scooterLevel, withCabins } from '../../assets/traffic/models.js';
import { buildPoliceModels } from '../../assets/traffic/police-models.js';
import { buildParametricTrafficGeometry, VEHICLE_FAMILIES } from '../vehicles/parametric-vehicles.js';
import { buildTwoWheelTrafficGeometry } from '../vehicles/traffic-geometry.js';
import { TWO_WHEEL_MODELS } from '../vehicles/two-wheel-builder.js';
import { streetFinish } from '../vehicles/street-finish.js';
import { distanceMesh, reducedFrom, budgets } from '../vehicles/detail.js';
import { weldModel } from '../core/weld.js';

// name -> { userData, levels, model }: levels[i] is what the street draws within budgets[i]; the same geometry may stand for several levels. userData: the seats and so on. model: the finished
// vehicle where that is no plain triangle list; where it is one, levels[0] is its welded copy and gives it back (unweld) to a theft or a remote driver, and no list is kept.
export function buildModelSet() {
  // the moving cars of the traffic's own (panda, punto, smart, taxi, van and the patrol cars) are built with their cabin, as the families are (src/vehicles/cabin.js)
  const base = withCabins(buildModels), set = {};
  Object.assign(base, withCabins(buildPoliceModels));
  for (const f of Object.values(VEHICLE_FAMILIES)) if (f.traffic) base[f.id] = buildParametricTrafficGeometry(f.id, { lodLevel: 1, shell: true });
  for (const m of Object.values(TWO_WHEEL_MODELS)) if (m.traffic) base[m.id] = buildTwoWheelTrafficGeometry(m.id);
  for (const name of Object.keys(base)) {
    // Keep the inexpensive original for distant batches. Share the same
    // foreground exterior between the street, a theft and a remote driver.
    const model = distanceMesh(streetFinish(name, base[name], VEHICLE_FAMILIES[name]), budgets[0]);
    // The street pool uses an indexed copy. The weld replaces every
    // attribute, so only normals need a private copy up front.
    const draw = new THREE.BufferGeometry();
    for (const [key, attr] of Object.entries(model.attributes)) draw.setAttribute(key, key === 'normal' ? attr.clone() : attr);
    const levels = [model.index ? model : weldModel(draw)];
    // Preserve the finished silhouette and surface attributes through
    // the three closest levels before falling back to a distant shell.
    for (let i = 1; i < budgets.length; i++) levels.push(i >= 3 && (name === 'vespa' || name === 'vespaB') ? weldModel(scooterLevel(i))
      : distanceMesh(i >= 3 && model !== base[name] ? base[name] : levels[0], budgets[i]));
    for (const g of levels) if (g !== levels[0] && g.userData.reduced && !reducedFrom(levels[0], g)) delete g.userData.reduced;   // (from the original, which is not kept: it cannot be made again)
    set[name] = { userData: model.userData, levels, model: model.index || !levels[0].index ? model : null };
  }
  return set;
}

// The set as plain data for postMessage, every array handed over once however many geometries share it, and back.
export function packModelSet(set) {
  const geos = [], ids = new Map(), arrays = [], places = new Map();
  const put = array => { if (!places.has(array)) { places.set(array, arrays.length); arrays.push(array); } return places.get(array); };
  const geo = g => {
    if (!ids.has(g)) {
      ids.set(g, geos.length);
      geos.push({ userData: g.userData, index: g.index && [put(g.index.array), g.index.itemSize], sphere: g.boundingSphere && [...g.boundingSphere.center.toArray(), g.boundingSphere.radius],
        attributes: Object.entries(g.attributes).map(([name, a]) => [name, put(a.array), a.itemSize, a.normalized]) });
    }
    return ids.get(g);
  };
  const names = Object.entries(set).map(([name, { userData, levels, model }]) => [name, userData, levels.map(geo), model && geo(model)]);
  return { value: { names, geos, arrays }, transfer: [...new Set(arrays.map(a => a.buffer))] };
}
export function openModelSet({ names, geos, arrays }) {
  const attrs = new Map();   // two geometries that shared an attribute share it again: one buffer on the graphics card
  const attr = (at, size, norm) => { const k = at + ':' + size + norm; if (!attrs.has(k)) attrs.set(k, new THREE.BufferAttribute(arrays[at], size, norm)); return attrs.get(k); };
  const made = geos.map(d => {
    const g = new THREE.BufferGeometry(); g.userData = d.userData;
    for (const [name, at, size, norm] of d.attributes) g.setAttribute(name, attr(at, size, norm));
    if (d.index) g.setIndex(attr(d.index[0], d.index[1], false));
    if (d.sphere) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(d.sphere[0], d.sphere[1], d.sphere[2]), d.sphere[3]);
    return g;
  });
  return Object.fromEntries(names.map(([name, userData, levels, model]) => [name, { userData, levels: levels.map(i => made[i]), model: model === null ? null : made[model] }]));
}

// What the worker of src/loading-tips.js built, or null when there is none, it has not even started (a slow line: building here is sooner) or it failed.
export async function modelsAhead() {
  const ahead = window.__pdCars; delete window.__pdCars;
  if (!ahead) return null;
  let data = null;
  if (ahead.started) data = await Promise.race([ahead.done, new Promise(r => setTimeout(r, 8000, null))]);
  ahead.worker.terminate();
  return data && openModelSet(data);
}

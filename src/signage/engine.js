import { roundaboutBoards } from './roundabouts.js';
import {
  BufferGeometry, Float32BufferAttribute, Group, InstancedMesh,
  Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3,
} from 'three';
import { SIGN_CATALOG, resolveSign } from './catalog.js';
import { createSignAtlas } from './graphics.js';
import { releaseCanvas } from '../render/texture-engine.js';
import { createSignBoardGeometry, createSignMaterial } from './geometry.js';
import { MARKING_CATALOG, createMarkingGeometries, generateMarkingBatches } from './markings.js';
import { parkingBayFits, parkingBays, parkingFit, parkingLotBaysIter, parkingPaintIter } from './parking.js';
import { sliceOver } from '../core/slice.js';
import { controlPaint, cyclePathPaint, hasCrossingConflict, lanePaint } from './controls.js';
import { topY } from '../roads/bridges.js';
import { inPoly, weldSteps } from '../core/core.js';

const SIGN_HEIGHT = 2.55;
const RAD = Math.PI / 180;
const PAINT_COLORS = { paid: 0x3b8bd2, free: 0xdedbd0, reserved: 0xe7bd42, control: 0xdedbd0 };

function facingFromDirection(direction) {
  if (direction == null || String(direction).trim() === '') return null;
  if (Number.isFinite(Number(direction))) return Math.PI - Number(direction) * RAD;
  const cardinal = { north: Math.PI, n: Math.PI, northeast: Math.PI * 0.75, ne: Math.PI * 0.75,
    east: Math.PI / 2, e: Math.PI / 2, southeast: Math.PI * 0.25, se: Math.PI * 0.25,
    south: 0, s: 0, southwest: Math.PI * 1.75, sw: Math.PI * 1.75,
    west: Math.PI * 1.5, w: Math.PI * 1.5, northwest: Math.PI * 1.25, nw: Math.PI * 1.25 };
  const value = String(direction || '').toLowerCase().trim();
  return Object.hasOwn(cardinal, value) ? cardinal[value] : null;
}

function signIsPhysical(item) {
  return String(item?.tag || '').toLowerCase().startsWith('traffic_sign=');
}

function geometryKey(sign, post) { return `${sign.shape}|${sign.graphic}|${post ? 'pole' : 'wall'}`; }

/**
 * Owns static, tile-scoped road-sign batches. The renderer never creates one Object3D per sign:
 * each tile uses one InstancedMesh per shape/artwork/mount. Posts share their board draw.
 */
export function createSignageEngine({ scene, world, car, groundY, registerSigns, raisedMask = () => false, curb = 0.15,
  preview = false, showStats = false, vertical = true, bays = true, controls = true } = {}) {
  if (!scene || !world || typeof groundY !== 'function') throw new TypeError('SignageEngine requires scene, world and groundY');
  let texture = null, regions = null, boardMaterial = null;
  const boardGeometries = new Map(), tiles = new Map();
  const paintMaterials = new Map();
  const up = new Vector3(0, 1, 0), position = new Vector3(), scale = new Vector3(), rotation = new Quaternion(), matrix = new Matrix4();
  const stats = { tiles: 0, placed: 0, inferred: 0, bays: 0, kerbBays: 0, controls: 0, laneMarks: 0, cycleSymbols: 0, skipped: 0, unmapped: 0, unsupported: 0, previewSigns: 0, previewMarkings: 0 };
  let previewGroup = null, previewMarkingGroup = null, statsPanel = null, statsTimer = 0, disposed = false;

  function ensureResources() {
    if (texture) return;
    ({ texture, regions } = createSignAtlas());
    boardMaterial = createSignMaterial(texture);
  }

  function geometryFor(sign, post) {
    ensureResources();
    const key = geometryKey(sign, post);
    let geometry = boardGeometries.get(key);
    if (!geometry) {
      const region = regions.get(sign.graphic);
      if (!region) return null;
      geometry = createSignBoardGeometry(sign.shape, region, post ? {
        ...sign, postHeight: SIGN_HEIGHT, steel: regions.get('__post')
      } : null);
      boardGeometries.set(key, geometry);
    }
    return geometry;
  }

  function createBatchGroup(entries, name) {
    if (!entries.length) return null;
    ensureResources();
    const group = new Group(); group.name = name; group.matrixAutoUpdate = false;
    const byArtwork = new Map();
    for (const entry of entries) {
      const post = entry.post !== false;
      const key = geometryKey(entry.sign, post);
      let batch = byArtwork.get(key);
      if (!batch) byArtwork.set(key, batch = { sign: entry.sign, post, entries: [] });
      batch.entries.push(entry);
    }

    for (const [key, batch] of byArtwork) {
      const geometry = geometryFor(batch.sign, batch.post);
      if (!geometry) { stats.unsupported += batch.entries.length; continue; }
      const mesh = new InstancedMesh(geometry, boardMaterial, batch.entries.length);
      mesh.name = `sign-batch-${key.replaceAll('|', '-')}`;
      mesh.castShadow = false; mesh.receiveShadow = false; mesh.frustumCulled = true;
      for (let i = 0; i < batch.entries.length; i++) {
        const entry = batch.entries[i], sign = entry.sign;
        position.set(entry.x, entry.baseY + (entry.height ?? SIGN_HEIGHT), entry.z);
        rotation.setFromAxisAngle(up, entry.heading);
        scale.set(sign.width, sign.height, sign.thickness);
        matrix.compose(position, rotation, scale);
        mesh.setMatrixAt(i, matrix);
        if (registerSigns) { entry.mesh=mesh; entry.index=i; entry.height ??= SIGN_HEIGHT; }
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }

    return group;
  }

  function tileEntries(tile) {
    const mapped = tile.data?.signage?.signs || [], legacy = tile.data?.props?.items || [];
    const entries = [], seen = new Set();
    const existing = mapped.length ? mapped.concat(legacy) : legacy;
    const ring = roundaboutBoards(tile.data?.roads, (x,z) =>
      (raisedMask(x,z) || !world.asphaltAt?.(x,z)) && Number.isFinite(groundY(x,z)), existing);
    for (const item of ring.length ? existing.concat(ring) : existing) {
      if (item?.k !== 'sign') continue;
      if (item.oid != null && seen.has(item.oid)) continue;
      if (!signIsPhysical(item) && item.prov !== 'inferred') { stats.unmapped++; continue; }
      const sign = resolveSign(item);
      if (!sign || sign.category === 'supplementary') { stats.unsupported++; continue; }
      const heading = facingFromDirection(sign.direction);
      const { x, z } = item;
      if (heading === null || !Number.isFinite(x) || !Number.isFinite(z) || !['mapped', 'inferred'].includes(sign.provenance)) {
        stats.skipped++; continue;
      }
      const baseY = groundY(x, z) + (raisedMask(x, z) ? curb : 0);
      if (!Number.isFinite(baseY) || (item.mount !== 'wall' && Number.isFinite(world.roofAt?.(x, z))) ||
          Number.isFinite(topY(x, z))) { stats.skipped++; continue; }
      if (item.oid != null) seen.add(item.oid);
      const main={sign,x,z,heading,baseY,post:item.mount!=='wall'};
      entries.push(main);
      let panelTop = SIGN_HEIGHT - sign.height / 2 - 0.06;
      for (const id of Array.isArray(item.panels) ? item.panels.slice(0, 3) : []) {
        const panel = resolveSign({ ...item, sid: id });
        if (panel?.category !== 'supplementary') continue;
        const plate={sign:panel,x,z,heading,baseY,height:panelTop-panel.height/2,post:false};
        (main.plates ||= []).push(plate);
        entries.push(plate);
        panelTop -= panel.height + 0.05;
      }
    }
    return entries;
  }

  // The tile's signage is built a slice at a time as a task of the streamer (the 'full' hook returns the generator, src/city/world.js emit): a busy tile took 1.1 s in one go at a 4x CPU slowdown.
  // buildTile (for the tools) runs the same steps to the end at once. A drop while it runs cancels it.
  const building = new Map();
  function buildTile(tile) { const g = buildTileIter(tile, null); while (!g.next().done); }
  function* buildTileIter(tile, over) {
    if (disposed || !tile?.data || tiles.has(tile.k) || building.has(tile.k)) return;
    const job = { cancel: false }; building.set(tile.k, job);
    try { yield* buildTileSteps(tile, over, job); } finally { if (building.get(tile.k) === job) building.delete(tile.k); }
  }
  function* buildTileSteps(tile, over, job) {
    const entries = vertical ? tileEntries(tile) : [];
    const data = tile.data?.signage;
    const parking = bays ? parkingBays(data?.bays) : [];
    if (bays && data?.lots?.length) {
      const neighbours = tile.nb?.filter((part, i) => part && i !== 4)
        .flatMap(part => part.signage?.bays || []);
      parking.push(...(yield* parkingLotBaysIter(data.lots, parking.concat(parkingBays(neighbours)), inPoly,
        world.parkingSurfaceAt && parkingFit(tile.k, 'c', bay => parkingBayFits(bay, world.parkingSurfaceAt)), over)));
      if (job.cancel) return;
    }
    const controlPoints = controls ? data?.controls || [] : [];
    const lanePoints = controls ? data?.laneMarks || [] : [];
    const cycleRoads = controls ? (tile.data?.roads || []).filter(road => road.k === 'cycleway') : [];
    if (!entries.length && !parking.length && !controlPoints.length && !lanePoints.length && !cycleRoads.length) return;
    const name = `signage_${tile.i}_${tile.j}`;
    const group = createBatchGroup(entries, name) || new Group();
    group.name = name;
    group.matrixAutoUpdate = false;
    const sampleY = (x, z) =>
      raisedMask(x, z) || Number.isFinite(topY(x, z)) || Number.isFinite(world.roofAt?.(x, z)) ||
      (world.surfaceAt && world.surfaceAt(x, z) !== 0) ? NaN : groundY(x, z) + 0.029;
    const bayY = world.parkingSurfaceAt
      ? (x, z) => world.parkingSurfaceAt(x, z) ? groundY(x, z) + 0.029 : NaN
      : sampleY;
    const paint = yield* parkingPaintIter(parking, bayY, (x, z) => raisedMask(x, z) || (world.asphaltAt ? !world.asphaltAt(x, z) : false), over,
      parkingFit(tile.k, 'd', bay => parkingBayFits(bay, (x, z) => Number.isFinite(bayY(x, z)))));
    if (job.cancel) return;
    const conflicts = controlPoints.length || lanePoints.length || cycleRoads.length ? (tile.data?.props?.items || [])
      .filter(prop => prop.k === 'crossing' || prop.k === 'signal')
      .concat(data?.crossings || [], tile.sideZebras || []) : [];
    const crossingConflict = (x, z, kind) => hasCrossingConflict(conflicts, x, z, kind);
    const streetY = (x, z) => world.asphaltAt && !world.asphaltAt(x, z) ? NaN : sampleY(x, z);
    if (over && over()) yield;   // each of the three reads the street surfaces of the tile for every stroke: a slice of its own
    if (job.cancel) return;
    const control = controlPaint(controlPoints, streetY, crossingConflict);
    if (over && over()) yield;
    if (job.cancel) return;
    const lanes = lanePaint(lanePoints, streetY, crossingConflict);
    if (over && over()) yield;
    if (job.cancel) return;
    const cyclePaths = cyclePathPaint(cycleRoads, (x, z, center) => {
      if (!world.cyclePaintSurfaceAt?.(x, z) || Number.isFinite(topY(x, z)) ||
          Number.isFinite(world.roofAt?.(x, z))) return NaN;
      const y = groundY(x, z) + (raisedMask(x, z) ? curb : 0) + 0.029;
      // Avoid drawing one glyph over a curb face or two terrain levels.
      return center == null || Math.abs(y - center) < 0.12 ? y : NaN;
    }, crossingConflict, lanePoints);
    const laneCount = lanes.counts.arrow + lanes.counts.bus + lanes.counts.cycle + cyclePaths.count;
    if (control.count || laneCount) paint.batches.set('control', control.positions.concat(lanes.positions, cyclePaths.positions));
    for (const [kind, vertices] of paint.batches) {
      if (!vertices.length) continue;
      let material = paintMaterials.get(kind);
      if (!material) {
        material = new MeshStandardMaterial({ color: PAINT_COLORS[kind], roughness: 0.93, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
        paintMaterials.set(kind, material);
      }
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
      // Stroke corners coincide. Reuse them for both slope-aware normals
      // and the actual draw, yielding on dense parking lots while streaming.
      yield* weldSteps(geometry);
      if (job.cancel) return;
      geometry.computeVertexNormals();
      const mesh = new Mesh(geometry, material);
      mesh.name = kind === 'control' ? 'signage-control-paint' : `signage-parking-${kind}`;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    if (!group.children.length) return;
    const inferred = entries.filter(entry => entry.sign.provenance === 'inferred').length;
    const categories = {};
    for (const { sign } of entries) categories[sign.category] = (categories[sign.category] || 0) + 1;
    const bayCount = paint.count;
    for (const mesh of group.children) mesh.matrixAutoUpdate = false;   // it all stands still: the renderer tests it against the walls with the props (isStaticRoot, src/render/engine-lean.js)
    scene.add(group);
    tiles.set(tile.k, { group, release:registerSigns?.(entries), count: entries.length, inferred, bayCount, kerbBays: paint.official,
      controlCount: control.count, laneCount, cycleSymbols: cyclePaths.count, categories });
    stats.tiles = tiles.size; stats.placed += entries.length; stats.inferred += inferred; stats.bays += bayCount;
    stats.kerbBays += paint.official;
    stats.controls += control.count;
    stats.laneMarks += laneCount;
    stats.cycleSymbols += cyclePaths.count;
  }

  function dropTile(tile) {
    const job = building.get(tile?.k); if (job) job.cancel = true;
    const batch = tiles.get(tile?.k);
    if (!batch) return;
    batch.release?.();
    tiles.delete(tile.k); stats.tiles = tiles.size; stats.placed -= batch.count;
    stats.inferred -= batch.inferred; stats.bays -= batch.bayCount;
    stats.kerbBays -= batch.kerbBays;
    stats.controls -= batch.controlCount;
    stats.laneMarks -= batch.laneCount;
    stats.cycleSymbols -= batch.cycleSymbols;
    scene.remove(batch.group);
    for (const child of batch.group.children) {
      if (child.isInstancedMesh) child.dispose();
      else child.geometry.dispose();
    }
  }

  function makePreview(carrier) {
    if (!preview || previewGroup || !carrier) return;
    const heading = Number.isFinite(carrier.th) ? carrier.th : 0;
    const fx = Math.sin(heading), fz = Math.cos(heading), rx = Math.cos(heading), rz = -Math.sin(heading);
    const originX = carrier.x + fx * 14, originZ = carrier.z + fz * 14;
    const previewSigns = SIGN_CATALOG.filter(sign =>
      !['prohibition.speed-limit', 'prohibition.end-speed-limit'].includes(sign.id));
    for (const speed of [30, 50, 70]) {
      const sign = resolveSign({ k: 'sign', sid: 'prohibition.speed-limit', v: speed, dir: 0, prov: 'mapped' });
      if (sign) previewSigns.push(sign);
    }
    const endSpeed = resolveSign({ k: 'sign', sid: 'prohibition.end-speed-limit', v: 50, dir: 0, prov: 'mapped' });
    if (endSpeed) previewSigns.push(endSpeed);
    const columns = 6, entries = previewSigns.map((sign, i) => {
      const col = i % columns, row = Math.floor(i / columns), dx = (col - (columns - 1) / 2) * 1.8;
      const dz = (row - 1) * 3.2;
      const x = originX + rx * dx + fx * dz, z = originZ + rz * dx + fz * dz;
      return { sign, x, z, heading: heading + Math.PI, baseY: groundY(x, z) + (raisedMask(x, z) ? curb : 0) };
    }).filter(entry => Number.isFinite(entry.baseY));
    previewGroup = createBatchGroup(entries, 'signage-preview');
    if (!previewGroup) return;
    scene.add(previewGroup); stats.previewSigns = entries.length;
    buildMarkingPreview(originX + rx * 9, originZ + rz * 9, heading);
  }

  function buildMarkingPreview(cx, cz, heading) {
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const startX = cx - fx * 13, startZ = cz - fz * 13, endX = cx + fx * 13, endZ = cz + fz * 13;
    const road = { k: 'primary', w: 8, cw: 8, l: 2, o: false, pk: 'p-', p: [startX, startZ, endX, endZ] };
    const crossings = [{ x: cx, z: cz, cr: 'marked' }], signals = [{ x: endX - fx * 4, z: endZ - fz * 4 }];
    const arrows = [{ x: cx - fx * 5, z: cz - fz * 5, heading, direction: 'straight' }];
    const batches = generateMarkingBatches({ roads: [road], crossings, signals, arrows }, {
      groundY: (x, z) => groundY(x, z) + (raisedMask(x, z) ? curb : 0), elevation: 0.045,
    });
    const geometries = createMarkingGeometries({ BufferGeometry, Float32BufferAttribute }, batches);
    if (!geometries.size) return;
    const group = new Group(); group.name = 'signage-marking-preview'; group.matrixAutoUpdate = false;
    const asphalt = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ color: 0x44464a }));
    const rightX = Math.cos(heading) * 4.5, rightZ = -Math.sin(heading) * 4.5;
    const points = [
      [startX - rightX, startZ - rightZ], [startX + rightX, startZ + rightZ],
      [endX + rightX, endZ + rightZ], [endX - rightX, endZ - rightZ],
    ];
    const positions = [];
    for (const index of [0, 2, 1, 0, 3, 2]) {
      const [x, z] = points[index]; positions.push(x, groundY(x, z) + (raisedMask(x, z) ? curb : 0) + 0.008, z);
    }
    asphalt.geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    asphalt.geometry.computeVertexNormals(); asphalt.geometry.computeBoundingSphere();
    asphalt.renderOrder = 1; asphalt.frustumCulled = true; group.add(asphalt);
    for (const [kind, geometry] of geometries) {
      const config = MARKING_CATALOG[kind], material = new MeshStandardMaterial({ color: config.color, roughness: 0.94, metalness: 0 });
      const mesh = new Mesh(geometry, material); mesh.name = `marking-preview-${kind}`;
      mesh.castShadow = false; mesh.receiveShadow = false; mesh.renderOrder = 2; group.add(mesh);
    }
    scene.add(group); previewMarkingGroup = group; stats.previewMarkings = geometries.size;
  }

  function setStatsPanel() {
    if (!showStats || statsPanel) return;
    statsPanel = document.createElement('pre');
    statsPanel.id = 'pd-signage-stats';
    Object.assign(statsPanel.style, { position: 'fixed', left: '12px', bottom: '12px', zIndex: '2147483000', margin: '0', padding: '10px 12px',
      color: '#eaf2ef', background: 'rgba(12,18,22,.88)', border: '1px solid rgba(180,205,195,.35)', borderRadius: '8px',
      font: '12px/1.45 ui-monospace,Consolas,monospace', pointerEvents: 'none', whiteSpace: 'pre' });
    document.body.append(statsPanel);
    const update = () => {
      if (disposed || !statsPanel) return;
      statsPanel.textContent = `SIGNAGE\nTiles: ${stats.tiles}\nMapped signs: ${stats.placed - stats.inferred}\nInferred signs: ${stats.inferred}\nParking bays: ${stats.bays} (${stats.kerbBays} AMAT curb bays)\nJunction and lane markings: ${stats.controls + stats.laneMarks}\nSkipped (orientation/surface): ${stats.skipped}\nNon-physical controls: ${stats.unmapped}\nUnsupported tags: ${stats.unsupported}\nPreview signs: ${stats.previewSigns}\nPreview marking batches: ${stats.previewMarkings}`;
    };
    update(); statsTimer = setInterval(update, 1000);
  }

  const unsubscribe = world.onTile((kind, tile) => kind === 'full' ? buildTileIter(tile, sliceOver) : dropTile(tile));   // (a generator the streamer steps)
  makePreview(car);
  setStatsPanel();

  return {
    // Even a tiny give-way sign needs the entire shared atlas. Upload once
    // under the loading screen, before a previously hidden sign comes into view.
    warm(renderer) {
      if (disposed || !vertical || renderer.getContext().isContextLost()) return;
      ensureResources();
      renderer.initTexture(texture);
    },
    stats() {
      const categories = {};
      for (const batch of tiles.values()) for (const [category, count] of Object.entries(batch.categories)) {
        categories[category] = (categories[category] || 0) + count;
      }
      return { ...stats, categories };
    },
    buildTile,
    dropTile,
    dispose() {
      if (disposed) return; disposed = true; unsubscribe?.();
      for (const job of building.values()) job.cancel = true;
      for (const k of tiles.keys()) dropTile({ k });
      if (previewGroup) { scene.remove(previewGroup); for (const child of previewGroup.children) if (child.isInstancedMesh) child.dispose(); }
      if (previewMarkingGroup) {
        scene.remove(previewMarkingGroup);
        previewMarkingGroup.traverse(object => { object.geometry?.dispose?.(); if (Array.isArray(object.material)) object.material.forEach(material => material.dispose()); else object.material?.dispose?.(); });
      }
      if (statsPanel) statsPanel.remove(); clearInterval(statsTimer);
      for (const geometry of boardGeometries.values()) geometry.dispose();
      boardGeometries.clear(); boardMaterial?.dispose(); releaseCanvas(texture);
      for (const material of paintMaterials.values()) material.dispose();
      paintMaterials.clear();
    },
  };
}

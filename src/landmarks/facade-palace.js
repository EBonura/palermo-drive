import * as THREE from 'three';
import { balconyBracketShape, emitArchitecture } from '../architecture/generators.js';
import { emitMoulding, landmarkPart, landmarkPartSink } from '../architecture/landmark-parts.js';
import { begin, defMat, end, extrude, frame, initShared, pairsOf, panel, part, prism } from '../lmc-kit.js';
import { palacePainters } from './palace-facade-painters.js';

function palaceBase({ sample, offset }, terrain) {
  return terrain(...sample) + offset;
}

function palaceFrame({ origin, normal }, y) {
  return frame(origin[0], y, origin[1], ...normal);
}

export function facadePalaceFrames({ palace }, terrain) {
  const y = palaceBase(palace.ground, terrain);
  return Object.entries(palace.frames).map(([name, placement]) => ({ name, matrix: palaceFrame(placement, y).toArray() }));
}

function flutedShaft({ upper, lower, height, segments }) {
  const source = new THREE.CylinderGeometry(upper, lower, height, segments, 1, true);
  const geometry = source.toNonIndexed();
  source.dispose();
  geometry.translate(0, height / 2, 0);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 3) {
    const first = Math.floor(Math.min(uv.getX(i), uv.getX(i + 1), uv.getX(i + 2)) * segments + 0.001);
    for (let j = i; j < i + 3; j++) uv.setX(j, uv.getX(j) * segments - first);
  }
  return geometry;
}

function emitFacadePart(item, matrix, foundation, emitParts) {
  const { kind, material, at, tint, noAo } = item;
  if (kind === 'foundation') {
    const [left, right] = item.span;
    panel('flat', right - left, item.top - foundation, { M: matrix, p: [(left + right) / 2, foundation, item.z], c: tint });
  } else if (kind === 'balcony' || kind === 'moulding') {
    const entry = landmarkPart(item.asset.id, item.asset.variant);
    if (kind === 'balcony') emitArchitecture(entry, landmarkPartSink(matrix, { localPanels: true }), at[0], { y: at[1] });
    else emitMoulding(entry, matrix, ...item.span, item.z);
  } else if (kind === 'extrude') {
    const shape = item.bracket ? balconyBracketShape(THREE, ...item.bracket) : new THREE.Shape();
    if (item.path) for (const [command, ...args] of item.path) shape[command](...args);
    extrude(material, shape, item.depth, {
      M: matrix, p: at, c: tint, noao: noAo, ry: item.yaw, s: item.scale,
      uv: item.uv, uvk: item.uvScale, uvo: item.uvOffset, cs: item.curveSegments,
    });
  } else if (kind === 'fluted-shaft' || kind === 'diamond-boss') {
    const geometry = kind === 'fluted-shaft' ? flutedShaft(item)
      : new THREE.ConeGeometry(item.radius, item.depth, 4, 1, true).rotateY(Math.PI / 4);
    part(material, geometry, {
      M: matrix, p: at, c: tint, noao: noAo, rx: item.pitch, s: item.scale,
      uv: item.uv, uvk: item.uvScale, uvo: item.uvOffset,
    });
    geometry.dispose();
  } else emitParts([item], matrix);
}

export function buildFacadePalace(definition, { terrain, footprints, onlyGroup, emitParts }) {
  const { palace, footprint, placement } = definition;
  const { ground, height, material, roof, frames, groups } = palace;
  if (onlyGroup !== undefined && !Object.hasOwn(frames, onlyGroup)) throw new RangeError('Unknown landmark group ' + onlyGroup);
  const { p: outline, holes } = footprints[footprint];
  const points = pairsOf(outline);
  const y = palaceBase(ground, terrain);
  const bottom = (ground.foundation.reference === 'base' ? y : Math.min(...points.map(point => terrain(...point)))) + ground.foundation.offset;
  const roofY = y + height;
  initShared();
  defMat(material.key, ...material.texture, material.size, palacePainters[material.painter]);
  begin(y);
  if (onlyGroup === undefined) {
    prism('flat', roof.plan ? pairsOf(roof.plan) : points, roofY + roof.under, roofY + roof.over,
      { holes: holes?.map(pairsOf), c: roof.tint, noao: true });
  }
  const matrices = Object.fromEntries(Object.entries(frames).map(([name, spec]) => [name, palaceFrame(spec, y)]));
  for (const group of groups) {
    if (onlyGroup !== undefined && group.frame !== onlyGroup) continue;
    const matrix = matrices[group.frame];
    for (const item of group.parts) emitFacadePart(item, matrix, bottom - y, emitParts);
  }
  const result = end(placement.renderName);
  if (onlyGroup === undefined) result.userData.solids = [[outline, holes ?? null, roofY]];
  return result;
}

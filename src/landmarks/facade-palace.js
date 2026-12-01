import * as THREE from 'three';
import { balconyBracketShape, emitArchitecture } from '../architecture/generators.js';
import { emitMoulding, landmarkPart, landmarkPartSink } from '../architecture/landmark-parts.js';
import { FP } from '../landmark-footprints.js';
import { PI, begin, bx, defMat, end, extrude, frame, gridMesh, initShared, mul, pairsOf, panel, part, prism, rail, tr } from '../lmc-kit.js';
import { palacePainters } from './palace-facade-painters.js';
import { streetPalacePainters } from './street-palace-painters.js';

function palaceBase({ sample, samples, offset }, terrain, outline) {
  if (sample) return terrain(...sample) + offset;
  return Math.min(...(samples ?? outline).map(point => terrain(...point))) + offset;
}

function palaceFrame({ origin, normal }, y) {
  return frame(origin[0], y, origin[1], ...normal);
}

export function facadePalaceFrames({ palace, footprint }, terrain, footprints = FP) {
  const y = palaceBase(palace.ground, terrain, pairsOf(footprints[footprint].p));
  const frames = Object.entries(palace.frames).map(([name, placement]) => ({ name, matrix: palaceFrame(placement, y).toArray() }));
  if (palace.groups.some(group => group.frame === 'world')) frames.push({ name: 'world', matrix: new THREE.Matrix4().toArray() });
  return frames;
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

function emitSurveyWall({ material, edge, bottom, top, tint, uv }, y, bottomY) {
  const [ax, az, bx, bz] = edge;
  const low = bottom === 'ground-foundation' ? bottomY : y + (bottom === 'foundation' ? bottomY - y : bottom);
  const high = y + top;
  const vertices = [[[ax, low, az], [bx, low, bz]], [[ax, high, az], [bx, high, bz]]];
  const uvAt = uv.length === 2 ? (_i, j, point) => [uv[j], point[1] / 4]
    : (i, j) => [uv[j * 2], uv[1 + i * 2]];
  gridMesh(material, vertices, uvAt, { c: tint, noao: true });
}

function emitIronBalcony(item, matrix) {
  const { span: [left, right], y, depth, sideLength, spacing = 1.2, drop = 0.5,
    railHeight = 1.0, tint = '#cfc4ac', corbelTint = tint } = item;
  const x = u => u - sideLength / 2;
  bx('flat', matrix, x(left), x(right), y - 0.18, y, -0.02, depth, { c: tint, noao: true });
  const count = Math.max(2, Math.round((right - left) / spacing));
  const shape = new THREE.Shape();
  shape.moveTo(0, 0); shape.lineTo(depth * 0.85, 0); shape.lineTo(0, -drop); shape.closePath();
  for (let i = 0; i <= count; i++) {
    const u = left + 0.12 + (right - left - 0.24) * i / count;
    extrude('flat', shape, 0.16, {
      M: matrix, p: [x(u) + 0.08, y - 0.18, -0.02], ry: -PI / 2, c: corbelTint, noao: true,
    });
  }
  rail(mul(matrix, tr(x((left + right) / 2), y, depth - 0.04)), right - left - 0.04, railHeight);
  for (const u of [left + 0.03, right - 0.03]) {
    rail(mul(mul(matrix, tr(x(u), y, depth / 2)), new THREE.Matrix4().makeRotationY(PI / 2)), depth - 0.06, railHeight);
  }
}

function emitFacadePart(item, matrix, y, bottomY, footprints, emitParts) {
  const { kind, material, at, tint, noAo } = item;
  if (kind === 'foundation') {
    const [left, right] = item.span;
    const foundation = bottomY - y;
    panel('flat', right - left, item.top - foundation, { M: matrix, p: [(left + right) / 2, foundation, item.z], c: tint });
  } else if (kind === 'survey-wall') {
    emitSurveyWall(item, y, bottomY);
  } else if (kind === 'iron-balcony') {
    emitIronBalcony(item, matrix);
  } else if (kind === 'roof-cap') {
    const roofY = y + item.top + (item.offset ?? 0);
    prism('flat', pairsOf(footprints[item.outline].p), roofY - 0.12, roofY, { c: tint, noao: true });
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
  } else emitParts([item], matrix, y);
}

export function buildFacadePalace(definition, { terrain, footprints, onlyGroup, emitParts }) {
  const { palace, footprint, placement } = definition;
  const { ground, height, material, roof, frames, groups } = palace;
  if (onlyGroup !== undefined && !groups.some(group => group.frame === onlyGroup)) throw new RangeError('Unknown landmark group ' + onlyGroup);
  const { p: outline, holes } = footprints[footprint];
  const points = pairsOf(outline);
  const y = palaceBase(ground, terrain, points);
  const outlinePoints = palace.solids?.flatMap(solid => pairsOf(footprints[solid.outline].p)) ?? points;
  const bottom = (ground.foundation.reference === 'base' ? y : Math.min(...outlinePoints.map(point => terrain(...point)))) + ground.foundation.offset;
  initShared();
  const scale = material.drawingScale;
  const paint = scale ? g => {
    g.save(); g.scale(scale, scale);
    streetPalacePainters[material.painter](g, material.texture[0] / scale, material.texture[1] / scale);
    g.restore();
  } : palacePainters[material.painter];
  defMat(material.key, ...material.texture, material.size, paint);
  begin(y);
  if (roof && onlyGroup === undefined) {
    const roofY = y + height;
    prism('flat', roof.plan ? pairsOf(roof.plan) : points, roofY + roof.under, roofY + roof.over,
      { holes: holes?.map(pairsOf), c: roof.tint, noao: true });
  }
  const matrices = Object.fromEntries(Object.entries(frames).map(([name, spec]) => [name, palaceFrame(spec, y)]));
  for (const group of groups) {
    if (onlyGroup !== undefined && group.frame !== onlyGroup) continue;
    const matrix = matrices[group.frame];
    for (const item of group.parts) emitFacadePart(item, matrix, y, bottom, footprints, emitParts);
  }
  const result = end(placement.renderName);
  if (onlyGroup === undefined) result.userData.solids = palace.solids?.map(({ outline: id, height }) => {
    const { p, holes } = footprints[id];
    return [p, holes ?? null, y + height];
  }) ?? [[outline, holes ?? null, y + height]];
  return result;
}

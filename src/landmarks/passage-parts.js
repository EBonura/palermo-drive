import * as THREE from 'three';
import { architecturalCollisionFootprint } from '../architecture/footprints.js';
import { architectureArchGeometry, emitArchitecture } from '../architecture/generators.js';
import { emitColumnRow, emitMoulding, landmarkColumnRow, landmarkMaterial, landmarkPart, landmarkPartSink } from '../architecture/landmark-parts.js';
import { gridMesh, part, PI } from '../lmc-kit.js';

const resolve = ({ id, variant }) => landmarkPart(id, variant);
const rounded = value => Math.round(value * 10) / 10;
export const pointOnPassage = ({ origin: [x, z], normal: [nx, nz] }, localX, localZ) =>
  [x + localX * nz + localZ * nx, z - localX * nx + localZ * nz];

export function passageNavigation(passage) {
  const { length, normal: [nx, nz], arch } = passage;
  const { radius, spring } = resolve(arch).profile;
  const [x, z] = pointOnPassage(passage, 0, -length / 2).map(rounded);
  return { x, z, thIn: Math.atan2(-nx, -nz), thOut: Math.atan2(nx, nz), len: length, width: radius * 2, crown: radius + spring };
}

export function passageWalls(passage) {
  const { length, halfBlock, rows, reverseFirst } = passage;
  const { radius } = resolve(passage.arch).profile;
  const toSegments = (a, b) => [...pointOnPassage(passage, ...a), ...pointOnPassage(passage, ...b)].map(rounded);
  const walls = [
    [[radius, 0], [radius, -length]], [[-radius, 0], [-radius, -length]],
    [[radius, 0], [halfBlock, 0]], [[-radius, 0], [-halfBlock, 0]],
    [[radius, -length], [halfBlock, -length]], [[-radius, -length], [-halfBlock, -length]],
  ].map(([a, b]) => toSegments(a, b));
  for (const [index, row] of rows.entries()) {
    const { components } = landmarkColumnRow(resolve(passage.columns), row);
    for (const column of index === 0 && reverseFirst ? components.slice().reverse() : components) {
      const corners = architecturalCollisionFootprint(landmarkPart(column.asset), column.transform.translation[0]);
      if (corners) for (const [i, corner] of corners.entries()) walls.push(toSegments(corner, corners[(i + 1) % corners.length]));
    }
  }
  return walls;
}

export function emitArchitecturalPart(recipe, matrix) {
  const definition = resolve(recipe.asset);
  const { generator } = definition;
  if (generator === 'composition') emitColumnRow(landmarkColumnRow(definition, recipe.row), landmarkPartSink(matrix));
  else if (generator === 'moulding') emitMoulding(definition, matrix, ...recipe.span);
  else if (generator === 'balcony') emitArchitecture(definition, landmarkPartSink(matrix), 0,
    { left: recipe.span[0], right: recipe.span[1], y: recipe.y, depth: recipe.depth, railHeight: recipe.railHeight, corbels: recipe.corbels });
  else emitArchitecture(definition, {
    arch(material, profile, x) {
      part(landmarkMaterial(material), architectureArchGeometry(THREE, profile, x),
        { M: matrix, uv: 'keep', uvk: recipe.uvScale, uvo: recipe.uvOffset, noao: true });
    },
  });
}

function interiorVault(radius, length, segments) {
  const position = [], normal = [], uv = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const edgeA = new THREE.Vector3(), edgeB = new THREE.Vector3();
  for (let i = 0; i < segments; i++) {
    const a0 = PI * i / segments, a1 = PI * (i + 1) / segments;
    const p = (angle, z) => [radius * Math.cos(angle), radius * Math.sin(angle), z];
    const quad = [[p(a0, 0), 0, i / segments], [p(a1, 0), 0, (i + 1) / segments],
      [p(a1, -length), 1, (i + 1) / segments], [p(a0, -length), 1, i / segments]];
    for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) {
      const triangle = [quad[i], quad[j], quad[k]];
      a.set(...triangle[0][0]); b.set(...triangle[1][0]); c.set(...triangle[2][0]);
      edgeA.subVectors(b, a); edgeB.subVectors(c, a); edgeA.cross(edgeB);
      const middle = (a0 + a1) / 2;
      if (edgeA.x * -Math.cos(middle) + edgeA.y * -Math.sin(middle) < 0) triangle.reverse();
      for (const [point, u, v] of triangle) {
        position.push(...point);
        const angle = Math.atan2(point[1], point[0]);
        normal.push(-Math.cos(angle), -Math.sin(angle), 0);
        uv.push(u, v);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geometry;
}

function archPanel(radius, spring, segments) {
  const shape = new THREE.Shape().moveTo(-radius, 0).lineTo(radius, 0).lineTo(radius, spring);
  shape.absarc(0, spring, radius, 0, PI, false);
  shape.lineTo(-radius, 0);
  return new THREE.ShapeGeometry(shape, segments);
}

export function emitPassagePart(recipe, options, terrain) {
  if (recipe.kind === 'ground-grid') {
    const { columns, length, segments, lift, uvMeters, uvBasis: [a, b] } = recipe;
    const rows = Array.from({ length: segments + 1 }, (_, step) => columns.map(x => {
      const [wx, wz] = pointOnPassage(recipe, x, -length * step / segments);
      return [wx, terrain(wx, wz) + lift, wz];
    }));
    gridMesh(recipe.material, rows, (i, j, [x, , z]) => [(x * a + z * b) / uvMeters, (z * a - x * b) / uvMeters],
      { c: options.c, noao: options.noao, flip: false });
  } else {
    const { radius, segments } = recipe;
    const geometry = recipe.kind === 'interior-vault' ? interiorVault(radius, recipe.length, segments)
      : archPanel(radius, recipe.spring, segments);
    part(recipe.material, geometry, { ...options, uv: recipe.uvScale ? 'keep' : 'world' });
    geometry.dispose();
  }
}

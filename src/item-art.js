// Fresh, non-indexed, vertex-colored geometry for food hunts and rave pickups.
// Each mission keeps ownership of its own instanced mesh and disposes that geometry on exit.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { entries } from './engine/assets/compiled.js';
import { paintGeometry } from './geometry/mesh-builder.js';

const shapes = { box: THREE.BoxGeometry, cone: THREE.ConeGeometry, cylinder: THREE.CylinderGeometry,
  icosahedron: THREE.IcosahedronGeometry, sphere: THREE.SphereGeometry, torus: THREE.TorusGeometry };
// Apply every transform in order because BufferGeometry rounds each write to Float32.
const methods = { move: 'translate', scale: 'scale', x: 'rotateX', y: 'rotateY', z: 'rotateZ' };
const LIGHT = new THREE.Vector3(0.45, 0.8, 0.4).normalize();
const plate = r => [
  { shape: 'cylinder', size: [r, r * 0.92, 0.05, 9, 1], transform: [['move', 0, 0.025, 0]], color: '#efe6d2' },
  { shape: 'torus', size: [r, 0.03, 3, 9], transform: [['x', Math.PI / 2], ['move', 0, 0.05, 0]], color: '#d8cdb4' },
];

function makePart({ shape, size, transform = [], color }, offset, palette) {
  const geometry = new shapes[shape](...size);
  for (const [operation, ...args] of transform) geometry[methods[operation]](...args);
  if (offset) geometry.translate(...offset);
  return paintGeometry(THREE, geometry, palette?.[color] ?? color);
}

function scatteredPositions({ count, radius, height, cone }, random) {
  const positions = [];
  for (let i = 0; i < count; i++) {
    if (cone) {
      const [base, rise, start, span, inset] = cone;
      const t = start + random() * span, angle = random() * 6.283, r = radius * (1 - t / rise) * inset;
      positions.push([Math.cos(angle) * r, base + t, Math.sin(angle) * r]);
      continue;
    }
    const angle = random() * 6.283, r = Math.sqrt(random()) * radius;
    let y = height;
    if (Array.isArray(height)) {
      const [center, halfHeight, outer] = height;
      y = center + halfHeight * (r < 0.707 * outer ? 1 - 0.586 * r / outer : 0.707 * (1 - (r - 0.707 * outer) / (0.293 * outer))) + 0.004;
    }
    positions.push([Math.cos(angle) * r, y, Math.sin(angle) * r]);
  }
  return positions;
}

function repeatedParts({ repeat, parts }, palette) {
  const { columns, rows, startX, startZ, stepX, stepZ } = repeat;
  const geometry = [];
  for (let column = 0; column < columns; column++) {
    for (let row = 0; row < rows; row++) {
      const x = startX + column * stepX, z = startZ + row * stepZ;
      for (const part of parts) geometry.push(makePart(part, [x, part.height, z], palette));
    }
  }
  return geometry;
}

export function buildCollectible({ parts, lift, scale, seed, palette, lit = true }) {
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const geometry = mergeGeometries(parts.flatMap(recipe => {
    if (recipe.plate) return plate(recipe.plate).map(part => makePart(part));
    if (recipe.scatter) return scatteredPositions(recipe.scatter, random).map(position => makePart(recipe.part, position));
    if (recipe.repeat) return repeatedParts(recipe, palette);
    if (recipe.origins) return recipe.origins.flatMap(origin => recipe.parts.map(part => {
      // Combine translations before writing coordinates to Float32.
      const move = part.transform.at(-1);
      const placement = ['move', ...origin.map((value, axis) => value + move[axis + 1])];
      return makePart({ ...part, transform: [...part.transform.slice(0, -1), placement] }, undefined, palette);
    }));
    return [makePart(recipe, undefined, palette)];
  }));
  if (lit) {
    const { normal, color } = geometry.attributes;
    for (let i = 0; i < color.count; i++) {
      const d = normal.getX(i) * LIGHT.x + normal.getY(i) * LIGHT.y + normal.getZ(i) * LIGHT.z;
      const brightness = 0.62 + 0.46 * (d * 0.5 + 0.5);
      color.setXYZ(i, Math.min(1, color.getX(i) * brightness), Math.min(1, color.getY(i) * brightness), Math.min(1, color.getZ(i) * brightness));
    }
  }
  return lift === undefined ? geometry : geometry.translate(0, lift, 0).scale(scale, scale, scale);
}

const prefix = 'collectible-';
const deliveryId = prefix + 'delivery';
const delivery = entries.find(({ definition }) => definition.id === deliveryId);
export const deliveryParcel = palette => buildCollectible({ ...delivery.definition, palette }).deleteAttribute('normal');

const collectibles = Object.fromEntries(entries.filter(({ definition }) => definition.category === 'collectible' && definition.id !== deliveryId)
  .map(({ definition }) => [definition.id.slice(prefix.length), () => buildCollectible(definition)]));
export const { leaf: leafArt, ...FOOD_ART } = collectibles;

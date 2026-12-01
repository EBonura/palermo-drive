import * as THREE from 'three';
import { entries } from '../../src/engine/assets/compiled.js';
import { MB, col, wheel, hatch, bus, apePick, SEDAN } from './models.js';
import { SPECIAL_TRAFFIC_MODELS_ID } from './car-body-schema.js';

const { definition: { lightbar, decal, models } } = entries.find(({ definition }) => definition.id === SPECIAL_TRAFFIC_MODELS_ID);
const baseModel = {
  sedan: () => hatch(SEDAN),
  pickup: () => apePick(''),
  'stand-up-scooter': () => new MB(),
  'city-bus': bus,
};
const heightAt = (height, roofRelative) => roofRelative ? SEDAN.height + height : height;
export const LIGHTBARS = Object.fromEntries(models.filter(model => model.lightbar).map(({ name, lightbar: { z, glow, roofRelative } }) =>
  [name, { y: heightAt(glow.y, roofRelative), z, x: glow.x }]));

function addLightbar(builder, { height, z, halfWidth, roofRelative }) {
  const { base, left, right, edge, baseDepth, coverDepth, baseHeight, coverTop, middle } = lightbar;
  const y = heightAt(height, roofRelative);
  builder.box(-halfWidth - edge, halfWidth + edge, y, y + baseHeight, z - baseDepth, z + baseDepth, col(base));
  builder.box(-halfWidth, -middle, y + baseHeight, y + coverTop, z - coverDepth, z + coverDepth, col(left));
  builder.box(middle, halfWidth, y + baseHeight, y + coverTop, z - coverDepth, z + coverDepth, col(right));
}

function buildModel({ base, parts, lightbar }) {
  const builder = baseModel[base]();
  for (const piece of parts) {
    const { kind, tint, color } = piece;
    if (kind === 'wheel') {
      wheel(builder, ...piece.at, piece.radius, piece.width, piece.segments);
    } else if (kind === 'wedge') {
      builder.wedge(...piece.bounds, col(color), tint, piece.inset);
    } else {
      const [x0, x1, y0, y1, z0, z1] = piece.bounds;
      builder.box(x0, x1, heightAt(y0, piece.roofRelative), heightAt(y1, piece.roofRelative), z0, z1, col(color), tint);
    }
  }
  if (lightbar) addLightbar(builder, lightbar);
  return builder.geometry();
}

export function buildPoliceModels() {
  return Object.fromEntries(models.map(model => [model.name, buildModel(model)]));
}

// The police pickup's two side decals share the traffic model's instance transforms.
function decalGeometry() {
  const p = [], uv = [];
  const quad = (a, b, c, d) => { p.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); };
  const { side: x, heights: [y0, y1], length: [z0, z1] } = decal;
  quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]);
  quad([-x, y0, z1], [-x, y0, z0], [-x, y1, z0], [-x, y1, z1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

export function makePoliceDecal(model, cap) {
  const { textureSize: [w, h], colors, border, label, labelY, font, roughness } = decal;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = colors.background; g.fillRect(0, 0, w, h);
  g.fillStyle = colors.border; g.fillRect(0, 0, w, border); g.fillRect(0, h - border, w, border);
  g.fillStyle = colors.text; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, w / 2, labelY);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.InstancedMesh(decalGeometry(), new THREE.MeshStandardMaterial({ map: tex, roughness, side: THREE.DoubleSide }), cap);
  m.instanceMatrix = model.instanceMatrix; m.count = 0; m.frustumCulled = false;
  return m;
}

import * as THREE from 'three';
import { hashString } from '../core/rng.js';
import PLATE_CATALOG from '../../assets/vehicles/license-plates.json' with { type: 'json' };

export const PLATE_TEXT_PROFILE = Object.freeze({ ...PLATE_CATALOG.render });
export const PLAYER_PLATE_TEXTS = Object.freeze([...PLATE_CATALOG.playerWords]);
export const LICENSE_PLATE_WORDS = Object.freeze([...PLATE_CATALOG.words]);
const WORDS = LICENSE_PLATE_WORDS;
const MAX_CACHE = 64;
const textureCache = new Map();
export const LICENSE_PLATE_GEOMETRY = new THREE.PlaneGeometry(0.46, 0.12);
const trafficGeometryCache = new Map();

const plateIndex = seed => hashString(String(seed ?? 'default-vehicle')) % WORDS.length;

export function generatePlateText(seed) {
  return WORDS[plateIndex(seed)];
}

// Draws `text` centred in a w x h box, as large as fits. A long phrase with spaces is split in two balanced lines
// when that gives a clearly larger, more readable size than a single squeezed line.
function drawPlateText(ctx, text, x, y, w, h, maxSize, minSize) {
  const { fontWeight, fontFamily, letterSpacing } = PLATE_TEXT_PROFILE;
  if ('letterSpacing' in ctx) ctx.letterSpacing = letterSpacing;
  const fitSize = (line, limit) => {
    // With relative letter spacing the advance scales with the font size.
    ctx.font = `${fontWeight} ${limit}px ${fontFamily}`;
    const width = ctx.measureText(line).width;
    return width > w ? Math.max(minSize, Math.floor(limit * w / width)) : limit;
  };
  let lines = [text], size = fitSize(text, maxSize);
  if (size < h * 0.45 && text.includes(' ')) {
    let cut = -1;
    for (let i = 0; i < text.length; i++) if (text[i] === ' ' && (cut < 0 || Math.abs(i - text.length / 2) < Math.abs(cut - text.length / 2))) cut = i;
    const two = [text.slice(0, cut), text.slice(cut + 1)];
    const twoSize = Math.min(fitSize(two[0], h * 0.4), fitSize(two[1], h * 0.4));
    if (twoSize > size) { lines = two; size = twoSize; }
  }
  ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
  lines.forEach((line, i) => ctx.fillText(line, x, y + (i - (lines.length - 1) / 2) * size * 1.05, w));
}

function plateTexture(width, height, paint) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d'); if (!ctx) return null;
  paint(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

// One physical layout for the full-size plates and the half-size traffic atlas.
// The outer metal lip and the two registration bands never overlap the label.
function paintPlate(ctx, label) {
  const { width: w, height: h, border, background, borderWidth: rim, ink, minFontSize, maxFontSize } = PLATE_TEXT_PROFILE;
  ctx.save();
  ctx.fillStyle = border;
  ctx.fillRect(0, 0, w, h);
  const face = ctx.createLinearGradient(0, rim, 0, h - rim);
  face.addColorStop(0, '#b9bdb7');
  face.addColorStop(0.07, background);
  face.addColorStop(0.91, '#e6e7df');
  face.addColorStop(1, '#b6b8ae');
  ctx.fillStyle = face;
  ctx.fillRect(rim, rim, w - rim * 2, h - rim * 2);

  const band = 48;
  ctx.fillStyle = '#123783';
  ctx.fillRect(rim, rim, band - rim, h - rim * 2);
  ctx.fillRect(w - band, rim, band - rim, h - rim * 2);
  ctx.fillStyle = '#ffcf38';
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    ctx.fillRect(25 + 14 * Math.cos(a), 37 + 14 * Math.sin(a), 4, 4);
  }
  ctx.beginPath();
  ctx.arc(w - 27, 39, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px Arial, sans-serif';
  ctx.fillText('I', 27, 88);
  ctx.font = '900 23px Arial, sans-serif';
  ctx.fillText('PA', w - 27, 88, 36);

  for (const x of [band + 14, w - band - 14]) {
    for (const y of [16, h - 16]) {
      ctx.fillStyle = '#717577';
      ctx.fillRect(x - 4, y - 4, 8, 8);
      ctx.fillStyle = '#c6c9c6';
      ctx.fillRect(x - 3, y - 3, 6, 4);
    }
  }
  ctx.fillStyle = ink;
  drawPlateText(ctx, label, w / 2, h * 0.53, w - 2 * (band + 10), h - rim * 2, maxFontSize, minFontSize);
  ctx.restore();
}

function createTexture(text) {
  const { width, height } = PLATE_TEXT_PROFILE;
  return plateTexture(width, height, ctx => paintPlate(ctx, text));
}

/** Owns the player's plate material and its current texture. */
export function createPlayerPlate(text) {
  let label = String(text || '800A'), texture = createTexture(label);
  if (!texture) return null;
  const material = new THREE.MeshBasicMaterial({ map: texture, fog: false });
  return {
    material,
    setText(text) {
      const next = String(text || '800A');
      if (!texture || next === label) return;
      paintPlate(texture.image.getContext('2d'), next);
      texture.needsUpdate = true;
      label = next;
    },
    dispose() {
      if (!texture) return;
      material.dispose(); texture.dispose(); texture = null;
    },
  };
}

function evictUnused() {
  if (textureCache.size <= MAX_CACHE) return;
  for (const [key, entry] of textureCache) {
    if (textureCache.size <= MAX_CACHE) break;
    if (entry.refs) continue;
    textureCache.delete(key); entry.material.dispose(); entry.texture.dispose();
  }
}

function acquireMaterial(text) {
  let entry = textureCache.get(text);
  if (!entry) {
    const texture = createTexture(text);
    if (!texture) return null;
    entry = { texture, material: new THREE.MeshBasicMaterial({ map: texture, fog: false, side: THREE.DoubleSide }), refs: 0 };
  } else textureCache.delete(text);
  entry.refs++;
  textureCache.set(text, entry);
  evictUnused();
  return entry;
}

function releaseMaterial(text, entry) {
  if (!entry) return;
  entry.refs = Math.max(0, entry.refs - 1);
  evictUnused();
}

export function attachLicensePlatePair(parent, text, { front, rear, width = 0.46, height = 0.12 } = {}) {
  if (!parent?.add || !front || !rear) return null;
  const group = new THREE.Group(), scale = [width / 0.46, height / 0.12, 1];
  group.name = 'license-plates'; group.userData.licensePlatePair = true;
  const frontMesh = new THREE.Mesh(LICENSE_PLATE_GEOMETRY, null), rearMesh = new THREE.Mesh(LICENSE_PLATE_GEOMETRY, null);
  frontMesh.userData.licensePlate = rearMesh.userData.licensePlate = true;
  frontMesh.position.set(front.x || 0, front.y, front.z); frontMesh.scale.set(...scale);
  rearMesh.position.set(rear.x || 0, rear.y, rear.z); rearMesh.rotation.y = Math.PI; rearMesh.scale.set(...scale);
  group.add(frontMesh, rearMesh);
  let plateText = String(text || generatePlateText('default-vehicle')), entry = null;
  const setText = nextText => {
    nextText = String(nextText || generatePlateText('default-vehicle'));
    if (nextText === plateText && entry) return true;
    const next = acquireMaterial(nextText); if (!next) return false;
    frontMesh.material = rearMesh.material = next.material;
    releaseMaterial(plateText, entry); plateText = nextText; entry = next;
    return true;
  };
  Object.defineProperty(group.userData, 'plateText', { get: () => plateText });
  group.userData.setText = setText;
  group.userData.dispose = () => {
    group.parent?.remove(group);
    releaseMaterial(plateText, entry); entry = null;
  };
  if (!setText(plateText)) return null;
  parent.add(group);
  return group;
}

export function getPlateTextureCacheSize() {
  return textureCache.size;
}

export function getLicensePlateIndex(text) {
  const index = WORDS.indexOf(text);
  return index < 0 ? plateIndex(text) : index;
}

export function createTrafficLicensePlateGeometry(width, height) {
  const key = `${width}:${height}`;
  let result = trafficGeometryCache.get(key);
  if (result) return result;
  const front = new THREE.PlaneGeometry(width, height).translate(0, 0.5, 0.5);
  const rear = new THREE.PlaneGeometry(width, height).rotateY(Math.PI).translate(0, 0.5, -0.5);
  const frontFlat = front.toNonIndexed(), rearFlat = rear.toNonIndexed();
  result = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const a = frontFlat.getAttribute(name), b = rearFlat.getAttribute(name), size = a.itemSize;
    const values = new Float32Array((a.count + b.count) * size);
    values.set(a.array); values.set(b.array, a.array.length);
    result.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  }
  front.dispose(); rear.dispose(); frontFlat.dispose(); rearFlat.dispose();
  result.computeBoundingSphere();
  trafficGeometryCache.set(key, result);
  return result;
}

export function createTrafficLicensePlateMaterial() {
  const tileW = 256, tileH = 64, rows = WORDS.length;
  const texture = plateTexture(tileW, tileH * rows, ctx => {
    ctx.scale(tileW / PLATE_TEXT_PROFILE.width, tileH / PLATE_TEXT_PROFILE.height);
    for (const text of WORDS) {
      paintPlate(ctx, text);
      ctx.translate(0, PLATE_TEXT_PROFILE.height);
    }
  });
  if (!texture) return null;
  const material = new THREE.MeshBasicMaterial({ map: texture, fog: false, toneMapped: false, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float plateIndex;\nvarying float vPlateIndex;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvPlateIndex = plateIndex;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPlateIndex;\nuniform float plateRows;')
      .replace('#include <map_fragment>', `#ifdef USE_MAP\nvec2 plateUv = vMapUv;\nplateUv.y = 1.0 - (vPlateIndex + 1.0 - vMapUv.y) / ${rows.toFixed(1)};\nvec4 sampledDiffuseColor = texture2D(map, plateUv);\ndiffuseColor *= sampledDiffuseColor;\n#endif`);
    shader.uniforms.plateRows = { value: rows };
  };
  material.customProgramCacheKey = () => `fictional-plate-atlas-${rows}`;
  material.userData.disposePlateAtlas = () => { material.dispose(); texture.dispose(); };
  return material;
}

import * as THREE from 'three';
import PLATE_CATALOG from '../../assets/vehicles/license-plates.json' with { type: 'json' };

export const PLATE_TEXT_PROFILE = Object.freeze({ ...PLATE_CATALOG.render });
export const LICENSE_PLATE_WORDS = Object.freeze([...PLATE_CATALOG.words]);
const WORDS = LICENSE_PLATE_WORDS;
const MAX_CACHE = 64;
const textureCache = new Map();
const geometry = new THREE.PlaneGeometry(0.46, 0.12);
const trafficGeometryCache = new Map();

function hashSeed(seed) {
  const text = seed === null || seed === undefined ? 'default-vehicle' : String(seed);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function generatePlateText(seed) {
  return WORDS[hashSeed(seed) % WORDS.length];
}

// Draws `text` centred in a w x h box, as large as fits. A long phrase with spaces is split in two balanced lines
// when that gives a clearly larger, more readable size than a single squeezed line.
function drawPlateText(ctx, text, x, y, w, h, maxSize, minSize) {
  const { fontWeight, fontFamily, letterSpacing } = PLATE_TEXT_PROFILE;
  const fitSize = (line, limit) => {
    for (let s = limit; s > minSize; s--) {
      ctx.font = `${fontWeight} ${s}px ${fontFamily}`;
      const measured = ctx.measureText?.(line)?.width;
      if (!(Number.isFinite(measured) ? measured > w : line.length * s * 0.62 > w)) return s;
    }
    return minSize;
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
  if ('letterSpacing' in ctx) ctx.letterSpacing = letterSpacing;
  lines.forEach((line, i) => ctx.fillText(line, x, y + (i - (lines.length - 1) / 2) * size * 1.05, w));
}

function createTexture(text) {
  if (typeof document === 'undefined') return null;
  const { width, height, background, ink, border, borderWidth, maxFontSize, minFontSize, horizontalPadding } = PLATE_TEXT_PROFILE;
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d'); if (!ctx) return null;
  ctx.fillStyle = background; ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = border; ctx.lineWidth = borderWidth; ctx.strokeRect(borderWidth / 2, borderWidth / 2, width - borderWidth, height - borderWidth);
  ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  drawPlateText(ctx, text, width * 0.5, height * 0.51, width - horizontalPadding * 2, height - borderWidth * 2, maxFontSize, minFontSize);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter; texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false; texture.needsUpdate = true;
  return texture;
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
  const frontMesh = new THREE.Mesh(geometry, null), rearMesh = new THREE.Mesh(geometry, null);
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
  return index < 0 ? hashSeed(text) % WORDS.length : index;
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
  if (typeof document === 'undefined') return null;
  const tileW = 256, tileH = 64, rows = WORDS.length;
  const canvas = document.createElement('canvas'); canvas.width = tileW; canvas.height = tileH * rows;
  const ctx = canvas.getContext('2d'); if (!ctx) return null;
  for (let row = 0; row < rows; row++) {
    const y = row * tileH, text = WORDS[row];
    ctx.fillStyle = PLATE_TEXT_PROFILE.background; ctx.fillRect(0, y, tileW, tileH);
    ctx.strokeStyle = PLATE_TEXT_PROFILE.border; ctx.lineWidth = 3; ctx.strokeRect(2, y + 2, tileW - 4, tileH - 4);
    ctx.fillStyle = PLATE_TEXT_PROFILE.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    drawPlateText(ctx, text, tileW / 2, y + tileH / 2, tileW - 24, tileH - 8, 46, 8);
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter; texture.magFilter = THREE.LinearFilter; texture.generateMipmaps = false;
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

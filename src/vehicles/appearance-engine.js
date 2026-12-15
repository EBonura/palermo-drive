import * as THREE from 'three';
import rawAppearanceData from '../../assets/vehicles/appearance-palettes.json' with { type: 'json' };
import { drawRoundedRect, drawFittedText } from '../render/texture-engine.js';
import { hashString, rng as seededRandom } from '../core/rng.js';
import { PLAYER_PLATE_TEXTS, generatePlateText } from './plate-generator.js';

function deepFreeze(value) {
  if (!value || typeof value !== 'object') return value;
  for (const key of Object.keys(value)) {
    deepFreeze(value[key]);
  }
  return Object.freeze(value);
}

export const APPEARANCE_DATA = deepFreeze({ ...rawAppearanceData, licensePlates: PLAYER_PLATE_TEXTS });

// Slot zero means no replacement; these values are shared by the traffic baker
// and the per-instance shader attribute. Only one replacement is generated.
export const TRAFFIC_PANEL_SLOTS = Object.freeze({
  frontLeftDoor: 1, frontRightDoor: 2, hood: 3, trunk: 4,
  frontBumper: 5, rearBumper: 6, leftMirror: 7, rightMirror: 8,
});

/** Write the first supported panel override as linear RGB and slot, or zero. */
export function writeTrafficPanelOverride(appearance, array, offset = 0) {
  array.fill(0, offset, offset + 4);
  for (const [component, value] of Object.entries(appearance?.componentColors || {})) {
    const slot = TRAFFIC_PANEL_SLOTS[component];
    const color = resolveColorHex(value);
    if (!slot || !color) continue;
    const c = new THREE.Color(color);
    array[offset] = c.r; array[offset + 1] = c.g; array[offset + 2] = c.b; array[offset + 3] = slot;
    return slot;
  }
  return 0;
}

const PROTECTED_FAMILY_SET = new Set(APPEARANCE_DATA.mismatchedPanels.protectedFamilies);
const ALL_COLOR_NAMES = Object.freeze(Object.keys(APPEARANCE_DATA.colors));
const MAX_DECAL_CACHE_ENTRIES = 64;

const decalTextureCache = new Map();

function resolveColorHex(value) {
  if (typeof value !== 'string' || !value.length) return null;
  if (Object.prototype.hasOwnProperty.call(APPEARANCE_DATA.colors, value)) {
    return APPEARANCE_DATA.colors[value];
  }
  return value;
}

function resolveColorName(hexOrName) {
  if (typeof hexOrName !== 'string') return null;
  if (Object.prototype.hasOwnProperty.call(APPEARANCE_DATA.colors, hexOrName)) {
    return hexOrName;
  }
  const lower = hexOrName.toLowerCase();
  for (const name of ALL_COLOR_NAMES) {
    if (APPEARANCE_DATA.colors[name].toLowerCase() === lower) return name;
  }
  return null;
}

function pickWeightedTier(tiers, rng) {
  const entries = Object.entries(tiers);
  let totalWeight = 0;
  for (const [, tier] of entries) {
    totalWeight += Number(tier.weight) || 0;
  }
  if (totalWeight <= 0) {
    return entries[0];
  }
  let roll = rng() * totalWeight;
  for (const entry of entries) {
    roll -= Number(entry[1].weight) || 0;
    if (roll < 0) return entry;
  }
  return entries[entries.length - 1];
}

function resolveDecalSpec(decalInput) {
  if (!decalInput) return null;
  if (typeof decalInput === 'string') {
    if (!Object.prototype.hasOwnProperty.call(APPEARANCE_DATA.decals, decalInput)) {
      return null;
    }
    return APPEARANCE_DATA.decals[decalInput];
  }
  if (typeof decalInput === 'object' && typeof decalInput.id === 'string' && decalInput.id.length > 0) {
    return decalInput;
  }
  return null;
}

export function generateVehicleAppearance({
  vehicleId = null,
  seed = undefined,
  family = 'civilian',
  palette = 'civilian',
  overrides = null,
} = {}) {
  const effectiveSeed = seed ?? vehicleId ?? 'default-vehicle';
  const rng = seededRandom(hashString(String(effectiveSeed)));
  const isProtected = PROTECTED_FAMILY_SET.has(family);

  const paletteKey = Object.prototype.hasOwnProperty.call(APPEARANCE_DATA.palettes, palette)
    ? palette
    : 'civilian';
  const paletteDef = APPEARANCE_DATA.palettes[paletteKey];

  let colorTier = 'protected';
  let mainColorName = null;
  let mainColor = null;

  if (isProtected) {
    mainColor = APPEARANCE_DATA.protectedFamilyColors?.[family] ?? APPEARANCE_DATA.colors.white;
    mainColorName = resolveColorName(mainColor);
  } else {
    const [tierName, tierDef] = pickWeightedTier(paletteDef.tiers, rng);
    colorTier = tierName;
    const tierColors = tierDef.colors;
    const colorIndex = Math.min(tierColors.length - 1, Math.floor(rng() * tierColors.length));
    mainColorName = tierColors[colorIndex];
    mainColor = APPEARANCE_DATA.colors[mainColorName];
  }

  const componentColors = {};
  let mismatchedPanel = null;

  const mismatchCfg = APPEARANCE_DATA.mismatchedPanels;
  if (!isProtected && mismatchCfg.maxComponents > 0 && rng() < mismatchCfg.probability) {
    const eligible = mismatchCfg.eligibleComponents;
    const compIndex = Math.min(eligible.length - 1, Math.floor(rng() * eligible.length));
    const component = eligible[compIndex];

    const distinctColors = ALL_COLOR_NAMES.filter(
      name => APPEARANCE_DATA.colors[name].toLowerCase() !== String(mainColor).toLowerCase(),
    );
    const panelColorIndex = Math.min(distinctColors.length - 1, Math.floor(rng() * distinctColors.length));
    const panelColorName = distinctColors[panelColorIndex];
    const panelColorHex = APPEARANCE_DATA.colors[panelColorName];

    componentColors[component] = panelColorHex;
    mismatchedPanel = {
      component,
      colorName: panelColorName,
      color: panelColorHex,
    };
  }

  let plateText = generatePlateText(effectiveSeed);

  let livery = null;
  const defaultDecals = APPEARANCE_DATA.vehicleDefaults?.[vehicleId]?.decals;
  let decals = Array.isArray(defaultDecals) ? defaultDecals.map(resolveDecalSpec).filter(Boolean) : [];

  if (overrides && typeof overrides === 'object') {
    if (typeof overrides.livery === 'string' && Object.prototype.hasOwnProperty.call(APPEARANCE_DATA.commercialLiveries, overrides.livery)) {
      livery = APPEARANCE_DATA.commercialLiveries[overrides.livery];
      if (!overrides.mainColor && livery.baseColor) {
        const liveryHex = resolveColorHex(livery.baseColor);
        if (liveryHex) {
          mainColor = liveryHex;
          mainColorName = resolveColorName(liveryHex);
        }
      }
      if (!overrides.decals && Array.isArray(livery.decals)) {
        decals = livery.decals.map(resolveDecalSpec).filter(Boolean);
      }
    }

    if (typeof overrides.mainColor === 'string' && overrides.mainColor.length > 0) {
      const overrideHex = resolveColorHex(overrides.mainColor);
      if (overrideHex) {
        mainColor = overrideHex;
        mainColorName = resolveColorName(overrideHex);
      }
    }

    if (overrides.componentColors && typeof overrides.componentColors === 'object') {
      for (const [component, colorVal] of Object.entries(overrides.componentColors)) {
        const hex = resolveColorHex(colorVal);
        if (hex) {
          componentColors[component] = hex;
        }
      }
    }

    if (Array.isArray(overrides.decals)) {
      decals = overrides.decals.map(resolveDecalSpec).filter(Boolean);
    }

    if (typeof overrides.plateText === 'string' && overrides.plateText.length > 0) {
      plateText = overrides.plateText;
    }
  }

  // A livery or explicit body paint can replace the sampled body color after
  // the rare panel was chosen. Keep a generated replacement visibly distinct.
  if (mismatchedPanel && String(mismatchedPanel.color).toLowerCase() === String(mainColor).toLowerCase()) {
    const component = mismatchedPanel.component;
    if (Object.prototype.hasOwnProperty.call(overrides?.componentColors || {}, component)) {
      mismatchedPanel = null; // Explicit customization takes precedence over the generated label.
    } else {
      const distinct = ALL_COLOR_NAMES.filter(name => APPEARANCE_DATA.colors[name].toLowerCase() !== String(mainColor).toLowerCase());
      const name = distinct[Math.floor(rng() * distinct.length)];
      componentColors[component] = APPEARANCE_DATA.colors[name];
      mismatchedPanel = { component, colorName: name, color: componentColors[component] };
    }
  }

  return {
    vehicleId,
    seed: effectiveSeed,
    family,
    palette: paletteKey,
    isProtected,
    mainColorName,
    mainColor,
    colorTier,
    mismatchedPanel,
    componentColors,
    decals,
    livery,
    plateText,
  };
}

function createDecalCanvas(width, height, createCanvas) {
  if (typeof createCanvas === 'function') {
    return createCanvas(width, height);
  }
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height);
  }
  return null;
}

// Signwriter layouts use the aspect of the actual door or bonnet. All ornament
// is painted once on the vinyl, including the cutouts between racing stripes.
function decalAspect(spec) {
  const aspect = spec.size?.[0] / spec.size?.[1];
  return Number.isFinite(aspect) && aspect > 0 ? aspect : 2;
}

function paintDecalCanvas(ctx, width, height, spec) {
  const bg = spec.background || '#1a1c20', ink = spec.foreground || '#fff', edge = spec.accent || ink;
  const w = 192 * decalAspect(spec), cx = w / 2;
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.scale(width / w, height / 192);
  const box = (x, y, dx, dy, color, r = 0) => {
    ctx.fillStyle = color;
    if (!r) ctx.fillRect(x, y, dx, dy);
    else { drawRoundedRect(ctx, x, y, dx, dy, r); ctx.fill(); }
  };
  const oval = (x, y, rx, ry, angle, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
    ctx.fill();
  };
  const lettering = (text, x, y, maxWidth, font, color = ink) =>
    drawFittedText(ctx, text, { x, y, maxWidth, font, color, align: 'center', baseline: 'middle' });

  if (spec.id === 'sport-stripes') {
    for (const x of [6, cx + 3]) {
      box(x, 2, cx - 9, 188, bg);
      box(x + 3, 2, cx - 15, 188, ink);
    }
    box(3, 75, w - 6, 42, edge, 4);
    box(3, 79, w - 6, 34, bg);
    lettering(spec.text, cx, 97, w - 12, 'italic 900 21px Arial');
  } else if (spec.category === 'racing' && w >= 540) {
    // The chevrons face opposite ways on the two doors. Keep the word upright.
    ctx.save();
    if (spec.targetComponent === 'frontRightDoor') {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.transform(1, 0, -0.28, 1, 27, 0);
    box(28, 9, w - 56, 174, edge);
    box(28, 19, w - 56, 154, bg);
    for (let i = 0; i < 4; i++) {
      box(28 + i * 39, 19, 39, 77, i % 2 ? bg : ink);
      box(28 + i * 39, 96, 39, 77, i % 2 ? ink : bg);
      box(w - 75 - i * 31, 19, 20, 154, i === 0 ? ink : edge);
    }
    ctx.restore();
    lettering(spec.text, cx, 104, w - 394, 'italic 900 134px Arial');
  } else if (w >= 320 && (spec.id === 'garage-custom' || spec.id === 'commercial-frutta' || spec.id === 'commercial-panificio' || spec.id === 'delivery-arancine')) {
    const [title, ...subtitle] = (spec.text || '').split(' ');
    box(6, 8, w - 12, 176, ink, 27);
    box(12, 14, w - 24, 164, bg, 21);
    box(19, 21, w - 38, 150, edge, 16);
    box(22, 24, w - 44, 144, bg, 13);
    const mid = cx + 50;
    lettering(title, mid, 80, w - 174, '900 64px Georgia, serif');
    box(137, 112, w - 177, 39, ink, 7);
    lettering(subtitle.join(' '), mid, 134, w - 190, 'italic 900 34px Arial', bg);
    // Painted medallion on a scalloped ground.
    ctx.translate(78, 96);
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      oval(0, -43, 16, 12, 0, edge);
    }
    oval(0, 0, 49, 49, 0, ink);
    oval(0, 0, 45, 45, 0, bg);
    if (spec.id === 'commercial-frutta') {
      oval(0, 8, 28, 28, 0, '#fc9d1c');
      oval(-9, -23, 16, 7, 0.6, '#b1cf45');
      oval(12, -23, 15, 6, -0.6, ink);
      oval(-13, 0, 5, 10, 0.5, ink);
    } else if (spec.id === 'commercial-panificio') {
      oval(0, 0, 39, 23, -0.6, ink);
      for (const x of [-15, 0, 15]) oval(x, -x * 0.65, 4, 14, -0.55, edge);
    } else if (spec.id === 'garage-custom') {
      oval(0, 0, 31, 31, 0, edge);
      oval(0, 0, 22, 22, 0, bg);
      for (let i = 0; i < 5; i++) {
        ctx.rotate(Math.PI * 2 / 5);
        box(-3, -23, 6, 24, ink);
      }
    } else {
      oval(0, 0, 34, 34, 0, '#a94017');
      oval(-3, -4, 30, 28, 0, edge);
      for (const [x, y] of [[-17, -9], [-5, -18], [7, -5], [-12, 7]]) oval(x, y, 4, 2, -0.6, ink);
    }
  } else {
    box(6, 8, w - 12, 176, edge, 26);
    box(12, 14, w - 24, 164, bg, 20);
    if (spec.category === 'heritage') {
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.translate(cx, 60);
        ctx.rotate(i * Math.PI * 2 / 3);
        oval(0, -18, 9, 18, 0.55, ink);
        oval(15, -28, 17, 6, 0, edge);
        ctx.restore();
      }
      oval(cx, 60, 14, 14, 0, edge);
      lettering(spec.text, cx, 132, w - 40, '900 65px Georgia, serif');
    } else {
      for (const y of [30, 142]) {
        box(30, y, w - 60, 20, ink);
        box(30, y + 7, w - 60, 6, edge);
      }
      lettering(spec.text, cx, 101, w - 66, spec.category === 'classic' ? 'italic 900 97px Georgia' : '900 72px Arial');
    }
  }
  ctx.restore();
}

function resolveDecalCacheKey(decalId) {
  if (typeof decalId === 'string' && decalId.length > 0) return decalId;
  if (decalId && typeof decalId === 'object' && typeof decalId.id === 'string' && decalId.id.length > 0) {
    return decalId.id;
  }
  return null;
}

function evictUnusedDecalEntries() {
  if (decalTextureCache.size < MAX_DECAL_CACHE_ENTRIES) return;
  for (const [key, entry] of decalTextureCache.entries()) {
    if (decalTextureCache.size < MAX_DECAL_CACHE_ENTRIES) break;
    if (entry.refCount === 0) {
      decalTextureCache.delete(key);
      entry.texture?.dispose?.();
    }
  }
}

export function renderDecalTexture(decalId, options = {}) {
  const spec = resolveDecalSpec(decalId);
  if (!spec) return null;

  const cacheKey = spec.id;
  if (!options.bypassCache && decalTextureCache.has(cacheKey)) {
    const entry = decalTextureCache.get(cacheKey);
    // Refresh LRU order
    decalTextureCache.delete(cacheKey);
    decalTextureCache.set(cacheKey, entry);
    return entry.texture;
  }

  // Give narrow stripes and very wide door bands their pixels on the long axis.
  const aspect = decalAspect(spec);
  const width = options.width ?? Math.max(1, Math.round(384 * Math.min(1, aspect)));
  const height = options.height ?? Math.max(1, Math.round(384 / Math.max(1, aspect)));
  const canvas = createDecalCanvas(width, height, options.createCanvas);

  let texture;
  if (canvas && typeof canvas.getContext === 'function') {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      paintDecalCanvas(ctx, width, height, spec);
    }
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
  } else {
    texture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
  }
  texture.name = 'decal-tex:' + spec.id;

  if (!options.bypassCache) {
    evictUnusedDecalEntries();
    decalTextureCache.set(cacheKey, { texture, refCount: 0 });
  }

  return texture;
}

export function acquireDecalTexture(decalId, options = {}) {
  const spec = resolveDecalSpec(decalId);
  if (!spec) return null;

  const texture = renderDecalTexture(spec, options);
  if (!texture) return null;

  if (!options.bypassCache) {
    const entry = decalTextureCache.get(spec.id);
    if (entry) {
      entry.refCount += 1;
    }
  }

  return texture;
}

export function releaseDecalTexture(decalId) {
  const cacheKey = resolveDecalCacheKey(decalId);
  if (!cacheKey) return 0;
  const entry = decalTextureCache.get(cacheKey);
  if (!entry) return 0;
  entry.refCount = Math.max(0, entry.refCount - 1);
  if (entry.refCount === 0 && entry.disposeWhenUnused) {
    decalTextureCache.delete(cacheKey);
    entry.texture?.dispose?.();
  }
  return entry.refCount;
}

export function getDecalRefCount(decalId) {
  const cacheKey = resolveDecalCacheKey(decalId);
  if (!cacheKey) return 0;
  return decalTextureCache.get(cacheKey)?.refCount ?? 0;
}

export function getDecalCacheSize() {
  return decalTextureCache.size;
}

export function disposeDecalCache() {
  for (const [key, entry] of decalTextureCache) {
    if (entry.refCount > 0) {
      // An active mesh still owns this texture. Defer disposal until its last release.
      entry.disposeWhenUnused = true;
    } else {
      decalTextureCache.delete(key);
      entry.texture?.dispose?.();
    }
  }
}

export function attachDecalToTarget(targetGroup, decalSpec, options = {}) {
  if (!targetGroup || typeof targetGroup.add !== 'function') return null;
  const spec = resolveDecalSpec(decalSpec);
  if (!spec) return null;

  const texture = acquireDecalTexture(spec, options);
  const [width, height] = Array.isArray(spec.size) && spec.size.length === 2
    ? spec.size
    : [0.5, 0.25];

  const geometry = new THREE.PlaneGeometry(width, height);
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    roughness: 0.45,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  const decalMesh = new THREE.Mesh(geometry, material);
  decalMesh.name = 'decal:' + spec.id;
  decalMesh.userData.decalId = spec.id;
  decalMesh.userData.targetComponent = spec.targetComponent;

  let disposed = false;
  decalMesh.userData.dispose = () => {
    if (disposed) return;
    disposed = true;
    geometry.dispose();
    material.dispose();
    if (options.bypassCache) {
      texture?.dispose?.();
    } else {
      releaseDecalTexture(spec.id);
    }
    if (decalMesh.parent) {
      decalMesh.parent.remove(decalMesh);
    }
  };

  const anchor = spec.anchor;
  const pos = options.position
    ?? (Array.isArray(anchor) ? anchor : anchor?.position)
    ?? [0, 0, 0];
  const rot = options.rotation
    ?? (!Array.isArray(anchor) ? anchor?.rotation : null)
    ?? [0, 0, 0];

  decalMesh.position.set(pos[0] || 0, pos[1] || 0, pos[2] || 0);
  decalMesh.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);

  targetGroup.add(decalMesh);
  return decalMesh;
}

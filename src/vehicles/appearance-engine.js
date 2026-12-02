import * as THREE from 'three';
import rawAppearanceData from '../../assets/vehicles/appearance-palettes.json' with { type: 'json' };
import { drawRoundedRect, drawFittedText } from '../texture-engine.js';

function deepFreeze(value) {
  if (!value || typeof value !== 'object') return value;
  for (const key of Object.keys(value)) {
    deepFreeze(value[key]);
  }
  return Object.freeze(value);
}

export const APPEARANCE_DATA = deepFreeze(rawAppearanceData);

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

const DEFAULT_PLATES = Object.freeze([
  'pigghia stu nummari i targa',
  '800A',
  'SUCA',
  'Cuinnutu',
]);

const PROTECTED_FAMILY_SET = new Set(APPEARANCE_DATA.mismatchedPanels.protectedFamilies);
const ALL_COLOR_NAMES = Object.freeze(Object.keys(APPEARANCE_DATA.colors));
const MAX_DECAL_CACHE_ENTRIES = 64;

const decalTextureCache = new Map();

function hashSeed(input) {
  const str = input === null || input === undefined ? 'default-vehicle' : String(input);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function createPrng(seedValue) {
  let state = hashSeed(seedValue);
  return function nextFloat() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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
  const rng = createPrng(effectiveSeed);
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

  const plateList = APPEARANCE_DATA.licensePlates?.length ? APPEARANCE_DATA.licensePlates : DEFAULT_PLATES;
  const plateIndex = Math.min(plateList.length - 1, Math.floor(rng() * plateList.length));
  let plateText = plateList[plateIndex];

  let livery = null;
  let decals = [];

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

function paintDecalCanvas(ctx, width, height, spec) {
  const pad = Math.round(Math.min(width, height) * 0.06);
  const radius = Math.round(Math.min(width, height) * 0.14);

  if (typeof ctx.clearRect === 'function') {
    ctx.clearRect(0, 0, width, height);
  }

  // Outer rounded badge
  drawRoundedRect(ctx, pad, pad, width - pad * 2, height - pad * 2, radius);
  ctx.fillStyle = spec.background || '#1a1c20';
  ctx.fill();

  if (spec.accent) {
    ctx.strokeStyle = spec.accent;
    ctx.lineWidth = Math.max(4, Math.round(Math.min(width, height) * 0.04));
    ctx.stroke();
  }

  // Accent stripe styling by category
  const innerX = pad * 2;
  const innerW = width - pad * 4;
  if (spec.category === 'racing' || spec.id === 'sport-stripes') {
    ctx.fillStyle = spec.foreground || '#f3f2ee';
    const stripeW = Math.round(innerW * 0.18);
    ctx.fillRect(Math.round(width * 0.28), pad * 1.5, stripeW, height - pad * 3);
    ctx.fillRect(Math.round(width * 0.54), pad * 1.5, stripeW, height - pad * 3);
  } else if (spec.accent) {
    const bandH = Math.max(8, Math.round(height * 0.12));
    ctx.fillStyle = spec.accent;
    ctx.fillRect(innerX, height - pad * 2 - bandH, innerW, bandH);
  }

  if (spec.text) {
    const fontSize = Math.max(18, Math.round(height * 0.34));
    drawFittedText(ctx, spec.text, {
      x: width / 2,
      y: height * 0.48,
      maxWidth: width - pad * 5,
      font: `800 ${fontSize}px system-ui, sans-serif`,
      color: spec.foreground || '#ffffff',
      align: 'center',
      baseline: 'middle',
    });
  }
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

  const width = options.width ?? 512;
  const height = options.height ?? 256;
  const canvas = createDecalCanvas(width, height, options.createCanvas);

  let texture;
  if (canvas && typeof canvas.getContext === 'function') {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      paintDecalCanvas(ctx, width, height, spec);
    }
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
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

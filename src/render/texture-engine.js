import rawProfiles from '../../assets/textures/texture-profiles.json' with { type: 'json' };
import rawPhysicalSurfaces from '../../assets/textures/physical-surfaces.json' with { type: 'json' };

// Procedural canvases can release their pixels after upload and repaint on
// context recovery. Garage and street rendering use the same upload queue.
const repaint = new Set(), queue = [];
let renderer, pending = [], pumping = false, view;

function watchCanvas() {
  if (view) return;
  view = globalThis.document?.getElementById?.('view');
  view?.addEventListener('webglcontextrestored', () => {
    // Every preloaded map will be queued again for this context.
    queue.length = pending.length = 0;
    for (const restore of repaint) restore();
  });
}
watchCanvas();

export function setCanvasRenderer(next) {
  watchCanvas();
  renderer = next;
  for (const texture of pending) renderer.initTexture(texture);
  pending = [];
}

function pump() {
  const texture = queue.shift();
  if (texture) {
    if (!renderer) pending.push(texture);
    else if (!renderer.getContext().isContextLost()) renderer.initTexture(texture);
  }
  if (queue.length) requestAnimationFrame(pump);
  else pumping = false;
}

function uploadSoon(texture) {
  queue.push(texture);
  if (!pumping) {
    pumping = true;
    requestAnimationFrame(pump);
  }
}

export function freeCanvas(texture, paint, preload = true) {
  watchCanvas();
  const canvas = texture.image, { width, height } = canvas;
  const restore = () => {
    canvas.width = width;
    canvas.height = height;
    paint(canvas.getContext('2d'), width, height);
    texture.needsUpdate = true;
    if (preload) uploadSoon(texture);
  };
  texture.onUpdate = () => { canvas.width = canvas.height = 1; };
  if (preload) uploadSoon(texture);
  texture.addEventListener('dispose', restore);
  repaint.add(restore);
  texture.userData = texture.userData || {};
  texture.userData._releaseCanvas = () => {
    repaint.delete(restore);
    texture.removeEventListener('dispose', restore);
    const qi = queue.indexOf(texture); if (qi >= 0) queue.splice(qi, 1);
    const pi = pending.indexOf(texture); if (pi >= 0) pending.splice(pi, 1);
    texture.onUpdate = null;
    canvas.width = canvas.height = 0;
  };
  return texture;
}

export function releaseCanvas(texture) {
  if (!texture) return;
  const rel = texture.userData?._releaseCanvas;
  if (rel) { texture.userData._releaseCanvas = null; rel(); }
  texture.dispose();
}

export function deepFreeze(value) {
  if (!value || typeof value !== 'object') return value;
  for (const key of Object.keys(value)) {
    deepFreeze(value[key]);
  }
  return Object.freeze(value);
}

export const TEXTURE_PROFILES = deepFreeze(rawProfiles);
export const PHYSICAL_SURFACES = deepFreeze(rawPhysicalSurfaces);

export const SURFACE_ALIASES = Object.freeze({
  plaster: 'concrete',
  stucco: 'concrete',
  sidewalk: 'concrete',
  tufo: 'stone',
  marble: 'stone',
  cobble: 'stone',
  basalt: 'stone',
  tarmac: 'asphalt',
  road: 'asphalt',
  timber: 'wood',
  shutter: 'wood',
  steel: 'metal',
  iron: 'metal',
  aluminum: 'metal',
  chrome: 'metal',
  windshield: 'glass',
  glazing: 'glass',
  acrylic: 'plastic',
  polycarbonate: 'plastic',
  tire: 'rubber',
  dirt: 'soil',
  earth: 'soil',
  foliage: 'grass',
  hedge: 'grass',
});

export function getPhysicalSurface(id) {
  if (typeof id !== 'string') return null;
  const normalized = id.trim().toLowerCase();
  const key = Object.prototype.hasOwnProperty.call(PHYSICAL_SURFACES, normalized)
    ? normalized
    : SURFACE_ALIASES[normalized];
  if (!key || !Object.prototype.hasOwnProperty.call(PHYSICAL_SURFACES, key)) return null;
  return PHYSICAL_SURFACES[key];
}

export function listPhysicalSurfaces() {
  return Object.keys(PHYSICAL_SURFACES);
}

export function resolveSurfaceMaterial(spec = {}, options = {}) {
  const familyName = typeof spec === 'string'
    ? spec
    : (spec?.family || spec?.surface || 'concrete');
  const base = getPhysicalSurface(familyName) || PHYSICAL_SURFACES.concrete;
  const overrides = typeof spec === 'object' && spec ? spec : {};
  const opacity = overrides.opacity ?? base.opacity;
  const transparent = overrides.transparent ?? (opacity < 0.999);
  const roughness = overrides.roughness ?? base.roughness;
  const metalness = overrides.metalness ?? base.metalness;
  const color = overrides.color ?? base.color;
  const vertexColors = overrides.vertexColors ?? (overrides.color === undefined && !overrides.ignoreVertexColors);
  const doubleSided = Boolean(overrides.doubleSided);
  const flatShading = Boolean(overrides.flatShading);

  const descriptor = Object.freeze({
    id: overrides.id || base.family,
    family: base.family,
    friction: overrides.friction ?? base.friction,
    restitution: overrides.restitution ?? base.restitution,
    densityKgM3: overrides.densityKgM3 ?? base.densityKgM3,
    roughness,
    metalness,
    opacity,
    transparent,
    tireGrip: overrides.tireGrip ?? base.tireGrip,
    audioProfile: overrides.audioProfile || base.audioProfile,
    textureProfile: overrides.textureProfile ?? base.textureProfile,
    penetrable: overrides.penetrable ?? base.penetrable,
    color,
    doubleSided,
    flatShading,
    vertexColors,
    materialKey: `surface:${base.family}:c=${color}:r=${roughness.toFixed(2)}:m=${metalness.toFixed(2)}:o=${opacity.toFixed(2)}:ds=${doubleSided ? 1 : 0}:vc=${vertexColors ? 1 : 0}`,
  });

  const { THREE = null, registry = null } = options;
  if (!THREE) {
    return { descriptor, material: null };
  }

  const createMaterial = () => {
    const matOptions = {
      color: vertexColors ? 0xffffff : color,
      roughness,
      metalness,
      transparent,
      opacity,
      vertexColors,
      flatShading,
    };
    if (doubleSided && THREE.DoubleSide !== undefined) {
      matOptions.side = THREE.DoubleSide;
    }
    if (transparent) {
      matOptions.depthWrite = overrides.depthWrite ?? false;
    }
    return new THREE.MeshStandardMaterial(matOptions);
  };

  const material = registry
    ? registry.acquire(descriptor.materialKey, createMaterial)
    : createMaterial();

  return { descriptor, material };
}

export function computeContactSurfacePair(surfaceA, surfaceB) {
  const a = getPhysicalSurface(typeof surfaceA === 'string' ? surfaceA : surfaceA?.family) || PHYSICAL_SURFACES.concrete;
  const b = getPhysicalSurface(typeof surfaceB === 'string' ? surfaceB : surfaceB?.family) || PHYSICAL_SURFACES.concrete;
  return {
    friction: Math.sqrt(Math.max(0, a.friction) * Math.max(0, b.friction)),
    restitution: Math.min(1, Math.max(a.restitution, b.restitution)),
    tireGrip: Math.min(a.tireGrip, b.tireGrip),
    audioProfiles: [a.audioProfile, b.audioProfile],
    penetrable: Boolean(a.penetrable && b.penetrable),
  };
}

export function getTextureProfile(id) {
  if (typeof id !== 'string') return null;
  if (!Object.prototype.hasOwnProperty.call(TEXTURE_PROFILES, id)) return null;
  return TEXTURE_PROFILES[id];
}

export function listTextureProfiles() {
  return Object.keys(TEXTURE_PROFILES);
}

export function drawRoundedRect(ctx, x, y, w, h, r = 0) {
  if (!ctx) return;
  const radius = Math.max(0, Math.min(Number(r) || 0, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
    return;
  }
  if (radius <= 0 && typeof ctx.rect === 'function') {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function drawFramedPanel(ctx, {
  x = 0,
  y = 0,
  w = 0,
  h = 0,
  fill,
  stroke,
  lineWidth = 1,
  radius = 0,
} = {}) {
  if (!ctx) return;
  drawRoundedRect(ctx, x, y, w, h, radius);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke && lineWidth > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

export function drawFittedText(ctx, text, {
  x = 0,
  y = 0,
  maxWidth,
  font,
  color,
  align = 'center',
  baseline = 'middle',
} = {}) {
  if (!ctx || text === null || text === undefined) return;
  const hasSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
  if (hasSave) ctx.save();
  if (font) ctx.font = font;
  if (color) ctx.fillStyle = color;
  if (align) ctx.textAlign = align;
  if (baseline) ctx.textBaseline = baseline;
  const content = String(text);
  if (typeof maxWidth === 'number' && Number.isFinite(maxWidth) && maxWidth > 0) {
    ctx.fillText(content, x, y, maxWidth);
  } else {
    ctx.fillText(content, x, y);
  }
  if (hasSave) ctx.restore();
}

export function drawRepeatedBands(ctx, {
  x = 0,
  y = 0,
  w = 0,
  h = 0,
  count = 1,
  color,
  gap = 0,
} = {}) {
  if (!ctx || w <= 0 || h <= 0) return;
  const n = Math.floor(Number(count) || 0);
  if (n <= 0) return;
  const safeGap = Math.max(0, Number(gap) || 0);
  const bandHeight = (h - safeGap * (n - 1)) / n;
  if (bandHeight <= 0) return;
  if (color) ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    ctx.fillRect(x, y + i * (bandHeight + safeGap), w, bandHeight);
  }
}

export function createMaterialRegistry({ maxEntries = 64 } = {}) {
  const limit = Number.isFinite(maxEntries) && maxEntries >= 1
    ? Math.floor(maxEntries)
    : 64;
  const entries = new Map();

  const disposeMaterial = (material) => {
    if (material && typeof material.dispose === 'function') {
      material.dispose();
    }
  };

  const touch = (key, entry) => {
    entries.delete(key);
    entries.set(key, entry);
  };

  const evictEligible = (targetSize) => {
    if (entries.size <= targetSize) return;
    for (const [k, entry] of entries) {
      if (entries.size <= targetSize) break;
      if (entry.refCount === 0) {
        entries.delete(k);
        disposeMaterial(entry.material);
      }
    }
  };

  const getOrCreateEntry = (key, factory) => {
    if (entries.has(key)) {
      const existing = entries.get(key);
      // Refresh recency for LRU eviction
      touch(key, existing);
      return existing;
    }
    if (typeof factory !== 'function') {
      throw new TypeError('Material factory must be a function');
    }
    const created = factory(key);
    evictEligible(limit - 1);
    const entry = { material: created, refCount: 0, pendingDelete: false };
    entries.set(key, entry);
    return entry;
  };

  return {
    getOrCreate(key, factory) {
      return getOrCreateEntry(key, factory).material;
    },

    acquire(key, factory, { preservePendingDelete = false } = {}) {
      const entry = getOrCreateEntry(key, factory);
      if (!preservePendingDelete) entry.pendingDelete = false;
      entry.refCount += 1;
      return entry.material;
    },

    release(key) {
      if (!entries.has(key)) return 0;
      const entry = entries.get(key);
      entry.refCount = Math.max(0, entry.refCount - 1);
      if (entry.refCount === 0 && entry.pendingDelete) {
        entries.delete(key);
        disposeMaterial(entry.material);
      }
      // Entries may have exceeded the limit while every resource was held.
      // Evict as owners release them even if no later insertion occurs.
      evictEligible(limit);
      return entry.refCount;
    },

    refCount(key) {
      return entries.has(key) ? entries.get(key).refCount : 0;
    },

    has(key) {
      return entries.has(key);
    },

    size() {
      return entries.size;
    },

    delete(key) {
      if (!entries.has(key)) return false;
      const entry = entries.get(key);
      if (entry.refCount > 0) {
        entry.pendingDelete = true;
        return false;
      }
      entries.delete(key);
      disposeMaterial(entry.material);
      return true;
    },

    dispose() {
      for (const [key, entry] of entries) {
        if (entry.refCount > 0) entry.pendingDelete = true;
        else {
          entries.delete(key);
          disposeMaterial(entry.material);
        }
      }
    },
  };
}

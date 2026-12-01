import rawProfiles from '../assets/textures/texture-profiles.json' with { type: 'json' };

function deepFreeze(value) {
  if (!value || typeof value !== 'object') return value;
  for (const key of Object.keys(value)) {
    deepFreeze(value[key]);
  }
  return Object.freeze(value);
}

export const TEXTURE_PROFILES = deepFreeze(rawProfiles);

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

  return {
    getOrCreate(key, factory) {
      if (entries.has(key)) {
        const existing = entries.get(key);
        // Refresh recency for LRU eviction
        entries.delete(key);
        entries.set(key, existing);
        return existing;
      }
      if (typeof factory !== 'function') {
        throw new TypeError('Material factory must be a function');
      }
      const created = factory(key);
      while (entries.size >= limit) {
        const oldestKey = entries.keys().next().value;
        const oldest = entries.get(oldestKey);
        entries.delete(oldestKey);
        disposeMaterial(oldest);
      }
      entries.set(key, created);
      return created;
    },

    has(key) {
      return entries.has(key);
    },

    size() {
      return entries.size;
    },

    delete(key) {
      if (!entries.has(key)) return false;
      const material = entries.get(key);
      entries.delete(key);
      disposeMaterial(material);
      return true;
    },

    dispose() {
      for (const material of entries.values()) {
        disposeMaterial(material);
      }
      entries.clear();
    },
  };
}

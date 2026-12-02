// Runtime bridge for loading prebaked PDG1/PDP1 geometries and PDT1 wall textures.
// Safe to import in Node tests and browsers; falls back to procedural generation if ?baking=off or unavailable.

import { deserializeGeometry } from './pdg-format.js';
import { deserializeTexture } from './pdt-format.js';

const PDP_MAGIC = 0x31504450; // 'PDP1' in little-endian
const DEFAULT_BASE_URL = './baking';
const WALL_KINDS = ['w', 'c', 't', 'r'];
const MAX_KTX2_CONCURRENT = 2;
const KTX2_LOAD_TIMEOUT_MS = 15000;

const align4 = (n) => (n + 3) & ~3;

const inFlightGeos = new Map();
const inFlightPacks = new Map();
const inFlightWalls = new Map();
const inFlightKtx2 = new Map();
const bakedGeos = new Map();
const bakedWalls = new Map();
const ktx2Cache = new Map();
let activePrefetch = null;
let bakingRenderer = null;
let sharedKtx2Loader = null;
let sharedKtx2Promise = null;
let runtimeEpoch = 0;
let activeKtx2Tasks = 0;
const ktx2Waiters = [];
const bakingDiagnostics = { ktx2: Object.create(null), fallbacks: [] };

const GPU_FORMAT_NAMES = {
  36492: 'BC7 (RGBA_BPTC)',
  37808: 'ASTC_4x4 (RGBA_ASTC)',
  37496: 'ETC2_RGBA8',
  33779: 'BC3 (DXT5)',
  33777: 'BC1 (DXT1)',
  36196: 'ETC1',
  1023: 'RGBA8',
};

/**
 * Returns whether baked runtime overrides are enabled (disabled via ?baking=off).
 * @param {string} [search]
 * @returns {boolean}
 */
export function isBakingEnabled(search = globalThis.location?.search) {
  if (!search) return true;
  try {
    return new URLSearchParams(search).get('baking') !== 'off';
  } catch {
    return !String(search).includes('baking=off');
  }
}

/**
 * Opt-in flag for uncompressed prebaked PDT1 wall layers (?baking=walls or ?baking=all).
 * Kept disabled by default until hosts negotiate KTX2/gzip, avoiding +4.19 MB raw wire overhead.
 * @param {string} [search]
 * @returns {boolean}
 */
export function isWallBakingEnabled(search = globalThis.location?.search) {
  if (!search) return false;
  try {
    const mode = new URLSearchParams(search).get('baking');
    return mode === 'walls' || mode === 'all';
  } catch {
    return false;
  }
}

function isFullPackEnabled(search = globalThis.location?.search) {
  if (!search) return false;
  try {
    return new URLSearchParams(search).get('baking') === 'all';
  } catch {
    return false;
  }
}

/**
 * Stores the active WebGLRenderer lazily for capability detection when KTX2 is requested.
 * Does not load Basis decoders or spawn workers on its own.
 * @param {object} renderer
 */
export function setBakingRenderer(renderer) {
  bakingRenderer = renderer || null;
}

/**
 * Returns whether GPU KTX2 arrays are enabled (disabled by ?baking=off or ?ktx2=off).
 * @param {string} [search]
 * @returns {boolean}
 */
export function isKtx2Enabled(search = globalThis.location?.search) {
  if (!isBakingEnabled(search) || !bakingRenderer) return false;
  if (!search) return true;
  try {
    return new URLSearchParams(search).get('ktx2') !== 'off';
  } catch {
    return !String(search).includes('ktx2=off');
  }
}

/**
 * Returns selected KTX2 compression mode ('etc1s' or 'uastc') for a target ('walls' | 'buildings').
 * @param {'walls'|'buildings'} target
 * @param {string} [search]
 * @returns {'etc1s'|'uastc'}
 */
export function getKtx2Mode(target = 'buildings', search = globalThis.location?.search) {
  const def = target === 'walls' ? 'etc1s' : 'uastc';
  if (!search) return def;
  try {
    const val = new URLSearchParams(search).get('ktx2');
    if (val === 'etc1s' || val === 'uastc') return val;
  } catch { /* ignore */ }
  return def;
}

/**
 * Returns a snapshot of KTX2 transcode, GPU format, and fallback telemetry.
 * @returns {object}
 */
export function getBakingDiagnostics() {
  return {
    ktx2: { ...bakingDiagnostics.ktx2 },
    fallbacks: [...bakingDiagnostics.fallbacks],
  };
}

/**
 * Parses and unpacks a single asset geometry by ID from a PDP1 container ArrayBuffer.
 * @param {ArrayBuffer} packArrayBuffer
 * @param {string} targetId
 * @param {object} THREE
 * @param {{ copySlice?: boolean }} [options]
 * @returns {object} THREE.BufferGeometry
 */
export function unpackPDP(packArrayBuffer, targetId, THREE, { copySlice = true } = {}) {
  if (!(packArrayBuffer instanceof ArrayBuffer) || packArrayBuffer.byteLength < 8) {
    throw new RangeError('PDP1: buffer too small');
  }
  const view = new DataView(packArrayBuffer);
  if (view.getUint32(0, true) !== PDP_MAGIC) {
    throw new Error('PDP1: invalid magic header');
  }
  const tocLen = view.getUint32(4, true);
  if (tocLen === 0 || 8 + tocLen > packArrayBuffer.byteLength) {
    throw new RangeError('PDP1: TOC length out of bounds');
  }
  const toc = JSON.parse(new TextDecoder().decode(new Uint8Array(packArrayBuffer, 8, tocLen)));
  let off = 8 + align4(tocLen);
  for (const entry of toc) {
    if (!entry || typeof entry.len !== 'number' || entry.len < 0 || off + entry.len > packArrayBuffer.byteLength) {
      throw new RangeError('PDP1: entry offset out of bounds');
    }
    if (entry.id === targetId) {
      const slice = copySlice
        ? packArrayBuffer.slice(off, off + entry.len)
        : new Uint8Array(packArrayBuffer, off, entry.len).slice().buffer;
      return deserializeGeometry(slice, THREE);
    }
    off += align4(entry.len);
  }
  throw new Error(`PDP1: asset "${targetId}" not found in pack`);
}

/**
 * Unpacks all geometries stored in a PDP1 container ArrayBuffer in one TOC pass.
 * @param {ArrayBuffer} packArrayBuffer
 * @param {object} THREE
 * @returns {Map<string, object>}
 */
export function unpackPDPAll(packArrayBuffer, THREE) {
  if (!(packArrayBuffer instanceof ArrayBuffer) || packArrayBuffer.byteLength < 8) {
    throw new RangeError('PDP1: buffer too small');
  }
  const view = new DataView(packArrayBuffer);
  if (view.getUint32(0, true) !== PDP_MAGIC) {
    throw new Error('PDP1: invalid magic header');
  }
  const tocLen = view.getUint32(4, true);
  if (tocLen === 0 || 8 + tocLen > packArrayBuffer.byteLength) {
    throw new RangeError('PDP1: TOC length out of bounds');
  }
  const toc = JSON.parse(new TextDecoder().decode(new Uint8Array(packArrayBuffer, 8, tocLen)));
  const out = new Map();
  let off = 8 + align4(tocLen);
  for (const entry of toc) {
    if (!entry || typeof entry.id !== 'string' || typeof entry.len !== 'number' || entry.len < 0 || off + entry.len > packArrayBuffer.byteLength) {
      throw new RangeError('PDP1: entry offset out of bounds');
    }
    const slice = packArrayBuffer.slice(off, off + entry.len);
    out.set(entry.id, deserializeGeometry(slice, THREE));
    off += align4(entry.len);
  }
  return out;
}

async function fetchBinary(url) {
  if (typeof fetch !== 'function') return null;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.arrayBuffer();
}

/**
 * Fetches and deserializes a single PDG1 geometry with shared in-flight deduplication.
 * @param {string} baseUrl
 * @param {string} id
 * @param {object} THREE
 * @param {{ file?: string }} [options]
 * @returns {Promise<object|null>}
 */
export function acquireBakedGeometry(baseUrl, id, THREE, { file } = {}) {
  if (!isBakingEnabled() || !THREE) return Promise.resolve(null);
  const rel = file || `${id}.pdg`;
  const key = `${baseUrl}|${id}|${rel}`;
  if (bakedGeos.has(key)) return Promise.resolve(bakedGeos.get(key));
  if (inFlightGeos.has(key)) return inFlightGeos.get(key);

  const p = fetchBinary(`${baseUrl}/${rel}`)
    .then((buf) => {
      if (!buf) return null;
      const geo = deserializeGeometry(buf, THREE);
      bakedGeos.set(key, geo);
      return geo;
    })
    .catch(() => null)
    .finally(() => { inFlightGeos.delete(key); });

  inFlightGeos.set(key, p);
  return p;
}

/**
 * Fetches and unpacks a PDP1 container with shared in-flight deduplication.
 * @param {string} baseUrl
 * @param {string} packPath
 * @param {object} THREE
 * @returns {Promise<Map<string, object>>}
 */
export function acquirePDPPack(baseUrl, packPath, THREE) {
  if (!isBakingEnabled() || !THREE) return Promise.resolve(new Map());
  const key = `${baseUrl}|${packPath}`;
  if (inFlightPacks.has(key)) return inFlightPacks.get(key);

  const p = fetchBinary(`${baseUrl}/${packPath}`)
    .then((buf) => {
      if (!buf) return new Map();
      const map = unpackPDPAll(buf, THREE);
      for (const [id, geo] of map) bakedGeos.set(`${baseUrl}|pack|${id}`, geo);
      return map;
    })
    .catch(() => new Map())
    .finally(() => { inFlightPacks.delete(key); });

  inFlightPacks.set(key, p);
  return p;
}

/**
 * Fetches and decodes a prebaked PDT1 wall layer into a raw RGBA8 Uint8Array.
 * @param {string} baseUrl
 * @param {string} kind
 * @param {object} THREE
 * @returns {Promise<Uint8Array|null>}
 */
export function acquireWallTexturePixels(baseUrl, kind, THREE) {
  if (!isBakingEnabled() || !THREE) return Promise.resolve(null);
  if (bakedWalls.has(kind)) return Promise.resolve(bakedWalls.get(kind));
  if (inFlightWalls.has(kind)) return inFlightWalls.get(kind);

  const p = fetchBinary(`${baseUrl}/wall-textures/wall_${kind}.pdt`)
    .then((buf) => {
      if (!buf) return null;
      const tex = deserializeTexture(buf, THREE);
      const px = tex.image?.data ? new Uint8Array(tex.image.data) : null;
      tex.dispose();
      if (px) bakedWalls.set(kind, px);
      return px;
    })
    .catch(() => null)
    .finally(() => { inFlightWalls.delete(kind); });

  inFlightWalls.set(kind, p);
  return p;
}

/**
 * Returns cached prebaked pixels for a wall layer synchronously, or null if unavailable.
 * @param {string} kind
 * @returns {Uint8Array|null}
 */
export function getBakedWallPixels(kind) {
  return isWallBakingEnabled() ? (bakedWalls.get(kind) || null) : null;
}

/**
 * Prefetches approved prebaked wall texture layers in the background.
 * @param {{ baseUrl?: string, THREE: object, kinds?: string[], onWallLayer?: Function }} options
 * @returns {Promise<object>}
 */
export function prefetchWallTextures({ baseUrl = DEFAULT_BASE_URL, THREE, kinds = WALL_KINDS, onWallLayer } = {}) {
  if (!isWallBakingEnabled() || !THREE || typeof fetch !== 'function') {
    return Promise.resolve({ enabled: false, loaded: 0 });
  }
  return Promise.all(
    kinds.map((k) =>
      acquireWallTexturePixels(baseUrl, k, THREE).then((px) => {
        if (px) onWallLayer?.(k, px);
        return Boolean(px);
      })
    )
  ).then((flags) => ({ enabled: true, loaded: flags.filter(Boolean).length }));
}

/**
 * Prefetches packed vegetation LOD2/LOD3 geometries (plus opt-in props/walls when requested).
 * Deduplicates concurrent calls so startup and module hooks share one transfer wave.
 * @param {{ baseUrl?: string, THREE: object, onPropModel?: Function, onWallLayer?: Function }} options
 * @returns {Promise<object>}
 */
export function prefetchRuntimeAssets({ baseUrl = DEFAULT_BASE_URL, THREE, onPropModel, onWallLayer } = {}) {
  if (!isBakingEnabled() || !THREE || typeof fetch !== 'function') {
    return Promise.resolve({ enabled: false, props: 0, lods: 0, walls: 0 });
  }
  if (activePrefetch) return activePrefetch;

  const lodPackTask = acquirePDPPack(baseUrl, 'pack-proto/vegetation-lod.pdp', THREE).then((map) => {
    let loaded = 0;
    for (const [entryId, geo] of map) {
      const dot = entryId.lastIndexOf('.');
      if (dot > 0) {
        onPropModel?.(entryId.slice(0, dot), geo, entryId.slice(dot + 1));
        loaded++;
      }
    }
    return loaded;
  });

  const fullMode = isFullPackEnabled();
  const propsTask = fullMode
    ? acquirePDPPack(baseUrl, 'pack-proto/props.pdp', THREE).then((map) => {
        for (const [id, geo] of map) onPropModel?.(id, geo, 'lod0');
        return map.size;
      })
    : Promise.resolve(0);

  const vegTask = fullMode
    ? acquirePDPPack(baseUrl, 'pack-proto/vegetation.pdp', THREE).then((map) => {
        for (const [id, geo] of map) onPropModel?.(id, geo, 'lod0');
        return map.size;
      })
    : Promise.resolve(0);

  const wallsTask = isWallBakingEnabled()
    ? prefetchWallTextures({ baseUrl, THREE, onWallLayer })
    : Promise.resolve({ enabled: false, loaded: 0 });

  activePrefetch = Promise.all([propsTask, vegTask, lodPackTask, wallsTask]).then(
    ([propCount, vegCount, lodCount, wallRes]) => ({
      enabled: true,
      props: propCount + vegCount,
      lods: lodCount,
      walls: wallRes.loaded,
    })
  );

  return activePrefetch;
}

/**
 * Lazily initializes and shares one KTX2Loader instance bound to the active renderer.
 * @param {string} [baseUrl]
 * @returns {Promise<object|null>}
 */
async function acquireKtx2Loader(baseUrl = DEFAULT_BASE_URL) {
  if (!isKtx2Enabled()) return null;
  if (sharedKtx2Loader) return sharedKtx2Loader;
  if (sharedKtx2Promise) return sharedKtx2Promise;

  const epoch = runtimeEpoch;
  sharedKtx2Promise = (async () => {
    const { KTX2Loader } = await import('three/addons/loaders/KTX2Loader.js');
    if (epoch !== runtimeEpoch || !bakingRenderer) return null;
    const workers = Math.max(1, Math.min(2, globalThis.navigator?.hardwareConcurrency || 2));
    const loader = new KTX2Loader()
      .setTranscoderPath(`${baseUrl}/basis/`)
      .setWorkerLimit(workers)
      .detectSupport(bakingRenderer);
    const cfg = loader.workerConfig || {};
    if (!cfg.bptcSupported && !cfg.astcSupported && !cfg.etc2Supported && !cfg.dxtSupported) {
      loader.dispose();
      bakingDiagnostics.fallbacks.push({ reason: 'no-compressed-array-support' });
      return null;
    }
    sharedKtx2Loader = loader;
    return loader;
  })().catch((err) => {
    bakingDiagnostics.fallbacks.push({ reason: String(err?.message || err) });
    return null;
  }).finally(() => {
    sharedKtx2Promise = null;
  });

  return sharedKtx2Promise;
}

function acquireKtx2Slot() {
  if (activeKtx2Tasks < MAX_KTX2_CONCURRENT) {
    activeKtx2Tasks++;
    return Promise.resolve();
  }
  return new Promise((resolve) => ktx2Waiters.push(resolve)).then(() => { activeKtx2Tasks++; });
}

function releaseKtx2Slot() {
  activeKtx2Tasks = Math.max(0, activeKtx2Tasks - 1);
  const next = ktx2Waiters.shift();
  if (next) next();
}

/**
 * Loads and transcodes a KTX2 CompressedTexture or CompressedArrayTexture with shared
 * request deduplication, bounded worker concurrency, and automatic CPU buffer cleanup on upload.
 * @param {string} baseUrl
 * @param {string} relPath
 * @param {object} [options]
 * @returns {Promise<object|null>}
 */
export function acquireBakedKtx2Texture(baseUrl, relPath, options = {}) {
  const {
    colorSpace,
    wrapS,
    wrapT,
    minFilter,
    magFilter,
    anisotropy,
    forceReload = false,
  } = options;

  if (!isKtx2Enabled()) return Promise.resolve(null);
  const cacheKey = `${baseUrl}|${relPath}`;
  if (!forceReload && ktx2Cache.has(cacheKey)) return Promise.resolve(ktx2Cache.get(cacheKey));
  if (!forceReload && inFlightKtx2.has(cacheKey)) return inFlightKtx2.get(cacheKey);

  const epoch = runtimeEpoch;
  const p = (async () => {
    await acquireKtx2Slot();
    try {
      const loader = await acquireKtx2Loader(baseUrl);
      if (!loader || epoch !== runtimeEpoch) return null;
      const t0 = performance.now();
      let timerId = 0;
      const tex = await Promise.race([
        loader.loadAsync(`${baseUrl}/${relPath}`),
        new Promise((_, reject) => {
          timerId = setTimeout(() => reject(new Error(`KTX2 timeout after ${KTX2_LOAD_TIMEOUT_MS}ms`)), KTX2_LOAD_TIMEOUT_MS);
        }),
      ]).finally(() => { if (timerId) clearTimeout(timerId); });
      if (!tex || epoch !== runtimeEpoch) {
        tex?.dispose?.();
        return null;
      }
      const transcodeMs = performance.now() - t0;
      const mipBytes = Array.isArray(tex.mipmaps)
        ? tex.mipmaps.reduce((sum, m) => sum + (m?.data?.byteLength || 0), 0)
        : 0;
      if (colorSpace !== undefined) tex.colorSpace = colorSpace;
      if (wrapS !== undefined) tex.wrapS = wrapS;
      if (wrapT !== undefined) tex.wrapT = wrapT;
      if (minFilter !== undefined) tex.minFilter = minFilter;
      if (magFilter !== undefined) tex.magFilter = magFilter;
      if (anisotropy !== undefined) tex.anisotropy = anisotropy;

      const prevOnUpdate = tex.onUpdate;
      tex.onUpdate = function (...args) {
        if (typeof prevOnUpdate === 'function') prevOnUpdate.apply(this, args);
        if (Array.isArray(tex.mipmaps)) {
          for (let i = 0; i < tex.mipmaps.length; i++) {
            if (tex.mipmaps[i]) tex.mipmaps[i].data = null;
          }
        }
        if (tex.source) tex.source.dataReady = false;
        if (bakingDiagnostics.ktx2[relPath]) bakingDiagnostics.ktx2[relPath].cpuReleased = true;
      };
      tex.needsUpdate = true;

      bakingDiagnostics.ktx2[relPath] = {
        format: tex.format,
        gpuFormat: GPU_FORMAT_NAMES[tex.format] || `0x${Number(tex.format).toString(16)}`,
        isCompressedArrayTexture: !!tex.isCompressedArrayTexture,
        width: tex.image?.width || 0,
        height: tex.image?.height || 0,
        layers: tex.image?.depth || 1,
        mipLevels: Array.isArray(tex.mipmaps) ? tex.mipmaps.length : 0,
        gpuBytes: mipBytes,
        transcodeMs: Number(transcodeMs.toFixed(1)),
        cpuReleased: false,
      };
      if (!forceReload) ktx2Cache.set(cacheKey, tex);
      return tex;
    } catch (err) {
      bakingDiagnostics.fallbacks.push({ asset: relPath, reason: String(err?.message || err) });
      return null;
    } finally {
      releaseKtx2Slot();
    }
  })().finally(() => {
    if (!forceReload) inFlightKtx2.delete(cacheKey);
  });

  if (!forceReload) inFlightKtx2.set(cacheKey, p);
  return p;
}

/**
 * Releases cached baked GPU geometries, KTX2 textures, shared transcoder workers, and pixel buffers.
 */
export function disposeBakedRuntime() {
  runtimeEpoch++;
  for (const geo of bakedGeos.values()) {
    try { geo?.dispose?.(); } catch { /* ignore disposal errors */ }
  }
  for (const tex of ktx2Cache.values()) {
    try { tex?.dispose?.(); } catch { /* ignore disposal errors */ }
  }
  if (sharedKtx2Loader) {
    try { sharedKtx2Loader.dispose(); } catch { /* ignore disposal errors */ }
    sharedKtx2Loader = null;
  }
  sharedKtx2Promise = null;
  bakedGeos.clear();
  bakedWalls.clear();
  ktx2Cache.clear();
  inFlightGeos.clear();
  inFlightPacks.clear();
  inFlightWalls.clear();
  inFlightKtx2.clear();
  activePrefetch = null;
}

// Lossless binary texture format (PDT1 - Palermo Drive Texture v1/v2).
// v1: 48-byte header; v2: 72-byte header adding repeat, offset, rotation, uv channel.
// Preserves exact RGBA8/RG8/R8 pixel buffers, mipmaps, DataArrayTexture depth,
// colorSpace, wrap/filter modes, flipY, premultiplyAlpha, and anisotropy.

const MAGIC = 0x31544450; // 'PDT1' in little-endian
export const PDT_VERSION = 2;
const VERSION = PDT_VERSION;
const HEADER_V1_BYTES = 48;
const HEADER_V2_BYTES = 72;

const MAX_TEX_DIM = 4096;
const MAX_DEPTH = 128;
const MAX_MIP_COUNT = 16;
const MAX_BUFFER_BYTES = 64 * 1024 * 1024;

export const COLOR_SPACE_LINEAR = 0;
export const COLOR_SPACE_SRGB = 1;

const align4 = (n) => (n + 3) & ~3;

/**
 * Serializes a texture descriptor + pixel levels into a lossless PDT1 v2 ArrayBuffer.
 */
export function serializeTexture(desc) {
  const {
    width,
    height,
    depth = 1,
    channels = 4,
    colorSpace = 'srgb',
    wrapS = 1000,
    wrapT = 1000,
    minFilter = 1008,
    magFilter = 1006,
    anisotropy = 1,
    flipY = false,
    premultiplyAlpha = false,
    generateMipmaps = true,
    repeat = [1, 1],
    offset = [0, 0],
    rotation = 0,
    channel = 0,
    levels,
  } = desc;

  if (width < 1 || width > MAX_TEX_DIM || height < 1 || height > MAX_TEX_DIM) {
    throw new RangeError(`PDT1: invalid dimensions ${width}x${height}`);
  }
  if (depth < 1 || depth > MAX_DEPTH) {
    throw new RangeError(`PDT1: invalid depth ${depth}`);
  }
  if (channels !== 1 && channels !== 2 && channels !== 4) {
    throw new RangeError(`PDT1: unsupported channels ${channels}`);
  }

  const mipLevels = Array.isArray(levels) ? levels : [levels];
  if (!mipLevels.length || mipLevels.length > MAX_MIP_COUNT || !(mipLevels[0] instanceof Uint8Array)) {
    throw new TypeError('serializeTexture: expected Uint8Array pixel data');
  }

  let totalBytes = HEADER_V2_BYTES;
  for (let i = 0; i < mipLevels.length; i++) {
    totalBytes += 4 + align4(mipLevels[i].byteLength);
  }

  const buffer = new ArrayBuffer(totalBytes);
  const view = new DataView(buffer);
  const u8 = new Uint8Array(buffer);

  const flags =
    (colorSpace === 'srgb' ? 1 : 0) |
    (flipY ? 2 : 0) |
    (premultiplyAlpha ? 4 : 0) |
    (generateMipmaps ? 8 : 0);

  view.setUint32(0, MAGIC, true);
  view.setUint32(4, VERSION, true);
  view.setUint32(8, flags, true);
  view.setUint32(12, width >>> 0, true);
  view.setUint32(16, height >>> 0, true);
  view.setUint16(20, depth >>> 0, true);
  view.setUint8(22, channels);
  view.setUint8(23, mipLevels.length);
  view.setUint32(24, wrapS >>> 0, true);
  view.setUint32(28, wrapT >>> 0, true);
  view.setUint32(32, minFilter >>> 0, true);
  view.setUint32(36, magFilter >>> 0, true);
  view.setFloat32(40, anisotropy, true);
  view.setUint32(44, channel >>> 0, true);
  view.setFloat32(48, repeat[0] ?? 1, true);
  view.setFloat32(52, repeat[1] ?? 1, true);
  view.setFloat32(56, offset[0] ?? 0, true);
  view.setFloat32(60, offset[1] ?? 0, true);
  view.setFloat32(64, rotation ?? 0, true);
  view.setUint32(68, 0, true);

  let offsetByte = HEADER_V2_BYTES;
  for (let i = 0; i < mipLevels.length; i++) {
    const px = mipLevels[i];
    view.setUint32(offsetByte, px.byteLength, true);
    offsetByte += 4;
    u8.set(px, offsetByte);
    offsetByte += align4(px.byteLength);
  }

  return buffer;
}

/**
 * Deserializes a PDT1 (v1 48-byte or v2 72-byte) ArrayBuffer into a DataTexture / DataArrayTexture.
 */
export function deserializeTexture(buffer, THREE) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < HEADER_V1_BYTES) {
    throw new RangeError('PDT1: buffer too small');
  }
  if (buffer.byteLength > MAX_BUFFER_BYTES) {
    throw new RangeError(`PDT1: buffer exceeds limit (${buffer.byteLength})`);
  }
  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  if (magic !== MAGIC) throw new Error(`PDT1: invalid magic 0x${magic.toString(16)}`);
  const version = view.getUint32(4, true);
  if (version !== 1 && version !== 2) throw new Error(`PDT1: unsupported version ${version}`);

  const headerBytes = version === 1 ? HEADER_V1_BYTES : HEADER_V2_BYTES;
  if (buffer.byteLength < headerBytes) throw new RangeError('PDT1: buffer too small for header');

  const flags = view.getUint32(8, true);
  const width = view.getUint32(12, true);
  const height = view.getUint32(16, true);
  const depth = view.getUint16(20, true);
  const channels = view.getUint8(22);
  const mipCount = view.getUint8(23);
  const wrapS = view.getUint32(24, true);
  const wrapT = view.getUint32(28, true);
  const minFilter = view.getUint32(32, true);
  const magFilter = view.getUint32(36, true);
  const anisotropy = view.getFloat32(40, true);

  const channel = version >= 2 ? view.getUint32(44, true) : 0;
  const repeatX = version >= 2 ? view.getFloat32(48, true) : 1;
  const repeatY = version >= 2 ? view.getFloat32(52, true) : 1;
  const offsetX = version >= 2 ? view.getFloat32(56, true) : 0;
  const offsetY = version >= 2 ? view.getFloat32(60, true) : 0;
  const rotation = version >= 2 ? view.getFloat32(64, true) : 0;

  if (width < 1 || width > MAX_TEX_DIM || height < 1 || height > MAX_TEX_DIM) {
    throw new RangeError(`PDT1: dimensions out of bounds ${width}x${height}`);
  }
  if (depth < 1 || depth > MAX_DEPTH) throw new RangeError(`PDT1: depth out of bounds ${depth}`);
  if (channels !== 1 && channels !== 2 && channels !== 4) throw new RangeError(`PDT1: invalid channels ${channels}`);
  if (mipCount < 1 || mipCount > MAX_MIP_COUNT) throw new RangeError(`PDT1: invalid mipCount ${mipCount}`);

  let offsetByte = headerBytes;
  const mipmaps = [];
  for (let i = 0; i < mipCount; i++) {
    if (offsetByte + 4 > buffer.byteLength) throw new RangeError('PDT1: mip header out of bounds');
    const byteLen = view.getUint32(offsetByte, true);
    offsetByte += 4;
    if ((offsetByte & 3) !== 0) throw new RangeError('PDT1: unaligned mip offset');
    const mw = Math.max(1, width >> i);
    const mh = Math.max(1, height >> i);
    const expectedLen = mw * mh * depth * channels;
    if (byteLen !== expectedLen) throw new RangeError(`PDT1: mip ${i} size ${byteLen} != expected ${expectedLen}`);
    if (offsetByte + byteLen > buffer.byteLength) throw new RangeError('PDT1: mip data out of bounds');
    const data = new Uint8Array(buffer, offsetByte, byteLen);
    mipmaps.push({ data, width: mw, height: mh });
    offsetByte += align4(byteLen);
  }

  const format = channels === 4 ? THREE.RGBAFormat : channels === 2 ? THREE.RGFormat : THREE.RedFormat;
  const tex = depth > 1
    ? new THREE.DataArrayTexture(mipmaps[0].data, width, height, depth)
    : new THREE.DataTexture(mipmaps[0].data, width, height, format, THREE.UnsignedByteType);

  tex.format = format;
  tex.type = THREE.UnsignedByteType;
  tex.colorSpace = (flags & 1) !== 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.flipY = (flags & 2) !== 0;
  tex.premultiplyAlpha = (flags & 4) !== 0;
  tex.generateMipmaps = (flags & 8) !== 0;
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.minFilter = minFilter;
  tex.magFilter = magFilter;
  tex.anisotropy = anisotropy;
  tex.channel = channel;
  tex.repeat?.set(repeatX, repeatY);
  tex.offset?.set(offsetX, offsetY);
  tex.rotation = rotation;
  if (mipmaps.length > 1) {
    tex.mipmaps = mipmaps;
    tex.generateMipmaps = false;
  }
  tex.needsUpdate = true;
  return tex;
}

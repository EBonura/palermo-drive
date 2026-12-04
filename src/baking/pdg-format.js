// Lossless binary geometry format (PDG1 - Palermo Drive Geometry v1).
// Preserves all BufferGeometry attributes, numeric types, normalized flags, index,
// groups, drawRange, boundingBox, and boundingSphere with 4-byte alignment.

const MAGIC = 0x31474450; // 'PDG1' in little-endian
const VERSION = 1;
const HEADER_BYTES = 76;

const MAX_VERTICES = 2_000_000;
const MAX_INDICES = 6_000_000;
const MAX_ATTRS = 32;
const MAX_GROUPS = 256;
const MAX_BUFFER_BYTES = 64 * 1024 * 1024;

const TYPE_TO_CODE = new Map([
  ['Float32Array', 1],
  ['Uint16Array', 2],
  ['Uint32Array', 3],
  ['Int32Array', 4],
  ['Uint8Array', 5],
  ['Int8Array', 6],
  ['Uint8ClampedArray', 7],
]);

const CODE_TO_CTOR = [
  null,
  Float32Array,
  Uint16Array,
  Uint32Array,
  Int32Array,
  Uint8Array,
  Int8Array,
  Uint8ClampedArray,
];

const align4 = (n) => (n + 3) & ~3;

/**
 * Serializes a THREE.BufferGeometry into a lossless PDG1 ArrayBuffer.
 * @param {object} geometry
 * @returns {ArrayBuffer}
 */
export function serializeGeometry(geometry) {
  if (!geometry || !geometry.attributes) {
    throw new TypeError('serializeGeometry: expected a BufferGeometry');
  }

  const encoder = new TextEncoder();
  const attrEntries = Object.entries(geometry.attributes);
  const groups = Array.isArray(geometry.groups) ? geometry.groups : [];
  const index = geometry.index || null;

  let totalBytes = HEADER_BYTES + groups.length * 12;

  let indexBytes = 0;
  let indexCode = 0;
  if (index) {
    indexCode = TYPE_TO_CODE.get(index.array.constructor.name) || 0;
    if (!indexCode) throw new TypeError(`Unsupported index array type: ${index.array.constructor.name}`);
    indexBytes = index.array.byteLength;
    totalBytes += 8 + align4(indexBytes);
  }

  const encodedAttrs = attrEntries.map(([name, attr]) => {
    const nameBytes = encoder.encode(name);
    const typeCode = TYPE_TO_CODE.get(attr.array.constructor.name) || 0;
    if (!typeCode) throw new TypeError(`Unsupported attribute array type: ${attr.array.constructor.name}`);
    const byteLength = attr.array.byteLength;
    const recordBytes = align4(8 + nameBytes.length) + align4(byteLength);
    totalBytes += recordBytes;
    return { nameBytes, attr, typeCode, byteLength };
  });

  const buffer = new ArrayBuffer(totalBytes);
  const view = new DataView(buffer);
  const u8 = new Uint8Array(buffer);

  const posAttr = geometry.attributes.position;
  const vertexCount = posAttr ? posAttr.count : 0;
  const indexCount = index ? index.count : 0;

  // Header (76 bytes)
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, VERSION, true);
  view.setUint32(8, index ? 1 : 0, true);
  view.setUint32(12, vertexCount, true);
  view.setUint32(16, indexCount, true);
  view.setUint32(20, encodedAttrs.length, true);
  view.setUint32(24, groups.length, true);

  const dr = geometry.drawRange || { start: 0, count: Infinity };
  view.setUint32(28, dr.start >>> 0, true);
  view.setUint32(32, Number.isFinite(dr.count) ? (dr.count >>> 0) : 0xffffffff, true);

  const bb = geometry.boundingBox;
  view.setFloat32(36, bb ? bb.min.x : NaN, true);
  view.setFloat32(40, bb ? bb.min.y : NaN, true);
  view.setFloat32(44, bb ? bb.min.z : NaN, true);
  view.setFloat32(48, bb ? bb.max.x : NaN, true);
  view.setFloat32(52, bb ? bb.max.y : NaN, true);
  view.setFloat32(56, bb ? bb.max.z : NaN, true);

  const bs = geometry.boundingSphere;
  view.setFloat32(60, bs ? bs.center.x : NaN, true);
  view.setFloat32(64, bs ? bs.center.y : NaN, true);
  view.setFloat32(68, bs ? bs.center.z : NaN, true);
  view.setFloat32(72, bs ? bs.radius : NaN, true);

  let offset = HEADER_BYTES;

  // Groups
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    view.setUint32(offset, g.start >>> 0, true);
    view.setUint32(offset + 4, g.count >>> 0, true);
    view.setInt32(offset + 8, g.materialIndex ?? 0, true);
    offset += 12;
  }

  // Index
  if (index) {
    view.setUint32(offset, indexCode, true);
    view.setUint32(offset + 4, indexBytes, true);
    offset += 8;
    u8.set(new Uint8Array(index.array.buffer, index.array.byteOffset, indexBytes), offset);
    offset += align4(indexBytes);
  }

  // Attributes
  for (let i = 0; i < encodedAttrs.length; i++) {
    const { nameBytes, attr, typeCode, byteLength } = encodedAttrs[i];
    view.setUint16(offset, nameBytes.length, true);
    view.setUint8(offset + 2, typeCode);
    view.setUint8(offset + 3, attr.itemSize);
    view.setUint8(offset + 4, attr.normalized ? 1 : 0);
    view.setUint32(offset + 5, 0, true); // reserved
    // Wait: 2 + 1 + 1 + 1 = 5 bytes; let's store byteLength at +8? No, we allocated align4(8 + nameBytes.length).
    // Let's pack: +0 u16 nameLen, +2 u8 typeCode, +3 u8 itemSize, +4 u32 byteLength, +8.. nameBytes (with normalized in bit 7 of itemSize? No, let's keep normalized at +3 high bit or +4).
    // Actually: +0 u16 nameLen, +2 u8 typeCode, +3 u8 flags (bit0=normalized, bits1..7=itemSize), +4 u32 byteLength -> exactly 8 bytes!
    view.setUint8(offset + 3, ((attr.itemSize & 0x7f) << 1) | (attr.normalized ? 1 : 0));
    view.setUint32(offset + 4, byteLength, true);
    u8.set(nameBytes, offset + 8);
    offset += align4(8 + nameBytes.length);
    u8.set(new Uint8Array(attr.array.buffer, attr.array.byteOffset, byteLength), offset);
    offset += align4(byteLength);
  }

  return buffer;
}

/**
 * Deserializes a PDG1 ArrayBuffer into a THREE.BufferGeometry using zero-copy TypedArray views.
 * @param {ArrayBuffer} buffer
 * @param {object} THREE
 */
export function deserializeGeometry(buffer, THREE) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < HEADER_BYTES) {
    throw new RangeError('PDG1: buffer too small');
  }
  if (buffer.byteLength > MAX_BUFFER_BYTES) {
    throw new RangeError(`PDG1: buffer exceeds limit (${buffer.byteLength} > ${MAX_BUFFER_BYTES})`);
  }
  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  if (magic !== MAGIC) throw new Error(`PDG1: invalid magic 0x${magic.toString(16)}`);
  const version = view.getUint32(4, true);
  if (version !== VERSION) throw new Error(`PDG1: unsupported version ${version}`);

  const hasIndex = (view.getUint32(8, true) & 1) !== 0;
  const vertexCount = view.getUint32(12, true);
  const indexCount = view.getUint32(16, true);
  const attrCount = view.getUint32(20, true);
  const groupCount = view.getUint32(24, true);
  if (vertexCount > MAX_VERTICES) throw new RangeError(`PDG1: vertexCount exceeds limit (${vertexCount})`);
  if (indexCount > MAX_INDICES) throw new RangeError(`PDG1: indexCount exceeds limit (${indexCount})`);
  if (attrCount > MAX_ATTRS) throw new RangeError(`PDG1: attrCount exceeds limit (${attrCount})`);
  if (groupCount > MAX_GROUPS) throw new RangeError(`PDG1: groupCount exceeds limit (${groupCount})`);
  const drStart = view.getUint32(28, true);
  const drCountRaw = view.getUint32(32, true);
  const drCount = drCountRaw === 0xffffffff ? Infinity : drCountRaw;

  let offset = HEADER_BYTES;
  if (offset + groupCount * 12 > buffer.byteLength) throw new RangeError('PDG1: groups out of bounds');

  const geo = new THREE.BufferGeometry();
  for (let i = 0; i < groupCount; i++) {
    geo.addGroup(
      view.getUint32(offset, true),
      view.getUint32(offset + 4, true),
      view.getInt32(offset + 8, true),
    );
    offset += 12;
  }

  if (hasIndex) {
    if (offset + 8 > buffer.byteLength) throw new RangeError('PDG1: index header out of bounds');
    const indexCode = view.getUint32(offset, true);
    const indexBytes = view.getUint32(offset + 4, true);
    offset += 8;
    if ((offset & 3) !== 0) throw new RangeError('PDG1: unaligned index offset');
    const Ctor = CODE_TO_CTOR[indexCode];
    if (!Ctor) throw new Error(`PDG1: invalid index type code ${indexCode}`);
    if (offset + indexBytes > buffer.byteLength) throw new RangeError('PDG1: index data out of bounds');
    if (indexBytes % Ctor.BYTES_PER_ELEMENT !== 0) throw new RangeError('PDG1: index byteLength misaligned');
    const arr = new Ctor(buffer, offset, indexBytes / Ctor.BYTES_PER_ELEMENT);
    if (arr.length !== indexCount) throw new RangeError('PDG1: index count mismatch');
    if (vertexCount > 0) {
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] >= vertexCount) throw new RangeError(`PDG1: index ${arr[i]} >= vertexCount ${vertexCount}`);
      }
    }
    geo.setIndex(new THREE.BufferAttribute(arr, 1));
    offset += align4(indexBytes);
  }

  const decoder = new TextDecoder();
  const seenAttrs = new Set();
  for (let i = 0; i < attrCount; i++) {
    if (offset + 8 > buffer.byteLength) throw new RangeError('PDG1: attr header out of bounds');
    const nameLen = view.getUint16(offset, true);
    const typeCode = view.getUint8(offset + 2);
    const packed = view.getUint8(offset + 3);
    const normalized = (packed & 1) !== 0;
    const itemSize = packed >>> 1;
    const byteLength = view.getUint32(offset + 4, true);
    const Ctor = CODE_TO_CTOR[typeCode];
    if (!Ctor) throw new Error(`PDG1: invalid attr type code ${typeCode}`);
    if (itemSize < 1 || itemSize > 16) throw new RangeError(`PDG1: invalid itemSize ${itemSize}`);
    if (offset + 8 + nameLen > buffer.byteLength) throw new RangeError('PDG1: attr name out of bounds');
    const name = decoder.decode(new Uint8Array(buffer, offset + 8, nameLen));
    if (!name || seenAttrs.has(name)) throw new Error(`PDG1: duplicate or empty attribute "${name}"`);
    seenAttrs.add(name);
    offset += align4(8 + nameLen);
    if ((offset & 3) !== 0) throw new RangeError('PDG1: unaligned attr offset');
    if (offset + byteLength > buffer.byteLength) throw new RangeError('PDG1: attr data out of bounds');
    if (byteLength % Ctor.BYTES_PER_ELEMENT !== 0) throw new RangeError('PDG1: attr byteLength misaligned');
    const arr = new Ctor(buffer, offset, byteLength / Ctor.BYTES_PER_ELEMENT);
    geo.setAttribute(name, new THREE.BufferAttribute(arr, itemSize, normalized));
    offset += align4(byteLength);
  }

  geo.setDrawRange(drStart, drCount);

  const minX = view.getFloat32(36, true);
  if (!Number.isNaN(minX)) {
    geo.boundingBox = new THREE.Box3(
      new THREE.Vector3(minX, view.getFloat32(40, true), view.getFloat32(44, true)),
      new THREE.Vector3(view.getFloat32(48, true), view.getFloat32(52, true), view.getFloat32(56, true)),
    );
  }
  const bsX = view.getFloat32(60, true);
  if (!Number.isNaN(bsX)) {
    geo.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(bsX, view.getFloat32(64, true), view.getFloat32(68, true)),
      view.getFloat32(72, true),
    );
  }

  return geo;
}

const finite = Number.isFinite;
const hexColor = value => typeof value === 'string' && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value);
const boolean = value => typeof value === 'boolean';
const rect = value => Array.isArray(value) && value.length === 4 && value.every(finite) &&
  value[0] < value[2] && value[1] < value[3];
const positive = value => finite(value) && value > 0;
const radius = value => finite(value) && value >= 0;
const detail = value => Number.isInteger(value) && value >= 0;
const points = value => {
  if (!Array.isArray(value) || value.length < 3 || !value.every(point =>
    Array.isArray(point) && (point.length === 3 || point.length === 4) && point.every(finite))) return false;
  const [[ox, oy, oz], ...rim] = value;
  return rim.slice(1).every(([px, py, pz], index) => {
    const [qx, qy, qz] = rim[index];
    const x = qx - ox, y = qy - oy, z = qz - oz;
    const u = px - ox, v = py - oy, w = pz - oz;
    return y * w !== z * v || z * u !== x * w || x * v !== y * u;
  });
};
const prismOptions = value => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.entries(value).every(([key, option]) =>
    (['k0', 'k1', 'rot'].includes(key) && finite(option)) || (['cap', 'bot'].includes(key) && boolean(option)));

const meshOperations = new Map([
  ['box', [[finite, finite, finite, finite, finite, finite, hexColor], [finite, finite, boolean],
    ([x0, y0, z0, x1, y1, z1]) => x0 < x1 && y0 < y1 && z0 < z1]],
  ['frust', [[finite, rect, finite, rect, hexColor], [finite, finite, boolean], ([bottom, , top]) => bottom < top]],
  ['prism', [[finite, finite, finite, finite, radius, radius, n => Number.isInteger(n) && n >= 3, hexColor],
    [prismOptions], ([, , bottom, top, r0, r1]) => bottom < top && (r0 > 0 || r1 > 0)]],
  ['cylX', [[finite, finite, finite, positive, positive, n => Number.isInteger(n) && n >= 3, hexColor],
    [finite, outer => outer === -1 || outer === 0 || outer === 1]]],
  ['lump', [[finite, finite, finite, positive, positive, positive, hexColor], [detail, finite, finite, finite]]],
  ['face', [[hexColor, points], [finite]]],
  ['front', [[finite, finite, finite, finite, finite, hexColor], []]],
]);

export function validatePrimitiveRecipe(name, parts) {
  if (!Array.isArray(parts) || parts.length === 0) throw new TypeError(`Empty model recipe for ${name}`);
  for (const [index, part] of parts.entries()) {
    if (!Array.isArray(part)) throw new TypeError(`Invalid primitive in ${name} part ${index + 1}`);
    const [operation, ...args] = part;
    const signature = meshOperations.get(operation);
    if (!signature) throw new TypeError(`Unknown primitive ${operation} in ${name} part ${index + 1}`);
    const [required, optional, validDimensions] = signature;
    if (args.length < required.length || args.length > required.length + optional.length ||
        !args.every((value, i) => (required[i] ?? optional[i - required.length])(value))) {
      throw new TypeError(`Invalid arguments for ${operation} in ${name} part ${index + 1}`);
    }
    if (validDimensions && !validDimensions(args)) {
      throw new TypeError(`Invalid dimensions for ${operation} in ${name} part ${index + 1}`);
    }
    if (operation === 'front' && (args[0] >= args[2] || args[1] >= args[3])) {
      throw new TypeError(`Invalid front face in ${name} part ${index + 1}`);
    }
  }
}

/**
 * Compile a model-local primitive recipe into the caller's mesh builder.
 * The domain registry owns the resulting shared model and its lifecycle.
 */
export class PrimitiveModelBuilder {
  constructor(MeshBuilder, createColor) {
    this.MeshBuilder = MeshBuilder;
    this.createColor = createColor;
  }

  build(name, parts) {
    validatePrimitiveRecipe(name, parts);
    const mesh = new this.MeshBuilder();
    for (const [operation, ...args] of parts) {
      const [required] = meshOperations.get(operation);
      const colorIndex = required.indexOf(hexColor);
      args[colorIndex] = this.createColor(args[colorIndex]);
      if (operation === 'front') {
        const [left, bottom, right, top, z, fill] = args;
        mesh.face(fill, [[left, bottom, z], [right, bottom, z], [right, top, z], [left, top, z]]);
      } else {
        mesh[operation](...args);
      }
    }
    return mesh;
  }
}

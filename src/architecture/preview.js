import { archInfillShape, architectureArchGeometry, balconyBracketShape, emitArchitecture, gableEndShape } from './generators.js';

/** Unbatched model geometry for authoring and composition. App owns actual landmark textures. */
export function buildArchitecturePreview(definition, THREE) {
  const parts = [];
  function add(name, material, geometry, { c, p, ry, rz, uvk } = {}) {
    if (ry !== undefined) geometry.rotateY(ry);
    if (rz !== undefined) geometry.rotateZ(rz);
    if (p) geometry.translate(...p);
    const uv = geometry.getAttribute('uv');
    if (uvk) {
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uvk[0], uv.getY(i) * uvk[1]);
    }
    if (geometry.index) geometry = geometry.toNonIndexed();
    const rgb = new THREE.Color(c ?? '#ffffff');
    const colors = new Float32Array(geometry.getAttribute('position').count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    let matrix = null;
    if (p || ry !== undefined || rz !== undefined) {
      const rotation = new THREE.Matrix4().makeRotationY(ry ?? 0);
      if (rz !== undefined) rotation.premultiply(new THREE.Matrix4().makeRotationZ(rz));
      matrix = rotation.setPosition(...(p ?? [0, 0, 0])).toArray();
    }
    parts.push({ name, material, geometry, matrix });
  }
  emitArchitecture(definition, {
    box(material, x0, x1, y0, y1, z0, z1, options) {
      const box = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
      add('block', material, box, { ...options, p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] });
    },
    cylinder(material, upper, lower, height, segments, options) {
      const cylinder = new THREE.CylinderGeometry(upper, lower, height, segments);
      cylinder.translate(0, height / 2, 0);
      add('round', material, cylinder, options);
    },
    panel(material, width, height, options) {
      const panel = new THREE.PlaneGeometry(width, height);
      panel.translate(0, height / 2, 0);
      add('rail', material, panel, options);
    },
    bracket(material, x, y, width, height, depth, { z = 0, ...options }) {
      const geometry = new THREE.ExtrudeGeometry(balconyBracketShape(THREE, depth, height), {
        depth: width, bevelEnabled: false, curveSegments: 8,
      });
      add('bracket', material, geometry, { ...options, p: [x + width / 2, y, z], ry: -Math.PI / 2 });
    },
    arch(material, p, x) {
      add('opening', material, architectureArchGeometry(THREE, p, x));
    },
    archedPanel(material, width, height, depth, options) {
      const shape = archInfillShape(new THREE.Shape(), width, height);
      add('arched-panel', material, new THREE.ExtrudeGeometry(shape, {
        depth, bevelEnabled: false, curveSegments: options.cs ?? 8,
      }), options);
    },
    roofSlab(material, width, height, depth, options) {
      const geometry = new THREE.BoxGeometry(width, height, depth).translate(0, height / 2, 0);
      add('roof-slab', material, geometry, options);
    },
    gableEnd(material, width, rise, depth, options) {
      const shape = gableEndShape(new THREE.Shape(), width, rise);
      add('gable-end', material, new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 }), options);
    },
  });
  return parts;
}

export function transformArchitectureGeometry(source, THREE, matrix, reflected) {
  const geometry = source.clone();
  if (matrix) {
    geometry.applyMatrix4(new THREE.Matrix4().fromArray(matrix));
    if (!geometry.getAttribute('position').array.every(Number.isFinite)) {
      throw new RangeError('Architectural component positions exceed Float32 bounds');
    }
  }
  if (reflected) {
    // Non-indexed geometry: swap the final two vertices, including UVs and colors.
    for (const { array, itemSize } of Object.values(geometry.attributes)) {
      for (let i = 0; i < array.length; i += 3 * itemSize) {
        for (let axis = 0; axis < itemSize; axis++) {
          const b = i + itemSize + axis, c = b + itemSize;
          const value = array[b];
          array[b] = array[c];
          array[c] = value;
        }
      }
    }
  }
  return geometry;
}

export function mergeArchitectureGeometry(parts, THREE) {
  const geometry = new THREE.BufferGeometry();
  for (const [name, { itemSize }] of Object.entries(parts[0].attributes)) {
    const arrays = parts.map(part => part.getAttribute(name).array);
    const combined = new Float32Array(arrays.reduce((length, part) => length + part.length, 0));
    let offset = 0;
    for (const array of arrays) {
      combined.set(array, offset);
      offset += array.length;
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(combined, itemSize));
  }
  return geometry;
}

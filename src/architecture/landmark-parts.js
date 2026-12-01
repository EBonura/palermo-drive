import * as THREE from 'three';
import { entries } from '../engine/assets/compiled.js';
import { modelParameters, resolveModel } from '../geometry/composition-schema.js';
import { archShape, bx, cyl, extrude, mul, panel, roofPartSink, rotY, tr } from '../lmc-kit.js';
import { balconyBracketShape, emitArchitecture } from './generators.js';

// The asset compiler validates these immutable definitions before generating the runtime module.
const resolvedParts = new Map();
export function landmarkPart(id, variant) {
  const key = variant === undefined ? id : id + ':' + variant;
  if (resolvedParts.has(key)) return resolvedParts.get(key);
  const entry = entries.find(({ definition }) => definition.id === id);
  if (!entry) throw new RangeError('Unknown architectural landmark asset ' + id);
  const { definition } = entry;
  let model = definition;
  if (variant !== undefined) {
    const overrides = definition.variants?.[variant];
    if (!overrides) throw new RangeError('Unknown architectural variant ' + key);
    model = { ...definition, ...overrides };
  }
  if (model.parameters !== undefined) {
    const fail = (field, message) => { throw new TypeError(`${entry.source}: ${key}.${field}: ${message}`); };
    model = resolveModel(model, modelParameters(model, {}, fail), fail);
  }
  resolvedParts.set(key, Object.freeze(model));
  return model;
}

const materialKeys = Object.fromEntries(entries
  .filter(({ definition }) => definition.generator === 'architectural-material')
  .map(({ definition }) => [definition.id, definition.key]));

export const landmarkMaterial = id => materialKeys[id];

export function landmarkColumnRow(layout, name) {
  const row = layout.components.find(group => group.name === name);
  if (!row) throw new RangeError('Unknown row ' + name + ' on architectural layout ' + layout.id);
  return row;
}

// Stay in the landmark kit's world-space material bins to preserve UVs, welding and disposal.
export function landmarkPartSink(frame, { localPanels = false } = {}) {
  return {
    box(material, x0, x1, y0, y1, z0, z1, options) {
      bx(materialKeys[material], frame, x0, x1, y0, y1, z0, z1, options);
    },
    cylinder(material, upper, lower, height, segments, options) {
      cyl(materialKeys[material], upper, lower, height, segments, { M: frame, ...options });
    },
    bracket(material, x, y, width, height, depth, { z = 0, ...options }) {
      const shape = balconyBracketShape(THREE, depth, height);
      extrude(materialKeys[material], shape, width, { M: frame, p: [x + width / 2, y, z], ry: -Math.PI / 2, ...options });
    },
    panel(material, width, height, { p, ry, uvk }) {
      if (localPanels) {
        panel(materialKeys[material], width, height, { M: frame, p, ry, uvk });
      } else {
        const placement = tr(...p);
        panel(materialKeys[material], width, height, { M: mul(frame, ry === undefined ? placement : mul(placement, rotY(ry))), uvk });
      }
    },
  };
}

export function emitColumnRow(group, sink) {
  for (const column of group.components) {
    emitArchitecture(landmarkPart(column.asset), sink, column.transform.translation[0]);
  }
}

export function emitMoulding(definition, frame, left, right, frontOffset) {
  emitArchitecture(definition, landmarkPartSink(frame), 0, { left, right, frontOffset });
}

export function emitLandmarkGable(definition, frame) {
  emitArchitecture(definition, roofPartSink(frame, landmarkMaterial));
}

export function emitLandmarkInfill(definition, frame, x = 0, placement) {
  emitArchitecture(definition, {
    archedPanel(material, width, height, depth, options) {
      extrude(landmarkMaterial(material), archShape(width, height), depth, { M: frame, ...options });
    },
  }, x, placement);
}

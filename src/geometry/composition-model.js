import { PrimitiveModelBuilder } from './primitive-model.js';
import { architecturalCollisionFootprint } from '../architecture/footprints.js';
import { isArchitectureGenerator } from '../architecture/generators.js';
import { buildArchitecturePreview, mergeArchitectureGeometry, transformArchitectureGeometry } from '../architecture/preview.js';
import { linkArchitectureMaterials } from '../architecture/schema.js';
import {
  MAX_COMPONENT_COUNT, MAX_COMPONENT_DEPTH, modelParameters, resolveModel, validateResolvedModel,
} from './composition-schema.js';
import {
  anchorMatrix, identity, localMatrix, mirrorMatrix, multiplyMatrices, origin, repeatMatrix, transformPoint,
} from './model-transform.js';

const noAnchors = Object.freeze({});
const MAX_PRIMITIVE_CACHE = 128;
const MAX_FLOAT32 = 3.4028234663852886e38;

function appendTriangles(target, source, m, flipped) {
  const { p, c } = source;
  for (let triangle = 0; triangle < p.length; triangle += 9) {
    for (let vertex = 0; vertex < 3; vertex++) {
      const i = triangle + 3 * (flipped && vertex ? 3 - vertex : vertex);
      if (m === identity) target.p.push(p[i], p[i + 1], p[i + 2]);
      else {
        const x = p[i], y = p[i + 1], z = p[i + 2];
        target.p.push(
          m[12] + m[0] * x + m[4] * y + m[8] * z,
          m[13] + m[1] * x + m[5] * y + m[9] * z,
          m[14] + m[2] * x + m[6] * y + m[10] * z,
        );
      }
      target.c.push(c[i], c[i + 1], c[i + 2]);
    }
  }
}

function createGeometry(builder) {
  for (const axis of builder.p) {
    if (!Number.isFinite(axis) || Math.abs(axis) > MAX_FLOAT32) throw new RangeError('Component positions exceed Float32 bounds');
  }
  // Compute normals on the final Float32 positions. This preserves the flat
  // shading of the primitive writer after nonuniform scale and reflection.
  const geometry = builder.geo();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function fullBatches(builders) {
  return [...builders].map(([material, builder]) => ({ material, geometry: createGeometry(builder) }));
}

function includeBounds(node, bounds) {
  if (!node.worldBounds) {
    node.worldBounds = { min: [...bounds.min], max: [...bounds.max] };
    return;
  }
  for (let i = 0; i < 3; i++) {
    node.worldBounds.min[i] = Math.min(node.worldBounds.min[i], bounds.min[i]);
    node.worldBounds.max[i] = Math.max(node.worldBounds.max[i], bounds.max[i]);
  }
}

function describe(name, definition, node, anchors, local, world) {
  const pivot = node?.transform?.pivot ?? origin;
  const worldAnchors = Object.fromEntries(Object.entries(anchors).map(([key, point]) => [key, transformPoint(world, point)]));
  return {
    name, asset: definition?.id, variant: node?.variant, localMatrix: local, worldMatrix: world,
    pivot, worldPivot: transformPoint(world, pivot), anchors, worldAnchors, worldBounds: null, children: [],
  };
}

/**
 * Assemble reusable triangle soup before it reaches the scene graph. The
 * static result is shared by this builder. Diagnostics own fresh geometries.
 */
export class CompositionModelBuilder {
  #primitives;
  #raw = new Map();
  #defaults = new WeakMap();
  #assemblies = new WeakMap();
  #architecture;

  constructor(MeshBuilder, color, registry) {
    this.MeshBuilder = MeshBuilder;
    this.#primitives = new PrimitiveModelBuilder(MeshBuilder, color);
    this.registry = registry;
    this.three = MeshBuilder.three;
  }

  #model(definition, overrides) {
    if (overrides === undefined && this.#defaults.has(definition)) return this.#defaults.get(definition);
    const fail = (field, message) => { throw new TypeError(`asset ${definition.id}, ${field}: ${message}`); };
    const parameters = modelParameters(definition, overrides === undefined ? {} : overrides, fail);
    const model = resolveModel(definition, parameters, fail);
    validateResolvedModel(model, parameters, fail);
    if (overrides !== undefined && isArchitectureGenerator(model.generator)) {
      linkArchitectureMaterials(model, id => this.registry.get(id), fail);
    }
    const result = { model, parameters };
    if (overrides === undefined) this.#defaults.set(definition, result);
    return result;
  }

  #primitive(id, recipe, stats) {
    const key = JSON.stringify(recipe);
    let raw = this.#raw.get(key);
    if (raw) {
      if (stats) stats.cacheHits++;
      return raw;
    }
    if (stats) stats.cacheMisses++;
    raw = this.#primitives.build(id, recipe);
    if (this.#raw.size >= MAX_PRIMITIVE_CACHE) this.#raw.delete(this.#raw.keys().next().value);
    this.#raw.set(key, raw);
    return raw;
  }

  build(definition, { diagnostics = false, parameters } = {}) {
    const reusable = !diagnostics && parameters === undefined;
    if (reusable && this.#assemblies.has(definition)) return this.#assemblies.get(definition);
    const root = this.#model(definition, parameters);
    const stats = diagnostics ? { cacheHits: 0, cacheMisses: 0, componentCount: 0, primitiveCount: 0 } : null;
    const tree = diagnostics ? describe(definition.id, definition, null, root.model.anchors ?? noAnchors, identity, identity) : null;
    const staticBuilders = new Map(), movable = [];
    let architectureFrames;
    let componentCount = 0;

    const batches = frame => {
      const result = fullBatches(frame);
      const groups = architectureFrames?.get(frame);
      if (!groups) return result;
      for (const [material, parts] of groups) {
        const geometry = parts.length === 1 ? parts[0] : mergeArchitectureGeometry(parts, this.three);
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();
        result.push({ material, geometry });
      }
      return result;
    };

    const emitArchitectureModel = (model, override, frame, matrix, flipped, diagram, world, worldFlipped) => {
      if (diagram) diagram.collisionFootprint = architecturalCollisionFootprint(model);
      this.#architecture ??= new WeakMap();
      let raw = this.#architecture.get(model);
      if (stats) stats[raw ? 'cacheHits' : 'cacheMisses']++;
      if (!raw) {
        if (!this.three) throw new TypeError('Architectural composition requires the Three-backed mesh builder');
        raw = buildArchitecturePreview(model, this.three);
        this.#architecture.set(model, raw);
      }
      architectureFrames ??= new WeakMap();
      let frameParts = architectureFrames.get(frame);
      if (!frameParts) architectureFrames.set(frame, frameParts = new Map());
      for (const [i, part] of raw.entries()) {
        const material = override ?? part.material;
        let output = frameParts.get(material);
        if (!output) frameParts.set(material, output = []);
        output.push(transformArchitectureGeometry(part.geometry, this.three, matrix === identity ? null : matrix, flipped));
        if (diagram) {
          stats.primitiveCount++;
          const local = part.matrix ?? identity;
          const node = describe(part.name + '-' + (i + 1), null, null, noAnchors, local, multiplyMatrices(world, local));
          const geometry = transformArchitectureGeometry(part.geometry, this.three, world === identity ? null : world, worldFlipped);
          geometry.computeBoundingBox();
          geometry.computeBoundingSphere();
          node.material = material;
          node.geometry = geometry;
          includeBounds(node, { min: geometry.boundingBox.min.toArray(), max: geometry.boundingBox.max.toArray() });
          includeBounds(diagram, node.worldBounds);
          diagram.children.push(node);
        }
      }
    };

    const emit = (recipe, id, material, frame, matrix, flipped, diagram, world, worldFlipped) => {
      const raw = this.#primitive(id, recipe, stats);
      let output = frame.get(material);
      if (!output) frame.set(material, output = new this.MeshBuilder());
      appendTriangles(output, raw, matrix, flipped);
      if (diagram) {
        stats.primitiveCount++;
        const copy = new this.MeshBuilder();
        appendTriangles(copy, raw, world, worldFlipped);
        const geometry = createGeometry(copy);
        diagram.material = material;
        diagram.geometry = geometry;
        includeBounds(diagram, {
          min: geometry.boundingBox.min.toArray(),
          max: geometry.boundingBox.max.toArray(),
        });
      }
    };

    const visit = (nodes, context, parent, depth, diagram) => {
      if (depth > MAX_COMPONENT_DEPTH) throw new RangeError('Component composition exceeds the depth limit');
      for (const [index, node] of nodes.entries()) {
        if (node.when && !Object.is(context.parameters[node.when.parameter], node.when.equals)) continue;
        let referenced, childContext = context;
        if (node.asset !== undefined) {
          referenced = this.registry.get(node.asset, node.variant);
          if (!['component', 'prop'].includes(referenced.category)) throw new TypeError('Expected a model asset: ' + node.asset);
          childContext = this.#model(referenced, node.parameters);
        }
        const source = referenced ? childContext.model : node;
        const anchors = source.anchors && node.anchors && source !== node
          ? { ...source.anchors, ...node.anchors } : node.anchors ?? source.anchors ?? noAnchors;
        const material = node.material ?? source.material ?? parent.material;
        if (node.material !== undefined && this.registry.get(node.material).category !== 'material') {
          throw new TypeError('Expected a material asset: ' + node.material);
        }
        let matrix = localMatrix(node.transform);
        if (node.attach) {
          const a = node.attach;
          if (!Object.prototype.hasOwnProperty.call(parent.anchors, a.parent) || !Object.prototype.hasOwnProperty.call(anchors, a.self)) {
            throw new RangeError('Unknown component attachment anchor: ' + a.parent + '/' + a.self);
          }
          matrix = anchorMatrix(matrix, parent.anchors[a.parent], anchors[a.self], node.transform?.translation);
        }
        const negativeScale = node.transform?.scale?.reduce((flipped, value) => flipped !== (value < 0), false) ?? false;
        const count = node.repeat?.count ?? 1;
        for (let repeat = 0; repeat < count; repeat++) {
          const repeated = repeatMatrix(matrix, node.repeat?.step, repeat);
          const copies = node.mirror ? 2 : 1;
          for (let mirror = 0; mirror < copies; mirror++) {
            if (++componentCount > MAX_COMPONENT_COUNT) throw new RangeError('Component composition exceeds the node limit');
            const local = mirror ? mirrorMatrix(repeated, node.mirror) : repeated;
            const localFlipped = negativeScale !== Boolean(mirror);
            const worldFlipped = parent.worldFlipped !== localFlipped;
            let relative = multiplyMatrices(parent.relative, local);
            const world = parent.owner === null ? relative : multiplyMatrices(parent.world, local);
            let relativeFlipped = parent.relativeFlipped !== localFlipped;
            let frame = parent.frame, owner = parent.owner;
            const name = diagram || node.movable ? (node.name ?? node.asset ?? 'component-' + (index + 1)) +
              (count > 1 ? '-' + (repeat + 1) : '') + (mirror ? '-mirrored' : '') : null;
            const child = diagram ? describe(name, referenced, node, anchors, local, world) : null;
            if (node.movable) {
              const parentOwner = owner;
              owner = movable.length;
              frame = new Map();
              movable.push({ name, parent: parentOwner, matrix: relative, worldMatrix: world,
                pivot: node.transform?.pivot ?? origin, anchors, builders: frame });
              relative = identity;
              relativeFlipped = false;
            }
            if (source.geometry) {
              emit(source.geometry, source.id ?? context.model.id, material, frame, relative, relativeFlipped, child, world, worldFlipped);
            } else if (referenced && isArchitectureGenerator(source.generator)) {
              emitArchitectureModel(source, node.material, frame, relative, relativeFlipped, child, world, worldFlipped);
            } else {
              visit(source.components, childContext, { material, anchors, frame, owner, relative, world,
                relativeFlipped, worldFlipped }, depth + 1, child);
            }
            if (diagram) {
              diagram.children.push(child);
              if (child.worldBounds) includeBounds(diagram, child.worldBounds);
            }
          }
        }
      }
    };

    const material = root.model.material ?? null;
    if (isArchitectureGenerator(root.model.generator)) {
      emitArchitectureModel(root.model, null, staticBuilders, identity, false, tree, identity, false);
    } else if (root.model.geometry) {
      emit(root.model.geometry, definition.id, material, staticBuilders, identity, false, tree, identity, false);
    } else {
      visit(root.model.components, root, { material, anchors: root.model.anchors ?? noAnchors, frame: staticBuilders,
        owner: null, relative: identity, world: identity, relativeFlipped: false, worldFlipped: false }, 1, tree);
    }
    const result = {
      batches: batches(staticBuilders),
      movable: movable.map(({ builders, ...part }) => ({ ...part, batches: batches(builders) })),
    };
    if (diagnostics) {
      stats.componentCount = componentCount;
      result.stats = stats;
      result.tree = tree;
    }
    if (reusable) this.#assemblies.set(definition, result);
    return result;
  }
}

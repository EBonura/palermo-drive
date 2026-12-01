import { validatePrimitiveRecipe } from './primitive-model.js';
import { isArchitectureGenerator } from '../architecture/generators.js';
import { linkArchitectureMaterials, validateArchitecture } from '../architecture/schema.js';

export const MAX_COMPONENT_DEPTH = 32;
export const MAX_COMPONENT_COUNT = 10000;
const MAX_REPEAT = 256;
const namePattern = /^[a-z][a-z0-9_-]*$/i;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const scalar = value => Number.isFinite(value) || typeof value === 'boolean' || typeof value === 'string';
const vector = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
const name = value => typeof value === 'string' && namePattern.test(value);

function fields(value, allowed, field, fail) {
  if (!record(value)) fail(field, 'expected an object');
  for (const key of Object.keys(value)) if (!allowed.includes(key)) fail(field + '.' + key, 'unknown field');
}

function substitute(value, parameters, field, fail, depth = 0) {
  if (depth > 4 * MAX_COMPONENT_DEPTH) fail(field, 'configuration nested too deeply');
  if (record(value)) {
    if (typeof value.param === 'string') {
      if (Object.keys(value).length !== 1 || !Object.prototype.hasOwnProperty.call(parameters, value.param)) {
        fail(field, 'expected a declared parameter reference');
      }
      return parameters[value.param];
    }
    return Object.fromEntries(Object.entries(value).map(([key, child]) =>
      [key, substitute(child, parameters, field + '.' + key, fail, depth + 1)]));
  }
  if (Array.isArray(value)) {
    return value.map((child, index) => substitute(child, parameters, field + '.' + index, fail, depth + 1));
  }
  return value;
}

export function modelParameters(definition, overrides, fail) {
  const defaults = definition.parameters === undefined ? {} : definition.parameters;
  if (!record(defaults)) fail('parameters', 'expected named scalar defaults');
  for (const [key, value] of Object.entries(defaults)) {
    if (!name(key) || !scalar(value)) fail('parameters.' + key, 'expected a finite number, boolean or string');
  }
  if (!record(overrides)) fail('parameters', 'expected named overrides');
  for (const [key, value] of Object.entries(overrides)) {
    if (!Object.prototype.hasOwnProperty.call(defaults, key) || !scalar(value) || typeof value !== typeof defaults[key]) {
      fail('parameters.' + key, 'expected a declared parameter and matching scalar type');
    }
  }
  return { ...defaults, ...overrides };
}

export function resolveModel(definition, parameters, fail) {
  if (definition.parameters === undefined) return definition;
  const resolved = { ...definition };
  for (const field of ['geometry', 'components', 'anchors', 'profile']) {
    if (Object.prototype.hasOwnProperty.call(resolved, field)) resolved[field] = substitute(resolved[field], parameters, field, fail);
  }
  return resolved;
}

function validateAnchors(anchors, field, fail) {
  if (anchors === undefined) return;
  if (!record(anchors)) fail(field, 'expected named anchor points');
  for (const [key, point] of Object.entries(anchors)) {
    if (!name(key) || !vector(point)) fail(field + '.' + key, 'expected a named finite [x,y,z] point');
  }
}

function validateRecipe(definition, geometry, field, fail) {
  try { validatePrimitiveRecipe(definition.id, geometry); } catch (error) { fail(field, error.message); }
}

function validateDependency(id, definition, field, fail) {
  if (typeof id !== 'string' || !definition.dependencies?.includes(id)) {
    fail(field, 'expected a declared asset dependency');
  }
}

const sources = ['asset', 'geometry', 'components'];
const nodeFields = [
  ...sources, 'name', 'variant', 'parameters', 'transform', 'anchors', 'attach',
  'repeat', 'mirror', 'when', 'movable', 'material',
];

export function validateResolvedModel(definition, parameters, fail) {
  validateAnchors(definition.anchors, 'anchors', fail);
  if (isArchitectureGenerator(definition.generator)) {
    validateArchitecture(definition, fail);
    return;
  }
  if (definition.landmarkLayout !== undefined) validateLandmarkLayout(definition, fail);
  if (definition.generator === 'primitive') {
    if (definition.components !== undefined) fail('components', 'expected a composition generator');
    validateRecipe(definition, definition.geometry, 'geometry', fail);
    return;
  }
  if (definition.generator !== 'composition') fail('generator', 'expected primitive or composition');
  if (definition.geometry !== undefined) fail('geometry', 'expected components for a composition');
  let count = 0;
  const visit = (nodes, field, ancestors) => {
    if (!Array.isArray(nodes) || !nodes.length || ancestors > MAX_COMPONENT_DEPTH) {
      fail(field, 'expected a nonempty component array within the depth limit');
    }
    const names = new Set();
    for (const [index, node] of nodes.entries()) {
      const key = field + '.' + index;
      fields(node, nodeFields, key, fail);
      if (++count > MAX_COMPONENT_COUNT) fail(key, 'too many components');
      if (sources.filter(source => Object.prototype.hasOwnProperty.call(node, source)).length !== 1) {
        fail(key, 'expected exactly one geometry, asset or components source');
      }
      if (node.name !== undefined) {
        if (!name(node.name) || names.has(node.name)) fail(key + '.name', 'expected a unique component name among siblings');
        names.add(node.name);
      }
      if (node.asset !== undefined) validateDependency(node.asset, definition, key + '.asset', fail);
      else if (node.variant !== undefined || node.parameters !== undefined) fail(key, 'variant and parameters require an asset reference');
      if (node.parameters !== undefined && !record(node.parameters)) fail(key + '.parameters', 'expected named overrides');
      if (node.variant !== undefined && (typeof node.variant !== 'string' || !node.variant)) {
        fail(key + '.variant', 'expected a variant identifier');
      }
      if (node.material !== undefined) validateDependency(node.material, definition, key + '.material', fail);
      if (node.geometry !== undefined) validateRecipe(definition, node.geometry, key + '.geometry', fail);
      if (node.components !== undefined) visit(node.components, key + '.components', ancestors + 1);
      validateAnchors(node.anchors, key + '.anchors', fail);
      if (node.transform !== undefined) {
        fields(node.transform, ['translation', 'rotation', 'scale', 'pivot'], key + '.transform', fail);
        for (const [property, value] of Object.entries(node.transform)) {
          if (!vector(value) || (property === 'scale' && value.includes(0))) {
            fail(key + '.transform.' + property, 'expected a finite [x,y,z] vector with nonzero scale factors');
          }
        }
      }
      if (node.attach !== undefined) {
        fields(node.attach, ['parent', 'self'], key + '.attach', fail);
        for (const property of ['parent', 'self']) {
          if (!name(node.attach[property])) fail(key + '.attach.' + property, 'expected an anchor name');
        }
      }
      if (node.repeat !== undefined) {
        fields(node.repeat, ['count', 'step'], key + '.repeat', fail);
        if (!Number.isInteger(node.repeat.count) || node.repeat.count < 1 || node.repeat.count > MAX_REPEAT) {
          fail(key + '.repeat.count', 'expected an integer between 1 and ' + MAX_REPEAT);
        }
        if (!vector(node.repeat.step)) fail(key + '.repeat.step', 'expected a finite [x,y,z] vector');
      }
      if (node.mirror !== undefined && !['x', 'y', 'z'].includes(node.mirror)) {
        fail(key + '.mirror', 'expected the x, y or z axis');
      }
      if (node.movable !== undefined && typeof node.movable !== 'boolean') fail(key + '.movable', 'expected a boolean');
      if (node.when !== undefined) {
        fields(node.when, ['parameter', 'equals'], key + '.when', fail);
        const { parameter, equals } = node.when;
        if (!name(parameter) || !Object.prototype.hasOwnProperty.call(parameters, parameter) || !scalar(equals) ||
            typeof equals !== typeof parameters[parameter]) fail(key + '.when', 'expected a declared parameter and matching scalar');
      }
    }
  };
  visit(definition.components, 'components', 1);
}

export function validateModel(definition, fail) {
  const parameters = modelParameters(definition, {}, fail);
  validateResolvedModel(resolveModel(definition, parameters, fail), parameters, fail);
}

export function validateModelReferences(definition, get, fail) {
  const parameters = modelParameters(definition, {}, fail);
  const resolved = resolveModel(definition, parameters, fail);
  if (isArchitectureGenerator(resolved.generator)) {
    linkArchitectureMaterials(resolved, get, fail);
    return;
  }
  if (resolved.generator !== 'composition') return;
  let total = 0;
  const visit = (nodes, field, parentAnchors, depth, copies) => {
    if (depth > MAX_COMPONENT_DEPTH) fail(field, 'component composition exceeds the depth limit');
    for (const [index, node] of nodes.entries()) {
      const key = field + '.' + index;
      const instances = copies * (node.repeat?.count ?? 1) * (node.mirror ? 2 : 1);
      total += instances;
      if (total > MAX_COMPONENT_COUNT) fail(key, 'component composition exceeds the node limit');
      let referenced, childModel;
      if (node.asset !== undefined) {
        try { referenced = get(node.asset, node.variant); } catch (error) { fail(key + '.asset', error.message); }
        if (!['component', 'prop'].includes(referenced.category)) fail(key + '.asset', 'expected a model asset');
        if (referenced.generator === 'seeded-waste') fail(key + '.asset', 'seeded waste must be built as a standalone prop');
        if (referenced.generator === 'vegetation') fail(key + '.asset', 'vegetation must be built as a standalone prop');
        if (referenced.generator === 'decorated-prop') fail(key + '.asset', 'decorated props must be built as standalone props');
        const nestedFail = (field, message) => fail(key + '.' + field, message);
        const values = modelParameters(referenced, node.parameters ?? {}, nestedFail);
        childModel = resolveModel(referenced, values, nestedFail);
        if (node.parameters !== undefined) {
          validateResolvedModel(childModel, values, nestedFail);
          if (isArchitectureGenerator(childModel.generator)) linkArchitectureMaterials(childModel, get, nestedFail);
        }
        if (definition.landmarkLayout === 'column-rows' && childModel.generator !== 'column') {
          fail(key + '.asset', 'expected a column generator in a landmark column row');
        }
      }
      if (node.material !== undefined && get(node.material).category !== 'material') {
        fail(key + '.material', 'expected a material dependency');
      }
      const anchors = { ...childModel?.anchors, ...node.anchors };
      if (node.attach) {
        if (!Object.prototype.hasOwnProperty.call(parentAnchors, node.attach.parent)) fail(key + '.attach.parent', 'unknown parent anchor');
        if (!Object.prototype.hasOwnProperty.call(anchors, node.attach.self)) fail(key + '.attach.self', 'unknown component anchor');
      }
      const children = childModel?.components ?? node.components;
      if (children) visit(children, key + '.components', anchors, depth + 1, instances);
    }
  };
  visit(resolved.components, 'components', resolved.anchors ?? {}, 1, 1);
}

function validateLandmarkLayout(definition, fail) {
  if (definition.landmarkLayout !== 'column-rows' || definition.generator !== 'composition' ||
    definition.parameters !== undefined || definition.anchors !== undefined || definition.material !== undefined) {
    fail('landmarkLayout', 'expected a column-rows composition with untransformed groups');
  }
  if (!Array.isArray(definition.components) || !definition.components.length) fail('components', 'expected column row groups');
  for (const [i, group] of definition.components.entries()) {
    const path = 'components.' + i;
    fields(group, ['name', 'components'], path, fail);
    if (!name(group.name) || !Array.isArray(group.components) || !group.components.length) {
      fail(path, 'expected a named group of columns');
    }
    for (const [j, column] of group.components.entries()) {
      const leaf = path + '.components.' + j;
      fields(column, ['name', 'asset', 'transform'], leaf, fail);
      fields(column.transform, ['translation'], leaf + '.transform', fail);
      const t = column.transform.translation;
      if (typeof column.asset !== 'string' || !vector(t) || t[1] !== 0 || t[2] !== 0) {
        fail(leaf, 'expected a column reference with X-only translation');
      }
    }
  }
}

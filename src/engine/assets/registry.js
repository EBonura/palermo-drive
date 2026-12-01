import { isRecord } from './validation.js';

const identifier = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/;
const isId = value => typeof value === 'string' && identifier.test(value);
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const compiledDefinitions = new WeakSet();

/** Compiled modules own their literals. External authoring inputs remain caller-owned. */
export function freezeCompiledEntries(entries) {
  function freeze(value) {
    if (value && typeof value === 'object') {
      for (const child of Object.values(value)) freeze(child);
      Object.freeze(value);
    }
  }
  freeze(entries);
  for (const { definition } of entries) compiledDefinitions.add(definition);
  return entries;
}

function immutableCopy(value) {
  if (Array.isArray(value)) return Object.freeze(value.map(immutableCopy));
  if (isRecord(value)) return Object.freeze(Object.fromEntries(
    Object.entries(value).map(([key, child]) => [key, immutableCopy(child)])));
  return value;
}

/**
 * Register a complete set of definitions before constructing runtime resources.
 * Category validators receive the resolved definition and a field error reporter.
 */
export class AssetRegistry {
  #assets = new Map();
  #variants = new Map();
  #sources = new Map();

  constructor(entries, validators) {
    const report = (source, id) => (field, message) => {
      throw new TypeError(`${source}: asset ${id ?? '<unknown>'}, ${field}: ${message}`);
    };
    for (const { definition, source } of entries) {
      const fail = report(source, definition?.id);
      if (!isRecord(definition)) fail('definition', 'expected an object');
      if (definition.schemaVersion !== 1) fail('schemaVersion', 'expected version 1');
      if (!isId(definition.id)) fail('id', 'expected a lowercase asset identifier');
      if (this.#assets.has(definition.id)) fail('id', `already defined in ${this.#sources.get(definition.id)}`);
      if (!isId(definition.category) || !own(validators, definition.category)) fail('category', 'unknown category');
      if (!isId(definition.generator)) fail('generator', 'expected a generator identifier');
      const dependencies = definition.dependencies ?? [];
      if (!Array.isArray(dependencies) || !dependencies.every(isId) || new Set(dependencies).size !== dependencies.length) {
        fail('dependencies', 'expected unique asset identifiers');
      }
      const { variants = {}, ...base } = definition;
      const store = compiledDefinitions.has(definition) ? Object.freeze : immutableCopy;
      if (!isRecord(variants)) fail('variants', 'expected an object');
      const validate = validators[base.category];
      validate(base, fail);
      const resolved = new Map();
      for (const [id, overrides] of Object.entries(variants)) {
        if (!isId(id) || !isRecord(overrides) || Object.keys(overrides).some(key =>
          ['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'variants'].includes(key) || !own(base, key))) {
          fail(`variants.${id}`, 'expected overrides of existing category fields');
        }
        const variant = { ...base, ...overrides };
        validate(variant, (field, message) => fail(`variants.${id}.${field}`, message));
        resolved.set(id, store(variant));
      }
      this.#assets.set(base.id, compiledDefinitions.has(definition) && !definition.variants ? definition : store(base));
      this.#variants.set(base.id, resolved);
      this.#sources.set(base.id, source);
    }
    const checked = new Set(), active = new Set();
    const visit = id => {
      if (checked.has(id)) return;
      active.add(id);
      for (const dependency of this.#assets.get(id).dependencies ?? []) {
        const fail = report(this.#sources.get(id), id);
        if (!this.#assets.has(dependency)) fail('dependencies', `unknown asset ${dependency}`);
        if (active.has(dependency)) fail('dependencies', `cycle through ${[...active, dependency].join(' -> ')}`);
        visit(dependency);
      }
      active.delete(id);
      checked.add(id);
    };
    for (const id of this.#assets.keys()) visit(id);
    for (const [id, asset] of this.#assets) {
      const link = validators[asset.category].references;
      if (!link) continue;
      const fail = report(this.#sources.get(id), id), get = (id, variant) => this.get(id, variant);
      link(asset, get, fail);
      for (const [variant, definition] of this.#variants.get(id)) {
        link(definition, get, (field, message) => fail(`variants.${variant}.${field}`, message));
      }
    }
  }

  has(id) { return this.#assets.has(id); }
  get(id, variant) {
    if (!this.has(id)) throw new RangeError(`Unknown asset ${id}`);
    if (variant === undefined) return this.#assets.get(id);
    const resolved = this.#variants.get(id).get(variant);
    if (!resolved) throw new RangeError(`Unknown variant ${variant} for asset ${id}`);
    return resolved;
  }
  byCategory(category) { return [...this.#assets.values()].filter(asset => asset.category === category); }
}

/** Dispatch validated definitions. Generators hand resource ownership to their caller. */
export class AssetFactory {
  #registry;
  #generators;

  constructor(registry, generators) {
    this.#registry = registry;
    this.#generators = new Map(Object.entries(generators));
    for (const [id, generator] of this.#generators) {
      if (!isId(id) || typeof generator !== 'function') throw new TypeError(`Invalid asset generator ${id}`);
    }
  }

  create(id, variant) {
    const definition = this.#registry.get(id, variant);
    const generate = this.#generators.get(definition.generator);
    if (!generate) throw new RangeError(`Unknown generator ${definition.generator} for asset ${id}`);
    return generate(definition);
  }
}

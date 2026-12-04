import { hasOwn as own, isRecord } from './validation.js';

const identifier = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/;
const isId = value => typeof value === 'string' && identifier.test(value);
const compiledDefinitions = new WeakSet();
const compiledCatalogs = new WeakSet();

/** Freeze the compiler's validated output. Authoring inputs remain caller-owned. */
export function freezeCompiledEntries(entries) {
  function freeze(value) {
    if (value && typeof value === 'object') {
      for (const child of Array.isArray(value) ? value : Object.values(value)) freeze(child);
      Object.freeze(value);
    }
  }
  freeze(entries);
  for (const { definition } of entries) compiledDefinitions.add(definition);
  compiledCatalogs.add(entries);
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
 * Only the exact compiler-emitted catalog can omit the category validators.
 */
export class AssetRegistry {
  #assets = new Map();
  #variants = new Map();

  constructor(entries, validators) {
    if (!validators && !compiledCatalogs.has(entries)) throw new TypeError('Authoring asset definitions require validators');
    const sources = validators && new Map();
    const report = (source, id) => (field, message) => {
      throw new TypeError(`${source}: asset ${id ?? '<unknown>'}, ${field}: ${message}`);
    };
    for (const { definition, source } of entries) {
      const fail = validators && report(source, definition?.id);
      if (fail) {
        if (!isRecord(definition)) fail('definition', 'expected an object');
        if (definition.schemaVersion !== 1) fail('schemaVersion', 'expected version 1');
        if (!isId(definition.id)) fail('id', 'expected a lowercase asset identifier');
        if (this.#assets.has(definition.id)) fail('id', `already defined in ${sources.get(definition.id)}`);
        if (!isId(definition.category) || !own(validators, definition.category)) fail('category', 'unknown category');
        if (!isId(definition.generator)) fail('generator', 'expected a generator identifier');
        const dependencies = definition.dependencies ?? [];
        if (!Array.isArray(dependencies) || !dependencies.every(isId) || new Set(dependencies).size !== dependencies.length) {
          fail('dependencies', 'expected unique asset identifiers');
        }
        if (definition.variants !== undefined && !isRecord(definition.variants)) fail('variants', 'expected an object');
        sources.set(definition.id, source);
      }
      if (!fail && definition.variants === undefined) {
        this.#assets.set(definition.id, definition);
        continue;
      }
      const compiled = compiledDefinitions.has(definition);
      const store = compiled ? Object.freeze : immutableCopy;
      const validate = validators?.[definition.category];
      const { variants = {}, ...base } = definition;
      if (fail) validate(base, fail);
      this.#assets.set(base.id, compiled && !definition.variants ? definition : store(base));
      if (!definition.variants) {
        continue;
      }
      const resolved = new Map();
      for (const [id, overrides] of Object.entries(variants)) {
        if (fail && (!isId(id) || !isRecord(overrides) || Object.keys(overrides).some(key =>
          ['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'variants'].includes(key) || !own(base, key)))) {
          fail(`variants.${id}`, 'expected overrides of existing category fields');
        }
        const variant = { ...base, ...overrides };
        if (fail) validate(variant, (field, message) => fail(`variants.${id}.${field}`, message));
        resolved.set(id, store(variant));
      }
      this.#variants.set(base.id, resolved);
    }
    if (!validators) return;
    const checked = new Set(), active = new Set();
    const visit = id => {
      if (checked.has(id)) return;
      active.add(id);
      for (const dependency of this.#assets.get(id).dependencies ?? []) {
        const fail = report(sources.get(id), id);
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
      const fail = report(sources.get(id), id), get = (id, variant) => this.get(id, variant);
      link(asset, get, fail);
      for (const [variant, definition] of this.#variants.get(id) ?? []) {
        link(definition, get, (field, message) => fail(`variants.${variant}.${field}`, message));
      }
    }
  }

  has(id) { return this.#assets.has(id); }
  get(id, variant) {
    if (!this.has(id)) throw new RangeError(`Unknown asset ${id}`);
    if (variant === undefined) return this.#assets.get(id);
    const resolved = this.#variants.get(id)?.get(variant);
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

import { assetDefinition } from '../engine/assets/compiled-street.js';

export function getStreetLandmarkPackage(id, variant) {
  const definition = assetDefinition(id);
  if (!definition || definition.category !== 'landmark' || definition.generator !== 'package') {
    throw new RangeError('Unknown landmark package ' + id);
  }
  if (variant === undefined) return definition;
  const overrides = definition.variants?.[variant];
  if (!overrides) throw new RangeError('Unknown landmark package variant ' + id + ':' + variant);
  return { ...definition, ...overrides };
}

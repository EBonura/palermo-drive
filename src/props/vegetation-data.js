import { entries } from '../engine/assets/compiled.js';
import { SPECIES_DISTRIBUTION_ID } from './vegetation-schema.js';

export const vegetationDistribution = entries.find(({ definition }) => definition.id === SPECIES_DISTRIBUTION_ID)?.definition;
if (!vegetationDistribution) throw new RangeError('Missing compiled species distribution');

export const vegetationModels = Object.freeze(Object.fromEntries(entries
  .filter(({ definition }) => definition.generator === 'vegetation')
  .map(({ definition }) => [definition.id, definition.geometry])));

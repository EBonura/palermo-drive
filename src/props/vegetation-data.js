import * as THREE from 'three';
import { vegetationGeometry } from './vegetation-geometry.js';
import { entries } from '../engine/assets/compiled.js';
import { SPECIES_DISTRIBUTION_ID } from './vegetation-schema.js';

export const vegetationDistribution = entries.find(({ definition }) => definition.id === SPECIES_DISTRIBUTION_ID)?.definition;
if (!vegetationDistribution) throw new RangeError('Missing compiled species distribution');

export const vegetationModels = Object.freeze(Object.fromEntries(entries
  .filter(({ definition }) => definition.generator === 'vegetation')
  .map(({ definition }) => [definition.id, definition.geometry])));

// The streamed forests and road rows share the catalog's cached buffers with urban props.
const profiles = new Map([...vegetationDistribution.forests, ...Object.values(vegetationModels)]
  .map(profile => [profile.key, profile]));

export function treeGeo(name) {
  const profile = profiles.get(name);
  if (!profile) throw new RangeError('Unknown vegetation geometry ' + name);
  return vegetationGeometry(THREE, profile);
}

import * as THREE from 'three';
import { vegetationGeometry } from './props/vegetation-geometry.js';
import { vegetationDistribution, vegetationModels } from './props/vegetation-data.js';

// The streamed forests and road rows share the catalog's cached buffers with urban props.
const profiles = new Map([...vegetationDistribution.forests, ...Object.values(vegetationModels)]
  .map(profile => [profile.key, profile]));

export function treeGeo(name) {
  const profile = profiles.get(name);
  if (!profile) throw new RangeError('Unknown vegetation geometry ' + name);
  return vegetationGeometry(THREE, profile);
}

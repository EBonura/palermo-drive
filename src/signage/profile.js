import { assetDefinition } from '../engine/assets/compiled-street.js';
import { SIGNAGE_CATALOG_ID } from './profile-schema.js';

const profile = assetDefinition(SIGNAGE_CATALOG_ID);
if (!profile) throw new RangeError('Missing compiled road-signage catalog');

export const SIGNAGE_PROFILE = profile;

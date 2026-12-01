import { entries } from '../engine/assets/compiled.js';
import { SIGNAGE_CATALOG_ID } from './profile-schema.js';

const profile = entries.find(({ definition }) => definition.id === SIGNAGE_CATALOG_ID)?.definition;
if (!profile) throw new RangeError('Missing compiled road-signage catalog');

export const SIGNAGE_PROFILE = profile;

import { entries } from './engine/assets/compiled-street.js';
import { LANDMARK_FOOTPRINT_ID } from './engine/assets/landmark-footprint-schema.js';

const profile = entries.find(({ definition }) => definition.id === LANDMARK_FOOTPRINT_ID)?.definition;
if (!profile) throw new Error('Missing compiled landmark footprints. Regenerate the asset catalog.');

export const { footprints: FP, lines: LINES, churches: CHURCH_DATA } = profile;

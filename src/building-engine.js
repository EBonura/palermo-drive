import rawBuildingProfiles from '../assets/buildings/building-profiles.json' with { type: 'json' };

const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function deepFreeze(value) {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    for (const item of value) deepFreeze(item);
  } else {
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return Object.freeze(value);
}

function deepClone(value) {
  if (Array.isArray(value)) return value.map(deepClone);
  if (isPlainObject(value)) {
    const out = {};
    for (const key of Object.keys(value)) out[key] = deepClone(value[key]);
    return out;
  }
  return value;
}

function deepMerge(target, source) {
  if (!isPlainObject(source)) return target;
  for (const key of Object.keys(source)) {
    const next = source[key];
    if (next === undefined) continue;
    if (isPlainObject(next) && isPlainObject(target[key])) {
      deepMerge(target[key], next);
    } else {
      target[key] = deepClone(next);
    }
  }
  return target;
}

export const BUILDING_PROFILES = deepFreeze(rawBuildingProfiles);

const ROOF_PROFILE_DEFAULTS = deepFreeze({
  gable: {
    profile: 'gable',
    material: 'terracotta-tiles',
    overhang: 0.55,
    parapetHeight: 0.2,
    pitched: true,
    slopeRatio: 0.36,
    ridgeMode: 'gable',
  },
  hip: {
    profile: 'hip',
    material: 'terracotta-tiles',
    overhang: 0.45,
    parapetHeight: 0.3,
    pitched: true,
    slopeRatio: 0.32,
    ridgeMode: 'hip',
  },
  flat: {
    profile: 'flat',
    material: 'bitumen-gravel',
    overhang: 0.15,
    parapetHeight: 0.9,
    pitched: false,
    slopeRatio: 0,
    ridgeMode: 'none',
  },
  terrace: {
    profile: 'terrace',
    material: 'limestone-paver',
    overhang: 0.5,
    parapetHeight: 1.05,
    pitched: false,
    slopeRatio: 0,
    ridgeMode: 'none',
  },
});

export function listBuildingProfiles() {
  return Object.keys(BUILDING_PROFILES).sort();
}

export function resolveBuildingProfile(id, overrides = null) {
  if (typeof id !== 'string' || !own(BUILDING_PROFILES, id)) return null;
  const resolved = deepClone(BUILDING_PROFILES[id]);
  if (overrides !== null && overrides !== undefined) {
    if (!isPlainObject(overrides)) {
      throw new TypeError('resolveBuildingProfile: overrides must be a plain object');
    }
    deepMerge(resolved, overrides);
  }
  return resolved;
}

export function createFloorGridLayout({ totalHeight, floorHeight, groundHeight }) {
  if (!Number.isFinite(totalHeight) || totalHeight <= 0) {
    throw new RangeError('createFloorGridLayout: totalHeight must be a positive finite number');
  }
  if (!Number.isFinite(floorHeight) || floorHeight <= 0) {
    throw new RangeError('createFloorGridLayout: floorHeight must be a positive finite number');
  }
  if (!Number.isFinite(groundHeight) || groundHeight < 0) {
    throw new RangeError('createFloorGridLayout: groundHeight must be a non-negative finite number');
  }

  if (groundHeight === 0) {
    const floors = Math.max(1, Math.round(totalHeight / floorHeight));
    const h = totalHeight / floors;
    return {
      floors,
      floorHeights: Array.from({ length: floors }, () => h),
      groundHeight: 0,
    };
  }

  const remaining = totalHeight - groundHeight;
  if (remaining < floorHeight * 0.5) {
    return {
      floors: 1,
      floorHeights: [totalHeight],
      groundHeight: totalHeight,
    };
  }

  const upperFloors = Math.max(1, Math.round(remaining / floorHeight));
  const upperHeight = remaining / upperFloors;
  const floorHeights = [groundHeight];
  for (let i = 0; i < upperFloors; i++) floorHeights.push(upperHeight);

  return {
    floors: 1 + upperFloors,
    floorHeights,
    groundHeight,
  };
}

export function createOpeningRowLayout({ wallWidth, openingWidth, minSpacing, margin = 0.4 }) {
  if (!Number.isFinite(wallWidth) || wallWidth <= 0) {
    throw new RangeError('createOpeningRowLayout: wallWidth must be a positive finite number');
  }
  if (!Number.isFinite(openingWidth) || openingWidth <= 0) {
    throw new RangeError('createOpeningRowLayout: openingWidth must be a positive finite number');
  }
  if (!Number.isFinite(minSpacing) || minSpacing < 0) {
    throw new RangeError('createOpeningRowLayout: minSpacing must be a non-negative finite number');
  }
  if (!Number.isFinite(margin) || margin < 0) {
    throw new RangeError('createOpeningRowLayout: margin must be a non-negative finite number');
  }

  const usableWidth = wallWidth - 2 * margin;
  if (usableWidth < openingWidth) {
    return { count: 0, spacing: 0, offsets: [] };
  }

  const count = Math.max(1, Math.floor((usableWidth + minSpacing) / (openingWidth + minSpacing)));
  if (count === 1) {
    return { count: 1, spacing: 0, offsets: [0] };
  }

  const spacing = (usableWidth - count * openingWidth) / (count - 1);
  const step = openingWidth + spacing;
  const start = -((count - 1) * step) / 2;
  const offsets = Array.from({ length: count }, (_, i) => start + i * step);

  return { count, spacing, offsets };
}

export function createRoofProfileSpec(profileId, overrides = null) {
  if (typeof profileId !== 'string') return null;

  let baseRoof = null;
  let sourceProfileId = null;

  if (own(BUILDING_PROFILES, profileId)) {
    sourceProfileId = profileId;
    baseRoof = BUILDING_PROFILES[profileId].roof;
  } else if (own(ROOF_PROFILE_DEFAULTS, profileId)) {
    baseRoof = ROOF_PROFILE_DEFAULTS[profileId];
  } else {
    return null;
  }

  if (overrides !== null && overrides !== undefined && !isPlainObject(overrides)) {
    throw new TypeError('createRoofProfileSpec: overrides must be a plain object');
  }

  const roofType = overrides?.profile ?? baseRoof.profile;
  if (typeof roofType !== 'string' || !own(ROOF_PROFILE_DEFAULTS, roofType)) {
    throw new RangeError(`createRoofProfileSpec: unsupported roof profile "${roofType}"`);
  }

  const defaults = ROOF_PROFILE_DEFAULTS[roofType];
  const merged = deepMerge(deepClone(defaults), baseRoof);
  if (overrides) deepMerge(merged, overrides);

  const parapetHeight = merged.parapetHeight;
  const slopeRatio = overrides?.slopeRatio !== undefined ? overrides.slopeRatio : defaults.slopeRatio;

  return {
    profile: roofType,
    material: merged.material,
    overhang: merged.overhang,
    parapetHeight,
    pitched: defaults.pitched,
    slopeRatio,
    ridgeMode: defaults.ridgeMode,
    hasParapet: parapetHeight > 0,
    sourceProfileId,
  };
}

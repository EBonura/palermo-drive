import { validateModel, validateModelReferences } from '../../geometry/composition-schema.js';
import { validateBuildingProfile } from '../../building-profile.js';
import { validatePedestrianCast } from '../../../assets/peds/people.js';
import { validateFenceProfile } from '../../fence-profile.js';
import { validateLandmarkFootprints } from './landmark-footprint-schema.js';
import { validateLandmarkPackage, linkLandmarkPackage } from '../../landmarks/package-schema.js';
import { isArchitectureGenerator } from '../../architecture/generators.js';
import { validateArchitectureMaterial } from '../../architecture/schema.js';
import { SPECIAL_TRAFFIC_MODELS_ID, TRAM_VEHICLE_ID, validateSpecialTrafficModels,
  validateTrafficCarBodies, validateTramVehicle } from '../../../assets/traffic/car-body-schema.js';
import { TRAFFIC_PRESETS_ID, validateTrafficPresets } from '../../../assets/traffic/preset-schema.js';
import { GARAGE_CATALOG_ID, validateGarageCatalog } from '../../../assets/traffic/garage-schema.js';
import { PLAYER_VEHICLE_RIG, PLAYER_VEHICLE_ASSEMBLY, validatePlayerVehicleRig, validatePlayerVehicleAssembly } from '../../vehicle-rig-data.js';
import { PLAYER_DRIVING_TUNING_ID, validatePlayerDrivingTuning, linkPlayerDrivingTuning } from '../../vehicle-tuning.js';
import { validateCarriagewayWidths, STREET_SURFACE_PROFILE_ID, validateStreetSurfaceProfile, ROADWORK_RAMPS_ID, validateRoadworkRamps } from './road-profile-schema.js';
import { validateSeededWaste } from '../../props/seeded-waste.js';
import { validateVegetation, validateSpeciesDistribution } from '../../props/vegetation-schema.js';
import { validateParkedVehicle } from '../../props/parked-vehicles.js';
import { validateDecoratedProp } from '../../props/decorated-props.js';
import { PUB_FRONT_GENERATOR, validatePubFront, validateSupermarketSigns } from './commerce-schema.js';
import { validateSignageProfile } from '../../signage/profile-schema.js';
import { isRecord as record, isPositive as positive, isCollisionCircle, validateFields as fields } from './validation.js';
const common = ['schemaVersion', 'id', 'category', 'generator', 'dependencies'];
const modelFields = ['geometry', 'components', 'parameters', 'anchors', 'material'];
const anchors = ['outside-building', 'sidewalk', 'meter'];
const yaws = ['fixed', 'random', 'wall-fixed', 'wall-random', 'wall-heading', 'road'];
const bodyFields = ['m', 'he', 'hc', 'ghost'];
const flightFields = ['fly', ...bodyFields];
const colliderFields = {
  solid: [],
  bend: ['thr', 'tilt', 'H'],
  object: ['thr', ...bodyFields],
  bin: ['thr', 'bags', ...flightFields],
  bags: ['thr', 'n', 'slow', 'remain', 'mega'],
  board: ['thr'],
  bits: ['thr', 'bottles'],
  hedge: ['thr', 'H', 'crown'],
  tree: ['thr', 'H', 'crown'],
  soft: ['thr', 'H', 'crown'],
  park: ['m', 'thr', 'L', 'W'],
  scooter: ['m', 'thr', 'fly', 'he', 'hc'],
};

function validatePlacement(p, dependencies, fail) {
  if (p === null) return;
  fields(p, ['kind', 'anchor', 'yaw', 'occupancy', 'clearance', 'companion'], 'placement', fail);
  if (typeof p.kind !== 'string' || !/^[a-z][a-z0-9_]*$/.test(p.kind)) fail('placement.kind', 'expected a tile kind');
  if (!anchors.includes(p.anchor)) fail('placement.anchor', 'unknown anchor');
  if (!yaws.includes(p.yaw)) fail('placement.yaw', 'unknown orientation rule');
  for (const key of ['occupancy', 'clearance']) {
    if (key === 'clearance' && p[key] === undefined) continue;
    if (!Number.isFinite(p[key]) || p[key] < 0) fail('placement.' + key, 'expected a nonnegative radius');
  }
  if (p.companion !== undefined) {
    const companion = p.companion;
    fields(companion, ['asset', 'distance'], 'placement.companion', fail);
    if (!dependencies.includes(companion.asset)) fail('placement.companion.asset', 'expected a declared prop dependency');
    if (!positive(companion.distance)) fail('placement.companion.distance', 'expected a positive offset along local X');
  }
}

export const assetValidators = {
  building: validateBuildingProfile,
  character: validatePedestrianCast,
  fence: validateFenceProfile,
  landmark(def, fail) {
    if (def.generator === 'package') validateLandmarkPackage(def, fail);
    else validateLandmarkFootprints(def, fail);
  },
  vehicle(def, fail) {
    if (def.generator === TRAFFIC_PRESETS_ID) validateTrafficPresets(def, fail);
    else if (def.generator === GARAGE_CATALOG_ID) validateGarageCatalog(def, fail);
    else if (def.generator === PLAYER_VEHICLE_RIG) validatePlayerVehicleRig(def, fail);
    else if (def.generator === PLAYER_VEHICLE_ASSEMBLY) validatePlayerVehicleAssembly(def, fail);
    else if (def.generator === PLAYER_DRIVING_TUNING_ID) validatePlayerDrivingTuning(def, fail);
    else if (def.generator === SPECIAL_TRAFFIC_MODELS_ID) validateSpecialTrafficModels(def, fail);
    else if (def.generator === TRAM_VEHICLE_ID) validateTramVehicle(def, fail);
    else validateTrafficCarBodies(def, fail);
  },
  road(def, fail) {
    if (def.generator === STREET_SURFACE_PROFILE_ID) validateStreetSurfaceProfile(def, fail);
    else if (def.generator === ROADWORK_RAMPS_ID) validateRoadworkRamps(def, fail);
    else validateCarriagewayWidths(def, fail);
  },
  signage: validateSignageProfile,
  vegetation: validateSpeciesDistribution,
  parked: validateParkedVehicle,
  commerce(def, fail) {
    if (def.generator === PUB_FRONT_GENERATOR) validatePubFront(def, fail);
    else validateSupermarketSigns(def, fail);
  },
  material(def, fail) {
    if (def.generator === 'architectural-material') {
      fields(def, [...common, 'key', 'color', 'doubleSided'], 'definition', fail);
      validateArchitectureMaterial(def, fail);
      return;
    }
    fields(def, [...common, 'doubleSided', 'tint'], 'definition', fail);
    if (def.generator !== 'prop-material') fail('generator', 'expected prop-material');
    for (const field of ['doubleSided', 'tint']) {
      if (typeof def[field] !== 'boolean') fail(field, 'expected a boolean');
    }
  },
  component(def, fail) {
    if (isArchitectureGenerator(def.generator)) {
      fields(def, [...common, 'profile', 'parameters', 'anchors'], 'definition', fail);
      validateModel(def, fail);
      return;
    }
    fields(def, [...common, ...modelFields, 'landmarkLayout'], 'definition', fail);
    if (def.material !== undefined && !def.dependencies?.includes(def.material)) {
      fail('material', 'expected a declared material dependency');
    }
    validateModel(def, fail);
  },
  prop(def, fail) {
    fields(def, [...common, ...modelFields, 'placement', 'collider'], 'definition', fail);
    if (!def.dependencies?.includes(def.material)) fail('material', 'expected a declared material dependency');
    if (def.generator === 'seeded-waste') validateSeededWaste(def, fail);
    else if (def.generator === 'vegetation') validateVegetation(def, fail);
    else if (def.generator === 'decorated-prop') validateDecoratedProp(def, fail);
    else validateModel(def, fail);
    validatePlacement(def.placement, def.dependencies, fail);
    const c = def.collider;
    if (c === null) return;
    if (!record(c) || !Object.prototype.hasOwnProperty.call(colliderFields, c.kind)) fail('collider.kind', 'unknown collision behavior');
    const airborneBend = c.kind === 'bend' && flightFields.some(key => Object.prototype.hasOwnProperty.call(c, key));
    const parameters = airborneBend ? [...colliderFields.bend, ...flightFields] : colliderFields[c.kind];
    fields(c, ['kind', 'c', ...parameters], 'collider', fail);
    if (!Array.isArray(c.c) || !c.c.length || !c.c.every(isCollisionCircle)) {
      fail('collider.c', 'expected circles [x, z, positive radius]');
    }
    for (const key of parameters) {
      const value = c[key];
      if (value === undefined && ['bottles', 'remain', 'mega'].includes(key)) continue;
      const valid = key === 'he' ? Array.isArray(value) && value.length === 3 && value.every(positive)
        : key === 'ghost' || key === 'mega' ? typeof value === 'boolean'
        : key === 'bags' || key === 'n' ? Number.isSafeInteger(value) && value >= 0
        : key === 'bottles' ? Number.isSafeInteger(value) && value > 0
        : key === 'slow' || key === 'remain' ? Number.isFinite(value) && value >= 0 && value <= 1
        : positive(value);
      if (!valid) fail('collider.' + key, 'invalid parameter for ' + c.kind);
    }
  },
};

function linkModel(def, get, fail) {
  if (def.material !== undefined && get(def.material).category !== 'material') {
    fail('material', 'expected a material dependency');
  }
  validateModelReferences(def, get, fail);
}

assetValidators.prop.references = linkModel;
assetValidators.component.references = linkModel;
assetValidators.landmark.references = (definition, get, fail) => {
  if (definition.generator === 'package') linkLandmarkPackage(definition, get, fail);
};
assetValidators.vehicle.references = (definition, get, fail) => {
  if (definition.generator === PLAYER_DRIVING_TUNING_ID) linkPlayerDrivingTuning(definition, get, fail);
  if (definition.generator === PLAYER_VEHICLE_RIG) {
    for (const id of definition.dependencies ?? []) {
      if (get(id).generator !== PLAYER_VEHICLE_ASSEMBLY) fail('dependencies', 'expected a shared vehicle assembly');
    }
  }
};

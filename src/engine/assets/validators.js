import { validateModel, validateModelReferences } from '../../geometry/composition-schema.js';
import { compileGarageAssembly, GARAGE_BAKE_ASSEMBLY } from '../../vehicles/garage-furnishings-schema.js';
import { validateBuildingProfile } from '../../building-profile.js';
import { DRIVER_PROFILE_ID, validateDriverProfile, validatePedestrianCast } from '../../../assets/peds/people.js';
import { validateFenceProfile } from '../../fence-profile.js';
import { validateLandmarkFootprints } from './landmark-footprint-schema.js';
import { validateLandmarkPackage, linkLandmarkPackage } from '../../landmarks/package-schema.js';
import { isArchitectureGenerator } from '../../architecture/generators.js';
import { validateArchitectureMaterial } from '../../architecture/schema.js';
import { PUBLIC_TRAFFIC_BODIES_ID, SPECIAL_TRAFFIC_MODELS_ID, TRAM_VEHICLE_ID, validatePublicTrafficBodies, validateSpecialTrafficModels,
  validateTrafficCarBodies, validateTramVehicle } from '../../../assets/traffic/car-body-schema.js';
import { TRAFFIC_PRESETS_ID, validateTrafficPresets } from '../../../assets/traffic/preset-schema.js';
import { GARAGE_CATALOG_ID, validateGarageCatalog } from '../../../assets/traffic/garage-schema.js';
import { PLAYER_VEHICLE_RIG, PLAYER_VEHICLE_ASSEMBLY, validatePlayerVehicleRig, validatePlayerVehicleAssembly } from '../../vehicles/vehicle-rig-data.js';
import { PLAYER_DRIVING_TUNING_ID, validatePlayerDrivingTuning, linkPlayerDrivingTuning } from '../../vehicles/vehicle-tuning.js';
import { validateCarriagewayWidths, STREET_SURFACE_PROFILE_ID, validateStreetSurfaceProfile, ROADWORK_RAMPS_ID, validateRoadworkRamps, ROADWORK_KIT_ID, validateRoadworkKit } from './road-profile-schema.js';
import { validateSeededWaste } from '../../props/seeded-waste.js';
import { validateVegetation, validateSpeciesDistribution } from '../../props/vegetation-schema.js';
import { validateParkedVehicle } from '../../props/parked-vehicles.js';
import { validateDecoratedProp } from '../../props/decorated-props.js';
import { FOOD_VENDOR_GENERATOR, MARKET_STALLS_GENERATOR, PUB_FRONT_GENERATOR, PUB_FURNITURE_GENERATOR,
  validateFoodVendor, validateMarketStalls, validatePubFront, validatePubFurnitureTemplates, validateSupermarketSigns } from './commerce-schema.js';
import { validateSignageProfile } from '../../signage/profile-schema.js';
import { validateMarineFleet } from '../../sea-model-schema.js';
import { isRecord as record, isPositive as positive, isBoolean, isCollisionCircle, hasOwn, isFiniteTuple, isHexColor,
  isNonnegative, isUnitInterval, validateFields as fields } from './validation.js';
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

const segments = value => Number.isInteger(value) && value >= 3 && value <= 64;
const componentCount = value => Number.isInteger(value) && value > 0 && value <= 64;
const tubeArc = value => positive(value) && value <= 2 * Math.PI;
const collectibleShapes = {
  box: [positive, positive, positive], cone: [positive, positive, segments],
  cylinder: [positive, positive, positive, segments, value => value === 1],
  icosahedron: [positive, value => value === 0], sphere: [positive, segments, segments],
  torus: [positive, positive, segments, segments],
};
const partChecks = ['shape', 'size', 'transform', 'color'];

function validateCollectiblePart(part, name, fail, palette) {
  fields(part, partChecks, name, fail);
  if (!hasOwn(collectibleShapes, part.shape)) fail(name + '.shape', 'unknown collectible primitive');
  const { shape, size, transform, color } = part;
  const checks = collectibleShapes[shape];
  const extra = size?.length === 8 && shape === 'cylinder' ? [isBoolean, Number.isFinite, tubeArc]
    : size?.length === 5 && shape === 'torus' ? [tubeArc] : [];
  if (!Array.isArray(size) || size.length !== checks.length + extra.length || ![...checks, ...extra].every((check, index) => check(size[index]))) {
    fail(name + '.size', 'invalid collectible primitive dimensions');
  }
  if (!isHexColor(color) && !(Number.isInteger(color) && color >= 0 && color < (palette?.length ?? 0))) {
    fail(name + '.color', 'expected a hex color or a valid palette index');
  }
  if (transform !== undefined && (!Array.isArray(transform) || !transform.every(operation => {
    if (!Array.isArray(operation)) return false;
    const [kind, ...args] = operation;
    if (kind === 'move') return isFiniteTuple(args, 3);
    if (kind === 'scale') return args.length === 3 && args.every(positive);
    return ['x', 'y', 'z'].includes(kind) && isFiniteTuple(args, 1);
  }))) fail(name + '.transform', 'expected ordered moves, scales and rotations');
}

function validateCollectible(definition, fail) {
  fields(definition, ['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'parts', 'seed', 'lift', 'scale', 'lit', 'palette'], 'definition', fail);
  const { id, generator, parts, seed, lift, scale, lit, palette } = definition;
  if (generator !== 'collectible-mesh' || !/^collectible-[a-z]+$/.test(id)) fail('generator', 'expected a named collectible mesh');
  if (!positive(scale) || !Number.isFinite(lift)) fail('scale', 'expected a positive scale and finite lift');
  if (lit !== undefined && !isBoolean(lit)) fail('lit', 'expected a boolean');
  if (palette !== undefined && (!Array.isArray(palette) || !palette.length || !palette.every(isHexColor))) {
    fail('palette', 'expected a nonempty array of hex colors');
  }
  if (!Array.isArray(parts) || !parts.length) fail('parts', 'expected collectible parts');
  if (seed !== undefined && (!Number.isInteger(seed) || seed <= 0 || seed >= 2147483647)) fail('seed', 'expected a Park–Miller seed');
  for (const [index, recipe] of parts.entries()) {
    const path = 'parts.' + index;
    if (recipe?.plate !== undefined) {
      fields(recipe, ['plate'], path, fail);
      if (!positive(recipe.plate)) fail(path + '.plate', 'expected a positive plate radius');
    } else if (recipe?.scatter !== undefined) {
      fields(recipe, ['scatter', 'part'], path, fail);
      fields(recipe.scatter, ['count', 'radius', 'height', 'cone'], path + '.scatter', fail);
      const { count, radius, height, cone } = recipe.scatter;
      const validSurface = cone !== undefined ? height === undefined && isFiniteTuple(cone, 5) && cone[1] > 0
        && isNonnegative(cone[2]) && isNonnegative(cone[3]) && cone[2] + cone[3] <= cone[1] && positive(cone[4])
        : Number.isFinite(height) || (isFiniteTuple(height, 3) && positive(height[1]) && positive(height[2]));
      if (!componentCount(count) || !positive(radius) || !validSurface || seed === undefined) {
        fail(path + '.scatter', 'expected seeded placement on a plane, dome or cone');
      }
      validateCollectiblePart(recipe.part, path + '.part', fail, palette);
    } else validateCollectiblePart(recipe, path, fail, palette);
  }
}

export const assetValidators = {
  building: validateBuildingProfile,
  character(def, fail) {
    if (def.generator === DRIVER_PROFILE_ID) validateDriverProfile(def, fail);
    else validatePedestrianCast(def, fail);
  },
  collectible: validateCollectible,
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
    else if (def.generator === PUBLIC_TRAFFIC_BODIES_ID) validatePublicTrafficBodies(def, fail);
    else if (def.generator === TRAM_VEHICLE_ID) validateTramVehicle(def, fail);
    else validateTrafficCarBodies(def, fail);
  },
  road(def, fail) {
    if (def.generator === STREET_SURFACE_PROFILE_ID) validateStreetSurfaceProfile(def, fail);
    else if (def.generator === ROADWORK_RAMPS_ID) validateRoadworkRamps(def, fail);
    else if (def.generator === ROADWORK_KIT_ID) validateRoadworkKit(def, fail);
    else validateCarriagewayWidths(def, fail);
  },
  signage: validateSignageProfile,
  marine: validateMarineFleet,
  vegetation: validateSpeciesDistribution,
  parked: validateParkedVehicle,
  commerce(def, fail) {
    if (def.generator === PUB_FRONT_GENERATOR) validatePubFront(def, fail);
    else if (def.generator === PUB_FURNITURE_GENERATOR) validatePubFurnitureTemplates(def, fail);
    else if (def.generator === MARKET_STALLS_GENERATOR) validateMarketStalls(def, fail);
    else if (def.generator === FOOD_VENDOR_GENERATOR) validateFoodVendor(def, fail);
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
      if (!isBoolean(def[field])) fail(field, 'expected a boolean');
    }
  },
  component(def, fail) {
    if (def.generator === 'collectible-mesh') {
      fields(def, [...common, 'parts', 'lit', 'surface'], 'definition', fail);
      if (def.lit !== false) fail('lit', 'expected unbaked colors for a lit surface');
      fields(def.surface, ['metalness', 'roughness'], 'surface', fail);
      for (const key of ['metalness', 'roughness']) {
        if (!isUnitInterval(def.surface[key])) fail('surface.' + key, 'expected a value between zero and one');
      }
      if (!Array.isArray(def.parts) || !def.parts.length) fail('parts', 'expected a nonempty vertex-colored assembly');
      for (const [index, recipe] of def.parts.entries()) {
        const path = 'parts.' + index;
        if (recipe?.origins === undefined) { validateCollectiblePart(recipe, path, fail); continue; }
        fields(recipe, ['origins', 'parts'], path, fail);
        const { origins, parts } = recipe;
        if (!Array.isArray(origins) || !componentCount(origins.length) || !origins.every(origin => isFiniteTuple(origin, 3))) {
          fail(path + '.origins', 'expected a list of finite origins');
        }
        if (!Array.isArray(parts) || !componentCount(parts.length)) fail(path + '.parts', 'expected reusable mesh parts');
        for (const [partIndex, part] of parts.entries()) {
          const field = path + '.parts.' + partIndex;
          validateCollectiblePart(part, field, fail);
          if (part.transform?.at(-1)?.[0] !== 'move') fail(field + '.transform', 'expected a final move relative to the origin');
        }
      }
      return;
    }
    if (def.generator === 'mission-prop-template') {
      if (def.id === 'mission-cassette') {
        fields(def, [...common, 'width', 'aspect', 'thickness', 'hover', 'glowSize', 'beamWidth', 'beamHeight', 'sideUv'], 'definition', fail);
        if (![def.width, def.aspect, def.thickness, def.hover, def.glowSize, def.beamWidth, def.beamHeight].every(positive)
          || !isFiniteTuple(def.sideUv, 2)) fail('definition', 'invalid cassette template');
      } else if (def.id === 'mission-stadium-ball') {
        fields(def, [...common, 'radius', 'segments', 'roughness', 'ghostColor', 'ghostOpacity', 'shadowRadius', 'shadowSegments', 'shadowColor', 'shadowOpacity'], 'definition', fail);
        if (!positive(def.radius) || !Array.isArray(def.segments) || def.segments.length !== 2 || !def.segments.every(segments)
          || !isUnitInterval(def.roughness) || !isHexColor(def.ghostColor) || !isUnitInterval(def.ghostOpacity)
          || !positive(def.shadowRadius) || !segments(def.shadowSegments) || !isHexColor(def.shadowColor) || !isUnitInterval(def.shadowOpacity)) {
          fail('definition', 'invalid stadium ball template');
        }
      } else if (def.id === 'mission-rave-cargo') {
        fields(def, [...common, 'cabinetMaterial', 'driverMaterial', 'stackOffsetsX', 'cabinetSize', 'cabinetY', 'driverRadius', 'driverDepth', 'driverSegments', 'driverZ', 'driverOffsetsY'], 'definition', fail);
        const matOk = m => record(m) && isHexColor(m.color) && isUnitInterval(m.roughness);
        if (!matOk(def.cabinetMaterial) || !matOk(def.driverMaterial) || !Array.isArray(def.stackOffsetsX) || !def.stackOffsetsX.length
          || !def.stackOffsetsX.every(Number.isFinite) || !isFiniteTuple(def.cabinetSize, 3) || !def.cabinetSize.every(positive)
          || !Number.isFinite(def.cabinetY) || !positive(def.driverRadius) || !positive(def.driverDepth)
          || !segments(def.driverSegments) || !Number.isFinite(def.driverZ) || !Array.isArray(def.driverOffsetsY)
          || !def.driverOffsetsY.length || !def.driverOffsetsY.every(Number.isFinite)) {
          fail('definition', 'invalid rave cargo template');
        }
      } else fail('id', 'unknown mission prop template');
      return;
    }
    if (def.generator === GARAGE_BAKE_ASSEMBLY) {
      fields(def, [...common, 'assemblies', 'groups', 'decorations'], 'definition', fail);
      compileGarageAssembly(def, fail);
      return;
    }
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
    if (!record(c) || !hasOwn(colliderFields, c.kind)) fail('collider.kind', 'unknown collision behavior');
    const airborneBend = c.kind === 'bend' && flightFields.some(key => hasOwn(c, key));
    const parameters = airborneBend ? [...colliderFields.bend, ...flightFields] : colliderFields[c.kind];
    fields(c, ['kind', 'c', ...parameters], 'collider', fail);
    if (!Array.isArray(c.c) || !c.c.length || !c.c.every(isCollisionCircle)) {
      fail('collider.c', 'expected circles [x, z, positive radius]');
    }
    for (const key of parameters) {
      const value = c[key];
      if (value === undefined && ['bottles', 'remain', 'mega'].includes(key)) continue;
      const valid = key === 'he' ? Array.isArray(value) && value.length === 3 && value.every(positive)
        : key === 'ghost' || key === 'mega' ? isBoolean(value)
        : key === 'bags' || key === 'n' ? Number.isSafeInteger(value) && value >= 0
        : key === 'bottles' ? Number.isSafeInteger(value) && value > 0
        : key === 'slow' || key === 'remain' ? isUnitInterval(value)
        : positive(value);
      if (!valid) fail('collider.' + key, 'invalid parameter for ' + c.kind);
    }
  },
};

function linkModel(def, get, fail) {
  if (def.material !== undefined && get(def.material).category !== 'material') {
    fail('material', 'expected a material dependency');
  }
  const companion = def.placement?.companion;
  if (companion && get(companion.asset).category !== 'prop') {
    fail('placement.companion.asset', 'expected a prop definition');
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

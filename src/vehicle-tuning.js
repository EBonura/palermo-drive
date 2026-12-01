import { isNonnegative, isPositive, validateFields } from './engine/assets/validation.js';

export const PLAYER_DRIVING_TUNING_ID = 'player-driving-tuning';
const classicFields = [
  'L', 'lock', 'lockV', 'aGrip', 'aDrift', 'kGrip', 'kDrift', 'sigMax', 'scrubSlip', 'scrubDrift',
  'driftV', 'brakeTurnV', 'nG', 'gearV', 'gearA', 'cvt', 'brake', 'hbrake', 'reverseV', 'reverseA',
  'drag', 'roll', 'nosTime', 'nosThrust', 'nosTop', 'nosTorque', 'nosDriftFill', 'nosSpeedFill',
  'tipA0', 'tipA1', 'tipMax', 'tipGrip', 'rollGain', 'rollMax', 'pitchK', 'pitchMax', 'bike',
  'bankGain', 'bankMax', 'wheelie', 'wheelV', 'R', 'AXLE', 'camK', 'camH', 'eye',
];
const rollingFields = ['kGrip', 'kSlide', 'wDrift', 'hbKick', 'keep', 'keepD', 'e', 'mu', 'resp', 'align', 'bumpK', 'slopeMax', 'wMul'];
const requiredPositive = ['L', 'R', 'AXLE', 'lockV', 'tipA1', 'camK', 'wheelV', 'nosTime'];

export function getPlayerDrivingTuning(entries) {
  const definition = entries.find(({ definition: asset }) => asset.id === PLAYER_DRIVING_TUNING_ID)?.definition;
  if (!definition) throw new RangeError('Missing compiled player driving tuning. Regenerate the asset catalog.');
  return definition;
}

export function validatePlayerDrivingTuning(definition, fail) {
  validateFields(definition, ['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'classic', 'rolling'], 'definition', fail);
  if (definition.id !== PLAYER_DRIVING_TUNING_ID || definition.generator !== PLAYER_DRIVING_TUNING_ID) {
    fail('generator', 'expected player-driving-tuning');
  }
  if (!definition.dependencies?.includes('garage-catalog')) fail('dependencies', 'expected the garage catalog');
  for (const [mode, fields] of [['classic', classicFields], ['rolling', rollingFields]]) {
    const profile = definition[mode];
    validateFields(profile, ['base', 'presets'], mode, fail);
    validateFields(profile.base, fields, mode + '.base', fail);
    for (const key of fields) if (!Object.hasOwn(profile.base, key)) fail(mode + '.base.' + key, 'required field');
    const check = (settings, field) => {
      for (const [key, value] of Object.entries(settings)) {
        const valid = key === 'bike' || key === 'cvt' ? typeof value === 'boolean'
          : key === 'gearV' || key === 'gearA' ? Array.isArray(value) && value.every(isNonnegative)
          : key === 'nG' ? Number.isSafeInteger(value) && value > 0
          : requiredPositive.includes(key) ? isPositive(value)
          : isNonnegative(value);
        if (!valid) fail(field + '.' + key, 'invalid tuning parameter');
      }
      if (mode === 'classic') {
        const { nG, gearV, gearA } = { ...profile.base, ...settings };
        if (gearV.length !== nG + 1 || gearA.length !== nG + 1 || gearV[0] !== 0 || gearA[0] !== 0 ||
            gearV.slice(1).some((speed, index) => speed <= gearV[index])) {
          fail(field, 'expected one acceleration and increasing speed limit per gear');
        }
      }
    };
    check(profile.base, mode + '.base');
    if (!profile.presets || typeof profile.presets !== 'object' || Array.isArray(profile.presets)) {
      fail(mode + '.presets', 'expected named vehicle overrides');
    }
    for (const [name, settings] of Object.entries(profile.presets)) {
      const field = mode + '.presets.' + name;
      validateFields(settings, fields, field, fail);
      check(settings, field);
    }
  }
}

export function linkPlayerDrivingTuning(definition, get, fail) {
  const garage = get('garage-catalog');
  const ids = [...garage.vehicles, ...garage.eventVehicles].map(vehicle => vehicle.id);
  for (const mode of ['classic', 'rolling']) {
    const presets = definition[mode].presets;
    if (Object.keys(presets).length !== ids.length || ids.some(id => !Object.hasOwn(presets, id))) {
      fail(mode + '.presets', 'expected a preset for every garage and event vehicle');
    }
  }
}

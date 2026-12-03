import assert from 'node:assert/strict';
import { createMissionEngine, createMissionObjectives } from '../../src/mission-engine.js';

const hitObjectives = createMissionObjectives('hit', [{ count: 3 }]);
assert.deepEqual(hitObjectives, [{
  id: 'knock-targets', type: 'collect-item', itemId: 'knock', count: 3,
}]);
const hit = createMissionEngine();
hit.registerMission({ id: 'hit-profile', objectives: hitObjectives });
hit.start('hit-profile');
hit.recordEvent('collect', { itemId: 'knock' });
hit.recordEvent('collect', { itemId: 'knock' });
assert.equal(hit.getState(), 'active');
assert.equal(hit.getObjectiveProgress('knock-targets'), 2);
hit.recordEvent('collect', { itemId: 'knock' });
assert.equal(hit.getState(), 'completed');

const target = { x: 120, z: 240 };
const quietObjectives = createMissionObjectives('quiet', [{ target }]);
assert.deepEqual(quietObjectives, [{
  id: 'quiet-delivery', type: 'complete-interaction', interactionId: 'quiet-deliver', target,
}]);
const quiet = createMissionEngine();
quiet.registerMission({ id: 'quiet-profile', objectives: quietObjectives });
quiet.start('quiet-profile');
quiet.recordEvent('interact', { interactionId: 'other' });
assert.equal(quiet.getState(), 'active');
quiet.recordEvent('interact', { interactionId: 'quiet-deliver' });
assert.equal(quiet.getState(), 'completed');

console.log('Hit and Quiet declarative objective profiles passed.');

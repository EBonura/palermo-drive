import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  CHARACTER_ANIMATION_PROFILES,
  evaluateCharacterAnimation,
  selectMovementAnimation,
  createCharacterInteractionBridge,
} from '../../src/character-engine.js';
import { createInteractionEngine } from '../../src/interaction-engine.js';

// 1. Verify all 6 animation profiles in assets/characters/animation-profiles.json
const EXPECTED_PROFILES = ['idle', 'walk', 'run', 'sit', 'drive', 'talk'];
assert.deepEqual(Object.keys(CHARACTER_ANIMATION_PROFILES).sort(), [...EXPECTED_PROFILES].sort());

for (const name of EXPECTED_PROFILES) {
  const profile = CHARACTER_ANIMATION_PROFILES[name];
  assert.ok(profile && typeof profile === 'object', `profile ${name} should be an object`);
  assert.ok(Array.isArray(profile.frames) && profile.frames.length > 0, `profile ${name} should have frames`);
  assert.ok(Number.isFinite(profile.frameDuration) && profile.frameDuration > 0, `profile ${name} frameDuration > 0`);
  assert.equal(typeof profile.loop, 'boolean', `profile ${name} loop should be boolean`);
  assert.ok(Number.isFinite(profile.speedScale) && profile.speedScale >= 0, `profile ${name} speedScale >= 0`);
  assert.ok(Number.isFinite(profile.minSpeed) && profile.minSpeed >= 0, `profile ${name} minSpeed >= 0`);
  assert.ok(Number.isFinite(profile.maxSpeed) && profile.maxSpeed >= profile.minSpeed, `profile ${name} maxSpeed >= minSpeed`);
}

// 2. Verify evaluateCharacterAnimation frame progression, looping, speed scaling, scratch reuse, and fallback
{
  const f0 = evaluateCharacterAnimation('walk', 0.0, 1);
  const f1 = evaluateCharacterAnimation('walk', 0.25, 1);
  const f2 = evaluateCharacterAnimation('walk', 0.5, 1);
  const f3 = evaluateCharacterAnimation('walk', 0.75, 1);
  const f4 = evaluateCharacterAnimation('walk', 1.0, 1);

  assert.equal(f0.profile, 'walk');
  assert.deepEqual([f0.frameIndex, f1.frameIndex, f2.frameIndex, f3.frameIndex, f4.frameIndex], [0, 1, 2, 3, 0]);
  assert.deepEqual([f0.frame, f1.frame, f2.frame, f3.frame, f4.frame], [1, 2, 3, 4, 1]);
  assert.ok(Math.abs(f0.normalizedPhase - 0) < 1e-6);
  assert.ok(Math.abs(f1.normalizedPhase - 0.25) < 1e-6);
  assert.ok(Math.abs(f2.normalizedPhase - 0.5) < 1e-6);
  assert.ok(Math.abs(f3.normalizedPhase - 0.75) < 1e-6);
  assert.ok(Math.abs(f4.normalizedPhase - 0) < 1e-6);

  // Speed scaling advances frames faster
  const fast = evaluateCharacterAnimation('walk', 0.25, 2);
  assert.equal(fast.frameIndex, 2);
  assert.equal(fast.frame, 3);

  // Run profile cycles through frames faster than walk
  const runEval = evaluateCharacterAnimation('run', 0.14, 1);
  assert.equal(runEval.profile, 'run');
  assert.ok(runEval.frameIndex >= 1);

  // Talk profile alternates frames even at speed 0
  const talk0 = evaluateCharacterAnimation('talk', 0.0, 0);
  const talk1 = evaluateCharacterAnimation('talk', 0.46, 0);
  assert.equal(talk0.frame, 0);
  assert.equal(talk1.frame, 5);

  // Sit & drive profiles return expected pose frames
  assert.equal(evaluateCharacterAnimation('sit', 1.2, 0).frame, 6);
  assert.equal(evaluateCharacterAnimation('drive', 1.2, 10).frame, 0);

  // Unknown profile falls back cleanly to idle
  const unknown = evaluateCharacterAnimation('nonexistent', 0.5, 1);
  assert.equal(unknown.profile, 'idle');
  assert.equal(unknown.frame, 0);

  // Allocation-light scratch object reuse
  const scratch = { profile: '', frameIndex: -1, frame: -1, normalizedPhase: -1 };
  const reused = evaluateCharacterAnimation('walk', 0.5, 1, scratch);
  assert.equal(reused, scratch);
  assert.equal(scratch.frame, 3);
}

// 3. Verify selectMovementAnimation thresholds and state priorities
{
  assert.equal(selectMovementAnimation(0), 'idle');
  assert.equal(selectMovementAnimation(0.05), 'idle');
  assert.equal(selectMovementAnimation(0.119), 'idle');
  assert.equal(selectMovementAnimation(0.12), 'walk');
  assert.equal(selectMovementAnimation(1.4), 'walk');
  assert.equal(selectMovementAnimation(2.49), 'walk');
  assert.equal(selectMovementAnimation(2.5), 'run');
  assert.equal(selectMovementAnimation(5.2), 'run');
  assert.equal(selectMovementAnimation(-3.0), 'run');
  assert.equal(selectMovementAnimation(3.5, true, false), 'sit');
  assert.equal(selectMovementAnimation(3.5, false, true), 'drive');
  assert.equal(selectMovementAnimation(0, true, true), 'drive');
}

// 4. Verify createCharacterInteractionBridge lifecycle with createInteractionEngine
{
  const engine = createInteractionEngine();
  const dispatched = [];
  engine.registerAction('character.talk', payload => {
    dispatched.push(payload.targetId);
    return { talked: payload.targetId };
  });

  const bridge = createCharacterInteractionBridge(engine);

  // Spawn characters on two different tiles
  assert.equal(
    bridge.registerCharacter({ id: 'ped-1', x: 10, y: 0, z: 20, tileKey: 'tile:0,0' }),
    true,
  );
  assert.equal(
    bridge.registerCharacter({ id: 'ped-2', x: 11, y: 0, z: 20, tileKey: 'tile:0,0' }),
    true,
  );
  assert.equal(
    bridge.registerCharacter({ id: 'ped-3', x: 10.5, y: 0, z: 20, tileKey: 'tile:1,0' }),
    true,
  );

  // Nearest target at (10, 0, 20) is ped-1
  let nearest = engine.findNearest({ x: 10, y: 0, z: 20 }, { onFoot: true });
  assert.equal(nearest?.targetId, 'ped-1');
  const res = engine.dispatch('ped-1', { playerPos: { x: 10, y: 0, z: 20 }, playerState: { onFoot: true } });
  assert.equal(res.ok, true);
  assert.deepEqual(dispatched, ['ped-1']);

  // Position update moves ped-1 away, making ped-3 nearest
  assert.equal(bridge.updateCharacterPosition('ped-1', 50, 0, 50), true);
  nearest = engine.findNearest({ x: 10, y: 0, z: 20 }, { onFoot: true });
  assert.equal(nearest?.targetId, 'ped-3');

  // Tile unload removes ped-1 and ped-2 immediately, leaving ped-3 interactive
  const unloadedCount = bridge.unloadTile('tile:0,0');
  assert.equal(unloadedCount, 2);
  assert.equal(engine.findNearest({ x: 50, y: 0, z: 50 }, { onFoot: true }), null);
  assert.equal(
    engine.dispatch('ped-1', { playerPos: { x: 50, y: 0, z: 50 }, playerState: { onFoot: true } }).ok,
    false,
  );
  assert.equal(engine.findNearest({ x: 10.5, y: 0, z: 20 }, { onFoot: true })?.targetId, 'ped-3');

  // Unregistering ped-3 removes it immediately
  assert.equal(bridge.unregisterCharacter('ped-3'), true);
  assert.equal(bridge.unregisterCharacter('ped-3'), false);
  assert.equal(engine.findNearest({ x: 10.5, y: 0, z: 20 }, { onFoot: true }), null);

  // Register a new character and verify dispose() cleans up all remaining bridge targets
  assert.equal(
    bridge.registerCharacter({ id: 'ped-4', x: 1, y: 0, z: 1, tileKey: 'tile:2,2' }),
    true,
  );
  assert.equal(engine.findNearest({ x: 1, y: 0, z: 1 }, { onFoot: true })?.targetId, 'ped-4');
  bridge.dispose();
  assert.equal(engine.findNearest({ x: 1, y: 0, z: 1 }, { onFoot: true }), null);
  assert.equal(
    bridge.registerCharacter({ id: 'ped-5', x: 1, y: 0, z: 1, tileKey: 'tile:2,2' }),
    false,
  );
}

// 5. Verify src/pedestrians.js syntax and integration with character-engine.js
{
  const pedPath = fileURLToPath(new URL('../../src/pedestrians.js', import.meta.url));
  execFileSync(process.execPath, ['--check', pedPath], { stdio: 'pipe' });
  const pedSrc = readFileSync(pedPath, 'utf8');
  assert.match(pedSrc, /from '\.\/character-engine\.js'/);
  assert.match(pedSrc, /CHARACTER_ANIMATION_PROFILES/);
  assert.match(pedSrc, /evaluateCharacterAnimation/);
  assert.match(pedSrc, /selectMovementAnimation/);
}

console.log('Character engine animation profiles, evaluator, movement selection, interaction bridge, and pedestrians integration passed.');

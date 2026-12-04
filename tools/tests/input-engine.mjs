import assert from 'node:assert/strict';
import { InputEngine, InputConfig, GestureRecognizer, GamepadDriver, VirtualJoystick, VirtualLookSurface } from '../../src/input/index.js';

// 1. InputConfig validation & binding hints
{
  const cfg = new InputConfig();
  assert.equal(cfg.getBindingHint('accelerate', 'keyboard'), 'W');
  assert.equal(cfg.getBindingHint('accelerate', 'gamepad'), 'RT');
  assert.equal(cfg.getBindingHint('handbrake', 'keyboard'), 'SPACE');

  cfg.rebindAction('accelerate', { keys: ['KeyI'] });
  assert.equal(cfg.getBindingHint('accelerate', 'keyboard'), 'I');
  cfg.resetDefaults();
  assert.equal(cfg.getBindingHint('accelerate', 'keyboard'), 'W');
}

// 2. InputEngine Action System, multi-binding, hold/repeat, and legacy keys sync
{
  const keys = {};
  const engine = new InputEngine().syncLegacyKeys(keys);
  engine.setContext('drive');

  const events = [];
  engine.on('accelerate', (ev) => events.push(ev));

  // Press KeyW -> press event
  engine._onKeyDown({ code: 'KeyW', target: null });
  assert.equal(engine.isPressed('accelerate'), true);
  assert.equal(engine.getValue('accelerate'), 1);
  assert.equal(keys.KeyW, true);
  assert.deepEqual(events.map(e => e.phase), ['press']);

  // Also press ArrowUp (same action) -> no duplicate press
  engine._onKeyDown({ code: 'ArrowUp', target: null });
  assert.equal(engine.isPressed('accelerate'), true);
  assert.deepEqual(events.map(e => e.phase), ['press']);

  // Release KeyW while ArrowUp is still held -> no premature release!
  engine._onKeyUp({ code: 'KeyW' });
  assert.equal(engine.isPressed('accelerate'), true);
  assert.equal(keys.KeyW, false);
  assert.deepEqual(events.map(e => e.phase), ['press']);

  // Hold & repeat
  engine.tick(450);
  engine.tick(100);
  assert.ok(events.some(e => e.phase === 'hold'));
  assert.ok(events.some(e => e.phase === 'repeat'));

  // Release ArrowUp -> release event
  engine._onKeyUp({ code: 'ArrowUp' });
  assert.equal(engine.isPressed('accelerate'), false);
  assert.equal(events[events.length - 1].phase, 'release');
}

// 3. Contexts, priority & propagation blocking
{
  const engine = new InputEngine();
  engine.setContext('drive');
  engine.simulate('accelerate', 1, true);
  assert.equal(engine.isPressed('accelerate'), true);

  // Push non-propagating menu context -> accelerate is blocked and released
  engine.pushContext('menu');
  engine.tick(16);
  assert.equal(engine.isPressed('accelerate'), false);

  // Confirm is allowed in menu
  engine.simulate('confirm', 1, true);
  assert.equal(engine.isPressed('confirm'), true);

  // Pop menu -> drive context is active again
  engine.popContext('menu');
  assert.equal(engine.hasContext('drive'), true);
  assert.equal(engine.isPressed('confirm'), false);
}

// 4. Analog axis & GamepadDriver deadZone / responseCurve
{
  const engine = new InputEngine();
  engine.setContext('drive');
  engine.simulate('steerRight', 0.75, true);
  engine.simulate('steerLeft', 0.25, true);
  assert.equal(engine.getAxis('steerLeft', 'steerRight'), 0.5);

  const gp = new GamepadDriver(new InputConfig());
  assert.equal(gp._shapeAxis(0.05, 0.14, 1.6, 1.0), 0);
  assert.ok(gp._shapeAxis(0.8, 0.14, 1.6, 1.0) > 0.5);
  gp.rumble(0.5, 0.5, 100); // safe no-op without pad
}

// 5. GestureRecognizer tap, drag, swipe, cancel
{
  const listeners = new Map();
  const target = {
    addEventListener(type, fn) { listeners.set(type, fn); },
    removeEventListener(type) { listeners.delete(type); },
    setPointerCapture() {},
  };
  const gr = new GestureRecognizer(target, { dragThresholdPx: 5, swipeMinPx: 20 }).mount();
  const seen = [];
  gr.on('tap', () => seen.push('tap'));
  gr.on('drag', () => seen.push('drag'));
  gr.on('swipe', (e) => seen.push(`swipe:${e.direction}`));
  gr.on('cancel', () => seen.push('cancel'));

  // Tap
  listeners.get('pointerdown')({ pointerId: 1, clientX: 10, clientY: 10, pointerType: 'touch' });
  listeners.get('pointerup')({ pointerId: 1, clientX: 11, clientY: 11, pointerType: 'touch' });
  assert.ok(seen.includes('tap'));

  // Drag + Swipe right
  listeners.get('pointerdown')({ pointerId: 2, clientX: 10, clientY: 10, pointerType: 'touch' });
  listeners.get('pointermove')({ pointerId: 2, clientX: 50, clientY: 12, pointerType: 'touch' });
  listeners.get('pointerup')({ pointerId: 2, clientX: 50, clientY: 12, pointerType: 'touch' });
  assert.ok(seen.includes('drag'));
  assert.ok(seen.includes('swipe:right'));

  // Cancel
  listeners.get('pointerdown')({ pointerId: 3, clientX: 10, clientY: 10, pointerType: 'touch' });
  listeners.get('pointercancel')({ pointerId: 3, pointerType: 'touch' });
  assert.ok(seen.includes('cancel'));
  gr.unmount();
}

// 6. VirtualJoystick, VirtualLookSurface, export/import & corrupted config recovery
{
  const joy = new VirtualJoystick({ radius: 50, deadZone: 0.1 });
  joy.start(1, 100, 100);
  joy.move(1, 102, 100); // inside deadZone
  assert.equal(joy.x, 0);
  joy.move(1, 150, 100); // full right
  assert.ok(joy.x > 0.99);
  joy.end(1);
  assert.equal(joy.x, 0);

  const look = new VirtualLookSurface({ sensitivityX: 2, invertY: true });
  look.start(1, 10, 10);
  const d = look.move(1, 15, 12);
  assert.equal(d.dx, 10);
  assert.equal(d.dy, -2);
  look.end(1);

  const cfg = new InputConfig();
  assert.equal(cfg.importConfig('{invalid-json'), false);
  const exported = cfg.exportConfig();
  assert.equal(cfg.importConfig(exported), true);

  const engine = new InputEngine({ config: cfg });
  const info = engine.getBindingInfo('accelerate', 'keyboard');
  assert.equal(info.primary, 'W');
  assert.ok(Array.isArray(info.alternatives));

  // Micro-benchmark: 10,000 ticks + hot-path reads
  engine.setContext('drive');
  const t0 = performance.now();
  for (let i = 0; i < 10000; i++) {
    engine.tick(16.67);
    engine.isPressed('accelerate');
    engine.getAxis('steerRight', 'steerLeft');
  }
  const elapsedMs = performance.now() - t0;
  console.log(`Benchmark: 10,000 ticks + reads in ${elapsedMs.toFixed(2)} ms`);
}

console.log('input-engine.mjs: all assertions passed');

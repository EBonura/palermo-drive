import assert from 'node:assert/strict';
import { advanceWheelSpin } from '../../src/vehicles/wheel-motion.js';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
close(advanceWheelSpin(0, 0.5, 0.5), 1);
close(advanceWheelSpin(0, -0.5, 0.5), -1);
close(advanceWheelSpin(1, 0, 0.5), 1);
let phase = 0;
for (let i = 0; i < 60; i++) phase = advanceWheelSpin(phase, 0.5 / 60, 0.5);
close(phase, advanceWheelSpin(0, 0.5, 0.5));
console.log('Bus wheel phase follows signed distance, radius and is frame-rate independent.');

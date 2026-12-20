import assert from 'node:assert/strict';
import { palermoHour } from '../../src/environment/palermo-time.js';
for (const [utc,expected] of [
  ['2026-01-23T23:00:00Z',0],
  ['2026-06-23T22:15:00Z',.25],
  ['2026-03-29T00:59:30Z',2-30/3600],
  ['2026-03-29T01:00:00Z',3],
  ['2026-10-25T01:00:00Z',2],
]) assert.ok(Math.abs(palermoHour(new Date(utc))-expected)<1e-9,utc);
console.log('Palermo start clock passed midnight, summer, winter and both DST boundaries');

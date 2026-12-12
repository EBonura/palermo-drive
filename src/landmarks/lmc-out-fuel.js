// Petrol stations, collision and clearing (12 Dec 2026, outskirts nord lane). The stations themselves are drawn by src/props/fuel-props.js from FUEL_SITES; this file gives every site a landmark entry with nothing to
// build (an empty group) but the three things only a landmark can change: `walls` (the solid pillars, pumps and kiosk, a few segments each, nothing on the drive lanes between the islands), `skipIds` (the low small
// mapped buildings that are the map's drawing of the canopy or shop) and `clearFences` (the fence pieces that run through the forecourt are cut out).
import * as THREE from 'three';
import { FUEL_SITES } from '../props/fuel-sites.js';
import { siteWalls, clipFences } from '../props/fuel-props.js';

export const OUT_FUEL = FUEL_SITES.map(t => ({
  name: 'Distributore ' + t.x + ',' + t.z, x: t.x, z: t.z, radius: 20,
  skipIds: t.sk, walls: siteWalls(t), dropWalls: t.sk,
  clearFences: t.cr ? f => clipFences(f, t) : undefined,
  build: () => new THREE.Group(),
}));

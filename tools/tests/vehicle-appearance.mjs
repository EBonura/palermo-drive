import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const threeUrl = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === 'three' ? threeUrl.href : specifier, context);
  },
});

const THREE = await import(threeUrl.href);
const {
  APPEARANCE_DATA,
  generateVehicleAppearance,
  renderDecalTexture,
  acquireDecalTexture,
  releaseDecalTexture,
  getDecalRefCount,
  attachDecalToTarget,
  getDecalCacheSize,
  disposeDecalCache,
  writeTrafficPanelOverride,
  TRAFFIC_PANEL_SLOTS,
} = await import('../../src/vehicles/appearance-engine.js');
const { generatePlateText, PLATE_TEXT_PROFILE, LICENSE_PLATE_WORDS } = await import('../../src/vehicles/plate-generator.js');

{
  const data = new Float32Array(8).fill(1);
  assert.equal(writeTrafficPanelOverride({ componentColors: { frontLeftDoor: '#ff0000' } }, data, 4), TRAFFIC_PANEL_SLOTS.frontLeftDoor);
  assert.deepEqual(Array.from(data.slice(4)), [1, 0, 0, TRAFFIC_PANEL_SLOTS.frontLeftDoor]);
  writeTrafficPanelOverride(null, data, 4);
  assert.deepEqual(Array.from(data.slice(4)), [0, 0, 0, 0]);
  assert.deepEqual(Array.from(data.slice(0, 4)), [1, 1, 1, 1]);
}

{
  let mismatches = 0;
  for (let seed = 0; seed < 10000; seed++) {
    const app = generateVehicleAppearance({ seed, family: 'delivery-minivan', palette: 'commercial', overrides: { livery: 'plain-white' } });
    if (!app.mismatchedPanel) continue;
    mismatches++;
    assert.notEqual(app.mismatchedPanel.color.toLowerCase(), app.mainColor.toLowerCase());
    assert.equal(app.componentColors[app.mismatchedPanel.component], app.mismatchedPanel.color);
  }
  assert.ok(mismatches > 0);
}

{
  const tascia = generateVehicleAppearance({ vehicleId: 'tascia', seed: 'player:tascia', family: 'player' });
  assert.deepEqual(tascia.decals.map(decal => decal.id), ['tascia-door-left', 'tascia-door-right']);
  assert.ok(tascia.decals.every(decal => ['frontLeftDoor', 'frontRightDoor'].includes(decal.targetComponent)));
  assert.equal(tascia.plateText, generatePlateText('player:tascia'), 'Tascia default registration is stable');
}

// 1. Schema & immutability checks
const EXPECTED_COLORS = [
  'white', 'ivory', 'light-gray', 'silver', 'dark-gray', 'anthracite', 'black',
  'light-blue', 'medium-blue', 'dark-blue', 'navy-blue',
  'red', 'dark-red', 'burgundy',
  'green', 'dark-green', 'olive-green',
  'beige', 'sand', 'brown',
  'yellow', 'orange', 'purple', 'pink', 'turquoise',
];

assert.equal(Object.isFrozen(APPEARANCE_DATA), true);
assert.equal(Object.isFrozen(APPEARANCE_DATA.colors), true);
assert.throws(() => { APPEARANCE_DATA.colors.white = '#000000'; }, TypeError);

const actualColors = Object.keys(APPEARANCE_DATA.colors);
assert.equal(actualColors.length, 25);
assert.deepEqual([...actualColors].sort(), [...EXPECTED_COLORS].sort());
for (const [name, hex] of Object.entries(APPEARANCE_DATA.colors)) {
  assert.match(hex, /^#[0-9a-f]{6}$/i, `Invalid hex for ${name}: ${hex}`);
}

const EXPECTED_PALETTES = ['civilian', 'scooter', 'motorcycle', 'commercial', 'bicycle', 'e-scooter'];
assert.deepEqual(Object.keys(APPEARANCE_DATA.palettes).sort(), [...EXPECTED_PALETTES].sort());
for (const paletteId of EXPECTED_PALETTES) {
  const { tiers } = APPEARANCE_DATA.palettes[paletteId];
  const weightSum = Object.values(tiers).reduce((sum, t) => sum + t.weight, 0);
  assert.ok(Math.abs(weightSum - 1) < 1e-9, `Palette ${paletteId} weights must sum to 1`);
  for (const [tierName, tier] of Object.entries(tiers)) {
    assert.ok(tier.colors.length > 0, `Palette ${paletteId}.${tierName} must have colors`);
    for (const c of tier.colors) {
      assert.ok(Object.prototype.hasOwnProperty.call(APPEARANCE_DATA.colors, c), `Unknown color ${c} in ${paletteId}.${tierName}`);
    }
  }
}

assert.equal(APPEARANCE_DATA.mismatchedPanels.probability, 0.005);
assert.equal(APPEARANCE_DATA.mismatchedPanels.maxComponents, 1);
assert.deepEqual(
  [...APPEARANCE_DATA.mismatchedPanels.eligibleComponents].sort(),
  ['frontBumper', 'frontLeftDoor', 'frontRightDoor', 'hood', 'leftMirror', 'rearBumper', 'rightMirror', 'trunk'],
);
assert.deepEqual(
  [...APPEARANCE_DATA.mismatchedPanels.protectedFamilies].sort(),
  ['bus', 'carab', 'player', 'polizia', 'taxi', 'teamBus'],
);

const EXPECTED_DECALS = [
  'sicilian-trinacria', 'palermo-rosanero', 'sport-stripes', 'retro-band',
  'delivery-arancine', 'commercial-panificio', 'commercial-frutta', 'garage-custom',
  'tascia-door-left', 'tascia-door-right',
];
assert.deepEqual(Object.keys(APPEARANCE_DATA.decals).sort(), [...EXPECTED_DECALS].sort());
for (const id of EXPECTED_DECALS) {
  const d = APPEARANCE_DATA.decals[id];
  assert.equal(d.id, id);
  assert.equal(typeof d.label, 'string');
  assert.equal(typeof d.category, 'string');
  assert.equal(typeof d.targetComponent, 'string');
  assert.ok(d.anchor && Array.isArray(d.anchor.position) && d.anchor.position.length === 3);
  assert.ok(Array.isArray(d.size) && d.size.length === 2);
  assert.equal(typeof d.background, 'string');
  assert.equal(typeof d.foreground, 'string');
  assert.equal(typeof d.accent, 'string');
  assert.equal(typeof d.text, 'string');
  assert.ok(Array.isArray(d.compatibleFamilies) && d.compatibleFamilies.length > 0);
}

const EXPECTED_LIVERIES = ['plain-white', 'panificio-palermo', 'arancine-express', 'frutta-mercato', 'officina-service'];
assert.deepEqual(Object.keys(APPEARANCE_DATA.commercialLiveries).sort(), [...EXPECTED_LIVERIES].sort());
for (const id of EXPECTED_LIVERIES) {
  const liv = APPEARANCE_DATA.commercialLiveries[id];
  assert.ok(Object.prototype.hasOwnProperty.call(APPEARANCE_DATA.colors, liv.baseColor));
  for (const decalId of liv.decals) {
    assert.ok(Object.prototype.hasOwnProperty.call(APPEARANCE_DATA.decals, decalId));
  }
}

// 2. Deterministic fictional Sicilian plates
assert.equal(generatePlateText('stable-vehicle'), generatePlateText('stable-vehicle'));
assert.notEqual(generatePlateText('stable-vehicle'), generatePlateText('other-vehicle'));
assert.ok(LICENSE_PLATE_WORDS.includes(generatePlateText('stable-vehicle')));
assert.equal(PLATE_TEXT_PROFILE.background, '#ffffff');
assert.equal(PLATE_TEXT_PROFILE.ink, '#111111');
assert.equal(PLATE_TEXT_PROFILE.fontWeight, 900);
const a1 = generateVehicleAppearance({ vehicleId: 'veh-palermo-042', family: 'civilian', palette: 'civilian' });
const a2 = generateVehicleAppearance({ vehicleId: 'veh-palermo-042', family: 'civilian', palette: 'civilian' });
assert.deepEqual(a1, a2, 'Same vehicleId must produce identical appearance');

const s1 = generateVehicleAppearance({ vehicleId: 'x', seed: 'fixed-seed-99', family: 'civilian', palette: 'scooter' });
const s2 = generateVehicleAppearance({ vehicleId: 'y', seed: 'fixed-seed-99', family: 'civilian', palette: 'scooter' });
assert.equal(s1.mainColor, s2.mainColor);
assert.equal(s1.plateText, s2.plateText);
assert.deepEqual(s1.mismatchedPanel, s2.mismatchedPanel);

// 3. 10,000-sample statistical verification: weighted tiers + rare mismatched panels
const SAMPLES = 10000;
const tierCounts = { common: 0, uncommon: 0, rare: 0 };
const plateSeen = new Set();
const eligibleSet = new Set(APPEARANCE_DATA.mismatchedPanels.eligibleComponents);
let mismatchCount = 0;

for (let i = 0; i < SAMPLES; i++) {
  const app = generateVehicleAppearance({
    vehicleId: `traffic-civ-${i}`,
    family: 'civilian',
    palette: 'civilian',
  });
  tierCounts[app.colorTier] += 1;
  assert.ok(LICENSE_PLATE_WORDS.includes(app.plateText));
  plateSeen.add(app.plateText);

  const compKeys = Object.keys(app.componentColors);
  assert.ok(compKeys.length <= 1, `Expected max 1 mismatched component, got ${compKeys.length}`);
  if (app.mismatchedPanel) {
    mismatchCount += 1;
    assert.equal(compKeys.length, 1);
    assert.equal(compKeys[0], app.mismatchedPanel.component);
    assert.ok(eligibleSet.has(app.mismatchedPanel.component), `Ineligible component: ${app.mismatchedPanel.component}`);
    assert.notEqual(
      app.mismatchedPanel.color.toLowerCase(),
      app.mainColor.toLowerCase(),
      'Mismatched panel must have a distinct color from mainColor',
    );
    assert.equal(app.componentColors[app.mismatchedPanel.component], app.mismatchedPanel.color);
  }
}

assert.ok(plateSeen.size >= LICENSE_PLATE_WORDS.length * 0.8, `Expected the fictional catalog to be sampled, got ${plateSeen.size}`);

const commonRatio = tierCounts.common / SAMPLES;
const uncommonRatio = tierCounts.uncommon / SAMPLES;
const rareRatio = tierCounts.rare / SAMPLES;
assert.ok(commonRatio >= 0.67 && commonRatio <= 0.73, `Common tier ratio out of range: ${commonRatio}`);
assert.ok(uncommonRatio >= 0.22 && uncommonRatio <= 0.28, `Uncommon tier ratio out of range: ${uncommonRatio}`);
assert.ok(rareRatio >= 0.035 && rareRatio <= 0.065, `Rare tier ratio out of range: ${rareRatio}`);
assert.ok(
  mismatchCount >= 20 && mismatchCount <= 85,
  `Expected mismatched panel count in [20, 85] out of ${SAMPLES}, got ${mismatchCount}`,
);

// 4. Protected families: 0/1,000 mismatched panels & non-randomized institutional colors
for (const family of APPEARANCE_DATA.mismatchedPanels.protectedFamilies) {
  const seenColors = new Set();
  let familyMismatches = 0;
  for (let i = 0; i < 1000; i++) {
    const app = generateVehicleAppearance({
      vehicleId: `${family}-${i}`,
      family,
      palette: 'civilian',
    });
    assert.equal(app.isProtected, true);
    assert.equal(app.colorTier, 'protected');
    seenColors.add(app.mainColor);
    if (app.mismatchedPanel || Object.keys(app.componentColors).length > 0) {
      familyMismatches += 1;
    }
  }
  assert.equal(familyMismatches, 0, `Protected family ${family} must never receive mismatched panels`);
  assert.equal(seenColors.size, 1, `Protected family ${family} must never randomize institutional mainColor`);
}

// 5. Explicit overrides (componentColors, decals, livery, mainColor, plateText)
{
  const overridden = generateVehicleAppearance({
    vehicleId: 'custom-van-1',
    family: 'commercial',
    palette: 'commercial',
    overrides: {
      livery: 'arancine-express',
      componentColors: {
        hood: 'red',
        frontLeftDoor: '#123456',
      },
      decals: ['sicilian-trinacria', 'delivery-arancine'],
      plateText: '800A',
    },
  });
  assert.equal(overridden.mainColor, APPEARANCE_DATA.colors.white);
  assert.equal(overridden.livery.id, 'arancine-express');
  assert.equal(overridden.componentColors.hood, APPEARANCE_DATA.colors.red);
  assert.equal(overridden.componentColors.frontLeftDoor, '#123456');
  assert.deepEqual(overridden.decals.map(d => d.id), ['sicilian-trinacria', 'delivery-arancine']);
  assert.equal(overridden.plateText, '800A');
}

// 6. Decal texture rendering, bounded cache reuse & disposeDecalCache()
function createMockCanvasFactory() {
  const created = [];
  const createCanvas = (width, height) => {
    const ops = [];
    const ctx = {
      ops,
      fillStyle: null,
      strokeStyle: null,
      lineWidth: 1,
      font: '',
      textAlign: 'start',
      textBaseline: 'alphabetic',
      clearRect: (...args) => ops.push(['clearRect', ...args]),
      beginPath: () => ops.push(['beginPath']),
      closePath: () => ops.push(['closePath']),
      roundRect: (...args) => ops.push(['roundRect', ...args]),
      fill: () => ops.push(['fill', ctx.fillStyle]),
      stroke: () => ops.push(['stroke', ctx.strokeStyle, ctx.lineWidth]),
      fillRect: (...args) => ops.push(['fillRect', ...args, ctx.fillStyle]),
      fillText: (...args) => ops.push(['fillText', ...args]),
      save: () => ops.push(['save']),
      restore: () => ops.push(['restore']),
    };
    const canvas = { width, height, ops, getContext: () => ctx };
    created.push(canvas);
    return canvas;
  };
  return { createCanvas, created };
}

{
  disposeDecalCache();
  assert.equal(getDecalCacheSize(), 0);

  const { createCanvas, created } = createMockCanvasFactory();
  const tex1 = renderDecalTexture('sicilian-trinacria', { createCanvas });
  const tex2 = renderDecalTexture('sicilian-trinacria', { createCanvas });
  assert.ok(tex1);
  assert.equal(tex1, tex2, 'Repeated renderDecalTexture must reuse cached texture');
  assert.equal(created.length, 1, 'Canvas must only be rendered once for cached decal');
  assert.equal(getDecalCacheSize(), 1);
  assert.ok(created[0].ops.some(([op]) => op === 'roundRect'), 'Decal must draw rounded rect');
  assert.ok(created[0].ops.some(([op, text]) => op === 'fillText' && text === 'SICILIA'), 'Decal must draw fitted text');

  // Unknown decal returns null
  assert.equal(renderDecalTexture('nonexistent-decal', { createCanvas }), null);

  // Bounded cache eviction (> 64 entries)
  let evictedDisposals = 0;
  const origDispose = tex1.dispose.bind(tex1);
  tex1.dispose = () => { evictedDisposals += 1; origDispose(); };

  for (let i = 0; i < 70; i++) {
    renderDecalTexture({
      id: `synthetic-decal-${i}`,
      background: '#222222',
      foreground: '#ffffff',
      accent: '#ffaa00',
      text: `D${i}`,
    }, { createCanvas });
  }
  assert.equal(getDecalCacheSize(), 64, 'Decal cache must remain bounded at 64 entries');
  assert.equal(evictedDisposals, 1, 'Oldest evicted texture must be disposed');

  disposeDecalCache();
  assert.equal(getDecalCacheSize(), 0, 'disposeDecalCache must empty cache');
}

// 7. attachDecalToTarget parenting, polygonOffset, and transform inheritance
{
  disposeDecalCache();
  const { createCanvas } = createMockCanvasFactory();
  const doorGroup = new THREE.Group();
  doorGroup.name = 'frontLeftDoor';
  doorGroup.position.set(-0.85, 0.72, 0.2);

  const decalMesh = attachDecalToTarget(doorGroup, 'retro-band', { createCanvas });
  assert.ok(decalMesh instanceof THREE.Mesh);
  assert.equal(decalMesh.parent, doorGroup, 'Decal mesh must be parented directly to targetGroup');
  assert.ok(doorGroup.children.includes(decalMesh));
  assert.equal(decalMesh.material.polygonOffset, true);
  assert.equal(decalMesh.material.polygonOffsetFactor, -2);
  assert.equal(decalMesh.material.depthWrite, false);
  assert.equal(decalMesh.material.transparent, true);
  assert.ok(decalMesh.material.map);
  assert.equal(getDecalRefCount('retro-band'), 1, 'attachDecalToTarget must acquire decal texture ref');
  assert.equal(typeof decalMesh.userData.dispose, 'function', 'attachDecalToTarget must wire userData.dispose()');

  // Verify moving the door moves the parented decal in world space
  doorGroup.updateMatrixWorld(true);
  const posClosed = new THREE.Vector3().setFromMatrixPosition(decalMesh.matrixWorld);
  doorGroup.rotation.y = -0.9;
  doorGroup.updateMatrixWorld(true);
  const posOpen = new THREE.Vector3().setFromMatrixPosition(decalMesh.matrixWorld);
  assert.ok(posClosed.distanceTo(posOpen) > 0.001, 'Parented decal must follow door rotation');

  decalMesh.userData.dispose();
  assert.equal(getDecalRefCount('retro-band'), 0, 'userData.dispose() must release decal texture ref');
  assert.equal(decalMesh.parent, null, 'userData.dispose() must detach decal mesh from parent');
  // Idempotent second call must not underflow
  decalMesh.userData.dispose();
  assert.equal(getDecalRefCount('retro-band'), 0);
  disposeDecalCache();
}

// 8. Reference-counted decal cache safety against LRU eviction
{
  disposeDecalCache();
  const { createCanvas } = createMockCanvasFactory();
  assert.equal(getDecalRefCount('sicilian-trinacria'), 0);
  assert.equal(getDecalRefCount('unknown-decal'), 0);

  const activeTex1 = acquireDecalTexture('sicilian-trinacria', { createCanvas });
  assert.ok(activeTex1);
  assert.equal(getDecalRefCount('sicilian-trinacria'), 1);

  const activeTex2 = acquireDecalTexture('sicilian-trinacria', { createCanvas });
  assert.equal(activeTex1, activeTex2, 'acquireDecalTexture must reuse cached texture');
  assert.equal(getDecalRefCount('sicilian-trinacria'), 2);

  let activeDisposals = 0;
  const origActiveDispose = activeTex1.dispose.bind(activeTex1);
  activeTex1.dispose = () => { activeDisposals += 1; origActiveDispose(); };

  // Flood cache beyond 64 entries: active texture must NEVER be evicted or disposed
  for (let i = 0; i < 70; i++) {
    renderDecalTexture({
      id: `flood-a-${i}`,
      background: '#111111',
      foreground: '#ffffff',
      accent: '#ffaa00',
      text: `A${i}`,
    }, { createCanvas });
  }
  assert.equal(getDecalCacheSize(), 64, 'Cache must remain bounded at 64 when evictable entries exist');
  assert.equal(activeDisposals, 0, 'Active ref-counted decal must never be evicted or disposed');
  assert.equal(getDecalRefCount('sicilian-trinacria'), 2);
  assert.equal(renderDecalTexture('sicilian-trinacria', { createCanvas }), activeTex1);

  // Release once (refCount -> 1): still protected
  releaseDecalTexture('sicilian-trinacria');
  assert.equal(getDecalRefCount('sicilian-trinacria'), 1);
  assert.equal(activeDisposals, 0);

  for (let i = 0; i < 70; i++) {
    renderDecalTexture({
      id: `flood-b-${i}`,
      background: '#222222',
      foreground: '#ffffff',
      accent: '#00aaff',
      text: `B${i}`,
    }, { createCanvas });
  }
  assert.equal(activeDisposals, 0, 'Decal with refCount=1 must still be protected from eviction');

  // Final release (refCount -> 0): does NOT immediately dispose, floors at 0
  releaseDecalTexture('sicilian-trinacria');
  assert.equal(getDecalRefCount('sicilian-trinacria'), 0);
  assert.equal(activeDisposals, 0, 'releaseDecalTexture must not immediately dispose texture');
  releaseDecalTexture('sicilian-trinacria');
  assert.equal(getDecalRefCount('sicilian-trinacria'), 0, 'refCount must floor at 0');

  // Now that refCount === 0, LRU pressure evicts and disposes it cleanly
  for (let i = 0; i < 70; i++) {
    renderDecalTexture({
      id: `flood-c-${i}`,
      background: '#333333',
      foreground: '#ffffff',
      accent: '#aa00ff',
      text: `C${i}`,
    }, { createCanvas });
  }
  assert.equal(activeDisposals, 1, 'Released decal (refCount=0) must be evicted and disposed under LRU pressure');
  assert.equal(getDecalCacheSize(), 64);

  // Explicit cleanup must also preserve textures still owned by live meshes.
  disposeDecalCache();
  let batchDisposals = 0;
  for (let i = 0; i < 66; i++) {
    const tex = acquireDecalTexture({
      id: `pinned-${i}`,
      background: '#1a1c20',
      foreground: '#ffffff',
      accent: '#df6e22',
      text: `P${i}`,
    }, { createCanvas });
    const orig = tex.dispose.bind(tex);
    tex.dispose = () => { batchDisposals += 1; orig(); };
  }
  assert.equal(getDecalCacheSize(), 66, 'All actively referenced decals must stay live');
  assert.equal(batchDisposals, 0, 'No actively referenced decal may be disposed during inserts');

  disposeDecalCache();
  assert.equal(batchDisposals, 0, 'cleanup must not dispose textures with live owners');
  assert.equal(getDecalCacheSize(), 66);
  for (let i = 0; i < 66; i++) releaseDecalTexture(`pinned-${i}`);
  assert.equal(batchDisposals, 66, 'deferred cleanup must dispose each texture after its last release');
  assert.equal(getDecalCacheSize(), 0);
  assert.equal(getDecalRefCount('pinned-0'), 0);
}

console.log(
  `vehicle-appearance: all checks passed (tiers: common=${(commonRatio * 100).toFixed(1)}%, uncommon=${(uncommonRatio * 100).toFixed(1)}%, rare=${(rareRatio * 100).toFixed(1)}%, mismatched=${mismatchCount}/${SAMPLES})`,
);

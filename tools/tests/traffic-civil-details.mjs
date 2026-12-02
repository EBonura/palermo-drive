import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve(id, context, next) { return next(id === 'three' ? three.href : id, context); } });
globalThis.location = { search: '' };
const THREE = await import('three');
const { buildModels, buildParkedModels, makeMaterial } = await import('../../assets/traffic/models.js');
const { entries } = await import('../../src/engine/assets/compiled.js');
const profiles = entries.find(({ definition }) => definition.id === 'traffic-car-bodies').definition.models;
const moving = buildModels(), parked = buildParkedModels();
const originalBounds = {
  panda: [[-0.94, 0, -1.865], [0.94, 1.55, 1.865]],
  punto: [[-0.965, 0, -2.07], [0.965, 1.48, 2.07]],
  smart: [[-0.9, 0, -1.385], [0.9, 1.55, 1.385]],
};
const color = hex => new THREE.Color(hex).toArray();
const near = (a, b) => Math.abs(a - b) < 1e-6;
const sameColor = (a, b) => a.every((value, i) => near(value, b[i]));
const wheelColors = [color('#151517'), color('#a7aaae')];

function nonWheelTriangles(geometry) {
  const { position, color: colors, tint } = geometry.attributes, result = [];
  for (let i = 0; i < position.count; i += 3) {
    const c = [colors.getX(i), colors.getY(i), colors.getZ(i)];
    if (wheelColors.some(wheelColor => sameColor(c, wheelColor))) continue;
    for (let j = i; j < i + 3; j++) {
      result.push(position.getX(j), position.getY(j), position.getZ(j),
        colors.getX(j), colors.getY(j), colors.getZ(j), tint.getX(j));
    }
  }
  return result;
}

function hit(geometry, origin, direction, expectedColor, expectedTint = 0) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  const ray = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction));
  const intersection = ray.intersectObject(mesh)[0];
  assert.ok(intersection, 'expected visible face');
  const i = intersection.face.a, colors = geometry.attributes.color;
  assert.ok(sameColor([colors.getX(i), colors.getY(i), colors.getZ(i)], color(expectedColor)),
    `expected visible ${expectedColor} face at ${origin}`);
  assert.equal(geometry.attributes.tint.getX(i), expectedTint);
  mesh.material.dispose();
}

for (const name of ['panda', 'punto', 'smart']) {
  const body = profiles[name], hw = body.width / 2, f = body.length / 2;
  const rear = body.cabinRear + 0.16, front = body.cabinFront - 0.12;
  const split = rear + (front - rear) * 0.48;
  for (const [variant, geometry] of [['moving', moving[name]], ['parked', parked[name]]]) {
    assert.equal(geometry.index, null);
    const expectedAttributes = variant === 'moving'
      ? ['color', 'normal', 'position', 'tint', 'wheelPivot']
      : ['color', 'normal', 'position', 'tint'];
    assert.deepEqual(Object.keys(geometry.attributes).sort(), expectedAttributes);
    const { position, color: colors, tint, normal } = geometry.attributes;
    assert.equal(position.count, colors.count);
    assert.equal(position.count, tint.count);
    assert.equal(position.count, normal.count);
    if (variant === 'moving') {
      assert.equal(geometry.attributes.wheelPivot.itemSize, 4);
      assert.equal(geometry.attributes.wheelPivot.count, position.count);
      assert.ok(geometry.attributes.wheelPivot.array.some((value, i) => i % 4 === 2 && value === 1));
      const pivot = geometry.attributes.wheelPivot;
      const frontX = hw - 0.1, frontZ = f - body.wheelOverhang;
      const tireVertices = [];
      for (let i = 0; i < position.count; i++) {
        if (near(pivot.getX(i), body.wheelRadius) && near(pivot.getY(i), frontZ) && near(pivot.getW(i), frontX)
          && sameColor([colors.getX(i), colors.getY(i), colors.getZ(i)], wheelColors[0])) {
          tireVertices.push([position.getX(i), position.getY(i)]);
        }
      }
      assert.ok(tireVertices.some(([x, y]) => near(x, frontX + 0.076) && near(y, 0)), `${name} front tread touches ground`);
      assert.ok(tireVertices.some(([x]) => near(x, frontX + 0.1)), `${name} front tire has an outer sidewall`);
    }
    assert.ok(position.count / 3 < 800, `${name} ${variant} triangle budget`);
    for (const value of [...position.array, ...normal.array, ...colors.array]) assert.ok(Number.isFinite(value));
    for (const value of tint.array) assert.ok(value === 0 || value === 1);
    geometry.computeBoundingBox();
    for (const [actual, expected] of [[geometry.boundingBox.min.toArray(), originalBounds[name][0]],
      [geometry.boundingBox.max.toArray(), originalBounds[name][1]]]) {
      assert.ok(actual.every((value, i) => near(value, expected[i])), `${name} ${variant} bounds`);
    }
    for (const s of [-1, 1]) {
      const side = [s * 2, body.beltHeight - 0.11, rear + 0.26];
      hit(geometry, side, [-s, 0, 0], '#222326');
      if (name !== 'smart') {
        hit(geometry, [s * 2, body.beltHeight - 0.11, split + 0.23], [-s, 0, 0], '#222326');
        const topZ = body.roofRear + (body.roofFront - body.roofRear) * 0.48;
        hit(geometry, [s * 2, (body.beltHeight + body.height - 0.04) / 2, (split + topZ) / 2],
          [-s, 0, 0], '#ffffff', 1);
      }
      hit(geometry, [s * 2, body.wheelRadius, f - body.wheelOverhang + body.wheelRadius * 0.36],
        [-s, 0, 0], '#222326');
      hit(geometry, [s * 0.5, body.beltHeight - 0.22, f + 1], [0, 0, -1], '#c68a3b');
      hit(geometry, [s * (hw - 0.22), body.beltHeight - 0.23, -f - 1], [0, 0, 1], '#c68a3b');
    }
    hit(geometry, [0, 0.435, f + 1], [0, 0, -1], '#e9e6d8');
    hit(geometry, [0.43, 0.265, -f - 1], [0, 0, 1], '#151517');
    hit(geometry, [0.458, 0.265, -f - 1], [0, 0, 1], '#a7aaae');
    console.log(`${name} ${variant}: ${position.count / 3} triangles`);
  }
  assert.deepEqual(nonWheelTriangles(moving[name]), nonWheelTriangles(parked[name]));
}
const material = makeMaterial();
assert.equal(material.transparent, false);
assert.equal(material.vertexColors, true);
assert.equal(material.customProgramCacheKey(), 'traffic-tint-wheel-spin-panel-v3');
const shader = { vertexShader: '#include <common>\n#include <begin_vertex>\n#include <beginnormal_vertex>\n#include <color_vertex>' };
material.onBeforeCompile(shader);
assert.match(shader.vertexShader, /attribute float panelSlot;/);
assert.match(shader.vertexShader, /attribute vec4 panelOverride;/);
assert.match(shader.vertexShader, /abs\(panelSlot - panelOverride\.w\) < 0\.25\) vColor\.rgb = panelOverride\.rgb/);
assert.ok(shader.vertexShader.indexOf('instanceColor.xyz, tint') < shader.vertexShader.indexOf('vColor.rgb = panelOverride.rgb'),
  'Panel override must follow instance body tint');
console.log('Civil details are visible, fixed-color, bounded and shared by moving and parked cars.');

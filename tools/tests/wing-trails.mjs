// node tools/tests/wing-trails.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
const require = createRequire(resolve('tools/build/package.json'));
const { outputFiles } = require('esbuild').buildSync({
  stdin: { contents: "export * as T from 'three'; export * from './src/player/vehicle-trails.js';", resolveDir: process.cwd() },
  bundle: true, write: false, globalName: 'api', nodePaths: [resolve('tools/build/node_modules')]
});
const { T, createTrails } = runInNewContext(outputFiles[0].text + ';api', { console, performance });
for (const steps of [[1/60], [1/25], [1/30], [0.016,0.085,0.012,0.035]]) {
  const scene = new T.Scene(), trails = createTrails({scene}), mesh = scene.children[0];
  const g = mesh.geometry, p = g.attributes.position, a = g.attributes.aT;
  const rig = {tilt: new T.Group(), A:{wing:{x:2,y:0,z:0}}, tpl:{spec:{tiltPivot:[0,0,0]}}};
  const car = {flying:true,wings:true,agl:10,vx:0,vz:40}, camera = new T.PerspectiveCamera();
  camera.position.set(0,15,-10);
  const tick = dt => {
    rig.tilt.position.z += car.vz*dt;
    trails.update(dt,car,rig,camera,false);
  };
  tick(0);
  assert.ok(!mesh.visible);
  for (let f = 0; f < 230; f++) {
    tick(steps[f%steps.length]);
    assert.ok(mesh.visible);
    const segments = g.drawRange.count/12;
    assert.ok(segments >= 1 && segments <= 55);
    for (let k = 0; k < 4; k+=2) {
      let last = -1;
      for (let row = 0; row <= segments; row++) {
        const i = row*4+k;
        const z = (p.getZ(i)+p.getZ(i+1))/2, age = a.getY(i);
        assert.ok(age > last && age <= 1);
        assert.ok(Math.abs(z+age*88-rig.tilt.position.z) < 0.004);
        assert.ok(Math.abs(p.getX(i)-p.getX(i+1)) > 0.1);
        assert.equal(a.getX(i),-1);
        assert.equal(a.getX(i+1),1);
        last = age;
      }
    }
  }
  car.flying=false;
  tick(.1);
  assert.ok(mesh.visible);
  car.flying=true;
  tick(.01);
  assert.ok(!mesh.visible);
  tick(.02);
  assert.ok(mesh.visible);
  rig.tilt.position.x+=500;
  tick(.02);
  assert.ok(!mesh.visible);
  for(let i=0;i<40;i++)tick(.02);
  car.flying=false;
  tick(2.3);
  assert.ok(!mesh.visible);
}
console.log('Wing tips, sample spacing, short draws, fade, resumption and jumps passed');

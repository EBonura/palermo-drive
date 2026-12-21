// Reproduce the moving orange wash in Piazza Borgo Vecchio at 23:00.
// node tools/bench/borgo-lights.mjs dist-stg [capture.jpg]
// Use --timing instead of the capture path for a 4x CPU night benchmark.
// Follow the start heading at 4 m/s through the square. Script the car pose
// so different pedestrian and furniture collisions cannot change the route.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { measureFrames } from '../perf/drives.mjs';
import { startServer } from '../build/serve.mjs';

const [root = 'dist-stg', capture] = process.argv.slice(2);
const pp = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await pp.launch({ executablePath: CHROME, args: GPU_ARGS });
const { server, port } = await startServer(resolve(root), '');
try {
  const page = await browser.newPage(), errors = [];
  page.on('console',m=>{if(/GL_INVALID|Shader Error|VALIDATE_STATUS|shader failed/.test(m.text()))errors.push(m.text())});
  page.on('pageerror', e => errors.push(e.message));
  const timing = capture === '--timing';
  await page.setViewport({ width: timing ? 844 : 960, height: timing ? 390 : 500, isMobile: true, hasTouch: true, deviceScaleFactor: timing ? 2 : 1 });
  await page.goto('http://127.0.0.1:' + port + '/?play&spot=77&debug&fixres&clean&help=0&time=23&weather=clear&cloud=off&p2p=off');
  await page.waitForFunction(() => window.game?.lean && !document.querySelector('#loading:not(.gone)') &&
    game.world.visiblePending() === 0, { timeout: 90000 });
  await new Promise(done => setTimeout(done, 2200));
  if (timing) {
    const cdp = await page.createCDPSession();
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await new Promise(done => setTimeout(done, 3500));
    for (const sample of [1, 2]) {
      const { fps, p50, p95, render, calls, triangles, over50 } = await page.evaluate(measureFrames, 6);
      console.log(JSON.stringify({ name: 'Borgo 23:00', sample, fps, p50, p95, render, calls, triangles, over50 }));
    }
    assert.deepEqual(errors, []);
  } else {
    const { report, image } = await page.evaluate(async save => {
      const { car, scene, renderer, proj } = game;
      const lights = scene.children.filter(l => l.isPointLight && l.distance === 38);
      const { x, z, th } = car, [px, pz] = proj(38.1282784, 13.3585433);
      if (Math.hypot(x - px, z - pz) > 45) throw Error('Start pin is no longer Borgo Vecchio');
      const halo=scene.children.find(o=>o.isPoints && o.material.uniforms?.uAmt?.value>0 && o.visible && o.geometry.attributes.aSize);
      if(!halo)throw Error('Expected visible night lamp halos');
      const gl=renderer.getContext(), pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
      const report={lights:lights.length,fixtures:halo.geometry.drawRange.count,walkSamples:0,maxChange:0,changedPixels:0,frames:0};
      // Freeze the camera, scene and clock. Only the player coordinate
      // passed to lighting moves. Keep the headlight off for this pass.
      const held=game.state, walking=car.onFoot;
      game.state='pause';
      car.onFoot=true;
      const clock=performance.now(),wall=Date.now(),oldDate=Date.now;
      Object.defineProperty(performance,'now',{value:()=>clock,configurable:true});
      Date.now=()=>wall;
      let ref;
      const sky=scene.children.find(o=>o.material?.uniforms?.uStars);
      if(!sky)throw Error('Missing night sky');
      for(let i=-1;i<=22;i++){
        const distance=Math.max(i,0)*2.5;
        car.x=x+distance*Math.sin(th); car.z=z+distance*Math.cos(th);
        game.dayNight.update(.26);
        // The star twinkle runs on real time even with the game paused.
        sky.material.uniforms.uTime.value=0;
        renderer.render(scene,game.camera);
        gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        if(i<0)continue;
        if(!i){
          ref=pixels.slice();
          if(!ref.some((n,j)=>j%4!==3 && n>140))throw Error('Blank night render');
          continue;
        }
        let changed=0;
        for(let j=0;j<pixels.length;j+=4){
          const diff=Math.max(Math.abs(pixels[j]-ref[j]),Math.abs(pixels[j+1]-ref[j+1]),Math.abs(pixels[j+2]-ref[j+2]));
          if(diff>2)changed++;
          report.maxChange=Math.max(report.maxChange,diff);
        }
        report.walkSamples++;report.changedPixels=Math.max(report.changedPixels,changed);
      }
      delete performance.now;Date.now=oldDate;
      car.x=x;car.z=z;car.onFoot=walking;game.state=held;
      const start=performance.now();
      let image;
      return new Promise(done=>{
        function frame(now){
          const distance=Math.min(55,Math.max(0,now-start)*.004);
          report.frames++;
          if(save && !image && distance>=17.5)image=renderer.domElement.toDataURL('image/jpeg',.91);
          car.x=x+distance*Math.sin(th);car.z=z+distance*Math.cos(th);
          car.th=th;car.vx=car.vz=0;
          if(distance>=55)done({report,image});
          else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
    }, !!capture);
    if (image) writeFileSync(capture, Buffer.from(image.split(',')[1], 'base64'));
    console.log(JSON.stringify(report));
    assert.deepEqual(errors, []);
    assert.equal(report.lights, 0, 'Street lights must not follow the player');
    assert.ok(report.frames>100 && report.fixtures>0 && report.walkSamples===22);
    assert.equal(report.maxChange, 0, 'Street illumination depends on player position');
  }
} finally {
  await browser.close();
  server.close();
}

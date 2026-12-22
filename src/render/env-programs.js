// The programs of the sky's reflections (three's PMREMGenerator, src/environment/daynight.js bakeEnv), asked for ahead of the bake. three.js links them one after the other in the middle of the first bake, and
// each is a wait for the driver: on a cold cache they were the longest wait left at the start, and after a lost context the bake stood behind every program of the city.
// The generator's own passes run here with a compile in place of each draw. three.js finds a program again by its source and parameters, so any generator uses these while they are kept.
import * as THREE from 'three';

export function createEnvPrograms(renderer) {
  let gen = null, sky = null, own = [];
  function ask() {
    const before = new Set(renderer.info.programs), prev = renderer.getRenderTarget();
    try {
      gen = new THREE.PMREMGenerator(renderer);
      gen._setSize(256);
      const target = gen._allocateTarget(), source = gen._getSourceTarget(true);
      gen._renderCube = (to, lod, material) => {
        renderer.setRenderTarget(to);
        gen._boxMesh.material = material;
        renderer.compile(gen._boxMesh, gen._cubeCamera.children[0]);
      };
      // the coloured sphere of bakeEnv
      const geo = new THREE.SphereGeometry(1, 3, 2);
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
      sky = new THREE.Scene();
      sky.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
      renderer.setRenderTarget(source);
      renderer.compile(sky, gen._cubeCamera.children[0]);
      gen._blur(target, 0.04);
      gen._applyPMREM(target);
      target.dispose();
    } catch (e) { console.warn('[env] reflections not compiled ahead', e); }
    finally { renderer.setRenderTarget(prev); }
    own = renderer.info.programs.filter(p => !before.has(p));
  }
  ask();
  renderer.domElement.addEventListener('webglcontextrestored', ask);
  return {
    ready: () => own.every(p => p.isReady()),
    async wait(ms = 60000) { for (const t0 = performance.now(); !this.ready() && performance.now() - t0 < ms;) await new Promise(r => setTimeout(r, 16)); },
  };
}

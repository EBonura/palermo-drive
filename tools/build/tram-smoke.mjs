// tools/release/withbrowser.sh node tools/build/tram-smoke.mjs
// All mapped tram tiles on two synthetic grades, railway landmark batches and one moving fleet.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { CHROME, GPU_ARGS } from './browser.mjs';
import { startServer } from './serve.mjs';

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
const { server, port } = await startServer(fileURLToPath(new URL('../../', import.meta.url)), '');
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/tools/build/serve.mjs`);
  await page.setContent(`<link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const result = await page.evaluate(async () => {
    window.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000] };
    const T = await import('three');
    const { hooks } = await import('/src/core/core.js');
    const { initTrams, drawTrams, buildTram } = await import('/src/roads/trams.js');
    const { label, rect } = await import('/src/roads/tram-atlas.js');
    const { tramTrackGeometry } = await import('/src/roads/tram-track.js');
    const { railLandmarks } = await import('/src/landmarks/rail-strip.js');
    const { RAILS } = await import('/src/landmarks/rail-sud-data.js');
    const { RAILS_CN } = await import('/src/landmarks/rail-cn-data.js');
    const tiles = '-10_-3 -10_-4 -10_-5 -11_-2 -11_-3 -11_-4 -12_-3 -12_-4 -4_-4 -5_-4 -6_-1 -6_-2 -6_-3 -6_-4 -6_0 -6_1 -6_2 -7_-3 -8_-3 -9_-3 -9_-4 -9_-5 1_1 2_1 2_2 3_2 3_3 4_2 4_3 5_3 6_3 6_4 7_4 8_4 8_5 9_5 9_6'.split(' ');
    const check = (ok, label) => { if (!ok) throw new Error(label); };
    // Canvas upload discards the pixels. Ensure atlas recovery repaints
    // the same sheet, including seeded ballast, tactile paving and lights.
    function checkRepaint(texture, width, height) {
      const image = texture.image;
      check(image.width === width && image.height === height, 'texture budget');
      const original = image.toDataURL();
      texture.onUpdate();
      check(image.width === 1 && image.height === 1, 'released paint');
      texture.dispose();
      check(image.toDataURL() === original, 'repeatable paint');
    }
    const areas = [...Object.values(rect), label('')];
    for (const [i, [x,y,w,h]] of areas.entries()) {
      check(x >= 0 && y >= 0 && x+w <= 512 && y+h <= 272, 'above the name rows');
      for (const [u,v,a,b] of areas.slice(0, i))
        check(x+w <= u || u+a <= x || y+h <= v || v+b <= y, 'disjoint paint regions');
    }
    function measure(g) {
      const n = g.attributes.position.count;
      check(g.index && g.index.array.every(i => i < n), 'valid indices');
      let bytes = g.index.array.byteLength;
      for (const a of Object.values(g.attributes)) {
        check(a.count === n && a.array.every(Number.isFinite), 'attribute alignment');
        bytes += a.array.byteLength;
      }
      return { vertices: n, triangles: g.index.count / 3, bytes };
    }
    // UV seams duplicate vertices. Weld by physical position and require
    // each directed edge to have a matching edge in the opposite direction.
    function closed(g) {
      const p = g.attributes.position, ids = [], edges = new Map();
      for (let i = 0; i < p.count; i++) {
        ids.push([p.getX(i),p.getY(i),p.getZ(i)].map(v => Math.round(v*1e5)).join(','));
      }
      const idx = g.index.array;
      for (let i = 0; i < idx.length; i += 3) {
        for (let j = 0; j < 3; j++) {
          const u = ids[idx[i+j]], v = ids[idx[i+(j+1)%3]];
          check(u !== v, 'nonzero tram edge');
          const key = u < v ? u+' '+v : v+' '+u;
          edges.set(key, (edges.get(key) || 0) + (u < v ? 1 : -1));
        }
      }
      check([...edges.values()].every(v => v === 0), 'closed tram');
    }
    function checkBounds(cabs, centre, checkDirection) {
      const { parts } = cabs.userData.leanMover;
      check(parts.length === 6*centre.count && parts === centre.userData.leanMover.parts, 'per-tram bounds');
      const mat = new T.Matrix4(), p = new T.Vector3(), origin = new T.Vector3(), forward = new T.Vector3();
      for (let t = 0; t < centre.count; t++) {
        centre.getMatrixAt(t,mat);
        origin.setFromMatrixPosition(mat);
        const j = t*6;
        for (const m of [0,1,2]) {
          const mesh = m === 1 ? centre : cabs;
          mesh.getMatrixAt(m === 1 ? t : t*2 + (m === 2 ? 1 : 0), mat);
          if (m !== 1 && checkDirection) {
            p.setFromMatrixPosition(mat).sub(origin);
            forward.set(0,0,1).transformDirection(mat);
            check(forward.dot(p) > 0, 'both cabs face out');
          }
          const pos = mesh.geometry.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            p.fromBufferAttribute(pos,i).applyMatrix4(mat);
            check(p.x >= parts[j] && p.x <= parts[j+2] && p.z >= parts[j+1] && p.z <= parts[j+3]
              && p.y >= parts[j+5] && p.y <= parts[j+4], 'visible shell and contact wire');
          }
        }
      }
    }
    const scene = new T.Scene(), renderer = new T.WebGLRenderer(), camera = new T.PerspectiveCamera(60, 1, .1, 12000);
    let samples = 0, sloped = false;
    hooks.ground = (x,z) => { samples++; return sloped ? .02*x + .013*z : 0; };
    initTrams({ scene, raised: () => false });
    const [train, middle] = scene.children, { map } = train.material;
    check(train.count === 24 && middle.count === 12 && middle.material === train.material, 'two cabs per tram');
    const cab = measure(train.geometry), body = measure(middle.geometry);
    check(cab.triangles*2 + body.triangles <= 800, 'complete tram budget');
    for (const mesh of [train, middle]) {
      check(mesh.isInstancedMesh && mesh.castShadow && mesh.receiveShadow, 'instanced and shadowed');
      check(!mesh.intersectsFrustum({ intersectsBox: () => false }), 'distant camera');
      check(mesh.intersectsFrustum({ intersectsBox: () => true }), 'visible camera');
      const { min,max } = mesh.geometry.boundingBox;
      check(max.x <= 1.201 && min.x >= -1.201 && min.y >= -.001, 'body footprint');
      if (mesh === train) check(max.z <= 4.301 && min.z >= -4.301, '8.6 metre cab');
      else check(Math.abs(max.y-5.7) < .001 && max.z < 5.2 && min.z > -5.2, 'collector and bellows');
      closed(mesh.geometry);
    }
    checkBounds(train, middle, true);
    check(map.image.width === 512 && map.image.height === 512, 'shared transit atlas');
    checkRepaint(map, 512, 512);
    const before = train.instanceMatrix.array.slice();
    hooks.tick(1/30); drawTrams();
    check(train.instanceMatrix.array.some((x,i) => before[i] !== x) && train.instanceMatrix.array.every(Number.isFinite), 'fleet movement');
    camera.position.set(0, 9000, 0); camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    check(renderer.info.render.calls === 2, 'two fleet draws');
    scene.remove(train, middle);
    sloped = true;
    for (let i = 0; i < 600; i++) hooks.tick(.1);
    drawTrams();
    checkBounds(train, middle, false);

    const ramps = tramTrackGeometry([{ p: [0,0, 0,0, 30,0] }], x => x >= 12 && x <= 18 ? .2 : .05);
    const ys = ramps.line.attributes.position;
    check(Array.from({ length: ys.count }, (_,i) => ys.getX(i)).filter(x => [9,12,18,21].includes(x)).length === 4, 'both kerb transitions');
    const data = await Promise.all(tiles.map(t => fetch('/world/tiles/' + t + '.json').then(r => r.json()).then(d => d.tram)));
    let track;
    const stats = [];
    for (const slope of [false, true]) {
      sloped = slope; samples = 0;
      let triangles = 0, draws = 0, bytes = 0, platforms = 0;
      for (const [i,tr] of data.entries()) {
        const g = buildTram(tr, tiles[i]);
        let tileTris = 0, freed = 0;
        for (const st of tr.s || []) {
          if (st.a) platforms++;
          check(label(st.n)[1] >= 272, 'missing sign ' + st.n);
        }
        for (const m of g.children) {
          if (m.isMesh && m.material.map !== map) {
            if (!track) {
              track = m.material.map;
              checkRepaint(track, 128, 128);
            }
            check(track === m.material.map, 'one track sheet');
          }
          const info = measure(m.geometry);
          bytes += info.bytes + (m.instanceMatrix?.array.byteLength || 0);
          if (m.isMesh) tileTris += info.triangles * (m.count || 1);
          if (m.isInstancedMesh) {
            m.addEventListener('dispose', () => freed++);
            check(m.count === tr.o.length && m.material.map === map, 'mast instances');
            const matrix = new T.Matrix4();
            m.getMatrixAt(0, matrix);
            check(Math.abs(matrix.elements[0] - Math.cos(tr.o[0][2])) < .001, 'mast arm across track');
          }
        }
        check(g.userData.tris === tileTris, 'reported triangle count');
        triangles += tileTris; draws += g.children.length;
        if (tiles[i] === '8_4') {
          scene.add(g); camera.position.set(4339, 4, 2436); camera.lookAt(4336, 1, 2431);
          renderer.render(scene, camera); scene.remove(g);
        }
        for (const m of g.children) m.geometry.dispose();
        check(freed === Number(!!tr.o?.length), 'instance lifetime');
      }
      check(platforms === 71 && draws === 137 && samples < 14000, 'coverage and height lookup budget');
      check(triangles < (slope ? 52000 : 34000) && bytes < (slope ? 1500000 : 680000), 'geometry budget');
      stats.push({ slope, platforms, draws, triangles, bytes, samples });
    }
    check(track, 'track paint exists');
    const rail = [
      ...railLandmarks(RAILS, { masts: true, mastMin: 200 }),
      ...railLandmarks(RAILS_CN, { masts: true, cuts: [[-4573,-5741,9],[-4657,-5736,4],[-5539,-6445,4]] }),
    ];
    let calls = 0, triangles = 0, ballast;
    for (const cell of rail) {
      const g = cell.build(); calls += g.children.length; triangles += g.userData.tris;
      for (const m of g.children) {
        if (m.name.includes(':railStrip')) {
          ballast ??= m.material.map;
          check(m.material.map === ballast, 'shared railway sheet');
        }
        m.geometry.dispose();
      }
    }
    checkRepaint(ballast, 128, 96);
    check(rail.length === 38 && calls <= 72 && triangles < 16000, 'railway budget');
    renderer.dispose();
    return { cab, body, stats, rail: { cells: rail.length, calls, triangles } };
  });
  assert.deepEqual(errors, []);
  console.log('Trams passed', result);
} finally {
  await browser.close(); server.close();
}

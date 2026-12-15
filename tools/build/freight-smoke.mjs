// tools/release/withbrowser.sh node tools/build/freight-smoke.mjs
// Use the existing ?yardrow model sheet, real port builders and fuel sites.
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
  await page.goto(`http://127.0.0.1:${port}/tools/build/serve.mjs?yardrow=0,0`);
  await page.setContent(`<link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const result = await page.evaluate(async () => {
    window.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000] };
    const T = await import('three');
    const { hooks } = await import('/src/core/core.js');
    const { yardSet, yardMeshes } = await import('/src/props/yard-props.js');
    const { buildPortYard } = await import('/src/city/port-yard.js');
    const { fuelSet } = await import('/src/props/fuel-props.js');
    const { FUEL_SITES } = await import('/src/props/fuel-sites.js');
    const check = (ok, label) => { if (!ok) throw new Error(label); };
    function build(it) { let p; do { p = it.next(); } while (!p.done); return p.value; }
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
    const scene = new T.Scene(), parent = new T.Group();
    scene.add(parent, new T.HemisphereLight(0xffffff, 0xcccccc, 2));
    const row = build(yardSet({ own: [], S: { x0: -1, z0: -1, x1: 200, z1: 200 } }, () => false));
    const yard = measure(row.yard), { meshes, tris } = yardMeshes(row, parent, new T.MeshStandardMaterial());
    check(meshes.length === 1 && tris === yard.triangles && tris < 700 && yard.bytes < 46000, 'freight draw and buffer budget');
    const map = meshes[0].material.map;
    check(map.image.width === 512 && map.image.height === 256, 'one small atlas');

    let onTile;
    const port = buildPortYard({ scene, world: { onTile(fn) { onTile = fn; return () => { onTile = null; }; } } });
    const lining=port.root.getObjectByName('dock-lining');
    const dock=measure(lining.geometry);
    const sheet=lining.material.map;
    check(sheet.image.width===128 && sheet.image.height===128 && dock.triangles<=40,'dock budget');
    const {dockCarve,dredgeDock,WATER_HOLES}=await import('/src/city/dock-ground.js');
    const {terrainTask,PALETTE}=await import('/src/city/terrain-task.js');
    let probes=0;
    for(const step of [2.5,5,10]){
      const n=500/step+1,ring=WATER_HOLES[0];
      for(const z0 of [-3000,-2500]){
        const pos=new Float32Array(n*n*3);
        for(let j=0;j<n;j++) for(let i=0;i<n;i++){
          const x=500+i*step,z=z0+j*step,k=(j*n+i)*3;
          pos[k]=x;pos[k+1]=dockCarve(x,z,2)-.2;pos[k+2]=z;
        }
        const baseline=pos.slice();
        dredgeDock(pos,n,step,500,z0);
        const lat=Float64Array.from({length:(n+2)**2},(_,i)=>
          dockCarve(500+(i%(n+2)-1)*step,z0+(Math.floor(i/(n+2))-1)*step,2));
        const worker=terrainTask({n,x0:500,z0,lat,step,gr:{},hist:[500,1000],urban:0,uvs:1,
          pvf:null,rdf:null,pavez:[],pal:new Float64Array(PALETTE.length*3).fill(.35),pack:true,parts:true}).value;
        check(worker.idx && pos.every((v,i)=>worker.pos[i]===v),'packed worker dock diverged');
        for(let k=0;k<pos.length;k+=3) {
          check(pos[k]===baseline[k] && pos[k+2]===baseline[k+2] && pos[k+1]<=baseline[k+1],'dredge only lowers terrain');
          if(pos[k]<730 || pos[k]>905 || pos[k+2] < -2720 || pos[k+2] > -2360)
            check(pos[k+1]===baseline[k+1],'outside dock');
        }
        // Sample each wall against both triangle halves of the real grid.
        for(let i=0;i<ring.length;i+=2){
          const a=ring[i],b=ring[i+1],c=ring[(i+2)%ring.length],d=ring[(i+3)%ring.length];
          const count=Math.ceil(Math.hypot(c-a,d-b)*10);
          for(let q=0;q<count;q++){
            const x=a+(c-a)*q/count,z=b+(d-b)*q/count;
            if(z<z0 || z>=z0+500) continue;
            const u=(x-500)/step,v=(z-z0)/step,dx=u%1,dz=v%1;
            const k=(Math.floor(v)*n+Math.floor(u))*3+1;
            const y=dx+dz<=1?pos[k]*(1-dx-dz)+pos[k+3]*dx+pos[k+3*n]*dz:
              pos[k+3*n+3]*(dx+dz-1)+pos[k+3]*(1-dz)+pos[k+3*n]*(1-dx);
            check(y<0,'terrain above tide at '+[step,x,z,y]);
            probes++;
          }
        }
      }
    }
    const cranes = port.root.children.filter(m => m.material.map === map);
    const kinds = new Set(cranes.map(m => m.geometry));
    check(cranes.length === 9 && kinds.size === 5, 'shared crane templates');
    for (const g of kinds) check(measure(g).triangles <= 650, 'crane budget');
    const first = cranes[0];
    hooks.ground = () => 5;
    onTile('full', { i: Math.floor(first.position.x / 500), j: Math.floor(first.position.z / 500) });
    check(Math.abs(first.position.y - 4.7) < .0001, 'terrain reseating');

    const renderer = new T.WebGLRenderer(), camera = new T.PerspectiveCamera(42, 1, .1, 160);
    renderer.setSize(230, 230);
    camera.position.set(8, 4, 81); camera.lookAt(0, 2, 72);
    renderer.render(scene, camera);
    check(renderer.info.render.calls === 1, 'one yard draw');
    camera.position.copy(first.position).add(new T.Vector3(30, 16, 40));
    camera.lookAt(first.position.x, 30, first.position.z);
    renderer.render(scene, camera);
    check(renderer.info.render.calls && !renderer.getContext().getError(), 'crane render');
    port.dispose(); check(!onTile && !port.root.parent, 'port teardown');
    check(!sheet.userData._releaseCanvas && sheet.image.width===0,'dock canvas teardown');
    renderer.dispose();

    // Exercise generated stacks, rotations and the fence clearance grid.
    const p = [2100,2100,2220,2100,2220,2160,2100,2160];
    const anchors = [];
    const env = {
      S: { x0: 2000, z0: 2000, x1: 2500, z1: 2500, bdata: [{ p, t: 'industrial', c: 3 }],
        fences: [{ k: 'w', p: [2092,2000,2092,2250] }] },
      bl: [{ outer: [[2100,2100],[2220,2100],[2220,2160],[2100,2160]] }], own: [0],
      occAdd: (x, z) => anchors.push([x,z]), occHit: () => false, inBounds: () => true,
      inB: () => false, nearWall: () => false, nearRoad: () => null, asphalt: () => false, fall: () => 0, gy: () => 5,
    };
    const actual = build(yardSet(env, () => true));
    check(actual?.nYard && anchors.every(([x]) => Math.abs(x - 2092) >= 1.3), 'fence exclusion');
    measure(actual.yard);
    actual.yard.computeBoundingBox();
    check(actual.yard.boundingBox.max.y > 10, 'stacked containers');
    const fuel = build(fuelSet({
      S: { x0: -10000, z0: -10000, x1: 10000, z1: 10000 }, gy: () => 0, occAdd() {},
    }, [], () => false));
    check(fuel.n === FUEL_SITES.length && measure(fuel.geo).triangles > 0, 'shared MB fuel compatibility');
    return { dock, probes, yard, crane: measure(first.geometry), templates: kinds.size, stations: fuel.n, placements: anchors.length };
  });
  assert.deepEqual(errors, []);
  console.log('Freight passed', result);
} finally {
  await browser.close(); server.close();
}

# Two-wheel builder measurements

Measured on 2026-12-02 with Node 26.13.0 and the repository's installed Three.js. The current builder was committed at `cea77bf9972a0d301a0c40798aaa3b74f82f8584`; the comparison is `435f3096b01708f119f8772776aa89ed68f821c3`, before the current two-wheel rig changes. The model JSON and wheel-motion module are unchanged between those commits. The measurement invokes both actual builders in one Node process. For each model it warms both builders 20 times, alternates their order for 120 timed constructions, records the median wall-clock construction time, and disposes every rig outside the timed interval. Each geometry and material count is the number of unique objects referenced by the resulting rig; mesh counts include `InstancedMesh` objects. Triangle and vertex counts include every instance of the bicycle spokes. Vertices count position entries, not measured GPU vertex shader invocations.

| Model | Median construction ms, before / after | Meshes, before / after | Geometries, before / after | Materials, before / after | Triangles, before / after | Vertices, before / after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| urban-scooter | 0.748 / 0.703 | 45 / 46 | 45 / 46 | 10 / 10 | 2,592 / 2,604 | 2,598 / 2,622 |
| sport-scooter | 0.560 / 0.583 | 43 / 44 | 43 / 44 | 12 / 12 | 2,072 / 2,084 | 2,124 / 2,148 |
| delivery-scooter | 0.571 / 0.575 | 46 / 47 | 46 / 47 | 11 / 11 | 2,160 / 2,172 | 2,268 / 2,292 |
| naked-moto | 0.671 / 0.724 | 49 / 51 | 49 / 51 | 10 / 10 | 2,476 / 2,500 | 2,740 / 2,788 |
| sport-moto | 0.749 / 0.725 | 46 / 48 | 46 / 48 | 11 / 11 | 2,436 / 2,460 | 2,491 / 2,539 |
| classic-moto | 0.764 / 0.806 | 58 / 60 | 58 / 60 | 10 / 10 | 2,960 / 2,984 | 3,319 / 3,367 |
| city-bike | 0.755 / 0.651 | 56 / 44 | 56 / 44 | 8 / 8 | 2,420 / 2,468 | 2,820 / 2,900 |
| mountain-bike | 1.154 / 1.052 | 79 / 68 | 79 / 68 | 6 / 6 | 2,592 / 2,652 | 3,228 / 3,332 |
| trekking-bike | 0.703 / 0.610 | 54 / 42 | 54 / 42 | 8 / 8 | 2,424 / 2,472 | 2,812 / 2,892 |
| urban-e-scooter | 0.480 / 0.570 | 24 / 26 | 24 / 26 | 8 / 8 | 1,208 / 1,256 | 1,394 / 1,474 |
| commuter-e-scooter | 0.629 / 0.630 | 29 / 31 | 29 / 31 | 8 / 8 | 1,324 / 1,372 | 1,594 / 1,674 |

The bicycle mesh reductions reflect instanced spokes; added controls and calipers increase the triangle counts. These CPU timings are a single local run and are sensitive to JIT compilation, garbage collection, scheduling and machine state. They do not establish a performance improvement. Mesh count is not a measured draw-call count. No renderer, GPU work, texture memory, animation-update time, frame time, NPC riders, streaming or mixed-traffic scenario was measured. In particular, the cost of the new parked-system limit of 12 full rigs is not quantified here.

## Reproduction

Run the following as a temporary `.mjs` file from the repository root with Node 26 and installed `tools/build/node_modules/three`. It writes a baseline module to the operating system temporary directory and deletes that module afterward. It does not change the checkout. The current working tree must match the measured revision for an exact comparison.

```js
import { registerHooks } from 'node:module';
import { execFileSync } from 'node:child_process';
import { writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

const root = process.cwd();
const url = path => pathToFileURL(resolve(root, path)).href;
registerHooks({ resolve(s, c, next) {
  return s === 'three' ? { url: url('tools/build/node_modules/three/build/three.module.js'), shortCircuit: true } : next(s, c);
} });
const path = join(tmpdir(), `palermo-baseline-${process.pid}.mjs`);
let src = execFileSync('git', ['show', '435f309:src/vehicles/two-wheel-builder.js'], { encoding: 'utf8' });
src = src.replace("'./wheel-motion.js'", JSON.stringify(url('src/vehicles/wheel-motion.js')))
  .replace("'../../assets/vehicles/two-wheelers.json'", JSON.stringify(url('assets/vehicles/two-wheelers.json')));
writeFileSync(path, src);
try {
  const baseline = await import(pathToFileURL(path).href);
  const current = await import(url('src/vehicles/two-wheel-builder.js'));
  const shape = rig => {
    const geometries = new Set(), materials = new Set();
    let meshes = 0, triangles = 0, vertices = 0;
    rig.root.traverse(node => {
      if (!node.isMesh) return;
      meshes++; geometries.add(node.geometry);
      (Array.isArray(node.material) ? node.material : [node.material]).forEach(m => materials.add(m));
      const count = node.isInstancedMesh ? node.count : 1;
      vertices += node.geometry.attributes.position.count * count;
      triangles += (node.geometry.index ? node.geometry.index.count : node.geometry.attributes.position.count) / 3 * count;
    });
    return { meshes, geometries: geometries.size, materials: materials.size, triangles, vertices };
  };
  const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
  for (const { id } of current.listTwoWheelModels()) {
    for (let i = 0; i < 20; i++) { baseline.buildTwoWheeler(id).dispose(); current.buildTwoWheeler(id).dispose(); }
    const timings = [[], []], stats = [];
    for (let i = 0; i < 120; i++) for (const j of i % 2 ? [1, 0] : [0, 1]) {
      const start = performance.now();
      const rig = (j ? current : baseline).buildTwoWheeler(id);
      timings[j].push(performance.now() - start);
      if (!i) stats[j] = shape(rig);
      rig.dispose();
    }
    console.log(id, stats.map((s, j) => ({ ...s, medianMs: median(timings[j]) })));
  }
} finally { unlinkSync(path); }
```

// node tools/bench/instance-bindings.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexInstanceBindings } from '../build/instance-bindings.mjs';

const three = readFileSync(new URL('../build/node_modules/three/build/three.module.js', import.meta.url), 'utf8');
const indexed = indexInstanceBindings(three);
assert.ok(indexed !== three, 'Three binding layout changed');
function exercise(source) {
  const code = source.slice(source.indexOf('function WebGLBindingStates('), source.indexOf('function WebGLBufferRenderer('));
  const factory = new Function(code.replace('setup: setup,', 'getBindingState, setup,') + 'return WebGLBindingStates;')();
  const deleted = [], log = [];
  let created = 0;
  const states = factory({ getParameter: () => 8, createVertexArray: () => ++created, deleteVertexArray: id => deleted.push(id) }, {});
  const a = { id: 4, isInstancedMesh: true }, b = { ...a, id: 5 }, regular = { id: 6 };
  const bind = (mesh, id, program = 1, wireframe = false) => states.getBindingState(mesh, { id }, { id: program }, { wireframe });
  function check() { log.push([created, deleted.slice().sort((x, y) => x - y)]); }
  for (const mesh of [a, b, regular]) for (const id of [3, 1, 2]) {
    bind(mesh, id); bind(mesh, id, 1, true); bind(mesh, id, 2);
  }
  states.releaseStatesOfGeometry({ id: 2 });
  states.releaseStatesOfProgram({ id: 2 });
  check();
  bind(b, 2);
  states.releaseStatesOfObject(a);
  states.releaseStatesOfObject(a);
  check();
  bind(a, 1); bind(b, 1);
  states.releaseStatesOfObject(regular);
  states.releaseStatesOfObject(b);
  check();
  states.dispose();
  check();
  assert.equal(new Set(deleted).size, created);
  assert.equal(deleted.length, created);
  return log;
}
assert.deepEqual(exercise(indexed), exercise(three));
console.log('Instance, shared geometry, program, wireframe, rebind and shutdown disposal match Three.');

// In a source checkout, tools/build/enginebench.mjs eval --spots qc --file tools/bench/vao-life.js
const THREE = await import('three');
const r = game.renderer, gl = r.getContext();
const camera = new THREE.OrthographicCamera(-3, 3, 1, -1, 0.1, 10);
camera.position.z = 2;
const scene = new THREE.Scene(), material = new THREE.MeshBasicMaterial({ color: 0x448aff });
const shared = new THREE.PlaneGeometry(), separate = shared.clone();
const a = new THREE.Mesh(shared, material), b = new THREE.Mesh(shared, material), c = new THREE.Mesh(separate, material);
a.position.x = -2; c.position.x = 2;
scene.add(a, b, c);
const target = new THREE.WebGLRenderTarget(96, 32), previous = r.getRenderTarget();
function snapshot() {
  r.setRenderTarget(target);
  r.render(scene, camera);
  const pixels = new Uint8Array(96 * 32 * 4);
  r.readRenderTargetPixels(target, 0, 0, 96, 32, pixels);
  return pixels;
}
try {
  const before = snapshot();
  const first = a._leanDraw.life, other = c._leanDraw.life;
  if (!first.epoch || b._leanDraw.life !== first || first === other) throw Error('unexpected VAO sharing');
  shared.dispose();
  if (first.epoch || !other.epoch) throw Error('wrong records invalidated');
  const after = snapshot();
  if (!a._leanDraw.life.epoch || a._leanDraw.life !== b._leanDraw.life || c._leanDraw.life !== other) throw Error('bad replacement');
  if (!before.some((x, i) => i % 4 === 2 && x) || before.some((x, i) => after[i] !== x) || gl.getError()) throw Error('bad draw after disposal');
  return 'Shared VAO retired, independent VAO preserved, pixels identical';
} finally {
  r.setRenderTarget(previous);
  shared.dispose(); separate.dispose(); material.dispose(); target.dispose();
}

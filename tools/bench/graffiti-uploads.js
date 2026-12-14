// enginebench.mjs eval --spots qc --q 'p2p=off&cloud=off' --file tools/bench/graffiti-uploads.js
// Use a disposable page. Read the real buffers after multiple pickups,
// including a particle ring wrap, a dissolve and a return to rest.
const { suca, scene, camera, renderer } = game;
const gl = renderer.getContext(), original = gl.bufferSubData;
const flecks = scene.getObjectByName('suca-flecks');
const attrs = new Map();
for (const mesh of [suca.mesh, flecks]) {
  for (const [name, a] of Object.entries(mesh.geometry.attributes)) {
    attrs.set(a.array, { name: mesh.name + '/' + name, bytes: 0 });
  }
}
gl.bufferSubData = function (target, offset, data, start, count) {
  const entry = attrs.get(data);
  if (entry) {
    entry.buffer = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    entry.bytes += (count || data.length) * data.BYTES_PER_ELEMENT;
  }
  return original.apply(this, arguments);
};
const slot = gl.getParameter(gl.COPY_READ_BUFFER_BINDING);
const before = suca.count;
try {
  const idle = { x: 1e5, z: 1e5 };
  for (let i = 0; i < 10; i++) {
    const t = suca.tags.find(t => !suca.has(t.id));
    if (!t) throw Error('Too few live tags for the test');
    suca.update(0.016, { x: t.x + t.nx, z: t.z + t.nz });
    if (!suca.has(t.id)) throw Error('Missed pickup');
    if (i % 2 === 0) renderer.render(scene, camera);
  }
  for (const dt of [0.1, 0.2, 1.5]) {
    suca.update(dt, idle);
    renderer.render(scene, camera);
    for (const [data, entry] of attrs) {
      if (!entry.buffer) continue;
      const sent = new data.constructor(data.length);
      gl.bindBuffer(gl.COPY_READ_BUFFER, entry.buffer);
      gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, sent);
      if (sent.some((x, j) => x !== data[j])) throw Error('Stale buffer ' + entry.name);
    }
  }
  for (const [data, entry] of attrs) {
    const constant = /\/(color|normal)$/.test(entry.name);
    if (constant ? entry.bytes : !entry.bytes) throw Error('Unexpected transfers for ' + entry.name);
    if (entry.name === 'suca/position' && entry.bytes >= data.byteLength) throw Error('Full tag buffer sent');
  }
  return { collected: suca.count - before, bytes: Object.fromEntries([...attrs.values()].map(e => [e.name, e.bytes])) };
} finally {
  gl.bufferSubData = original;
  gl.bindBuffer(gl.COPY_READ_BUFFER, slot);
}

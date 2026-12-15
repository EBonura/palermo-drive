// Tyre smoke, wheelspin bursts and event puffs share a 56-slot ring.
// Keep the live points in ascending ring slot order so overlap blends exactly
// as before. Position, age and size travel together in one dynamic upload.
import * as THREE from 'three';

const N = 56, STRIDE = 5;
export function createTyreSmoke(scene, camera, vp) {
  const rows = new Float32Array(N * STRIDE), vel = new Float32Array(N * 3);
  const stream = new THREE.InterleavedBuffer(rows, STRIDE).setUsage(THREE.DynamicDrawUsage);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(stream, 3, 0));
  g.setAttribute('aLife', new THREE.InterleavedBufferAttribute(stream, 1, 3));
  g.setAttribute('aSize', new THREE.InterleavedBufferAttribute(stream, 1, 4));
  g.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 500 } }, transparent: true, depthWrite: false,
    vertexShader: 'attribute float aLife; attribute float aSize; uniform float uScale; varying float vLife;\nvoid main(){ vLife=aLife; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=aSize*(1.0+aLife*2.2)*uScale/max(0.5,-mv.z); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'varying float vLife;\nvoid main(){ float r=length(gl_PointCoord-0.5)*2.0; float a=(1.0-smoothstep(0.35,1.0,r))*(1.0-vLife)*0.42*step(vLife,0.999); if(a<0.01) discard; gl_FragColor=vec4(vec3(0.82,0.8,0.78),a); }',
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.visible = false;
  scene.add(pts);

  let next = 0;
  const prefix = { start: 0, count: 0 };
  function publish(n) {
    g.drawRange.count = n;
    pts.visible = n > 0;
    if (!n) return;
    prefix.count = n * STRIDE;
    if (!stream.updateRanges.length) stream.updateRanges.push(prefix);
    stream.needsUpdate = true;
  }
  function scale() {
    const cv = document.getElementById('view'), pr = cv && vp.h ? cv.height / vp.h : 1;
    mat.uniforms.uScale.value = vp.h * pr / (2 * Math.tan(camera.fov * Math.PI / 360));
  }

  function puff(x, y, z, vx, vz, sz) {
    // All puffs live for the same duration. The live slots therefore form
    // one circular run ending just before next. Insert at its wrap point,
    // append on a straight run, or replace the oldest if the ring is full.
    const n = g.drawRange.count, i = Math.min(next, n), a = i * STRIDE, v = i * 3;
    next = (next + 1) % N;
    if (i < n && n < N) {
      rows.copyWithin(a + STRIDE, a, n * STRIDE);
      vel.copyWithin(v + 3, v, n * 3);
    }
    rows[a] = x; rows[a + 1] = y; rows[a + 2] = z;
    rows[a + 3] = 0; rows[a + 4] = sz;
    vel[v] = vx; vel[v + 1] = 0.7 + Math.random() * 0.5; vel[v + 2] = vz;
    // Events can still emit after the vehicle's update for this frame.
    if (!n) scale();
    publish(Math.min(n + 1, N));
  }

  function update(dt) {
    const n = g.drawRange.count;
    if (!n) return;
    let live = 0;
    for (let i = 0; i < n; i++) {
      const a = i * STRIDE, v = i * 3;
      rows[a + 3] += dt / 0.9;
      if (rows[a + 3] >= 1) continue;
      const b = live * STRIDE, w = live * 3;
      rows[b] = rows[a] + vel[v] * dt;
      rows[b + 1] = rows[a + 1] + vel[v + 1] * dt;
      rows[b + 2] = rows[a + 2] + vel[v + 2] * dt;
      rows[b + 3] = rows[a + 3]; rows[b + 4] = rows[a + 4];
      vel[w] = vel[v] * 0.97; vel[w + 1] = vel[v + 1]; vel[w + 2] = vel[v + 2] * 0.97;
      live++;
    }
    publish(live);
    if (live) scale();
  }
  return { puff, update };
}

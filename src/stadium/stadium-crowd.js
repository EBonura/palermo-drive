// The crowd of the Stadio Renzo Barbera: rosanero fans on the seats of both tiers, one InstancedMesh of upright quads (a few thousand fans, two triangles each, one draw call) that
// src/landmarks/lmc-a.js adds to the stadium model. The pictures are the LPC fans of the cast (assets/peds/lpc/tifosi.png, tools/lpc/tifosi.mjs), seen from the front: every fan faces the pitch, so
// the pitch sees faces whichever stand it looks at. All the animation is in the vertex shader (no per-frame JS work): the fans hop and, when a wave runs round the bowl every so often,
// throw up their arms with the scarf (pose 1); while the lapa is on the pitch (crowdState.hype, set by src/stadium/stadium.js) they all jump and cheer. Lit like the rest of the scene (Lambert).
import * as THREE from 'three';
import { TIFOSI } from '../../assets/peds/lpc/tifosi.js';
import { sliceOver } from '../core/slice.js';
import { assetUrl } from '../core/asset-url.js';

export const crowdState = { hype: 0, seats: [] };   // seats: a few positions in the stands for the chant balloons (src/stadium/stadium.js)
// Keep the far tiers in one cheap draw. The closest rows join the
// existing instanced street crowd through a map of occupied seat cells.
const RADIUS=8;
const SHIRTS=['tifoso','tifosa','tifoso','tifoso_nonno','tifoso','tifosa','tifoso_kid','nightgirl','tifoso','tifosa','tifoso_nonno','tifoso','metal_long','tifoso','tifosa'];
const bucket=(x,z)=>x*65536+z;
const CROWD_URL = assetUrl('peds/lpc/' + (typeof __PD_TIFOSI__ === 'undefined' ? 'tifosi.png' : __PD_TIFOSI__));
const SCALE = 0.85, ROW = 1.0, SPACE = 1.05, FILL = 0.6, FILL_CURVA = 0.92;   // the fan is the crowd's person at this scale; rows 1 m up the slope, a fan every 1.05 m along them; the share of seats taken (the Curva Nord is packed)
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const lerp3 = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];

// ST[i][k]: the seat surface rows (x, y, z) of the bowl at sample k; tiers: [first row, second row, from, to]: the slopes the fans stand on; I, O: the inner and outer rings per sample;
// skip(x, y, z): true where there must be nobody (the vehicle gate); dense(x, z): true in the Curva Nord (src/stadium/curva-nord.js), where nearly every seat is taken
export function* buildCrowdSteps({ ST, I, O, tiers, skip, dense }) {
  // Keep rows flat while counting occupied seats. The final matrix array is
  // sized once, without a pair of intermediate JS arrays for every fan.
  const N = I.length, R = mulberry(20260502), P = [], stride = 9;
  for (const [ia, ib, f0, f1] of tiers) for (let k = 0; k < N; k++) {
    if (sliceOver()) yield;
    const k1 = (k + 1) % N, fx = I[k][0] - O[k][0], fz = I[k][1] - O[k][1], fl = Math.hypot(fx, fz) || 1, yaw = Math.atan2(fx / fl, fz / fl);   // facing the pitch
    const slope = Math.hypot(ST[ib][k][0] - ST[ia][k][0], ST[ib][k][1] - ST[ia][k][1], ST[ib][k][2] - ST[ia][k][2]) * (f1 - f0), nr = Math.max(2, Math.floor(slope / ROW));
    for (let r = 0; r < nr; r++) {
      const f = f0 + (f1 - f0) * (r + 0.5) / nr, a = lerp3(ST[ia][k], ST[ib][k], f), b = lerp3(ST[ia][k1], ST[ib][k1], f), len = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(len / SPACE));
      for (let j = 0; j < n; j++) {
        const t = (j + 0.3 + R() * 0.4) / n;
        let x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t;
        const y = a[1] + (b[1] - a[1]) * t;
        if (R() > (dense && dense(x, z) ? FILL_CURVA : FILL)) continue;
        x += (R() - 0.5) * 0.3; z += (R() - 0.5) * 0.3;
        if (skip && skip(x, y, z)) continue;
        P.push(x, y, z, yaw, 0.9 + R() * 0.2, Math.floor(R() * TIFOSI.fans), R(), (k + t) / N, R());
      }
    }
  }
  const n = P.length / stride, [cw, ch] = TIFOSI.cell, W = cw * TIFOSI.px * SCALE, H = ch * TIFOSI.px * SCALE, foot = TIFOSI.ground * TIFOSI.px * SCALE;
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), fan = new Uint8Array(n * 4);
  geo.setAttribute('aFan', new THREE.InstancedBufferAttribute(fan, 4));
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  const img = new Image();   // transparent until the picture is in; then a texture of its own size replaces the 1 pixel one
  img.onload = () => { const t2 = new THREE.Texture(img); t2.colorSpace = THREE.SRGBColorSpace; t2.magFilter = THREE.NearestFilter; t2.minFilter = THREE.LinearMipmapLinearFilter; t2.needsUpdate = true; mat.map = t2; tex.dispose(); };
  const trim = TIFOSI.trim.map(([x, y, w, h]) => new THREE.Vector4(x / cw, y / ch, w / cw, h / ch));
  const U = { uNear2: { value: 0 }, uTrim: { value: trim }, uTime: { value: 0 }, uHype: { value: 0 }, uGrid: { value: new THREE.Vector2(TIFOSI.cols, TIFOSI.rows) } };
  // Filter the distant terraces instead of flashing between black, pink and
  // transparent at every pixel. Keep LPC edges sharp near the front rows.
  const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.43, side: THREE.DoubleSide });
  mat.color.setScalar(1.04);
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aFan; uniform float uNear2; uniform float uTime; uniform float uHype; uniform vec2 uGrid; uniform vec4 uTrim[' + trim.length + '];\nfloat gWave, gJump; vec2 fanUV;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vec3 timing = aFan.yzw * (1.0 / 255.0);
        float wv = fract(uTime / 16.0 - timing.y);
        gWave = step(wv, 0.06);                                                    // the wave: a stretch of the bowl that stands up and cheers while it passes
        gJump = sin(uTime * (5.0 + timing.z * 2.5) + timing.x * 6.2831);              // each fan jumps in its own time
        float armsUp = max(gWave, uHype > 0.5 ? step(0.0, sin(uTime * (2.2 + timing.z) + timing.x * 6.2831)) : 0.0);
        float cellIdx = aFan.x * 2.0 + armsUp;
        vec2 cr = vec2(mod(cellIdx, uGrid.x), floor(cellIdx / uGrid.x));
        vec4 rect = uTrim[int(cellIdx)];
        fanUV = rect.xy + uv * rect.zw;
        vMapUv = vec2((cr.x + fanUV.x) / uGrid.x, 1.0 - (cr.y + 1.0 - fanUV.y) / uGrid.y);`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n        transformed.xy = vec2(fanUV.x - 0.5, fanUV.y);\n        transformed.x += 0.018 * fanUV.y * armsUp * gJump;\n        transformed.y += gWave * 0.05 + uHype * max(gJump, 0.0) * 0.1;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      vec3 delta = instanceMatrix[3].xyz-cameraPosition;
      if (dot(delta,delta)<uNear2) gl_Position=vec4(2.,2.,2.,1.);`);
  };
  mat.customProgramCacheKey = () => 'stadium-crowd';
  const mesh = new THREE.InstancedMesh(geo, mat, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), v = new THREE.Vector3();
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Uint8Array(n * 3), 3, true);
  // The shader can raise a fan by 0.15 local units during a jump.
  // Include that movement in the bounds used by both visibility paths.
  geo.computeBoundingBox();
  geo.boundingBox.max.y += 0.15;
  geo.boundingBox.min.x -= 0.018; geo.boundingBox.max.x += 0.018;   // sway with raised scarf
  geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
  const cells=new Map();
  const bounds = new THREE.Box3(), point = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    if ((i & 255) === 0 && sliceOver()) yield;
    const o = i * stride, x = P[o], y = P[o + 1], z = P[o + 2], sz = P[o + 4];
    q.setFromAxisAngle(e, P[o + 3]); s.set(W * sz, H * sz, 1); v.set(x, y - foot * sz, z);
    bounds.expandByPoint(point.set(x - s.x * .518, v.y, z - s.x * .518));
    bounds.expandByPoint(point.set(x + s.x * .518, v.y + s.y * 1.15, z + s.x * .518));
    mesh.setMatrixAt(i, M.compose(v, q, s));
    const key=bucket(Math.floor(Math.fround(x)/RADIUS),Math.floor(Math.fround(z)/RADIUS));
    if (!cells.has(key)) cells.set(key,[]);
    cells.get(key).push(i);
    // ID is exact. Timing and the per-seat light tint take one byte each.
    const k = (0.82 + R() * 0.22) / 1.04;
    fan[i * 4] = P[o + 5];
    for (let j = 1; j < 4; j++) fan[i * 4 + j] = Math.round(P[o + 5 + j] * 255);
    mesh.instanceColor.setXYZ(i, k, k, k);
  }
  // Positions in the instance matrix are rounded to float32 metres.
  mesh.boundingBox = bounds.expandByScalar(.002);
  mesh.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
  mesh.instanceMatrix.needsUpdate = true; mesh.frustumCulled = true; mesh.name = 'stadium-crowd'; mesh.castShadow = false; mesh.receiveShadow = false;
  mesh.onBeforeRender = () => { U.uTime.value = performance.now() / 1000; U.uHype.value = crowdState.hype; };
  // Let the streaming system release the geometry when the stand is evicted.
  const near=(crowd,eye,visible)=>{
    U.uNear2.value=0;
    if (!mesh.visible || !mesh.parent || mesh.boundingBox.distanceToPoint(eye)>RADIUS) return 0;
    let obj=mesh.parent;
    while (obj.visible && obj.parent) obj=obj.parent;
    if (!obj.isScene || !obj.visible) return 0;
    const bx=Math.floor(eye.x/RADIUS), bz=Math.floor(eye.z/RADIUS);
    const time=performance.now()*.001, m=mesh.instanceMatrix.array;
    let drawn=0;
    for (let dx=-1;dx<=1;dx++) for (let dz=-1;dz<=1;dz++) {
      const seats=cells.get(bucket(bx+dx,bz+dz));
      if (!seats) continue;
      for (const i of seats) {
        const j=i*16, x=m[j+12], y=m[j+13], z=m[j+14];
        if ((x-eye.x)**2+(y-eye.y)**2+(z-eye.z)**2>=RADIUS**2 || !visible(x,y,z)) continue;
        const size=m[j+5]/H, phase=fan[i*4+1]/255, speed=fan[i*4+3]/255;
        const wave=(time/16-fan[i*4+2]/255+1)%1<.06;
        const jump=Math.max(0,Math.sin(time*(5+speed*2.5)+phase*6.2831));
        const lift=m[j+5]*((wave ? .05 : 0)+crowdState.hype*jump*.1);
        crowd.add(x,y+foot*size+lift,z,Math.atan2(m[j+8],m[j+10]),SCALE*size,
          SHIRTS[fan[i*4]],wave||crowdState.hype>.5?'dance':'idle',phase+time*.67,1,0,i,.72);
        drawn++;
      }
    }
    U.uNear2.value=RADIUS**2;
    return drawn;
  };
  crowdState.near=near;
  geo.addEventListener('dispose',()=>{ if (crowdState.near===near) crowdState.near=null; });
  img.src = CROWD_URL;
  crowdState.seats = [];
  const gap = stride * Math.max(1, Math.floor(n / 240));
  for (let o = 0; o < P.length; o += gap) crowdState.seats.push([P[o], P[o + 1] + 1.2, P[o + 2]]);
  mesh.userData.tris = n * 2;
  return mesh;
}

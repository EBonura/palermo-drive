// Ground guide: big solid chevrons on the road ahead that show the way to the next objective, along the route the minimap draws (mapRoute: a mission's, pink; followRoute:
// a player we follow, blue). With the turn sign (src/guide/turn-sign.js) they replaced the arrow over the lapa. One instanced quad per mark, laid flat on the ground every
// SPACING metres from a little ahead of the lapa, faded in and out at both ends. The chase camera is low, so a mark has to be about as wide as the street's lane and a
// half to be seen on either side of the lapa.
//   createGroundGuide({ scene, car, groundY, routes: [[route, colour], ...] }) -> { update(dt), mesh }
import * as THREE from 'three';

const N = 14, SPACING = 6, START = 8, STRETCH = 1.5, SIZE = 4.2;
const F_SPACING = 2.6, F_START = 1.6, F_SIZE = 1.3;   // on foot: smaller marks, closer together, from the walker's feet (the owner, 6 Dec 2026: the arrows must lead everywhere on foot, not just on the road)   // marks, metres between them, metres ahead of the car where the first one stands, length against width, metres across

const VERT = `
attribute float aK;      // the mark's phase in the wave, growing along the way
attribute float aFade;   // fade at the ends of the run and with distance
varying vec2 vUv; varying float vK; varying float vFade;
void main() {
  vUv = uv * 2.0 - 1.0; vK = aK; vFade = aFade;
  vec4 mv = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
  mv.xyz *= 1.0 - 0.4 / max(length(mv.xyz), 1.0);   // 40 cm towards the camera: on top of the street's own layers and their depth offsets, on a slope too
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform float uT; uniform vec3 uCol;
varying vec2 vUv; varying float vK; varying float vFade;
void main() {
  // vUv.y points the way (forward), vUv.x across it: a thick V opening backwards, in a dark edge so it reads on pale stone as on asphalt
  float f = vUv.y + abs(vUv.x) * 0.8 - 0.1, w = fwidth(f);
  float side = abs(vUv.x);
  float body = (1.0 - smoothstep(0.30 - w, 0.30 + w, abs(f))) * (1.0 - smoothstep(0.80, 0.84, side));
  float edge = (1.0 - smoothstep(0.44 - w, 0.44 + w, abs(f))) * (1.0 - smoothstep(0.92, 0.96, side));
  float al = max(body * 0.9, edge * 0.7) * vFade;
  if (al < 0.01) discard;
  float wave = 0.5 + 0.5 * sin(6.2832 * (uT * 0.8 - vK));   // a light running forward along the marks
  gl_FragColor = vec4(mix(vec3(0.006, 0.001, 0.003), mix(uCol, vec3(1.0), 0.35 * wave * wave), body), al);
  #include <colorspace_fragment>
}`;

export function createGroundGuide({ scene, car, groundY, heightAt = groundY, routes }) {   // heightAt: the drivable surface (kerbs and pavements included)
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);   // flat; uv.y along +z after the rotation is "forward" once the instance faces the way
  const aK = new THREE.InstancedBufferAttribute(new Float32Array(N), 1), aFade = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  geo.setAttribute('aK', aK); geo.setAttribute('aFade', aFade);
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
    uniforms: { uT: { value: 0 }, uCol: { value: new THREE.Color('#ffffff') } },
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const mesh = new THREE.InstancedMesh(geo, mat, N); mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 3; mesh.name = 'groundGuide';
  scene.add(mesh);
  const FWD = new THREE.Vector3(0, 0, -1), dir = new THREE.Vector3();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), scl = new THREE.Vector3();
  let t = 0;
  // The marks stand still on the road: at every SPACING metres of the route counted from its start (not from the car), so driving on only
  // brings new ones in ahead and lets the passed ones fade; the wave of light runs over them in the direction to go.
  const P = { x: 0, z: 0, dx: 0, dz: 1, ok: false };
  function carS(route) {   // how far along the route the car is (route.i0, .px/.pz: its place on it, src/guide/route-guide.js)
    let s = 0; const i0 = Math.min(route.i0 || 0, route.length - 1);
    for (let i = 1; i < i0; i++) s += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
    if (i0 > 0) s += Math.hypot(route.px - route[i0 - 1][0], route.pz - route[i0 - 1][1]);
    return s;
  }
  function at(route, s) {   // the point s metres from the route's start, and the direction there
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
      if (L > 1e-6 && s <= L) { P.x = a[0] + dx * s / L; P.z = a[1] + dz * s / L; P.dx = dx / L; P.dz = dz / L; P.ok = true; return P; }
      s -= L;
    }
    P.ok = false; return P;
  }
  const footPath = [], here = [0, 0], join = [0, 0];
  const sm = (a, b, x) => { const t2 = Math.min(1, Math.max(0, (x - a) / (b - a))); return t2 * t2 * (3 - 2 * t2); };
  function update(dt) {
    t += dt; mat.uniforms.uT.value = t;
    const pick = routes.find(([r]) => r.length > 1);
    if (!pick) { mesh.count = 0; return; }
    const [road, col] = pick; mat.uniforms.uCol.value.set(col);
    // on foot the walker is often off the route (a pavement, a piazza, a lane): the marks start at their feet and go straight to the route, then along it
    const foot = !!car.onFoot; let route = road;
    if (foot) {
      const i0 = Math.min(road.i0 || 0, road.length - 1);
      here[0] = car.x; here[1] = car.z; join[0] = road.px ?? road[i0][0]; join[1] = road.pz ?? road[i0][1];
      footPath.length = 0; footPath.push(here); if (Math.hypot(join[0] - car.x, join[1] - car.z) > 0.5) footPath.push(join);
      for (let i = i0; i < road.length; i++) footPath.push(road[i]);
      route = footPath;
    }
    const SP = foot ? F_SPACING : SPACING, ST = foot ? F_START : START, SZ = foot ? F_SIZE : SIZE;
    const s0 = foot ? 0 : carS(route), first = Math.ceil((s0 + ST * 0.5) / SP), reach = ST + N * SP;
    let n = 0;
    for (let k = first; k < first + N + 1 && n < N; k++) {
      const s = k * SP, ahead = s - s0, p = at(route, s); if (!p.ok) break;
      const fade = sm(ST * 0.5, ST + SP, ahead) * (1 - sm(reach - SP * 3, reach, ahead));   // in ahead of the lapa, out at the far end
      if (fade <= 0.01) continue;
      const y = heightAt(p.x, p.z) + 0.05, size = SZ;
      const slope = (heightAt(p.x + p.dx * 1.5, p.z + p.dz * 1.5) - heightAt(p.x - p.dx * 1.5, p.z - p.dz * 1.5)) / 3;   // tilted with the street, along the way
      q.setFromUnitVectors(FWD, dir.set(p.dx, slope, p.dz).normalize());   // the quad's forward (uv.y, which the flat plane has along -z) along the way
      pos.set(p.x, y, p.z); scl.set(size, 1, size * STRETCH); m4.compose(pos, q, scl); mesh.setMatrixAt(n, m4);
      aK.array[n] = (k % 1000) * 0.17;   // the mark's own phase in the wave: it belongs to the mark, so the wave does not jump as the car moves
      aFade.array[n] = fade;
      n++;
    }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true; aK.needsUpdate = true; aFade.needsUpdate = true;
  }
  return { update, mesh };
}

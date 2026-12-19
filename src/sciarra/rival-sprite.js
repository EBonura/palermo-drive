import * as THREE from 'three';
import { driverFacing, putDriverWalk } from '../garage/driver-sheet.js';
import { unpackLook } from './look-wire.js';
import { drawFighter } from './fight-pose.js';
import { createCharacter3D } from '../player/character3d.js';
import wardrobe from '../player/character/wardrobe.json' with {type:'json'};

// The street puppet still supplies movement, facing, blows and KO physics.
// Its visible replacement wears the opposing player's actual network look.
function rival3D(scene,look,sunAt) {
  const model=createCharacter3D(unpackLook(look,wardrobe));
  const {root}=model;
  root.name='sfida_rival';
  root.visible=false;
  scene.add(root);
  const guard={pose:'guard',phase:0};
  function update(c,step,dt=0) {
    root.visible=!!c;
    if (!c) return;
    root.scale.setScalar(c.fight?.size || 1);
    root.position.set(c.x,c.y+(c.lift || 0),c.z);
    const shade=sunAt?.(c.x,c.z);
    model.material.color.setScalar(shade ? .62+.38*shade.sun : 1);
    drawFighter(model,dt,c.th,c.roll || 0,c.fight || guard);
  }
  return { update, ready:()=>true, dispose:()=>model.dispose() };
}

const FRAME = 64, CELLS = 15, SIZE = 1.65, PIVOT = 0.3;   // PIVOT: metres above the feet that a roll turns about (a KO lies at that height)
export function createRivalSprite({ scene, camera, look, onReady, sunAt = null }) {
  if (new URLSearchParams(location.search).get('driver')!=='2d') {
    const rival=rival3D(scene,look,sunAt);
    onReady?.();
    return rival;
  }
  const canvas = Object.assign(document.createElement('canvas'), { width: FRAME * CELLS, height: FRAME });
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE).translate(0, SIZE / 2 - PIVOT, 0), uv = geo.attributes.uv;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.position.y = PIVOT; mesh.name = 'sfida_rival';
  const root = new THREE.Group(); root.add(mesh); root.visible = false; scene.add(root);
  // its shadow: the same quad and cell laid on the ground away from the sun, as the crowd's and the player's are (src/streetlife/pedestrians.js SIL); the street person it stands in for is drawn at size 0 and casts none
  const sil = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: 0x0d0a0f, transparent: true, opacity: 0.36, alphaTest: 0.08, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
  sil.matrixAutoUpdate = false; sil.frustumCulled = false; sil.visible = false; sil.renderOrder = 1; sil.name = 'sfida_rival_shadow'; scene.add(sil);
  const silOn = !!sunAt && new URLSearchParams(location.search).get('pedshadow') !== 'blob';
  let gone = false, ready = false, cell = -1, flip = null;
  (async () => {
    const composer = await import('../garage/driver-compose.js'), manifest = await composer.loadManifest();
    const spec = composer.cleanSpec(unpackLook(look, manifest) || composer.defaultSpec());
    const out = await composer.compose(spec, { includeWalk: true }); if (gone) return;
    const g = canvas.getContext('2d');
    putDriverWalk(g, out.idle, out.walk);
    tex.needsUpdate = true; ready = true; onReady?.();
  })().catch(e => console.warn('[sciarra] rival sprite', e));
  // c: the scripted person it stands in for; step: -1 standing, 0 to 3 a walking step
  function update(c, step) {
    if (!ready || !c) { root.visible = sil.visible = false; return; }
    root.visible = true; root.position.set(c.x, c.y + (c.lift || 0), c.z);
    const a = Math.atan2(camera.position.x - c.x, camera.position.z - c.z);
    root.rotation.y = a; mesh.rotation.z = c.roll || 0;   // the picture faces the camera; which side of the person it shows follows the way they face
    const facing = driverFacing(a, c.th), dir = Math.abs(facing), fl = facing < 0;
    const S = silOn && !c.roll ? sunAt(c.x, c.z) : null; sil.visible = !!S && S.sun > 0;
    if (sil.visible) {
      let ax = S.hz, az = -S.hx; if ((camera.position.z - c.z) * ax - (camera.position.x - c.x) * az < 0) { ax = -ax; az = -az; }   // across the sun's way, the same hand as the picture on screen
      const lx = -S.hx * S.len, lz = -S.hz * S.len; sil.matrix.set(ax, lx, 0, c.x + lx * PIVOT, 0, 0, 1, c.y + 0.03, az, lz, 0, c.z + lz * PIVOT, 0, 0, 0, 1); sil.matrixWorldNeedsUpdate = true;
    }
    const k = step >= 0 ? 3 + (step & 3) * 3 + dir : dir;
    if (k !== cell || fl !== flip) { const u0 = k / CELLS, u1 = (k + 1) / CELLS, l = fl ? u1 : u0, r = fl ? u0 : u1; uv.setXY(0, l, 1); uv.setXY(1, r, 1); uv.setXY(2, l, 0); uv.setXY(3, r, 0); uv.needsUpdate = true; cell = k; flip = fl; }
  }
  return { update, ready: () => ready, dispose() { gone = true; scene.remove(root); scene.remove(sil); sil.material.dispose(); geo.dispose(); mat.dispose(); tex.dispose(); } };
}

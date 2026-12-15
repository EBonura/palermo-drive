// The two friends of the officina, as billboard sprites in the pixel art of the street crowd (assets/peds/lpc/garage.png, made by tools/lpc/garage.mjs: they have an atlas of
// their own, loaded only when the Garage is built, so the crowd's atlas is untouched). The mechanic works at the vice on the bench, the other one leans in the light of the
// door with an espresso. Each sprite always faces the camera, but shows the cell that matches how the person stands to it (front, side, back) as the view turns round the vehicle.
// createFriends({ tint(x, z, out), day }) returns { group, update(sec), dispose() }; tint is the room's baked light at a spot, so the sprites sit in the room's lighting.
import * as THREE from 'three';
import { canvasTex, soft } from './garage-kit.js';
import { assetUrl } from '../core/asset-url.js';

const BASE = assetUrl('peds/lpc/');
// x, z: where they stand; face: the way they look (radians from +z towards +x); beat(sec): which of the two poses is shown
const PEOPLE = [
  { id: 'mechanic', x: -3.1, z: -1.5, face: -Math.PI / 2, beat: t => (t % 1.7) < 0.85 ? 0 : 1 },
  { id: 'loiterer', x: 1.25, z: -3.5, face: -0.35, beat: t => { const c = t % 6.5; return c > 3.6 && c < 5.0 ? 1 : 0; } },
];
const _c = new THREE.Vector3(), _l = { r: 1, g: 1, b: 1 };

export function createFriends({ tint, day = true } = {}) {
  const group = new THREE.Group(), sprites = []; let alive = true, tex = null, shadows = null;
  const shadow = canvasTex(64, 64, g => soft(g, 32, 32, 30, 'rgba(0,0,0,0.75)', 'rgba(0,0,0,0)'));
  (async () => {
    try {
      const info = await (await fetch(BASE + 'garage.json')).json();
      if (!alive) return;
      tex = await new THREE.TextureLoader().loadAsync(BASE + (typeof __PD_GARAGE_SHEET__ === 'undefined' ? 'garage.png' : __PD_GARAGE_SHEET__));
      if (!alive) { tex.dispose(); return; }
      tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
      const [CW, CH] = info.cell, [W, H] = info.atlas, w = CW * info.px, h = CH * info.px;
      const shadowMat = new THREE.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(.85, .5).rotateX(-Math.PI / 2), shadowMat, PEOPLE.length);
      shadows.count = 0; shadows.renderOrder = 1;
      group.add(shadows);
      for (const p of PEOPLE) {
        const cells = info.who[p.id]; if (!cells) continue;
        const geo = new THREE.PlaneGeometry(w, h).translate(0, h / 2 - info.ground * info.px, 0);
        // Independent transforms on one texture source. onBeforeRender is
        // too late to upload vertex UVs for the current frame, but the map
        // transform is read immediately when this material is drawn.
        const map = sprites.length ? tex.clone() : tex;
        const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, fog: false }); if (tint) { tint(p.x, p.z, _l); mat.color.setRGB(Math.min(_l.r, 1.15), Math.min(_l.g, 1.15), Math.min(_l.b, 1.15)); }
        const mesh = new THREE.Mesh(geo, mat); mesh.position.set(p.x, 0, p.z); mesh.frustumCulled = false; mesh.renderOrder = 2;
        shadows.setMatrixAt(shadows.count++, new THREE.Matrix4().makeTranslation(p.x, .012, p.z));
        const fx = Math.sin(p.face), fz = Math.cos(p.face);
        let pose = 0, last = -1;
        mesh.onBeforeRender = (r, sc, cam) => {
          cam.getWorldPosition(_c);
          const dx = _c.x - p.x, dz = _c.z - p.z;
          mesh.rotation.y = Math.atan2(dx, dz); mesh.updateMatrixWorld();
          const side = fx*dz - fz*dx, dot = fx*dx + fz*dz;
          const dir = Math.abs(dot) > Math.abs(side) ? (dot > 0 ? 0 : 2) : 1;
          const flip = dir === 1 && side > 0;
          const n = cells[dir * 2 + pose], key = n*2 + Number(flip);
          if (key === last) return;
          last = key;
          const col = n % info.cols, row = Math.floor(n / info.cols);
          map.repeat.set((flip ? -CW : CW) / W, CH / H);
          map.offset.set((col + Number(flip)) * CW / W, 1 - (row + 1) * CH / H);
        };
        group.add(mesh); sprites.push({ p, mesh, set: v => { pose = v; } });
      }
    } catch (e) { console.warn('garage friends failed to load', e); }
  })();
  return {
    group,
    update(sec) { for (const s of sprites) s.set(s.p.beat(sec)); },
    dispose() {
      alive = false;
      for (const s of sprites) {
        s.mesh.geometry.dispose();
        if (s.mesh.material.map !== tex) s.mesh.material.map.dispose();
        s.mesh.material.dispose();
      }
      if (shadows) { shadows.dispose(); shadows.geometry.dispose(); shadows.material.dispose(); }
      shadow.dispose(); if (tex) tex.dispose();
    },
  };
}

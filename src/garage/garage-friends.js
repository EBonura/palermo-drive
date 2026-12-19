import * as THREE from 'three';
import { createCharacter3D } from '../player/character3d.js';
import { canvasTex, soft } from './garage-kit.js';
import { assetUrl } from '../core/asset-url.js';

const BASE = assetUrl('peds/lpc/');
// x, z: where they stand; face: the way they look (radians from +z towards +x); beat(sec): which of the two poses is shown
const PEOPLE = [
  { id: 'mechanic', x: -3.1, z: -1.5, face: -Math.PI / 2, beat: t => (t % 1.7) < 0.85 ? 0 : 1 },
  { id: 'loiterer', x: 1.25, z: -3.5, face: -0.35, beat: t => { const c = t % 6.5; return c > 3.6 && c < 5.0 ? 1 : 0; } },
];
const _c = new THREE.Vector3(), _l = { r: 1, g: 1, b: 1 };

// The mechanic leans over the vice and turns his wrist. His friend takes
// a sip every few seconds. Their props follow the actual palm joints.
export function createFriends({ tint, day=true }={}) {
  if (new URLSearchParams(location.search).get('driver')==='2d') return flatFriends(tint);
  const group=new THREE.Group();
  const worker=createCharacter3D({top:'longpolo',topCol:'navy',botCol:'navy',
    hat:'cap',hatCol:'red',beard:'stubble',shoes:'boots'});
  const guest=createCharacter3D({top:'sleeveless',topCol:'white',botCol:'blue',
    hat:'coppola',hatCol:'brown',old:true,hairCol:'gray',beard:'moustache',tattoo:true});
  const shadow=canvasTex(64,64,g=>soft(g,32,32,30,'rgba(0,0,0,.75)','rgba(0,0,0,0)'));
  const disc=new THREE.PlaneGeometry(.84,.57).rotateX(-Math.PI/2);
  const shade=new THREE.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false,fog:false});
  function stand(model,x,z,angle) {
    model.root.position.set(x,0,z);
    model.root.rotation.y=angle;
    if (tint) {
      tint(x,z,_l);
      model.material.color.setRGB(Math.min(1.15,_l.r),Math.min(1.15,_l.g),Math.min(1.15,_l.b));
    } else model.material.color.setScalar(day?1:.63);
    const spot=new THREE.Mesh(disc,shade);
    spot.position.set(x,.015,z);
    group.add(model.root,spot);
    return model.beginPose().children[0].skeleton.bones;
  }
  const mechanic=stand(worker,-3.4,-1.23,-Math.PI/2);
  const friend=stand(guest,1.25,-3.5,-.35);
  const mug=new THREE.Mesh(new THREE.CylinderGeometry(.052,.033,.087,9),
    new THREE.MeshBasicMaterial({color:'#fff7de'}));
  const coffee=new THREE.Mesh(new THREE.CircleGeometry(.043,9).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({color:'#4d2819'}));
  coffee.position.y=.044;
  mug.add(coffee);
  friend[4].add(mug);
  // Shoulder and elbow keyframes solved for two palm targets in chest
  // space. The coffee follows the hand but keeps its rim level until a sip.
  const palm=new THREE.Vector3(-.081,-.251,.065);
  const restA=new THREE.Quaternion(-.14466,.08375,-.13955,.97600).normalize();
  const restB=new THREE.Quaternion(-.44754,.20637,.23920,.83660).normalize();
  const sipA=new THREE.Quaternion(-.51418,.30798,-.23081,.76648).normalize();
  const sipB=new THREE.Quaternion(-.66575,.27748,.24188,.64906).normalize();
  const wrench=new THREE.Mesh(new THREE.BoxGeometry(.026,.024,.197),
    new THREE.MeshBasicMaterial({color:'#b6c6cc'}));
  wrench.position.set(-.054,-.27,.083);
  mechanic[4].add(wrench);
  function update(t) {
    const work=Math.sin(t*4);
    mechanic[1].rotation.x=.43+.044*work;
    mechanic[2].rotation.x=.14;
    mechanic[3].rotation.set(-.42+.14*work,0,.39);
    mechanic[4].rotation.x=-.83-.23*work;
    mechanic[8].rotation.set(-.43,0,-.58);
    mechanic[9].rotation.x=-.51;
    const k=Math.max(0,Math.min(1,(1.07-Math.abs(t%6.5-4.3))*2.45));
    const sip=k*k*(3-2*k);
    friend[1].rotation.set(.02*Math.sin(t*2),.06*Math.sin(t),-.06);
    friend[2].rotation.set(.13*sip,-.21+.19*Math.sin(t*.74),0);
    friend[3].quaternion.slerpQuaternions(restA,sipA,sip);
    friend[4].quaternion.slerpQuaternions(restB,sipB,sip);
    friend[8].rotation.set(.08,0,-.14);
    friend[9].rotation.x=-.28;
    mug.quaternion.multiplyQuaternions(friend[3].quaternion,friend[4].quaternion).invert();
    mug.position.set(.067,.005,0).applyQuaternion(mug.quaternion).add(palm);
    mug.rotateX(-.43*sip);
  }
  update(0);
  return {group,update,dispose(){
    worker.dispose(); guest.dispose();
    for(const part of [mug,coffee,wrench]) {part.geometry.dispose();part.material.dispose();}
    shadow.dispose(); disc.dispose(); shade.dispose();
  }};
}

// Explicit 2D comparison mode retains the original workshop sprite sheet.
function flatFriends(tint) {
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

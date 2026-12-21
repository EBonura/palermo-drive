import * as THREE from 'three';
import { finishCabin } from './cabin-trim.js';
import displays from '../../assets/vehicles/cockpit-displays.json' with { type: 'json' };
import cabins from '../../assets/vehicles/cockpit-cabins.json' with { type: 'json' };
import { drawRoundedRect } from '../render/texture-engine.js';

const overlay = options => new THREE.MeshBasicMaterial({
  depthTest: false, depthWrite: false, transparent: true, toneMapped: false, ...options,
});

const geometries = {
  box: THREE.BoxGeometry, plane: THREE.PlaneGeometry, cylinder: THREE.CylinderGeometry,
  torus: THREE.TorusGeometry, circle: THREE.CircleGeometry, ring: THREE.RingGeometry,
};

const geometryCache = new Map();
const materialCache = new Map();

function acquireShared(cache, key, create) {
  let entry = cache.get(key);
  if (!entry) {
    entry = { value: create(), refs: 0 };
    cache.set(key, entry);
  }
  entry.refs++;
  let released = false;
  return {
    value: entry.value,
    release() {
      if (released) return;
      released = true;
      if (--entry.refs === 0) {
        cache.delete(key);
        entry.value.dispose();
      }
    },
  };
}

// All composition coordinates are in cockpit (camera) space or local to a part's group.
function composeOverlay(parent, definition, maps = {}) {
  let root;
  const materialLeases = new Map();
  const geometryLeases = new Map();
  const uniqueGeometries = [];

  function materialFor(name) {
    const map = maps[name] ?? null;
    const props = definition.materials[name] ?? {};
    const toneMapped = definition.toneMapped ?? false;
    const key = JSON.stringify([toneMapped, props, map?.uuid ?? null]);
    if (!materialLeases.has(key)) {
      materialLeases.set(key, acquireShared(materialCache, key, () => overlay({ toneMapped, ...props, map })));
    }
    return materialLeases.get(key).value;
  }

  function geometryFor(name, size, unique) {
    const create = () => new geometries[name](...size);
    if (unique) {
      const geometry = create();
      uniqueGeometries.push(geometry);
      return geometry;
    }
    const key = `${name}:${size.join(',')}`;
    if (!geometryLeases.has(key)) geometryLeases.set(key, acquireShared(geometryCache, key, create));
    return geometryLeases.get(key).value;
  }

  function add(group, { name, parts, geometry = 'box', size, position, rotation, material, order = 1000, uniqueGeometry = false }) {
    let object;
    if (parts) {
      object = new THREE.Group();
      for (const part of parts) add(object, part);
    } else {
      object = new THREE.Mesh(geometryFor(geometry, size, uniqueGeometry), materialFor(material));
      object.renderOrder = order;
      if (geometry === 'plane') object.frustumCulled = false;
    }
    if (name) object.name = name;
    if (position) object.position.fromArray(position);
    if (rotation) object.rotation.set(...rotation);
    group.add(object);
    return object;
  }
  root = add(parent, definition);
  let disposed = false;
  root.userData.dispose = () => {
    if (disposed) return;
    disposed = true;
    root.removeFromParent();
    for (const lease of geometryLeases.values()) lease.release();
    for (const lease of materialLeases.values()) lease.release();
    for (const geometry of uniqueGeometries) geometry.dispose();
    geometryLeases.clear();
    materialLeases.clear();
    uniqueGeometries.length = 0;
  };
  return root;
}

function createScreen([width, height], config = {}) {
  // The loading pass warms the mapped material before it has content.
  // Keep version zero until the first paint so Three binds its empty texture
  // and we do not allocate full-size blank canvases or upload them.
  const texture = new THREE.Texture();
  let ctx;
  function context() {
    if (!ctx) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      texture.image = canvas;
      ctx = canvas.getContext('2d');
    }
    return ctx;
  }
  texture.colorSpace = THREE.SRGBColorSpace;
  const filters = { nearest: THREE.NearestFilter, linear: THREE.LinearFilter, mipmap: THREE.LinearMipmapLinearFilter };
  texture.minFilter = filters[config.minFilter] ?? THREE.LinearFilter;
  texture.magFilter = filters[config.magFilter] ?? THREE.LinearFilter;
  texture.generateMipmaps = config.generateMipmaps ?? false;
  return { context, texture, width, height };
}

function releaseScreen(texture) {
  const canvas = texture.image;
  texture.dispose();
  if (canvas) canvas.width = canvas.height = 0;
}

export function layoutCockpitDisplays(tablet, phone, variant, showDisplays, ratio = 1) {
  if (tablet) {
    tablet.root.visible = showDisplays;
    tablet.root.scale.y = ratio;
    tablet.root.position.fromArray(displays.tablet.positions[variant]);
    tablet.root.position.y -= .18*(1-ratio);
  }
  phone.root.scale.y = ratio;
  phone.root.position.fromArray(displays.phone.positions[variant][showDisplays ? 'displays' : 'plain']);
  phone.root.position.y -= .245*(1-ratio);
}

export function createRadioTablet(parent) {
  const { context, texture, width, height } = createScreen(displays.tablet.canvas, displays.tablet.texture);
  const root = composeOverlay(parent, displays.tablet, { screen: texture });
  const s = width / 512, baseW = width / s, baseH = height / s;
  const style = displays.tablet.screenStyle;
  let dirty = true, disposed = false;
  const onRadio = () => { dirty = true; };
  const onLanguage = () => { dirty = true; };
  addEventListener('pd-radio', onRadio);
  addEventListener('pd-lang', onLanguage);
  return {
    root,
    update(view) {
      if (disposed || !dirty) return;
      dirty = false;
      const ctx = context();
      const { mode, title, label, artist, sub, loading } = view || {};
      const english = document.documentElement.lang === 'en';
      ctx.save();
      ctx.scale(s, s);
      ctx.fillStyle = style.background;
      ctx.fillRect(0, 0, baseW, baseH);
      ctx.fillStyle = style.accent;
      ctx.fillRect(26, 75, 460, 3);
      ctx.font = 'bold 22px system-ui';
      ctx.fillText('PALERMO DRIVE  /  RADIO', 26, 53);
      ctx.fillStyle = style.primary;
      ctx.font = 'bold 38px system-ui';
      ctx.fillText(title || (english ? 'Car radio' : 'Autoradio'), 26, 142, 460);
      ctx.font = '25px system-ui';
      ctx.fillStyle = style.secondary;
      ctx.fillText(artist || sub || '', 26, 186, 460);
      ctx.fillStyle = style.accent;
      ctx.font = 'bold 22px system-ui';
      const status = mode === 'off' ? (english ? 'OFF' : 'SPENTA') : loading ? (english ? 'LOADING' : 'CARICAMENTO') : label;
      ctx.fillText(status || '', 26, 250, 460);
      ctx.restore();
      texture.needsUpdate = true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      removeEventListener('pd-radio', onRadio);
      removeEventListener('pd-lang', onLanguage);
      root.userData.dispose();
      releaseScreen(texture);
    },
  };
}

export function createNavigationPhone(parent) {
  const { context, texture, width, height } = createScreen(displays.phone.canvas, displays.phone.texture);
  const root = composeOverlay(parent, displays.phone, { screen: texture });
  const s = width / 224, baseW = width / s, baseH = height / s;
  const style = displays.phone.screenStyle;
  const refreshInterval = 1000 / displays.phone.refreshHz;
  let lastFrame = -Infinity, revision = -1, lastStreet, lastLang, disposed = false;
  return {
    root,
    update(map, street, now = performance.now()) {
      if (disposed || !map || now - lastFrame < refreshInterval) return;
      const lang = document.documentElement.lang;
      if (revision === map.revision && street === lastStreet && lang === lastLang) return;
      lastFrame = now; revision = map.revision; lastStreet = street; lastLang = lang;
      const en = lang === 'en';
      const ctx = context();
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.scale(s, s);
      drawRoundedRect(ctx, 0, 0, baseW, baseH, 24);
      ctx.clip();
      ctx.fillStyle = style.background; ctx.fillRect(0, 0, baseW, baseH);
      ctx.save();
      ctx.translate(9, 52);
      const guide = map.drawPortrait(ctx, baseW - 18, 296);
      ctx.restore();
      ctx.fillStyle = style.accent; ctx.font = 'bold 22px system-ui';
      ctx.fillText(en ? 'NAVIGATION' : 'NAVIGAZIONE', 16, 34, baseW - 32);
      const actions = en ? { left: 'Turn left', right: 'Turn right', straight: 'Keep straight', direct: 'Direct to target', arrival: 'Destination' }
        : { left: 'Svolta a sinistra', right: 'Svolta a destra', straight: 'Prosegui dritto', direct: 'In linea d’aria', arrival: 'Destinazione' };
      const glyphs = { left: '↰', right: '↱', straight: '↑', direct: '◎', arrival: '◆' };
      ctx.fillStyle = style.primary; ctx.font = 'bold 22px system-ui';
      const label = guide ? `${glyphs[guide.kind]}  ${actions[guide.kind]}` : en ? 'Free drive' : 'Guida libera';
      ctx.fillText(label, 15, 375, baseW - 30);
      ctx.fillStyle = style.secondary; ctx.font = '17px system-ui';
      const detail = guide?.distance > 0 ? `${Math.max(1, Math.round(guide.distance))} m` : street || 'Palermo';
      ctx.fillText(detail, 15, 398, baseW - 30);
      ctx.restore();
      texture.needsUpdate = true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.userData.dispose();
      releaseScreen(texture);
    },
  };
}

// Positive steer is left, counterclockwise around camera-local +Z.
export function createCarCabin(parent) {
  const root = composeOverlay(parent, cabins.car);
  const wheel = root.getObjectByName('cockpit-car-wheel');
  const {needle,fit}=finishCabin(root,wheel,false);
  let disposed = false;
  return {
    root,
    fit,
    update(car) {
      wheel.rotation.z = car.steer * 1.5;
      needle.rotation.z = -Math.PI * (.75 + 1.5 * Math.min(1, Math.abs(car.vf || 0) * 3.6 / 200));
    },
    dispose() { if (!disposed) { disposed = true; root.userData.dispose(); } },
  };
}

export function createBusCabin(parent) {
  const { context, texture, width, height } = createScreen(cabins.bus.canvas, cabins.bus.texture);
  const root = composeOverlay(parent, cabins.bus, { screen: texture });
  const wheel = root.getObjectByName('cockpit-bus-wheel');
  const {fit}=finishCabin(root,wheel,true);
  const { background, primary, accent, speedFont, unitFont, driveFont } = cabins.bus.screenStyle;
  const refreshInterval = 1000 / cabins.bus.refreshHz;
  let lastFrame = -Infinity, lastSpeed, lastDrive, lastUnit, disposed = false;
  return {
    root,
    fit,
    update(car, units, now = performance.now()) {
      if (disposed) return;
      wheel.rotation.z = car.steer * 2.2;
      const mph = units === 'mph';
      const speed = Math.round(Math.abs(car.vf) * (mph ? 2.237 : 3.6));
      const drive = car.vf < -0.3 ? 'R' : 'D';
      if (speed === lastSpeed && drive === lastDrive && units === lastUnit) return;
      if (now - lastFrame < refreshInterval) return;
      lastFrame = now;
      lastSpeed = speed; lastDrive = drive; lastUnit = units;
      const ctx = context();
      ctx.fillStyle = background; ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = primary; ctx.font = speedFont; ctx.textAlign = 'right';
      ctx.fillText(String(speed), 163, 81);
      ctx.textAlign = 'left'; ctx.font = unitFont;
      ctx.fillText(mph ? 'mph' : 'km/h', 176, 81);
      ctx.fillStyle = accent; ctx.fillRect(260, 25, 2, 64);
      ctx.font = driveFont; ctx.fillText(drive, 285, 76);
      texture.needsUpdate = true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.userData.dispose();
      releaseScreen(texture);
    },
  };
}

export function createCockpitMirrors(parent) {
  const { name, target: [width, height], materials, frame, car, bus } = displays.mirrors;
  const target = new THREE.WebGLRenderTarget(width, height, {
    generateMipmaps: false,
    depthBuffer: true,
    stencilBuffer: false,
  });
  // Treat this as a second display, like an XR eye. In Three r187 this
  // selects the main view's tone mapping and sRGB programs instead of
  // linking a second set of world shaders for a linear offscreen pass.
  // The framebuffer stores display-encoded bytes in RGBA8.
  target.isXRRenderTarget = true;
  target.texture.colorSpace = THREE.SRGBColorSpace;
  target.texture.internalFormat = 'RGBA8';
  const rear = new THREE.PerspectiveCamera(42, width / height, 0.45, 85);
  rear.userData.cockpitMirror = true;
  // Both variants use the same rear view. Keep one frame batch and one
  // sampled batch each. Only resize their small arrays on aspect changes.
  const backing=overlay(materials.backing), feed=overlay({map:target.texture});
  // Decode the display bytes once before the overlay's output transform.
  feed.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\ndiffuseColor = sRGBTransferEOTF(diffuseColor);');
  };
  const root=new THREE.Group();
  root.name=name;
  parent.add(root);
  const geometries=[];
  function mirrorSet(variant) {
    const group=new THREE.Group();
    group.name=variant.name || 'cockpit-car-mirrors';
    root.add(group);
    const pieces=variant.frames;
    function layer(spec,mat,back){
      const n=pieces.length+(back && variant===car ? 1 : 0);
      const geo=new THREE.BufferGeometry();
      const pos=new THREE.BufferAttribute(new Float32Array(n*12),3);
      const uv=new THREE.BufferAttribute(new Float32Array(n*8),2);
      const index=[];
      for(let i=0;i<n;i++){
        const k=4*i;
        index.push(k,k+1,k+2,k,k+2,k+3);
      }
      geo.setAttribute('position',pos);
      if(!back)geo.setAttribute('uv',uv);
      geo.setIndex(index);
      geometries.push(geo);
      const mesh=new THREE.Mesh(geo,mat);
      mesh.renderOrder=spec.order;
      mesh.frustumCulled=false;
      group.add(mesh);
      function quad(i,x,y,z,w,h){
        pos.setXYZ(4*i,x-w/2,y-h/2,z);
        pos.setXYZ(4*i+1,x+w/2,y-h/2,z);
        pos.setXYZ(4*i+2,x+w/2,y+h/2,z);
        pos.setXYZ(4*i+3,x-w/2,y+h/2,z);
      }
      return ratio=>{
        pieces.forEach(({position:[x,y,z],size:[w,h],u:[u0,u1]},i)=>{
          const span=Math.min(1,rear.aspect*(u1-u0)*h/w);
          if(back){
            quad(i,x,y,z+spec.position[2],w+frame.padding[0],(h+frame.padding[1])*ratio);
          }else{
            quad(i,x,y,z,w,h*ratio);
            // Keep the tall bus mirrors inside the target without stretching
            // the bottom edge into a band of repeated pixels.
            const lo=Math.max(0,Math.min(1-span,frame.uvCenterY-span/2)),hi=lo+span;
            uv.setXY(i*4,u1,lo);uv.setXY(i*4+1,u0,lo);
            uv.setXY(i*4+2,u0,hi);uv.setXY(i*4+3,u1,hi);
          }
        });
        if(back && variant===car){
          const {position:[x,y,z]}=pieces[0];
          quad(pieces.length,x,(.82+y)/2,z-.01,.022,.82-y);
        }
        pos.needsUpdate=true;
        geo.computeBoundingSphere();
      };
    }
    const border=layer(frame.backing,backing,true), glass=layer(frame.view,feed,false);
    return {group,fit(ratio){border(ratio);glass(ratio);}};
  }
  const carMirrors=mirrorSet(car),busMirrors=mirrorSet(bus);
  carMirrors.fit(1);
  busMirrors.fit(1);
  busMirrors.group.visible=false;
  let layoutScale=1;
  root.userData.dispose=()=>{
    root.removeFromParent();
    for(const geo of geometries)geo.dispose();
    backing.dispose();feed.dispose();
  };
  let lastFrame = -Infinity;
  let rearOffset = 1.4;
  let disposed = false;
  const refreshInterval = 1000 / displays.mirrors.refreshHz;
  const needsFrame = now => !disposed && now - lastFrame >= refreshInterval;
  return {
    root,
    needsFrame,
    setBusLength(length,ratio=1) {
      if(layoutScale!==ratio){
        carMirrors.fit(ratio);busMirrors.fit(ratio);
        layoutScale=ratio;
      }
      const offset = length ? length / 2 + 0.2 : 1.4;
      if (offset !== rearOffset) lastFrame = -Infinity;
      rearOffset = offset;
      carMirrors.group.visible = !length;
      busMirrors.group.visible = !!length;
    },
    render(renderer, scene, camera, car, cockpit, now, drawPedestrians) {
      if (!needsFrame(now)) return;
      lastFrame = now;
      const x = Math.sin(car.th), z = Math.cos(car.th);
      rear.position.set(car.x - x * rearOffset, camera.position.y + 0.15, car.z - z * rearOffset);
      rear.lookAt(rear.position.x - x * 20, rear.position.y - 0.9, rear.position.z - z * 20);
      // Hide the cockpit from its own feed. Reuse the main view's shadow map.
      const previous = renderer.getRenderTarget();
      const shadowAuto = renderer.shadowMap.autoUpdate, shadowDirty = renderer.shadowMap.needsUpdate;
      const visible = cockpit.visible;
      cockpit.visible = false;
      renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
      try {
        renderer.setRenderTarget(target);
        drawPedestrians?.(rear);
        renderer.render(scene, rear);
      } finally {
        renderer.setRenderTarget(previous);
        renderer.shadowMap.autoUpdate = shadowAuto;
        renderer.shadowMap.needsUpdate = shadowDirty;
        cockpit.visible = visible;
        drawPedestrians?.(camera);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.userData.dispose();
      target.dispose();
    },
  };
}

// A small dial fixed to the moving steering head. Paint the face once,
// rotate just the needle. One shared assembly follows the active bike.
export function createRiderDial() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const g=canvas.getContext('2d');
  g.translate(64,64);
  for (const [r,c] of [[64,'#171b20'],[59,'#aeb4ac'],[55,'#f3e2c0']]) {
    g.beginPath(); g.arc(0,0,r,0,2*Math.PI); g.fillStyle=c; g.fill();
  }
  g.textAlign='center';
  g.font='bold 12px sans-serif';
  for(let i=0;i<=24;i++) {
    const angle=(.75+1.5*i/24)*Math.PI;
    g.fillStyle=i>20?'#ac361c':'#242731';
    g.save(); g.rotate(angle); g.fillRect(i%4?46:41,-1,i%4?6:11,3); g.restore();
    if(!(i%4)) g.fillText(String(i*5),31*Math.cos(angle),31*Math.sin(angle)+4);
  }
  g.fillText('km/h',0,35);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const root=new THREE.Mesh(new THREE.PlaneGeometry(.125,.125),new THREE.MeshBasicMaterial({map,alphaTest:.5}));
  const hand=new THREE.Mesh(new THREE.PlaneGeometry(.052,.004).translate(.018,0,.002),new THREE.MeshBasicMaterial({color:0xb43616}));
  root.add(hand);
  root.rotation.x=.94;
  root.rotation.y=Math.PI;
  return {root, update(speed){hand.rotation.z=-Math.PI*(.75+1.5*Math.min(1,Math.abs(speed)*3.6/120));}};
}

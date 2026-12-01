import * as THREE from 'three';
import displays from '../assets/vehicles/cockpit-displays.json' with { type: 'json' };
import cabins from '../assets/vehicles/cockpit-cabins.json' with { type: 'json' };

const overlay = options => new THREE.MeshBasicMaterial({
  depthTest: false, depthWrite: false, transparent: true, toneMapped: false, ...options,
});

const geometries = {
  box: THREE.BoxGeometry, plane: THREE.PlaneGeometry, cylinder: THREE.CylinderGeometry,
  torus: THREE.TorusGeometry, circle: THREE.CircleGeometry, ring: THREE.RingGeometry,
};

// All composition coordinates are in cockpit (camera) space or local to a part's group.
function composeOverlay(parent, definition, maps = {}) {
  const materials = new Map();
  function add(group, { name, parts, geometry = 'box', size, position, rotation, material, order = 1000 }) {
    let object;
    if (parts) {
      object = new THREE.Group();
      for (const part of parts) add(object, part);
    } else {
      if (!materials.has(material)) {
        materials.set(material, overlay({
          toneMapped: definition.toneMapped ?? false, ...definition.materials[material], map: maps[material] ?? null,
        }));
      }
      object = new THREE.Mesh(new geometries[geometry](...size), materials.get(material));
      object.renderOrder = order;
      if (geometry === 'plane') object.frustumCulled = false;
    }
    if (name) object.name = name;
    if (position) object.position.fromArray(position);
    if (rotation) object.rotation.set(...rotation);
    group.add(object);
    return object;
  }
  return add(parent, definition);
}

function createScreen([width, height]) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return { ctx, texture, width, height };
}

export function layoutCockpitDisplays(tablet, phone, variant, showDisplays) {
  if (tablet) {
    tablet.root.visible = showDisplays;
    tablet.root.position.fromArray(displays.tablet.positions[variant]);
  }
  phone.root.position.fromArray(displays.phone.positions[variant][showDisplays ? 'displays' : 'plain']);
}

export function createRadioTablet(parent) {
  const { ctx, texture, width, height } = createScreen(displays.tablet.canvas);
  const root = composeOverlay(parent, displays.tablet, { screen: texture });
  const s = width / 512, baseW = width / s, baseH = height / s;
  let dirty = true;
  addEventListener('pd-radio', () => { dirty = true; });
  addEventListener('pd-lang', () => { dirty = true; });
  return {
    root,
    update(view) {
      if (!dirty) return;
      dirty = false;
      const { mode, title, label, artist, sub, loading } = view || {};
      const english = document.documentElement.lang === 'en';
      ctx.save();
      ctx.scale(s, s);
      ctx.fillStyle = '#141d2a';
      ctx.fillRect(0, 0, baseW, baseH);
      ctx.fillStyle = '#f5a9c9';
      ctx.fillRect(26, 75, 460, 3);
      ctx.font = 'bold 22px system-ui';
      ctx.fillText('PALERMO DRIVE  /  RADIO', 26, 53);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 38px system-ui';
      ctx.fillText(title || (english ? 'Car radio' : 'Autoradio'), 26, 142, 460);
      ctx.font = '25px system-ui';
      ctx.fillStyle = '#c9d6e5';
      ctx.fillText(artist || sub || '', 26, 186, 460);
      ctx.fillStyle = '#f5a9c9';
      ctx.font = 'bold 22px system-ui';
      const status = mode === 'off' ? (english ? 'OFF' : 'SPENTA') : loading ? (english ? 'LOADING' : 'CARICAMENTO') : label;
      ctx.fillText(status || '', 26, 250, 460);
      ctx.restore();
      texture.needsUpdate = true;
    },
  };
}

export function createNavigationPhone(parent) {
  const { ctx, texture, width, height } = createScreen(displays.phone.canvas);
  const root = composeOverlay(parent, displays.phone, { screen: texture });
  const s = width / 224, baseW = width / s, baseH = height / s;
  let lastFrame = -Infinity, revision = -1, lastStreet, lastLang;
  return {
    root,
    update(map, street, now) {
      if (!map || now - lastFrame < 1000 / 12) return;
      const lang = document.documentElement.lang;
      if (revision === map.revision && street === lastStreet && lang === lastLang) return;
      lastFrame = now; revision = map.revision; lastStreet = street; lastLang = lang;
      const en = lang === 'en';
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.scale(s, s);
      const r = 24;
      ctx.beginPath(); ctx.moveTo(r, 0);
      ctx.arcTo(baseW, 0, baseW, baseH, r);
      ctx.arcTo(baseW, baseH, 0, baseH, r);
      ctx.arcTo(0, baseH, 0, 0, r);
      ctx.arcTo(0, 0, baseW, 0, r);
      ctx.closePath(); ctx.clip();
      ctx.fillStyle = '#131922'; ctx.fillRect(0, 0, baseW, baseH);
      ctx.save();
      ctx.translate(9, 52);
      const guide = map.drawPortrait(ctx, baseW - 18, 296);
      ctx.restore();
      ctx.fillStyle = '#f5a9c9'; ctx.font = 'bold 22px system-ui';
      ctx.fillText(en ? 'NAVIGATION' : 'NAVIGAZIONE', 16, 34, baseW - 32);
      const actions = en ? { left: 'Turn left', right: 'Turn right', straight: 'Keep straight', arrival: 'Destination' }
        : { left: 'Svolta a sinistra', right: 'Svolta a destra', straight: 'Prosegui dritto', arrival: 'Destinazione' };
      const glyphs = { left: '↰', right: '↱', straight: '↑', arrival: '◆' };
      ctx.fillStyle = '#fff'; ctx.font = 'bold 22px system-ui';
      const label = guide ? `${glyphs[guide.kind]}  ${actions[guide.kind]}` : en ? 'Free drive' : 'Guida libera';
      ctx.fillText(label, 15, 375, baseW - 30);
      ctx.fillStyle = '#c9d6e5'; ctx.font = '17px system-ui';
      const detail = guide?.distance > 0 ? `${Math.max(1, Math.round(guide.distance))} m` : street || 'Palermo';
      ctx.fillText(detail, 15, 398, baseW - 30);
      ctx.restore();
      texture.needsUpdate = true;
    },
  };
}

export function createCarCabin(parent) {
  const root = composeOverlay(parent, cabins.car);
  const wheel = root.getObjectByName('cockpit-car-wheel');
  return {
    root,
    update(car) { wheel.rotation.z = -car.steer * 1.5; },
  };
}

export function createBusCabin(parent) {
  const { ctx, texture, width, height } = createScreen(cabins.bus.canvas);
  const root = composeOverlay(parent, cabins.bus, { screen: texture });
  const wheel = root.getObjectByName('cockpit-bus-wheel');
  let lastSpeed, lastDrive, lastUnit;
  return {
    root,
    update(car, units) {
      wheel.rotation.z = -car.steer * 2.2;
      const mph = units === 'mph';
      const speed = Math.round(Math.abs(car.vf) * (mph ? 2.237 : 3.6));
      const drive = car.vf < -0.3 ? 'R' : 'D';
      if (speed === lastSpeed && drive === lastDrive && units === lastUnit) return;
      lastSpeed = speed; lastDrive = drive; lastUnit = units;
      ctx.fillStyle = '#141c21'; ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#d7eadf'; ctx.font = 'bold 68px monospace'; ctx.textAlign = 'right';
      ctx.fillText(String(speed), 163, 81);
      ctx.textAlign = 'left'; ctx.font = 'bold 22px system-ui';
      ctx.fillText(mph ? 'mph' : 'km/h', 176, 81);
      ctx.fillStyle = '#73a998'; ctx.fillRect(260, 25, 2, 64);
      ctx.font = 'bold 47px monospace'; ctx.fillText(drive, 285, 76);
      texture.needsUpdate = true;
    },
  };
}

export function createCockpitMirrors(parent) {
  const { name, target: [width, height], materials, frame, car, bus } = displays.mirrors;
  const target = new THREE.WebGLRenderTarget(width, height, { generateMipmaps: false });
  const rear = new THREE.PerspectiveCamera(42, width / height, 0.45, 115);
  rear.userData.cockpitMirror = true;
  const variants = [car, bus];
  const parts = variants.map(({ name, frames }) => ({
    name,
    parts: frames.map(({ position, size }) => ({
      position, parts: [{ ...frame.backing, size: size.map((n, i) => n + frame.padding[i]) }, { ...frame.view, size }],
    })),
  }));
  const root = composeOverlay(parent, { name, materials, parts }, { feed: target.texture });
  const [carMirrors, busMirrors] = root.children;
  for (const [index, variant] of variants.entries()) {
    variant.frames.forEach(({ size: [w, h], u: [u0, u1] }, i) => {
      const uv = root.children[index].children[i].children[1].geometry.attributes.uv;
      const spanY = rear.aspect * (u1 - u0) * h / w;
      for (let j = 0; j < uv.count; j++) {
        uv.setXY(j, u1 - uv.getX(j) * (u1 - u0), frame.uvCenterY + (uv.getY(j) - 0.5) * spanY);
      }
    });
  }
  let lastFrame = -Infinity;
  let rearOffset = 1.4;
  const needsFrame = now => now - lastFrame >= 1000 / 15;
  return {
    root,
    needsFrame,
    setBusLength(length) {
      const offset = length ? length / 2 + 0.2 : 1.4;
      if (offset !== rearOffset) lastFrame = -Infinity;
      rearOffset = offset;
      carMirrors.visible = !length;
      busMirrors.visible = !!length;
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
  };
}

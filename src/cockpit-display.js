import * as THREE from 'three';

const overlay = options => new THREE.MeshBasicMaterial({
  depthTest: false, depthWrite: false, transparent: true, toneMapped: false, ...options,
});

function panel(parent, width, height, x, y, z, material, order) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.position.set(x, y, z);
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  parent.add(mesh);
  return mesh;
}

export function createRadioTablet(parent) {
  const root = new THREE.Group();
  root.name = 'cockpit-radio-tablet';
  parent.add(root);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  panel(root, 0.62, 0.36, 0, 0, -0.01, overlay({ color: 0x141820 }), 1010);
  panel(root, 0.57, 0.32, 0, 0, 0, overlay({ map: texture }), 1011);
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
      ctx.fillStyle = '#141d2a';
      ctx.fillRect(0, 0, 512, 288);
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
      texture.needsUpdate = true;
    },
  };
}

export function createNavigationPhone(parent) {
  const root = new THREE.Group();
  root.name = 'cockpit-navigation-phone';
  parent.add(root);
  const canvas = document.createElement('canvas');
  const width = canvas.width = 224, height = canvas.height = 416;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mount = overlay({ color: 0x242631 });
  panel(root, 0.272, 0.485, 0, 0, -0.005, overlay({ color: 0x11131a }), 1011);
  panel(root, 0.06, 0.012, 0, 0.228, 0.001, overlay({ color: 0x1e222d }), 1013);
  panel(root, 0.30, 0.075, 0, -0.115, -0.01, mount, 1010);
  panel(root, 0.055, 0.11, 0, -0.245, -0.015, mount, 1010);
  const screen = panel(root, 0.245, 0.455, 0, 0, 0, overlay({ map: texture }), 1012);
  screen.name = 'cockpit-navigation-screen';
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
      const r = 24;
      ctx.beginPath(); ctx.moveTo(r, 0);
      ctx.arcTo(width, 0, width, height, r);
      ctx.arcTo(width, height, 0, height, r);
      ctx.arcTo(0, height, 0, 0, r);
      ctx.arcTo(0, 0, width, 0, r);
      ctx.closePath(); ctx.clip();
      ctx.fillStyle = '#131922'; ctx.fillRect(0, 0, width, height);
      ctx.save();
      ctx.translate(9, 52);
      const guide = map.drawPortrait(ctx, width - 18, 296);
      ctx.restore();
      ctx.fillStyle = '#f5a9c9'; ctx.font = 'bold 22px system-ui';
      ctx.fillText(en ? 'NAVIGATION' : 'NAVIGAZIONE', 16, 34, width - 32);
      const actions = en ? { left: 'Turn left', right: 'Turn right', straight: 'Keep straight', arrival: 'Destination' }
        : { left: 'Svolta a sinistra', right: 'Svolta a destra', straight: 'Prosegui dritto', arrival: 'Destinazione' };
      const glyphs = { left: '↰', right: '↱', straight: '↑', arrival: '◆' };
      ctx.fillStyle = '#fff'; ctx.font = 'bold 22px system-ui';
      const label = guide ? `${glyphs[guide.kind]}  ${actions[guide.kind]}` : en ? 'Free drive' : 'Guida libera';
      ctx.fillText(label, 15, 375, width - 30);
      ctx.fillStyle = '#c9d6e5'; ctx.font = '17px system-ui';
      const detail = guide?.distance > 0 ? `${Math.max(1, Math.round(guide.distance))} m` : street || 'Palermo';
      ctx.fillText(detail, 15, 398, width - 30);
      ctx.restore();
      texture.needsUpdate = true;
    },
  };
}

export function createCockpitMirrors(parent) {
  const root = new THREE.Group();
  root.name = 'cockpit-mirrors';
  parent.add(root);
  const target = new THREE.WebGLRenderTarget(384, 128, { generateMipmaps: false });
  const rear = new THREE.PerspectiveCamera(42, 3, 0.45, 115);
  rear.userData.cockpitMirror = true;
  const backing = overlay({ color: 0x242631 });
  const glass = overlay({ map: target.texture });
  const mirrors = [[0, 0.44, 0.43, 0.28, 0.72], [-0.83, 0.06, 0.34, 0.62, 1], [0.83, 0.06, 0.34, 0, 0.38]];
  for (const [x, y, width, u0, u1] of mirrors) {
    const frame = new THREE.Group();
    frame.position.set(x, y, -1.42);
    root.add(frame);
    panel(frame, width + 0.04, 0.17, 0, 0, -0.01, backing, 1010);
    const height = 0.135;
    const view = panel(frame, width, height, 0, 0, 0, glass, 1011);
    const uv = view.geometry.attributes.uv;
    const spanY = rear.aspect * (u1 - u0) * height / width;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, u1 - uv.getX(i) * (u1 - u0), 0.47 + (uv.getY(i) - 0.5) * spanY);
    }
  }
  let lastFrame = -Infinity;
  const needsFrame = now => now - lastFrame >= 1000 / 15;
  return {
    root,
    needsFrame,
    render(renderer, scene, camera, car, cockpit, now, drawPedestrians) {
      if (!needsFrame(now)) return;
      lastFrame = now;
      const x = Math.sin(car.th), z = Math.cos(car.th);
      rear.position.set(car.x - x * 1.4, camera.position.y + 0.15, car.z - z * 1.4);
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

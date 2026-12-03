import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { assetDefinition } from './engine/assets/compiled-street.js';
import friendPlaces from '../assets/missions/friend-places.json' with { type: 'json' };

const constructors = { box: THREE.BoxGeometry, cylinder: THREE.CylinderGeometry,
  sphere: THREE.SphereGeometry, plane: THREE.PlaneGeometry };
const font = size => `700 ${size}px "Arial Narrow", Impact, sans-serif`;

function paintTexture(width, height, paint, anisotropy = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  paint(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

function signMaterial(texture, side = THREE.FrontSide) {
  return new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, side });
}

function grillSign([text, color, size]) {
  return signMaterial(paintTexture(512, 160, g => {
    g.fillStyle = '#eadfc2'; g.fillRect(0, 0, 512, 160);
    g.strokeStyle = color; g.lineWidth = 10; g.strokeRect(8, 8, 496, 144);
    g.fillStyle = color; g.font = font(size); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 256, 84);
    g.fillStyle = '#2f6b49'; g.fillRect(40, 132, 432, 6);
  }, 4));
}

function kioskSign([name, subtitle, stripe]) {
  return signMaterial(paintTexture(512, 80, g => {
    g.fillStyle = '#f1efe6'; g.fillRect(0, 0, 512, 80);
    g.fillStyle = stripe; g.fillRect(0, 0, 512, 7); g.fillRect(0, 73, 512, 7);
    g.font = font(54); g.textAlign = 'center'; g.textBaseline = 'middle';
    if (!subtitle && g.measureText(name).width > 440) {
      const words = name.split(' ');
      let split = 1, best = 1e9;
      for (let i = 1; i < words.length; i++) {
        const distance = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
        if (distance < best) { best = distance; split = i; }
      }
      g.font = font(33);
      g.fillText(words.slice(0, split).join(' '), 256, 27);
      g.fillText(words.slice(split).join(' '), 256, 56);
    } else g.fillText(name, subtitle ? 188 : 256, 42);
    if (subtitle) { g.fillStyle = '#c4452e'; g.font = font(28); g.fillText(subtitle, 404, 42); }
  }, 4));
}

function storefrontSign(name, subtitle, { paper, ink, accent }) {
  return signMaterial(paintTexture(512, 160, g => {
    g.fillStyle = paper; g.fillRect(0, 0, 512, 160);
    g.strokeStyle = ink; g.lineWidth = 10; g.strokeRect(8, 8, 496, 144);
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 104;
    g.font = font(size);
    while (g.measureText(name).width > 452 && size > 40) g.font = font(size -= 4);
    g.fillText(name, 256, subtitle ? 66 : 82);
    if (subtitle) { g.fillStyle = accent; g.font = font(34); g.fillText(subtitle, 256, 124); }
  }, 4), THREE.DoubleSide);
}

const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), euler = new THREE.Euler();
const position = new THREE.Vector3(), stretch = new THREE.Vector3();

export function createSolidBatch() {
  const batches = new Map();
  function add(material, geometry, x, y, z, o = {}) {
    euler.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ');
    quaternion.setFromEuler(euler);
    geometry.applyMatrix4(matrix.compose(position.set(x, y, z), quaternion, stretch.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1)));
    if (batches.has(material)) batches.get(material).push(geometry);
    else batches.set(material, [geometry]);
  }
  return {
    add,
    box: (mat, w, h, d, x, y, z, o) => add(mat, new THREE.BoxGeometry(w, h, d), x, y, z, o),
    cyl: (mat, top, bottom, h, x, y, z, o, segments = 10) => add(mat, new THREE.CylinderGeometry(top, bottom, h, segments), x, y, z, o),
    sph: (mat, radius, x, y, z, o, segments = 8) => add(mat, new THREE.SphereGeometry(radius, segments, Math.max(5, segments - 2)), x, y, z, o),
    build(parent) {
      for (const [material, parts] of batches) {
        const mesh = new THREE.Mesh(mergeGeometries(parts, false), material);
        mesh.castShadow = !material.transparent;
        mesh.receiveShadow = true;
        parent.add(mesh);
        for (const part of parts) part.dispose();
      }
      batches.clear();
    },
  };
}

export function createVenueFootprints(walls2d) {
  const segments = new Set(), keys = new Set();
  let disposed = false;
  return {
    add([x0, z0, x1, z1], toWorld = (x, z) => [x, z]) {
      if (disposed) return false;
      const corners = [toWorld(x0, z0), toWorld(x1, z0), toWorld(x1, z1), toWorld(x0, z1)];
      for (let i = 0; i < 4; i++) {
        const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4];
        const segment = [ax, az, bx, bz];
        segments.add(segment);
        walls2d.addSeg(segment, ax, az, bx, bz, keys);
      }
      return true;
    },
    dispose() {
      if (disposed) return false;
      disposed = true;
      walls2d.removeSegments?.(segments, keys);
      segments.clear(); keys.clear();
      return true;
    },
  };
}

export function vendorMaterial({ kind, doubleSided, ...props }) {
  const Material = kind === 'basic' ? THREE.MeshBasicMaterial : THREE.MeshStandardMaterial;
  return new Material({ ...props, ...(doubleSided ? { side: THREE.DoubleSide } : {}) });
}

export function createVendorStopUpdater({
  car, velocity, pin, hear, cry, eat, say, head, randomBetween, randomChoice,
}) {
  return (vendor, dt, currentVelocity = velocity) => {
    vendor.cd = Math.max(0, vendor.cd - dt);
    const distance = Math.hypot(vendor.sx - car.x, vendor.sz - car.z);
    vendor.ring.u.uAlpha.value = vendor.cd > 0 ? 0.25 : 1;
    if (vendor.marker) vendor.marker.color = vendor.cd > 0 ? '#8a6a44' : pin;
    if (vendor.cd <= 0 && distance < 4.5 && (typeof currentVelocity === 'function' ? currentVelocity() : currentVelocity) < 2.2) eat(vendor);
    vendor.shoutT -= dt;
    if (vendor.shoutT <= 0 && distance < hear) {
      vendor.shoutT = randomBetween(7, 13);
      say(randomChoice(cry), head(vendor), 0);
    }
    return distance;
  };
}

function canopyGeometry({ size, colors }) {
  const geometry = new THREE.ConeGeometry(...size).toNonIndexed(), p = geometry.attributes.position;
  const [a, b] = colors.map(color => new THREE.Color(color));
  const values = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const color = Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI * 2 / size[2])) % 2 ? a : b;
    for (let k = 0; k < 3; k++) color.toArray(values, (i + k) * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
  return geometry;
}

function skewers({ size, count, at, step, palette }, material) {
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(...size), material, count);
  const matrix = new THREE.Matrix4(), position = new THREE.Vector3(...at), scale = new THREE.Vector3(1, 1, 1);
  const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    position.z = at[2] + i * step;
    mesh.setMatrixAt(i, matrix.compose(position, rotation, scale));
    mesh.setColorAt(i, color.set(palette[i % palette.length]));
  }
  return mesh;
}

export function createFoodVendorBuilder(definition = assetDefinition('mission-food-vendors')) {
  const { grill, kiosk, storefront } = definition;
  const materials = Object.fromEntries(Object.entries(definition.materials).map(([id, profile]) => [id, vendorMaterial(profile)]));
  const signs = Object.fromEntries(Object.entries(grill.variants).map(([id, { sign }]) => [id, grillSign(sign)]));
  const glowTex = paintTexture(64, 64, g => {
    const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,200,110,1)');
    gradient.addColorStop(0.35, 'rgba(255,110,40,.55)');
    gradient.addColorStop(1, 'rgba(255,80,20,0)');
    g.fillStyle = gradient; g.fillRect(0, 0, 64, 64);
  });
  const canopy = canopyGeometry(grill.canopy);
  const granitaSign = kioskSign(kiosk.sign);
  const materialFor = (id, appearance) => appearance[id] ?? materials[id];

  function addParts(parent, parts, appearance, handles) {
    for (const part of parts) {
      const { kind, at, rotation, scale, shadow, handle } = part;
      let node;
      if (kind === 'filling') {
        addParts(parent, appearance.filling, appearance, handles);
        continue;
      }
      if (kind === 'group') {
        node = new THREE.Group();
        addParts(node, part.parts, appearance, handles);
      } else if (kind === 'food') {
        node = skewers(appearance.food, materials.skewer);
      } else if (kind === 'glow') {
        node = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.9, fog: false }));
      } else {
        const geometry = kind === 'canopy' ? canopy : new constructors[kind](...part.size);
        node = new THREE.Mesh(geometry, materialFor(part.material, appearance));
      }
      if (at) node.position.set(...at);
      if (rotation) node.rotation.set(...rotation);
      if (scale) node.scale.set(...scale);
      if (shadow) node.castShadow = true;
      parent.add(node);
      if (handle) handles[handle] = node;
    }
    return handles;
  }

  return {
    glowTex, coalMaterial: materials.coal, grillFootprint: grill.footprint, kioskFootprint: kiosk.footprint,
    storefront,
    buildGrill(parent, id = 'stigghiola') {
      return addParts(parent, grill.parts, { food: grill.variants[id].food, sign: signs[id] }, {});
    },
    buildKiosk(parent, { hot, accent, sign } = {}) {
      const options = { filling: hot ? kiosk.cornetti : kiosk.granita, sign: sign ? kioskSign(sign) : granitaSign };
      if (accent) options.accent = new THREE.MeshStandardMaterial({ color: accent, roughness: materials.accent.roughness });
      return addParts(parent, kiosk.parts, options, {});
    },
    addShutter(parent) {
      return addParts(parent, [kiosk.shutter], {}, {}).shutter;
    },
    buildStorefront(parent, name, subtitle, paints) {
      const sign = storefrontSign(name, subtitle, storefront.signPaint);
      paints ??= Object.fromEntries(Object.entries(storefront.materials).map(([id, profile]) => [id, vendorMaterial(profile)]));
      const batch = createSolidBatch();
      for (const { material, kind, size, at, rotation: [rx, ry, rz] = [], scale: [sx, sy, sz] = [] } of storefront.parts) {
        batch.add(paints[material], new constructors[kind](...size), ...at, { rx, ry, rz, sx, sy, sz });
      }
      batch.build(parent);
      addParts(parent, storefront.signboards, { sign }, {});
    },
    dispose(root, extraMaterials = []) {
      const geometries = new Set([canopy]);
      const usedMaterials = new Set([...Object.values(materials), ...Object.values(signs), granitaSign, ...extraMaterials]);
      root.traverse(node => {
        if (node.geometry && !node.isSprite) geometries.add(node.geometry);
        if (node.material) usedMaterials.add(node.material);
        if (node.isInstancedMesh) node.dispose();
      });
      const textures = new Set([glowTex]);
      for (const geometry of geometries) geometry.dispose();
      for (const material of usedMaterials) {
        if (material.map) textures.add(material.map);
        material.dispose();
      }
      for (const texture of textures) texture.dispose();
    },
  };
}

export function previewFoodVendors(definition) {
  const builder = createFoodVendorBuilder(definition), root = new THREE.Group(), walls = [];
  const signs = [...new Map(friendPlaces.GANCI_SITES.map(({ sign, sub }) => [JSON.stringify([sign, sub]), [sign, sub]])).values()];
  const variants = ['stigghiola', 'pollanche', 'granita', 'cornetti', ...signs.map((_, i) => i ? 'ganci-' + (i + 1) : 'ganci')];
  for (const [i, name] of variants.entries()) {
    const model = new THREE.Group();
    model.name = name;
    model.position.x = 5 * i;
    const grilled = i < 2, sign = signs[i - 4];
    if (sign) builder.buildStorefront(model, ...sign);
    else if (grilled) builder.buildGrill(model, name);
    else builder.buildKiosk(model, i === 3 ? { hot: true, accent: '#8c1f22', sign: [friendPlaces.CORNETTI[0].sign, '', '#8c1f22'] } : {});
    if (i === 3) builder.addShutter(model).visible = false;
    root.add(model);
    const [x0, z0, x1, z1] = sign ? builder.storefront.footprint : grilled ? builder.grillFootprint : builder.kioskFootprint;
    const x = model.position.x;
    walls.push([x + x0, z0, x + x1, z0], [x + x1, z0, x + x1, z1],
      [x + x1, z1, x + x0, z1], [x + x0, z1, x + x0, z0]);
  }
  root.updateMatrixWorld(true);
  return { root, walls, dispose: () => builder.dispose(root) };
}

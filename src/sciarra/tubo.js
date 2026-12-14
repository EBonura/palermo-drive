import * as THREE from 'three';

// Local +Z runs down the bore. Stretch the barrel only, keeping the bell round.
export function makeTubo() {
  const prop = new THREE.Group();
  prop.name = 'sf-tubbiciantu';
  const shell = new THREE.MeshBasicMaterial({ vertexColors: true });
  const inside = new THREE.MeshBasicMaterial({ color: 0x742100, side: THREE.BackSide });
  const lip = new THREE.MeshBasicMaterial({ color: 0xffb04e, side: THREE.DoubleSide });
  function wall(parent, z, length, radius, color) {
    const geo = new THREE.CylinderGeometry(radius, radius, length, 24, 1, true);
    const normals = geo.attributes.normal, rgb = [], base = new THREE.Color(color);
    for (let i = 0; i < normals.count; i++) {
      const h = -normals.getZ(i);
      const light = 0.76 + h * 0.32 + (h > 0.65 && h < 0.8 ? 0.45 : 0);
      rgb.push(base.r * light, base.g * light, base.b * light);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
    for (const mat of [shell, inside]) {
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = Math.PI / 2;
      m.position.z = z + length / 2;
      parent.add(m);
    }
  }
  const barrel = new THREE.Group(), bell = new THREE.Group();
  prop.add(barrel, bell);
  barrel.position.z = 0.15;
  wall(barrel, 0, 1, 0.225, 0xff6509);
  wall(bell, 0, 0.5, 0.263, 0xff5900);
  wall(bell, 0.36, 0.1, 0.286, 0xff840b);
  for (const [z, r, R] of [[0, 0.22, 0.264], [0.5, 0.214, 0.264]]) {
    const rim = new THREE.Mesh(new THREE.RingGeometry(r, R, 24), lip);
    rim.position.z = z;
    bell.add(rim);
  }
  return { prop, extend(length) {
    barrel.scale.z = length;
    bell.position.z = barrel.position.z + length;
  } };
}

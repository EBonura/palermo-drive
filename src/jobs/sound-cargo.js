// DJ Yanez's lapa load. One 128px sheet and a single opaque draw for the whole stack.
// The -Z faces look straight into the chase camera. Match the Magione stage trim.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function rigSheet() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d');
  const rect = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  const trim = (x, y, w, h) => ['#dd4737', '#f0b820', '#3fa961'].forEach((col, i) => rect(x + i * w, y, w, h, col));
  const black = '#0d0e13', steel = '#b8bcc4';
  rect(0, 0, 128, 128, '#23232a');
  // Recessed grab handles, textured ply, edge protectors.
  for (let y = 0; y < 94; y += 2) for (let x = 0; x < 116; x += 3)
    rect(x + (y % 3), y, 1, 1, '#34333a');
  for (const x of [2, 60]) {
    rect(x, 2, 54, 90, '#49494e');
    rect(x + 1, 3, 52, 88, black);
    for (const dx of [0, 47]) for (const y of [2, 89]) rect(x + dx, y, 7, 3, '#777982');
  }
  rect(63, 5, 48, 84, '#29292f');
  rect(73, 37, 28, 19, '#60616b');
  rect(74, 37, 26, 18, black);
  rect(76, 44, 22, 5, '#444550');
  rect(76, 44, 22, 1, steel);
  // Twin drivers behind perforated guards. Bake the cone, suspension and glints.
  for (const y of [26, 67]) {
    const cone = c.createRadialGradient(27, y - 2, 0, 29, y, 20);
    for (const [r, col] of [[0, '#878992'], [.29, '#292932'], [.32, black], [.73, '#62616b'],
      [.76, black], [.84, '#4c4b53'], [.92, black], [.97, '#888992'], [1, black]]) cone.addColorStop(r, col);
    rect(9, y - 20, 40, 40, cone);
    for (let i = -18; i <= 18; i += 2) for (let j = -18; j <= 18; j += 2)
      if (i * i + j * j < 320) rect(29 + i, y + j, 1, 1, black);
    for (const i of [-18, 17]) for (const j of [-18, 17]) rect(29 + i, y + j, 2, 2, steel);
  }
  trim(17, 88, 8, 3);
  // Bass reflex ports.
  for (const x of [3, 41]) {
    rect(x, 98, 36, 27, '#54535b');
    rect(x, 98, 36, 26, black);
    for (let i = 0; i < 4; i++) rect(x + 4, 118 - i * 4, 28, 2, '#292932');
    rect(x + 2, 121, 32, 2, '#484750');
  }
  // Aluminium extrusions and butterfly latches on the flight case.
  for (const y of [96, 102, 111]) rect(81, y, 47, 2, steel);
  for (const x of [81, 125]) rect(x, 96, 3, 17, steel);
  for (const x of [87, 117]) {
    rect(x, 99, 5, 9, '#84848e'); rect(x + 1, 101, 3, 5, black); rect(x + 1, 102, 3, 2, steel);
  }
  // The lid faces the driver following the lapa. Rotate the stencil toward -Z.
  c.save(); c.translate(87, 75); c.rotate(Math.PI);
  c.font = 'bold 8px sans-serif'; c.fillStyle = '#f0eee5';
  c.fillText('SHAKALAB', -21, 2, 42);
  trim(-21, 4, 14, 2);
  c.restore();
  // Connection panel on the cabinet backs, towards the cabin.
  rect(81, 114, 47, 14, '#17181c');
  for (const x of [93, 107]) {
    rect(x, 117, 9, 8, '#73737f'); rect(x + 1, 118, 7, 6, black);
    rect(x + 3, 120, 3, 2, '#393941');
  }
  for (const x of [83, 118]) for (let y = 117; y < 126; y += 2) rect(x, y, 7, 1, '#414149');
  rect(117, 0, 11, 94, '#efad24');
  for (let y = 0; y < 94; y += 3) rect(118, y, 9, 1, '#cc8019');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function soundCargo({ speakersOnly = false } = {}) {
  const parts = [], ply = [66, 8, 42, 24], grip = [59, 1, 56, 63], gold = [119, 2, 7, 90];
  function box(w, h, d, x, y, z, side, front = side, lid = ply, back = ply, hidden = -1) {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const uv = g.attributes.uv;
    [side, side, lid, ply, back, front].forEach(([u, v, width, height], f) => {
      for (let i = f * 4; i < f * 4 + 4; i++)
        uv.setXY(i, (u + .5 + uv.getX(i) * (width - 1)) / 128, 1 - (v + .5 + (1 - uv.getY(i)) * (height - 1)) / 128);
    });
    // Omit the hidden faces of the faceplates and strap ends.
    if (hidden >= 0) {
      const index = Array.from(g.index.array);
      index.splice(hidden * 6, 6);
      g.setIndex(index);
    }
    parts.push(g);
  }
  if (!speakersOnly) box(1.15, .5, .62, 0, .25, -.15, grip, [1, 96, 78, 31]);
  for (const x of [-.33, .33]) {
    const first = parts.length;
    box(.52, .86, .48, x, .93, -.05, grip);
    box(.5, .82, .03, x, .93, -.305, ply, [1, 1, 56, 92], ply, ply, 4);
    const panel = new THREE.PlaneGeometry(.33, .1).translate(x, .74, .192);
    const uv = panel.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, (82 + uv.getX(i) * 45) / 128, (1 + uv.getY(i) * 12) / 128);
    parts.push(panel);
    if (speakersOnly) {
      // The Karcere load has no subwoofer or flight case. Match the
      // original pair's bounds and centre spacing on its smaller bed.
      for (let i = first; i < parts.length; i++) {
        parts[i].translate(-x, -.93, .05).scale(.5/.52, .85/.86, .46/.48)
          .translate(Math.sign(x)*.32, .42, 0);
      }
    }
  }
  if (!speakersOnly) {
    const flight = [81, 96, 47, 17];
    box(.7, .24, .5, 0, 1.48, -.05, flight, flight, ply, flight);
    box(.72, .03, .52, 0, 1.6, -.05, gold, gold, [63, 58, 48, 30], gold);
    box(1.17, .06, .08, 0, .46, -.47, gold, gold, gold);
    for (const x of [-.58, .58]) box(.01, .06, .59, x, .46, -.135, gold, gold, gold, gold, x < 0 ? 0 : 1);
  }
  // Night-only job. A faint cool fill keeps cone detail between street lamps.
  const map = rigSheet();
  return new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({
    map, emissiveMap: map, emissive: 0xc6d6ff, emissiveIntensity: .055,
  }));
}

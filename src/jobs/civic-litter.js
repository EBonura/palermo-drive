import * as THREE from 'three';
import { furnitureMap, refuseTiles, refuseUV } from '../props/furniture.js';
import { DETAIL_ON } from '../render/detail-tex.js';

// The same creased plastic and paper as the kerbside heaps. The loose bag
// lands with its pivot 35 cm above the pavement. Put the flat base at -35 cm.
export function litterKit() {
  const map = DETAIL_ON ? furnitureMap() : null;
  const levels = [[.43,0],[.42,.077],[.31,.033],[.235,.143],[.08,.288],[-.125,.319],[-.29,.28],[-.35,.185],[-.35,0]];
  const sack = new THREE.SphereGeometry(1, 8, levels.length - 1);
  const p = sack.attributes.position, colour = new THREE.Uint8BufferAttribute(3 * p.count, 3, true);
  for (let i = 0; i < p.count; i++) {
    const row = Math.floor(i / 9), [y,r] = levels[row], col = (i % 9) % 8, pleat = col % 2;
    const a = col * Math.PI / 4 + row * .08;
    const w = r * (pleat ? .89 : 1.04);
    p.setXYZ(i, -w * Math.cos(a) + Math.max(0, y) * .18,
      y + (row === 1 ? .026 * Math.cos(2*a) : 0), w * Math.sin(a));
    const lit = (.76 + .42 * Math.sin(a + row) ** 2) * (row === 2 ? .42 : pleat ? .74 : 1.25);
    colour.setXYZ(i, .039 * lit, .051 * lit, .065 * lit);
    refuseUV(sack.attributes.uv, i, refuseTiles.PLASTIC, .5 + .47 * Math.cos(a), (.46 - y) / .81);
  }
  sack.setAttribute('color',colour); sack.computeVertexNormals();
  const bag = new THREE.Mesh(sack, new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .49, metalness: .06 }));
  const paper = new THREE.PlaneGeometry(.22, .16), uv = paper.attributes.uv;
  for (let i = 0; i < uv.count; i++) refuseUV(uv, i, refuseTiles.PAPER, uv.getX(i), 1 - uv.getY(i));
  const scraps = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, toneMapped: false });
  if (map) scraps.color.setScalar(255 / 185);
  return { bag, paper, scraps };
}

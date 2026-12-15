// One panel, one draw per tile. All seven styles share a cutout array so
// mips never bleed between layers. Same 7 × 128 × 64 RGBA texels as before.
// See the Brancaccio interchange (palermo.repubblica.it, 15 Oct 2025),
// Viale Regione's arches (Mapillary 786615065613726, 2668635000108554)
// and Tommaso Natale's slat fences (506405817340938, 540024630735806).
import * as THREE from 'three';

export const PANEL = 2.5;
export const STYLES = ['railing', 'wooden', 'mesh', 'wbeam', 'wbeam2', 'arc', 'slats'];
const W = 128, H = 64, EDGE = 8;  // first eight columns are the post
const STEEL = ['#5c6060', '#acac9f', '#838982', '#636560'];
const IRON = ['#242728', '#555958', '#353b3a', '#202322'];

function paint(g, style) {
  const box = (x, y, w, h, colour) => { g.fillStyle = colour; g.fillRect(x, y, w, h); };
  function gradient(x, y, dx, dy, colours) {
    const grad = g.createLinearGradient(x, y, x + dx, y + dy);
    colours.forEach((c, i) => grad.addColorStop(i / (colours.length - 1), c));
    return grad;
  }
  function bar(x, y, w, h, colours = IRON) {
    box(x, y, w, h, gradient(x, y, w < h ? w : 0, w < h ? 0 : h, colours));
  }
  function rivet(x, y) {
    box(x - 1, y, 2, 2, '#4e4c44');
    box(x - 1, y, 2, 1, '#e6dfc7');
  }
  let seed = 387;
  const noise = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  let post = IRON;
  g.clearRect(0, 0, W, H);
  g.save();
  g.beginPath(); g.rect(EDGE, 0, W - EDGE, H); g.clip();
  if (style === 'wbeam' || style === 'wbeam2') {
    post = STEEL;
    // Two ridges with a recessed fixing channel and a lapped, bolted splice.
    function beam(y) {
      box(EDGE, y, W - EDGE, 24, gradient(0, y, 0, 24, [
        '#696a62', '#f2f1e7', '#c1c4c0', '#969b9a', '#707473', '#666961',
        '#c7c9c3', '#d8dad3', '#afb4b1', '#828682', '#717367', '#c9c7ba',
      ]));
      box(9, y, 1, 24, '#504f45');
      box(10, y, 1, 24, 'rgba(255,250,237,.55)');
      for (const x of [14, 19]) for (const dy of [4, 10, 17]) {
        box(x - 1, y + dy, 2, 6, gradient(0, y + dy, 0, 6, ['rgba(117,63,27,.61)', 'rgba(117,63,27,0)']));
        rivet(x, y + dy);
      }
      // Scraped zinc at the rolled lip and short oxidation runs below bolts.
      box(EDGE, y + 22, W - EDGE, 1, 'rgba(66,49,32,.5)');
      for (let i = 0; i < 52; i++) {
        box(EDGE + noise() * 120, y + noise() * 22, 1 + noise() * 5, .8,
          i % 3 ? 'rgba(68,56,36,.24)' : 'rgba(254,252,245,.34)');
      }
      for (let i = 0; i < 9; i++) {
        const x = 12 + noise() * 116, h = 1 + noise() * 4;
        box(x, y + 23 - h, 1 + noise() * 2, h, 'rgba(137,72,28,.38)');
      }
    }
    beam(style === 'wbeam' ? 6 : 3);
    if (style === 'wbeam2') beam(32);
  } else if (style === 'wooden') {
    post = ['#4c3928', '#b88e63', '#835c3e', '#543c28'];
    for (const y of [15, 43]) bar(EDGE, y, W - EDGE, 6, post);
    for (let x = 11; x < W; x += 15) {
      const top = 2 + x % 4;
      bar(x, top, 11, 63 - top, post);
      for (let j = 0; j < 8; j++) box(x + (x + j * 7) % 10, top + j * 5, 1, 10 + j, 'rgba(37,21,11,.16)');
      rivet(x + 5, 17); rivet(x + 5, 45);
    }
  } else if (style === 'mesh') {
    post = STEEL;
    for (const side of [-1, 1]) {
      g.strokeStyle = side > 0 ? '#888b80' : '#555e59'; g.lineWidth = 1.5;
      g.beginPath();
      for (let x = -H; x < W + H; x += 10) {
        g.moveTo(x, 0); g.lineTo(x + H * side, H);
      }
      g.stroke();
    }
    bar(EDGE, 1, W - EDGE, 4, STEEL); bar(EDGE, 59, W - EDGE, 4, STEEL);
  } else if (style === 'slats') {
    post = ['#898275', '#e1dbcb', '#bdb8ac', '#8a857b'];
    for (let i = 0; i < 4; i++) {
      const y = 3 + i * 15;
      box(EDGE, y, W - EDGE, 11, i === 2 ? '#b9b3a3' : '#c6c0b0');
      box(EDGE, y, W - EDGE, 1, '#ede6d5');
      box(EDGE, y + 9, W - EDGE, 2, '#8e8679');
      for (let j = 0; j < 44; j++) box(8 + noise() * 120, y + noise() * 10, 1 + noise(), 1, 'rgba(65,54,43,.17)');
      box(EDGE, y, 16, 11, gradient(EDGE, y, 16, 0, ['rgba(42,38,31,.46)', 'rgba(42,38,31,0)']));
    }
    bar(EDGE, 0, 6, H, post); bar(W - 4, 0, 4, H, post);
  } else {
    const arch = style === 'arc';
    for (let x = EDGE; x < W; x += arch ? 30 : 10) {
      bar(x, 3, arch ? 4 : 3, 59);
      if (!arch) continue;
      g.strokeStyle = '#303435'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(x + 2, 60); g.quadraticCurveTo(x + 17, -22, x + 32, 60);
      g.moveTo(x + 2, 19); g.quadraticCurveTo(x + 17, 80, x + 32, 19); g.stroke();
      bar(x - 1, 16, 6, 5);
    }
    bar(EDGE, 4, W - EDGE, 5); bar(EDGE, arch ? 56 : 36, W - EDGE, 4);
    bar(W - 3, 3, 3, 59);
  }
  g.restore();
  bar(0, 0, EDGE, H, post);
  for (const y of [1, 58]) bar(0, y, EDGE, 4, post);
  g.globalCompositeOperation = 'source-atop';
  box(0, 42, W, 22, gradient(0, 42, 0, 22, ['rgba(70,43,30,0)', 'rgba(70,43,30,.38)']));
  g.globalCompositeOperation = 'source-over';
}

let material;
function panelMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const pixels = new Uint8Array(W * H * 4 * STYLES.length);
  STYLES.forEach((name, layer) => {
    paint(g, name);
    pixels.set(g.getImageData(0, 0, W, H).data, layer * W * H * 4);
  });
  const map = new THREE.DataArrayTexture(pixels, W, H, STYLES.length);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true; map.needsUpdate = true;
  // Respect the previous order where rails cross the caps of their walls.
  const mat = new THREE.MeshStandardMaterial({ alphaTest: .5, side: THREE.DoubleSide, roughness: .82, userData: { keepOrder: true } });
  mat.onBeforeCompile = sh => {
    sh.uniforms.panelMap = { value: map };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPanel;')
      .replace('#include <color_vertex>', 'vColor = vec4(vec3(instanceColor.g / 128.) - instanceColor.b * vec3(0.,.00057,.00094), 1.);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vPanel = vec3(uv.x, 1.-uv.y, instanceColor.r);
if (instanceColor.r == 3. || instanceColor.r == 4.) {
  if (uv.x > .0625) {
    // Crop away empty fragments below the single beam and outside the pair.
    float first = instanceColor.r == 3. ? 6. : 3.;
    float last = instanceColor.r == 3. ? 30. : 56.;
    vPanel.y = mix(first, last, vPanel.y) / 64.;
    transformed.y = 1. - vPanel.y;
  } else transformed.y *= .9;
}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2DArray panelMap; varying vec3 vPanel;')
      .replace('#include <map_fragment>', 'diffuseColor *= texture(panelMap, vPanel);');
  };
  mat.customProgramCacheKey = () => 'roadside-panel-array-v1';
  return mat;
}

function panelGeometry() {
  // One post per joint instead of placing two posts side by side.
  const h = PANEL / 2, x = -h + .05, p = [], uv = [], idx = [];
  function card(ax, az, bx, bz, h, u0, u1) {
    const i = p.length / 3;
    p.push(ax, 0, az, bx, 0, bz, bx, h, bz, ax, h, az);
    uv.push(u0 / W, 0, u1 / W, 0, u1 / W, 1, u0 / W, 1);
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  card(-h, 0, h, 0, 1, EDGE + .5, W - .5);
  card(-h, -.025, -h + .1, -.025, 1.035, 1, EDGE - 1);
  card(x, -.085, x, .035, 1.035, 1, EDGE - 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

export function panelMesh(count) {
  // world.disposeObj tears down geometry, not the owning InstancedMesh.
  // Keep these twelve vertices local to their tile: dropping one batch
  // must never evict the buffers used by another tile or by flying pieces.
  const geometry = panelGeometry();
  material ??= panelMaterial();
  const m = new THREE.InstancedMesh(geometry, material, count);
  const release = () => m.dispose();
  geometry.addEventListener('dispose', release);
  m.addEventListener('dispose', () => geometry.removeEventListener('dispose', release));
  // Three binds instanceColor as a vec3. Store style, brightness and weathering
  // in raw bytes rather than allocating three floats per panel.
  m.instanceColor = new THREE.InstancedBufferAttribute(new Uint8Array(count * 3), 3);
  return m;
}
